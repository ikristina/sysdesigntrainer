# Lesson notes on disk: solutions/<lesson-id>.<variant-id>.md at the repo root (gitignored: the repo is public).
# Before notes were per variant there was one solutions/<lesson-id>.md: the first variant opened takes it over.
# The browser sends them over /ws, so they outlive localStorage and any one browser.
# Format: one section per note, each opened by a marker line, so a "## heading" inside a note is safe:
#   <!-- note: estimation -->
#   ## Estimation
#   ...text...
import re
from pathlib import Path

DIR = Path(__file__).resolve().parents[2] / "solutions"
ID = re.compile(r"[a-z0-9][a-z0-9-]{0,99}")  # lesson and variant ids; anything else could escape DIR
KEY = re.compile(r"[a-z_]{1,40}")
MARKER = re.compile(r"^<!-- note: ([a-z_]+) -->\n## [^\n]*\n", re.M)


def path(lesson_id: str, variant: str = "") -> Path:
    for i in (lesson_id, variant) if variant else (lesson_id,):
        if not ID.fullmatch(i):
            raise ValueError(f"bad id: {i!r}")
    return DIR / (f"{lesson_id}.{variant}.md" if variant else f"{lesson_id}.md")


def load(lesson_id: str, variant: str = "") -> dict[str, str] | None:
    """The saved notes by key, or None if this variant has no file yet."""
    p = path(lesson_id, variant)
    if not p.exists() and variant and path(lesson_id).exists():
        path(lesson_id).rename(p)  # the old one-file-per-lesson notes
    if not p.exists():
        return None
    parts = MARKER.split(p.read_text())
    return {k: v.strip("\n") for k, v in zip(parts[1::2], parts[2::2])}


def mtime(lesson_id: str, variant: str) -> int | None:
    """When the notes file last changed, in ms since the epoch (the browser compares it with its last edit)."""
    p = path(lesson_id, variant)
    return p.stat().st_mtime_ns // 1_000_000 if p.exists() else None


def save(lesson_id: str, variant: str, title: str, sections: list[dict]) -> None:
    """sections: [{key, title, text}] in display order. Empty notes are left out."""
    out = [f"# {title.strip() or lesson_id}\n"]
    for s in sections:
        key, text = str(s.get("key", "")), str(s.get("text", "")).strip("\n")
        if KEY.fullmatch(key) and text.strip():
            heading = str(s.get("title", key)).replace("\n", " ")
            out.append(f"<!-- note: {key} -->\n## {heading}\n{text}\n")
    DIR.mkdir(exist_ok=True)
    path(lesson_id, variant).write_text("\n".join(out))
