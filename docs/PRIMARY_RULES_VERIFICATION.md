# Verification of Vietnamese market rules

Checked on 2026-12-22. The table is generated from `RULE_RECORDS` in `core/presets.ts` (`node scripts/rules.ts`); the interface shows the same records.

## What "legal text read" means

The clause was read in the transcription of the act on LuatVietnam, a commercial legal database. The signed originals and the official gazette were **not** compared, because the sites of the government, the depository (VSDC), the State Securities Commission and HNX could not be reached from this environment. Six of the acts (Decisions 15/2023, 22/2026 and 109/2022, Circulars 120/2020 and 102/2021, and the consolidated income-tax law) were opened a second time to confirm the quoted clauses. Have a lawyer or the broker confirm any rule a publication depends on.

## Rules

<!-- rules:start -->
| Rule | Market | Content | Status | From | To | Source | In presets | Note |
|---|---|---|---|---|---|---|---|---|
| settlement | all | Settles T+2 after the close; tradable from the T+3 open | exchange document read | 2016-01-04 | 2022-08-28 | [HNX derivatives bulletin, third quarter 2022; Decision 211/QD-VSD (18 Dec 2015) not read](https://static2.vietstock.vn/vietstock/2024/1/22/derivatives_20240122_2022_10_14_derivatives_market_highlight_q3_2022_final.pdf) | no | The first trade date is from a broker notice (excerpt). |
| settlement | all | Settles T+2 before noon; tradable from the T+2 afternoon | exchange document read | 2022-08-29 | 2023-08-09 | [Decision 109/QD-VSD (19 Aug 2022): date read, attached regulation not read. Effect: HNX bulletin](https://luatvietnam.vn/chung-khoan/quyet-dinh-109-qd-vsd-trung-tam-luu-ky-chung-khoan-228448-d1.html) | no | The legal cycle was already T+2. The reform moved the hour, not the day. |
| settlement | all | T+2; brokers must credit cash and shares before 13:00 | legal text read | 2023-08-10 | 2024-11-01 | [Decision 15/QD-HDTV, Art. 4(4) and 10(2)](https://luatvietnam.vn/chung-khoan/quyet-dinh-15qd-hdtv-2023-ban-hanh-quy-che-hoat-dong-bu-tru-va-thanh-toan-giao-dich-chung-khoan-399615-d1.html) | no | 13:00 is a latest time, not the exact time. |
| settlement | all | T+2; brokers must credit cash and shares before 13:00 | legal text read | 2024-11-02 | 2025-05-04 | [Decision 48/QD-HDTV, Art. 11(2)](https://luatvietnam.vn/chung-khoan/quyet-dinh-48qd-hdtv-2024-ban-hanh-quy-che-hoat-dong-bu-tru-va-thanh-toan-giao-dich-chung-khoan-399614-d1.html) | no |  |
| settlement | all | T+2, usable from 13:00 | **NOT VERIFIED** | 2025-05-05 | today | [Decision 39/QD-HDTV (29 Apr 2025): the attached regulation was not accessible](https://luatvietnam.vn/co-cau-to-chuc/quyet-dinh-39-qd-hdtv-2025-ban-hanh-quy-che-hoat-dong-bu-tru-va-thanh-toan-giao-dich-chung-khoan-399130-d1.html) | yes | Very likely unchanged, but the clause was not read. Press excerpts report a late allocation on 27 Feb 2026. |
| settlement | all | Tradable on the purchase day (T+0) | **HYPOTHETICAL** | n/a | n/a | [Circular 120/2020, Art. 10(6): intraday trading waits for activation by the State Securities Commission](https://luatvietnam.vn/chung-khoan/thong-tu-120-2020-tt-btc-giao-dich-co-phieu-niem-yet-dang-ky-196778-d1.html) | no | NOT a permitted practice for Vietnamese shares. No activation was found. |
| settlement | all | Tradable from the T+1 open | **HYPOTHETICAL** | n/a | n/a | None | no | Policy counterfactual. |
| band | HOSE | Daily price band 5% | **secondary only** | ? | 2013-01-14 | Press excerpts | no | The band matters for any test that starts before 2013-01-15. |
| band | HOSE | Daily price band 7% (first day 20%) | legal text read | 2013-01-15 | today | [Decision 17 (2022), 22 (2025), 22 (2026). Start date: press excerpts](https://luatvietnam.vn/chung-khoan/quyet-dinh-22-qd-hdtv-2026-ban-hanh-quy-che-niem-yet-va-giao-dich-chung-khoan-430733-d1.html) | yes | Matches the ceiling and floor of 18 of 18 HOSE stocks on 22 Dec 2026. |
| band | HNX | Daily price band 10% (first day 30%) | legal text read | 2013-01-15 | today | [Decision 22 (2026). Start date: press excerpts](https://luatvietnam.vn/chung-khoan/quyet-dinh-22-qd-hdtv-2026-ban-hanh-quy-che-niem-yet-va-giao-dich-chung-khoan-430733-d1.html) | no |  |
| band | UPCoM | Daily price band 15% (first day 40%) | legal text read | 2015-07-01 | today | [Decision 23 (2025), Art. 18. Start date: broker notice (excerpt)](https://luatvietnam.vn/chung-khoan/quyet-dinh-23-qd-hdtv-2025-ban-hanh-quy-che-dang-ky-va-quan-ly-giao-dich-chung-khoan-chua-niem-yet-399809-d1.html) | no | The reference price is the previous day's volume-weighted average. |
| ticks | HOSE | Tick 10 / 50 / 100 VND below 10,000 / 50,000 / above | legal text read | 2016-09-12 | today | [Decision 17 (2022), 22 (2025), 22 (2026). Start date: excerpts](https://luatvietnam.vn/chung-khoan/quyet-dinh-22-qd-hdtv-2026-ban-hanh-quy-che-niem-yet-va-giao-dich-chung-khoan-430733-d1.html) | yes |  |
| ticks | HNX | Tick 100 VND | legal text read | 2022-03-31 | today | [Decision 17 (2022), 22 (2025), 22 (2026)](https://luatvietnam.vn/chung-khoan/quyet-dinh-22-qd-hdtv-2026-ban-hanh-quy-che-niem-yet-va-giao-dich-chung-khoan-430733-d1.html) | no | Start date is that of the oldest text read. |
| ticks | UPCoM | Tick 100 VND | legal text read | 2025-05-05 | today | [Decision 23 (2025), Art. 17](https://luatvietnam.vn/chung-khoan/quyet-dinh-23-qd-hdtv-2025-ban-hanh-quy-che-dang-ky-va-quan-ly-giao-dich-chung-khoan-chua-niem-yet-399809-d1.html) | no | Start date is that of the oldest text read. |
| lot | HOSE | Round lot of 10 shares | **secondary only** | ? | 2021-01-03 | Press excerpts | no |  |
| lot | HOSE | Round lot of 100 shares, at most 500,000 per order | legal text read | 2021-01-04 | today | [Decision 22 (2025), 22 (2026). Start date: press excerpts](https://luatvietnam.vn/chung-khoan/quyet-dinh-22-qd-hdtv-2026-ban-hanh-quy-che-niem-yet-va-giao-dich-chung-khoan-430733-d1.html) | yes | The maximum order size is not modelled. |
| oddLot | HOSE | Odd lots of 1-99 shares, limit orders only | exchange document read | 2022-09-12 | today | [HOSE notice of 5 Sep 2022](https://static2.vietstock.vn/vietstock/2022/9/5/20220905_1_1___hose__thong_bao_trien_khai_lo_le.pdf) | no | Not modelled. Started two weeks after the settlement reform. |
| sessions | HOSE | ATO 09:00-09:15, continuous 09:15-11:30 and 13:00-14:30, ATC 14:30-14:45 | exchange document read | 2025-05-05 | today | [HOSE summary of trading rules, 26 Apr 2025](https://static2.vietstock.vn/vietstock/2025/4/29/20250429_20250429___hose___quy_dinh_giao_dich_dang_website_hose.pdf) | yes | Negotiated trades to 15:00 are not modelled. |
| sessions | HNX | Continuous 09:00-11:30 and 13:00-14:30, ATC 14:30-14:45, after-hours to 15:00 | legal text read | 2022-03-31 | today | [Decision 17 (2022), 22 (2025), 22 (2026)](https://luatvietnam.vn/chung-khoan/quyet-dinh-22-qd-hdtv-2026-ban-hanh-quy-che-niem-yet-va-giao-dich-chung-khoan-430733-d1.html) | no | Not modelled. |
| priority | all | Price, then time | legal text read | 2021-02-15 | today | [Circular 120/2020, Art. 3(1)(a)](https://luatvietnam.vn/chung-khoan/thong-tu-120-2020-tt-btc-giao-dich-co-phieu-niem-yet-dang-ky-196778-d1.html) | yes | Exception: the HNX after-hours call allocates pro rata. |
| auction | HOSE | ATO and ATC orders rank ahead of all limit orders | legal text read | 2022-03-31 | 2025-05-04 | [Decision 17 (2022), Art. 17](https://luatvietnam.vn/chung-khoan/quyet-dinh-17-qd-hdtv-2022-quy-che-niem-yet-va-giao-dich-chung-khoan-niem-yet-251892-d1.html) | no |  |
| auction | HOSE | ATO and ATC orders rank behind earlier limit buys at the ceiling and limit sells at the floor | legal text read | 2025-05-05 | today | [Decision 22 (2025), Art. 17; repeated in 22 (2026)](https://luatvietnam.vn/chung-khoan/quyet-dinh-22-qd-hdtv-2025-ban-hanh-quy-che-niem-yet-va-giao-dich-chung-khoan-399805-d1.html) | yes | The simulator gives the same ranking by pricing them at the band. The regulation instead gives them a computed price (a buy: the highest of best bid plus one tick, best ask and reference price), so the auction PRICE can differ when they dominate one side. |
| tax | all | 0.1% of the value of every sale, also at a loss | legal text read | 2026-07-01 | today | [Law 109/2025/QH15, Art. 13(2), consolidated text 112/VBHN-VPQH 2026](https://luatvietnam.vn/thue/van-ban-hop-nhat-112-vbhn-vpqh-2026-luat-thue-thu-nhap-ca-nhan-435386-d5.html) | yes | The same rate applied before under Circular 111/2013 (excerpt). |
| fee | all | Brokerage at most 0.45%; no minimum seen | legal text read | 2022-01-01 | today | [Circular 102/2021. Later amendments not checked](https://luatvietnam.vn/chung-khoan/thong-tu-102-2021-tt-btc-213084-d1.html) | no |  |
| fee | all | Exchange fee 0.027%, paid by the exchange member (0.018% on UPCoM) | legal text read | 2022-01-01 | today | [Circular 101/2021, item 4.1. Later amendments not checked](https://luatvietnam.vn/chung-khoan/thong-tu-101-2021-tt-btc-bo-tai-chinh-213137-d1.html) | no | Basis of the optional maker fee of 3 basis points. |
| fee | all | Brokerage 0.15% each side | **assumption** | n/a | n/a | Value used by the original PoliSim | yes | Varies by broker. |
| short | all | No short selling; only shares on the account can be sold | legal text read | 2021-02-15 | today | [Circular 120/2020, Art. 7(3) and 11(5)](https://luatvietnam.vn/chung-khoan/thong-tu-120-2020-tt-btc-giao-dich-co-phieu-niem-yet-dang-ky-196778-d1.html) | yes | Covered short selling exists in the text but waits for activation. No activation was found. |
| prefunding | all | Foreign institutions may buy without full cash at order entry | legal text read | 2024-11-02 | today | [Circular 68/2024, Art. 9a](https://luatvietnam.vn/chung-khoan/thong-tu-68-2024-tt-btc-sua-doi-thong-tu-giao-dich-chung-khoan-tren-he-thong-giao-dich-366212-d1.html) | no | Not modelled. |
<!-- rules:end -->

## Findings that change earlier project statements

1. **The 2022 reform did not shorten the cycle from T+3 to T+2.** Settlement was already on T+2, after the close. From 29 August 2022 it happens before noon, so shares can be sold in the T+2 afternoon instead of on the T+3 morning. The gain is one afternoon session.
2. **13:00 is a latest time.** The simulator credits exactly at 13:00, the conservative reading.
3. **The 13:00 deadline is not confirmed for the present system.** It was read in the 2023 and 2024 regulations. The one in force since the KRX system started (May 2025) could not be opened.
4. **Auction priority.** Before May 2025 market-on-auction orders ranked ahead of every limit order. Since then they rank behind earlier limit buys at the ceiling and limit sells at the floor. The simulator's ranking agrees with the present rule. Its auction price can differ, because the regulation computes a price for these orders. Do not use the simulator to study auction prices.
5. **The 0.45% brokerage figure is a cap**, not a typical rate. The preset's 0.15% stays an assumption.
6. **T+0 is hypothetical.** Circular 120/2020 describes intraday trading, covered short selling and the sale of pending shares, and makes each wait for activation by the State Securities Commission. No activation was found. That is not proof that none exists.

## Not verified

- the attached regulations of Decisions 109/2022 and 39/2025, and Decision 211/2015
- start dates marked as excerpts in the table
- later amendments of the fee circulars
- how HOSE's own rulebook of 2021 related to Decision 17/2022
- the expected start of a central counterparty (press: first quarter of 2027)

## Not modelled

Odd lots, negotiated trades, after-hours trading, maximum order size, foreign ownership limits, non-prefunded orders of foreign institutions, first-day bands, reference-price adjustment on ex-dates, HNX and UPCoM venues, and central clearing.

## Use in code

`rulesAt("2022-06-30", "HOSE")` in `core/presets.ts` returns the versions in force on a date. Presets use only current rules. Simulated histories before 2025 therefore use present auction rules; the calibration windows in this project start in 2013, after the band became 7%.
