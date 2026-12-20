# Cortex

A personal study app for one student (Biological Sciences, Imperial). It builds retrieval practice from **your own**
lecture slides, transcripts and Intended Learning Outcomes (ILOs), and decides what to practise and when. The only
choice you make is which module to study.

Runs in the browser on a phone or laptop. It is an installable PWA (progressive web app), and all learning data stays on the device.

Cortex opens with a one-second, skippable soft blue glow, then shows a daily welcome on the home route. A floating icon dock links Home, Plan, Reef, modules and Settings; ⌘K opens the screen and lecture command palette. The dashboard uses flat cards, while launch and welcome use frosted glass.

---

## Build status

| Stage | Scope | Status |
|---|---|---|
| 1 | Module selection, upload, ILO parsing + confirmation, retrieval session, API key, spending cap, data notice | **Done** |
| 2 | Spaced repetition (FSRS), mastery model, confidence ratings | **Done** |
| 3 | Genetics module; re-ingestion and sync for new uploads | **Done** (Genetics works the same way as AMB; re-upload diffing is in) |
| 4 | More interactive formats | **Started**: drag-to-order, self-explanation prompts, simple lesson lines and technical terms, build-up diagrams and an optional unscored rebuild. Diagram labelling, Punnett/Hardy-Weinberg/PCR simulations and sketch-and-compare are not built yet |
| 5 | Past papers | Not started (by design: do earlier phases first) |

**Not yet verified against the real API.** The full flow was tested end to end in the browser with a built-in fake
model (see [Testing](#testing)). The real Claude calls are written to the SDK's documented API, but they have not
run against a real key yet. The first real upload is the first live test. If a call fails, the app shows the
error and keeps working with what it already has.

---

## Run it

Needs [Node.js](https://nodejs.org) 20 or later.

```powershell
cd studyapp
npm install
npm run dev
```

Open http://localhost:5173.

Production build: `npm run build` creates static files in `dist/`. `npm run preview` serves that build locally.

### Live app (any device)

**https://abhat07.github.io/ilo-study/**

Hosted on GitHub Pages. Every push to `main` runs the tests, builds, and redeploys
(`.github/workflows/deploy.yml`). On a phone, open the link and choose **Add to Home Screen** (iPhone: Share →
Add to Home Screen; Android Chrome: ⋮ → Install app). After the first visit it opens offline.
A new version waits until you are on Home before it reloads, so it never interrupts a question; elsewhere a
**New version: reload** chip in the top bar applies it sooner. A half-typed answer or drawing is also kept if the
page reloads, and cleared once you submit.

Only the app's code is hosted. Each device and browser keeps its **own** data: your key, ILOs, questions and
progress. To move them, use Settings → **Export backup** on one device and **Restore** on the other. The key
is never in the backup, so enter it again on each device.

To try it on a phone over home Wi-Fi without hosting, run `npm run dev -- --host` and open the printed
network address. Everything works except offline mode.

---

## Sync across devices

Settings → **🔄 Sync across devices** keeps uploads, ILOs, questions, progress, XP and spend the same on every
device. The data goes through a **private GitHub repository** (e.g. `abhat07/ilo-study-data`):

* `sync/data.json.gz`: everything except original PDFs, as one gzip-compressed snapshot. Each sync that changes it makes
  a commit with a full new copy, so once a day the app replaces the repo's history with a single commit of the
  current files (only when nothing else wrote since its own last write). Old copies are not kept.
* `blobs/<sha256>.pdf`: original PDFs. Each is uploaded once and downloaded on another device only when you
  press "Show original slide". Files over 20 MB stay on this device only (GitHub refuses uploads that big), and
  a file GitHub refuses is skipped so the rest of the sync still goes through.
* `img/<sha256>.jpg`: slide pictures from PowerPoints, the same way. Up to 30 go up per sync (GitHub limits how
  fast files can be created), so a big batch of decks takes a few minutes to reach your other devices.

**Setup, once per device:** create a fine-grained token with *Only select repositories → ilo-study-data* and
*Contents: Read and write*, then paste the repository name and the token into the Sync card. The token is
stored only in that browser, like the API key, and is never put in backups or the synced copy. The app refuses
to sync to a public repository.

**When it syncs:** when the app opens, when it returns to the foreground, 20 s after changes (an upload, an
answer, confirming ILOs), right after a session ends, every 5 minutes, and from **Sync now**.

**Notepad** (`src/ui/Notepad.tsx`, `src/notes.ts`). The notepad button in the top right corner of every screen is for
jotting down a problem with the app or a small thing you'd like; ⌘ Enter adds the note. Each note is its own synced record (kv
`notes:<id>`) with the page it was written on, its status ("Saved", "Ready to check", "Answered",
"Couldn't do it") and the Mac's reply. A deleted note is kept as an empty record, so another device can't bring it
back. "Start again" keeps your notes. In demo mode, or with sync off, they stay on the device.

**How merging works** (`src/sync/merge.ts`): pull, then merge with this device, then apply locally, then push
if anything changed. If another device pushed in the meantime, it merges again.

* Answers, sessions, spend, upload history and disputes are only ever added, so they are combined (union).
* If two devices answered the same question offline, its spaced-repetition schedule is rebuilt from the combined
  answers. Replay has no random fuzz, so every device computes the same schedule.
* A module's ILO list is taken whole from the device that confirmed it most recently, so deletions propagate.
  Passages: the newest edit wins. Questions keep their strictest status (retired > flagged > active).
* Duplicate questions generated for the same passage on two devices: the unanswered copies are retired.
* Small records (today's target, target-hit days, reef picks, exam dates…) written differently on two devices:
  every device keeps the same one (the first written; an edit of it beats the original), so they agree and stop
  re-uploading. Edits of an existing record reach the other devices too.
* A written lesson always beats an empty copy of the same one.
* Applying a merge only ever adds or updates records. It never wipes, so work done during a sync is kept and
  goes up next time.
* Before merging, the app checks that the synced snapshot contains the required stores and that each record
  has the fields its store needs. Incomplete or malformed snapshots are rejected without applying their data;
  stores added in newer versions remain optional when older snapshots can already be merged without them.

The repository's commit history doubles as a versioned backup. Two-device scenarios are covered by
`tests/sync.test.ts`.

## API key and spending cap

1. Create an API key in the Anthropic Console (console.anthropic.com).
2. In the app, open **Settings (⚙)**. Paste the key and set a **monthly spending limit in pounds**.
   You can also do this on the first upload screen.
3. Accept the one-time **data notice** before any material is sent.

* The key is kept in this browser's `localStorage`, under `ilo.apiKey`. It is not in the source code or the
  repository, and backups leave it out. It is sent only to Anthropic, in the request header.
  **Settings → Remove key** deletes it.
* Spend is estimated for every call from the token counts in the response, at list prices converted at a fixed
  0.80 GBP/USD. The rate is rounded up on purpose so the cap triggers early. Settings shows this month's total and
  each recent call. Your Anthropic Console has the exact bill.
* Before each call the app checks in IndexedDB: spent so far + calls in flight + this call's estimate ≤ cap.
  Reservations are shared across tabs, released when a call settles, and expire after five minutes if a tab
  closes unexpectedly (an active call refreshes its reservation). They are temporary and are not included in
  backups. If the reservation check fails, the app blocks the call. When the cap is
  reached, the app stops calling the API and says so on the home screen. Questions already on the device still
  work, and written answers switch to self-marking against the rubric.
* Generated questions are cached by **passage content hash + ILO + difficulty level** (`genlog` store), so the
  same passage is never paid for twice, even when a call produced nothing usable.

### Which model does what (edit `src/ai/pricing.ts` to change)

| Work | Model | Rough cost |
|---|---|---|
| Finding ILOs (fallback only), matching passages to ILOs, writing questions | `claude-haiku-5-5` | ~£0.001 per generation call (2–4 questions) |
| Marking written answers, "Explain this more" | `claude-opus-5-5` (with server-side refusal fallback on) | ~£0.02 per marked answer, ~£0.01 per explanation |

Written answers are the main cost. A session with 5 of them costs about 10p, and £5 a month is a comfortable cap.

---

## How to use it

1. **Home → Upload material** on a module. Choose **Upload a whole folder** (or drag the folder onto the card on a
   laptop) to add all of a module's slides (PDF/PPTX), transcripts (VTT/SRT/TXT), DOCX notes and ILO list at once.
   Files the app cannot read (for example .apkg or .xlsx) are skipped and listed. For folder uploads, lecture
   numbers come from the lecture folder names first, so files are grouped as organised on disk; a number in a
   filename is used only when no lecture folder supplies one. ILO documents are read first.
2. **Check ILOs.** The app copies ILOs out of your files: "Learning outcomes" slides, "By the end of this lecture
   you should be able to…" lists, or an ILO document. A plain .txt ILO list with one outcome per line gives one ILO
   per line. Edit, reorder, delete or paste ILOs, then confirm. Nothing is
   generated before you confirm.
3. The app matches every passage to ILOs and flags ILOs with **thin coverage** (fewer than 2 passages), then
   starts writing questions in the background.
4. **Start.** One tap; with questions ready, the first one appears in under a second.
5. **What I know.** Shows each ILO's mastery estimate in plain language, the evidence behind it, your
   calibration, uploads, held-back questions and disputes.

**Removing a file:** What I know → Material → **Remove**. Its passages stop being used and questions built on them are retired, but your past answers are kept. With sync on, the removal reaches your other devices and the PDF is deleted from the sync repository; the repository's commit history still has it until you rewrite that history. You can upload the file again later and get fresh questions.

Re-uploading a file with the same name compares it with the previous version. New passages are added and changed
or removed passages are found. Questions built on them are **held back** (status `flagged`) rather than deleted.
Your answers are never deleted.

---

### Extras

The CommandPalette, Briefing, MapPage, CalibrationCard, Notepad, Focus and Doodles components remain in the code
but are off screen in this redesign. Notepad storage and scheduled note work remain available to the writer.

* **☀️ Today's briefing** (`src/learn/briefing.ts`, home screen). What today's target holds and your 3 shakiest
  outcomes, each with the lesson step you miss most. The app builds this itself, free, and its review
  counts are live, the same as the review buttons; the write-ahead computer's first run of the day writes friendlier
  reminders with Claude Code (kv `brief:<date>`, synced). ✕ hides it for the day.
* **🎯 How sure vs how right** (module page). For each confidence level, how often you were right (the line marks
  where it should be), plus **blind spots**: outcomes you answer "Fairly sure"/"Certain" on but get wrong at least
  a third of the time (from 3 such answers).
* **🗺️ Concept map** (`#/m/<module>/map`). Every ILO as a dot in its lecture's column, coloured by mastery, with
  the module-wide ILOs on top. Lines join ILOs taught by the same passages (2 or more), dashed lines show which
  module-wide ILO a lesson feeds. Tap a dot for its details and its lesson.
* **Module pages.** Each page opens with a large title. Outcomes, material, lectures, papers and sync use Mac-style
  grouped lists, empty lists show a short placeholder, and every "are you sure?" is a Mac-style alert sheet
  (`src/ui/Confirm.tsx`, a native dialog, so Esc cancels).
* **🔀 Outcomes you mix up** (`src/engine/confusion.ts`). Two slips between the same pair of ILOs (a written answer
  that is another ILO's answer, or a wrong multiple-choice pick that reads like another ILO) make them a pair. Mixed
  review then asks them back to back, tagged "often mixed up with …", so you have to tell them apart.

## Demo mode

**Settings → 🧪 Demo mode** (or "Try the demo" at the bottom of the home screen) lets you try every feature
without real material or an API key:

* **Sample module** with three short lectures written for the demo: *PCR* (a PDF plus a lecture transcript),
  *Restriction cloning* and *Agarose gel electrophoresis* (PowerPoints with drawn slide pictures: an EcoRI cut
  site, a plasmid map and two gels). They're made on the device and go through the normal upload pipeline:
  reading, ILO confirmation, slide matching and lecture grouping. OCR is skipped in the demo.
* **Fake AI, free.** Lessons, questions, marking, "Explain this more" and the study helper come from a
  deterministic stand-in (`src/ai/mock.ts`). Lesson points are the slides' own sentences and the diagrams are
  hand-written for the seven demo ILOs. Every question type appears: fill-the-gap, multiple choice, short answer
  (marked by key words from the model answer), put-in-order, and link questions within and across lectures. The
  pretend spend still counts towards the cap shown, so the cap can be seen working.
* **Separate sandbox.** Demo data lives in its own database (`ilo-study-demo`). Your real modules, answers,
  XP and streak are untouched, and sync is off. A striped banner stays at the top. **Reset** clears only the
  sandbox and rebuilds it; **Exit demo** returns to your real data.

## Lectures and lessons

Each module is split into **lectures** (`src/learn/lectures.ts`). The split is automatic and free:

* **Files** are grouped by the lecture number in their name: `Lecture_07_Sequencing.pdf` goes to L7, and
  `Transcript_Lectures_07-08…` goes to both L7 and L8. A module-wide document such as an ILO list for lectures
  1–9 belongs to no single lecture.
* **ILOs** go to the lecture whose slides were matched to them most often. An explicit "Lecture N" (or just "N") label wins.
* A lecture shows and counts only the lessons for the ILOs it has now. If an ILO moves to another lecture, a new
  lesson is written there and the old one is hidden (your answers still count). A lecture left with no files or
  ILOs is emptied and hidden. A lesson that came out empty is tried again once its lecture has material.
* You can fix anything under **Lectures → Edit lectures**: rename, add, or move files and ILOs. Your changes
  are kept when the grouping is rebuilt. A file shared by two lectures (slides in an `L11-12 GWAS` folder) stays in
  both when you edit only one of them; moving a file out of a lecture keeps it out.

Each lecture is a **lesson path** (`src/learn/sections.ts`, `src/ui/Learn.tsx`), one section per ILO, taught in
**small steps**:

1. **One idea at a time.** The section is broken into 5–14 steps in teaching order (for PCR: what PCR does →
   denaturation → annealing → extension → why it repeats). Each step has a short name, 1–3 sentences written only
   from that lecture's passages, and a verbatim quote checked on the device (steps that fail the check are
   dropped). Admin and anecdotes are left out. Step text and its growing diagram stay visible together. Simpler
   wording, source material, step chat and earlier steps are behind short disclosures. Text and diagram sit side by
   side when there is room and stack on phones.
2. **Question on that step straight away.** Press "Got it" and answer 1–2 questions on just that idea. Any step
   the model missed gets an on-device fill-the-gap from its quote, so nothing goes untested. Because the exams are
   mostly essays, lessons written from 5 Dec 2026 lean on **written answers**: at least half the questions are short
   explanations, with multiple choice kept for common misconceptions (lessons written earlier are unchanged).
   **Dictation**: every written-answer box has a mic button (bottom right). Click it, speak, click again to stop;
   what you said is added to the end of your answer. It uses the browser's own speech recognition (free, no AI
   cost), so it only shows in browsers that have it (Safari and Chrome do).
   **Exam-style questions** (modelled on the Genetics 2026 paper; lessons and review questions written from then on):
   about one question in three puts the idea in context: data to interpret, a calculation, a new scenario
   (tagged "new scenario"), or the experiment behind the idea.
   * **Select all that apply** (`multi`), like Section 1: "Which TWO…", marked like the exam, a mark per right
     tick minus one per wrong tick, nothing for a blank, never below zero. Single-answer multiple choice is kept for
     questions with exactly one right answer.
   * **Calculate** (`number`): type a number ("0.109", "1.2 × 10^-5", "3,200" all work). Checked on the device,
     free: right within the question's tolerance or half the last decimal place given. The worked method is shown after.
   * **Data and graphs** (`src/ui/DataView.tsx`): a small table, or a line, bar or scatter chart drawn from it (first
     column = x axis, numbers or categories such as genotypes; "Show the numbers" opens the table). Made-up numbers
     are labelled "hypothetical data". The AI marker, explainer and helper get the data as text
     (`src/engine/itemText.ts`). Generated data that couldn't be drawn is rejected with its question.
   * **Older lessons** (written before 5 Dec 2026) get about 4 context questions per section from the write-ahead
     computer (`src/learn/context.ts`, 12 sections per run, subscription not API): inside the lesson if you haven't
     started the section, otherwise in mixed review. So every outcome is tested in context, not only newer ones.
3. **Link it back.** About every third step, where several steps come together, a question ties them up ("Explain
   how denaturation, annealing and extension together double the target each cycle", or put the steps so far in
   order). Lessons written before 7 Dec 2026 had one after every step: every 3rd stays, and the rest are asked in
   review, taking turns with their step's own question.
4. **Arrow on.** The button names the next step ("Next: Annealing →"). **◀ Back** walks back through the steps
   you've already read (into earlier sections too), with their slides; **Forward ▶** and **Return** bring you back.
   From a question, **◀ Back to the steps** opens the step it's about and keeps your half-typed answer; looking back
   before answering counts like using the helper (half evidence, comes back a little sooner). Before moving on, anything you got wrong
   a little earlier (under 50%) comes back for one more try. Every 5th question in a row is a **spaced review** from an
   earlier section or the previous lecture.
   In any review, a point you've got wrong 3 times since you last got it right first shows its lecture passage
   (**Re-read this first**), then asks its least-missed question, and a miss then isn't asked again the same session.
5. **End of section.** Link questions to earlier sections and the previous lecture (essay building blocks), then
   anything under 70% is asked once more. A section is complete when every step is read **and** every question is
   either right (70%+) or has had its one more try; one still wrong then comes back in the FSRS reviews from tomorrow. The lecture's **progress ring** averages its sections, so it stalls
   rather than skipping gaps.
6. At **100%** the lecture switches to **recap**: an FSRS-scheduled session using only that lecture's questions
   (`#/m/<module>/l/<lecture>/recap`).

**Time estimates.** Each lecture shows roughly how long it takes and how much is left (lecture list, home button,
lesson header): reading time per step plus a time per question type (fill-the-gap 30 s, multiple choice 35 s,
put-in-order 50 s, short answer 100 s, with an allowance for repeats). After 5 answers of a type, your own median
time is used instead. Sections not written yet are counted like the lecture's written ones; in a lecture with
none written yet, like the module's written sections at your pace (9 minutes each before any exist). Done lectures show the time for the recap that is due.

**Slides + the lecturer's words.** Each section is written from the whole lecture: its slides *and* the recording
transcript, sent together (slides first, then the transcript; if a lecture is very long, both get an even share and
passages matched to its ILOs are kept first). The model builds each step from whichever explains it best, and
quotes it verbatim either way. In the lesson, a slide quote shows as **📽 slide 12**; a quote from the recording
shows as **🎙 lecturer · 12:30** and opens as "🎙 In the lecture (12:30): …". Steps the lecturer stressed ("this
comes up in the exam") are tagged **⭐ Lecturer stressed this**.

* Add a transcript from the lecture list (**＋ 🎙 transcript** on each lecture) or the lesson's side panel: VTT,
  SRT, TXT (with or without timestamps) or DOCX, e.g. a Panopto caption download. It is filed under that lecture
  whatever the file is called. Transcripts uploaded with the module's other files work too (by lecture number in
  the name).
* Adding a transcript rewrites that lecture's sections you haven't started, so they use it.

**Two lectures in one transcript** (`src/learn/split.ts`, `src/ui/Split.tsx`). A double session often comes as one
recording. Every transcript you upload is checked, free and on the device, at each gap between its passages: a long
pause in the recording (the break), words that open a lecture ("welcome back", "in today's lecture") or close one
("see you next time", "take a five-minute break"), and how much the topic words change, with a small bonus near the
middle. When it finds a clear break (or the file is named for two lectures, e.g. `Transcript_Lectures_07-08`), a
**✂️ Two lectures in one transcript?** card appears on the module page (and under the upload results). It shows the
words either side of the suggested point and why it was picked. **✓ Split here** approves it; **◀ Earlier / Later ▶**
move it one passage; **Pick a different point** lists every point (⭐ marks the likely ones); the two lecture numbers
can be changed; **Not two lectures** dismisses it. Nothing is split until you approve. A transcript from a folder
upload that the folder already ties to one lecture (e.g. `L13 Hardy-Weinberg/transcript L13.srt`) gets no card.

Splitting makes two transcript files (`L7 transcript - … (first part)`, `L8 transcript - … (second part)`) with the
original times, uploads them the normal way, then removes the original: its questions move to the part that holds
their quote (one whose lesson or ILO is gone is retired, answers kept) and unstarted lessons in both lectures are rewritten with their own half. For a transcript already uploaded,
use **✂️ split** next to its 🎙 on the lecture list (or in the lesson's side panel).

**Module-wide ILOs.** On the ILO page, tick **🧭 Module-wide ILO** for the module's overarching outcomes (or paste
them with "Add as module-wide"). They don't get lessons of their own. Every lesson section says which of them it
feeds into (shown under the ILO), and one end-of-section question is synoptic, like planning part of an exam essay
on the module-wide outcome. The module page lists them with the sections that feed into each. They sync as
`plan:aims:<module>:<time>`. Changing them rewrites the sections you haven't started.

**Write ahead.** The module page (and the exam plan) has **✍️ Write lessons ahead**: every section the module still
needs is written now in the background, one lecture at a time, exactly like a lesson written on the spot
(`src/learn/writeAhead.ts`). Each lecture's material is cached after its first section, so the rest of that lecture
is cheap. It takes a few minutes; keep the app open (you can use it meanwhile). If AI stops (offline, over the limit)
it says after how many lectures. Half-price Message Batches were tried first, but Anthropic's API refuses batch
requests that come straight from a web page ("Disallowed CORS origin"), and this app has no server.

**Let my computer write lessons** (Settings, on by default; `npm run write-ahead`). Lessons and mixed-review
questions can be written by Claude Code on your Mac or PC, paid by your Claude subscription instead of the API.
`scripts/write-ahead.mjs` runs the app's own code in Node with a throwaway database: it pulls the synced copy,
writes the day's briefing (first run of the day), every lesson section still missing, predictions for any lecture
without them, and tops up any module with fewer than 10 unseen review questions,
then syncs after each lecture (`scripts/writer.ts`). Only the AI call changes (`setBackend` in
`src/ai/client.ts`): each one is a `claude -p` run with the same model (Haiku 5.5), effort, instructions and
reply schema as the API call, with Claude Code's tools, plugins, hooks, MCP servers and settings switched off
(`scripts/claudeCode.ts`). The same checks then apply to what comes back. Its last report ("wrote 2 lectures,
stopped early: usage limit") is the synced kv record `writer:last` (newest wins), shown on the exam plan,
in Settings and on a lecture that's waiting. A run with nothing to do pushes nothing. If the model's safety filter
refuses a lesson section, the writer tries it once more, then once on Sonnet, then carries on with the lecture's other sections; the log
names every section that wasn't written, and the next run tries those again.

While the switch is on (per device; always off in demo mode), a lecture that isn't written yet shows
"🖥️ waiting for your computer" with **Write it now with the API (≈ £x)**, the Write-ahead card offers the API
as the second choice, and mixed reviews don't write new questions on the spot. Marking and the helper always
use the API.

Setup, once per computer:
1. Install Claude Code and sign in with your Claude account: `claude auth login`.
2. Put the app's sync token in the keychain (Mac): `security add-generic-password -s ilo-study-sync -a "$USER" -w`,
   then paste the token. Elsewhere set `ILO_SYNC_TOKEN`. The sync repo defaults to `abhat07/ilo-study-data`;
   change it with `ILO_SYNC_REPO` or `~/.ilo-study-writer.json` (`{ "repo": "...", "claude": "/path/to/claude" }`).
3. `npm ci`, then `npm run write-ahead` (optionally with module names: `npm run write-ahead -- AMB`).
4. On a Mac, `npm run write-ahead:schedule` runs it at login and every 2 hours while the Mac is on (a launchd
   agent; a run missed during sleep happens on wake). The log is `~/Library/Logs/ilo-study-writer.log`;
   `npm run write-ahead:schedule -- --off` stops it. Schedule it on one computer only.

**Notepad notes (off by default).** With `"codeNotes": true` in `~/.ilo-study-writer.json`, a scheduled run ends by trying
the oldest waiting notepad note, one per run and only if the Claude usage limit wasn't hit (`scripts/codeNotes.ts`,
`scripts/noteWorktree.mjs`). Claude Code (Sonnet) gets a fresh copy of the latest live version at `~/ilo-wt/note-<id>`
and can only read and edit files there. The script then refuses changes to `.github`, `scripts/`, the package files or
`CLAUDE.md`, runs the type check, tests and build, and commits to the local branch `note/<id>`: the note shows "Ready to
check". A question gets an answer; a change that fails is left in its folder and the note says why. **It never goes live
by itself**: nothing is pushed or merged until you approve the branch. The checks run the changed code on your Mac,
before you have seen it. The folder that runs the schedule must be up to date, as an older copy doesn't know about notes.

**Prompt caching.** The system prompt and the lecture material carry cache breakpoints, so the 2nd, 3rd… section
of a lecture reads the lecture back at a tenth of the input price (`requestParams` in `src/ai/client.ts`).

Sections written in an older format (or before the lecture had a transcript) are rewritten the first time you open
the lecture, as long as you haven't started them. Sections you've started keep their questions and answers.

**Simple lines and key terms** (`src/learn/simple.ts`). Each step can show one short everyday-language explanation and tappable meanings for technical terms. The write-ahead computer writes them (subscription, up to 20 sections a run, unfinished ones first) from the step text only, and sync as `simple:<sectionId>`. Old lines are ignored if the step text changes. **Lecture on one page** (`#/m/<module>/l/<lecture>/page`) shows a lecture outline or lets you fill in labels for steps you've already read; this practice does not record answers or change progress. Lesson diagrams build up as you read, and completed sections offer an optional unscored diagram rebuild.

The home card's main button continues the next unfinished lecture. "🔀 Mixed review" still runs the original
cross-module session; lesson questions you haven't reached yet are kept out of it.

Cost: one cheap-model call per ILO section, about 0.5p each with the finer steps, so roughly 25p to write lessons for 50 ILOs.
Sections are written on first open (the first is awaited, the rest continue in the background) and then synced
like everything else.

**Before you start: predictions** (`src/learn/predict.ts`). A lecture you haven't started opens with 1–2 "predict
before you learn" questions (why / what would happen if), which you answer with a guess or skip. Guessing first,
even wrongly, makes the real answer stick (productive failure, the pretesting effect). The write-ahead computer
writes them with Claude Code for every lecture, existing ones included (kv `predict:<lectureId>`, synced). Your
guesses stay on the device you typed them on (`local:guess:<lectureId>`) and come back next to the answers in
Lecture Wrapped.

**Lecture Wrapped** (`src/learn/wrapped.ts`, `ui/Wrapped.tsx`). Finishing a lecture shows a few swipeable cards
(← → also work): sections, questions, answers, time and first-try accuracy; your toughest step; a mistake you later
got right; your prediction against the answer; and how sure you felt against how right you were.

**Boss** (`src/engine/boss.ts`, `ui/Boss.tsx`, `#/m/<module>/l/<lecture>/boss`). A finished lecture offers its boss:
the 5 hardest questions you've met in it (most missed, then closest to forgotten, written and ordering questions
first). All 5 right in one go wins a rare reef creature (great hammerhead, hawksbill turtle, ocean sunfish, leafy
seadragon, zebra shark, dugong, in that order). A miss is saved straight away, and the boss returns the next day
with a fresh set. Answers count like any others. Record: kv `reef:boss:<lectureId>` `{at, upd, won, used}`;
`at` never changes and `upd` grows, so sync keeps the latest try everywhere.

**Focus mode** (`ui/Focus.tsx`). Press **F** in a lesson, session or boss to hide everything
but the question. Optional ocean sound, made in the browser (filtered noise that swells like waves); silent by
default. Both are remembered per device.

## Essay building blocks

* **Evidence cards** (`src/learn/evidence.ts`): mark schemes reward named experimental evidence. The write-ahead
  computer picks the 2–6 key experiments of each lecture with a lesson (6 lectures per run, subscription) and each
  becomes a card tagged "🔬 evidence to cite", asked one way or the other: "What did <experiment> show, and how was
  it done?" or "What experimental evidence supports <idea>?". Its quote is checked against the lecture.
* **Fresh data on review** (`src/learn/variants.ts`): once you get a data, calculation or new-scenario question right,
  the computer (subscription) writes a new version testing the same idea with different numbers, data or context. It
  replaces the old one in review, keeping its answers and schedule, so review can't be passed from memory of the numbers.
* **Links between modules** (`src/learn/crosslinks.ts`): mark schemes reward synthesis across modules. The computer
  reads both modules' lesson outlines and writes up to 8 questions where they genuinely connect ("🔗 AMB ↔ GEN"),
  again when either module gains 3 more sections.
* Both only come up in mixed review once you've started the lesson sections they draw on (`needs`, `unlocked`).
* **New questions get a turn** (`selectNext`): every 4th mixed-review question is a new exam-style one (evidence
  card, link, past-paper question, or a context, data, calculation or select-all question) when one is waiting, so a
  backlog of overdue reviews can't hold them back. The daily target still counts only overdue reviews.
* **"⬆️ For a first"**: under the tutor paragraph, a checklist of every gap between a 3+ mark written answer and a first
  (70%+): doing all of them should earn a first. The marker also sees your earlier misses on the same ILO and names a
  mistake you keep repeating. A rewrite or add-on is marked knowing the earlier class, percentage and checklist, so it
  is credited for each item it covers. The points and model answer are folded away. It never changes the marks.
* **Essay practice reminder** (`src/ui/EssayNudge.tsx`): a home-screen card once every module is ticked as fully uploaded and every lecture is learnt, reminding you to have exam-style essay practice built.

## Past papers (`src/papers/`, module page)

Upload a past paper (.docx, answers highlighted as in the department's answer keys). Future papers can test quite
different content, so papers are used for the **style** of assessment, not its topics.

* **Read on the device, free** (`parse.ts`): each Section 1 multiple-choice question (numbered at the top level,
  options below it; the highlighted options are the answers; text and figures between a question and its options
  belong to it), and each essay with its weighted parts and its "Outline answer" (mark scheme). Marker and moderator
  names are dropped. Figures are stored as small JPEGs (TIFF can't be shown in a browser and is skipped).
* **Style guide** (`guide.ts`): the write-ahead computer reads each paper once (subscription) and writes how the
  module examines (formats, command words, weightings, what mark schemes reward), never its topics, organisms or
  examples. It's added to every new lesson and review question request (`styleBlock`), with an instruction never to
  copy or reuse a past-paper question.
* **Kept unseen for mocks:** nothing from a paper is shown until you tap **I've sat it**. Then its multiple-choice
  questions join mixed review (ids `pp_<paper>_<n>`, the same on every device, tagged "📜 GEN 2025 Q4", with
  their figures), and the outcomes it examined get an "examined 2025" tag. The tag is information only: it doesn't
  change what you're asked.
* Essays and mark schemes are kept for essay practice and mocks later.
* Synced as kv `paper:<module>:<id>` and `paperfig:<paper>:<figure>`.

## Daily target (`src/plan/target.ts`, shown on Home and Plan)

A daily target in **lecture progress** (the same rings as the lectures: 1.0 = one whole lecture), aimed at
finishing every lecture of both modules by **5 Jan** (editable on the plan page; today's target updates at once), so
the days after it are free for review and essay practice. Lectures still left after that date spread over the days up to the exam's review days, and a module
leaves the target on its exam day.

* **Due reviews first.** Every screen shows the reviews left to do now (`toDo`), never the day's goal. Today's plan has one button per module, "Start AMB review" and "Start Genetics review"
  (`#/m/<id>/review`), each ticked off only once nothing is left for today. A review asks every subtopic due by midnight
  once, through a question you haven't seen before when it has one, however long it takes. Under 50% comes back later in the same review, up to 3 tries in all; only the
  first answer moves the schedule. Press End to pause: what's left is still there when you come back. Subtopics
  you haven't met yet are offered once the reviews are finished (the mixed session, `#/m/<id>/study`).
  The target itself asks for up to 30 due reviews a day (split between the modules by how many each has due), fixed
  for the day when you first open the app, so a backlog clears over a few days. The day before a module's exam it asks for
  all of that module's reviews. An answer today to a question you'd already
  answered on an earlier day counts (recap questions inside lessons included; retrying one you just missed doesn't).
  The target (its XP, celebration and streak) needs the reviews as well as the lectures.
* **Forecast.** Under the modules, a "Forecast" row (closed until you tap it) charts the reviews that will newly
  fall due on each of the next 7 days, split by module, counting only the questions you already have.
* **The first exam first** (`deadline.ts`). While lessons are left, the module with the earlier exam leads each day and
  takes 60% of the day's lectures (more if it has more left), so it finishes some days before the other; the other then
  gets the whole day. The day itself is no longer than an even split. After the learn-by date the first exam's module does
  all its reviews and takes 60% of the revision, climbing evenly to 90% on the day before its exam. The other module is held to
  the rest ("5 to do · 12 can wait"); once the first exam is over, what waited is shared over the days left (60 a day, more
  only if it wouldn't fit).
* **Both modules every day**, each as its own block, starting with a different one each day when no exam comes first. Spacing research
  favours short gaps (each module every day); new material sticks better studied in one block before switching.
* **Time:** the minutes on Home, the welcome screen and the Today hub use the same estimate as the exam plan: what is left of
  your lectures, at your own pace.
* **Size:** what's left (about 20 lectures per module until you tick "all lectures uploaded" on the upload page)
  spread evenly over the days to the deadline. It's fixed when you first open the app each day and worked out
  again tomorrow, so a missed or light day is caught up automatically. Ticking "all uploaded" updates today's
  goal straight away.
* **Rewards:** +100 XP when hit, a short confetti burst and a notification (allow them on the card), a target streak, and
  reef visitors for 3, 7, 14 and 21 days in a row (banded coral shrimp, harlequin shrimp, mimic octopus,
  tasselled wobbegong).
* Records: `target:day:<day>` (the day's starting point and goal) and `target:done:<day>` (hit), synced, and
  removed by "Start again".

## Home and navigation (`src/ui/Home.tsx`)

Home shows a greeting, the daily review and lecture estimate, one Start button, today’s tasks, module mastery, exam countdown, streak and XP. Review rows appear before lecture rows; review rows open that module’s review and task rows open the planned lesson or review. Plan, Progress, Reef, modules, Add a module and Settings are in the sidebar. `#/hub/today` and `#/hub/knowledge` now return to Home; `#/hub/progress` opens Progress.

Each open shows a short, skippable Cortex title. On the first open each local day, Continue opens after the welcome with the date, exam countdown and a short streak, yesterday’s score and reef summary. The daily welcome date is stored on this device only. Reduced motion skips the title.

On phones (up to 768px), the sidebar becomes a bottom bar with Home, short module names, Progress, Reef and Settings; Plan remains available from Home. It respects the safe area. Home shows Offline when the device loses its connection and offers a reload when an update is ready. Install from Safari with **Share > Add to Home Screen**.

Each module opens on Lectures, with separate **What I know** and **Materials** tabs. The tabs are in the hash, so browser Back returns to the previous tab or page.

## Progress (`src/learn/tracker.ts`, `src/ui/Progress.tsx`, `#/progress`)

Opened from **Progress** in the sidebar. Nothing new is stored: every number comes from the answers already saved. The summary shows the streak, daily XP goal, study days over 12 weeks, this week and daily quests. Detailed totals can be switched between all modules and an individual module; badges appear last, with earned badges first.

- **Study time**: each answer's time, capped at five minutes, so time on the home screen does not count. Reading lessons is not timed, so it is not counted.
- **Answers, reviews, new**: reviews are answers to questions seen before; new are first-time questions. Elaboration answers are left out.
- **Lectures done**: lectures whose every ILO lesson is read through and whose questions are all right.
- **Accuracy**: share of answers scored 70% or more. **Confidence**: mean of the 1–4 picks.

The page shows all-time totals for the selected module and the last seven days.

## Colour and study layout

Shared screens use clay, Genetics uses teal and AMB uses blue. Wrong answers stay violet. Lesson steps, questions,
feedback, review, boss and completion use a centred study column; lesson diagrams sit beside their text on wide
screens and stack on phones. Question tools remain available where their question needs them.

## Exam plan (`src/plan/`, `#/plan`)

**The exam is a hard deadline** (`src/plan/deadline.ts`, the only place with these rules):

* *Before it:* lessons finish before the review days, and every review falls by the day before. This holds for answers
  you give, and for schedules rebuilt by a sync, a regrouping or a changed exam date (`capToExam`: the day in the last
  week comes from the subtopic's name, so every device picks the same one).
* *On the day:* the module leaves the target, plan and briefing, and the write-ahead run stops writing for it. Its
  reviews stay open if you want a last look.
* *After it:* the module is over: nothing is due, practised, planned or written for it. Its data stays until you delete it.
* The write-ahead run does the module with the nearest exam first.
* A module with no exam date and no learn-by date still ahead is spread over 30 days. Set its exam date on the plan page.

Exam dates (AMB 12 Jan 2027, Genetics 14 Jan 2027 to start with; change them on the plan page, synced as
`plan:exam:<module>:<time>`) drive a **rolling plan** worked out afresh from what's left each time, so a missed day
just spreads over the days remaining. Until a module's uploading is marked complete (tick at the bottom of its upload
page), it assumes 20 lectures, using the average length of your uploaded ones for the rest:

* Each module's unfinished lectures, in order, are spread evenly over the days before its **review days** (about a
  fifth of the time left, 1–5 days), with at least 25 minutes per study day so a light load isn't sliced into
  2-minute bits. Both modules are planned together.
* Days after the lessons are done are light "keep-up" days (recap and weak spots); after the learn-by date each day is
  80 minutes of review and essay practice, shared between the modules as in the daily target.
* **Home** shows a countdown card with today's tasks (each with a Go button); **#/plan** has the countdown, minutes
  a day needed, today's list, weak spots (taught ILOs under 60%), the dates, write-ahead buttons, and a day-by-day
  calendar.

## Questions and marking

* **Questions test the science, not the wording** (`QUESTION_QUALITY` in `src/ai/prompts.ts`): prompts are
  clean written English (never copied transcript speech); fill-the-gap blanks the conceptual part (never a filler
  word like "speculate"), with every acceptable synonym listed; rubrics list the scientific ideas, as many as the
  question needs. Questions with spoken filler or a filler-word blank are rejected on the device, and older ones
  like that are retired on start (your answers are kept).
* **Multiple-choice options are the same length.** No option may stand out as the longest or most detailed one:
  the model is told to write all four alike, and on the device a question whose longest option is noticeably longer
  than its shortest (over 25% and 8+ characters longer) is rejected, whichever option it is. Questions you already
  have like that are retired, and the Mac write-ahead run rewrites just their four options to a similar length (the
  question, the order and the right answer stay), then reactivates them; a rewrite that still fails stays retired,
  and so does a question whose ILO you've since removed.
* **Marking like a tutor** (Haiku 5.5 first, about 0.02p; `src/engine/marking.ts`): judged on the science and the ILO,
  synonyms, paraphrase and correct extra points credited, marks to suit the question (half marks allowed), and
  detailed tutor feedback in the same call. The marks, class and feedback show as soon as they're written; the
  "For a first" checklist and model answer fill in a few seconds later. If Haiku says its confidence is low, you see
  its mark straight away while Sonnet 5.5 marks it again in the background (about 0.55p); if Sonnet disagrees, its mark
  replaces Haiku's and counts, with a note saying what changed and why (Sonnet is shown Haiku's
  mark only to explain the difference, and told to mark independently). **Dispute this mark** on a written answer has Sonnet re-mark it, reading your reason;
  the new mark replaces the old one (and counts towards mastery again).
* **Add to your last answer.** When a 3+ mark written answer comes round again within two hours of an AI-marked
  attempt that wasn't a First, you see that answer and its grade and write only what was missing. The old answer
  and your additions are marked together in the same call, and the feedback says what the additions earned, what is
  still missing and one thing to remember. It counts as weaker evidence for the review schedule. **Write it fresh
  instead** gives the usual blank box. Diagram questions always start blank.
* **Back to last mark.** During a session, once you move on from a question you can reopen the one before from
  the **Back to last mark** button. It shows that question's answer and mark again, and Next returns you to where
  you were. Nothing is recorded or rescheduled. Ending the session still ends it.
* **Fill-the-gap synonyms:** an answer that isn't the expected word is checked by the cheap model; a correct
  synonym is accepted.
* **Detailed feedback** for anything not fully right. Fill-the-gap answers get it automatically (cheap model, saved
  per question and answer so it's never paid for twice); multiple choice, select-all and ordering show the stored
  explanation, with an "Explain more" button for a fuller one.
* **Study helper on every lesson step**, not just questions.
* **Keyboard, start to finish:** type your answer (or pick an option with A–D / 1–4), press **Enter**, then
  **1–4** for how sure you are (1 Guessing, 2 Unsure, 3 Fairly sure, 4 Certain). **Esc** goes back to the answer;
  Shift+Enter is a new line in a written answer. Enter moves on after the feedback and from a lesson step.
  The confidence buttons still work by tap or click.

## Costs

* Everything uses Haiku 5.5, including marking written answers (about 0.02p each, 25 times cheaper than Sonnet).
  Sonnet only re-marks when Haiku is unsure or you dispute a mark. Select-all and calculation answers are marked on
  the device, free.
* The write-ahead computer's jobs (lessons, predictions, briefing, past-paper style guides, context questions for
  older lessons) use your Claude subscription, not the API.
* Mixed-review questions are only written when you start a mixed review and its pool runs low, not in the
  background (lessons have their own).
* Prompt caching (above). Matching passages to ILOs sends the ILO list as a
  cached prefix too.
* Passages are only re-matched when the ILOs themselves change (added, removed or reworded); confirming the same
  list again, reordering it, relabelling lectures or editing module-wide ILOs costs nothing.
* A written answer resubmitted word for word to the same question reuses its mark.
* The OCR engine is shut down after an upload to free memory.
* Settings → Spend this month breaks the spend down by feature.
* With "Let my computer write lessons" on, lessons and review questions come out of your Claude subscription
  instead (above), leaving only marking, feedback and the helper on the API.

## Reef widget for the Mac desktop

Settings → **Reef on your Mac desktop**: an animated reef widget for Übersicht (free). After each sync (at most
every 15 minutes, only when it changed) the app saves `widget/reef.svg` (a self-contained animated SVG) to your
private sync repo. The downloaded `reef.widget` folder fetches it every 10 minutes with a **read-only** token you
put in its `token.txt` (steps in its README). Mac only (iPhone widgets can't animate).

A second widget, **🎯 daily target** (`src/widgets/target-widget.jsx.txt`), shows today's target: both modules'
rings, which to start with, overall progress and the target streak; click it to open the app. The app saves
`widget/target.json` after each sync (at most every 2 minutes, only when it changed) and the widget refreshes
every 2 minutes. After midnight it asks you to open the app so the new day's target can be set. The same
read-only token works for both widgets.

Both widgets are 170 x 170 squares, the size of a native macOS "Small" widget (22 px corners, soft shadow). They
follow the Mac's light or dark look (white or near-black card; the reef's water keeps its own colours and night
mode). The reef fills the square from the middle of the tank. Übersicht widgets can't be dragged, so each
`index.jsx` starts with `CORNER` and `SLOT` settings: by default the target sits top-right and the reef next to it,
16 px apart. Anyone with an older download needs to download again once and copy their existing `token.txt` into
the new folder.

The reef picture is saved by day. The widget switches it to night itself at sunset with its own copy of
`isNightAt` (`src/reef/sun.ts`), so night arrives on time even with the app closed. Weather, souvenirs and new
creatures arrive with the next picture. Widgets downloaded before this change need downloading again for night.

## The learning engine

| Principle | Where it lives |
|---|---|
| Retrieval practice / pretesting: answer before any explanation; "I don't know — show me" still counts as an attempt | `ui/Session.tsx` |
| Spaced repetition: FSRS via `ts-fsrs`, aiming for 85% recall (90% for core concepts); one schedule per subtopic of an ILO, not per question: about 3 neighbouring lesson steps are a subtopic, and every other question on the ILO (context, evidence, module links, end-of-section, extras) joins the one it fits best by passage and wording (`joinSubtopics`, when the app opens, at the start of a review and in the write-ahead run). Each review asks the subtopic's least-practised question, so they take turns. Past-paper questions keep their own schedule. Extra review questions stop at a fair share per ILO (one per idea its lesson teaches, at least 3; double for core concepts). Grade comes from correctness **and** confidence (a correct guess is scheduled sooner): under 50% is Again, under 70% or an unsure answer is Hard, and 70% or more with confidence 3 or 4 is Good. There are no minute-long steps: a missed question is next due tomorrow at the earliest. In a session only an answer under 50% comes back for one more try later that session, and that retry is never retried again. A review is never set after the module's exam, whether from an answer or a rebuilt schedule: one that would be is pulled to a day in the exam's last week, so every point comes back once more without all landing on the day before (an answer given in that week counts as the final review) | `engine/scheduler.ts` |
| Spacing per ILO: new questions target the ILOs with the lowest mastery; mastery decays with time since last success | `engine/generate.ts`, `engine/mastery.ts` |
| Interleaving: the next question avoids the last two ILOs and the last lecture file; wrong answers return once after 4 other questions | `engine/session.ts` (`selectNext`) |
| Elaboration / self-explanation: "Why does this happen?" prompt after level-2+ questions, compared with the lecture | Feedback in `ui/Session.tsx` |
| Confidence before feedback: 4 confidence buttons *are* the submit button | `ui/Session.tsx` |
| Feedback that explains why: per-option explanations for MCQs, rubric points for written answers, quoted source passage highlighted, button to open the full slide and render the original PDF page | `ui/Session.tsx`, `ui/SourceView.tsx` |
| Adaptive difficulty: level 1 recall → 2 explain → 3 apply to a new scenario (transfer), chosen from the ILO's mastery | `engine/generate.ts` (`levelFor`) |
| Dual coding (partial): drag-to-order for processes, source slide shown next to the answer. No learning-style matching | `ui/answers.tsx` |

**Study helper (💬 Ask).** A floating chat bubble on the question screen, running on the cheapest model (Haiku, about 0.03p per message). It sees only the current question, its ILO and the slide the question came from, and labels anything else as "beyond course materials". Before you answer, it gives hints but never the answer. Using it before answering marks that answer as *hinted*: a hinted answer counts half towards mastery, and a correct hinted answer is scheduled sooner (graded Hard), so retrieval practice stays honest. After you answer, it explains freely. Each question starts a fresh conversation.

**Fix-it round.** A point missed 3 times in a row brings a fix-it round instead of the question straight away (once per
point a session, free): your last wrong answer beside the right one with a check on what went wrong, then the point in your own
words from memory, then the lecture passage, then a question on it (a different one if the point has one). It counts as
half evidence and the point comes back the next day.

**Spot the mistake.** About every other time, a fill-the-gap question shows its whole sentence with a believable wrong
term in the gap (the answer to another fill-the-gap in the module; `engine/spot.ts`, free). Click the wrong term, then type the right
one. It is marked as the same question; needing the mistake shown to you counts as a hint.

A module review runs until everything due today is done. Mixed sessions aim for **15 minutes or 24 questions**. Both then show a summary: answered, % correct, mastery changes per
ILO, over- and under-confidence split by question type, and the next review due.

### Colour choices and the evidence

Cortex uses Inter and one palette in both Mac light and dark appearances: pale blue-grey surfaces in light mode and
navy surfaces in dark mode. Settings retains the System, Light and Dark appearance choice. The floating dock carries
Home, Plan, Reef, modules and Settings, with a search button for ⌘K. Dashboard cards are flat with 14px corners;
buttons are pills. Electric blue is the accent, ice blue carries charts and data, and violet appears in gradients and
for wrong answers. Correct answers use soft green; warnings use soft amber. Glass and drifting colour orbs appear only
in the startup and welcome screens. Night-time and learning-stage states do not replace the palette.
AMB keeps the existing blue and GEN uses teal; a short module tag and coloured card edge identify each module while
keeping text, buttons and page surfaces neutral. Linked questions show both module tags and a two-colour edge.

The opening has no words or drawings: one soft blue glow blooms in the centre of the screen, then drifts into place as
the welcome screen's first glow. It takes about a second and plays on every open. Click, Esc or any key skips it; reduced-motion settings skip it
automatically. The welcome screen gives the day's plan, exam countdown, streak and available study facts. Dashboard
Home arranges today's plan, streak, reef, knowledge network, review forecast, activity heatmap and weakest topics in
a 12-column card grid; the remaining briefing, exam and reward tools sit under More. ⌘K opens a keyboard-accessible
palette for screens, lecture search and review.

On study screens the four confidence buttons remain a quiet segmented control. Right and wrong answers also get a tick
or cross, so colour is never the only cue. Answer feedback uses a short transition, with confetti reserved for session
ends, level-ups and finishing a lecture or section. Prompts and lesson text are capped at about 65 characters a line.

### Game layer (`engine/game.ts`)

XP, levels (Nucleotide → Codon → Gene → … → Biosphere), a 20-question daily goal, 3 daily quests (+30 XP each),
18 badges, day streaks and your reef (below). Everything is **derived from your stored answers**, so backups carry it and nothing
can drift. The rules reward good learning:

* New questions earn more than repeats (10 vs 6, plus up to 10 for correctness). Due reviews still count.
* **Honest confidence** earns up to 20 XP via the Brier score, a *proper scoring rule*: for any belief you hold,
  reporting it truthfully maximises your expected XP. A unit test checks this for all four confidence levels.
* "I don't know" earns 3 XP, because attempting before seeing the answer helps.
* Applying an idea to a new case (+10), written answers (+5) and "Think it through" prompts (+5) earn extra.

### Your reef (`src/reef/`, `ui/Reef.tsx`, `ui/ReefPage.tsx`)

XP builds a living coral reef shown in the Reef card on Home (open the full reef page at `#/reef`).
It is all hand-drawn SVG with real species and one true fact each: 67 creatures and 6 corals.

* **Coral from XP.** Every 50 XP lays down a polyp. Each module grows its own coral species (staghorn, brain,
  table, …) from the XP earned on it, so the reef grows with every answer.
* **Schools from lectures.** Each lecture you finish adds 3 fish to that module's school (blue-green chromis,
  sea goldies, …), so many lectures build one big shoal. Every 3rd lecture of a module also brings a special
  creature (clownfish in an anemone, octopus, moray, giant clam, …). The lecture list shows what each lecture adds.
  A lecture's fish stay even if a later wrong answer drops its ring below 100%.
* **A choice at every level-up.** Pick one of 3 creatures (47 to collect). The offers are the same on every device.
* **Streak visitors.** 3 days: cleaner shrimp; 7: green sea turtle; 14: manta ray; 30: whale shark;
  60: humpback whale; 100: coelacanth.
* **The streak shows in the water.** Tiers (Clear water → Spawning night → Bioluminescence → Thriving reef →
  Ancient reef → Living legend) add light rays, coral spawn, glowing plankton and golden light. Missed days
  **bleach** the coral; one study day brings the colour back.
* **Motion.** The reef follows the computer's "reduce motion" setting, so it starts still there. The ▶ chip on the
  reef lets the fish swim anyway (⏸ pauses them). This is saved per device in `localStorage` (`ilo.reefMotion`).

**Streak rules** (`engine/streak.ts`), worked out day by day from your answers:

* Any answer counts, so one question keeps the streak alive.
* **❄️ Freezes (cryptobiosis):** every 7 days of streak earns one (up to 2). A missed day uses one automatically.
* **🩹 Repair:** miss a day with no freeze and you have 2 days to save the streak with a big day (40 answers).
* **💤 Rest day:** choose one weekday that never breaks the streak (applies from the day after you choose).
* **⚡ Boost:** +10% XP per full week of streak, up to +50%, on days you reach the daily goal.
* A gel-electrophoresis calendar on the reef page shows the last 5 weeks, one lane per day.

**Seasons** (`src/reef/seasons.ts`): the reef changes with the calendar, and each event brings a rare visitor if
you reach your daily goal on enough days while it runs:

* 🌕 **Coral mass spawning**, nights 3–7 after the November and December full moons (worked out from the lunar
  cycle), as on the Great Barrier Reef: spawn drifts up. Visitor: basket star (3 goal days).
* 🌌 **The longest night**, 19–23 Dec: bioluminescent plankton. Visitor: splitfin flashlightfish (3 goal days).
* 🎆 **New Year bloom**, 31 Dec–2 Jan: glowing bursts. Visitor: Spanish dancer (2 goal days).
* 📝 **Exam season**, the 2 weeks before each exam: golden light. Visitor: bumphead parrotfish (7 goal days).

**Weekly report** (`src/reef/report.ts`): on Sunday (this week) and Monday–Tuesday (last week) the home screen shows
your reef's week until you close it: XP vs the week before, polyps grown, answers and accuracy, the 7 days (goal days
in green), best day, fish and creatures that arrived, and a "best week yet" note. The reef page always shows this
week so far.

**Night dives** (`src/reef/sun.ts`). Between sunset and sunrise in London (solar equations, to a few minutes)
the water darkens, the moon shows through the surface and plankton glows. Answers given at night bring night
creatures that only come out after dark: crystal jelly (20 answers, the source of GFP), sea sparkle (60),
lanternfish (120), firefly squid (200), sea firefly (300).

**Weather** (`src/reef/extras.ts`). Overdue reviews (seen questions past their review date) change the water: over
10 murky, over 30 rain on the surface, over 60 a storm with lightning. The home reef says how many are overdue;
clearing them clears the water.

**Souvenirs.** Every 10 lesson sections you finish leave an object on the seabed (bottle, anchor, amphora, chest,
compass, diving helmet, bell, ship's wheel). Tap one on the reef page, or read the list there, for its memory:
when, which topics, how many answers and how many right, and the hardest step. Worked out from your answers.

Level-up picks (`reef:pick:<level>`), finished lectures (`reef:lec:<id>`) and rest-day choices
(`streak:rest:<time>`) are small kv records that sync; everything else is derived. "Start again" clears the reef
records too (rest-day choices stay, as they are settings).

### Mastery model (`engine/mastery.ts`)

Per ILO:

* **Accuracy**: a Beta posterior with a sceptical prior (mean 1/3). First attempts at **unseen** questions weigh
  1.0, unseen **transfer** questions 1.5, and **repeats of seen questions only 0.2**. Self-marked answers count at
  70% weight. **Disputed marks are excluded.**
* × **retention**: forgetting curve `(1 + t/9S)^-1`, where t = days since last success and S = mean FSRS
  stability of the ILO's questions.
* × **calibration**: confidently wrong answers (Fairly sure or Certain, but wrong) reduce the estimate.
* Capped at 0.79 ("Getting there") until a **transfer** question has been answered correctly.

Labels: Not yet < 0.3 ≤ Shaky < 0.6 ≤ Getting there < 0.8 ≤ Secure. Each ILO lists the evidence in sentences.

### Accuracy safeguards

* Questions are generated from **one passage at a time** (one slide, page or ~2 minutes of transcript), and the
  ILO is included in the prompt.
* Every question must include a **verbatim quote** from its passage. `quoteInPassage` checks it on the device,
  and questions that fail are **rejected** and logged in `genlog`. Cloze answers must appear in the passage, and
  MCQs need 4 distinct options.
* If the model decides the passage does not teach the ILO, it returns nothing.
* Anything outside the materials goes in a separate field shown as **"Beyond course materials"**. It is never
  used in answers, rubrics or marking.
* Written answers are marked by Haiku (Sonnet when Haiku is unsure) against a rubric built from the ILO and passage.
  The app shows the rubric, per-point reasoning and the marker's confidence. **Dispute this mark** logs the dispute
  (`disputes` store); a written answer is then re-marked by Sonnet and the new mark counts. Other disputes remove
  that answer from the mastery estimate.

---

## Architecture

```
src/
  main.tsx              hash router, PWA registration, warms the question pool on launch
  db.ts                 IndexedDB schema (idb), helpers, default modules
  settings.ts           API key / cap / notice in localStorage (key never exported)
  backup.ts             export/import .zip (data.json + original PDFs)
  types.ts              data model
  ai/
    client.ts           only path to the API: cap check, call, spend log, error mapping
    pricing.ts          model routing + price table + GBP conversion
    prompts.ts          system prompts and JSON schemas (structured outputs)
    mock.ts             fake model for demo mode (and `npm run dev` with ilo.mock=1)
  mode.ts               demo mode flag (separate database, fake AI, no sync)
  demo/                 demo content and on-device sample files (PDF, VTT, PPTX with pictures)
  ingest/
    extract.ts          PDF (pdf.js), PPTX/DOCX (JSZip + XML), VTT/SRT/TXT → passages
    slideImages.ts      PowerPoint slide pictures: logo/template filter, shrink to JPEG, store per slide
    ocr.ts              on-device OCR (tesseract.js) for diagram-heavy pages and slide images
    text.ts             transcript parsing, chunking, normalisation, quote check
    ilo.ts              local ILO detection
    lexical.ts          offline TF-IDF passage↔ILO matcher (fallback)
    pipeline.ts         ingest + re-ingestion diff, ILO confirm, mapping, coverage
  engine/
    generate.ts         question generation, validation, cache, background pool top-up
    scheduler.ts        FSRS wrapper
    mastery.ts          mastery + calibration
    session.ts          next-question selection, local marking, attempts, disputes, summary
    marking.ts          AI marking, self-marking, "explain more" (cached)
  ui/                   Preact screens: Home, Upload, IloConfirm, Session, ModulePage, Settings
tests/                  unit tests (vitest)
scripts/
  write-ahead.mjs       `npm run write-ahead`: lessons and questions via Claude Code (your subscription)
  writer.ts             one write-ahead run: pull, write what's missing, sync after each lecture
  claudeCode.ts         a call as `claude -p` arguments, and reading its reply
  codeNotes.ts          the run's optional last step: one notepad note, on a local branch
  noteWorktree.mjs      its git worktree and checks
  schedule.mjs          `npm run write-ahead:schedule`: the Mac launchd agent
  make-*.mjs            icon generator, sample-file generator for testing
```

Stack: Vite + TypeScript + Preact, `idb`, `pdfjs-dist`, `jszip`, `tesseract.js`, `ts-fsrs`,
`@anthropic-ai/sdk` (lazy-loaded), `vite-plugin-pwa`.

### What leaves the device

1. **API calls to Anthropic**, and only after you accept the notice. Each call carries the text of one passage
   (question writing), a batch of 25 passages cut to 900 characters each (ILO matching), the ILO-like passages
   (AI ILO search, only if the local parser finds none), or a question + rubric + passage + your answer (marking).
2. **Claude Code (if you run `npm run write-ahead`).** The same lecture material and instructions as a lesson or
   question API call go to Anthropic through Claude Code on your computer, signed in with your Claude account.
3. **Sync (if you turn it on).** The synced copy above goes to your private GitHub repository.
4. **OCR engine download.** The first OCR run downloads the Tesseract engine and English data from jsDelivr.
   This is a download only: no content is sent.

Nothing else. There are no accounts and no analytics.

---

## Data format

IndexedDB database `ilo-study`, version 1. The stores (see `src/types.ts`):

| Store | Key | Holds |
|---|---|---|
| `modules` | `id` (e.g. `LIFE50016`) | short name (`AMB`), name, `iloStatus` (none/pending/confirmed) |
| `files` | `id` | name, kind, sha-256, version, `status` (active/superseded), original PDF blob |
| `chunks` | `"<file name>\|<locator>"` | passage text, locator (`slide`/`page`/`time` start–end s/`section`), text hash, OCR flag, `iloIds`, status (active/changed/removed) |
| `ilos` | `"<SHORT>-NN"` (e.g. `AMB-07`) | text, lecture label, order, source chunk |
| `items` | `id` | question (type, level, prompt, options, answer, rubric, explanation, elaboration, beyond-materials), **source ref** (chunk id, file, locator, verbatim quote, passage hash), FSRS `card`, status |
| `attempts` | `id` | item, ILOs, session, time, **confidence 1–4**, response, score 0–1, first-exposure flag, transfer flag, mark detail (auto/ai/self, rubric points, reasoning, marker confidence), disputed flag |
| `disputes` | `id` | attempt, reason, original score |
| `sessions` | `id` | start/end, attempt ids, mastery before/after |
| `spend` | `id` | month, model, purpose, tokens, £ |
| `genlog` | cache key | accepted/rejected counts and rejection reasons |
| `events` | `id` | upload history and diff summaries |
| `kv` | string | pending ILO candidates, cached explanations, simple lesson lines (`simple:<sectionId>`), notepad notes (`notes:<id>`) |

**Backup file** (Settings → Export): a `.zip` containing `data.json`
(`{ app: "ilo-study", version: 1, exportedAt, settings: {cap, notice}, stores: {...} }`), `files/<id>.pdf` and
`images/<sha256>.jpg` (slide pictures).
Restoring replaces everything on the device.

What a backup contains: every module, the extracted text of **every** uploaded file (slides, pages, transcript
passages, OCR text), your confirmed ILOs, all generated questions, your full answer history, spend log, XP and
badges. Original **PDF** files and PowerPoint **slide pictures** are included so slides still show. Original PPTX, DOCX and
transcript files are not stored, only their text, so after a restore you can study everything but cannot
re-download those originals from the app. Backups are manual (export, then restore on the other device), not
automatic syncing. Dates inside FSRS cards become ISO strings in JSON and are converted
back on use.

---

## Adding a module

On the home screen, choose **+ Add a module** and enter the code (`LIFE50025`), a short name used in ILO ids
(`BIP`) and the full name. Then upload its material as for AMB. To make it a built-in default, add it to
`DEFAULT_MODULES` in `src/db.ts`.

---

## Testing

```powershell
npm test
```

28 unit tests cover VTT/SRT/timestamped-text parsing, the quote traceability check, ILO detection, the lexical
matcher, mastery weighting (unseen vs repeat, transfer cap, decay, overconfidence, disputes), the FSRS grade
mapping, item validation, local marking, interleaving and retry selection, and pricing.

Type check: `npx tsc --noEmit`.

**Fake model for manual testing (dev only):** run `npm run dev`, open Settings → Developer → "Use the fake model".
It returns crude but correctly-shaped answers with no API calls, so you can exercise upload → ILOs → session
without a key. Production builds cannot use it. `node scripts/make-fixtures.mjs` writes small sample lecture
files (made-up content, not course material) into `dev-fixtures/`.

Manually checked in the browser at phone (375 px) and laptop widths: upload of PDF + PPTX (with speaker notes) +
VTT, ILO detection and confirmation, mapping and coverage, every question type, AI-marked and self-marked written
answers, rendering the original PDF page, drag-to-order, session summary, re-upload of a changed PDF (diff +
holding back questions, history kept), the spending cap (generation stops, self-marking takes over, existing
questions still served), backup export → restore round-trip, and on-device OCR.

---

## Assumptions

1. **Model provider: Anthropic Claude**, with Haiku 5.5 for bulk work and Opus 5.5 for marking and explanations
   (chosen at setup).
2. **Spend is an estimate**: list prices × token counts, fixed 0.80 GBP/USD. The cap counts calls made from this
   browser only. Spend on another device, or with the same key elsewhere, is not seen.
3. **ILOs come from your files**, never from the model, unless the local parser finds none and you press "Find
   ILOs with AI". The model is told to copy ILOs verbatim, and you confirm them either way.
4. **Passage = one slide / one PDF page / ~150 words or 2 minutes of transcript / ~220 words of a DOCX.**
   Passages under 60 characters are not matched to ILOs and passages under 80 are not used for questions.
5. **OCR** runs on PDF pages with under 200 characters of text and on PNG/JPEG images over 15 KB inside PPTX
   slides. EMF/WMF vector images in PPTX cannot be OCR'd.

   **Slide pictures (PowerPoint).** At upload, each slide's PNG/JPEG/GIF/BMP pictures are saved, shrunk to at
   most 1100 px wide as JPEG (typically 15–60 KB each). Skipped: pictures under 6 KB or 140×90 px (bullets,
   icons), and any picture repeated on at least 3 slides and a quarter of the deck (logos, template
   backgrounds). Text boxes, shapes, SmartArt and EMF/WMF drawings are not pictures, so they appear as the
   slide's text, not as an image; PDFs render the whole page. Re-uploading a PowerPoint you added before this
   feature only adds its pictures (no new passages or questions).
6. **Session length** (mixed sessions; a module review has no limit) is fixed at 15 minutes / 24 questions and is not a setting (the brief allows no manual
   settings). It ends early if only not-yet-due repeats are left.
7. **Mastery thresholds and weights** (above) are reasonable defaults, not fitted to data. FSRS uses default
   parameters with 90% target retention.
8. **Disputes** are logged and remove that answer from the mastery estimate. There is no automatic re-mark.
9. **Re-ingestion** matches files by **file name**. A renamed file counts as a new file.
10. The API key is sent from the browser directly to Anthropic (`dangerouslyAllowBrowser` in the SDK). That is
    the only way a server-less, local-only app can call the API. Anyone with access to your unlocked browser could
    read the key, so remove it on shared machines.
