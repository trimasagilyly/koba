"""Backup and restore of the workspace: one ZIP file with a SHA-256 for every file."""
import datetime as dt, hashlib, json, zipfile
from pathlib import Path, PurePosixPath

from . import paths

SKIP = {"cache", "server.json"}  # can be recomputed, or belongs to the running program
NAME = "polisim-backup.json"


def running() -> list[str]:
    f = paths.HOME / "experiments"
    return [p.parent.name for p in f.glob("*/status.json") if paths.read_json(p).get("state") == "running"] if f.exists() else []


def backup(target: str | None = None) -> dict:
    if r := running():
        raise SystemExit(f"error: these experiments are running or were interrupted: {', '.join(r)}. Let them finish, or cancel them, then try again.")
    out = Path(target or f"polisim-backup-{dt.datetime.now():%Y%m%d-%H%M%S}.zip").resolve()
    if out.exists():
        raise SystemExit(f"error: {out} exists")
    if out.is_relative_to(paths.HOME):
        raise SystemExit("error: save the backup outside the workspace")
    files = [p for p in sorted(paths.HOME.rglob("*")) if p.is_file() and p.relative_to(paths.HOME).parts[0] not in SKIP and not p.name.endswith(".tmp")]
    if not files:
        raise SystemExit("error: the workspace is empty")
    man, part = {}, out.with_name(out.name + ".part")
    with zipfile.ZipFile(part, "w", zipfile.ZIP_DEFLATED) as z:
        for p in files:
            b, n = p.read_bytes(), p.relative_to(paths.HOME).as_posix()
            z.writestr(n, b); man[n] = hashlib.sha256(b).hexdigest()
        z.writestr(NAME, json.dumps({"schema": "polisim.backup/1", "created_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"), "files": man}))
    part.replace(out)
    return {"file": str(out), "files": len(man), "note": "May contain market data you are not allowed to pass on. Keep it private."}


def restore(source: str, to: str | None = None) -> dict:
    """Checks everything first, writes afterwards, and never overwrites."""
    dest = Path(to).resolve() if to else paths.HOME
    if dest.exists() and any(p.name not in SKIP for p in dest.iterdir()):
        raise SystemExit(f"error: {dest} is not empty. Nothing was changed. Restore into a new folder with --to and set POLISIM_HOME to it.")
    try:
        z = zipfile.ZipFile(source)
        man = json.loads(z.read(NAME))["files"]
    except (OSError, KeyError, zipfile.BadZipFile) as e:
        raise SystemExit(f"error: {source} is not a PoliSim backup ({e})")
    with z:
        if set(z.namelist()) - {NAME} != set(man):
            raise SystemExit("error: the backup holds other files than its list. Nothing was restored.")
        for n, h in man.items():
            q = PurePosixPath(n)
            if q.is_absolute() or ".." in q.parts or "\\" in n or ":" in n:
                raise SystemExit(f"error: unsafe path in the backup: {n}")
            if hashlib.sha256(z.read(n)).hexdigest() != h:
                raise SystemExit(f"error: {n} is damaged. Nothing was restored.")
        for n in man:
            p = dest / n
            p.parent.mkdir(parents=True, exist_ok=True); p.write_bytes(z.read(n))
    return {"folder": str(dest), "files": len(man)}
