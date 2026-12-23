import hashlib, json, os, re, shutil, tempfile
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
HOME = Path(os.environ.get("POLISIM_HOME", REPO / "workspace")).resolve()
DATASETS = HOME / "datasets"
EXPERIMENTS = HOME / "experiments"


def safe_id(x: str) -> str:
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]*", x):
        raise SystemExit(f'error: invalid id "{x}"')
    return x


def sha256(path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for b in iter(lambda: f.read(1 << 20), b""):
            h.update(b)
    return h.hexdigest()


def write_text(path: Path, text: str):
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=path.parent, suffix=".tmp")
    with os.fdopen(fd, "w", encoding="utf8", newline="\n") as f:
        f.write(text)
    shutil.move(tmp, path)


def _clean(o):
    """JSON has no NaN: undefined statistics become null, never a number."""
    if isinstance(o, dict):
        return {str(k): _clean(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)):
        return [_clean(v) for v in o]
    if hasattr(o, "item"):
        o = o.item()
    if isinstance(o, float) and not (o == o and abs(o) != float("inf")):
        return None
    return o


def write_json(path: Path, obj):
    write_text(path, json.dumps(_clean(obj), indent=1, ensure_ascii=False, default=str))


def read_json(path):
    return json.loads(Path(path).read_text(encoding="utf8"))
