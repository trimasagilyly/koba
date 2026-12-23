# Settlement cycle, all else equal

Replication package for experiment `settlement-only-5aee67f58fd6`.

**Hypothesis.** Shortening settlement from T+2 (13:00) to T+1 or T+0, with every other parameter fixed, changes liquidity, price efficiency, volatility or wealth inequality. Two-sided; the null of no effect may stand.

**Design.** 1 cell(s) x 3 arms (T+2 13:00, T+1, T+0) x 200 replications = 600 runs; the same seeds are used in every arm (paired). Kind: controlled. Master seed 20260107.

**Software.** PoliSim engine 3.0.0, commit `cb423e965ecb6bc6bf6a7b13d5d75bc982af080b`, Node v22.24.0, linux/x64. The exact source is in `software/`.

## Primary outcomes

| Outcome | Arm | Control mean | Difference | 95% CI | dz | p (adj.) | n |
|---|---|---|---|---|---|---|---|
| Quoted spread | T+1 | 44.2 | -0.126 | [-0.251, -0.00292] | -0.14 | 0.047 | 200 |
| Quoted spread | T+0 | 44.2 | -0.345 | [-0.47, -0.217] | -0.38 | <0.001 | 200 |
| Depth, best 5 levels | T+1 | 4.98e+03 | 332 | [310, 355] | 2.1 | <0.001 | 200 |
| Depth, best 5 levels | T+0 | 4.98e+03 | 348 | [325, 371] | 2.1 | <0.001 | 200 |
| Realised volatility | T+1 | 0.0181 | -0.000805 | [-0.000975, -0.000645] | -0.68 | <0.001 | 200 |
| Realised volatility | T+0 | 0.0181 | -0.000896 | [-0.00107, -0.000732] | -0.74 | <0.001 | 200 |
| Pricing error (RMSE) | T+1 | 90.5 | -0.764 | [-1.36, -0.157] | -0.18 | 0.027 | 200 |
| Pricing error (RMSE) | T+0 | 90.5 | -1.64 | [-2.3, -0.974] | -0.33 | <0.001 | 200 |
| Change in Gini | T+1 | -5.04e-05 | -1.52e-05 | [-2.33e-05, -7.26e-06] | -0.26 | 0.001 | 200 |
| Change in Gini | T+0 | -5.04e-05 | -1.17e-05 | [-1.98e-05, -3.5e-06] | -0.2 | 0.017 | 200 |

Differences are relative to T+2 13:00. Intervals: 95% percentile bootstrap over replications, 5000 resamples, fixed seed. P-values: one-sample t-test on paired differences, Holm (family-wise error) for primary outcomes.

Simulated effects inside this model under its assumptions. They are not estimates of the effect of any real-world policy. See `limitations.md`.

## Reproduce

```bash
bash analysis_scripts/reproduce.sh
```

It re-runs every simulation, compares all 600 result hashes, and repeats the statistics.

## Contents

- `configurations/` - the experiment file (sufficient to rerun) and one full configuration per cell and arm
- `run_metadata/` - seeds, hashes, status and runtime of every run
- `results/` - per-run, per-group and per-security outcomes (CSV and Parquet), metric definitions, full analysis
- `tables/` (CSV, LaTeX), `figures/` (SVG, PDF)
- `data_manifests/`, `validation_report.md`, `limitations.md`, `software/`, `analysis_scripts/`
