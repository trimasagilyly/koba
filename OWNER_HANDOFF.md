# Owner handoff

Bản tiếng Việt: [docs/HUONG_DAN_CHU_DU_AN.md](docs/HUONG_DAN_CHU_DU_AN.md)

## What you have

PoliSim is now a laboratory for asking "what if" questions about a simulated stock market, with a proper record of every experiment. It runs on your computer.

**It has not been shown to behave like a real market, Vietnamese or other.** You can use it to study mechanisms and to teach. You cannot use it to say what T+0 would do in Vietnam.

## Install and start

Install Node.js 22 and Python 3.11 or newer first. Then, in the project folder, once:

```bash
npm install
```

```bash
python3 -m venv .venv && .venv/bin/pip install -r research/requirements.txt
```

```bash
npm run build
```

Each time:

```bash
npm start
```

Open http://localhost:3000.

## Five things to do

1. **Import data.** Data explorer, Import data. Say where the file came from and match the columns, or download the VN-Index with Download history. Read the report; nothing is fixed behind your back.
2. **Set up a market.** Market laboratory for rules, Agent laboratory for traders. Run simulation shows one example market.
3. **Run an experiment.** Experiment studio. Write your question, choose what differs, press Run. One example market proves nothing; the experiment repeats it many times.
4. **Read the result.** Results workbench. Look at the difference and its interval first. "Synthetic" means invented securities.
5. **Export.** Research export, Build package. The ZIP lets someone else repeat the whole study.

Details: [docs/USER_GUIDE.md](docs/USER_GUIDE.md).

## What to trust

| Status | Features |
|---|---|
| Checked by tests | Order matching, settlement, accounting, repeatability, experiment design, statistics, data checks, export, every screen |
| Works, but experimental | Traders' behaviour and all default numbers, short selling, margin, halts, the five less common trader types |
| Tried and failed | Matching real daily returns. VN-Index: half of the six tests passed on unseen data, and the model was rejected overall. S&P 500: worse than a random walk |
| Needs data from you | Anything about single Vietnamese shares; anything about real spreads or order books |
| Needs checking by you | Trading rules. They come from press and broker reports, not from the regulations. Price limits and tick sizes do match live prices of 18 HOSE stocks; auction priority is unverified |

## What the first study says

In the simulated market, moving from T+2 to T+0 gave about 7% more depth, 5% less volatility and a spread narrower by under 1%. Wealth inequality barely moved. The effects became smaller over a longer period. When we also assumed that traders become more active, which the old version did silently, the effects were several times larger. So the old conclusions came mostly from that hidden assumption.

## What you need to decide or provide

1. **A licensed Vietnamese stock history**, with corporate actions and delisted companies. The software can download index and stock history from a broker service, but its terms of use are unverified. Check them before you publish anything based on it.
2. **The regulations**, to confirm the rules.
3. **Whether to merge.** Everything is on the branch `feature/research-workbench`. `main` is untouched. The starting point is tagged `checkpoint/pre-workbench`.
4. **The bundled stock list** `data/sample/legacy_stocks.json`. Its origin and licence are unknown. Consider removing it before making the project public.

Full list of problems: [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md). Self-assessment: [docs/ASSESSMENT.md](docs/ASSESSMENT.md).

## Care

- Your work is in the folder `workspace`. It is not in git. Back it up.
- Do not put the program on the internet. It has no login.
- After any change, run all checks:

```bash
npm run typecheck && npm run lint && npm test && npm run test:py
```
