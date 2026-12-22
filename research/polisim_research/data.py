"""Dataset import, validation, provenance and versioning.

A dataset is an immutable directory  workspace/datasets/<name>-<checksum12>/  holding
data.parquet, manifest.json, quality.json and the untouched raw file. Nothing is ever repaired:
problems are reported, and rows are never altered, dropped or filled in.
"""
from __future__ import annotations

import abc, datetime as dt, json, re, shutil
from dataclasses import dataclass, field
from pathlib import Path

import duckdb
import numpy as np
import pandas as pd

from . import paths

SCHEMAS: dict[str, dict] = {
    "ohlcv": {"required": ["symbol", "date", "open", "high", "low", "close", "volume"], "optional": ["adj_close", "exchange"], "key": ["symbol", "date"]},
    "index": {"required": ["symbol", "date", "close"], "optional": ["open", "high", "low", "volume", "adj_close"], "key": ["symbol", "date"]},
    "securities": {"required": ["symbol", "exchange"], "optional": ["name", "sector", "price", "shares_outstanding", "market_cap", "pe", "pb", "eps", "beta", "listed_date", "delisted_date"], "key": ["symbol"]},
    "fundamentals": {"required": ["symbol", "period_end", "published_at", "item", "value"], "optional": [], "key": ["symbol", "period_end", "item", "published_at"]},
    "corporate_actions": {"required": ["symbol", "ex_date", "action", "ratio"], "optional": ["cash"], "key": ["symbol", "ex_date", "action"]},
    "calendar": {"required": ["exchange", "date", "is_open"], "optional": ["note"], "key": ["exchange", "date"]},
    "trades": {"required": ["symbol", "timestamp", "price", "quantity"], "optional": ["side"], "key": []},
    "orderbook": {"required": ["symbol", "timestamp", "side", "level", "price", "quantity"], "optional": [], "key": ["symbol", "timestamp", "side", "level"]},
}
DATES = {"date", "period_end", "published_at", "ex_date", "listed_date", "delisted_date", "timestamp"}
TEXT = {"symbol", "exchange", "name", "sector", "item", "action", "side", "note"}


@dataclass
class Provenance:
    source: str
    license: str
    currency: str
    price_unit: float = 1.0  # multiply stored prices by this to obtain one currency unit
    market_cap_unit: float = 1.0
    adjustment: str = "unknown"
    effective_date: str | None = None
    notes: str = ""


@dataclass
class RawDataset:
    name: str
    kind: str
    frame: pd.DataFrame
    provenance: Provenance
    raw_path: Path | None = None
    extra_findings: list[dict] = field(default_factory=list)


class DataProvider(abc.ABC):
    """Implement `fetch` to add a source. Providers must state licence and units; validation is not their job."""

    id: str

    @abc.abstractmethod
    def fetch(self, **options) -> RawDataset: ...


class FileProvider(DataProvider):
    id = "file"

    def fetch(self, *, path: str, name: str, kind: str, provenance: Provenance, columns: dict[str, str] | None = None, constants: dict[str, str] | None = None) -> RawDataset:
        p = Path(path)
        if not p.is_file():
            raise SystemExit(f"error: file not found: {p}")
        df = pd.read_parquet(p) if p.suffix.lower() == ".parquet" else pd.read_csv(p, dtype=str, keep_default_na=False, na_values=["", "NA", "NaN", "null"])
        df = df.rename(columns={v: k for k, v in (columns or {}).items()})
        df.columns = [str(c).strip().lower().replace(" ", "_") for c in df.columns]
        for k, v in (constants or {}).items():
            df[k] = v
        return RawDataset(name, kind, df, provenance, p)


class PackagedIndexProvider(DataProvider):
    """Daily S&P 500 / NASDAQ history bundled with the open-source `arch` package. Real data, not Vietnamese."""

    id = "arch-index"

    def fetch(self, *, symbol: str = "sp500") -> RawDataset:
        import importlib, inspect

        if symbol not in ("sp500", "nasdaq"):
            raise SystemExit("error: --symbol must be sp500 or nasdaq")
        mod = importlib.import_module(f"arch.data.{symbol}")
        raw = next(Path(inspect.getfile(mod)).parent.glob("*.csv.gz"))
        df = mod.load().reset_index()
        df.columns = [str(c).lower().replace(" ", "_") for c in df.columns]
        df["symbol"] = symbol.upper()
        return RawDataset(symbol, "index", df, Provenance(source=f"arch.data.{symbol} (Python package `arch`)", license="Distributed with arch (NCSA). Upstream vendor terms not stated by the package; do not redistribute separately.", currency="USD", adjustment="index level; no adjustment", notes="United States index, 1999-2018. Says nothing about Vietnamese equities."), raw)


class LegacySnapshotProvider(DataProvider):
    """The stock file of the original PoliSim: undated, of unknown origin, therefore no longer distributed. Reads a private copy if there is one."""

    id = "legacy-snapshot"
    name = "legacy-vn-snapshot"
    provenance = Provenance(source="data/sample/legacy_stocks.json from the original PoliSim repository; upstream source not recorded (code refers to vnstock)", license="unknown", currency="VND", market_cap_unit=1e9, adjustment="unknown", notes="Market-cap unit of 1 billion VND is inferred from the majority of records, not documented.")

    def path(self) -> Path:
        return paths.HOME / "private" / "legacy_stocks.json"

    def fetch(self) -> RawDataset:
        p = self.path()
        if not p.exists():
            raise SystemExit(f"error: {p} does not exist. The file is not distributed because its origin and licence are unknown; use the provider synthetic-snapshot.")
        rows = list(paths.read_json(p).values())
        hist = [r for r in rows if r.get("priceHistory")]
        df = pd.DataFrame([{ "symbol": r["symbol"], "name": r["name"], "exchange": r["exchange"], "sector": None if r["sector"] == "Unknown" else r["sector"], "price": r["initialPrice"], "shares_outstanding": r.get("sharesOutstanding"), "market_cap": r["marketCap"], "pe": r.get("pe"), "pb": r.get("pb"), "eps": r.get("eps"), "beta": r["beta"]} for r in rows])
        extra = [finding("undated_history", "error", len(hist), "Price histories carry no dates. They cannot be aligned, checked for corporate actions or used as empirical time series.", [r["symbol"] for r in hist[:5]])]
        return RawDataset(self.name, "securities", df, self.provenance, p, extra)


class SyntheticSnapshotProvider(LegacySnapshotProvider):
    """Invented companies with the same planted defects, made by scripts/synthetic-securities.ts."""

    id = "synthetic-snapshot"
    name = "synthetic-snapshot"
    provenance = Provenance(source="SYNTHETIC: scripts/synthetic-securities.ts, seed 20261222. Invented companies, no market data", license="Original work of this project", currency="VND", market_cap_unit=1e9, adjustment="not applicable", notes="Synthetic test data with planted defects. Never use it as empirical evidence.")

    def path(self) -> Path:
        return paths.REPO / "data/sample/synthetic_securities.json"


class VndirectProvider(DataProvider):
    """Daily history from the public chart service of VNDIRECT, a Vietnamese broker. Undocumented: it can change or stop at any time."""

    id = "vndirect-daily"
    URL = "https://dchart-api.vndirect.com.vn/dchart/history"
    INDICES = ("VNINDEX", "VN30", "HNXINDEX", "UPCOMINDEX")

    def download(self, symbol: str, to: dt.date) -> bytes:
        import urllib.request

        end = int(dt.datetime(to.year, to.month, to.day, 23, 59, tzinfo=dt.timezone.utc).timestamp())
        with urllib.request.urlopen(urllib.request.Request(f"{self.URL}?resolution=D&symbol={symbol}&from=946684800&to={end}", headers={"User-Agent": "Mozilla/5.0 (compatible; research-client)"}), timeout=60) as r:
            return r.read()

    def fetch(self, *, symbol: str = "VNINDEX", to: str | None = None) -> RawDataset:
        import tempfile

        symbol = symbol.upper()
        if not re.fullmatch(r"[A-Z0-9]{2,12}", symbol):
            raise SystemExit("error: invalid symbol")
        end = dt.date.fromisoformat(to) if to else dt.date.today()
        body = self.download(symbol, end)
        o = json.loads(body)
        if o.get("s") != "ok" or not o.get("t") or len({len(o[k]) for k in "tohlcv"}) != 1:
            raise SystemExit(f"error: the source returned no usable history for {symbol}")
        df = pd.DataFrame({"symbol": symbol, "date": pd.to_datetime(o["t"], unit="s").strftime("%Y-%m-%d"), "open": o["o"], "high": o["h"], "low": o["l"], "close": o["c"], "volume": o["v"]})
        raw = Path(tempfile.mkdtemp()) / f"{symbol}.json"
        raw.write_bytes(body)
        index = symbol in self.INDICES
        if not index:
            df["exchange"] = "unknown"
        return RawDataset(symbol.lower(), "index" if index else "ohlcv", df, Provenance(source=f"{self.URL} (symbol {symbol}, through {end})", license="unknown", currency="VND", price_unit=1.0 if index else 1000.0, adjustment="index level; no adjustment" if index else "unknown", notes="Undocumented chart service of a broker, not an official exchange record. Terms of use not verified: keep it local. Not cross-checked against a second source."), raw)


def _get(url: str) -> bytes:
    import urllib.request

    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; research-client)"}), timeout=90) as r:
        return r.read()


def _slice(name: str, df: pd.DataFrame, start: str, to: str, sealed_for: str | None, prov: Provenance) -> RawDataset:
    """Keep only the requested dates. Dates of a sealed window leave this function only for its one-off evaluation."""
    import tempfile
    from . import registry

    if sealed_for:
        w = next(x for x in registry.config()["sealed"] if x["id"] == sealed_for)
        start, to = w["start"], w["end"]
    df = df[(df["date"] >= start) & (df["date"] <= to)].sort_values("date").reset_index(drop=True)
    if not len(df):
        raise SystemExit("error: the source holds no rows in this period")
    raw = Path(tempfile.mkdtemp()) / f"{name}.csv"  # the stored raw file is the extract, so sealed dates never reach the workspace
    df.to_csv(raw, index=False)
    return RawDataset(name, "index", df, prov, raw)


class CafefIndexProvider(DataProvider):
    """Index archive of the news site CafeF (one file with the whole history). Unofficial, terms not verified."""

    id = "cafef-index"
    NAMES = {"VNINDEX": "VNINDEX", "HNXINDEX": "HNX-INDEX"}

    def download(self, day: dt.date) -> bytes:
        return _get(f"https://cafef1.mediacdn.vn/data/ami_data/{day:%Y%m%d}/CafeF.Index.Upto{day:%d%m%Y}.zip")

    def fetch(self, *, symbol: str = "VNINDEX", start: str = "2017-08-24", to: str | None = None, sealed_for: str | None = None) -> RawDataset:
        import io, zipfile

        symbol = symbol.upper()
        if symbol not in self.NAMES:
            raise SystemExit(f"error: --symbol must be one of {', '.join(self.NAMES)}")
        day = dt.date.fromisoformat(to) if to else dt.date.today()
        for k in range(8):  # files appear on trading days only
            try:
                body = self.download(day - dt.timedelta(days=k)); break
            except OSError:
                continue
        else:
            raise SystemExit("error: no archive file found in the last eight days")
        with zipfile.ZipFile(io.BytesIO(body)) as z:
            t = pd.read_csv(io.BytesIO(z.read(z.namelist()[0])), encoding="utf-8-sig")
        t.columns = [c.strip("<>").lower() for c in t.columns]
        t = t[t["ticker"] == self.NAMES[symbol]]
        df = pd.DataFrame({"symbol": symbol, "date": pd.to_datetime(t["dtyyyymmdd"].astype(str)).dt.strftime("%Y-%m-%d"), **{k: t[k].to_numpy() for k in ("open", "high", "low", "close", "volume")}})
        return _slice(f"{symbol.lower()}-cafef", df, start, str(day), sealed_for, Provenance(source=f"CafeF index archive, file of {day - dt.timedelta(days=k)}, {symbol}", license="unknown", currency="VND", adjustment="index level; no adjustment", notes="Archive of a news site, not an official exchange record. Terms of use not verified: keep it local."))


class YahooIndexProvider(DataProvider):
    """S&P 500 levels from the chart service of Yahoo Finance. Undocumented; for personal use only under Yahoo's terms."""

    id = "yahoo-index"

    def download(self, start: str, to: str) -> bytes:
        sec = lambda d, x: int(pd.Timestamp(d, tz="UTC").timestamp()) + x
        return _get(f"https://query1.finance.yahoo.com/v8/finance/chart/%5EGSPC?period1={sec(start, 0)}&period2={sec(to, 86399)}&interval=1d")

    def fetch(self, *, symbol: str = "SP500", start: str = "1999-01-01", to: str | None = None, sealed_for: str | None = None) -> RawDataset:
        if symbol.upper() != "SP500":
            raise SystemExit("error: --symbol must be SP500")
        from . import registry

        if sealed_for:
            w = next(x for x in registry.config()["sealed"] if x["id"] == sealed_for); start, to = w["start"], w["end"]
        to = to or str(dt.date.today())
        o = json.loads(self.download(start, to))["chart"]["result"][0]; q = o["indicators"]["quote"][0]
        df = pd.DataFrame({"symbol": "SP500", "date": pd.to_datetime(o["timestamp"], unit="s", utc=True).tz_convert("America/New_York").strftime("%Y-%m-%d"), **{k: q[k] for k in ("open", "high", "low", "close", "volume")}})
        return _slice("sp500-yahoo", df, start, to, sealed_for, Provenance(source=f"Yahoo Finance chart service, ^GSPC, {start} to {to}", license="Personal use only (Yahoo terms); do not redistribute", currency="USD", adjustment="index level; no adjustment", notes="United States index. Says nothing about Vietnamese equities."))


PROVIDERS = {p.id: p for p in (FileProvider(), PackagedIndexProvider(), VndirectProvider(), CafefIndexProvider(), YahooIndexProvider(), LegacySnapshotProvider(), SyntheticSnapshotProvider())}


# ---------------------------------------------------------------- validation
def finding(id: str, severity: str, count: int, message: str, examples=()) -> dict:
    return {"id": id, "severity": severity, "count": int(count), "message": message, "examples": [str(e) for e in list(examples)[:5]]}


def coerce(raw: RawDataset) -> tuple[pd.DataFrame, list[dict]]:
    """Type the columns. Values that do not parse become missing and are reported."""
    spec, out = SCHEMAS[raw.kind], []
    df = raw.frame.copy()
    missing = [c for c in spec["required"] if c not in df]
    if missing:
        raise SystemExit(f"error: {raw.kind} data needs column(s) {missing}; found {list(raw.frame.columns)}. Use --map {missing[0]}=<your column>.")
    df = df[[c for c in spec["required"] + spec["optional"] if c in df]].reset_index(drop=True)
    for c in df:
        before = df[c].isna()
        if c in DATES:
            df[c] = pd.to_datetime(df[c], errors="coerce", format="ISO8601" if df[c].dtype == object or str(df[c].dtype) in ("str", "string") else None)
        elif c in TEXT:
            df[c] = df[c].where(before, df[c].astype(str).str.strip())
        elif c == "is_open":
            df[c] = df[c].astype(str).str.lower().map({"true": True, "1": True, "false": False, "0": False})
        else:
            df[c] = pd.to_numeric(df[c], errors="coerce")
        bad = df[c].isna() & ~before
        if bad.any():
            out.append(finding("unparseable", "error", bad.sum(), f'Column "{c}": values that could not be parsed (dates must be ISO 8601).', raw.frame.loc[bad.to_numpy()].index + 2))
    return df, out


def validate(df: pd.DataFrame, kind: str, prov: Provenance, retrieved: dt.date, band_pct: float | None = None, actions: pd.DataFrame | None = None) -> list[dict]:
    f: list[dict] = []
    add = lambda *a: f.append(finding(*a))
    key = SCHEMAS[kind]["key"]
    lab = lambda m: (df.loc[m, "symbol"].astype(str) + (" " + df.loc[m, "date"].dt.strftime("%Y-%m-%d") if "date" in df else "")).tolist() if "symbol" in df else df.index[m].tolist()
    if df.empty:
        add("empty", "error", 1, "No observations.")
        return f
    if key and (m := df.duplicated(key, keep=False)).any():
        add("duplicates", "error", m.sum(), f"Rows sharing the same key {key}.", lab(m))
    for c in df:
        if (n := df[c].isna().sum()):
            add("missing_values", "error" if c in key else "warning", n, f'"{c}" missing in {n} of {len(df)} rows ({n / len(df):.1%}).', lab(df[c].isna()))
    for c in [c for c in DATES if c in df]:
        if (m := df[c] > pd.Timestamp(retrieved) + pd.Timedelta(days=1)).any() and c != "delisted_date":
            add("future_dates", "error", m.sum(), f'"{c}" is later than the retrieval date: look-ahead or a date error.', lab(m))
    if "symbol" in df and (m := df["symbol"].notna() & ~df["symbol"].astype(str).str.fullmatch(r"[A-Z0-9.^_-]{1,15}")).any():
        add("symbol_format", "warning", m.sum(), "Unusual symbol format.", lab(m))
    if prov.license.strip().lower() in ("", "unknown"):
        add("license_unknown", "warning", 1, "No licence recorded. Do not redistribute.")
    if kind in ("ohlcv", "index"):
        px = [c for c in ("open", "high", "low", "close", "adj_close") if c in df]
        if (m := (df[px] <= 0).any(axis=1)).any():
            add("invalid_price", "error", m.sum(), "Zero or negative prices.", lab(m))
        if "volume" in df and (m := df["volume"] < 0).any():
            add("negative_volume", "error", m.sum(), "Negative volume.", lab(m))
        if {"open", "high", "low"} <= set(df):
            m = (df["high"] < df[["open", "close", "low"]].max(axis=1) - 1e-9) | (df["low"] > df[["open", "close", "high"]].min(axis=1) + 1e-9)
            if m.any():
                add("ohlc_inconsistent", "error", m.sum(), "High or low does not bound open and close.", lab(m))
        if (m := df.groupby("symbol", sort=False)["date"].diff() < pd.Timedelta(0)).any():
            add("non_monotonic", "warning", m.sum(), "Dates go backwards in the source order (analysis sorts; the source order is kept in the raw file).", lab(m))
        d = df.dropna(subset=["symbol", "date", "close"]).sort_values(["symbol", "date"], kind="stable")
        if d["symbol"].nunique() > 1:
            union, gaps = pd.DatetimeIndex(sorted(d["date"].unique())), {}
            for s, g in d.groupby("symbol"):
                span = union[(union >= g["date"].min()) & (union <= g["date"].max())]
                if (n := len(span) - g["date"].nunique()) > 0:
                    gaps[s] = n
            if gaps:
                add("missing_days", "warning", sum(gaps.values()), "Trading days present for other symbols but absent here (halts or missing data).", [f"{s}: {n}" for s, n in gaps.items()])
            last = d.groupby("symbol")["date"].max()
            if (last == last.max()).all():
                add("survivorship", "warning", len(last), "Every symbol survives to the last date. Delisted companies are probably excluded: survivorship bias.")
        if (m := d["date"].dt.dayofweek >= 5).any():
            add("weekend_dates", "warning", m.sum(), "Observations dated on weekends.", d.loc[m, "date"].dt.date.tolist())
        r = d.groupby("symbol")["close"].transform(lambda x: x / x.shift())
        known = set() if actions is None else set(zip(actions["symbol"], actions["ex_date"]))
        unexplained = ~pd.Series(list(zip(d["symbol"], d["date"])), index=d.index).isin(known)
        lim = 1 + (band_pct if band_pct is not None else 25) / 100 + 0.005
        m = ((r > lim) | (r < 2 - lim)) & unexplained
        if m.any():
            add("extreme_returns", "warning", m.sum(), f"One-day moves beyond {'the ' + str(band_pct) + '% price band' if band_pct else '25%'} with no recorded corporate action: possible unadjusted split, dividend or data error.", (d.loc[m, "symbol"] + " " + d.loc[m, "date"].dt.strftime("%Y-%m-%d") + " x" + r[m].round(3).astype(str)).tolist())
        ratios = np.array([1.5, 2, 3, 4, 5, 10, 1 / 1.5, 0.5, 1 / 3, 0.25, 0.2, 0.1])
        sm = ((np.abs(r.to_numpy()[:, None] / ratios - 1) < 0.02).any(axis=1)) & unexplained.to_numpy()
        if sm.any():
            add("split_like", "error", sm.sum(), "Price ratio close to a standard split factor with no recorded corporate action.", (d.loc[sm, "symbol"] + " " + d.loc[sm, "date"].dt.strftime("%Y-%m-%d")).tolist())
        run = d.groupby("symbol")["close"].transform(lambda x: x.groupby((x != x.shift()).cumsum()).transform("size"))
        if (m := run >= 10).any():
            add("stale_prices", "warning", m.sum(), "Ten or more identical consecutive closes: illiquid or stale.", d.loc[m, "symbol"].unique())
        if prov.adjustment == "unknown":
            add("adjustment_unknown", "warning", 1, "It is not stated whether prices are adjusted for corporate actions.")
        if kind == "ohlcv" and "exchange" not in df:
            add("exchange_missing", "warning", 1, "No exchange identifier.")
    if kind == "securities":
        if df["exchange"].nunique() == 1 and len(df) > 100:
            add("exchange_uniform", "error", len(df), f'All {len(df)} records claim exchange "{df["exchange"].iloc[0]}". Not credible for a list this long without verification.')
        if "sector" in df and df["sector"].isna().all():
            add("sector_unknown", "warning", len(df), "Sector unknown for every record.")
        if {"price", "shares_outstanding", "market_cap"} <= set(df):
            q = df["market_cap"] * prov.market_cap_unit / (df["price"] * prov.price_unit * df["shares_outstanding"])
            m = (q - 1).abs() > 0.1
            if m.any():
                add("market_cap_inconsistent", "error", m.sum(), "Reported market cap differs by more than 10% from price x shares. Ranking or weighting by either field would disagree.", [f"{s}: {v:.3f}x" for s, v in zip(df.loc[m, "symbol"], q[m])])
        for c in ("pe", "pb"):
            if c in df and (m := df[c] <= 0).any():
                add("nonpositive_multiple", "warning", m.sum(), f"{c} is zero or negative: losses, or a placeholder for missing.", lab(m))
        if "delisted_date" not in df:
            add("survivorship", "warning", 1, "No delisting information: the list may contain survivors only.")
        if prov.effective_date is None:
            add("no_effective_date", "error", 1, "The snapshot has no as-of date. Prices and share counts cannot be placed in time.")
    if kind == "fundamentals":
        if (m := df["published_at"] < df["period_end"]).any():
            add("look_ahead", "error", m.sum(), "Published before the period ended: look-ahead bias.", lab(m))
        age = (pd.Timestamp(retrieved) - df.groupby("symbol")["published_at"].max()).dt.days
        if (age > 540).any():
            add("stale_fundamentals", "warning", (age > 540).sum(), "Latest report is more than 18 months old.", age[age > 540].index)
    return f


# ---------------------------------------------------------------- store
def ingest(raw: RawDataset, band_pct: float | None = None, retrieved: dt.date | None = None) -> dict:
    retrieved = retrieved or dt.date.today()
    df, f = coerce(raw)
    from . import registry

    registry.guard(df, f"the import {raw.name}", raw.provenance.currency)
    f += raw.extra_findings + validate(df, raw.kind, raw.provenance, retrieved, band_pct)
    tmp = paths.DATASETS / f".incoming-{raw.name}"
    shutil.rmtree(tmp, ignore_errors=True)
    tmp.mkdir(parents=True)
    pq = tmp / "data.parquet"
    df.to_parquet(pq, index=False)
    checksum = paths.sha256(pq)
    raw_sum = None
    if raw.raw_path:
        (tmp / "raw").mkdir()
        shutil.copyfile(raw.raw_path, tmp / "raw" / Path(raw.raw_path).name)
        raw_sum = paths.sha256(raw.raw_path)
    id = paths.safe_id(f"{raw.name.lower().replace('_', '-')}-{checksum[:12]}")
    dest = paths.DATASETS / id
    dates = next((df[c] for c in ("date", "timestamp", "period_end", "ex_date") if c in df), None)
    n_err = sum(x["severity"] == "error" for x in f)
    man = {
        "schema": "polisim.dataset/1", "dataset_id": id, "name": raw.name, "kind": raw.kind, "checksum_sha256": checksum, "raw_checksum_sha256": raw_sum, "rows": len(df), "columns": list(df.columns),
        "symbols": int(df["symbol"].nunique()) if "symbol" in df else None, "first_observation": None if dates is None else str(dates.min().date()), "last_observation": None if dates is None else str(dates.max().date()),
        "retrieved_at": str(retrieved), "imported_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"), **raw.provenance.__dict__,
        "missingness": {c: float(df[c].isna().mean()) for c in df}, "quality": {"errors": n_err, "warnings": len(f) - n_err, "checks_version": "1"},
        "verification": {"status": "unverified", "by": None, "evidence": None, "at": None},
    }
    paths.write_json(tmp / "manifest.json", man)
    paths.write_json(tmp / "quality.json", f)
    if dest.exists():  # identical content: keep the original, including any verification
        shutil.rmtree(tmp)
        return paths.read_json(dest / "manifest.json")
    tmp.rename(dest)
    return man


def load(id: str) -> tuple[dict, pd.DataFrame]:
    d = paths.DATASETS / paths.safe_id(id)
    if not (d / "manifest.json").exists():
        raise SystemExit(f"error: no dataset {id}")
    man = paths.read_json(d / "manifest.json")
    if paths.sha256(d / "data.parquet") != man["checksum_sha256"]:
        raise SystemExit(f"error: dataset {id} does not match its checksum; it was modified after import")
    df = pd.read_parquet(d / "data.parquet")
    from . import registry

    registry.guard(df, f"dataset {id}", man["currency"])
    return man, df


def datasets() -> list[dict]:
    return [paths.read_json(p) for p in sorted(paths.DATASETS.glob("*/manifest.json"))] if paths.DATASETS.exists() else []


def query(id: str, sql: str) -> pd.DataFrame:
    load(id)
    con = duckdb.connect()
    con.execute(f"CREATE TABLE data AS SELECT * FROM read_parquet('{paths.DATASETS / id / 'data.parquet'}')")
    con.execute("SET enable_external_access=false")  # queries see this dataset and nothing else on disk
    try:
        return con.execute(sql).df()
    except duckdb.Error as e:
        raise ValueError(str(e).splitlines()[0]) from None


def attest(id: str, by: str, evidence: str) -> dict:
    """A person, not the software, may mark a dataset as verified - and only if no check failed."""
    man, _ = load(id)
    if man["quality"]["errors"]:
        raise SystemExit(f"error: {id} has {man['quality']['errors']} failed checks and cannot be marked as verified")
    if not by.strip() or not evidence.strip():
        raise SystemExit("error: --by and --evidence are both required")
    man["verification"] = {"status": "attested", "by": by, "evidence": evidence, "at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")}
    paths.write_json(paths.DATASETS / id / "manifest.json", man)
    return man


HOSE_TICKS = [(10000, 10), (50000, 50), (float("inf"), 100)]


def universe(id: str, symbols: list[str], shares: dict[str, float]) -> dict:
    """Turn an OHLCV dataset into the `universe` block of a simulation configuration."""
    man, df = load(id)
    if man["kind"] != "ohlcv":
        raise SystemExit("error: a simulation universe needs a dated OHLCV dataset")
    if man["quality"]["errors"]:
        raise SystemExit("error: dataset has failed quality checks; resolve them at the source and re-import")
    wide = df[df["symbol"].isin(symbols)].pivot(index="date", columns="symbol", values="close").sort_index() * man["price_unit"]
    if miss := [s for s in symbols if s not in wide or s not in shares]:
        raise SystemExit(f"error: need both price history and --shares SYMBOL=count for {miss}")
    r = np.log(wide).diff().dropna()
    if len(r) < 60:
        raise SystemExit(f"error: only {len(r)} common daily returns; at least 60 are required to estimate volatility")
    mkt = r.mean(axis=1)
    sec = []
    for s in symbols:
        p = float(wide[s].dropna().iloc[-1])
        t = next(t for b, t in HOSE_TICKS if p < b)
        sec.append({"symbol": s, "initialPrice": int(round(p / t) * t), "sharesOutstanding": shares[s], "dailyVol": round(float(r[s].std()), 6), "marketCorr": round(float(np.clip(r[s].corr(mkt), 0, 1)), 4) if len(symbols) > 1 else 0.0})
    return {"universe": {"source": f"{man['source']}; volatility and correlation from {len(r)} daily returns, {r.index[0].date()} to {r.index[-1].date()}", "status": "validated" if man["verification"]["status"] == "attested" else "unverified", "datasetId": id, "datasetChecksum": man["checksum_sha256"], "securities": sec}}


def preview(id: str, symbol: str | None = None, limit: int = 1500) -> dict:
    man, df = load(id)
    out: dict = {"manifest": man, "quality": paths.read_json(paths.DATASETS / id / "quality.json"), "symbols": sorted(df["symbol"].dropna().unique().tolist())[:2000] if "symbol" in df else []}
    if man["kind"] in ("ohlcv", "index"):
        s = symbol or out["symbols"][0]
        g = df[df["symbol"] == s].sort_values("date")
        out["series"] = {"symbol": s, "rows": json.loads(g.iloc[:: max(1, len(g) // limit)].assign(date=lambda x: x["date"].dt.strftime("%Y-%m-%d")).to_json(orient="records"))}
    else:
        g = df[df["symbol"].astype(str).str.contains(symbol.upper(), regex=False)] if symbol and "symbol" in df else df
        out["rows"] = json.loads(g.head(200).to_json(orient="records", date_format="iso"))
    return out
