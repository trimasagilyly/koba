# Rewritten commits

On 23 December 2026 the owner had part of the history of `feature/research-workbench` rewritten. Two commits of the previous day held an early version of `research/registry/fingerprints.json` with six characters per day, from which daily index returns could be worked out. In both, each entry was cut to the one character used since. Nothing else changed: same files, messages and dates, and the version before and after the rewrite is identical byte for byte.

Every later commit got a new number. The ledger, the evaluation outputs, other documents and the GitHub Actions runs name the **old** numbers and were left as they are, because the ledger is a chain of hashes and must not be edited. This table translates them. The two repaired commits are left out on purpose.

Phase I commits, up to `f567225`, and `main` were not touched.

| Old | New | Title |
|---|---|---|
| `fd8001d` | `0dc2681` | Windows support, backup, CI; replace the stock file of unknown origin with a synthetic one |
| `6c893c1` | `c32a6ce` | Versioned rule registry checked against legal texts; replication packages that run on Windows |
| `c563d8a` | `4015893` | Fix the replication workflow test |
| `e850d68` | `ae6baa7` | Model status panel, comparison view, reform feasibility study, data feasibility, Windows and protocol documents |
| `bea5053` | `6140886` | Mechanism, recovery and multi-asset studies; fix shared settings between calibration candidates |
| `c67ecb4` | `514adda` | Fix the model selection rule before the comparison is complete; market-maker economics |
| `e9cf888` | `31ef948` | Development plan for the second market (S&P 500), protocol 2 |
| `fe504a0` | `4842677` | Phase II audit; rules page points to the verified register; recorded Windows runs |
| `82e4ff7` | `0dbaf7c` | Mechanical model selection and protocol assembly; end the sealed S&P window on the last complete session |
| `da1f155` | `40d493e` | Settlement robustness: start-up artefact and release time |
| `70f1205` | `22b3717` | Pre-specified confirmatory experiment: settlement lag against hour of release |
| `82dad8f` | `3ca0d1f` | Guides: one setup command for every system |
| `ec1211d` | `e947643` | Confirmatory release-time experiment with replication package |
| `3649f23` | `dd76d8c` | Identifiability analysis; settlement effects across fitted markets |
| `509fed7` | `cb97b08` | Variant comparison on the VN-Index: exogenous volatility passes, endogenous mechanisms are rejected |
| `0ea74ea` | `6fb97db` | Test the selection rule |
| `97820ff` | `d5bfa8c` | Settlement effects across fitted markets: directions hold, sizes do not |
| `17daeb6` | `85c4959` | Attribution of clustering; multi-asset study keeps traders and money per share constant |
| `3aa868c` | `6c02c00` | Correct the description of volume clustering |
| `49ef392` | `ad429b6` | Identifiability, recovery coverage and multi-asset results |
| `ee111d2` | `020c51c` | Correct the reported spread of equivalent parameter sets |
| `8f996df` | `a23c660` | Validation view: readable moments, unresolved uncertainty is shown as such |
| `75f1078` | `67b02a2` | Withdraw the first S&P 500 fit (frozen market), commit its corrected plan, prepare the VN-Index protocol |
| `78f24df` | `2a38e30` | Freeze the VN-Index evaluation protocol |
| `66f9496` | `7a3a60b` | Ledger: VN-Index 2013-2017 opened for the frozen protocol |
| `a4963fb` | `2d74bf8` | VN-Index final evaluation: the selected model is rejected |
| `79bae75` | `8eb4401` | Model status with consistency test; limitations; Phase I pages marked as history |
| `1897a94` | `79361eb` | Owner guides for Phase II, English and Vietnamese |
| `6bc2143` | `b2a4f2a` | Warm-up in the experiment studio, on by default; Phase II self-assessment |
| `89efb13` | `46dc46f` | Corrected S&P 500 fit and evaluation protocol |
| `5cb3ece` | `0f3982a` | Freeze the S&P 500 evaluation protocol |
| `6b677fa` | `3eb6ae7` | Ledger: S&P 500 2019-2026 opened for the frozen protocol |
| `3d5980e` | `ddc0ca5` | S&P 500 final evaluation (not rejected, thin margin); fix reads of files being replaced on Windows |
