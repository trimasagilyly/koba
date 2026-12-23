"""Parameter recovery on the real engine: data are simulated from known parameters, then fitted like market data. Usage: recovery.py <calibration id> <model> [datasets]"""
import copy, sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from polisim_research import abm, calibrate2 as C, paths

d = paths.HOME / "calibrations" / sys.argv[1]; name = sys.argv[2]; K = int(sys.argv[3]) if len(sys.argv) > 3 else 3
plan = copy.deepcopy(paths.read_json(d / "result.json")["plan"]); fitd = paths.read_json(d / f"fit-{name}.json"); P = plan["models"][name]["parameters"]
plan["budget"] |= {"design_points": 48, "refinements": 1, "race_start": 16, "max_runs": 300, "max_seeds": 8, "confirm_candidates": 3, "confirm_seeds": 8}
truth, n = fitd["theta"], 1088; rows = []
for k in range(K):
    x = C.returns_of(abm.run([abm.configure(plan["base_config"], fitd["set"], P, truth, n + 1, plan["burn_in_days"], 77000 + k)])[0])
    f = C.fit(plan, name, x, log=lambda *_: None)
    for p, t in zip(f["parameters"], truth):
        rows.append({"dataset": k, "parameter": p["parameter"], "truth": t, "estimate": p["estimate"], "interval_90": p["interval_90"], "covered": bool(p["interval_90"][0] <= t <= p["interval_90"][1]), "error_share_of_box": abs(p["estimate"] - t) / (p["bounds"][1] - p["bounds"][0])})
        print(k, p["parameter"], round(t, 4), round(p["estimate"], 4), [round(v, 4) for v in p["interval_90"]], flush=True)
out = Path(__file__).resolve().parents[1] / "benchmarks/phase2/recovery.json"
old = paths.read_json(out) if out.exists() else {"schema": "polisim.study/1", "study": "parameter recovery", "data": "simulated from known parameters", "budget": plan["budget"], "models": {}}
old["models"][name] = rows; paths.write_json(out, old)
