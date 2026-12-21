# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## System Design Trainer

Local web app for learning system design interactively. Drag blocks onto a canvas, connect them, run simulated load, watch it break, fix it. Claude Code runs in an embedded terminal and talks to the app over MCP to coach, check steps, change requirements and inject load.

Full spec: `docs/SPEC.md`. Read it before starting any phase.

Visual style: `docs/STYLE.md` ("cute sketchbook": pastel category fills, plum ink, Shantell Sans, gauges, alert lights). Its mockups are `docs/mockups/StyleCute.dc.html` (scene under load) and `docs/mockups/Products.dc.html` (product blocks). Every color and font is a token in `frontend/src/tokens.css`; components use `var(--token)`, never hex values. The older mockups (`Main`, `Breaking`, `Compare`) still show the screen layout and panel structure, not the look. The `.dc.html` files are design-tool sources: read them for values and structure, don't copy the markup. They won't run standalone.

## Stack
- Backend: Python 3.12+, FastAPI, official `mcp` Python SDK 2.x (`MCPServer`), uv for deps
- Frontend: React + TypeScript + Vite, `@xyflow/react` (React Flow), rough.js for hand-drawn style, Zustand for state
- Terminal: ttyd running `claude`, embedded via iframe
- Simulator: TypeScript, runs in the browser. Backend never simulates.

## Layout
```
backend/      FastAPI app, MCP server, websocket state sync
frontend/     React app (canvas, sim, panels)
  src/blocks/          block registry (one file per block type)
  src/blocks/presets/  product presets (<product>.ts: Redis, Kafka, ...) over a generic block
  src/sim/             simulator engine, pure functions, no React
  src/sim/handlers/    per-behavior handlers: (node, inbound flows, dt) -> (outbound flows, metrics)
  src/lessons/         lesson loader, lesson store + UI (also loads explainer files)
  src/explainers/      explainer player + UI
  src/compare/         compare view: two designs, scripted scenarios, results table
  src/sketch/          Sketch mode: Excalidraw scene per design, block library, get_sketch summary
lessons/      lesson JSON files
explainers/   explainer JSON files (+ graphs/ for saved starting graphs)
docs/         SPEC.md and design notes
.mcp.json     registers the `sysdesign` MCP server (http://localhost:8000/mcp) for `claude`
```

## Frontend notes
- `docs/frontend-guide.md` explains the frontend for a backend engineer (tools, file map, data flow). Keep it current when the frontend changes.
- React Flow is v13: `onNodesChange` gets a changeset, apply with `changes.applyTo(nodes)` (`applyNodeChanges` is gone). Re-parent with `changeParent` from `useReactFlow()`.
- The saved-design format (`frontend/src/design.ts`) is ours, not React Flow's. Lessons, explainers and MCP read it.

## Rules
- Sandbox mode must work with no backend and no Claude, and build as a static site. Lessons, explainers and tutor are layers on top; sandbox never imports from them.
- KISS. Smallest thing that works. No abstractions until there are 3 users of them.
- Simulator code is pure TS (state in, state out). Unit test it with Vitest.
- One source of truth for the graph: the frontend store. Backend mirrors it over websocket so MCP tools can read and mutate it.
- Block types are data-driven via the registry. Adding a block must not require touching the simulator core.
- Every numeric default in a product preset needs a `sources` entry or a `notes` line saying it's an estimate. No unsourced precision.
- Verify library APIs against current docs before using them (React Flow, MCP SDK, ttyd flags change).
- If unsure about something, say so. Don't guess.

## Study notes
`docs/study-notes.md` is the user's own and gitignored; `docs/study-notes_example.md` is the committed starting point. If the example exists but `docs/study-notes.md` doesn't, offer to create it by copying the example (or as an empty file) before reading or adding notes. Copy, don't `git mv`: the example must stay committed. Edits go to `docs/study-notes.md`, never to the example, unless the user asks. The dev server only picks up the new file after a restart.

## Library
`library/` holds the user's system design books and articles as text. Everything in it except `add.sh` is gitignored: the books are copyrighted, so never commit them or quote long passages into tracked files.
- Before stating a fact in a lesson, quiz, study note or preset, check `library/INDEX.md` for what's there and grep `library/text/` (`grep -n -i -C3 <term>`). Cite title and page: the nearest `=== page N ===` line above the hit. EPUBs have no pages: cite the chapter (the nearest `=== section N: <title> ===` line) and the nearest `## ` heading above the hit.
- The first time you use a book, add its chapters with their start pages (EPUB: section numbers) under its row in `INDEX.md`.
- If the library doesn't cover it, say so and verify the fact elsewhere.
- To add a book: `library/add.sh <file.pdf|.epub|.txt|.md> ["Title"]`. A scanned PDF with no text layer needs OCR first (`ocrmypdf`). A DRM-protected EPUB can't be converted.

## Weak-spots quiz
When the user gets something wrong or is clearly unsure, add 1-3 questions on that idea to `quizzes/weak-spots.json` without asking, then say so in one line. Signals: `misses` from the `get_quiz` MCP tool (check it whenever you're helping with the app), a wrong estimate or design choice in a lesson, asking about the same idea twice.
- Same format as the other quizzes (`frontend/src/quiz/quiz.ts`). Test the idea from a new angle; don't copy the missed question. Vary the answer index.
- Facts must match `docs/study-notes.md` and the lessons. Set `note` to the exact study-note title when one covers it. If nothing covers it, verify the fact first and keep `why` to what you checked.
- Append only. Don't delete or rewrite questions there unless asked.
- The file is gitignored (the repo is public): never commit it. If it doesn't exist, create it as `{ "topic": "My weak spots (Claude adds these)", "questions": [] }` plus your questions, and tell the user to restart the dev server once (new quiz files are only picked up at startup).
- After editing, run `cd frontend && npx vitest run src/quiz`. The open app reloads with the new questions.
- **Anki (optional):** if `solutions/anki.json` exists (`{ "deck": "<deck name>" }`, gitignored) and Anki MCP tools are connected, also send each new weak-spot question, and each `get_quiz` miss, to that deck as a card: the question alone on the front (no choices), the answer and why on the back. Search the deck for the question first (one card per question) and follow the deck's profile (`get_deck_profile`). No file or no Anki tools: skip it silently.

## Commands
- Backend: `cd backend && uv run uvicorn app.main:app --reload --port 8000`
- Frontend: `cd frontend && npm run dev` (http://localhost:5173). Build: `npm run build`. Lint: `npm run lint` (oxlint)
- Terminal: `ttyd -W -O -i lo0 -p 7681 -t fontSize=15 tmux new -A -s sysdesign claude` (run from repo root; `brew install ttyd tmux` first; tmux keeps Claude alive across page reloads; see `docs/terminal-ttyd.md`)
- Tests: `cd frontend && npm test`, `cd backend && uv run pytest`
- Single test: `npx vitest run src/sim/foo.test.ts` or `-t "test name"`; `uv run pytest tests/test_x.py::test_name`

## Working style
- Work phase by phase (see SPEC). Stop at the end of each phase, show how to run it, and wait.
- Commit at each working checkpoint with a short message.
- When a commit adds or changes something a user can see or do, add a line to `CHANGELOG.md` under today's date (newest first, plain words, no internal refactors).
