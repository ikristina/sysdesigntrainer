#!/usr/bin/env bash
# Add a book or article to the private library (everything here but this script is gitignored).
#   library/add.sh <file.pdf|.epub|.txt|.md> ["Title"]
# The text file is named after the title (or the file name). PDFs become text/<name>.txt with "=== page N ===" markers, so a grep hit can be cited by page.
# EPUBs have no pages: "=== section N: <heading> ===" markers instead, and headings kept as "# ..." lines.
set -euo pipefail
src=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
title=${2:-$(basename "${src%.*}")}
cd "$(dirname "$0")"
name=$(echo "$title" | tr '[:upper:]' '[:lower:]' | tr -cs '[:alnum:]' '-' | sed 's/^-//; s/-$//')
mkdir -p originals text
case "$src" in
  *.pdf)
    out="text/$name.txt"
    cp -n "$src" originals/ 2>/dev/null || true
    pdftotext -layout "$src" - | awk 'BEGIN { p = 1; print "=== page 1 ===" }
      { n = split($0, part, "\f"); for (i = 1; i <= n; i++) { if (i > 1) print "=== page " ++p " ==="; print part[i] } }' > "$out"
    pages="$(pdfinfo "$src" | awk '/^Pages:/ { print $2 }') pages"
    # ponytail: scanned PDFs have no text layer; run them through ocrmypdf first if this fires.
    [ "$(tr -d '[:space:]' < "$out" | wc -c)" -gt $((${pages% pages} * 200)) ] || echo "warning: $src has almost no text (scanned?). OCR it first: brew install ocrmypdf" >&2 ;;
  *.epub)
    out="text/$name.txt"
    cp -n "$src" originals/ 2>/dev/null || true
    # An EPUB is a zip of XHTML files; the OPF spine gives their reading order. Python stdlib only.
    pages="$(python3 - "$src" "$out" <<'PY'
import re, sys, zipfile, posixpath, xml.etree.ElementTree as ET
from html.parser import HTMLParser
z = zipfile.ZipFile(sys.argv[1])
if 'META-INF/encryption.xml' in z.namelist():
    sys.exit('DRM-protected EPUB: it can only be read in the store app it came from')
ns = {'c': 'urn:oasis:names:tc:opendocument:xmlns:container', 'o': 'http://www.idpf.org/2007/opf'}
opf = ET.fromstring(z.read('META-INF/container.xml')).find('.//c:rootfile', ns).get('full-path')
pkg = ET.fromstring(z.read(opf))
items = {i.get('id'): i.get('href') for i in pkg.find('o:manifest', ns)}
BLOCK = {'p', 'div', 'br', 'li', 'tr', 'pre', 'blockquote', 'section', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6'}
class Text(HTMLParser):
    def __init__(self):
        super().__init__(); self.out, self.head, self.heading, self.skip = [], None, None, 0
    def handle_starttag(self, tag, attrs):
        if tag in ('script', 'style'): self.skip += 1
        if tag in BLOCK: self.out.append('\n')
        if tag in ('h1', 'h2', 'h3'): self.head = []; self.out.append('#' * int(tag[1]) + ' ')
    def handle_endtag(self, tag):
        if tag in ('script', 'style'): self.skip -= 1
        if tag in ('h1', 'h2', 'h3') and self.head is not None:
            self.heading = self.heading or ' '.join(''.join(self.head).split()); self.head = None
        if tag in BLOCK: self.out.append('\n')
    def handle_data(self, data):
        if self.skip: return
        data = re.sub(r'\s+', ' ', data)  # source line breaks inside a paragraph would split phrases
        self.out.append(data)
        if self.head is not None: self.head.append(data)
n = 0
with open(sys.argv[2], 'w') as f:
    for ref in pkg.find('o:spine', ns):
        href = items.get(ref.get('idref'))
        if not href: continue
        t = Text(); t.feed(z.read(posixpath.join(posixpath.dirname(opf), href)).decode('utf-8', 'replace'))
        body = '\n'.join(l.strip() for l in ''.join(t.out).splitlines())
        while '\n\n\n' in body: body = body.replace('\n\n\n', '\n\n')
        if not body.strip(): continue
        n += 1
        f.write(f'=== section {n}: {t.heading or href} ===\n{body.strip()}\n\n')
print(f'{n} sections')
PY
)" ;;
  *.txt|*.md)
    out="text/$name.${src##*.}"; cp "$src" "$out"; pages=- ;;
  *) echo "pdf, epub, txt or md only" >&2; exit 1 ;;
esac
[ -f INDEX.md ] || cat > INDEX.md <<'HEAD'
# Library index

Private: books and articles, as text Claude can grep. Add with `library/add.sh <file> ["Title"]`.
Under each book, Claude lists its chapters with start pages (EPUB: section numbers) the first time it uses the book.

| Title | Text | Size | Added |
|---|---|---|---|
HEAD
grep -qF "| $out |" INDEX.md || echo "| $title | $out | $pages | $(date +%F) |" >> INDEX.md
echo "added $out ($pages)"
