"""Holdout registry: which observation windows have been looked at, by whom and for what.

A window belongs to a FAMILY (an index or security) and a MARKET, never to a dataset id. Renaming a file, importing it again, using another
provider, or shifting the dates by a few days therefore changes nothing: any overlap with an earlier use makes a window dependent.

Files (committed): windows.json (families, sealed windows), ledger.jsonl (append-only, hash-chained), fingerprints.json (one-digit hashes of used
daily returns, to recognise a used series under another name).

What this cannot do: it cannot stop someone who edits the files or reads the raw data with another program. It makes such an act visible in
the Git history, and it cannot recognise a renamed series whose dates have never been used.
"""
from __future__ import annotations

import datetime as dt, hashlib, json, os, subprocess
from pathlib import Path

import numpy as np
import pandas as pd

from . import paths

DIR = Path(os.environ.get("POLISIM_REGISTRY", paths.REPO / "research" / "registry"))
EVENTS = ("development", "evaluation", "access", "freeze")


def config() -> dict:
    return paths.read_json(DIR / "windows.json")


def family_of(symbol: str) -> str | None:
    s = str(symbol).upper().replace(" ", "")
    return next((f for f, v in config()["families"].items() if s in v["aliases"]), None)


# ------------------------------------------------------------------ ledger
def _digest(e: dict) -> str:
    return hashlib.sha256(json.dumps({k: v for k, v in e.items() if k != "hash"}, sort_keys=True, ensure_ascii=False).encode()).hexdigest()


def ledger() -> list[dict]:
    p = DIR / "ledger.jsonl"
    out = [json.loads(l) for l in p.read_text(encoding="utf8").splitlines() if l.strip()] if p.exists() else []
    prev = "0" * 64
    for i, e in enumerate(out):
        if e["seq"] != i or e["prev"] != prev or e["hash"] != _digest(e):
            raise SystemExit(f"error: the holdout ledger was altered at entry {i}; restore it from Git")
        prev = e["hash"]
    return out


def record(event: str, family: str, start, end, purpose: str, at: str | None = None, **extra) -> dict:
    if event not in EVENTS:
        raise ValueError(f"unknown event {event}")
    L = ledger()
    e = {"seq": len(L), "at": at or dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"), "event": event, "family": family, "market": config()["families"].get(family, {}).get("market", family), "start": str(start)[:10], "end": str(end)[:10], "purpose": purpose, **extra, "prev": L[-1]["hash"] if L else "0" * 64}
    e["hash"] = _digest(e)
    DIR.mkdir(parents=True, exist_ok=True)
    with open(DIR / "ledger.jsonl", "a", encoding="utf8", newline="\n") as f:
        f.write(json.dumps(e, ensure_ascii=False) + "\n")
    return e


# ------------------------------------------------------------------ fingerprints
def _marks(close: pd.Series) -> dict[str, str]:
    """date -> ONE hex digit of sha256(date, return in basis points). Robust to rescaling.

    Four bits leave about 90 possible returns for each day, so the public file does not disclose the source's data, while a match over
    many days is still decisive. A longer hash would be reversible by trying every return.
    """
    r = np.log(close.astype(float)).diff().dropna()
    return {str(d)[:10]: hashlib.sha256(f"{str(d)[:10]}|{round(v * 1e4)}".encode()).hexdigest()[0] for d, v in r.items()}


def fingerprints() -> dict:
    p = DIR / "fingerprints.json"
    return paths.read_json(p) if p.exists() else {}


def add_fingerprint(family: str, close: pd.Series):
    f = fingerprints()
    f[family] = dict(sorted({**_marks(close), **f.get(family, {})}.items()))
    paths.write_text(DIR / "fingerprints.json", json.dumps(f, separators=(",", ":")))


def identify(close: pd.Series, claimed: str | None = None) -> str | None:
    """Family whose used returns this series repeats. A claimed family that contradicts the content is refused."""
    m, best = _marks(close), None
    for fam, f in fingerprints().items():
        common = m.keys() & f.keys()
        share = np.mean([m[d] == f[d] for d in common]) if len(common) >= 20 else 0
        if share > 0.5 and (best is None or share > best[1]):
            best = (fam, float(share))
    if best and claimed and claimed != best[0]:
        raise SystemExit(f"error: this series is labelled {claimed}, but {best[1]:.0%} of its overlapping returns are those of {best[0]}. Correct the label.")
    return best[0] if best else claimed


# ------------------------------------------------------------------ independence
def status(family: str, start, end, protocol: str | None = None) -> dict:
    """Every earlier use of data from the same market in this window. `protocol`: hash whose own evaluation is ignored (reproduction)."""
    a, b = pd.Timestamp(start), pd.Timestamp(end)
    market, hits = config()["families"].get(family, {}).get("market", family), []
    for e in ledger():
        if e["event"] not in ("development", "evaluation"):
            continue
        s, t = max(a, pd.Timestamp(e["start"])), min(b, pd.Timestamp(e["end"]))
        if e["market"] == market and s <= t and not (protocol and e.get("protocol_hash") == protocol):
            hits.append({**{k: e.get(k) for k in ("seq", "at", "event", "family", "start", "end", "purpose", "dataset_id")}, "same_family": e["family"] == family, "overlap": [str(s.date()), str(t.date())], "overlap_share": float(((t - s).days + 1) / ((b - a).days + 1))})
    same = [h for h in hits if h["same_family"]]
    return {"family": family, "start": str(a.date()), "end": str(b.date()), "independent": not hits, "status": "untouched" if not hits else "spent" if same else "dependent (another series of the same market was used in this window)", "earlier_uses": hits}


def sealed_rows(symbol: str, dates: pd.Series) -> tuple[dict, pd.Series] | None:
    """The first sealed and unopened window of this symbol that contains any of these dates."""
    fam = family_of(symbol)
    opened = {e["window"] for e in ledger() if e["event"] == "evaluation" and e.get("window")}
    for w in config()["sealed"]:
        if w["family"] == fam and w["id"] not in opened:
            m = (dates >= w["start"]) & (dates <= w["end"])
            if m.any():
                return w, m
    return None


PANEL = 10  # averaging this many stocks of one market comes close to its index


def guard(df: pd.DataFrame, what: str, currency: str = ""):
    """Refuse data from a sealed window. Called by every import and every load. A panel of many Vietnamese stocks counts as the index."""
    if "symbol" not in df or "date" not in df:
        return
    d = pd.to_datetime(df["date"])
    if currency == "VND" and df["symbol"].nunique() >= PANEL and (hit := sealed_rows("VNINDEX", d)):
        raise SystemExit(f"error: {what} holds {df['symbol'].nunique()} Vietnamese securities inside the sealed window {hit[0]['id']}; their average would reveal the index. Import data from 2017-08-24 on.")
    for s, g in d.groupby(df["symbol"]):
        if hit := sealed_rows(s, g):
            w, m = hit
            raise SystemExit(f"error: {what} holds {int(m.sum())} rows of {s} inside the sealed window {w['id']} ({w['start']} to {w['end']}). Import later data only (--from), or open the window once with a frozen protocol: evaluate <protocol.json>.")


# ------------------------------------------------------------------ freezing and opening
def file_hash(p: Path) -> str:
    """Hash of the text with Unix line ends, so that a Windows checkout gives the same value."""
    return hashlib.sha256(Path(p).read_bytes().replace(b"\r\n", b"\n")).hexdigest()


def _committed(p: Path) -> str:
    """Commit that holds exactly this version of the file, or an error."""
    git = lambda *a: subprocess.run(["git", "-C", str(paths.REPO), *a], capture_output=True, text=True)
    rel = str(Path(p).resolve().relative_to(paths.REPO).as_posix())
    if git("ls-files", "--error-unmatch", rel).returncode or git("status", "--porcelain", "--", rel).stdout.strip():
        raise SystemExit(f"error: commit {rel} before using it; an evaluation protocol must be fixed in the Git history first")
    return git("log", "-1", "--format=%H", "--", rel).stdout.strip()


def frozen_files(protocol: dict) -> dict[str, str]:
    return {f: file_hash(paths.REPO / f) for f in protocol["frozen_files"]}


def freeze(protocol_path: str) -> dict:
    """Fix a protocol, the model configuration and the code it names. Data stay closed."""
    p = paths.read_json(protocol_path)
    w = next(x for x in config()["sealed"] if x["id"] == p["window"])
    if not (s := status(w["family"], w["start"], w["end"]))["independent"]:
        raise SystemExit(f"error: window {w['id']} is not independent: {s['status']}")
    commit = _committed(protocol_path)
    for f in p["frozen_files"]:
        _committed(paths.REPO / f)
    return record("freeze", w["family"], w["start"], w["end"], f"protocol {p['name']} frozen", window=w["id"], protocol_hash=file_hash(protocol_path), protocol_commit=commit, frozen_files=frozen_files(p))


def open_window(protocol_path: str, dataset: dict) -> dict:
    """Consume a sealed window for a frozen protocol. The ledger entry is written BEFORE the caller sees a result."""
    p, h, L = paths.read_json(protocol_path), file_hash(protocol_path), ledger()
    w = next(x for x in config()["sealed"] if x["id"] == p["window"])
    fz = next((e for e in L if e["event"] == "freeze" and e["protocol_hash"] == h and e["window"] == w["id"]), None)
    if not fz:
        raise SystemExit("error: this protocol is not frozen in this form; run: freeze <protocol.json>")
    if changed := [f for f, x in frozen_files(p).items() if fz["frozen_files"].get(f) != x]:
        raise SystemExit(f"error: changed after the protocol was frozen: {', '.join(changed)}")
    _committed(protocol_path)
    before = status(w["family"], w["start"], w["end"], protocol=h)
    earlier = [e for e in L if e["event"] == "evaluation" and e.get("protocol_hash") == h]
    if not earlier:
        record("evaluation", w["family"], w["start"], w["end"], f"protocol {p['name']} evaluated", window=w["id"], protocol_hash=h, **dataset)
    return {"window": w, "independent": before["independent"] and not earlier, "reproduction_of": earlier[0]["at"] if earlier else None, "earlier_uses": before["earlier_uses"], "frozen_at": fz["at"], "protocol_hash": h}
