import json, subprocess, sys
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

REPO = Path(__file__).resolve().parents[2]


@pytest.fixture
def reg(tmp_path, monkeypatch):
    """A registry of its own in a Git repository of its own. All prices are synthetic."""
    from polisim_research import paths, registry

    d = tmp_path / "repo"
    (d / "research/registry").mkdir(parents=True)
    monkeypatch.setattr(paths, "REPO", d); monkeypatch.setattr(registry, "DIR", d / "research/registry")
    paths.write_json(d / "research/registry/windows.json", {"families": {"IDX": {"market": "M", "aliases": ["IDX", "INDEX-X"]}, "IDX30": {"market": "M", "aliases": ["IDX30"]}, "OTHER": {"market": "N", "aliases": ["OTHER"]}}, "sealed": [{"id": "w1", "family": "IDX", "start": "2010-01-01", "end": "2012-12-31"}]})
    git = lambda *a: subprocess.run(["git", "-C", str(d), "-c", "user.name=t", "-c", "user.email=t@example.com", *a], check=True, capture_output=True)
    git("init", "-q"); registry.git = git
    return registry


def close(seed=0, n=400, start="2015-01-01"):
    return pd.Series(100 * np.exp(np.cumsum(np.random.default_rng(seed).normal(0, 0.01, n))), index=pd.bdate_range(start, periods=n))


def test_overlap_makes_a_window_dependent_whatever_the_dataset_is_called(reg):
    reg.record("evaluation", "IDX", "2015-01-01", "2016-12-31", "first test", dataset_id="a-1")
    assert reg.status("IDX", "2015-01-01", "2016-12-31")["status"] == "spent"
    s = reg.status("IDX", "2016-12-20", "2018-12-31")  # shifted by almost two years: twelve shared days are enough
    assert not s["independent"] and s["earlier_uses"][0]["overlap"] == ["2016-12-20", "2016-12-31"]
    assert reg.status("IDX", "2017-01-01", "2018-12-31")["independent"]
    assert reg.status("IDX30", "2016-01-01", "2016-06-30")["status"].startswith("dependent")  # sister index, same market, same days
    assert reg.status("OTHER", "2016-01-01", "2016-06-30")["independent"]


def test_renamed_series_is_recognised_by_content(reg):
    x = close(); reg.add_fingerprint("IDX", x)
    assert reg.identify(x * 7.5, None) == "IDX"  # rescaled and unlabelled
    assert reg.identify(close(1), "OTHER") == "OTHER"
    with pytest.raises(SystemExit, match="are those of IDX"):
        reg.identify(x.iloc[50:200], "OTHER")


def test_ledger_detects_edits(reg):
    for i in range(3):
        reg.record("development", "IDX", "2015-01-01", "2015-12-31", f"use {i}")
    p = reg.DIR / "ledger.jsonl"; lines = p.read_text().splitlines()
    p.write_text("\n".join([lines[0], lines[2]]) + "\n")
    with pytest.raises(SystemExit, match="altered at entry 1"):
        reg.ledger()
    p.write_text("\n".join([lines[0], lines[1].replace("use 1", "none"), lines[2]]) + "\n")
    with pytest.raises(SystemExit, match="altered"):
        reg.ledger()


def test_sealed_rows_cannot_be_loaded(reg):
    x = close(start="2012-06-01"); df = pd.DataFrame({"symbol": "Index-X", "date": x.index, "close": x.to_numpy()})
    with pytest.raises(SystemExit, match="sealed window w1"):
        reg.guard(df, "test")
    reg.guard(df[df["date"] >= "2013-01-01"], "test")


def test_window_opens_once_and_only_for_a_frozen_committed_protocol(reg):
    from polisim_research import paths

    p = paths.REPO / "protocol.json"; code = paths.REPO / "model.txt"; code.write_text("v1\n")
    paths.write_json(p, {"name": "t", "window": "w1", "frozen_files": ["model.txt"]})
    with pytest.raises(SystemExit, match="commit protocol.json"):
        reg.freeze(p)
    reg.git("add", "."); reg.git("commit", "-qm", "x")
    with pytest.raises(SystemExit, match="not frozen"):
        reg.open_window(p, {})
    reg.freeze(p); code.write_text("v2\n")
    with pytest.raises(SystemExit, match="changed after the protocol was frozen: model.txt"):
        reg.open_window(p, {})
    code.write_text("v1\r\n")  # same text with Windows line ends
    code.write_text("v1\n")
    first, again = reg.open_window(p, {"dataset_id": "d"}), reg.open_window(p, {"dataset_id": "e"})
    assert first["independent"] and not again["independent"] and again["reproduction_of"]
    assert reg.status("IDX", "2012-12-01", "2013-02-01")["status"] == "spent"
    q = paths.REPO / "second.json"; paths.write_json(q, {"name": "u", "window": "w1", "frozen_files": []}); reg.git("add", "second.json"); reg.git("commit", "-qm", "y")
    with pytest.raises(SystemExit, match="not independent"):
        reg.freeze(q)


def test_the_committed_registry_is_intact_and_knows_phase_one():
    from polisim_research import registry

    assert len(registry.ledger()) >= 7
    for fam, a, b in (("SP500", "2015-01-01", "2018-12-31"), ("VNINDEX", "2024-01-01", "2026-12-22"), ("VN30", "2025-01-01", "2025-06-30")):
        assert not registry.status(fam, a, b)["independent"]


# ---------------------------------------------------------------- inference
def test_joint_tests_accept_a_true_model_and_reject_a_wrong_one():
    from polisim_research.calibrate import moments
    from polisim_research.calibrate2 import data_covariance_reference, mahalanobis_reference

    g = np.random.default_rng(3); t = lambda: 0.01 * g.standard_t(5, 700)
    sim = [t() for _ in range(120)]; M = np.array([moments(p) for p in sim])
    p = [mahalanobis_reference(M, moments(t()))["p"] for _ in range(40)]
    assert np.mean(np.array(p) < 0.05) <= 0.2 and np.mean(p) > 0.3
    h = np.repeat(np.exp(g.normal(0, 1, 18)), 40)[:700]; clustered = 0.01 * h * g.normal(size=700)
    assert mahalanobis_reference(M, moments(clustered))["p"] < 0.05
    r = data_covariance_reference(sim, t(), g, boots=60, obs_boots=100)
    assert r["p"] > 0.01 and 0 <= r["chi_square_rejection_rate_under_model"] <= 1


def test_configurations_do_not_share_settings():
    """Regression: a shared object gave every candidate of a batch the last candidate's volatility parameters."""
    from polisim_research import abm

    base = {"fundamental": {}, "calendar": {"tradingDays": 1}, "seed": 0}; sets = {"fundamental.volatility": {"kind": "logsv", "logVarianceStd": 1, "persistence": 0.9}}
    P = [{"paths": ["fundamental.volatility.logVarianceStd"]}]
    a, b = (abm.configure(base, sets, P, [x], 5, 0, 1) for x in (0.5, 1.5))
    assert a["fundamental"]["volatility"]["logVarianceStd"] == 0.5 and b["fundamental"]["volatility"]["logVarianceStd"] == 1.5
    g = abm.configure(base, {"fundamental.volatility": {"kind": "garch", "alpha": 0, "beta": 0}, "fundamental.volatility.beta": {"$sum": {"persistence": 1, "alpha": -1}}}, [{"name": "alpha", "paths": ["fundamental.volatility.alpha"]}, {"name": "persistence", "paths": []}], [0.2, 0.95], 5, 0, 1)
    assert abs(g["fundamental"]["volatility"]["beta"] - 0.75) < 1e-12
    assert sets["fundamental.volatility"]["logVarianceStd"] == 1 and "volatility" not in base["fundamental"]


def test_fast_moments_equal_the_reference_definition():
    from polisim_research.calibrate import moments
    from polisim_research.calibrate2 import moments_many

    X = 0.01 * np.random.default_rng(1).standard_t(4, (7, 611))
    assert np.allclose(moments_many(X), [moments(x) for x in X], rtol=1e-10)


def test_fit_recovers_a_known_parameter_and_reports_simulation_error(monkeypatch, tmp_path):
    """The search is run on a cheap stand-in for the engine whose truth is known."""
    from polisim_research import abm, calibrate2

    monkeypatch.setattr(abm, "configure", lambda base, sets, P, th, n, burn, seed: {"sd": float(th[0]), "n": n, "seed": seed})
    monkeypatch.setattr(abm, "run", lambda cf: [{"close": np.exp(np.cumsum(np.random.default_rng(c["seed"]).standard_t(6, c["n"]) * c["sd"]))[:, None]} for c in cf])
    plan = {"seed": 1, "burn_in_days": 0, "base_config": {}, "models": {"m": {"description": "", "set": {}, "parameters": [{"name": "sd", "paths": ["x"], "bounds": [0.001, 0.05]}, {"name": "irrelevant", "paths": ["y"], "bounds": [0, 1]}]}}, "budget": {"design_points": 32, "refinements": 1, "refine_points": 32, "race_start": 16, "max_runs": 800, "max_seeds": 16, "precision": 0.5, "confirm_candidates": 4, "confirm_seeds": 12}}
    f = calibrate2.fit(plan, "m", 0.012 * np.random.default_rng(5).standard_t(6, 900), log=lambda *_: None)
    sd, other = f["parameters"]
    assert abs(sd["estimate"] / 0.012 - 1) < 0.12 and sd["identified"] and not other["identified"]
    assert len(f["confirmation"]["candidates"]) <= 4 and all(c["mc_se"] > 0 for c in f["confirmation"]["candidates"]) and f["runs"] <= 800 + 4 * 12


# ---------------------------------------------------------------- backup
def test_backup_restores_exactly_and_refuses_damage_and_overwriting(tmp_path, monkeypatch):
    import zipfile
    from polisim_research import backup, paths

    home = tmp_path / "không gian"; monkeypatch.setattr(paths, "HOME", home)
    for n, b in {"projects/dự án.json": b'{"a":1}', "datasets/x/data.parquet": bytes(range(256)), "cache/runs/zz.npz": b"skip"}.items():
        (home / n).parent.mkdir(parents=True, exist_ok=True); (home / n).write_bytes(b)
    f = tmp_path / "b.zip"
    assert backup.backup(str(f))["files"] == 2
    with pytest.raises(SystemExit, match="not empty"):
        backup.restore(str(f))
    new = tmp_path / "new"; backup.restore(str(f), str(new))
    assert {p.relative_to(new).as_posix(): p.read_bytes() for p in new.rglob("*") if p.is_file()} == {"projects/dự án.json": b'{"a":1}', "datasets/x/data.parquet": bytes(range(256))}
    with zipfile.ZipFile(f) as z:
        items = {n: z.read(n) for n in z.namelist()}
    for name, change in {"damaged": {"datasets/x/data.parquet": b"other"}, "extra": {"../evil.txt": b"x"}}.items():
        g = tmp_path / f"{name}.zip"
        with zipfile.ZipFile(g, "w") as z:
            for n, b in {**items, **change}.items():
                z.writestr(n, b)
        with pytest.raises(SystemExit, match="Nothing was restored"):
            backup.restore(str(g), str(tmp_path / name))
        assert not (tmp_path / name).exists()
    (home / "experiments/e").mkdir(parents=True); (home / "experiments/e/status.json").write_text('{"state":"running"}')
    with pytest.raises(SystemExit, match="running"):
        backup.backup(str(tmp_path / "c.zip"))


def test_selection_rule_and_committed_choice():
    """The rule of INDEPENDENT_VALIDATION_V2: eligibility, best smaller check p, ties by parameters. The committed choice must follow from the committed results."""
    from polisim_research import paths

    sys.path.insert(0, str(paths.REPO / "research/studies"))
    from prepare_protocol import select

    def case(rows):
        return {"plan": {"check_windows": {"c1": 0, "c2": 0}}, "fits": {k: {"theta": [0] * n, "objective": j} for k, (n, j, *_) in rows.items()}, "tests": {w: {k: {"joint_p": v[2 + i]} for k, v in rows.items()} for i, w in enumerate(("fit", "c1", "c2"))}}

    assert select(case({"a": (4, 9, 0.01, 1, 1), "b": (4, 20, 0.5, 0.1, 0.9), "c": (3, 30, 0.5, 0.08, 0.7)}))["selected"] == "c"  # a is not eligible; b and c tie
    assert select(case({"b": (4, 20, 0.5, 0.3, 0.9), "c": (3, 30, 0.5, 0.08, 0.7)}))["selected"] == "b"
    assert select(case({"b": (4, 20, 0.04, 1, 1), "c": (3, 30, 0.01, 1, 1)}))["selected"] == "b"
    d = paths.REPO / "research/benchmarks/phase2"
    assert select(paths.read_json(d / "vnindex_v2_comparison.json"))["selected"] == paths.read_json(d / "selection.json")["selected"]
