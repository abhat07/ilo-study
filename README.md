# Cortex

A personal study app for one student (Biological Sciences, Imperial). It builds retrieval practice from **your own**
lecture slides, transcripts and Intended Learning Outcomes (ILOs), and decides what to practise and when. The only
choice you make is which module to study.

Runs in the browser on a phone or laptop. It is an installable PWA (progressive web app), and all learning data stays on the device.

Home shows today’s target, review links, planned lessons, module progress, exam dates, streak and XP. A slim sidebar links to Plan, Progress, Valley, modules and Settings. Pages use warm light and dark surfaces, short headings and plain lists.

---

## Build status

| Stage | Scope | Status |
|---|---|---|
| 1 | Module selection, upload, ILO parsing + confirmation, retrieval session, API key, spending cap, data notice | **Done** |
| 2 | Spaced repetition (FSRS), mastery model | **Done** |
| 3 | Genetics module; re-ingestion and sync for new uploads | **Done** (Genetics works the same way as AMB; re-upload diffing is in) |
| 4 | More interactive formats | **Started**: drag-to-order, self-explanation prompts, simple lesson lines, technical terms and build-up diagrams. Diagram labelling, Punnett/Hardy-Weinberg/PCR simulations and sketch-and-compare are not built yet |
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
(`.github/workflows/deploy.yml`). While the valley is hidden, the deploy skips its tests. On a phone, open the link and choose **Add to Home Screen** (iPhone: Share →
Add to Home Screen; Android Chrome: ⋮ → Install app). After the first visit it opens offline.
A new version waits until you are on Home before it reloads, so it never interrupts a question; elsewhere a
**New version: reload** chip in the top bar applies it sooner. A half-typed answer is also kept if the page reloads,
and cleared once you submit.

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

**How merging works** (`src/sync/merge.ts`): pull, then merge with this device, then apply locally, then push
if anything changed. If another device pushed in the meantime, it merges again.

* Answers, sessions, spend, upload history and disputes are only ever added, so they are combined (union).
  An answer that was marked again keeps its newest mark on every device (`markedAt`).
* If two devices answered the same question offline, its spaced-repetition schedule is rebuilt from the combined
  answers. Replay has no random fuzz, so every device computes the same schedule. Questions on one point share a
  schedule, so a review on one device moves all of them on the others, and a point out of step is corrected by the
  next sync.
* A module's ILO list is taken whole from the device that confirmed it most recently, so deletions propagate.
  Passages: the newest edit wins. Questions keep their strictest status (retired > flagged > active).
* Duplicate questions generated for the same passage on two devices: the unanswered copies are retired.
* Small records (today's target, target-hit days, valley choices, exam dates…) written differently on two devices:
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
| First mark on written answers worth 1–2 marks, explanations, the helper | `claude-haiku-5-5` | ~£0.001 per marked answer |
| Written answers worth 3 or more marks, essay marking, disputes and second marks; on the Mac, exam questions, essays, step merges, 3D scenes and answer checks | `claude-sonnet-5-6` (if it declines, the API or the Mac asks `claude-sonnet-5-5`) | ~£0.015 per written answer, ~£0.03–0.04 per essay, ~£0.01–0.02 per dispute; the Mac's work is on your subscription |

Essays and disputes are the main cost, and £5 a month is a comfortable cap.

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
5. **What I know.** Shows each ILO's mastery estimate in plain language, the evidence behind it,
   uploads, held-back questions and disputes.

**Removing a file:** What I know → Material → **Remove**. Its passages stop being used and questions built on them are retired, but your past answers are kept. With sync on, the removal reaches your other devices and the PDF is deleted from the sync repository; the repository's commit history still has it until you rewrite that history. You can upload the file again later and get fresh questions.

Re-uploading a file with the same name compares it with the previous version. New passages are added and changed
or removed passages are found. Questions built on them are **held back** (status `flagged`) rather than deleted.
Your answers are never deleted.

---

### Extras

The CommandPalette, Briefing, MapPage, Notepad, Focus and Doodles components remain in the code
but are off screen. Notepad storage and scheduled note work remain available to the writer.

Module pages use compact lists for outcomes, materials, lectures, papers and sync, with clear empty states and
native confirmation sheets. **Outcomes you mix up** (`src/engine/confusion.ts`): two slips between the same pair of ILOs (a written answer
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
  XP and streak are untouched, and sync is off. The demo's valley records remain in its separate database, but the valley is hidden. A striped banner stays at the top. **Reset** clears only the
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
   dropped). Admin and anecdotes are left out. Step text and its growing diagram stay visible together.
   A step shows all its text at once, a sentence to a line. Beside it there may be a **diagram** (`src/scenes/`): a still
   picture, or one animation of a process. Nothing moves until you press Play; it runs once and stops, with a caption
   saying what is happening and a slider to go back and forth. Each process has one animation in a lecture, and many steps
   have no diagram of their own. DNA, proofreading and bar charts are flat drawings (`flat.ts`), because lifelike enzymes hid the part
   that mattered. Other families are 3D; only those whose shape matters can be turned (`turn` in `catalogue.ts`). DNA rolls round its own length (`roll`). Bars are
   to scale and always still; other graphs move only when something changes them (`tidy` in `spec.ts`).
   Genetics L4 and L5 and AMB L5 were chosen by hand (`src/scenes/ready/`, with corrections in `fixes.json`). For other
   lectures the write-ahead computer chooses (`write.ts`), 3 lectures a module each run. Free checks (sound states, captions,
   bars that match the step's numbers) come first, then a second look that turns down anything false, unclear with the
   text covered, or needless. Steps about the same process share its animation. Scenes from before these rules (no `r: 3`) are replaced on the next runs and shown in the new
   player until then. Raise `CATALOGUE_V` by one when adding a family, so steps nothing suited are looked at again; raise
   `RULES` when the rules change, so every chosen scene is. Photolyase is a measured structure (PDB 1TEZ). A step
   with no diagram shows a plain picture of what it is about, chosen free on the device from its words (`about.ts`): a
   slowly turning model (`model.ts`; its 27 proteins and RNAs are measured structures from the Protein Data Bank, made by
   `art/scenes/molecules.py`, which lists their ids; it stays still if the Mac is set to reduce motion) or a still. "Whole section" has the table. Review every stage on one page with `npm run dev` and `/art/scenes/sheet.html`.
   Where a model diagram from one of the section's questions fits a step (matched on the device by shared words,
   `stepDrawings` in `src/learn/buildUp.ts`), it takes that place and **Whole section** opens the growing one. Simpler
   wording, source material, step chat and earlier steps are behind short disclosures. Text and diagram sit side by
   side when there is room and stack on phones.
2. **Question on that step straight away.** Press **Got it: question on X** and answer 1–2 questions on just that idea. Any step
   the model missed gets an on-device fill-the-gap from its quote, so nothing goes untested. Because the exams are
   mostly essays, lessons written from 5 Dec 2026 lean on **written answers**: at least half the questions are short
   explanations, with multiple choice kept for common misconceptions (lessons written earlier are unchanged).
   **Dictation**: every written-answer box has a mic button (bottom right). Click it, speak, click again to stop;
   what you said is added to the end of your answer. It uses the browser's own speech recognition (free, no AI
   cost), so it only shows in browsers that have it (Safari and Chrome do).
   **Exam-style questions** (modelled on the Genetics 2026 paper; lessons and review questions written from then on):
   about one question in three puts the idea in context: data to interpret, a calculation, a new scenario
   (tagged "new scenario"), or the experiment behind the idea.
   * **Select all that apply** (`multi`), like Section 1: "Which TWO…", marked like the exam: each right
     tick adds 1 ÷ the number of right options, each wrong one takes off 1 ÷ the number of wrong options, and a blank or
     ticking everything is 0. In lessons and review a question never goes below zero. Single-answer multiple choice is kept for
     questions with exactly one right answer.
   * **Calculate** (`number`): type a number ("0.109", "1.2 × 10^-5", "3,200" all work). Checked on the device,
     free: right within the question's tolerance or half the last decimal place given. The worked method is shown after.
   * **Calculator** (`src/ui/Calc.tsx`): sits beside data and calculation questions (including multiple choice between numbers) in lessons, review and MCQ practice, and works like Google's. Type or
     press keys; both go in where the cursor is, and the arrow keys move it. The letter x multiplies, like `*`. After "=", a sign carries on from the
     answer (`Ans`) and a number starts again. `%` follows Google: 100 + 10% is 110, 20% + 30% is 0.5. The clock shows recent sums.
     On a phone or tablet it stays hidden behind a **Calculator** button, and closes again for each new question.
   * **Data and graphs** (`src/ui/DataView.tsx`): a small table, or a line, bar or scatter chart drawn from it (first
     column = x axis, numbers or categories such as genotypes; "Show the numbers" opens the table). Made-up numbers
     are labelled "hypothetical data". The AI marker, explainer and helper get the data as text
     (`src/engine/itemText.ts`). Generated data that couldn't be drawn is rejected with its question.
   * **Older lessons** (written before 5 Dec 2026) get about 4 context questions per section from the write-ahead
     computer (`src/learn/context.ts`, 12 sections per run, subscription not API): inside the lesson if you haven't
     started the section, otherwise held back for review. So every outcome is tested in context, not only newer ones.
3. **Link it back.** About every third step, where several steps come together, a quick question may tie them up; written ones wait for review ("Explain
   how denaturation, annealing and extension together double the target each cycle", or put the steps so far in
   order). Lessons written before 7 Dec 2026 had one after every step: every 3rd stays, and the rest are held back.
4. **Arrow on.** The button names the next step ("Next: Annealing →"). **◀ Back** walks back through the steps
   you've already read (into earlier sections too), with their slides; **Forward ▶** and **Return** bring you back.
   From a question, **◀ Back to the steps** opens the step it's about (the one it links back to, or the step it most
   matches for topic questions) and keeps your half-typed answer; looking back
   before answering counts like using the helper (half evidence, comes back a little sooner). Review questions have
   the same button, with the same effect. Before moving on, anything you got wrong
   a little earlier (under 50%) comes back for one more try.
5. **End of section.** Link questions to earlier sections and the previous lecture (essay building blocks), then
   anything under 50% is asked once more. A section is complete when every step is read **and** every question it asks
   has scored 50% or had its one more try. The lecture's
   **progress ring** averages its sections.
6. At **100%** the lecture is complete. Its end-of-lecture essay remains available and skippable. When reviews are in Anki,
   its cards can be sent there; otherwise reviews stay in ILO.

**Quick questions between steps, a written one to close a section** (`lessonSections` and `closingQuestions` in
`src/learn/progress.ts`). A lesson asks its quick questions as you go. Once a section is read it ends with one longer written question
that links the section (or, if it has none, one on a topic with no quick question), in at most 4 sections of a lecture: those with the
longest questions. Spaced questions from earlier lectures in the middle of a lesson are quick ones too. The other written questions and all calculations wait for
review. Genetics and AMB lectures 1–4 were begun under the old rule and keep it, so finished ones stay finished: every quick question and calculation, and one
written question for each sub-topic (about 3 neighbouring steps).

**Written answers set the stored FSRS dates** (`scheduleHistory` in `src/learn/points.ts`). In a sub-topic with a written
question, a right quick answer counts like "I guessed" (so the topic comes back sooner) until the first written answer comes in, which
sets it aside. After that it counts as "Fairly sure" at most, and not at all on the same day as a written answer. A missed quick question always brings the sub-topic back sooner.

**Fast pass** is an optional switch on the exam plan, shared by both modules and synced. Lessons keep fill-the-gap,
multiple choice, select-all and put-in-order questions, while written and calculation questions are held back.
If a sub-topic has no quick question, its lesson keeps one written question: the one you've already answered, if there is one, so a
finished lecture stays finished. Turning fast pass off restores the full lesson;
lectures finished in fast pass can reopen.

**No repeated teaching** (`src/learn/repeats.ts`). Each section is written from the whole lecture, so neighbouring ILOs
could teach the same idea twice. The write-ahead computer checks one lecture per module per run, earliest first (Sonnet
on your subscription, not the API). A step is hidden only if a first check says one or two earlier steps teach all of it, a second,
separate check finds nothing missing from them, and every number, name and abbreviation in it appears in an earlier
step that stays. Questions go through the same checks on their marking points, against one earlier question in the same
format, so a question that brings together ideas tested separately always stays. Never hidden: anything you've read or answered, end-of-section, data, new-scenario and
calculation questions, a step the lecturer stressed (unless the one that stays is stressed too), a section's only step,
or a step's only question. Nothing is deleted or reworded, and a lecture is checked again if its lesson changes. New
lessons are checked the same way after they are written (telling the writer not to repeat itself made it drop facts).

**One idea, one step** (`src/learn/fold.ts`). A step that repeats others but adds one new fact can't be hidden, so the
computer then merges a lecture's unread steps on the same idea into the first of them (at most 90 words) and hides the rest.
A merge is used only if every fact, listed from the original steps alone, is then found unchanged in the merged step by a
separate check that quotes the words stating it, the device finds those words there, every number, name and abbreviation is still there, and nothing was added.
One that fails is rewritten once, then left alone. Steps you've read or answered a question on are never changed. The original
wording is kept, **Source** shows the quotes of every step merged in, and if you read a step in its old words on another
device meanwhile, the steps merged into it come back. Questions shrink in proportion to the steps (at least one per
subtopic). The computer then puts the lecture's questions in order of exam value
(`pickNext`: key mechanisms and comparisons first, near-duplicates last), and the lesson keeps the best, then one per step shown
while there is room; the rest are first asked in review. It does up to 3 lectures per module per run, first thing, starting from the last one you've started.
The run's lesson jobs (merging, hiding repeats, "Simpler" lines, choosing the lesson's questions, diagrams) skip what you've
already read (`covered` in `progress.ts`). Its question and review jobs still cover every lecture.
Repeats between lectures are left alone: they are useful review.

**Time estimates.** Each lecture shows roughly how long it takes and how much is left (lecture list, home button,
lesson header): reading time per step plus a time per question type (fill-the-gap 30 s, multiple choice 35 s,
put-in-order 50 s, short answer 100 s, with an allowance for repeats). After 5 answers of a type, your own median
time is used instead. Sections not written yet are counted like the lecture's written ones; in a lecture with
none written yet, like the module's written sections at your pace (9 minutes each before any exist). Review counts appear on Home and Plan.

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
writes what is needed next, and syncs as it goes (`scripts/writer.ts`). Each run does only this:

* essays for the next two lectures of each module, and retries (up to 4);
* MCQ paper questions, up to 40 unused per module; a lecture with little new left is skipped until you learn more of it, unless under
  a day's paper (20) is left;
* fresh-data versions of data questions you got right, a second question for lesson steps you missed, a written question for each
  sub-topic that has none (up to 40 per module), and a few more questions for a
  lecture with fewer than 2 you haven't seen;
* checks on new questions (answer key, marking points, wording, option lengths, repeats) and hints for them;
* grouping questions into sub-topics.

Lessons, past-paper guides, predictions, simple explanations, context questions, evidence cards, core-concept flags and links between
modules are finished for both modules, so they are off (`setupJobs` in `scripts/writer.ts`). Turn them on for a new module. Only the AI call changes (`setBackend` in
`src/ai/client.ts`): each one is a `claude -p` run with the same model, effort, instructions and
reply schema as the API call (Sonnet 5.6 for the stronger work, which needs Claude Code 2.1.354 or later), with Claude Code's tools, plugins, hooks, MCP servers and settings switched off
(`scripts/claudeCode.ts`). The same checks then apply to what comes back. A request with no reply after 15 minutes is skipped with
its job, whose questions wait for the next run, and the rest carries on; after three of those the run stops. Its last report ("wrote 2 lectures,
stopped early: usage limit") is the synced kv record `writer:last` (newest wins), shown on the exam plan,
in Settings and on a lecture that's waiting. Every run also adds what it did, line by
line, to `writer:today` (one record, holding one day's runs), shown as **Today's runs** on the exam plan and in Settings. If a model's safety filter
refuses a request, or it can't answer in the right format, other models are asked (`askAround` in `scripts/claudeCode.ts`): Haiku once more, then Sonnet 5.6, then Sonnet 5.5.
If they all refuse, a batch of questions is halved until only the one that caused it is left. That work is never marked as done. It is listed
in the synced kv record `writer:gaps` (`src/learn/gaps.ts`), shown as "not done yet" under the last-run line, and the Mac shows a notification the first time. It is left out of the queue
so it can't hold up the rest, and tried again the next day, then after 2 days, 3 days and so on, at least once a week. It leaves the list once it's done or no longer needed.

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
4. On a Mac, `npm run write-ahead:schedule` makes it run by itself while the Mac is awake with its screen on: everything
   once a day (from 04:00, so usually soon after you first open it), then `--lessons` (merging repeated steps and
   choosing 3D scenes) again 6 hours later, until every lesson is ready. A launchd agent checks every half hour
   (`scripts/due.mjs`); a run that stops early is tried again after 2 hours. The log is `~/Library/Logs/ilo-study-writer.log`;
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

**Simple lines and key terms** (`src/learn/simple.ts`). Each step can show one short everyday-language explanation and tappable meanings for technical terms. The write-ahead computer writes them (subscription, up to 20 sections a run, unfinished ones first) from the step text only, and sync as `simple:<sectionId>`. Old lines are ignored if the step text changes. **Lecture on one page** (`#/m/<module>/l/<lecture>/page`) shows a lecture outline or lets you fill in labels for steps you've already read; this practice does not record answers or change progress. Lesson diagrams build up as you read.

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
got right; and your prediction against the answer.

**Lecture essays** (`src/engine/essay.ts`, `src/learn/essays.ts`, `ui/Essay.tsx`, `#/m/<module>/l/<lecture>/essay`). Each finished lecture has a 10–15 minute essay with weighted parts, often using a small dataset. The Mac writes questions ahead on the subscription, including for the next two lectures of each module, so one is waiting when you finish; Sonnet marks each part point by point (about 2p) with the same coloured feedback as short answers, and the app works out the grade; an implied point gets half, and a serious misunderstanding costs its part 5% and caps it at a 2:2 (58%), as the department's criteria keep a 2:1 for answers without significant errors. A personal tutor review closes the result. A dispute (about 1p) looks again only at the contested points and never lowers the mark. Rewards: 20 XP below 40%, 50 for a Third, 100 for a 2:2, 100 for a 2:1, 150 for a First, 200 from 80%. Below 50% the essay comes back with a new question on the same ideas: one a day across the modules, picked at random and kept until answered. Only a first try or daily retry can earn XP; practice is marked but earns nothing. A dispute can raise the reward, never lower it. Tries and questions sync as `essay:try:<lectureId>:<time>` and `essay:q:<lectureId>:<n>`; drafts stay in localStorage.

## Essay building blocks

* **Evidence cards** (`src/learn/evidence.ts`): mark schemes reward named experimental evidence. The write-ahead
  computer picks the 2–6 key experiments of each lecture with a lesson (6 lectures per run, subscription) and each
  becomes a card tagged "🔬 evidence to cite", asked one way or the other: "What did <experiment> show, and how was
  it done?" or "What experimental evidence supports <idea>?". Its quote is checked against the lecture. The Mac run
  then splits its marking points into one fact each and drops any the question doesn't ask for (`auditRubrics`). Older questions that had a "Consider…" line are checked once more without it.
* **Review-only material:** fresh-data versions of questions you got right, second questions for missed steps
  (both `src/learn/variants.ts`), review groups (`groupPoints`), core-concept flags (`src/learn/core.ts`) and extra review questions.
  These are written ahead and used by ILO reviews while `REVIEWS_IN_ANKI` is false.
* **Links between modules** (`src/learn/crosslinks.ts`): mark schemes reward synthesis across modules. The computer
  reads both modules' lesson outlines and writes up to 8 questions where they genuinely connect ("🔗 AMB ↔ GEN"),
  again when either module gains 3 more sections.
* ILO no longer asks evidence or link questions itself: the Anki card writer uses them as material.
* **"For a first"**: shown only when every point is full, on questions with 3 or more marks and on essay parts. A short answer needs all its points for a first; an essay part can miss one half mark. It never changes the marks.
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
* Essays and mark schemes are kept unseen for mocks and are also given to the lecture-essay writer as examples of style and difficulty. They are never reused or paraphrased.
* Synced as kv `paper:<module>:<id>` and `paperfig:<paper>:<figure>`.

## Daily target (`src/plan/target.ts`, shown on Home and Plan)

A daily target in **lecture progress** (the same rings as the lectures: 1.0 = one whole lecture), aimed at
finishing every lecture of both modules by **5 Jan** (editable on the plan page; today's target updates at once), so
the days after it are free for review and essay practice. Lectures still left after that date spread over the days up to the exam's review days, and a module
leaves the target on its exam day.

* **Reviews are in ILO.** Spaced reviews use the stored FSRS schedules, and `/review`, `/study` and lecture recap links open ILO review sessions. Reviews count towards the daily target, streak and XP.
* **Reviews have a time, not a backlog** (`reviewGoals`). While lectures are left, reviews take about 40 minutes a day between the modules, 70% of it for the
  first exam's (what one doesn't need, the other gets), plus 10 for the later exam's, so that none of its topics goes unreviewed. When that is done the day's reviews are done; opening the review again carries on with what's due.
  Once every lecture of a module is finished (or its exam is tomorrow) its review has no limit: 2 hours count as the day's goal (3 the day before the exam), then it carries on.
  The number shown is everything waiting that day (due, never reviewed, and the day's new written questions), so there is a count to clear; only after that does it offer more.
  Once every topic has been reviewed, that review also has no daily limit on new written questions: about every 5th question is one, in place of a waiting topic's usual question, so the count still falls by one.
  A module still being learnt then has the 40 minutes to itself, 28 of them taken off that goal.
* **What a review asks** (`selectNext`, `openNext`). Topics you've never reviewed since their lesson first (`unreviewed`; an unlimited review doesn't wait for their date), then what you got wrong, then your weakest ILOs. A topic is asked through its
  quick questions, taking turns with a long end-of-section one you've answered. Up to 5 new written or calculation questions a day come in from finished lectures (`newWritten`), for the
  first exam's module: sections whose long question didn't fit the lesson, then topics with no quick question, then by exam value.
  With nothing due, an unlimited review goes on to topics never asked, those under 90% predicted recall, then
  every question you haven't seen, one in four of them written. A miss on a question first met in review doesn't reopen its lecture.
* Set `REVIEWS_IN_ANKI` in `src/anki.ts` to `true` to restore Anki reviews.
* **The first exam first** (`deadline.ts`). While lessons are left, the module with the earlier exam leads each day and
  takes 60% of the day's lectures (more if it has more left), so it finishes some days before the other; the other then
  gets the whole day. The day itself is no longer than an even split. After the learn-by date the plan gives the first
  exam's module 60% of the revision, climbing evenly to 90% on the day before its exam.
* **Both modules every day**, each as its own block, starting with a different one each day when no exam comes first. Spacing research
  favours short gaps (each module every day); new material sticks better studied in one block before switching.
* **Time:** Home and Plan use the same estimate as the exam plan: what is left of
  your lectures, at your own pace. Home lists every lecture in today's goal with its own time
  ("up to 65%" when only part of one is needed; 90% or more counts as the whole lecture), and the line at the top adds up
  exactly those rows and the due review count.
* **Size:** what's left (about 20 lectures per module until you tick "all lectures uploaded" on the upload page)
  spread evenly over the days to the deadline. It's fixed when you first open the app each day and worked out
  again tomorrow, so a missed or light day is caught up automatically. Ticking "all uploaded" updates today's
  goal straight away.
* **Rewards:** +100 XP when hit, a short confetti burst and a notification (allow them on the card), and a target streak.
* **Fast pass:** switching it on or off restarts today's lecture goal from the progress at that moment. Due reviews stay separate.
* Records: `target:day:<day>` (the day's starting point and goal) and `target:done:<day>` (hit), synced, and
  removed by "Start again".

### The Anki helper (`scripts/anki/`)

Not used: reviews are in ILO. The code is kept, switched off by `REVIEWS_IN_ANKI` in `src/anki.ts`.

## Home and navigation (`src/ui/Home.tsx`)

Home shows the lecture estimate, one Start button, today’s tasks, module mastery, exam countdown, streak and XP. Each module's MCQ paper has its own optional row in Today and does not change the target. Lesson tasks open the planned lecture. The sidebar links to MCQ practice, Plan, Progress, modules and Settings.

Each open shows a short, skippable Cortex title. On the first open each local day, Continue opens after the welcome with the date, exam countdown and a short streak, and yesterday’s score. The daily welcome date is stored on this device only. Reduced motion skips the title.

On phones (up to 768px), navigation moves to a safe-area bottom bar. Keyboard tips are hidden, lecture titles wrap, words in flat lesson diagrams are drawn bigger, and a finger can scroll the page from a 3D diagram (drag sideways to turn it). Plan remains available from Home. Home reports offline status and offers a reload when an update is ready. Install from Safari with **Share > Add to Home Screen**.

Each module opens on Lectures, with separate **What I know** and **Materials** tabs. The tabs are in the hash, so browser Back returns to the previous tab or page.

## Progress (`src/learn/tracker.ts`, `src/ui/Progress.tsx`, `#/progress`)

Opened from **Progress** in the sidebar. Nothing new is stored: every number comes from saved answers. A compact summary shows the streak, daily XP goal, study days, this week and daily quests. Switch detailed totals between all modules and one module; earned badges appear first. The page also holds the streak (its names, rules, last five weeks and your rest day) and the week so far.

- **Study time**: each answer's time, capped at five minutes, so time on the home screen does not count. Reading lessons is not timed, so it is not counted.
- **Answers, reviews, new**: reviews are answers to questions seen before; new are first-time questions. Elaboration answers are left out.
- **Lectures done**: lectures whose every ILO lesson is read through and whose questions are all right.
- **Accuracy**: share of answers scored 70% or more.

The page shows all-time totals for the selected module and the last seven days.

## Colour and study layout

Shared screens use clay, Genetics uses teal and AMB uses blue. Wrong answers stay violet. Lessons, questions,
feedback, review, essays and completion use a centred study column. Question options are plain rows; feedback shows
the mark and tutor notes first, with model answers and marking points in one disclosure. Lesson diagrams sit beside
their text on wide screens and stack on phones. Question tools appear only when needed.

## Exam plan (`src/plan/`, `#/plan`)

**The exam is a hard deadline** (`src/plan/deadline.ts`, the only place with these rules):

* *Before it:* lessons finish before the review days, and every review falls by the day before. This holds for answers
  you give, and for schedules rebuilt by a sync, a regrouping or a changed exam date (`capToExam`: the day in the last
  week comes from the subtopic's name, so every device picks the same one). A question first answered in that last week
  comes back before the exam too.
* *On the day:* the module leaves the target, plan and briefing, and the write-ahead run stops writing for it. Its
  reviews stay open if you want a last look.
* *After it:* the module is over: nothing is due, practised, planned or written for it. Its data stays until you delete it.
* The write-ahead run does the module with the nearest exam first.
* A module with no exam date and no learn-by date still ahead is spread over 30 days. Set its exam date on the plan page.

The exam plan's fast pass switch covers both modules and changes which questions lessons ask; held written and
calculation questions wait for review. The setting syncs as `plan:fast:<time>`.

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
  question needs, and only ideas the question's own wording asks for. The Mac write-ahead run checks this on written
  questions 40 at a time per module, ones you've answered first: a point the question doesn't ask for is dropped, but
  only if the stronger model agrees nothing in the question asks for it, and never over half a question's points
  (`auditRubrics` in `src/learn/audit.ts`). Questions with spoken filler or a filler-word blank are rejected on the device, and older ones
  like that are retired on start (your answers are kept).
* **Written questions are typed only.** There is no drawing box; questions never ask you to draw or award marks for a drawing. Existing model diagrams can appear on matching lesson steps and in feedback after you answer; no new ones are drawn. The Mac write-ahead run rewords older questions that relied on drawing so they can be answered in words.
* **Multiple-choice options are the same length.** No option may stand out as the longest or most detailed one:
  the model is told to write all four alike, and on the device a question whose longest option is noticeably longer
  than its shortest (over 25% and 8+ characters longer) is rejected, whichever option it is. Questions you already
  have like that are retired, and the Mac write-ahead run rewrites just their four options to a similar length (the
  question, the order and the right answer stay; a rewrite that moves the right answer is thrown away), then reactivates them; a rewrite that still fails stays retired,
  and so does a question whose ILO you've since removed.
* **Options are shuffled on screen** (`optionOrder`). The order changes each time a question comes round again, the right answer
  lands on each letter about equally often, and it never sits where it did last time. Only the display moves: marking, reasons
  and the help chat's letters all follow it. Explanations never name an option by letter or number.
* **Marked answers and reasons are checked** (`src/learn/keys.ts`). Each Mac write-ahead run reads up to 200 multiple-choice
  and select-all questions per module, ones you've answered first. Two readings answer without seeing the marked answer; if
  both give the same different one, the question is retired. Reasons that don't fit their option are rewritten. The check never
  moves options or changes which is marked right, and a question that is rewritten later is checked again.
  Missing, blank or whitespace-only explanations go first, even if the question was checked before. The scheduled
  check fills every option's explanation before recording it as checked. An empty or invalid repair is retried
  on a later run, with the options and answer key left unchanged.
* **Marking like a tutor** (Sonnet 5.6 for 3 or more marks, about 1.5p; Haiku first for shorter ones, about 0.15p; `src/engine/marking.ts`): the science is judged, never the style, so note form, brevity and grammar cost nothing. Each point gets full, half or no credit; an implied point counts fully in a short answer and half in an essay. The app works out the grade from the share of points, using the department's bands: a third = 42%, half = 52%, two thirds = 62%, all = 68%. A first needs quality on top. Feedback is one line per point: green for what you got right, amber for a half mark (rewritten, with the missing part underlined, and a note in brackets saying what you needed for the other half), violet for a miss. A full mark gets a bracketed note only when a small extra would help in the exam; an empty one ("Ok.") is hidden, on old marks too. If Haiku marked it and says its confidence is low, or leaves out more than half the mark scheme as not asked for, Sonnet marks it again in the background and its mark counts. A reply that misses a point or contains stray tags is asked for again, never shown; stray code, quotes or brackets left on the end of a sentence are cut off, in old marks too.
* **Tip**: any AI-marked written answer under 100% ends its marking points with a tip of one or two sentences, just above the model answer. It clears up the mix-up your own words show, or links what you left out to what you did write. It comes in the same reply as the mark, so there is no extra call; a dispute that raises the mark replaces or removes it. Marks made before 31 December 2026 have none.
* **Dispute this mark** (about 1p): Sonnet looks again only at the points you contest, reading your reason. Every other point stays as it was, and a dispute never lowers a mark.
* **A changed mark moves the review date.** If a second look or a dispute changes an answer's FSRS grade, its point is scheduled again as if that had been the mark all along. A miss you dispute that can't be marked again (e.g. fill-the-gap) counts as half right for the date. Dates set before 31 December 2026 from a mark that later changed are put right when the app opens.
* **Only what the question asks for can lose marks.** The marker names the words in the question that ask for each point; points it doesn't ask for are left out of the total.
* **Add to your last answer.** When a 3+ mark written answer comes round again within two hours of an AI-marked attempt that was not a First, you see that answer and its grade and can add to it. The old answer and additions are marked together. **Write it fresh instead** gives the usual blank box.
* **Back to last mark.** During a session, once you move on from a question you can reopen the one before from
  the **Back to last mark** button. It shows that question's answer and mark again, and Next returns you to where
  you were. Nothing is recorded or rescheduled. Ending the session still ends it.
* **Fill-the-gap synonyms:** an answer that isn't the expected word is checked by the cheap model; a correct
  synonym is accepted. A letter or two wrong counts as a spelling slip, unless it makes another term (endonuclease and
  exonuclease, 5' and 3'), which is checked instead.
* **Detailed feedback** for anything not fully right. Fill-the-gap answers get it automatically (cheap model, saved
  per question and answer so it's never paid for twice); multiple choice, select-all and ordering show the stored
  explanation, with an "Explain more" button for a fuller one.
* **Study helper on every lesson step**, not just questions.
* **Question hints** are written ahead by the Mac run, answered questions first and then lecture by lecture, up to 60 per module a run. Using one counts as half evidence like the helper; one that contains the answer is thrown away. For a written question the hint points to one area only and never lists what to cover. Longer written questions used to show a "Consider…" line under the question; it gave the marking points away, so it is no longer written or shown. A question without a hint still has the helper.
* **Submitting.** Written answers have one **Submit** button. Every other type also has **I guessed**, which submits just the
  same but brings a right answer back sooner (the interval "Unsure" used to give; Submit counts as "Fairly sure"). A wrong
  answer comes back soon either way, and guessing never costs XP. Until 30 December 2026 four confidence buttons did this;
  those ratings stay on old answers and still set their part of the schedule and XP. Newer answers are saved with `unrated`.
  A written answer takes **two presses**, so a stray Enter sends nothing: the first changes the button to "Press again to
  submit", and changing your answer starts again. Holding Enter down counts as one press. Every other type takes one press.
* **Keyboard, start to finish:** type your answer (or pick an option with A–D / 1–4), then press **Enter** to submit or
  **Shift+Enter** if you guessed. In a written answer, press Enter twice; Shift+Enter is a new line. Enter moves on after the feedback and
  from a lesson step.

### MCQ practice (`src/ui/Practice.tsx`, `src/engine/daily.ts`, `#/mcq`)

A paper a day for each module, like Section 1 of its exam: 20 five-option tick-box questions, about 8 with ONE right answer,
8 with TWO and 4 with THREE. `#/mcq` lists today's papers and the finished ones; `#/mcq/<module>` is the paper. Unused questions
come first, one per subtopic while there are enough, and one that has been in a paper rests for 7 days. Easier review questions
are never used to fill a gap: until 20 exam questions are ready, that module says "Being written". You can leave and come back the
same day. Check each answered question to see feedback straight away. Checked answers are locked, including on resume. You can
skip blank questions and jump between questions. A paper left unfinished at the end of the day is dropped, and a module's papers
stop after its exam. The first day (26 December 2026) had one mixed paper.

* **Where the questions come from** (`src/learn/examStock.ts`). The write-ahead computer (subscription, no API cost) keeps about
  40 unused ones per module, two days' worth, on lesson steps whose subtopic you've answered in lesson sections you've opened, in the
  style of the module's past papers and never with their content. Options are short, bare claims, and wrong ones are nearly true.
  A second reading answers each question without seeing the key, and one it disagrees with, or finds too easy, debatable, a repeat
  or a giveaway, is dropped. So a module with few lectures started runs out of new questions, and has no paper on some days. They
  have the status `exam`, so review and lessons never use them.
* **Marks** (`tickScore`). Each question says how many answers are right and what a tick is worth, and the start page has the
  table. Of five options: ONE right, +1 and −0.25; TWO, +0.5 and −0.33; THREE, +0.33 and −0.5. Ticking everything or nothing is
  0. A question can go below zero, but the total can't go below 0%. The real papers say only that wrong choices lose marks; the
  amounts come from the student.
* **Feedback** shows each option in the order you saw it, with its correct or incorrect status and explanation when available.
  Other question types show the app's local mark and the correct answer or order. Checking does not call AI. Finish after
  checking all answered questions to see the paper score and review.
* **Across devices**, checked answers and their feedback are kept when the same paper is saved on two devices.
  A stale save cannot unlock a checked answer or replace a finished paper. If both devices checked the same question
  differently, a consistent ordering of the saved answers breaks the tie. Papers with different question lists are not combined.
* **AI** is asked only when a fill-the-gap word isn't one the app knows, when you finish (the same saved Haiku check as review).
  If it is off, offline or over the limit, the app's own mark stands.
* **Reward**, for each paper, from its mark: 60% another of a kind you have; 70% the same, your choice of three; 80% a new kind; 90% a new
  kind, your choice of three with one rare; 100% a rare kind, one more you choose, and a gold mark on the paper. With no new
  kinds left, 80% and above are filled from the herds. No XP.
* **Review.** Answers are recorded when you finish. One on a subtopic with a written question never clears or delays its
  written review. It clears a due subtopic only when there is no written question; a miss or a blank brings it back sooner.
  The app assumes you were fairly sure, as Submit does. These answers count for streaks, but not quests.

## Costs

* Written answers worth 3 or more marks are marked by Sonnet 5.6 (about 1.5p each). Shorter ones use Haiku 5.5 (about 0.15p each);
  there Sonnet only re-marks when Haiku is unsure. Sonnet also takes any mark you dispute. Select-all and calculation answers are marked on
  the device, free.
* The write-ahead computer's jobs (lessons, predictions, past-paper style guides, context questions for
  older lessons and lecture-essay writing) use your Claude subscription at no API cost. Essay marking uses Sonnet 5.6 at an estimated 3–4p per essay: the price per token is the same as 5.5, but it thinks for longer.
* ILO review questions are written ahead by the Mac; no review questions are generated on the spot.
* Prompt caching (above). Matching passages to ILOs sends the ILO list as a
  cached prefix too.
* Passages are only re-matched when the ILOs themselves change (added, removed or reworded); confirming the same
  list again, reordering it, relabelling lectures or editing module-wide ILOs costs nothing.
* A written answer resubmitted word for word to the same question reuses its mark.
* The OCR engine is shut down after an upload to free memory.
* Settings → Spend this month breaks the spend down by feature.
* With "Let my computer write lessons" on, lessons and review questions come out of your Claude subscription
  instead (above), leaving only marking, feedback and the helper on the API.

## Daily-target widget for the Mac desktop

Settings → **Mac widget** (`src/ui/targetWidget.tsx`, `src/widgets/target-widget.jsx.txt`): a small widget for Übersicht
(free) that shows today's target: both modules' rings, which to start with, overall progress and the target streak.
Click it to open the app. The app saves `widget/target.json` to your private sync repo after each sync (at most every
2 minutes, only when it changed) and the widget refreshes every 2 minutes with a **read-only** token you put in its
`token.txt` (steps in its README). After midnight it asks you to open the app so the new day's target can be set.

It is 170 x 170, the size of a native macOS "Small" widget, and follows the Mac's light or dark look. Übersicht widgets
can't be dragged, so `index.jsx` starts with `CORNER` and `SLOT` settings.

There is no valley widget. The old reef widget is no longer updated: it keeps showing its last picture, and its
`reef.widget` folder can be deleted from Übersicht's widgets folder.

---

## The learning engine

| Principle | Where it lives |
|---|---|
| Retrieval practice / pretesting: answer before any explanation; "I don't know — show me" still counts as an attempt | `ui/Session.tsx` |
| Spaced repetition: FSRS via `ts-fsrs`, aiming for 85% recall (90% for core concepts); one schedule per subtopic of an ILO, not per question: about 3 neighbouring lesson steps are a subtopic, and every other question on the ILO (context, evidence, module links, end-of-section, extras) joins the one it fits best by passage and wording (`joinSubtopics`, when the app opens, at the start of a review and in the write-ahead run). Each review asks the subtopic's least-practised question, so they take turns. A lesson step you missed (under 60%) comes first: the next review of its subtopic asks about that step, through a different question if it has one, until you get 50% or better on a later review; a same-session retry doesn't clear it. Past-paper questions keep their own schedule. Extra review questions stop at a fair share per ILO (one per idea its lesson teaches, at least 3; double for core concepts). Grade comes from correctness **and** confidence (a correct guess is scheduled sooner): under 50% is Again, under 70% or an unsure answer is Hard, and 70% or more with confidence 3 or 4 is Good. There are no minute-long steps: a missed question is next due tomorrow at the earliest. In a session only an answer under 50% comes back later that session, through another question on the same step if there is one: once in a mixed session, up to twice in a module review. A review is never set after the module's exam, whether from an answer or a rebuilt schedule: one that would be is pulled to a day in the exam's last week, so every point comes back once more without all landing on the day before (an answer given in that week counts as the final review) | `engine/scheduler.ts` |
| Spacing per ILO: new questions target the ILOs with the lowest mastery; mastery decays with time since last success | `engine/generate.ts`, `engine/mastery.ts` |
| Interleaving: the next question avoids the last two ILOs and the last lecture file; wrong answers return once after 4 other questions | `engine/session.ts` (`selectNext`) |
| Elaboration / self-explanation: "Why does this happen?" prompt after level-2+ questions, compared with the lecture | Feedback in `ui/Session.tsx` |
| Lucky guesses don't count as knowing: "I guessed" submits and brings a right answer back sooner | `ui/QuestionCard.tsx`, `engine/scheduler.ts` |
| Feedback that explains why: per-option explanations for MCQs, rubric points for written answers, quoted source passage highlighted, button to open the full slide and render the original PDF page | `ui/Session.tsx`, `ui/SourceView.tsx` |
| Adaptive difficulty: level 1 recall → 2 explain → 3 apply to a new scenario (transfer), chosen from the ILO's mastery | `engine/generate.ts` (`levelFor`) |
| Dual coding (partial): drag-to-order for processes, source slide shown next to the answer. No learning-style matching | `ui/answers.tsx` |

**Study helper (💬 Ask).** A floating chat bubble on the question screen, running on the cheapest model (Haiku, about 0.03p per message). It sees only the current question, its ILO and the slide the question came from, and labels anything else as "beyond course materials". Before you answer, it gives hints but never the answer. Using it before answering marks that answer as *hinted*: a hinted answer counts half towards mastery, and a correct hinted answer is scheduled sooner (graded Hard), so retrieval practice stays honest. After you answer, it explains freely. Each question starts a fresh conversation.

**Fix-it round.** A point answered under 60% 3 times in a row brings a fix-it round instead of the question straight away (once per
point a session, free): your last wrong answer beside the right one with a check on what went wrong, then the point in your own
words from memory, then the lecture passage, then a question on it (a different one if the point has one). It counts as
half evidence and the point comes back the next day.

**Spot the mistake.** About every other time, a fill-the-gap question shows its whole sentence with a believable wrong
term in the gap (the answer to another fill-the-gap in the module; `engine/spot.ts`, free). Click the wrong term, then type the right
one. It is marked as the same question; needing the mistake shown to you counts as a hint.

A module review runs until today’s goal is met, or as long as you like once its lectures are finished (see Daily target). Mixed sessions aim for **15 minutes or 24 questions**. Both then show a summary: answered, % correct, mastery changes per
ILO, and the next review due.
XP and levels are worked out from marked answers. The milestone bar and end-of-session nudges are hidden with the valley.

### Colour choices and study screens

Shared pages use warm off-white in light mode and charcoal in dark mode. AMB uses blue, Genetics uses teal, and wrong
answers stay violet. Headings and question prompts use local serif fonts; other text uses the system font. No web
fonts are needed, so the app works offline. Home, Progress and module pages use short text and plain lists.

The sidebar is slim and hides while studying. On phones it becomes a safe-area bottom bar. Lesson text and diagrams
sit side by side on wide screens and stack on phones. Questions use plain full-width options and one
Submit button, with "I guessed" beside it. Feedback shows the mark and what to improve first; model answers and marking points are in a disclosure.
Reduced motion is respected. Confetti and XP remain on completion.

### Game layer (`engine/game.ts`)

XP, levels (Nucleotide → Codon → Gene → … → Biosphere), a 20-question daily goal, 3 daily quests (+30 XP each),
18 badges and day streaks. Everything is **derived from your stored answers**, so backups carry it and nothing
can drift. The rules reward good learning:

* New questions earn more than repeats (10 vs 6). Being right adds up to 30 on a new question and 25 on a repeat, the same
  whether you press Submit or "I guessed". Answers from before 30 December 2026 keep the XP they earned for honest confidence.
* "I don't know" earns 3 XP, because attempting before seeing the answer helps.
* Applying an idea to a new case (+10), written answers (+5) and "Think it through" prompts (+5) earn extra.

### Your valley (`src/valley/`, `ui/ValleyPage.tsx`, `#/valley`)

**The valley is hidden** (`VALLEY_SHOWN` in `src/valley/shown.ts` is `false`, set on 30 Dec 2026). It does not open or run in the app, and its 3D files are not fetched or precached. To bring it back, set `VALLEY_SHOWN` to `true`; rewards are worked out from answers, so they catch up.

When shown, the valley is a Mesozoic 3D scene that fills with animals as you study. The land is complete from the first day; you earn who
lives in it. There are 30 kinds of animal so far, each with one true fact. Click one to follow it and read about it.
When shown, Home shows recent arrivals and the closest rewards. **Next rewards** on this page lists every unsaved reward in order, with what earns it and an estimate of the work.
Click a named animal in Home's reward lists, the week report or **Next rewards** to open its fact file, with a 3D model you can turn. The model needs a connection the first time you open each animal.

* **Lectures.** Each lecture you finish brings an animal, and every third one of a module a rare kind while
  there are any you don't have. One module's lectures use the other's places when its own are full. Lectures finished
  before the valley opened bring theirs too, announced in one message. A later wrong answer never takes one away.
* **Every 500 XP** brings an animal: a new kind one time (Genetics and AMB in turn), another member for a herd you own the
  next. If one of those has run out you get the other. The card shows the XP left.
* **MCQ practice** brings an animal for each module's paper from 60%, better the higher the mark (see MCQ practice). Animals from Quick, which it replaced, stay.
* **When the valley is full**, a reward is saved without an animal (`id` empty) and the card counts it as waiting. When
  there is room, one that waited comes in a day, so they can't take a batch of new kinds at once. New rewards don't wait,
  and level-up choices come back together, as you make those yourself.
* **Level-ups** let you choose one of three. The offers are the same on every device.
* **Streaks** of 3, 7, 14, 21, 30, 60 and 100 days, **target streaks** of 3, 7, 14 and 21 days, a lecture essay at 2:1 or better
  (a rare kind for a First, and a second animal at 80%),
  five essays at 2:2 or better, and **night answers** (20, 60, 120, 200 and 300 given between sunset and sunrise) each bring one.
* **Landmarks** (fossil cliff, nesting ground, fern marsh, waterfall and others) are always in the view. Earning one adds
  its name and fact. They come from the first essay at 2:2 or better, a 10-day streak, a week on target, a finished module and level-ups.
* Everything except lectures counts from the day the valley first opened, so past streaks, levels and XP don't.

**Herds** (`herd.ts`, places in `world.ts`). There is room for 67 animals. Eight kinds live in groups: Triceratops (6),
Parasaurolophus (6), Gallimimus (5), Styracosaurus (4), Psittacosaurus (4), Diplodocus (3), Ichthyosaurus (3, swimming off the beach) and a
Pteranodon colony (5, two flying and three on the cliff). A walking herd follows a leader in a loose group, starts and
stops at different times, and keeps clear of other animals, plants and water. Each one's fact says how good the evidence
for herds is: good for Parasaurolophus and long-necked dinosaurs, fair for Styracosaurus (one bone bed) and Gallimimus
(mostly from its close relatives), partly a guess for Psittacosaurus (only young ones found together), weak for Triceratops, and only a guess for Ichthyosaurus.

**What they do.** Every animal has a day of its own: it feeds, walks, stops to look about, grooms, calls, keeps company and
rests. `life.ts` gives each kind a way of life (grazer, browser, hunter, wader, swimmer, flyer and so on) and what is
different about it; a note there says why, and whether that is known, likely or a guess. `habits.ts` holds the acts,
`doings.ts` chooses the next one, and `quiet.ts` adds the small things underneath, such as a tail flick or a shift of weight.
Each kind still has two or more acts that are its own: the Ichthyosaurus breaches, the Diplodocus cracks its tail, the
Dimetrodon does push-ups, and the Parasaurolophus trumpets and the herd answers.

* **Ground and water.** An act that needs dry ground, such as nosing about or lying down, is chosen only where there is
  some for all of it, and one that needs water only in water (`footing` in `habits.ts`, `grounded` in `doings.ts`).
* **The Plain and Coast buttons** go to where the animals are at that moment, so that a few can be seen well (`liveliest` in
  `gaze.ts`). The Forest and River bend buttons show the same view each time, unless nobody is in it:
  then River bend moves along to its animals, and Forest follows the nearest one, since trees hide the others (`go`).
  The Coast button opens on the beach. Move out over the sea and the camera rises and looks down through the water, like a
  drone (`limits` in `world.ts`).
* **The sea.** Clear shallows over sand, weed and rocks, then a slope down to deep blue. Light fades and turns bluer the
  further it travels through the water (`brine.ts`), the same for the sea bed, the rocks and the animals, though animals are kept a little
  clearer. Five shoals of small fish circle there (`shoals.ts`); they are scenery, not animals to earn. Each sea animal has
  its own stretch of water and depth (`dive` on its route in `world.ts`), and comes up to breathe.
  The river, marsh and lagoon are clear to the bed too: brown like tea in the river and marsh, pale green in the lagoon
  (`stained` in `brine.ts`). The river runs out over a fan of sand with bars and one deeper channel (`mouth` in `world.ts`), and fades
  into the sea in drifting wisps. Trees more than 600 m away are left out of the reflection, for speed.
* **Stops** (`stays.ts`). They keep to their paths, but stop a little inside them, somewhere different each time and facing
  their own way. Some lie down to rest, though never a whole group of three or more at once, nor with a hunter in sight.
* **Spread out.** In the forest each kind has its own long trail (`trail` in `world.ts`) that passes the clearing and goes off
  into the trees. The Therizinosaurus and both Iguanodon walk to the pool under the waterfall to drink, the Stegosaurus to
  the marsh. With all 12 there, usually 3 to 10 are in view from the clearing; look round for the others. Each time you open
  the valley everyone is somewhere else on their trail. At the river bend the Triceratops herd is loose, the fourth and
  sixth graze by themselves on the bare, rolling ground behind it (turn round to see them), and each Baryonyx
  and the Sarcosuchus has its own stretch of river. Trails never cross, as animals only watch out for those on their own.
  Land animals walk on slopes too: each foot stands at its own height, and the body tips with the ground. A trail may
  climb 12 cm in a metre at most (`STEEP` in `world.ts`).
  Along the bare south, from in front of the forest to the plain, the second Parasaurolophus, Gallimimus, Diplodocus and
  Styracosaurus each walk a loop of 160 to 300 m by themselves, and the two Velociraptor go from glade to glade among the
  ferns behind the plain.
* **Where they live.** Each kind has a home that fits its fossils (`home` in `life.ts`): forest, river, plain, lagoon, beach, sea or
  sky. The Spinosaurus, Baryonyx and Sarcosuchus keep to river banks, the Stegosaurus to the forest, and the Quetzalcoatlus to
  the plain. `valleyHomes.test.ts` fails if an animal's place on the map doesn't match its home.
* **Water.** Some kinds leave their path to visit it (`VISITS` in `world.ts`): to drink, to fish or, for the Sarcosuchus, to
  slide into the river and swim. Two Archelon take turns, so most of the time one swims and one is on the sand; one alone goes in and out.
* **Each other** (`scenes.ts`). Animals look up at a hunter or at something big going by. Now and then a larger scene plays:
  a hunter comes to drink or walks past and the herd bunches up, or two Triceratops lock horns. One scene at a time, and
  nothing is ever hurt.
* **Small life** (`small.ts`, `splash.ts`). Insects over the water, flocks far off, a fish that leaps, dust and falling leaves.
* **At night** those that sleep rest a little more, but the valley is never still.

The animal you follow does something within five seconds. Nothing starts in the first 15 seconds. Much of this is informed
guesswork from living relatives, as behaviour rarely fossilises. A new kind needs an entry in `LIFE`, with its home, and two acts of its own;
the tests (`valleyLife.test.ts`, `valleyHomes.test.ts`, `valleyHabits.test.ts`) fail until it has them.

**The ground at River bend** is a fern bed on a muddy bank (`bed.ts`, `low.ts`). One map says how thickly low plants lie at each point; the plants, the ground under and beyond them, and the green light on the animals' legs all read it, so they agree. Near the camera there are real plants, mostly ankle-high, with taller ferns in clumps, horsetails and pebbles by the pools; further off, lighter shapes; beyond about 60 m the ground wears a picture of the same bed taken from above when the valley opens. Plants bend away from legs and low bellies, stay down behind a footstep for about 9 seconds and are up again after 34 (`Press`). They are scenery: animals and the camera take no notice of them. To cover more of the valley, widen `BED` and `within` in `bed.ts`, and `sortOf` in `layout.ts`.

**Looking round** (`gaze.ts`) works as in most games. Move the mouse, or a finger on the trackpad, over the valley to look round, up and down,
from where you stand; nothing needs pressing. A click, or W, A, S or D, hides the pointer so that you can turn without end; another click
gives it back and holds the view still (Esc does too, but may also leave full screen). Dragging always looks round. While the pointer is
still showing, holding it at an edge of the picture keeps the view turning, so there is no end to it that way either. W, A, S and D
move you the way you face, E and Q take you up and down, and Shift is faster; you also move faster from higher up. Scroll or press + and -
to go nearer or further. The arrow keys turn, and move forward and back. Low down you walk at a person's height, among the trees; the
ground lifts you over hills and rock, trunks turn you aside (`slide`), and you can't leave the valley (`ROOM`). No tree hides while you
fly: only when you follow an animal in the forest do trees in the way fade slowly, and they fade back when you leave it. A conifer bough within 3 m of the camera thins out, so a few needles never fill the picture. The forest floor is a bed of shed sprays (the `litter` picture) that changes from fresh and rust-red to old and worn, with moss cushions near the camera; loose sprays, dead fronds, twigs, cones, fallen branches and roots (`litter.ts`) lie round the trees, clear of animal paths, nests and water, and shrink into the ground with distance, so nothing pops. River bend's banks and mud (`BANKS` in `land.ts`) have layered cut faces, mud cracked in some places and rippled silt in others, drainage lines, and strands of needles and twigs where the river last stood high. Each square of ground is drawn only with the code for what it can show (`sort` in `layout.ts`), which keeps this cheap. Damp and mossy patches are laid out on bent coordinates (`bent` in `layout.ts`), or they would have square sides. The ferns on the ground come in three ages (young with curled tips, full grown, and old on a skirt of dead fronds), and whole drifts away from the water turn bronze (`sere` in `flora.ts`). With distance the small patches of moss and litter run together (`afar` in `land.ts`), or a far plain looks like camouflage. Horsetails are mostly bare jointed stems of uneven height, some with a cone at the tip, with a few feathery ones among them and last year's leaning at the edge. The marsh's edge is dark peaty mud (`fen` in `land.ts`) where dead stems, fronds and branches lie (`stalks` in `litter.ts`). Mountains (`range` in `world.ts`) close it to the south, west and
north, higher than you can go; the sea is open. Click an animal, or the one under the dot, to follow it:
its card opens, the mouse circles it, and moving walks on from there. Enter looks at the nearest animal, then the next; Escape stops
following. 1 to 4 and the place buttons go to a place and face north again. Rock lies in beds of uneven thickness: thick, pale ones stand out as ledges over thin, dark ones, with upright cracks, pale scars, and a dark foot where the waves reach. The forest floor lies in broad patches: damp and dark, dry and pale, or rusty with needles. The waterfall lands in broken white water, with ferns on the ledge beside it, and a few low banks of cloud drift along the western and southern mountains. The mountains have gullies with fans of scree beneath them, broken cliffs, and a forest of their own that grows where the slope holds soil and thins towards the tops; its trees keep one shape at every distance, so none changes in flight. It is all drawn on the surface (`rocky` in `land.ts` and `stones.ts`), so the ground's shape has not changed. The waterfall (`falls.ts`) falls in strands that part round the rock, breaks white on the ledge and in the pool, and has a thin trickle beside it; the rock near it is dark, wet and mossy. Blocks fallen from the cliffs (`fallen` in `world.ts`) lie in heaps at their feet, clear of paths and nests.

**Day and moonlight** (`sun.ts`) follow sunset and sunrise in London while the page is open. There
are no buttons for light or for pausing. If the computer is set to reduce motion, the valley stays still.

**Weather** (`extras.ts`, `weather.ts`). One missed day brings cloud, two in a row rain and three volcanic ash. Studying that day clears it. Animals are never harmed or lost.

**Seasons** (`seasons.ts`). Each event brings an animal if you reach your daily goal on enough days while it runs:

* **Meteor shower**, nights 3–7 after the November and December full moons (3 goal days). Shooting stars after dark.
* **Winter aurora**, 19–23 Dec (3 goal days). Green light in the night sky.
* **New Year lights**, 31 Dec–2 Jan (2 goal days). Shooting stars.
* **Exam run**, the 2 weeks before each exam (7 goal days). Brings a Therizinosaurus, or another animal if you
  already have it.

**Field notes.** Every 10 lesson sections you finish leave a note under **Who lives here**: which topics, how many answers
and how many right, and the hardest step.

**Weekly report** (`report.ts`, on Progress): XP, answers and accuracy, lectures finished, the 7 days and the best day. The arrival count is hidden with the valley.

**Streak rules** (`engine/streak.ts`, shown on Progress), worked out day by day from your answers:

* Any answer counts, so one question keeps the streak alive.
* **Freezes:** every 7 days of streak earns one (up to 2). A missed day uses one automatically.
* **Repair:** miss a day with no freeze and you have 2 days to save the streak with a big day (40 answers).
* **Rest day:** choose one weekday that never breaks the streak (applies from the day after you choose).
* **Boost:** +10% XP per full week of streak, up to +50%, on days you reach the daily goal.

**Opening and offline.** When shown, the 3D code (`scene.ts` and what it loads) is a separate download, fetched only when the valley
opens. The layout of the land and plants is worked out in background workers (`layout.worker.ts`) and remembered in a
small database of its own (`valley-layout`), so later openings are quicker. After one visit the valley opens offline; a
new release needs one more visit online. A browser without 3D shows the same animals as pictures.

**Records.** Rewards are small synced kv records, `{at, id, how}`, saved once and never changed: `valley:start` (first
opening), `valley:lec:<lectureId>`, `valley:pick:<level>` and `valley:got:<what>` (`valley:got:xp:<n>` for the nth 500 XP). Older `reef:` records are kept as they
are; `reef:lec:` still dates past lectures and old `reef:boss:` records remain ignored. Essay rewards use `valley:got:essay:<lectureId>`, `essay-first:<lectureId>`, `essay-top:<lectureId>` and the retained `bosses:1` / `bosses:5` keys. Weather, notes and the report are worked
out from your answers. "Start again" clears both kinds (rest-day choices, `streak:rest:<time>`, stay: they are settings).

### Mastery model (`engine/mastery.ts`)

Per ILO:

* **Accuracy**: a Beta posterior with a sceptical prior (mean 1/3). First attempts at **unseen** questions weigh
  1.0, unseen **transfer** questions 1.5, and **repeats of seen questions only 0.2**. Self-marked answers count at
  70% weight. **Disputed marks are excluded.**
* × **retention**: forgetting curve `(1 + t/9S)^-1`, where t = days since last success and S = mean FSRS
  stability of the ILO's questions.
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
* Written answers are marked against a rubric built from the ILO and passage, one line of feedback per point (see "Marking like a tutor"). A dispute re-decides only the contested points.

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
    mastery.ts          mastery
    session.ts          next-question selection, local marking, attempts, disputes, summary
    marking.ts          AI marking, self-marking, "explain more" (cached)
  valley/               the 3D valley: rewards (state.ts), weather, seasons, and the scene (loaded on demand)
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
| `attempts` | `id` | item, ILOs, session, time, confidence (3 Submit, 2 "I guessed"; 1–4 as rated on older answers without `unrated`), response, score 0–1, first-exposure flag, transfer flag, mark detail (auto/ai/self, rubric points, reasoning, marker confidence), disputed flag, `markedAt` and `firstScore` if marked again |
| `disputes` | `id` | attempt, reason, original score |
| `sessions` | `id` | start/end, attempt ids, mastery before/after |
| `spend` | `id` | month, model, purpose, tokens, £ |
| `genlog` | cache key | accepted/rejected counts and rejection reasons |
| `events` | `id` | upload history and diff summaries |
| `kv` | string | pending ILO candidates, cached explanations, simple lesson lines (`simple:<sectionId>`), notepad notes (`notes:<id>`), valley rewards (`valley:…`), plan settings (`plan:…`, including fast pass) |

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
matcher, mastery weighting (unseen vs repeat, transfer cap, decay, disputes), the FSRS grade
mapping, item validation, local marking, interleaving and retry selection, and pricing.

Type check: `npx tsc --noEmit`.

The valley's tests cover rewards and sync (`valley.test.ts`), weather, notices, notes, report and demo (`valleyDays.test.ts`),
and the river, walks and layout (the other `valley*.test.ts`). `art/valley/scene/index.html` on the dev server is a test page
that takes pictures and frame timings by day, by moonlight and in each weather. Offline use can only be tried on a build
(`npx vite build && npx vite preview`).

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

1. **Model provider: Anthropic Claude**, with Haiku 5.5 for bulk work and 1–2 mark answers and Sonnet 5.6 for longer answers, essays, disputes and the stronger checks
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
8. **Disputes** on written answers are re-decided by Sonnet using only the contested points and your reason; the mark can stay level or rise, never fall. A short-answer dispute costs about 1p; an essay about 1p. Other disputes remove that answer from the mastery estimate and schedule a miss as half right.
9. **Re-ingestion** matches files by **file name**. A renamed file counts as a new file.
10. The API key is sent from the browser directly to Anthropic (`dangerouslyAllowBrowser` in the SDK). That is
    the only way a server-less, local-only app can call the API. Anyone with access to your unlocked browser could
    read the key, so remove it on shared machines.
