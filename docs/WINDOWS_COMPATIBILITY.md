# Windows

## Start

1. Install the LTS version of Node.js from https://nodejs.org (22.18 or newer).
2. Install Python 3.11 or newer from https://www.python.org and tick "Add python.exe to PATH".
3. Double-click `PoliSim.cmd` in the project folder.

The first start installs what is missing, builds the application and needs the internet. Later starts take a few seconds. The browser opens by itself. Close the black window to stop PoliSim.

The same steps in a terminal, on any system:

```bash
node cli/app.ts doctor
```

```bash
node cli/app.ts setup
```

```bash
node cli/app.ts start
```

```bash
node cli/app.ts stop
```

`doctor` lists each requirement, what was found and how to fix it.

## What was verified, and where

| Check | Linux | Windows |
|---|---|---|
| Installation, build, start and stop | this environment and GitHub Actions | GitHub Actions, `windows-latest` (Windows Server) |
| Engine, experiment and platform tests | yes | yes, with the same event digests |
| Python tests | yes | yes |
| Interface test in a real browser | yes | yes |
| Double-click on `PoliSim.cmd`, automatic opening of the browser | n/a | **not verified**: needs a person at a desktop |
| Windows 10 or 11 on a home computer, other languages, virus scanners | n/a | **not verified** |
| macOS | **not verified** | |

Results of every push: https://github.com/trimasagilyly/koba/actions. The table at the end of this page records the runs this version was checked with.

## What differs on Windows, and what was done

| Difference | Treatment |
|---|---|
| Python is `python`, the virtual environment is `.venv\Scripts` | one lookup in `experiments/platform.ts` |
| The local code page breaks Vietnamese text | Python always runs in UTF-8 mode |
| A file that another program has open cannot be replaced | writing retries for about a second, then reports the error |
| Programs cannot be asked to stop by signal | jobs are cancelled through a file; an experiment finishes its current runs and can be resumed |
| Git may change line ends, which changes file hashes | `.gitattributes` keeps the same bytes on every system |
| No bash | replication packages are rebuilt with `node analysis_scripts/reproduce.ts` |

## Backup

Your work is in the folder `workspace`, which is not in Git.

```bash
node cli/polisim.ts backup my-backup.zip
```

```bash
node cli/polisim.ts restore my-backup.zip --to new-folder
```

Every file is stored with its checksum. Restoring checks all of them first and never overwrites: the target must be empty. To work with the restored folder, set `POLISIM_HOME` to it. A backup may contain market data that you must not pass on.

## When something goes wrong

- **A job failed.** Research home, Jobs: click its name to read the message. Nothing else is affected.
- **The computer was switched off during an experiment.** Start PoliSim and run the experiment again: finished runs are kept.
- **Port 3000 is taken.** The next free port is used and shown.

## Recorded runs

Each run installs from scratch, then does type check, lint, Node tests, Python tests, build and the browser test on both systems.

| Commit | Ubuntu | Windows | |
|---|---|---|---|
| [fd8001d](https://github.com/trimasagilyly/koba/actions/runs/51129219930) | passed | **failed** | the package rebuild needed bash; replaced |
| [6c893c1](https://github.com/trimasagilyly/koba/actions/runs/51130148617) | **failed** | **failed** | one outdated test, fixed in the next commit |
| [c563d8a](https://github.com/trimasagilyly/koba/actions/runs/51130337547) | passed | passed | |
| [e850d68](https://github.com/trimasagilyly/koba/actions/runs/51131135194) | passed | passed | |
| [bea5053](https://github.com/trimasagilyly/koba/actions/runs/51132260539) | passed | passed | |
| 23 commits from [c67ecb4](https://github.com/trimasagilyly/koba/actions/runs/51133242005) to [6bc2143](https://github.com/trimasagilyly/koba/actions/runs/51165158858), except the next row | passed | passed | |
| [17daeb6](https://github.com/trimasagilyly/koba/actions/runs/51148387041) | passed | **failed** | one request in the browser test got a server error; see below |

**The failure of 17daeb6** came and went without a change to the program. The log does not name the request. Two faults that fit were found by reading the code: Windows refuses to open a file at the moment it is replaced, and the file list of a package failed if a file vanished while the package was rebuilt. Both are fixed, the first with a test. Server errors now name the request in the log. If it returns, the cause will be visible.
