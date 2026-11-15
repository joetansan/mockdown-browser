# BRIEF — "Mockdown Browser"

You are building a **single-page, offline, dependency-free quiz application** that faithfully
reproduces the look and feel of the **NYP Brightspace (D2L Brightspace) quiz experience**, so a
student can rehearse under test-like conditions.

Working directory is `C:\Users\Tansan\Desktop\Hermes\Mockdown Browser`. **Build everything here.**
Do not modify or delete anything outside it. **Do not run any `git` commands** — the human handles
version control.

---

## 1. Reference material (READ THESE FIRST — they are the ground truth)

All under `C:\Users\Tansan\Downloads\quiz html\`:

| File | What it is |
|---|---|
| `before-quiz.html` | The **"before quiz"** state — Quiz Summary / start page. Fully rendered. |
| `Quizzes - 26S2-IT2525_IT2130 - CYBER FORENSIC TECHNOLOGIES & PROCESS - Nanyang Polytechnic_files\quiz_attempt_page_auto.html` | The **"during quiz"** state. **612 KB, the real thing.** 25 questions (20 MCQ + 5 written response), 40-minute timer. This is your primary visual reference. |
| `..._files\quiz_attempt_info_auto.html` | The **Quiz Info** side panel: "Question Navigation — Page 1: 1…25" and "Quiz Information". |
| `results.html` + `results_files\` | The **"results"** state. The HTML is a near-empty shell, but the CSS and icons are real: `score_display_control.css`, `quiz_submissions_attempt.css`, `Quizzes.Main.submissionCompleteCheckIcon.svg`. |
| `after-press-submit-button.html` | The **"submit pressed"** state. Also a near-empty shell — infer the dialog from D2L conventions (see §3.3). |

**CSS to mine for exact tokens** (all in the `_files` folders):
`quiz_attempt_page.css`, `quiz_attempt_top.css`, `quiz_attempt_save.css`, `question_collection.css`,
`quiz_start_frame.css`, `score_display_control.css`, `quiz_submissions_attempt.css`,
`bsi.css`, `D2L.LP.Web.Core.css`.

**Icons/SVGs available to copy:** `QuestionCollection.Main.radioChecked.svg`,
`QuestionCollection.Main.radioUnchecked.svg`, `QuestionCollection.Main.infRightAnswer.gif`,
`Shared.Main.infIncorrect.gif`, `Quizzes.Main.submissionCompleteCheckIcon.svg`.

Notes already established (verify, don't just trust):
- Font stack is **"BC Sans"** (not installed on this machine) → fall back to **"Segoe UI"**, system-ui.
- Accent colours: `#006fbf` (D2L primary blue), `#004489` (dark blue), surfaces `#f1f1f1`, `#e6eff2`, `#f8f8f8`; text `#333333`; muted `#666666`/`#999999`; borders `#cccccc`/`#e7e7e7`.
- Question column **`max-width: 740px`**, centred.
- The original page uses `--d2l-legacy-page-padding` (30px at desktop).
- Answer rows use a hover shade (`d2l-rowshadeonhover`).

Open the originals in a browser (the CSS sits beside `quiz_attempt_page_auto.html`, so `./*.css`
resolves) and screenshot them at **1280×800** so you have a visual target.

---

## 2. What to build

**Name:** *Mockdown Browser* — a parody of "Respondus LockDown Browser".
**Tagline:** "Mock exams, locked down."
Present it as a small, honest study tool. Include a one-line disclaimer in the footer that it is an
unofficial practice tool and not affiliated with Respondus or D2L.

### 2.1 File layout (keep it flat and small)

```
Mockdown Browser/
├── index.html
├── assets/
│   ├── app.css
│   └── app.js
├── quizzes/
│   ├── rais-test-1.json      <- ALREADY EXISTS, do not overwrite
│   └── registry.js           <- you generate this (see §4.3)
├── tools/
│   └── build-registry.mjs    <- zero-dependency node script
├── screenshots/
├── README.md
└── BRIEF.md
```

### 2.2 The four states

Use hash routing so every state is deep-linkable and the Back button works:

| Route | State |
|---|---|
| `#/` | Quiz library (list of available quizzes) |
| `#/quiz/:id` | **Before quiz** — Summary / start page |
| `#/quiz/:id/attempt` | **During quiz** |
| `#/quiz/:id/submit` | **Submit confirmation** (modal over the attempt) |
| `#/quiz/:id/results` | **Results** |

---

## 3. State-by-state requirements

### 3.1 Before quiz (`#/quiz/:id`)

Mirror `before-quiz.html`:

- Breadcrumb / tab strip: **Quiz List** | **Summary**
- `<h1>`: `Summary - <quiz title>`
- **Description** section (the quiz's `description`)
- **Quiz Details** table with these rows, labels in a left column, values right:
  - `Current User` → `TAN YAW CHOR STU-SIT (username: 241027E@mymail.nyp.edu.sg)` — **make this configurable** via a `student` field on the quiz, defaulting to a neutral placeholder.
  - `Time Limit` → `<n> minutes`
  - `Attempts` → `Allowed - <attemptsAllowed>, Completed - <n>`
  - `Instructions` → the `instructions` string
- A primary **"Start Quiz!"** button (D2L blue, rounded, white text).
- If a previous attempt exists in `localStorage`, show a **"Resume attempt"** button and a
  **"View last result"** link instead of forcing a restart.

### 3.2 During quiz (`#/quiz/:id/attempt`) — *the centrepiece, match this closely*

Layout, top to bottom:

1. **Sticky top bar** (D2L blue/dark): quiz title on the left; on the right a **countdown timer**
   in `mm:ss` that turns amber under 5:00 and red under 1:00. Timer must be **monotonic against
   wall-clock time** (`Date.now()` delta from the stored start), not a decrementing counter that
   drifts when a tab is backgrounded.
2. **Question area**, `max-width:740px`, centred:
   - Heading: **Question N** in bold, followed by `(X point)` / `(X points)` in muted small text.
   - A **save-status chip** on the same row, right-aligned: a small check icon + "Saved" (or
     "Saving…" briefly). It must reflect real state: unsaved = grey "Not saved", saved = blue check.
   - The question stem. Support a tiny safe markdown subset: `**bold**`, `*italic*`, `` `code` ``,
     and newlines → `<br>`. **Escape all HTML first** — no raw HTML injection.
   - **MCQ:** each option is a full-width clickable row containing a real
     `<input type="radio">` + label text, with the hover shade and a clear selected state.
     Clicking anywhere on the row selects it. Keyboard `1`–`6` also selects.
   - **Written:** a `<textarea>` ≥ 6 rows, autosaving.
3. **Bottom action bar**: `Save` (secondary), `Previous`, `Next`, and on the last question
   `Go to Submit Quiz`.
4. **Quiz Info panel** — a collapsible right-hand panel (and a slide-over on narrow screens),
   matching `quiz_attempt_info_auto.html`:
   - Heading **Quiz Info**
   - **Question Navigation**, "Page 1:" then a grid of numbered buttons `1…N` in rows of ~10.
     States: unanswered (grey outline), answered (filled blue), current (bold ring).
     Clicking jumps to that question.
   - **Quiz Information**: time limit, questions answered count, points total.
5. **Progress footer**: `Question N of M` plus a thin progress bar.

**Autosave** every answer change to `localStorage` keyed by quiz id + attempt id, debounced ~400 ms.
Refreshing or closing the tab must resume exactly where the student left off, with the timer still
running (it is a test — the clock does not pause).

### 3.3 Submit confirmation (`#/quiz/:id/submit`)

A modal dialog over a dimmed attempt page, in D2L's style:

- Title: **Submit Quiz?**
- Body: `You have answered X of Y questions.` followed by, if X < Y,
  `Unanswered questions will be marked as incomplete.` (word it in D2L's neutral tone).
- If there are **flagged/bookmarked** questions, mention them too (see §5 optional).
- Buttons: **Submit Quiz** (primary) and **Cancel** (secondary). `Esc` cancels, `Enter` confirms.
- Focus must be trapped in the dialog while open.

### 3.4 Results (`#/quiz/:id/results`)

- A **submission complete** banner using the check icon: "Quiz submitted — Attempt 1".
- **Score block**: big `18 / 25`, percentage, and a pass/fail chip against `passMarkPercent`.
  Show the breakdown honestly:
  - `Auto-marked (MCQ): 12 / 15`
  - `Written (self-marked): 6 / 10` — and a note explaining written answers are self-assessed.
- **Review list**, one card per question:
  - Header: `Question N` + correct/incorrect icon + points earned/max.
  - The stem, then for MCQ every option with states: **correct answer** (green + check),
    **your wrong answer** (red + cross), neutral others.
  - For written: your answer in a read-only block, the **model answer**, and a self-mark toggle
    (**I got this ✓** / **I missed this ✗**) that live-updates the score.
  - The `explanation` field rendered underneath where present.
- Buttons: **Retake Quiz** and **Back to Quiz List**.
- Print-friendly (a `@media print` block that hides chrome).

---

## 4. The data contract (this is the whole point — get it right)

### 4.1 Schema

```jsonc
{
  "id": "rais-test-1",                 // slug, unique
  "title": "RAIS — Test 1 Mock Paper",
  "course": "Responsible AI for Sustainability",
  "description": "…",
  "timeLimitMinutes": 40,
  "attemptsAllowed": "Unlimited",      // or "1", "3"
  "instructions": "…",
  "passMarkPercent": 50,               // optional, default 50
  "student": {                          // optional; sensible default if absent
    "name": "TAN YAW CHOR STU-SIT",
    "username": "241027E@mymail.nyp.edu.sg"
  },
  "questions": [
    {
      "type": "mcq",
      "topic": "Topic 1",              // optional label, shown as a small chip
      "points": 1,
      "stem": "Which …?",
      "options": ["…", "…", "…", "…"],
      "correct": 1,                    // 0-based index
      "explanation": "…"               // optional
    },
    {
      "type": "written",
      "topic": "Topic 4",
      "points": 4,
      "stem": "**(a) [2 marks]** …",
      "modelAnswer": "…",
      "keywords": ["conformance", "performance"]   // optional, for a hint count
    }
  ]
}
```

**Also accept `"correctAnswer": "B"`** (letter) as an alias for `correct`, because humans writing
these by hand find letters easier. If both are present, `correct` wins.

### 4.2 Validation

Write a real validator that returns a list of human-readable problems, and show them in the UI
instead of crashing:

- required fields present and correctly typed
- `options` length ≥ 2 for mcq; `correct` in range
- `points` positive number
- `questions` non-empty
- duplicate `id` across quizzes

### 4.3 Loading quizzes on `file://`

`fetch()` of local JSON is **blocked** by CORS on `file://`. Handle it like this:

1. **Primary:** `quizzes/registry.js` exposes `window.MOCKDOWN_REGISTRY = [ {...quiz objects...} ]`.
   Load it with a plain `<script src="quizzes/registry.js">` — this works offline with no server.
2. **`tools/build-registry.mjs`** — a zero-dependency Node script that reads every `*.json` in
   `quizzes/` (excluding `registry.js`) and regenerates `registry.js`. Run with
   `node tools/build-registry.mjs`. Agents add a quiz by dropping a JSON in and running this.
3. **Always available:** a **"Load a quiz file…"** button and **drag-and-drop anywhere** on the
   window, using `<input type="file">` + `FileReader`. This is how a human plugs in a quiz on the fly.
   Loaded quizzes persist in `localStorage` so they survive a refresh, and can be removed from the
   library with a small "×".

The library page (`#/`) lists every available quiz as a card: title, course, question count,
time limit, best previous score if any.

---

## 5. Constraints (non-negotiable)

- **No dependencies.** No React/Vue/jQuery/Tailwind/CDN fonts. Plain HTML + CSS + vanilla ES2020.
- **No build step, no server, no network.** `index.html` must work when double-clicked from
  Explorer (`file://`). Zero outbound requests at runtime.
- **Light.** `assets/app.js` + `assets/app.css` together should stay **under ~70 KB unminified**.
  Keep the code readable — it is meant to be maintained.
- **Accessible-ish and correct:** real `<input type="radio">`, `<fieldset>/<legend>` per question,
  `<label>` bound to inputs, visible focus rings, sensible heading order, `aria-live` on the timer
  warning and save status.
- **Keyboard:** `1`–`6` select an option, `←`/`→` previous/next question, `S` save.
- **No dark patterns.** Do not force fullscreen or block navigation. It is a rehearsal tool, not a
  lockdown tool — that is the joke in the name.

---

## 6. Deliverables & self-verification

1. Build all files above.
2. **Regenerate** `quizzes/registry.js` with your script and confirm the library page lists
   `RAIS — Test 1 Mock Paper` (18 questions, 25 points, 40 min).
3. **Seed a second demo quiz yourself** — a tiny `quizzes/demo-5-questions.json` with 3 MCQ + 2
   written, so the multi-quiz library is visibly exercised. Generate its registry entry too.
4. **Screenshot every state at 1280×800** into `screenshots/`:
   `01-library.png`, `02-before-quiz.png`, `03-during-quiz.png`, `04-submit-dialog.png`,
   `05-results.png`, `06-during-quiz-mobile.png` (at 420×800).
   Use the `pi-playwright` extension if available; if it is genuinely unavailable, say so in your
   final message rather than pretending.
5. **Screenshot the original** `quiz_attempt_page_auto.html` at 1280×800 to
   `screenshots/reference-original-attempt.png` and **compare it against your `03` side by side.**
   Iterate on spacing, weights, colours and borders until a reader would call them the same design.
6. **Write `README.md`**: what it is, how to run it, the JSON schema (copy of §4.1), how to add a
   quiz (agent path and human path), keyboard shortcuts, and known limitations.

## 7. Definition of done

- [ ] `index.html` opens from `file://` with no console errors and no network requests.
- [ ] All five states reachable, deep-linkable, and survive a page refresh.
- [ ] Timer survives refresh and does not drift when the tab is backgrounded.
- [ ] Answers autosave and restore; progress bar and nav grid agree with actual state.
- [ ] Submitting early with unanswered questions warns correctly.
- [ ] Results score matches the answer key; written questions show model answers and self-mark.
- [ ] `node tools/build-registry.mjs` runs clean and is idempotent.
- [ ] Screenshots exist and the during-quiz shot is visibly close to the original.

When you finish, print a short report: files created, decisions made, anything you could not do.
