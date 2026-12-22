# Data source feasibility

Checked on 2026-12-22 from this project's environment. No login, paywall or bot check was bypassed. No source marked "do not redistribute" is in the repository.

**Status codes.** **T** tested (request succeeded, or files opened as stated). **D** licence or documentation opened. **S** search excerpt only: verify before citing. **K** general knowledge, not checked. **NR** the network policy here refused the host; this says nothing about the site.

## What each kind of validation needs, and what is available

These are separate questions. Success in one says nothing about the next.

| Validation | Data needed | Available now | State in this project |
|---|---|---|---|
| 1. Exchange engine, generic | order-level messages of any market | crypto order data (CC BY 4.0) | rules tested by unit tests; not compared with real order flow |
| 2. Daily returns of an index | index closes | VN-Index, S&P 500 | done: [INDEPENDENT_VALIDATION_V2.md](INDEPENDENT_VALIDATION_V2.md) |
| 3. Individual securities | prices, volume, corporate actions, delisted names | 30 large stocks, broker service, local only | development comparison only; survivorship bias, adjustment undocumented |
| 4. Vietnamese microstructure | order book or quotes by time | **none found open** | not done |
| 5. Effect of a policy | intraday trades around a reform | **none found open** | not possible: [EMPIRICAL_REFORM_FEASIBILITY.md](EMPIRICAL_REFORM_FEASIBILITY.md) |

## Data used in Phase II

| Data | Period used | Licence position |
|---|---|---|
| VN-Index, VNDIRECT chart service | 2017-08-24 to 2026-12-22 | undocumented service, terms not found: local only |
| VN-Index, CafeF archive | sealed windows, opened by protocol only | no terms found: local only, not stored |
| S&P 500, Python package `arch` | 1999 to 2018 | distributed with the package; not copied here |
| S&P 500, Yahoo Finance | sealed window, opened by protocol only | personal use; not stored |
| 30 HOSE stocks, VNDIRECT | 2017-08-24 to 2026-12-22 | as above |

The CafeF and VNDIRECT closes of the VN-Index agree on 2,326 of 2,328 common days. They differ by more than 5 basis points on 2020-06-09 and 2025-07-16.

**Holdout protection.** Several public files contain sealed VN-Index dates. The importer refuses them, and also refuses panels of ten or more Vietnamese stocks for those dates, because their average reveals the index.

## Bottom line
1. **No openly licensed Vietnamese order book or tick dataset was found.** Vietnamese microstructure validation needs a paid or contractual source.
2. Vietnamese *daily, individual-equity* data exists with CC BY 4.0 labels, but the labels are applied by uploaders to vendor data (e.g. Vietstock). The licence text itself warns that third-party content may need further permission. Use locally with citation; do not commit the files.
3. No open source found supplies point-in-time index constituents or a demonstrably delisting-complete Vietnamese universe.
4. For generic microstructure, open order-level data exists only for crypto (Hyperliquid, CC BY 4.0). It lacks auctions, price limits, T+2 settlement and trading halts, and it trades 24/7, so it can test matching/order-flow mechanisms, not Vietnamese realism.
5. Best multi-asset *equity* candidate: a CC0 weekly panel of Chinese A-shares, 2005-2022, with realised volatility. China shares price limits and a retail-heavy market with Vietnam (K), but it is weekly and vendor-derived.

## 1. Vietnam

| Source | Coverage | Frequency / depth | Access and cost | Licence | Reproducibility | Known limitations | Status |
|---|---|---|---|---|---|---|---|
| HOSE market information service | Trading, order-book, proprietary/foreign and index statistics; corporate information | Not established | Contract; fee not found | Not found | Low without contract | Only description found is a 2019 Vietstock article | hsx.vn home page T (200; script shell, no terms read); products S |
| HNX / UPCoM information service | HNX, UPCoM | Not established | Not established | Not found | - | - | NR |
| VSDC (vsd.vn) | Corporate-action notices by ticker, record dates; useful to audit adjustments | Event notices | Public web notices, no bulk file found | Not found | Medium (needs a collection script; check terms first) | Ex-date must be derived as the business day before the record date | NR; S |
| FiinGroup FiinPro / FiinQuant | OHLCV, price board, ATC data; vendor describes real-time and EOD | Real-time, historical | Paid; quote on request, no academic price found | Contract, not seen | Medium (licensee only) | Delisted names, tick depth and adjustment method unconfirmed | NR; S |
| Vietstock | Prices, dividends/events, company data | Daily, events | Web; paid data | Not found | Low | Upstream of two Mendeley sets below | NR |
| **CafeF archive** (`cafef1.mediacdn.vn/data/ami_data/YYYYMMDD/`) | HOSE, HNX, UPCoM individual stocks; index; order-supply/foreign flow (CCNN) | Daily EOD; cumulative "Upto" files | Free, no login | **No terms of use found.** Footer: "(c) Copyright 2007 - 2026 - Cong ty Co phan VCCorp". Download page disclaims liability only. No grant of reuse or redistribution | Good if URL + date + SHA-256 are pinned; dated folder from Dec 2024 is still served, but some objects have 2025/2026 modification dates, so immutability is not guaranteed | Adjustment method undocumented; delisted coverage, first date and calendar unverified (contents not opened) | T (HEAD + zip directory only) |
| VNDIRECT dchart / finfo | OHLCV, undocumented web endpoints | Daily/intraday (K) | No key (K) | No terms found | Poor: undocumented, can change | Not an official public data product as far as I could find | dchart root T (404 at root only); finfo NR |
| SSI FastConnect Data | Securities list, index list, `IndexComponents`, DailyOhlc, IntradayOhlc, DailyStockPrice, streaming | EOD + intraday + real time; depth not stated | Key from SSI iBoard (needs SSI account); fee not found | Not found | Medium: documented API, account-bound | Components appear current, not point-in-time (inference) | NR; S ([docs](https://guide.ssi.com.vn/ssi-products/fastconnect-data/api-specs)) |
| DNSE / Entrade LightSpeed | Index, OHLC, tick, top-price (best levels), session topics | Real-time streaming (MQTT) | Account (K); fee not found | Not found | Prospective recording only | Best-levels feed, not order-level; page describes the *pre-KRX* system | NR; S ([topics](https://hdsd.dnse.com.vn/san-pham-dich-vu/lightspeed-api-truoc-krx/iii.-market-data/2.-dac-ta-thong-tin-cac-message/2.2.-topics)) |
| vnstock (Python) | Connector, not a data source | Per source | Free tier + sponsor tier (S) | See quotes below | Poor for new versions: prebuilt packages from the vendor's own index, source no longer published | Grants no data rights | D (README, LICENSE.md); full licence at vnstocks.com not opened |
| vn-market-calendar 0.2.0 (PyPI) | HOSE/HNX/UPCoM holidays, sessions, tick sizes, T+2; claims 2000-2040 | Calendar | Free | **MIT** | High; pin version | Third-party; verify against exchange notices, especially historical rule changes | D (PyPI metadata) |
| Mendeley [8584zp8rtr](https://data.mendeley.com/datasets/8584zp8rtr/1) | 627 common shares, HOSE+HNX+UPCoM, close only (~1.80 m firm-days); annual ownership panel; **VN-Index file** | Daily, 2014-2024 | Free, 8.77 MB RAR | CC BY 4.0; "raw data were provided by Vietstock" | High (DOI, versioned) | Tickers anonymised, no volume, adjustment and delisting status not stated in the part read. **Holdout hazard: `vnindex_daily.csv` starts 2 Jan 2014** | T (metadata + HEAD only; not downloaded) |
| Mendeley [72gw2nmfd5](https://data.mendeley.com/datasets/72gw2nmfd5) | 100 named VN-100 stocks, close only | Daily, 2017-01-03 to 2024-12-31; 2,000 rows, 1,841 from 2017-08-24 | Free, 1.1 MB CSV | CC BY 4.0; source not stated | High | Fixed list, so survivorship bias is likely; 65 of 100 series complete after the cut; no volume; adjustment unknown. **Rows before 2017-08-24 must be dropped** | T (downloaded; only header, dates and missing counts read) |
| Mendeley [gwpms6k9y5](https://data.mendeley.com/datasets/gwpms6k9y5) | VN30 stocks + VN-Index + 1-month government yield | Daily, 7/2000-7/2021, 18,516 rows | Free, 6.3 MB XLSX | CC BY 4.0 | High | **Contains sealed VN-Index period: do not open** | T (metadata only) |
| Mendeley [44dcrr4xj9](https://data.mendeley.com/datasets/44dcrr4xj9), [ns2xygk26b](https://data.mendeley.com/datasets/ns2xygk26b) | 3,161 codes with industry, exchange, shares (6 Apr 2021); dividend events | Snapshots | Free, 0.3 MB / 0.04 MB | CC BY 4.0; dividends "automatically retrieved" from Vietstock | High | One date only: not a historical security master | T (metadata) |
| Kaggle `khanhkdn/vietnam-stock-market-as-of-september-11-2025` | All HOSE/HNX/UPCoM + active list + industry | Daily, 35.5 MB | Free | CC BY-NC-SA 4.0 (uploader) | Medium | Source not stated; may include sealed-period index | T (API metadata) |
| Kaggle `vuthinh/vietnam-stock-market-ohlc-price-data` | "Complete OHLC" | Daily, 2000 to 2023-06-30, 171.5 MB | Free | Apache 2.0 (uploader) | Medium | Provenance unstated; sealed-period hazard | T (API metadata) |
| Kaggle VN30 sets (`nguyenngocphung`, `thangtranquang`) and `keithvo/vnstockdata` (index, 1D and 30M) | VN30 stocks / indices | Daily; 30-minute | Free, 1-9 MB | CC0, CC0, ODbL (uploaders) | Medium | An uploader can only waive rights they hold; upstream not stated | T (API metadata) |
| Zenodo [17707164](https://zenodo.org/records/17707164) | HOSE stocks, "trading volume" | 2015-01 to 2025-02 per description | 40 MB XLSX | CC BY 4.0 | High | Sealed-period hazard; description unclear | T (metadata) |
| Zenodo [25176489](https://zenodo.org/records/25176489) | 9,412 insider-trade registrations, HOSE 2015-2026, pseudonymised | Event | 7 MB | CC BY 4.0; "raw sources ... are not redistributed" | High | Not a price panel; good example of a clean licensing practice | T (metadata) |
| LSEG/Refinitiv, Bloomberg, ICE | Exchange-sourced; ICE lists HOSE history, EOD, Level 1 and Level 2 | Tick to daily | Institutional subscription | Contract; redistribution barred (K) | Licensee only | Vietnam tick depth and start date unconfirmed; strongest route if a university provides it | S (ICE) / K |
| Yahoo Finance | `.VN` tickers, incomplete (K) | Daily | Free, unofficial API | Help page: users must not redistribute information shown on Yahoo Finance (S, [link](https://help.yahoo.com/kb/SLN2352.html)) | Poor: retroactive adjustment | Weak on delisted names (K) | NR; S |
| Stooq | Vietnamese equities not confirmed | Daily | Free; key via CAPTCHA since 2026 (S) | No terms found | Medium | Not automated: CAPTCHA respected | NR; S |
| Investing.com | HOSE names | Daily | Web | "It is prohibited to use, store, reproduce, display, modify, transmit or distribute the data contained in this website without the explicit prior written permission of Fusion Media and/or the data provider." (S) | None | **Exclude** | NR; S |

### CafeF files confirmed by HEAD, folder 20241220
| File | Size | Content |
|---|---|---|
| `CafeF.SolieuGD.Upto20122024.zip` | 42.8 MB | Adjusted: `CafeF.HSX`, `CafeF.HNX`, `CafeF.UPCOM` CSVs (62 / 38 / 31 MB unzipped) |
| `CafeF.SolieuGD.Raw.Upto20122024.zip` | 32.2 MB | Unadjusted: `CafeF.RAW_HSX`, `RAW_HNX`, `RAW_UPCOM` (51 / 30 / 26 MB) |
| `CafeF.CCNN.Upto20122024.zip` | 77.7 MB | Supply/demand and foreign flow |
| `CafeF.Index.Upto20122024.zip` | 0.19 MB | Index history: **sealed, not opened** |
| `CafeF.SolieuGD.20122024.zip`, `.Raw.`, `.Index.` | 15 KB / 15 KB / 359 B | Single-day files |

The [download page](https://cafef.vn/du-lieu/du-lieu-download.chn) (opened) lists the latest three sessions, plus `CCNN.Index`. It names adjusted/unadjusted files and gives dulieu@cafef.vn as the data contact: the owner can ask there for written permission. Raw versus adjusted files allow implied corporate-action factors to be derived.

### vnstock wording (opened)
- [LICENSE.md](https://raw.githubusercontent.com/thinh-vu/vnstock/main/LICENSE.md): "The Vnstock Software Licence grants no rights to third-party data, content, trademarks, or other assets. Users are responsible for reviewing and complying with each source's terms."
- README: "Vnstock is client-side software, not a data provider." It adds that Vnstock "does not promote extracting data through publicly accessible website interfaces."
- Older releases carried other licences (an MIT text exists in an older README); each release keeps its own.

### Requirement coverage
| Need | Best open option | Gap |
|---|---|---|
| Individual equities, volume | CafeF (no licence); Mendeley (CC BY, close only) | Volume **and** a clear licence together: none found with stated provenance |
| Adjusted prices, corporate actions | CafeF raw + adjusted; VSDC notices | Method undocumented |
| Security master | Mendeley 2021 list; SSI (account) | Not point-in-time |
| Calendar | vn-market-calendar (MIT) | Audit needed |
| Historical constituents | none found | Rebuild from HOSE review notices |
| Delisted | possibly CafeF (unverified) | Must be audited |
| Intraday trades, order book | none open | FiinQuant, ICE/LSEG, or prospective SSI/DNSE recording under their terms |

## 2. International microstructure benchmarks

| Source | Coverage | Format / size | Licence | Limitations | Status |
|---|---|---|---|---|---|
| **Hyperliquid L4, July 2026** ([24563234](https://zenodo.org/records/24563234)) | 10 perpetuals; every order attempt, book change and trade, with pseudonymous trader IDs | xz-compressed JSONL and 70-byte binary in tar; ~90 GB total, smallest accepted-order set PUMP 0.41 GB, NEAR 0.71 GB; diffs 34.8 GB (coins interleaved, hourly) | **CC BY 4.0** (README and record) | Crypto; 38 of 744 hours missing and 27 files truncated, all listed in `census.json`; reader and checksums supplied | T |
| Hyperliquid L4, Dec 2025 ([18184441](https://zenodo.org/records/18184441)) | BTC, ETH, SOL orders/diffs; trades for 250+ contracts | ~190 GB | CC BY 4.0 | December diffs carry no timestamps (per the July README) | T (1-byte range, metadata) |
| **FI-2010** ([Fairdata](https://etsin.fairdata.fi/dataset/73eb48d7-4dbc-4a10-a52a-da745b47a649); Kaggle copy `praanj/limit-orderbook-data`) | 5 Finnish stocks, 10 days June 2010, ~4 m events, 10 levels | TXT; Kaggle subset 58.3 MB zip | CC BY 4.0 (research.fi record: S; Kaggle label: T) | **Normalised**: original book cannot be reconstructed, so spreads, depth and returns in natural units are unavailable. Unsuitable for most stylised-fact tests | Kaggle copy T (206, valid zip); Fairdata NR |
| **BTCUSDT book, Oct 2023** ([20046390](https://zenodo.org/records/20046390)) | 21 days, 5-second snapshots, 100 levels | JSON in tar.gz, 308.6 MB | Uploader states CC BY 4.0 | Collected from the Binance API; Binance's own Vision terms are CC BY-NC-SA. Treat as non-commercial until clarified | T |
| Imbalance Labs sample ([23287171](https://zenodo.org/records/23287171)) | 24 crypto perps, 7 days, 5-min, 10 levels | CSV/Parquet, <1 MB per file | CC BY 4.0 | Too coarse for microstructure; fine as a test fixture | T (metadata) |
| Binance Vision | Trades, aggTrades, klines, book metrics | Daily/monthly zip + checksum | **CC BY-NC-SA 4.0 + extra terms**, quoted below | No redistribution/hosting; not open for commercial use | Terms D; data NR |
| LOBSTER samples | NASDAQ message + book files; commonly cited samples are 21 June 2012, levels 1-50 | CSV | Terms not found | Do not redistribute until terms are read. Best equity format for this purpose | NR; S |
| NASDAQ ITCH samples (emi.nasdaq.com/ITCH) | Full-market order-level days | Binary .gz, e.g. ~4.7 GB for one 2019 day | No sample-specific licence found; Nasdaq copyright notice | Needs a parser; no evidence of redistribution right | NR; S |
| Databento | US and other venues, MBO | DBN/CSV | User Agreement: "non-exclusive, non-transferable, non-sublicensable ... solely for its internal business purposes" (S) | Account needed; new-user credits, not an open licence | Home page T; terms S |
| Kaggle `martinsn/high-frequency-crypto-limit-order-book-data` | BTC, ETH, ADA | 1.04 GB | CC0 (uploader) | Exchange source not checked | T (API metadata) |
| Kaggle `izaznov/micex-lob-of` | 3 MOEX stocks, tick order flow + book | 57 MB | **Unknown** | Equity data, but no licence: exclude | T (API metadata) |
| Kraken / Bitstamp | Trades | CSV bulk (Kraken), API (Bitstamp) | None found | Trades only for Kraken bulk | S |
| J-Quants (JPX) | Japanese listed issues, OHLC | Free plan: 2 years, 12-week delay | Personal use; continuous third-party provision excluded | Registration required | S |

**Binance terms, opened** ([v1.1, 21 Dec 2026](https://github.com/binance/binance-public-data/blob/master/TERMS_AND_CONDITIONS.md)):
- 3.1: "Datasets are provided to you under the Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International Public License".
- 4.1: "Permitted non-commercial uses are limited to academic research, non-monetized open educational projects, ..."
- 4.4: "You shall not license, sub-license, sell, rent, lease, host, or commercially exploit the Datasets or any derivative real-time or historical data feeds, except ..."
- The repository's MIT licence is for the code; its README points to these separate terms for the data.
- These terms were updated yesterday: archive the version in force on the download date.

### Reachability of the three most promising
| Dataset | Test | Result |
|---|---|---|
| Hyperliquid July 2026 | 4 MB range of `book_diffs_202607.tar`; HEAD of `near_orders_202607.tar` | 206; valid tar, first entry decompressed to JSON with `block_number, block_time, user, oid, coin, side, px, raw_book_diff`; NEAR = 712,499,200 bytes |
| BTCUSDT Oct 2023 | 2 MB range | 206 of 308,618,431 bytes; valid tar.gz, one ~282 MB JSON for the first day listed |
| FI-2010 (Kaggle copy) | 2 MB range, no login | 206 of 58,317,911 bytes; zip whose first member is `Test_Dst_NoAuction_DecPre_CF_7.txt` |

## 3. Daily (or near) multi-equity panels

| Source | Coverage | Licence | Limitations | Status |
|---|---|---|---|---|
| **China A-shares** ([Zenodo 10371880](https://zenodo.org/records/10371880) / Dryad 10.5061/dryad.80gb5mkx7) | "all stocks" A-share, 2005-04 to 2022-04; 18 yearly CSVs, 516.5 MB zip; return, realised volatility from 5-min data, size, turnover, book-to-market, beta | **CC0** | **Weekly**, no prices; derived from vendor databases (README names CRSP and RESSET). Supports cross-sectional and weekly volatility targets, not daily ACF | T (README opened, zip directory listed) |
| **Korea** ([Zenodo 8395057](https://zenodo.org/records/8395057)) | KOSPI + KOSDAQ non-financials, 2000-02 to 2022-06, "**including delisted stocks**" | CC BY 4.0 | Excess returns, SAS format (48 + 72 MB), derived from FnGuide; **frequency not stated in the record** | T (metadata, partial range) |
| US 40-firm panel ([25521918](https://zenodo.org/records/25521918)) | 40 NYSE/Nasdaq stocks, daily 2017-2022, 60,360 firm-days, 47 MB | CC BY 4.0 | Selected large names; built for sentiment research | T (metadata) |
| US 20 stocks ([20192822](https://zenodo.org/records/20192822)) | OHLCV + adjusted, 1982-2025, 4 MB | CC BY 4.0 on the *curation*; values from Yahoo | Survivorship; Yahoo upstream | T (metadata) |
| Kaggle NSE India (`andrewmvd/india-stock-market`) | "ALL stocks listed in the NSE", daily, 72 MB | CC0 (uploader) | Provenance and delisting unverified | T (API metadata) |
| Kaggle Nifty 500 (`shreyashautomation/...`) | 500 stocks, 2021-06 to 2026-06, OHLCV, 31 MB | MIT (uploader) | Current members, so survivorship | T (API metadata) |
| Kenneth French library | US **portfolios**, daily from 1926 (K) | "Copyright 2026 Eugene F. Fama and Kenneth R. French"; no reuse licence found (S) | Portfolios diversify away idiosyncratic volatility; not individual stocks. Fetch at run time and cite, do not vendor | NR; S |
| Oxford-Man Realized Library | Index realised measures | Not found | Reported withdrawn around 2022 (K, unconfirmed); indices only | Not verified |

## Recommendations
1. **Primary Vietnamese development data:** CafeF raw + adjusted equity files, dates >= 2017-08-24, local only, checksum-pinned; publish code, hashes and aggregate statistics, not rows. Request written permission. Absence of terms is not permission.
2. **Cross-check:** Mendeley 72gw2nmfd5 (CC BY) as an independent close-price comparison after the cut date.
3. **Holdout guard:** filter by date inside the loader before any statistic. Averaging many Vietnamese stocks before 24 Aug 2017 effectively reconstructs the sealed VN-Index, so apply the cut to stock panels as well. Reject `vnindex_daily.csv`, gwpms6k9y5 and `CafeF.Index.*` at the loader.
4. **External equity check:** China A-share CC0 panel for weekly cross-sectional volatility; Korea panel for delisting-inclusive evidence once its frequency is confirmed.
5. **Mechanism check:** a few hourly files of one small Hyperliquid coin. Claims limited to order-flow and book mechanics.
6. **Owner actions that would unlock more:** permit lobsterdata.com, emi.nasdaq.com and etsin.fairdata.fi in the session network settings; ask FiinGroup for an academic quote; check for a university LSEG/Bloomberg licence.
