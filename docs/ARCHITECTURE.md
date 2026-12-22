# Architecture

PoliSim 3 has one simulation engine. The command line, the experiment runner, the calibration code and the browser all call the same files in `core/`.

```
core/          simulation engine. Pure TypeScript: no React, no Node API, no wall clock, no Math.random
experiments/   design, seeds, worker pool, run registry, resume, verification
cli/           app.ts (install, start, stop), polisim.ts (command line), job.ts (background jobs started by the interface)
research/      Python: data import and checks, econometrics, inference, calibration, export
  registry/    which data windows were used, and which are sealed
  protocols/   frozen evaluation protocols
  studies/     scripts behind the Phase II documents; results in benchmarks/phase2/
app/           Next.js interface (pages, charts) and local HTTP routes under app/api
tests/         engine, experiment, defect and browser tests; tests/legacy holds the frozen original engine
workspace/     everything you produce (not in git): datasets, experiments, calibrations, exports, projects, jobs
```

## Engine

| File | Responsibility |
|---|---|
| `config.ts`, `paramDefs.ts` | Configuration type, validation (all problems reported at once), hashes, definitions of every setting |
| `clock.ts` | Trading dates, sessions, settlement due times |
| `rng.ts` | xoshiro128** generator with a separate stream per (seed, purpose, step, agent) |
| `book.ts`, `exchange.ts` | Price-time order book, order checks, balance reservation, matching, auctions |
| `ledger.ts` | Cash, shares, settlement claims, profit and loss, conservation audit |
| `agents.ts` | The nine trading strategies |
| `dynamics.ts` | Optional day-to-day mechanisms: news volatility, attention, switching, order flow, reacting makers |
| `sim.ts` | The step loop, fundamentals, shocks, halts, event digest, replay |
| `recorder.ts`, `stats.ts`, `metricDefs.ts` | Outcomes and their definitions |

One step does, in order: open the day (new reference price and band), settle claims that are due, move the fundamental value, apply shocks, end expired halts, expire old orders, let activated agents act in random order, uncross the auction if it ends, update public market data, check halts, record, close the day (cancel orders, audit the ledger).

## Data flow

1. A **configuration** (JSON) fully determines a run together with its seed.
2. An **experiment** file lists arms, factors, replications and outcomes. `experiments/design.ts` expands it into runs and refuses a "controlled" design whose arms differ in undeclared settings.
3. Workers execute runs. Each run is one file, written atomically. A rerun skips valid files, so stopping is safe.
4. Python reads the run files, writes `tables/` and `analysis/`, and builds the export.

## Interface

Pages run in the browser. The market laboratory runs the engine in a Web Worker. Long work (experiments, analysis, export, calibration) is a detached process whose state is a JSON file, so closing the browser does not stop it.

The server listens on 127.0.0.1 only. It checks the Host header, requires a custom header on every request that changes something, and refuses paths outside the workspace. There are no accounts. **Do not expose it to a network.**

## Decisions

- **One TypeScript engine, not a Python rewrite.** The browser and batch runs must agree exactly; a test compares their digests.
- **Files, not a database server.** Studies stay readable, copyable and easy to archive. DuckDB and Parquet serve queries.
- **Versioned science.** `core/version.ts` holds the engine version. A golden test fails if results change without a new version.
