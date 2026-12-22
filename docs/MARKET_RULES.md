# Market rules

Every rule in the Vietnam-style preset, with what is known about it. The same table is in the interface (Market laboratory, Rule sources). Source: `RULE_RECORDS` in `core/presets.ts`.

**No primary legal text was read in this project.** "Secondary" means that press, broker or law-portal reports agree. Check the regulation before publishing.

| Rule | Status | Effective | Source | Note |
|---|---|---|---|---|
| T+2, securities and cash usable from 13:00 | corroborated secondary | 2022-08-29 | VSD Decision 109/QD-VSD (19 Aug 2022), as reported by luatvietnam.vn, hsc.com.vn, nhadautu.vn; later superseded by VSDC Decision 15/QD-HDTV (2023) | Informally called 'T+2.5'. The primary text was not read in this project. |
| Tradable from the T+3 open | corroborated secondary | before 2022-08-29 | Inferred from the same reports: settlement at 15:30-16:00 on T+2, after the close | Historical regime. |
| Immediate settlement | hypothetical | n/a | None. Press reports (2025-2026) describe intraday trading as under study. | NOT an existing permitted practice for Vietnamese cash equities. |
| Tradable from the T+1 open | hypothetical | n/a | None | Policy counterfactual. |
| HOSE daily price band of 7% | corroborated secondary | current | baodautu.vn report on the HOSE trading regulation; SSI iBoard feed, 22 Dec 2026 | Ceiling and floor of 18 of 18 sampled HOSE stocks equal 7% rounded inward to the tick. |
| Round lot of 100 shares | corroborated secondary | current | baodautu.vn report on the HOSE trading regulation; SSI iBoard feed, 22 Dec 2026 (trading unit 100) | Odd-lot board not modelled. |
| ATO 09:00-09:15, continuous 09:15-11:30 and 13:00-14:30, ATC 14:30-14:45 | corroborated secondary | current | Vietcap and VNDIRECT KRX briefings (search excerpts) | Post-close session not modelled. |
| Auction market orders compete as limit orders at the band, by time | unverified | KRX system, May 2025 | VNDIRECT KRX briefing (search excerpt); other sources conflict | Verify before studying auctions. |
| Tick 10 / 50 / 100 VND below 10,000 / 50,000 / above | corroborated secondary | current | SSI iBoard feed, 22 Dec 2026: inferred from the ceiling and floor prices of 18 HOSE stocks between 1,600 and 243,500 VND | All 18 fit this schedule. The regulation itself was not read. |
| 0.1% tax on sale value | corroborated secondary | current (reaffirmed 2026-07-01) | thuvienphapluat.vn, luatvietnam.vn |  |
| Brokerage 0.15% each side | experimental assumption | n/a | Value used by the original PoliSim | Varies by broker. |
| No short selling in cash equities | corroborated secondary | current | Press reports (2025-2026) that short selling is only being studied |  |

## Not modelled

Odd lots, put-through trades, the post-close session, foreign ownership limits, securities on warning or control status, first-day bands, ex-date reference price adjustment, HNX and UPCoM rules, and pre-funding rules for institutions.

## Reading the settlement options

| Option | Status |
|---|---|
| T+2, usable from 13:00 | Practice since 2022-08-29 according to secondary sources |
| Usable from the T+3 open | Inferred description of the earlier regime |
| T+1, T+0 | **Hypothetical.** Not permitted practice for Vietnamese shares |

## Sources consulted

- luatvietnam.vn, hsc.com.vn and nhadautu.vn: settlement change of August 2022
- SSI iBoard price feed, read on 22 December 2026: ceiling, floor and trading unit of 19 stocks (18 on HOSE)
- baodautu.vn: HOSE band, lot size and sessions
- Vietcap and VNDIRECT briefings on the KRX system (search excerpts only)
- thuvienphapluat.vn and luatvietnam.vn: 0.1% tax on share sales
- vnexpress.net and other press: intraday trading and short selling described as under study
