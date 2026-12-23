# Reproducibility

## Guarantee

The same engine version, configuration and seed give the same result, bit for bit. This is tested across repeated runs, serial and parallel execution, worker counts, and Chromium against Node.

- Randomness comes from one generator keyed by seed, purpose, step and agent.
- The engine never reads the clock. A test scans the source for wall-clock and ambient randomness calls.
- Money and shares are integers.
- Results are hashed with SHA-256 over canonical JSON. An event digest covers every order, trade, cancellation and rejection.

**Limit.** The engine uses `Math.exp`, `Math.log` and similar functions, whose last digit may differ between JavaScript engines. All of it runs on V8. The golden event digests agree on Linux and on Windows Server (GitHub Actions, every push). macOS, ARM and other JavaScript engines are untested; a difference would appear as a hash mismatch, not silently.

## Check a study

```bash
node cli/polisim.ts verify <experiment-id>
```

Repeats every run and compares hashes. `--sample 20` checks a sample.

## Rebuild from a package

Unpack the ZIP somewhere else and run:

```bash
node analysis_scripts/reproduce.ts
```

It uses only the source code inside the package, repeats all runs, compares hashes, repeats the statistics and compares the effects table byte for byte.

## Replay one run

```bash
node cli/polisim.ts simulate vn-baseline --log run.ndjson
```

```bash
node cli/polisim.ts replay run.ndjson
```

The log holds every order and cancellation. Replay feeds them to the exchange without the traders and must reach the same digest.

## What was reproduced

| Study | Runs | Repeated and compared | Mismatches |
|---|---|---|---|
| settlement-only | 600 | 600, and again from the unpacked package | 0 |
| settlement-behavioural | 800 | 800 | 0 |
| settlement-interactions | 1,280 | 1,280 | 0 |
| settlement-robustness | 240 | 240 | 0 |
| release-time (Phase II) | 300 | 300, from the unpacked package alone | 0 |

The VN-Index calibration was also run twice with identical numbers.

In Phase II both calibrations were repeated from a clean copy of commit `f567225`, again with identical numbers. The full studies ran only on the machine that produced them; the test suite and a small package rebuild also run on GitHub's Linux and Windows machines. **No outside person has reproduced them yet.**

## Changing the science

A change to `core/` that alters results needs a new `ENGINE_VERSION` in `core/version.ts` and a new value in `tests/golden.json`. The golden test fails otherwise. Every run stores its engine version and git commit, and flags uncommitted changes.
