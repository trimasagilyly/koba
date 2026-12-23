# Settlement cycle: other population, longer horizon

Replication package for experiment `settlement-robustness-41507ba0e7b5`.

**Hypothesis.** Exploratory follow-up planned after seeing the settlement-only result: do its signs survive with all nine strategies present and with a 30-day horizon? Two-sided.

**Design.** 2 cell(s) x 2 arms (T+2 13:00, T+0) x 60 replications = 240 runs; the same seeds are used in every arm (paired). Kind: controlled. Master seed 20260111.

**Software.** PoliSim engine 3.0.0, commit `c2ec88181e4e7e1719b9ee42fc731fcea7fb442f`, Node v22.24.0, linux/x64. The exact source is in `software/`.

## Primary outcomes

| Outcome | Arm | Control mean | Difference | 95% CI | dz | p (adj.) | n |
|---|---|---|---|---|---|---|---|
| Quoted spread | T+0 | 45.4 | -1.43 | [-1.63, -1.23] | -1.8 | <0.001 | 60 |
| Depth, best 5 levels | T+0 | 3.67e+03 | 309 | [275, 342] | 2.3 | <0.001 | 60 |
| Realised volatility | T+0 | 0.0251 | -0.00315 | [-0.00377, -0.00255] | -1.3 | <0.001 | 60 |
| Pricing error (RMSE) | T+0 | 167 | -8.4 | [-9.83, -7.05] | -1.5 | <0.001 | 60 |
| Change in Gini | T+0 | -0.000191 | -7.67e-05 | [-0.000123, -2.93e-05] | -0.42 | 0.002 | 60 |

Differences are relative to T+2 13:00. Intervals: 95% percentile bootstrap over replications, 5000 resamples, fixed seed. P-values: one-sample t-test on paired differences, Holm (family-wise error) for primary outcomes.

Simulated effects inside this model under its assumptions. They are not estimates of the effect of any real-world policy. See `limitations.md`.

## Reproduce

```bash
bash analysis_scripts/reproduce.sh
```

It re-runs every simulation, compares all 240 result hashes, and repeats the statistics.

## Contents

- `configurations/` - the experiment file (sufficient to rerun) and one full configuration per cell and arm
- `run_metadata/` - seeds, hashes, status and runtime of every run
- `results/` - per-run, per-group and per-security outcomes (CSV and Parquet), metric definitions, full analysis
- `tables/` (CSV, LaTeX), `figures/` (SVG, PDF)
- `data_manifests/`, `validation_report.md`, `limitations.md`, `software/`, `analysis_scripts/`
