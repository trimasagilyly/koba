"""Apply the selection rule of docs/INDEPENDENT_VALIDATION_V2.md to a finished comparison and write what is needed for the one-off evaluation.
Usage: prepare_protocol.py <vnindex calibration id> [sp500 calibration id]. Uses development results only."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import numpy as np
from polisim_research import paths

ROOT = Path(__file__).resolve().parents[2]
FROZEN = ["research/polisim_research/calibrate2.py", "research/polisim_research/calibrate.py", "research/polisim_research/abm.py", "research/polisim_research/data.py", "research/registry/windows.json", "docs/INDEPENDENT_VALIDATION_V2.md"] + sorted(f"core/{p.name}" for p in (ROOT / "core").glob("*.ts") if p.name not in ("paramDefs.ts", "metricDefs.ts", "presets.ts"))


def full(cal: str) -> dict:
    d = paths.HOME / "calibrations" / cal; r = paths.read_json(d / "result.json")
    r["fits"] = {k: paths.read_json(d / f"fit-{k}.json") for k in r["fits"]}
    for f in r["fits"].values():
        keep = np.array(f["design"]["weight"]) > 1e-6  # points without weight are never drawn; the rest is kept exactly
        w = np.array(f["design"]["weight"])[keep]
        f["design"] = {"X": np.array(f["design"]["X"])[keep].tolist(), "objective": np.array(f["design"]["objective"])[keep].tolist(), "weight": (w / w.sum()).tolist()}
    return r


def select(r: dict) -> dict:
    """Steps 1 to 4 of the rule."""
    checks = list(r["plan"]["check_windows"]); rows = [{"model": k, "parameters": len(f["theta"]), "objective": f["objective"], "fit_p": r["tests"]["fit"][k]["joint_p"], "check_p": min(r["tests"][c][k]["joint_p"] for c in checks)} for k, f in r["fits"].items()]
    ok = [x for x in rows if x["fit_p"] >= 0.05]
    if not ok:
        return {"rows": rows, "selected": min(rows, key=lambda x: x["objective"])["model"], "reason": "no variant is eligible; lowest confirmed objective"}
    top = max(x["check_p"] for x in ok); tie = [x for x in ok if top - x["check_p"] < 0.05]
    return {"rows": rows, "eligible": [x["model"] for x in ok], "tied": [x["model"] for x in tie], "selected": min(tie, key=lambda x: (x["parameters"], x["objective"]))["model"], "reason": "highest smaller check p; ties by number of parameters, then objective"}


if __name__ == "__main__":
    out = ROOT / "research/benchmarks/phase2"; r = full(sys.argv[1]); s = select(r); paths.write_json(out / "vnindex_v2_comparison.json", r); paths.write_json(out / "selection.json", s)
    for x in s["rows"]:
        print(f"{x['model']:30} parameters {x['parameters']}  objective {x['objective']:6.1f}  fit p {x['fit_p']:.3f}  check p {x['check_p']:.3f}")
    print("selected:", s["selected"], "|", s["reason"], "| tied:", s.get("tied"))
    job = [("vnindex-final", "vnindex-2013-2017", {"id": "cafef-index", "options": {"symbol": "VNINDEX", "start": "2013-01-01"}}, "vnindex_v2_comparison.json", r, 7)]
    if len(sys.argv) > 2:
        q = full(sys.argv[2]); paths.write_json(out / "sp500_v2_comparison.json", q)
        job.append(("sp500-final", "sp500-2019-2026", {"id": "yahoo-index", "options": {"symbol": "SP500"}}, "sp500_v2_comparison.json", q, None))
    for name, window, provider, file, c, band in job:
        f = f"research/benchmarks/phase2/{file}"
        paths.write_json(ROOT / f"research/protocols/{name}.json", {"schema": "polisim.protocol/2", "name": name, "window": window, "provider": provider, "fit_file": f, "selected_model": s["selected"], "models": list(c["fits"]), "paths": 400, "seed": 20270101, "criteria": {"joint_p_min": 0.05}, "band_pct": band, "frozen_files": FROZEN + [f]})
