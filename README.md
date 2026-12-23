# PoliSim

A research workbench for market-microstructure experiments with an agent-based, order-driven market. The first application is the settlement cycle of Vietnamese equities.

**Status: the mechanics are tested; the model is not validated against any real market.** Results describe a simulated market under stated assumptions.

## Start

Needs Node.js 22.18+ and Python 3.11+.

```bash
node cli/app.ts setup
```

```bash
node cli/app.ts start
```

On Windows, double-click `PoliSim.cmd`. Open http://localhost:3000. For the command line:

```bash
node cli/polisim.ts help
```

## Documentation

| Read | For |
|---|---|
| [OWNER_HANDOFF.md](OWNER_HANDOFF.md), [tiếng Việt](docs/HUONG_DAN_CHU_DU_AN.md) | Plain-language overview |
| [USER_GUIDE](docs/USER_GUIDE.md), [WINDOWS](docs/WINDOWS_COMPATIBILITY.md) | How to use it; Windows |
| [KNOWN_LIMITATIONS](docs/KNOWN_LIMITATIONS.md) | Read before citing a result |
| [INDEPENDENT_VALIDATION_V2](docs/INDEPENDENT_VALIDATION_V2.md), [ASSESSMENT_V2](docs/ASSESSMENT_V2.md) | Does it resemble a market? Self-assessment |
| [PHASE_II_MODEL_AUDIT](docs/PHASE_II_MODEL_AUDIT.md) | What was wrong and why |
| [SCIENTIFIC_MODEL](docs/SCIENTIFIC_MODEL.md), [VOLATILITY_MECHANISMS](docs/VOLATILITY_MECHANISMS.md), [MARKET_MAKER_ECONOMICS](docs/MARKET_MAKER_ECONOMICS.md) | Assumptions and mechanisms |
| [CALIBRATION_PROTOCOL_V2](docs/CALIBRATION_PROTOCOL_V2.md), [PARAMETER_IDENTIFIABILITY](docs/PARAMETER_IDENTIFIABILITY.md) | Estimation and its limits |
| [SETTLEMENT_ROBUSTNESS_V2](docs/SETTLEMENT_ROBUSTNESS_V2.md) | What settlement rules do in the model |
| [EMPIRICAL_REFORM_FEASIBILITY](docs/EMPIRICAL_REFORM_FEASIBILITY.md) | Can the effect of the 2022 reform be measured? |
| [PRIMARY_RULES_VERIFICATION](docs/PRIMARY_RULES_VERIFICATION.md), [MARKET_RULES](docs/MARKET_RULES.md), [DATA_SOURCE_FEASIBILITY](docs/DATA_SOURCE_FEASIBILITY.md), [DATA_DICTIONARY](docs/DATA_DICTIONARY.md) | Rules, data, settings |
| [REWRITTEN_COMMITS](docs/REWRITTEN_COMMITS.md) | Old and new commit numbers |
| [ARCHITECTURE](docs/ARCHITECTURE.md), [REPRODUCIBILITY](docs/REPRODUCIBILITY.md), [PERFORMANCE](docs/PERFORMANCE_REPORT.md) | For developers |
| Phase I: [VALIDATION_REPORT](docs/VALIDATION_REPORT.md), [CALIBRATION](docs/CALIBRATION_METHODOLOGY.md), [ASSESSMENT](docs/ASSESSMENT.md) | History, unchanged results |

## Checks

```bash
npm run typecheck && npm run lint && npm test && npm run test:py
```

The browser test needs a build and Playwright (`npm run build && npm run test:ui`).
