"""After the final evaluations, not part of any protocol: did simulated paths in which trading froze decide the result?
Repeats the predictive half of the joint test without the paths that have many days of unchanged price. Uses the stored moments of the
observed series, so no sealed data are read, and cannot change a verdict. Usage: freeze_check.py [protocol name ...]"""
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from polisim_research import paths
from polisim_research.calibrate import moments
from polisim_research.calibrate2 import MOMENTS, mahalanobis_reference, model_paths

if __name__ == "__main__":
    root = Path(__file__).resolve().parents[1] / "benchmarks/phase2"; out = {"schema": "polisim.study/1", "study": "unchanged-price days in the final evaluations", "status": "post hoc diagnostic; changes no verdict", "evaluations": {}}
    for name in sys.argv[1:] or ["vnindex-final", "sp500-final"]:
        ev = paths.read_json(root / f"{name}.json"); p = ev["protocol"]; cal = paths.read_json(paths.REPO / p["fit_file"]); out["evaluations"][name] = rows = {}
        for model in dict.fromkeys(["A baseline", p["selected_model"]]):
            t = ev["tests"][model]; sim = model_paths(cal["plan"], cal["fits"][model], ev["n"], p["paths"], p["seed"]); M = np.array([moments(s) for s in sim]); m = np.array([t["observed"][k] for k in MOMENTS])
            z = np.array([(s == 0).mean() for s in sim]); full = mahalanobis_reference(M, m)["p"]; assert abs(full - t["predictive"]["p"]) < 1e-9, "stored test not reproduced"
            rows[model] = {"stored_joint_p": t["joint_p"], "unchanged_days": {"median": float(np.median(z)), "q90": float(np.quantile(z, 0.9)), "max": float(z.max())}, "predictive_p": {"all paths": full}, "paths_kept": {"all paths": len(z)}}
            for cut in (0.2, 0.1, 0.07):
                keep = z <= cut
                if keep.sum() >= 50: rows[model]["predictive_p"][f"at most {cut:.0%} unchanged"] = mahalanobis_reference(M[keep], m)["p"]
                rows[model]["paths_kept"][f"at most {cut:.0%} unchanged"] = int(keep.sum())
            print(name, model, rows[model])
    paths.write_json(root / "freeze_check.json", out)
