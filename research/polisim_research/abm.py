"""Runs the one authoritative engine from Python, with an on-disk cache keyed by engine code, configuration and seed."""
from __future__ import annotations

import hashlib, json, subprocess, tempfile
from functools import lru_cache

import numpy as np

from . import paths

CACHE = paths.HOME / "cache" / "runs"


@lru_cache
def engine_hash() -> str:
    h = hashlib.sha256()
    for f in sorted((paths.REPO / "core").glob("*.ts")):
        if f.name not in ("paramDefs.ts", "metricDefs.ts", "presets.ts"):  # labels and defaults: no effect on a complete configuration
            h.update(f.read_bytes().replace(b"\r\n", b"\n"))
    return h.hexdigest()


def set_path(cfg: dict, path: str, v):
    *ks, last = path.split(".")
    for k in ks:
        cfg = cfg[int(k)] if isinstance(cfg, list) else cfg[k]
    if isinstance(cfg, list):
        cfg[int(last)] = v
    elif last in cfg or path in ("fundamental.volatility", "attention", "switching", "flow", "maker", "warmup", "diagnostics", "rules.fees.makerRate"):
        cfg[last] = v
    else:
        raise SystemExit(f'error: unknown config path "{path}"')


def configure(base: dict, sets: dict, params: list[dict], theta, days: int, burn: int, seed: int, diagnostics=False) -> dict:
    """`theta[i]` goes to every path of parameter i. A set value {"$sum": {parameter name: factor}} is derived from the parameters,
    so that a constrained pair such as GARCH alpha and beta can be searched as alpha and persistence."""
    c = json.loads(json.dumps(base))
    derived = {k: v["$sum"] for k, v in sets.items() if isinstance(v, dict) and "$sum" in v}
    for k, v in sets.items():
        if k not in derived:
            set_path(c, k, json.loads(json.dumps(v)))  # a copy: parameters are written into it, and configurations must not share it
    for p, v in zip(params, theta):
        for q in p["paths"]:
            set_path(c, q, float(v))
    byname = {p.get("name"): float(v) for p, v in zip(params, theta)}
    for k, terms in derived.items():
        set_path(c, k, sum(f * byname[n] for n, f in terms.items()))
    c["calendar"]["tradingDays"] = int(days)
    if burn:
        c["warmup"] = {"days": int(burn), "set": {}}
    if diagnostics:
        c["diagnostics"] = True
    c["seed"] = int(seed)
    return c


def run(configs: list[dict]) -> list[dict]:
    """[{close: days x securities, volume, symbols, groups?, state?}] in the order given."""
    keys = [hashlib.sha256((engine_hash() + json.dumps(c, sort_keys=True)).encode()).hexdigest() for c in configs]
    out, todo = {}, {}
    for k, c in zip(keys, configs):
        f = CACHE / k[:2] / f"{k}.npz"
        if f.exists():
            with np.load(f, allow_pickle=False) as z:
                out[k] = {x: (json.loads(str(z[x])) if x in ("symbols", "groups", "metrics", "makers") else z[x]) for x in z.files}
        else:
            todo[k] = c
    if todo:
        ks = list(todo)
        with tempfile.TemporaryDirectory() as d:
            f = paths.Path(d) / "configs.ndjson"
            f.write_text("\n".join(json.dumps(todo[k]) for k in ks), encoding="utf8")
            p = subprocess.Popen(["node", str(paths.REPO / "cli/polisim.ts"), "batch", str(f)], stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, encoding="utf8")
            for line in p.stdout:
                o = json.loads(line)
                if "error" in o:
                    p.kill()
                    raise SystemExit(f"error: simulation failed: {o['error'][:600]}")
                out[ks[o["index"]]] = _store(ks[o["index"]], o)
            err = p.stderr.read()
            if p.wait():
                raise SystemExit(f"error: simulation batch failed: {err[-600:]}")
    return [out[k] for k in keys]


def _store(k: str, o: dict) -> dict:
    sym = list(dict.fromkeys(x["symbol"] for x in o["daily"]))
    grid = lambda rows, key: np.array([np.nan if x[key] is None else x[key] for x in rows], float).reshape(-1, len(sym))
    r = {"symbols": sym, "close": grid(o["daily"], "close"), "volume": grid(o["daily"], "volume"), "metrics": o["metrics"]}
    if g := o.get("diagnostics"):
        r |= {"groups": g["groups"], "makers": {x: g[x] for x in ("makerPauses", "makerExits", "makerPausedShare")}} | {x: grid(g["daily"], x) for x in ("mid", "fundamental", "imbalance", "varMultiple", "activity", "chartists")}
    f = CACHE / k[:2] / f"{k}.npz"
    f.parent.mkdir(parents=True, exist_ok=True)
    tmp = f.with_name(f"{k}.{np.random.default_rng().integers(1 << 40)}.tmp.npz")
    np.savez_compressed(tmp, **{x: (json.dumps(v) if x in ("symbols", "groups", "metrics", "makers") else v) for x, v in r.items()})
    tmp.replace(f)
    return r
