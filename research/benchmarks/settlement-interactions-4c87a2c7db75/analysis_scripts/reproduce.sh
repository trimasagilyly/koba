#!/usr/bin/env bash
# Rebuilds every simulation from the stored specification and compares result hashes, then repeats the statistics.
# Needs Node.js >= 22.18 and, for the statistics, Python >= 3.11 with software/research/requirements.txt.
set -euo pipefail
cd "$(dirname "$0")/.."
export POLISIM_HOME="$PWD/reproduction"
ID="settlement-interactions-4c87a2c7db75"
rm -rf "$POLISIM_HOME"
node software/cli/polisim.ts run configurations/experiment.json
node analysis_scripts/compare.ts "$ID"
PY="${POLISIM_PYTHON:-python3}"
if "$PY" -c "import scipy, pandas, matplotlib, duckdb" 2>/dev/null; then
  PYTHONPATH=software/research "$PY" -m polisim_research analyze "$ID"
  cmp "$POLISIM_HOME/experiments/$ID/analysis/effects.csv" tables/effects.csv && echo "STATISTICS MATCH"
else
  echo "Python packages missing: simulations verified, statistics skipped"
fi
