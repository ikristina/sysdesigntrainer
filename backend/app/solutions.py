# Lesson notes on disk: solutions/<lesson-id>.md at the repo root (gitignored: the repo is public).
# The browser sends them over /ws, so they outlive localStorage and any one browser.
# Format: one section per note, each opened by a marker line, so a "## heading" inside a note is safe:
#   <!-- note: estimation -->
#   ## Estimation
#   ...text...
import re
from pathlib import Path

DIR = Path(__file__).resolve().parents[2] / "solutions"
ID = re.compile(r"[a-z0-9][a-z0-9-]{0,99}")  # lesson ids; anything else could escape DIR
KEY = re.compile(r"[a-z_]{1,40}")
MARKER = re.compile(r"^<!-- note: ([a-z_]+) -->\n## [^\n]*\n", re.M)


def path(lesson_id: str) -> Path:
    if not ID.fullmatch(lesson_id):
        raise ValueError(f"bad lesson id: {lesson_id!r}")
    return DIR / f"{lesson_id}.md"


def load(lesson_id: str) -> dict[str, str] | None:
    """The saved notes by key, or None if this lesson has no file yet."""
    p = path(lesson_id)
    if not p.exists():
        return None
    parts = MARKER.split(p.read_text())
    return {k: v.strip("\n") for k, v in zip(parts[1::2], parts[2::2])}


def save(lesson_id: str, title: str, sections: list[dict]) -> None:
    """sections: [{key, title, text}] in display order. Empty notes are left out."""
    out = [f"# {title.strip() or lesson_id}\n"]
    for s in sections:
        key, text = str(s.get("key", "")), str(s.get("text", "")).strip("\n")
        if KEY.fullmatch(key) and text.strip():
            heading = str(s.get("title", key)).replace("\n", " ")
            out.append(f"<!-- note: {key} -->\n## {heading}\n{text}\n")
    DIR.mkdir(exist_ok=True)
    path(lesson_id).write_text("\n".join(out))
