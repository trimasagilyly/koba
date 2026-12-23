# Performance report

Measured with `node scripts/benchmark.ts` on an otherwise idle 4-CPU virtual machine (Intel Xeon 2.10 GHz, 17 GB memory, Node 22.24.0), engine 3.0.0. Raw numbers: `docs/performance.json`. Each case runs in its own process: one warm-up run, then five timed runs with different seeds. Timings on this shared machine varied by about 20-40% between sessions.

## One run

| Case | Steps | Median ms | Range ms | Events per second | Peak memory MB |
|---|---|---|---|---|---|
| Tiny (60 agents, 1 security, 2 days) | 510 | 10 | 8-30 | 723,000 | 89 |
| Vietnam-style baseline (500 agents, 3 securities, 10 days) | 2,550 | 151 | 125-178 | 1,106,000 | 144 |
| All nine strategies (500 agents, 3 securities, 10 days) | 2,550 | 122 | 117-151 | 1,174,000 | 139 |
| Original dimensions (1,000 agents, 50 securities, 2 days) | 510 | 99 | 78-138 | 585,000 | 152 |

An event is an accepted order, trade, cancellation or rejection.

## Scaling

| Agents (50 securities) | Median ms | | Securities (1,000 agents) | Median ms |
|---|---|---|---|---|
| 250 | 44 | | 10 | 68 |
| 500 | 70 | | 25 | 83 |
| 1,000 | 99 | | 50 | 99 |
| 2,000 | 220 | | | |
| 4,000 | 447 | | | |

Time grows roughly in proportion to agents. More securities cost little at a fixed number of agents, because each agent still acts once per activation.

## Batches

90 repeated-seed runs of the baseline.

| Workers | Seconds | Runs per second | Speed-up | Memory MB |
|---|---|---|---|---|
| 1 | 16.9 | 5.3 | 1.0 | 186 |
| 2 | 8.8 | 10.2 | 1.9 | 291 |
| 3 | 6.0 | 15.1 | 2.8 | 384 |
| 4 | 5.5 | 16.5 | 3.1 | 458 |

The default leaves one CPU free. Real studies took: 600 runs in 31 s, 800 in 41 s, 1,280 in 75 s (3 workers, including writing results).

## Original engine

510 ticks of the original logic, ported to run without the browser (`tests/legacy/harness.ts`), took a median of 5.4 s (3 timed runs, 181 MB) with 1,000 agents and 50 securities.

**This is not a like-for-like comparison and no speed-up factor is claimed.** The two engines do different work per step: a tick does not mean the same span of time, different numbers of agents act, and the original skips balance reservation, exact accounting and most measurements. The numbers only show that the new engine is not slower at the original dimensions.
