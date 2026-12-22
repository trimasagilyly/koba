# Settlement cycle x market conditions

Replication package for experiment `settlement-interactions-4c87a2c7db75`.

**Hypothesis.** The effect of T+0 versus T+2 depends on market-maker share, wealth concentration, transaction costs, maker risk aversion, participation, price band and liquidity shocks. Two-sided for every interaction.

**Design.** 16 cell(s) x 2 arms (T+2 13:00, T+0) x 40 replications = 1280 runs; the same seeds are used in every arm (paired). Kind: controlled. Master seed 20260107.

**Software.** PoliSim engine 3.0.0, commit `cb423e965ecb6bc6bf6a7b13d5d75bc982af080b`, Node v22.24.0, linux/x64. The exact source is in `software/`.

## Primary outcomes

| Outcome | Arm | Control mean | Difference | 95% CI | dz | p (adj.) | n |
|---|---|---|---|---|---|---|---|
| Quoted spread | T+0 | 45 | -0.321 | [-0.408, -0.235] | -1.1 | <0.001 | 40 |
| Depth, best 5 levels | T+0 | 4.67e+03 | 246 | [218, 274] | 2.7 | <0.001 | 40 |
| Realised volatility | T+0 | 0.0209 | -0.000905 | [-0.00114, -0.00069] | -1.2 | <0.001 | 40 |
| Pricing error (RMSE) | T+0 | 101 | -1.48 | [-2.27, -0.743] | -0.59 | 0.001 | 40 |
| Change in Gini | T+0 | -0.000178 | -8.3e-06 | [-1.94e-05, 1.63e-06] | -0.24 | 0.136 | 40 |

Differences are relative to T+2 13:00. Intervals: 95% percentile bootstrap over replications, 5000 resamples, fixed seed. P-values: one-sample t-test on paired differences, Holm (family-wise error) for primary outcomes.

Simulated effects inside this model under its assumptions. They are not estimates of the effect of any real-world policy. See `limitations.md`.

## Reproduce

```bash
bash analysis_scripts/reproduce.sh
```

It re-runs every simulation, compares all 1280 result hashes, and repeats the statistics.

## Contents

- `configurations/` - the experiment file (sufficient to rerun) and one full configuration per cell and arm
- `run_metadata/` - seeds, hashes, status and runtime of every run
- `results/` - per-run, per-group and per-security outcomes (CSV and Parquet), metric definitions, full analysis
- `tables/` (CSV, LaTeX), `figures/` (SVG, PDF)
- `data_manifests/`, `validation_report.md`, `limitations.md`, `software/`, `analysis_scripts/`
