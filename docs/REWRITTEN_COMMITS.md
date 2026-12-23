# Rewritten commits

On 23 December 2026, with the owner's approval, the history of `main`, `fix-ver-1`, the two `revert-...` branches and `feature/research-workbench` was rewritten. Two files changed, in every commit that held them:

- **The stock list of unknown origin** (`app/data/stocks_data.json`, later `data/sample/legacy_stocks.json`) was replaced by the invented list `data/sample/synthetic_securities.json`. The old program on `main` still runs, with invented companies. Its results are therefore not those it gave before.
- **An early version of `research/registry/fingerprints.json`**, in two commits of 22 December, had each entry cut from six characters to the one used since. Daily index returns could be worked out from the longer version.

No other file, message, author or date changed. The current version of `feature/research-workbench` was identical before and after. Rewritten commits lost GitHub's "Verified" mark.

Every commit got a new number. The ledger, evaluation outputs, experiment records and GitHub Actions runs name the **old** numbers and were left as they are: they are evidence, and the ledger is a chain of hashes. This table translates the commits that kept files cite and all later ones. The other commits are left out on purpose.

| Old | New | Title |
|---|---|---|
| `fadb468` | `daea211` | nerf hft |
| `cb423e9` | `8321398` | Replace the interface with a research terminal over the same engine and workspace |
| `c2ec881` | `175fe94` | Fix interface layout, add browser smoke test, generated data dictionary and benchmark script |
| `2855879` | `2b4448e` | Add VN-Index provider, calibration burn-in and pre-registered VN-Index plan; corroborate ticks and band |
| `f567225` | `b421c4a` | Record the VN-Index calibration (rejected on held-out data) and stricter verdict wording |
| `fd8001d` | `a6b5ba6` | Windows support, backup, CI; replace the stock file of unknown origin with a synthetic one |
| `6c893c1` | `98449cc` | Versioned rule registry checked against legal texts; replication packages that run on Windows |
| `c563d8a` | `e087a58` | Fix the replication workflow test |
| `e850d68` | `734380a` | Model status panel, comparison view, reform feasibility study, data feasibility, Windows and protocol documents |
| `bea5053` | `afe5b38` | Mechanism, recovery and multi-asset studies; fix shared settings between calibration candidates |
| `c67ecb4` | `178a7a2` | Fix the model selection rule before the comparison is complete; market-maker economics |
| `e9cf888` | `a1ffb62` | Development plan for the second market (S&P 500), protocol 2 |
| `fe504a0` | `915a854` | Phase II audit; rules page points to the verified register; recorded Windows runs |
| `82e4ff7` | `5ad71a9` | Mechanical model selection and protocol assembly; end the sealed S&P window on the last complete session |
| `da1f155` | `1b6d0a8` | Settlement robustness: start-up artefact and release time |
| `70f1205` | `8d8aca8` | Pre-specified confirmatory experiment: settlement lag against hour of release |
| `82dad8f` | `34fcb32` | Guides: one setup command for every system |
| `ec1211d` | `dddc4e0` | Confirmatory release-time experiment with replication package |
| `3649f23` | `68402f6` | Identifiability analysis; settlement effects across fitted markets |
| `509fed7` | `1f5cb01` | Variant comparison on the VN-Index: exogenous volatility passes, endogenous mechanisms are rejected |
| `0ea74ea` | `e90feb6` | Test the selection rule |
| `97820ff` | `58feb46` | Settlement effects across fitted markets: directions hold, sizes do not |
| `17daeb6` | `ce120b2` | Attribution of clustering; multi-asset study keeps traders and money per share constant |
| `3aa868c` | `78f9600` | Correct the description of volume clustering |
| `49ef392` | `4ec3413` | Identifiability, recovery coverage and multi-asset results |
| `ee111d2` | `b18e2e2` | Correct the reported spread of equivalent parameter sets |
| `8f996df` | `4cd7d3d` | Validation view: readable moments, unresolved uncertainty is shown as such |
| `75f1078` | `06782b2` | Withdraw the first S&P 500 fit (frozen market), commit its corrected plan, prepare the VN-Index protocol |
| `78f24df` | `b12212f` | Freeze the VN-Index evaluation protocol |
| `66f9496` | `b34def7` | Ledger: VN-Index 2013-2017 opened for the frozen protocol |
| `a4963fb` | `9ab26e2` | VN-Index final evaluation: the selected model is rejected |
| `79bae75` | `aea5499` | Model status with consistency test; limitations; Phase I pages marked as history |
| `1897a94` | `a1ca6f1` | Owner guides for Phase II, English and Vietnamese |
| `6bc2143` | `8459b2f` | Warm-up in the experiment studio, on by default; Phase II self-assessment |
| `89efb13` | `db16554` | Corrected S&P 500 fit and evaluation protocol |
| `5cb3ece` | `40203c1` | Freeze the S&P 500 evaluation protocol |
| `6b677fa` | `3710cec` | Ledger: S&P 500 2019-2026 opened for the frozen protocol |
| `3d5980e` | `60c3bc5` | S&P 500 final evaluation (not rejected, thin margin); fix reads of files being replaced on Windows |
