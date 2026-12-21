# Designs on disk: solutions/designs/<name>.json (gitignored with the rest of solutions/), so a design isn't
# stuck in one browser's localStorage. One file per design: the sim graph and its Excalidraw sketch side by
# side, the same format as the app's Export JSON. Names: "sandbox", or "<lesson-id>.<variant-id>".
import json
import os
import re
from pathlib import Path

from .solutions import DIR as SOLUTIONS

DIR = SOLUTIONS / "designs"
NAME = re.compile(r"[a-z0-9][a-z0-9-]{0,99}(\.[a-z0-9][a-z0-9-]{0,99})?")  # no slashes or "..": can't leave DIR


def path(name: str) -> Path:
    if not NAME.fullmatch(name):
        raise ValueError(f"bad design name: {name!r}")
    return DIR / f"{name}.json"


def load(name: str) -> dict | None:
    """The saved design, or None if there's no file yet (or it isn't valid JSON)."""
    p = path(name)
    try:
        return json.loads(p.read_text()) if p.exists() else None
    except json.JSONDecodeError:
        return None


def mtime(name: str) -> int | None:
    """When the file last changed, in ms since the epoch (the browser compares it with its last edit)."""
    p = path(name)
    return p.stat().st_mtime_ns // 1_000_000 if p.exists() else None


def save(name: str, data: dict) -> None:
    if not isinstance(data, dict):
        raise ValueError("design must be an object")
    p = path(name)
    DIR.mkdir(parents=True, exist_ok=True)
    tmp = p.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(data, indent=1))
    os.replace(tmp, p)  # a crash mid-write leaves the old file, not half a file
