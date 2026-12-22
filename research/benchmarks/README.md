# Stored studies

Outputs of studies run with engine 3.0.0. All settlement studies use synthetic securities. They describe the model, not a market. Summary: `docs/VALIDATION_REPORT.md`.

| Folder | Content |
|---|---|
| `settlement-only-5aee67f58fd6` (and `.zip`) | T+2, T+1, T+0 with all else equal, 600 runs. The ZIP is the complete replication package |
| `settlement-interactions-4c87a2c7db75` | T+0 against T+2 under seven factors, 1,280 runs |
| `settlement-behavioural-958df3d936d8` | Settlement and assumed behaviour separated, 800 runs |
| `settlement-robustness-41507ba0e7b5` | All nine strategies, 10 and 30 days, 240 runs, exploratory |
| `vnindex-daily-073fc7ddf43b` | Calibration to daily VN-Index returns, plan committed in advance. **Not validated**. Prices are not included |
| `sp500-daily-779a38a474d0` | Calibration to daily S&P 500 returns. **Not validated** |
| `phase2/release-time-006b149d49bc.zip` | Settlement lag against hour of release, confirmatory, 300 runs, complete package |
| `phase2/*.json` | Other Phase II studies; the script of each has the same name in `research/studies/` |

The folders omit the engine source and Parquet copies that a full package contains. To rebuild a full package, run the study again and export it:

```bash
node cli/polisim.ts run research/benchmarks/settlement-robustness-41507ba0e7b5/configurations/experiment.json
```
