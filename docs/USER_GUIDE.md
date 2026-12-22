# User guide

## Install

You need Node.js 22.18 or newer and Python 3.11 or newer. In the project folder:

```bash
node cli/app.ts setup
```

On Windows, double-click `PoliSim.cmd` instead: it installs on first use and then starts. See [WINDOWS_COMPATIBILITY.md](WINDOWS_COMPATIBILITY.md).

## Start

```bash
node cli/app.ts start
```

The browser opens by itself. Stop with Ctrl-C. Experiments already running continue in the background.

## The sections

| Section | Use it to |
|---|---|
| Research home | See experiments, datasets, jobs, calibration status; save and reopen projects |
| Data explorer | Import CSV or Parquet, read the quality report, run SQL, view diagnostics, attest a dataset |
| Market laboratory | Set market rules, run one market, step through the order book, see the source of every rule |
| Agent laboratory | Set how many traders, how wealthy, how active, and how each strategy behaves |
| Experiment studio | Define control, treatments, factors, replications and outcomes; run or resume |
| Model validation | See what the model may be used for, which data are already spent, how the variants compare and where they fail |
| Results workbench | Effects, conditions, distributions, trader groups, single runs, methods |
| Research export | Tables, figures and the replication package |

Dotted underlines open a definition. Every chart offers its table, CSV and SVG.

## Import data

1. Data explorer, **Import data**, choose the file.
2. Choose the kind. For daily prices use `ohlcv`; it needs symbol, date and close.
3. Match your columns to the expected names.
4. State the source, licence, currency, price unit (1000 if prices are in thousand VND) and whether prices are adjusted. Unknown is an acceptable answer; a guess is not.
5. Read the quality report. Nothing is corrected for you. Fix the source file and import again.

The original file is kept with its checksum. A dataset with failed checks cannot feed a simulation or be attested.

The same from the command line:

```bash
node cli/polisim.ts data import prices.csv --name hose --kind ohlcv --source "Where it came from" --license "Its terms" --currency VND --price-unit 1000 --map symbol=Ticker --map date=Date --map close=Close --set exchange=HOSE --band-pct 7
```

**Use in the draft market** takes the last price and volatility from the data. You must enter the shares outstanding.

### Vietnamese history

**Download history** in the data explorer fetches a daily index or stock series from the chart service of VNDIRECT. It is unofficial and its terms are not verified: keep the data on your computer. From the command line:

```bash
node cli/polisim.ts data provider vndirect-daily --symbol VNINDEX --to 2026-12-22
```

## Run an experiment

1. Write a hypothesis. It is required.
2. Choose the base market, the control and the treatments.
3. List the treatment variables. If arms differ in anything else, the design is refused as confounded.
4. Add factors to test whether the effect depends on conditions.
5. Choose replications. "Detectable" in the results tells you the smallest effect your design could reliably find.
6. Run, then analyse.

From the command line:

```bash
node cli/polisim.ts run settlement-only
```

```bash
node cli/polisim.ts analyze <experiment-id>
```

```bash
node cli/polisim.ts export <experiment-id>
```

Settlement-only is 600 runs, about half a minute on four CPUs. An interrupted experiment resumes when you run it again.

## Read the results

- **Difference**: treatment minus control, in the unit shown.
- **95% interval**: simulation uncertainty only. It does not include doubt about the model.
- **dz**: the difference divided by its standard deviation across replications.
- **Adjusted p**: corrected for testing several outcomes. More replications make any effect significant, so judge the size.
- **Synthetic** next to a study means that no real securities were involved.

## Calibrate

A plan is a JSON file; `research/plans/` holds two complete examples, for the VN-Index and the S&P 500.

```bash
node cli/polisim.ts data provider arch-index
```

```bash
node cli/polisim.ts calibrate research/plans/sp500-daily.json
```

This takes about four minutes. The test window is meant to be used once.

## If something fails

| Message | Do this |
|---|---|
| Python not ready (status bar) | Create `.venv` as above, or set `POLISIM_PYTHON` |
| The configuration is invalid | The panel lists every problem and its setting |
| CONFOUNDED | Remove the undeclared difference, or declare it and choose the behavioural kind |
| locked | Another process is running this experiment; wait or cancel it |

Your work is in `workspace/`. Back up that folder. Set `POLISIM_HOME` to keep it elsewhere.
