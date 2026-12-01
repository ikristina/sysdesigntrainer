#!/usr/bin/env bash
# Add a book or article to the private library (everything here but this script is gitignored).
#   library/add.sh <file.pdf|.txt|.md> ["Title"]
# PDFs become text/<name>.txt with "=== page N ===" markers, so a grep hit can be cited by page.
set -euo pipefail
src=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
title=${2:-$(basename "${src%.*}")}
cd "$(dirname "$0")"
name=$(basename "${src%.*}" | tr '[:upper:]' '[:lower:]' | tr -cs '[:alnum:]' '-' | sed 's/^-//; s/-$//')
mkdir -p pdf text
case "$src" in
  *.pdf)
    out="text/$name.txt"
    cp -n "$src" pdf/ 2>/dev/null || true
    pdftotext -layout "$src" - | awk 'BEGIN { p = 1; print "=== page 1 ===" }
      { n = split($0, part, "\f"); for (i = 1; i <= n; i++) { if (i > 1) print "=== page " ++p " ==="; print part[i] } }' > "$out"
    pages=$(pdfinfo "$src" | awk '/^Pages:/ { print $2 }')
    # ponytail: scanned PDFs have no text layer; run them through ocrmypdf first if this fires.
    [ "$(tr -d '[:space:]' < "$out" | wc -c)" -gt $((pages * 200)) ] || echo "warning: $src has almost no text (scanned?). OCR it first: brew install ocrmypdf" >&2 ;;
  *.txt|*.md)
    out="text/$name.${src##*.}"; cp "$src" "$out"; pages=- ;;
  *) echo "pdf, txt or md only" >&2; exit 1 ;;
esac
[ -f INDEX.md ] || cat > INDEX.md <<'HEAD'
# Library index

Private: books and articles, as text Claude can grep. Add with `library/add.sh <file> ["Title"]`.
Under each book, Claude lists its chapters with page numbers the first time it uses the book.

| Title | Text | Pages | Added |
|---|---|---|---|
HEAD
grep -qF "| $out |" INDEX.md || echo "| $title | $out | $pages | $(date +%F) |" >> INDEX.md
echo "added $out ($pages pages)"
