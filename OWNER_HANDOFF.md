# Owner handoff

Bản tiếng Việt: [docs/HUONG_DAN_CHU_DU_AN.md](docs/HUONG_DAN_CHU_DU_AN.md)

## What you have

PoliSim is a laboratory for asking "what if" questions about a simulated stock market, with a proper record of every experiment. It runs on your computer.

**It has not been shown to behave like a real market, Vietnamese or other.** In Phase II the improved model was tested once each on VN-Index and S&P 500 data it had never seen. It failed on the VN-Index and passed narrowly on the S&P 500. You can use PoliSim to study mechanisms and to teach. You cannot use it to say what T+0 would do in Vietnam.

## Install and start

**Windows.** Install Node.js (LTS version, 22.18 or newer) and Python 3.11 or newer (tick "Add python.exe to PATH"). Then double-click `PoliSim.cmd` in the project folder. The first start takes some minutes and needs the internet. Close the black window to stop.

**Other systems**, or a terminal on Windows. Once:

```bash
node cli/app.ts setup
```

Each time:

```bash
node cli/app.ts start
```

If something is missing, this says what and how to fix it:

```bash
node cli/app.ts doctor
```

## Five things to do

1. **Read the status.** Model validation, first panel: what you may say, what you may not, and which data are already used up.
2. **Set up a market.** Market laboratory for rules, Agent laboratory for traders. Run simulation shows one example market.
3. **Run an experiment.** Experiment studio. Write your question, choose what differs, set a warm-up of at least 20 days, press Run.
4. **Read the result.** Results workbench. Look at the difference and its interval first. "Synthetic" means invented securities.
5. **Export.** Research export, Build package. The ZIP lets someone else repeat the whole study.

Details: [docs/USER_GUIDE.md](docs/USER_GUIDE.md).

## What Phase II found

- **Clustered volatility.** Real markets have calm and wild periods; the old model had none. Eight variants were compared. Only those that receive *news* of changing size show it. None of the four ways in which *trading* could create it worked. So the model can now show the pattern but does not explain it.
- **Final tests: one failed, one narrow pass.** On the VN-Index of 2013 to 2017 the model gets the pattern right, but its swings are too large (1.4% a day instead of 1.0%). Two simple statistical models without any traders passed. On the S&P 500 of 2019 to 2026 it was the only one not rejected, but with a thin margin. One pass out of two does not validate the model. All results: [docs/INDEPENDENT_VALIDATION_V2.md](docs/INDEPENDENT_VALIDATION_V2.md).
- **The old settlement result is withdrawn.** "T+0 gives about 7% more depth" came mostly from the artificial first days of each simulation. With a warm-up it is about 1%.
- **What remains.** In the simulated markets T+0 lowers volatility or leaves it unchanged, by anything from 0% to 23% depending on the market. The hour at which shares become usable matters more than the number of days.
- **Market makers** lose money because prices keep moving against them, not because of fees. If they protect themselves, the market becomes thinner and more volatile.
- **The rules.** Six legal texts were read. The 2022 reform did not shorten T+3 to T+2: it moved the hour from after the close to before noon on the same day.
- **The effect of the 2022 reform** cannot be measured with daily data. The reasons and what would be needed: [docs/EMPIRICAL_REFORM_FEASIBILITY.md](docs/EMPIRICAL_REFORM_FEASIBILITY.md).

## What to trust

| Status | Features |
|---|---|
| Checked by tests on Linux and Windows | Order matching, settlement, accounting, repeatability, experiment design, statistics, data checks, export, every screen |
| Works, but experimental | Traders' behaviour and all default numbers, short selling, margin, halts, the new optional mechanisms |
| Tried and failed | Matching real daily returns, in Phase I and in Phase II |
| Needs data from you | Anything about single Vietnamese shares, real spreads or order books |
| Needs checking by you | The settlement regulation in force since May 2025 and a few start dates, all marked in [docs/PRIMARY_RULES_VERIFICATION.md](docs/PRIMARY_RULES_VERIFICATION.md) |

## What you need to decide or provide

1. **The old stock list is still public.** It is of unknown origin and licence. It is not only in old commits: it is in the current version of `main` and in three old branches, as `app/data/stocks_data.json`, and the old program on `main` needs it to run. This branch no longer uses it, but shares its early history with `main`. Removing it means rewriting `main` and all branches as well. Making the repository private is simpler.

   A second file, from which daily index returns could be worked out, was removed from the history of this branch on 23 December 2026. Commit numbers from Phase II changed: [docs/REWRITTEN_COMMITS.md](docs/REWRITTEN_COMMITS.md). GitHub can keep the old commits reachable by number until its support team deletes them.
2. **Data.** A licensed history of Vietnamese shares with corporate actions and delisted companies, or intraday trades. The index data used here come from unofficial sources for personal use; check their terms before you publish.
3. **Whether to merge.** Everything is on the branch `feature/research-workbench`. `main` is untouched and no pull request was opened. Phase I ended at commit `f567225`.
4. **Vercel.** Your account builds a public preview of the program after every push. The program refuses requests from outside your computer, so the previews are of no use. You may want to switch them off.

Full list of problems: [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md). Self-assessment: [docs/ASSESSMENT_V2.md](docs/ASSESSMENT_V2.md).

## Care

- Your work is in the folder `workspace`. It is not in Git. Make a backup:

```bash
node cli/polisim.ts backup my-backup.zip
```

- Do not put the program on the internet. It has no login.
- After any change, run all checks:

```bash
npm run typecheck && npm run lint && npm test && npm run test:py
```
