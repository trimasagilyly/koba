import datetime as dt, json, os, shutil, subprocess, sys
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
REPO = Path(__file__).resolve().parents[2]


@pytest.fixture()
def home(tmp_path, monkeypatch):
    from polisim_research import paths

    monkeypatch.setenv("POLISIM_HOME", str(tmp_path))
    for k, v in {"HOME": tmp_path, "DATASETS": tmp_path / "datasets", "EXPERIMENTS": tmp_path / "experiments"}.items():
        monkeypatch.setattr(paths, k, v)
    return tmp_path


def prov(**k):
    from polisim_research.data import Provenance

    return Provenance(**{"source": "software test", "license": "test", "currency": "VND", "adjustment": "none", **k})


def frame(n=80, sym="AAA", seed=0):
    r = np.random.default_rng(seed)
    c = np.round(20000 * np.exp(np.cumsum(r.normal(0, 0.01, n))), -1)
    o = np.r_[20000, c[:-1]]
    return pd.DataFrame({"symbol": sym, "date": pd.bdate_range("2024-01-02", periods=n), "open": o, "high": np.maximum(o, c) + 50, "low": np.minimum(o, c) - 50, "close": c, "volume": 1000.0, "exchange": "HOSE"})


def checks(df, kind="ohlcv", **k):
    from polisim_research.data import validate

    return {f["id"]: f for f in validate(df, kind, k.pop("prov", prov()), dt.date(2026, 1, 1), **k)}


# ---------------------------------------------------------------- data validation
def test_sound_data_raises_no_errors():
    assert not [f for f in checks(frame()).values() if f["severity"] == "error"]


@pytest.mark.parametrize("mutate,expected", [
    (lambda d: pd.concat([d, d.iloc[[5]]], ignore_index=True), "duplicates"),
    (lambda d: d.assign(close=d.close.where(d.index != 7, -5)), "invalid_price"),
    (lambda d: d.assign(high=d.high.where(d.index != 7, 1.0)), "ohlc_inconsistent"),
    (lambda d: d.iloc[::-1].reset_index(drop=True), "non_monotonic"),
    (lambda d: d.assign(close=d.close.where(d.index != 7)), "missing_values"),
    (lambda d: d.assign(volume=-1.0), "negative_volume"),
    (lambda d: d.assign(**{c: d[c].where(d.index < 40, d[c] / 2) for c in ("open", "high", "low", "close")}), "split_like"),
    (lambda d: d.assign(date=d.date + pd.Timedelta(days=2000)), "future_dates"),
    (lambda d: pd.concat([d, frame(sym="BBB", seed=1)], ignore_index=True), "survivorship"),
    (lambda d: pd.concat([d.drop(index=[10, 11]), frame(sym="BBB", seed=1)], ignore_index=True), "missing_days"),
    (lambda d: d.assign(close=d.close.where((d.index < 20) | (d.index > 35), d.close[20])), "stale_prices"),
    (lambda d: d.drop(columns="exchange"), "exchange_missing"),
])
def test_each_defect_is_detected(mutate, expected):
    assert expected in checks(mutate(frame()))


def test_recorded_corporate_action_explains_a_split():
    d = frame()
    d.loc[d.index >= 40, ["open", "high", "low", "close"]] /= 2
    a = pd.DataFrame({"symbol": ["AAA"], "ex_date": [d.date[40]]})
    assert "split_like" in checks(d) and "split_like" not in checks(d, actions=a)


def test_fundamentals_look_ahead_and_staleness():
    f = pd.DataFrame({"symbol": ["A"], "period_end": [pd.Timestamp("2023-12-31")], "published_at": [pd.Timestamp("2023-11-01")], "item": ["eps"], "value": [1.0]})
    assert {"look_ahead", "stale_fundamentals"} <= set(checks(f, "fundamentals"))


def test_synthetic_snapshot_reproduces_the_audited_defects(home):
    from polisim_research import data

    m = data.ingest(data.PROVIDERS["synthetic-snapshot"].fetch())
    q = {f["id"]: f for f in json.loads((home / "datasets" / m["dataset_id"] / "quality.json").read_text())}
    assert m["rows"] == 608 and q["exchange_uniform"]["count"] == 608 and q["undated_history"]["count"] == 325 and "market_cap_inconsistent" in q
    with pytest.raises(SystemExit, match="cannot be marked"):
        data.attest(m["dataset_id"], "me", "x")


def test_import_is_versioned_immutable_and_never_repairs(home, tmp_path):
    from polisim_research import data

    d = frame()
    d.loc[3, "close"] = np.nan
    f = tmp_path / "x.csv"
    d.rename(columns={"close": "Gia dong cua"}).to_csv(f, index=False)
    fetch = lambda: data.PROVIDERS["file"].fetch(path=str(f), name="x", kind="ohlcv", provenance=prov(), columns={"close": "Gia dong cua"})
    m = data.ingest(fetch())
    assert data.ingest(fetch())["imported_at"] == m["imported_at"], "same bytes, same dataset"
    _, back = data.load(m["dataset_id"])
    assert back["close"].isna().sum() == 1 and len(back) == len(d)
    assert data.query(m["dataset_id"], "select count(*) n from data").n[0] == 80
    p = home / "datasets" / m["dataset_id"] / "data.parquet"
    back.iloc[1:].to_parquet(p)
    with pytest.raises(SystemExit, match="does not match its checksum"):
        data.load(m["dataset_id"])


def test_universe_from_data_runs_in_the_engine(home, tmp_path):
    from polisim_research import data

    f = tmp_path / "x.parquet"
    pd.concat([frame(), frame(sym="BBB", seed=1)]).to_parquet(f)
    m = data.ingest(data.PROVIDERS["file"].fetch(path=str(f), name="u", kind="ohlcv", provenance=prov()))
    u = data.universe(m["dataset_id"], ["AAA", "BBB"], {"AAA": 1e8, "BBB": 2e8})["universe"]
    assert u["status"] == "unverified" and u["datasetChecksum"] == m["checksum_sha256"] and 0.005 < u["securities"][0]["dailyVol"] < 0.02
    r = subprocess.run(["node", str(REPO / "cli/polisim.ts"), "simulate", "tiny", "--json", "--set", f"universe={json.dumps(u)}"], capture_output=True, text=True)
    assert r.returncode == 0, r.stderr
    assert len(json.loads(r.stdout)["perSecurity"]) == 2


# ---------------------------------------------------------------- inference
def test_multiplicity_corrections_match_statsmodels():
    from statsmodels.stats.multitest import multipletests
    from polisim_research.inference import benjamini_hochberg, holm

    p = np.random.default_rng(1).uniform(0, 0.2, 25)
    assert np.allclose(holm(p), multipletests(p, method="holm")[1]) and np.allclose(benjamini_hochberg(p), multipletests(p, method="fdr_bh")[1])
    assert np.isnan(holm([0.01, np.nan])[1])


def test_paired_test_has_nominal_size_and_ci_coverage():
    from polisim_research.inference import bootstrap_ci, one_sample

    g = np.random.default_rng(2)
    rej = np.mean([one_sample(g.normal(0, 1, 40))["p"] < 0.05 for _ in range(400)])
    cov = np.mean([(lambda c: c[0] < 1 < c[1])(bootstrap_ci(g.normal(1, 1, 50), n=1000)) for _ in range(400)])
    assert 0.025 < rej < 0.08 and 0.90 < cov < 0.98


def test_mde_is_consistent_with_simulated_power():
    from polisim_research.inference import mde, one_sample

    g = np.random.default_rng(3)
    assert 0.72 < np.mean([one_sample(g.normal(mde(1, 60), 1, 60))["p"] < 0.05 for _ in range(400)]) < 0.88


def test_degenerate_differences_do_not_produce_fake_significance():
    from polisim_research.inference import one_sample

    r = one_sample(np.zeros(20))
    assert r["p"] == 1.0 and r["effect"] == 0


# ---------------------------------------------------------------- econometrics
def garch_path(n=6000, a=0.08, b=0.9, seed=4):
    g, v, out = np.random.default_rng(seed), 1.0, []
    for _ in range(n):
        x = np.sqrt(v) * g.normal()
        out.append(x)
        v = 0.02 + a * x * x + b * v
    return np.array(out) / 100


def test_diagnostics_separate_iid_from_garch():
    from polisim_research.econometrics import diagnostics, garch

    iid, cl = diagnostics(np.random.default_rng(5).normal(0, 0.01, 3000)), diagnostics(garch_path())
    assert iid["arch_lm_p"] > 0.01 and cl["arch_lm_p"] < 1e-6
    f = garch(garch_path(), dist="normal")
    assert abs(f["params"]["alpha[1]"] - 0.08) < 0.03 and abs(f["persistence"] - 0.98) < 0.02 and f["converged"]


def test_hill_recovers_known_tail():
    from polisim_research.econometrics import hill

    assert abs(hill(np.random.default_rng(6).pareto(3, 200000) + 1, 0.02) - 3) < 0.15


def test_var_model_and_ols():
    from polisim_research.econometrics import ols, var_model

    g = np.random.default_rng(7)
    x = g.normal(size=1000)
    y = np.r_[0, 0.6 * x[:-1]] + g.normal(size=1000)
    v = var_model(pd.DataFrame({"x": x, "y": y}))
    assert v["granger_p"]["x -> y"] < 1e-6 < v["granger_p"]["y -> x"]
    with pytest.raises(ValueError, match="unit root"):
        var_model(pd.DataFrame({"x": np.cumsum(x), "y": y}))
    o = ols(pd.Series(2 + 3 * x + g.normal(size=1000)), pd.DataFrame({"x": x}))
    assert abs(o["coef"]["x"] - 3) < 0.15


def test_short_samples_are_refused():
    from polisim_research.econometrics import garch, risk

    with pytest.raises(ValueError, match="at least"):
        garch(np.zeros(50) + 0.1)
    with pytest.raises(ValueError):
        risk(np.zeros(20), "1 trading day")


def test_risk_requires_horizon_and_matches_definition():
    from polisim_research.econometrics import risk

    r = np.random.default_rng(8).normal(0, 0.01, 5000)
    q = risk(r, "1 trading day")
    assert abs(q["var_0.95"] - 0.01645) < 0.001 and abs(q["es_0.95"] - 0.0206) < 0.0015 and q["horizon"] == "1 trading day"


# ---------------------------------------------------------------- calibration building blocks
def test_moments_and_baselines_behave():
    from polisim_research.calibrate import BASELINES, moments

    r = garch_path(4000)
    for name, fit in BASELINES.items():
        _, sim = fit(r)
        s = sim(4000, np.random.default_rng(0))
        assert len(s) == 4000 and 0.5 < s.std() / r.std() < 2, name
    clustering = lambda f: np.mean([moments(BASELINES[f](r)[1](4000, np.random.default_rng(i)))[4] for i in range(5)])
    assert clustering("GARCH(1,1)-t") > 0.1 > 0.03 > abs(clustering("Geometric Brownian motion"))


def test_calibration_rejects_overlapping_splits(home, tmp_path):
    from polisim_research import calibrate, data

    m = data.ingest(data.PROVIDERS["arch-index"].fetch(symbol="sp500"))
    plan = {"dataset_id": m["dataset_id"], "symbol": "SP500", "splits": {"train": ["1999-01-01", "2010-12-31"], "validation": ["2010-01-01", "2013-12-31"], "test": ["2014-01-01", "2018-12-31"]}}
    (tmp_path / "p.json").write_text(json.dumps(plan))
    with pytest.raises(SystemExit, match="non-overlapping"):
        calibrate.calibrate(str(tmp_path / "p.json"))


def test_calibration_needs_a_reason_for_every_failed_check(home, tmp_path):
    from polisim_research import calibrate, data

    d = pd.DataFrame({"symbol": "X", "date": pd.bdate_range("2020-01-01", periods=30).strftime("%Y-%m-%d"), "high": 9.0, "low": 8.0, "open": 8.5, "close": 10.0})
    d.to_csv(tmp_path / "bad.csv", index=False)
    m = data.ingest(data.PROVIDERS["file"].fetch(path=str(tmp_path / "bad.csv"), name="bad", kind="index", provenance=prov()))
    (tmp_path / "p.json").write_text(json.dumps({"dataset_id": m["dataset_id"], "symbol": "X"}))
    with pytest.raises(SystemExit, match="ohlc_inconsistent"):
        calibrate.calibrate(str(tmp_path / "p.json"))


def test_burn_in_drops_the_first_days(home):
    from polisim_research import calibrate

    base = json.loads(subprocess.run(["node", str(REPO / "cli/polisim.ts"), "config", "tiny", "--set", "calendar.tradingDays=8"], capture_output=True, text=True, check=True).stdout)
    p = [{"name": "v", "paths": ["universe.securities.0.dailyVol"]}]
    (r0, v0), (r3, v3) = calibrate.abm_returns(base, p, np.array([[0.02]]), [5])[0][0], calibrate.abm_returns(base, p, np.array([[0.02]]), [5], burn=3)[0][0]
    assert len(r0) == 7 and len(v3) == len(r3) + 1 and (r3 == r0[3:]).all() and (v3 == v0[3:]).all()


def test_vndirect_provider_parses_and_refuses(home, monkeypatch):
    from polisim_research import data

    p = data.PROVIDERS["vndirect-daily"]
    body = {"s": "ok", "t": [1577923200, 1578009600], "o": [20.0, 20.5], "h": [21.0, 21.0], "l": [19.9, 20.1], "c": [20.5, 20.2], "v": [100, 200]}  # invented numbers
    monkeypatch.setattr(p, "download", lambda *a: json.dumps(body).encode())
    raw = p.fetch(symbol="abc")
    assert raw.kind == "ohlcv" and raw.provenance.price_unit == 1000 and raw.provenance.license == "unknown" and list(raw.frame["date"]) == ["2020-01-02", "2020-01-03"]
    assert p.fetch(symbol="VNINDEX").kind == "index"
    monkeypatch.setattr(p, "download", lambda *a: b'{"s":"no_data"}')
    with pytest.raises(SystemExit, match="no usable history"):
        p.fetch(symbol="ABC")
    with pytest.raises(SystemExit, match="invalid symbol"):
        p.fetch(symbol="../x")


# ---------------------------------------------------------------- full workflow
def test_import_to_replication_workflow(home, tmp_path):
    """Import -> validate -> configure -> experiment -> analyse -> export -> reproduce from the package alone."""
    from polisim_research import data

    env = {**os.environ, "POLISIM_HOME": str(home), "POLISIM_PYTHON": sys.executable}
    cli = lambda *a, cwd=REPO: subprocess.run(["node", str(REPO / "cli/polisim.ts"), *a], capture_output=True, text=True, env=env, cwd=cwd)
    f = tmp_path / "x.csv"
    frame(sym="AAA").to_csv(f, index=False)
    r = cli("data", "import", str(f), "--name", "wf", "--kind", "ohlcv", "--source", "software test", "--license", "test", "--currency", "VND", "--adjustment", "none", "--band-pct", "7")
    assert r.returncode == 0, r.stderr
    id = json.loads(r.stdout)["dataset_id"]
    u = data.universe(id, ["AAA"], {"AAA": 1e8})["universe"]
    leg = {"lagDays": 0, "availableAt": "open"}
    spec = {"schema": "polisim.experiment/1", "slug": "wf", "title": "Workflow | test", "hypothesis": "None; software test", "kind": "controlled", "base": {"preset": "tiny", "set": {"universe": u}}, "control": {"label": "T+2", "set": {}}, "treatments": [{"label": "T+0", "set": {"rules.settlement": {"securities": leg, "cash": leg}}}], "treatmentVariables": ["rules.settlement"], "factors": [{"name": "noise", "levels": [{"label": "lo", "set": {"participation.noise": 0.02}}, {"label": "hi", "set": {"participation.noise": 0.05}}]}], "replications": 6, "masterSeed": 3, "commonRandomNumbers": True, "primaryOutcomes": ["quotedSpreadBps", "giniChange"], "secondaryOutcomes": ["tradingReturnBps.marketMaker"]}
    (tmp_path / "e.json").write_text(json.dumps(spec))
    r = cli("run", str(tmp_path / "e.json"))
    assert r.returncode == 0, r.stderr
    eid = r.stdout.splitlines()[0]
    r = cli("export", eid)
    assert r.returncode == 0, r.stderr
    pkg = home / "exports" / eid
    for p in ("README.md", "experiment_manifest.json", "configurations/experiment.json", f"data_manifests/{id}-manifest.json", "run_metadata/runs.csv", "results/runs.parquet", "tables/table_primary.tex", "tables/interactions.csv", "figures/effects_forest.svg", "figures/effects_forest.pdf", "analysis_scripts/reproduce.ts", "validation_report.md", "limitations.md"):
        assert (pkg / p).stat().st_size > 0, p
    a = json.loads((pkg / "results/analysis.json").read_text())
    assert a["runs_analysed"] == 24 and {e["n"] for e in a["effects"]} == {6}, "unit must be the replication, not cell x replication"
    iso = tmp_path / "isolated"
    shutil.copytree(pkg, iso)
    r = subprocess.run(["node", str(iso / "analysis_scripts/reproduce.ts")], capture_output=True, text=True, env={**{k: v for k, v in os.environ.items() if not k.startswith(("POLISIM", "PYTHON"))}, "POLISIM_PYTHON": sys.executable})
    assert "ALL 24 RUNS MATCH" in r.stdout and "STATISTICS MATCH" in r.stdout, r.stdout + r.stderr


def test_unpaired_design_uses_welch(home, tmp_path):
    from polisim_research.inference import two_sample

    g = np.random.default_rng(9)
    r = two_sample(g.normal(0, 1, 200), g.normal(0.5, 2, 200))
    assert r["ci_low"] < 0.5 < r["ci_high"] and 0.1 < r["effect_size"] < 0.6


def test_published_schema_file_matches_the_validator():
    from polisim_research.data import SCHEMAS

    assert json.loads((REPO / "data/schemas/datasets.json").read_text()) == SCHEMAS
