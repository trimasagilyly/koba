"""Self-contained replication package: specification, engine source, raw results, statistics and a script that rebuilds and checks them."""
from __future__ import annotations

import shutil, zipfile
from pathlib import Path

import pandas as pd

from . import paths
from .analyze import NOTE, analyze

SCRIPT = """#!/usr/bin/env bash
# Rebuilds every simulation from the stored specification and compares result hashes, then repeats the statistics.
# Needs Node.js >= 22.18 and, for the statistics, Python >= 3.11 with software/research/requirements.txt.
set -euo pipefail
cd "$(dirname "$0")/.."
export POLISIM_HOME="$PWD/reproduction"
ID="{id}"
rm -rf "$POLISIM_HOME"
node software/cli/polisim.ts run configurations/experiment.json
node analysis_scripts/compare.ts "$ID"
PY="${{POLISIM_PYTHON:-python3}}"
if "$PY" -c "import scipy, pandas, matplotlib, duckdb" 2>/dev/null; then
  PYTHONPATH=software/research "$PY" -m polisim_research analyze "$ID"
  cmp "$POLISIM_HOME/experiments/$ID/analysis/effects.csv" tables/effects.csv && echo "STATISTICS MATCH"
else
  echo "Python packages missing: simulations verified, statistics skipped"
fi
"""
COMPARE = """// Compares every recomputed run with the published result hash.
import { readFileSync } from "node:fs";
const id = process.argv[2], want = JSON.parse(readFileSync("run_metadata/result_hashes.json", "utf8")) as Record<string, string>;
let bad = 0;
for (const [run, hash] of Object.entries(want)) {
  const got = JSON.parse(readFileSync(`reproduction/experiments/${id}/runs/${run}.json`, "utf8")).result_hash;
  if (got !== hash) { bad++; console.error(`MISMATCH ${run}: ${got} != ${hash}`); }
}
console.log(bad ? `${bad} of ${Object.keys(want).length} runs differ` : `ALL ${Object.keys(want).length} RUNS MATCH`);
process.exitCode = bad ? 1 : 0;
"""


def md_table(df: pd.DataFrame) -> str:
    esc = lambda v: str(v).replace("|", "\\|")
    return "\n".join(["| " + " | ".join(map(esc, df.columns)) + " |", "|" + "---|" * df.shape[1], *("| " + " | ".join(map(esc, r)) + " |" for r in df.itertuples(index=False))])


def export(id: str) -> Path:
    src = paths.EXPERIMENTS / paths.safe_id(id)
    status = paths.read_json(src / "status.json")
    if status["state"] != "completed":
        raise SystemExit(f"error: experiment is {status['state']} ({status['completed']}/{status['total']} runs). Complete it before exporting.")
    res = analyze(id)
    man, spec = paths.read_json(src / "manifest.json"), paths.read_json(src / "experiment.json")
    out = paths.HOME / "exports" / id
    shutil.rmtree(out, ignore_errors=True)
    for d in ("configurations", "data_manifests", "run_metadata", "results", "tables", "figures", "analysis_scripts"):
        (out / d).mkdir(parents=True)
    shutil.copy(src / "manifest.json", out / "experiment_manifest.json")
    shutil.copy(src / "experiment.json", out / "configurations/experiment.json")
    hashes, meta, configs, bad = {}, [], {}, []
    for f in sorted((src / "runs").glob("*.json")):
        r = paths.read_json(f)
        hashes[r["run_id"]] = r["result_hash"]
        key = f"cell{r['cell']:03d}-arm{r['arm_index']}"
        if key not in configs:
            configs[key] = 1
            paths.write_json(out / f"configurations/{key}.json", r["configuration"])
        meta.append({k: r[k] for k in ("run_id", "cell", "cell_label", "arm", "replication", "random_seed", "configuration_hash", "result_hash", "model_version", "git_commit", "execution_status", "validation_status", "runtime_ms")})
        if r["validation_status"] != "passed":
            bad.append(r["run_id"])
    if len(hashes) != man["design"]["total_runs"]:
        raise SystemExit(f"error: {len(hashes)} run files but {man['design']['total_runs']} planned")
    paths.write_json(out / "run_metadata/result_hashes.json", hashes)
    pd.DataFrame(meta).to_csv(out / "run_metadata/runs.csv", index=False)
    for t in ("runs", "groups", "securities", "daily_prices"):
        shutil.copy(src / f"tables/{t}.csv", out / "results")
        pd.read_csv(src / f"tables/{t}.csv").to_parquet(out / f"results/{t}.parquet", index=False)
    shutil.copy(src / "tables/metrics.json", out / "results/metric_definitions.json")
    a = src / "analysis"
    shutil.copy(a / "analysis.json", out / "results")
    for f in [*a.glob("*.csv"), *a.glob("*.tex")]:
        shutil.copy(f, out / "tables")
    for f in (a / "figures").iterdir():
        shutil.copy(f, out / "figures")
    ds = man["dataset_id"]
    if ds:
        for n in ("manifest.json", "quality.json"):
            shutil.copy(paths.DATASETS / ds / n, out / f"data_manifests/{ds}-{n}")
    else:
        paths.write_text(out / "data_manifests/README.md", "The market in this experiment is synthetic. No empirical dataset was used.\n")
    soft = out / "software"
    ig = shutil.ignore_patterns("__pycache__", ".pytest_cache", "tests")
    for d in ("core", "cli", "experiments", "research"):
        shutil.copytree(paths.REPO / d, soft / d, ignore=ig)
    paths.write_json(soft / "package.json", {"name": "polisim-engine-snapshot", "private": True, "type": "module", "engines": {"node": ">=22.18"}})
    sc = out / "analysis_scripts"
    paths.write_text(sc / "reproduce.sh", SCRIPT.format(id=id))
    (sc / "reproduce.sh").chmod(0o755)
    paths.write_text(sc / "compare.ts", COMPARE)
    paths.write_text(sc / "README.md", "`reproduce.sh` re-runs everything. Statistics, tables and figures are produced by `software/research/polisim_research/analyze.py` and `figures.py`.\n")
    d = man["design"]
    paths.write_text(out / "validation_report.md", f"""# Validation report

| Check | Result |
|---|---|
| Runs completed | {status['completed']} of {status['total']} |
| Runs violating cash or share conservation | {len(bad)} |
| Runs excluded from the analysis | {res['runs_excluded_accounting']} |
| Arms differ only in declared variables | enforced at planning ({man['kind']}); see "differences" in experiment_manifest.json |
| Market data | {man['universe_status']} |
| Uncommitted engine changes when run | {'yes - use the bundled software/ snapshot' if man['git_dirty'] else 'no'} |

Conservation and reproducibility show that the software does what it says. They do not show that the model resembles a real market.
""")
    paths.write_text(out / "limitations.md", f"""# Limitations

- {NOTE}
- Market data status: **{man['universe_status']}**. Default parameters are plausible assumptions, not estimates, unless a calibration is cited.
- Agents follow fixed rules. They do not learn or adapt to the policy, so long-run behavioural responses are absent unless configured explicitly.
- Statistical significance measures Monte Carlo precision only. It can be made arbitrarily strong by adding replications.
- The latent fundamental value is exogenous; pricing error has no direct empirical counterpart.
{"- Fractional design. " + "; ".join(d['aliases']) + ". Two-factor interactions with the treatment may be aliased with higher-order terms." if d['fraction'] else ""}
""")
    prim = pd.read_csv(a / "table_primary.csv", dtype=str, keep_default_na=False)
    paths.write_text(out / "README.md", f"""# {man['title']}

Replication package for experiment `{id}`.

**Hypothesis.** {man['hypothesis']}

**Design.** {d['cells']} cell(s) x {len(d['arms'])} arms ({', '.join(d['arms'])}) x {d['replications']} replications = {d['total_runs']} runs; {'the same seeds are used in every arm (paired)' if d['paired'] else 'independent seeds'}. Kind: {man['kind']}. Master seed {spec['masterSeed']}.

**Software.** PoliSim engine {man['engine_version']}, commit `{man['git_commit']}`, Node {man['node_version']}, {man['platform']}. The exact source is in `software/`.

## Primary outcomes

{md_table(prim)}

Differences are relative to {res['control']}. Intervals: {res['methods']['interval']}. P-values: {res['methods']['test']}, {res['methods']['multiplicity'].split(';')[0]}.

{NOTE} See `limitations.md`.

## Reproduce

```bash
bash analysis_scripts/reproduce.sh
```

It re-runs every simulation, compares all {len(hashes)} result hashes, and repeats the statistics.

## Contents

- `configurations/` - the experiment file (sufficient to rerun) and one full configuration per cell and arm
- `run_metadata/` - seeds, hashes, status and runtime of every run
- `results/` - per-run, per-group and per-security outcomes (CSV and Parquet), metric definitions, full analysis
- `tables/` (CSV, LaTeX), `figures/` (SVG, PDF)
- `data_manifests/`, `validation_report.md`, `limitations.md`, `software/`, `analysis_scripts/`
""")
    z = paths.HOME / "exports" / f"{id}.zip"
    with zipfile.ZipFile(z, "w", zipfile.ZIP_DEFLATED) as f:
        for p in sorted(out.rglob("*")):
            if p.is_file():
                f.write(p, f"{id}/{p.relative_to(out)}")
    return out
