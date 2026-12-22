/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // Lessons, explainers, quizzes, study notes and your solutions/my-order.json live at the repo root (../lessons, ../explainers, ../quizzes, ../docs/study-notes.md). The dev server only
  // serves files inside frontend/ unless they're listed here.
  server: { fs: { allow: ['.', '../lessons', '../explainers', '../quizzes', '../docs/study-notes.md', '../docs/study-notes_example.md', '../solutions'] } },
  // Vitest blanks CSS imports by default; registry.test.ts reads tokens.css (?raw) to check the tokens exist.
  // testTimeout: the lesson tests run the simulator for many steps; one took 5.7 s on a CI runner (default 5 s).
  test: { css: { include: [/tokens\.css/] }, testTimeout: 30000 },
})
