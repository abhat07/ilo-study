# ILO Study: start here

A study app for one Imperial Biological Sciences student, used in a Mac browser only. It turns their lecture slides, transcripts and ILOs into retrieval practice scheduled with FSRS. The goal is exams on the 12th and 14th (20 MCQ + 2 essays with weighted subparts), and keeping them studying on low-motivation days. Stack: Vite + TypeScript + Preact, IndexedDB (`idb`), `ts-fsrs`. All data is on the device; sync goes to a private GitHub repo. AI calls cost real money.

Read this file, then go straight to the files below. Read `README.md` (about 100 KB) only for the section about a feature's behaviour (`grep -n '^## ' README.md`), never whole.

## Commands

```bash
export PATH="$HOME/.local/node/bin:$PATH"
npx tsc --noEmit && npx vitest run --exclude 'tests/valley*' && npx vite build   # all three must pass before a push
npx vitest run tests/valley                             # slow (minutes): only when you change valley code, and then it must pass too
npx vitest run tests/<name>.test.ts                     # one test file
npm run dev                                             # local app; demo mode via "Start the demo" (ui/Demo.tsx)
```

## Where things are

- `src/main.tsx`: hash router, app shell (sidebar in `ui/Sidebar.tsx`)
- `src/types.ts`: data model · `src/db.ts`: IndexedDB schema and helpers · `src/backup.ts`: export/import (new stored fields must go here) · `src/settings.ts`: localStorage settings · `src/mode.ts`: demo flag (separate DB, fake AI, no sync)
- `src/styles.css`: all styles in one file (~1300 lines). Light/dark tokens are defined once; reuse them
- `src/ai/`: `client.ts` is the only path to the API (spend cap, logging) · `pricing.ts` model routing · `prompts.ts` prompts and schemas · `mock.ts` demo fake
- `src/engine/`: `scheduler.ts` FSRS · `session.ts` next question + local marking · `generate.ts` question writing · `marking.ts` AI marking · `mastery.ts` · `essay.ts` · `game.ts`/`streak.ts` XP
- `src/learn/`: lessons. `core.ts`/`points.ts`/`sections.ts` content, `progress.ts` time estimates, `writeAhead.ts`/`writer.ts` lesson writing, `briefing.ts`, `map.ts`, `predict.ts`
- `src/plan/`: exam plan, daily target and review forecast (`target.ts`)
- `src/papers/`: past papers (parse, store, guide)
- `src/scenes/`: animated 3D diagrams for lesson steps (`catalogue.ts` parts, `write.ts` prompts)
- `src/ingest/`: PDF/PPTX/VTT → passages, OCR, ILO detection, `pipeline.ts`
- `src/sync/`: GitHub sync, `merge.ts` conflict merge
- `src/valley/`: the 3D valley, hidden since 30 Dec 2026 (`VALLEY_SHOWN` in `shown.ts`; gate anything valley on it) (`state.ts` rewards, `scene.ts` opens the 3D world, `seasons.ts`); models and Blender scripts in `art/valley/`; UI in `ui/Valley*.tsx`
- `src/ui/`: one screen per file (`Home`, `Learn`, `Session`, `QuestionCard`, `ModulePage`, `PlanPage`, `Settings`, …). Shared: `common.tsx`, `Icon.tsx` (line icons), `EmptyState.tsx`, `Confirm.tsx`
- `scripts/`: write-ahead lesson writer, run through `claude -p` on a Mac schedule
- `tests/`: vitest, one file per area

## Rules

- `AGENTS.md` is a symlink to this file so Codex reads the same rules. Edit `CLAUDE.md` only.
- Other sessions edit this folder at the same time. If `git status` isn't clean, work in a git worktree off origin/main (symlink `node_modules`), rebase, then `git push origin HEAD:main`.
- Every push to main deploys live. Small UI changes: test, then push. Features, data, sync, marking, anything costing money: ask first.
- Valley or dinosaur work: read `~/ilo-study/docs/valley-start.md` first, then only what it lists for your task. Keep it up to date when something it says changes.
- Anki is not used: reviews are in ILO (`REVIEWS_IN_ANKI` is false). Ignore `src/anki.ts`, `scripts/anki/`, `ui/AnkiStatus.tsx`, the Anki tests and any Anki text in the README: don't read, extend, test by hand or mention them. Touch them only if a change elsewhere breaks the type check or tests.
- No new ongoing AI cost; prefer free or local. Ideas the user already declined are in memory (`ilo-study-open-findings.md`): don't suggest them again.
- Look: Apple structure with Claude warmth. Warm off-white or charcoal surfaces, serif page headings and question text (local fonts only), system sans for everything else. One accent per screen: clay on shared pages, teal throughout Genetics, blue throughout AMB. Plain lists before cards. No gradients, glows, background drawings or emoji in the interface (line icons from `ui/Icon.tsx`); motion is short fades. One primary button per screen. Slim left sidebar, hidden while studying. Home, short questions, lesson steps and the Progress summary fit one Mac screen. Wrong answers stay violet.
- Plain British English in UI text and the README. Update the README section when a feature's behaviour changes.
- Keep diffs small, reuse existing helpers, and add one test for risky logic (scheduling, marking, sync, data writes).
- Every fixed bug gets one small test that fails without the fix, if a test can reach it. If not, say so.
- If the user corrects the same thing twice, suggest one line for this file (or the global one if it applies everywhere) and add it only on their yes. Suggest removing lines that are out of date or contradict each other.
