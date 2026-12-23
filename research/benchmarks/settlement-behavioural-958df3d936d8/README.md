# Settlement with assumed behavioural responses

Replication package for experiment `settlement-behavioural-958df3d936d8`.

**Hypothesis.** If traders ALSO became more active and makers quoted tighter under T+0 (assumed, not estimated), outcomes would differ from the settlement-only effect. Decomposes the bundle hidden inside the original PoliSim comparison.

**Design.** 1 cell(s) x 4 arms (T+2 13:00, T+0 only, Behaviour only, T+0 and behaviour) x 200 replications = 800 runs; the same seeds are used in every arm (paired). Kind: behavioural. Master seed 20260107.

**Software.** PoliSim engine 3.0.0, commit `cb423e965ecb6bc6bf6a7b13d5d75bc982af080b`, Node v22.24.0, linux/x64. The exact source is in `software/`.

## Primary outcomes

| Outcome | Arm | Control mean | Difference | 95% CI | dz | p (adj.) | n |
|---|---|---|---|---|---|---|---|
| Quoted spread | T+0 only | 44.2 | -0.345 | [-0.47, -0.217] | -0.38 | <0.001 | 200 |
| Quoted spread | Behaviour only | 44.2 | -4.07 | [-4.21, -3.91] | -3.7 | <0.001 | 200 |
| Quoted spread | T+0 and behaviour | 44.2 | -4.41 | [-4.57, -4.25] | -3.8 | <0.001 | 200 |
| Depth, best 5 levels | T+0 only | 4.98e+03 | 348 | [325, 371] | 2.1 | <0.001 | 200 |
| Depth, best 5 levels | Behaviour only | 4.98e+03 | 657 | [637, 677] | 4.5 | <0.001 | 200 |
| Depth, best 5 levels | T+0 and behaviour | 4.98e+03 | 1.09e+03 | [1.06e+03, 1.12e+03] | 5.7 | <0.001 | 200 |
| Realised volatility | T+0 only | 0.0181 | -0.000896 | [-0.00107, -0.000732] | -0.74 | <0.001 | 200 |
| Realised volatility | Behaviour only | 0.0181 | -0.00502 | [-0.00528, -0.00476] | -2.7 | <0.001 | 200 |
| Realised volatility | T+0 and behaviour | 0.0181 | -0.00573 | [-0.006, -0.00545] | -2.9 | <0.001 | 200 |
| Pricing error (RMSE) | T+0 only | 90.5 | -1.64 | [-2.3, -0.974] | -0.33 | <0.001 | 200 |
| Pricing error (RMSE) | Behaviour only | 90.5 | -1.59 | [-2.53, -0.65] | -0.23 | 0.002 | 200 |
| Pricing error (RMSE) | T+0 and behaviour | 90.5 | -2.04 | [-3.04, -1.09] | -0.29 | <0.001 | 200 |
| Change in Gini | T+0 only | -5.04e-05 | -1.17e-05 | [-1.98e-05, -3.5e-06] | -0.2 | 0.006 | 200 |
| Change in Gini | Behaviour only | -5.04e-05 | 4.57e-05 | [2.52e-05, 6.66e-05] | 0.31 | <0.001 | 200 |
| Change in Gini | T+0 and behaviour | -5.04e-05 | 4.55e-05 | [2.47e-05, 6.72e-05] | 0.3 | <0.001 | 200 |

Differences are relative to T+2 13:00. Intervals: 95% percentile bootstrap over replications, 5000 resamples, fixed seed. P-values: one-sample t-test on paired differences, Holm (family-wise error) for primary outcomes.

Simulated effects inside this model under its assumptions. They are not estimates of the effect of any real-world policy. See `limitations.md`.

## Reproduce

```bash
bash analysis_scripts/reproduce.sh
```

It re-runs every simulation, compares all 800 result hashes, and repeats the statistics.

## Contents

- `configurations/` - the experiment file (sufficient to rerun) and one full configuration per cell and arm
- `run_metadata/` - seeds, hashes, status and runtime of every run
- `results/` - per-run, per-group and per-security outcomes (CSV and Parquet), metric definitions, full analysis
- `tables/` (CSV, LaTeX), `figures/` (SVG, PDF)
- `data_manifests/`, `validation_report.md`, `limitations.md`, `software/`, `analysis_scripts/`
