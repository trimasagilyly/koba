# PoliSim

A research workbench for market-microstructure experiments with an agent-based, order-driven market. The first application is the settlement cycle of Vietnamese equities.

**Status: the mechanics are tested; the model is not validated against any real market.** Results describe a simulated market under stated assumptions.

## Start

Needs Node.js 22.18+ and Python 3.11+.

```bash
npm install
```

```bash
python3 -m venv .venv && .venv/bin/pip install -r research/requirements.txt
```

```bash
npm run build && npm start
```

Open http://localhost:3000. For the command line:

```bash
node cli/polisim.ts help
```

## Documentation

| Read | For |
|---|---|
| [OWNER_HANDOFF.md](OWNER_HANDOFF.md), [tiếng Việt](docs/HUONG_DAN_CHU_DU_AN.md) | Plain-language overview |
| [USER_GUIDE](docs/USER_GUIDE.md) | How to use every section |
| [SCIENTIFIC_MODEL](docs/SCIENTIFIC_MODEL.md) | Assumptions, trader rules, statistics |
| [KNOWN_LIMITATIONS](docs/KNOWN_LIMITATIONS.md) | Read before citing a result |
| [VALIDATION_REPORT](docs/VALIDATION_REPORT.md), [CALIBRATION](docs/CALIBRATION_METHODOLOGY.md) | Evidence, including what failed |
| [MARKET_RULES](docs/MARKET_RULES.md), [DATA_DICTIONARY](docs/DATA_DICTIONARY.md) | Rules with sources; every setting and outcome |
| [ARCHITECTURE](docs/ARCHITECTURE.md), [REPRODUCIBILITY](docs/REPRODUCIBILITY.md), [PERFORMANCE](docs/PERFORMANCE_REPORT.md) | For developers |
| [ASSESSMENT](docs/ASSESSMENT.md) | Critical self-assessment |

## Checks

```bash
npm run typecheck && npm run lint && npm test && npm run test:py
```

The browser test needs a build and Playwright (`npm run build && npm run test:ui`).
