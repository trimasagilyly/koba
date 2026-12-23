"""Statistical analysis of one experiment. Writes numbers, tables and figures; draws no conclusions."""
from __future__ import annotations

import numpy as np
import pandas as pd

from . import figures, paths
from .inference import benjamini_hochberg, holm, one_sample, two_sample

NOTE = "Simulated effects inside this model under its assumptions. They are not estimates of the effect of any real-world policy."


def label(metrics: dict, k: str) -> str:
    b, _, s = k.partition(".")
    return metrics[b]["label"] + (f" ({s})" if s else "")


def _tex(s):
    for a, b in (("\\", r"\textbackslash{}"), ("&", r"\&"), ("%", r"\%"), ("_", r"\_"), ("#", r"\#"), ("$", r"\$"), ("|", r"$|$"), ("<", r"$<$"), (">", r"$>$")):
        s = str(s).replace(a, b)
    return s


def latex(df: pd.DataFrame, caption: str, name: str) -> str:
    head = " & ".join(_tex(c) for c in df.columns)
    body = "\n".join(" & ".join(_tex(v) for v in r) + r" \\" for r in df.itertuples(index=False))
    return "\\begin{table}[htbp]\n\\centering\n\\caption{%s}\n\\label{tab:%s}\n\\begin{tabular}{%s}\n\\hline\n%s \\\\\n\\hline\n%s\n\\hline\n\\end{tabular}\n\\end{table}\n" % (_tex(caption), name, "l" + "r" * (df.shape[1] - 1), head, body)


def g(x, n=3):
    return "n/a" if x is None or not np.isfinite(x) else f"{x:.{n}g}"


def pfmt(x):
    return "n/a" if x is None or not np.isfinite(x) else ("<0.001" if x < 0.001 else f"{x:.3f}")


def analyze(id: str) -> dict:
    d = paths.EXPERIMENTS / paths.safe_id(id)
    if not (d / "tables/runs.csv").exists():
        raise SystemExit(f"error: {id} has no completed runs to analyse")
    man, spec, metrics = (paths.read_json(d / p) for p in ("manifest.json", "experiment.json", "tables/metrics.json"))
    runs = pd.read_csv(d / "tables/runs.csv", dtype={"arm": str, "cell_label": str, "result_hash": str})
    out = d / "analysis"
    primary, secondary = man["primary_outcomes"], man["secondary_outcomes"]
    arms = man["design"]["arms"]
    control, treatments, paired = arms[0], arms[1:], man["design"]["paired"]
    invalid = int((runs["validation_status"] != "passed").sum())
    runs = runs[runs["validation_status"] == "passed"]
    skipped = [k for k in primary + secondary if k not in runs]

    effects, diffs = [], {}
    for k in [k for k in primary + secondary if k in runs]:
        piv = runs.pivot(index=["cell", "replication"], columns="arm", values=k)
        for ai, t in enumerate(treatments, 1):
            if t not in piv or control not in piv:
                continue
            sub = piv[[control, t]].dropna()
            for cell in ["all", *sorted(sub.index.get_level_values(0).unique())] if man["design"]["cells"] > 1 else ["all"]:
                x = sub if cell == "all" else sub.loc[[cell]]
                if cell == "all":  # average over cells within a replication first: cells share seeds and are not independent
                    full = x.groupby("replication").filter(lambda q: len(q) == man["design"]["cells"]) if len(x) else x
                    x = full.groupby("replication").mean()
                if len(x) < 2:
                    continue
                r = one_sample(x[t] - x[control]) if paired else two_sample(x[control], x[t])
                base = x[control].mean()
                effects.append({"outcome": k, "label": label(metrics, k), "unit": metrics[k.split(".")[0]]["unit"], "role": "primary" if k in primary else "secondary", "treatment": t, "arm_index": ai, "cell": str(cell), "control_mean": base, "treatment_mean": x[t].mean(), "relative_pct": 100 * r["effect"] / abs(base) if base else np.nan, **r})
            if paired:
                diffs[(k, t)] = (sub[t] - sub[control]).unstack("cell")
    if not effects:
        raise SystemExit("error: fewer than two complete replications; nothing to analyse")
    eff = pd.DataFrame(effects)
    eff["p_adjusted"] = np.nan
    eff["adjustment"] = ""
    for role, fn, name in (("primary", holm, "Holm"), ("secondary", benjamini_hochberg, "Benjamini-Hochberg")):
        for scope in ("all", "cells"):
            m = (eff["role"] == role) & ((eff["cell"] == "all") if scope == "all" else (eff["cell"] != "all"))
            if m.any():
                eff.loc[m, "p_adjusted"] = fn(eff.loc[m, "p"])
                eff.loc[m, "adjustment"] = f"{name}, {int(m.sum())} tests"

    # Heterogeneity: for 2-level factors, one contrast per replication, then a one-sample test across replications.
    inter = []
    factors = spec.get("factors", [])
    if paired and factors:
        cells = runs.drop_duplicates("cell").set_index("cell")
        for (k, t), D in diffs.items():
            D = D.dropna()
            for f in factors:
                lv = [x["label"] for x in f["levels"]]
                if len(lv) != 2 or f"factor:{f['name']}" not in cells or D.shape[1] < 2 or len(D) < 2:
                    continue
                hi = cells.loc[D.columns, f"factor:{f['name']}"].astype(str).to_numpy() == lv[1]
                r = one_sample(D.loc[:, hi].mean(axis=1) - D.loc[:, ~hi].mean(axis=1))
                inter.append({"outcome": k, "label": label(metrics, k), "role": "primary" if k in primary else "secondary", "treatment": t, "factor": f["name"], "low": lv[0], "high": lv[1], "effect_at_low": D.loc[:, ~hi].mean(axis=None), "effect_at_high": D.loc[:, hi].mean(axis=None), **r})
    inter = pd.DataFrame(inter)
    if len(inter):
        inter["p_adjusted"] = np.nan
        for role, fn in (("primary", holm), ("secondary", benjamini_hochberg)):
            m = inter["role"] == role
            inter.loc[m, "p_adjusted"] = fn(inter.loc[m, "p"])

    out.mkdir(exist_ok=True)
    eff.to_csv(out / "effects.csv", index=False)
    main = eff[eff["cell"] == "all"]
    show = main.assign(**{"Outcome": main["label"], "Arm": main["treatment"], "Control mean": main["control_mean"].map(g), "Difference": main["effect"].map(g), "95% CI": [f"[{g(a)}, {g(b)}]" for a, b in zip(main["ci_low"], main["ci_high"])], "dz" if paired else "d": main["effect_size"].map(lambda v: g(v, 2)), "p (adj.)": main["p_adjusted"].map(pfmt), "n": main["n"]})[["Outcome", "Arm", "Control mean", "Difference", "95% CI", "dz" if paired else "d", "p (adj.)", "n"]]
    for role in ("primary", "secondary"):
        s = show[main["role"] == role]
        if len(s):
            s.to_csv(out / f"table_{role}.csv", index=False)
            paths.write_text(out / f"table_{role}.tex", latex(s, f"{man['title']}: {role} outcomes. Differences from {control}; {'paired' if paired else 'unpaired'} simulation replications.", f"{role}"))
    if len(inter):
        inter.to_csv(out / "interactions.csv", index=False)
    figs = out / "figures"
    z = main[np.isfinite(main["effect_size"].astype(float)) & (main["sd"] > 0)]
    figures.forest([(f"{r.label}" + (f" - {r.treatment}" if len(treatments) > 1 else ""), r.effect / r.sd, r.ci_low / r.sd, r.ci_high / r.sd, (r.arm_index, r.treatment)) for r in z.itertuples()], figs / "effects_forest", f"Difference from {control}, in SDs of the {'paired difference' if paired else 'outcome'} (95% bootstrap CI)")
    for k in [k for k in primary if k in runs]:
        figures.strip([(a, runs.loc[runs["arm"] == a, k]) for a in arms], figs / f"outcome_{k.replace('.', '_')}", f"{label(metrics, k)} [{metrics[k.split('.')[0]]['unit']}]")
    if len(inter):
        for t in treatments:
            q = inter[(inter["treatment"] == t) & (inter["role"] == "primary")].pivot(index="label", columns="factor", values="effect_size")
            if q.size:
                figures.heatmap(q.to_numpy(), q.index.tolist(), q.columns.tolist(), figs / f"interactions_{treatments.index(t) + 1}", "Interaction contrast (dz)")
    try:
        import duckdb

        duckdb.sql(f"COPY (SELECT * FROM read_csv_auto('{d / 'tables/runs.csv'}')) TO '{out / 'runs.parquet'}' (FORMAT parquet)")
    except Exception as e:
        print(f"warning: parquet export failed: {e}")
    res = {
        "schema": "polisim.analysis/1", "experiment_id": id, "note": NOTE, "paired": paired, "control": control, "treatments": treatments, "runs_analysed": len(runs), "runs_excluded_accounting": invalid, "outcomes_not_reported": skipped,
        "methods": {"unit": "independent simulation replication", "estimate": "mean of within-replication paired differences" if paired else "difference in means (Welch)", "interval": "95% percentile bootstrap over replications, 5000 resamples, fixed seed", "test": "one-sample t-test on paired differences" if paired else "Welch t-test", "robustness": "Wilcoxon signed-rank" if paired else "Mann-Whitney", "multiplicity": "Holm (family-wise error) for primary outcomes; Benjamini-Hochberg (false discovery rate) for secondary; separate families for pooled effects, per-cell effects and interactions", "effect_size": "mean difference / SD of paired differences (dz). dz grows as common random numbers remove noise, so judge size by the difference in natural units" if paired else "standardised mean difference", "mde80": "smallest true difference detectable with 80% power at 5% two-sided, given the observed SD", "caution": "With enough replications ANY non-zero model effect becomes statistically significant. Significance here says the simulated difference is not Monte Carlo noise, nothing more."},
        "effects": eff.to_dict("records"), "interactions": inter.to_dict("records") if len(inter) else [], "figures": sorted(p.name for p in figs.glob("*.svg")),
    }
    paths.write_json(out / "analysis.json", res)
    return res
