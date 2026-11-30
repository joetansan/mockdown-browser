# Mockdown Browser

**Mock exams, locked down.**

Mockdown Browser is a small, offline, dependency-free course shell and quiz player for
**Mockdown Institute** — a fictional institution. It recreates the *layout and interaction
pattern* of a typical learning-management quiz flow: a course catalogue, a course home with
announcements and a content navigator, a per-course quiz list, and the quiz flow
(summary → attempt → submit → results), plus a submissions list and read-only review of any
past attempt.

Everything runs in the browser. There is no server, no network request, no analytics, no CDN
and no runtime build step.

> Mockdown Browser is an unofficial study tool. It is not affiliated with any learning
> management system vendor or any institution. Every person, course code, email address and
> announcement in the sample data is fictional.

---

## Run it

1. Generate the offline registry once:

   ```bash
   node tools/build-registry.mjs
   ```

2. Double-click `index.html` in File Explorer (or use **File → Open** in a browser).
3. Walk the flow: **Courses → course tile → Assessment → Quizzes → quiz title → summary**.
4. The address bar uses hash routes, so every screen can be bookmarked, refreshed, and
   reached with the browser's Back and Forward buttons.

There is no package install and no local server. Chrome, Edge, Firefox and Safari are
supported. `file://` is the intended deployment mode.

### Routes

| Route | Screen |
| --- | --- |
| `#/` | Courses home (start page) |
| `#/course/:courseId` | Course home |
| `#/course/:courseId/quizzes` | Quiz list for that course |
| `#/quiz/:quizId` | Quiz summary / start page |
| `#/quiz/:quizId/attempt` | During quiz (focused frame; no site header or course nav) |
| `#/quiz/:quizId/submit` | Submit confirmation dialog over the attempt |
| `#/quiz/:quizId/results` | Results and answer review for the latest attempt |
| `#/quiz/:quizId/submissions` | Every submitted attempt and the highest-attempt grade |
| `#/quiz/:quizId/attempts/:attemptId` | Read-only review of one stored attempt, in its original shuffle |

Refresh any quiz route and the saved attempt or result is restored from `localStorage`.
The Back button retraces the same course → quiz path.

The quiz list always shows every quiz belonging to the course, whether or not it has been
attempted. Once an attempt exists, `Feedback: On Attempt` becomes a link to the submissions
page for that quiz.

Each quiz row ends with a small `×` beside the title. Clicking it removes the quiz from this
list and shows an **Undo** toast. Removal is local and reversible: the quiz file and its saved
attempts are untouched, a direct link to the quiz still works, and a
`1 removed quiz in this course. Restore` line appears under the tables so every removed quiz
can be brought back.

---

## What is in the box

```
Mockdown Browser/
├── index.html
├── courses.json               # fictional course catalogue (JSONC)
├── assets/
│   ├── app.css
│   ├── app.js
│   ├── jsonc.js               # shared comment-tolerant parser
│   └── fonts/                 # local Lato + BC Sans woff2 files
├── quizzes/
│   ├── demo-5-questions.json
│   ├── diagnostics-*.json      # three JSONC / fractional-timer fixtures
│   ├── personal study files    # ignored by git (see .gitignore)
│   └── registry.js             # generated — do not hand-edit
├── tools/
│   ├── build-registry.mjs
│   └── test-jsonc.mjs
├── screenshots/
├── README.md
└── BRIEF*.md                  # local working notes — gitignored, not published
```

`BRIEF*.md` files are local working notes from each build phase. They are covered by
`.gitignore` and are **not** part of the published project; the published repository contains
the app, the sample quizzes, the tools, the screenshots and this README.

`assets/jsonc.js` is loaded with a normal `<script>` tag and is also `require()`d by the
build script, so the app and the build use exactly one parser implementation.

---

## Course catalogue

Courses live in `courses.json` at the project root. Comments, trailing commas and a UTF-8 BOM
are allowed.

```jsonc
{
  "courses": [
    {
      "id": "dem101",
      "code": "26S2-DEM101",
      "name": "INTRODUCTION TO SAMPLE STUDIES",
      "term": "26S2",
      "thumbnail": "linear-gradient(135deg,#3b6ea5,#1d3f63)"
    }
  ]
}
```

A quiz links to a course with `"courseId": "dem101"`. If `courseId` is absent or does not
match, the app tries to match the quiz's existing `"course"` display string against a course
name, code, or `"CODE - NAME"`. Anything still unmatched goes into an auto-created
**`Practice`** course, so no quiz is orphaned. The generated registry contains both:

```js
window.MOCKDOWN_COURSES = [ /* courses */ ];
window.MOCKDOWN_REGISTRY = [ /* quizzes */ ];
```

The quiz list for a course shows only that course's quizzes, and it lists all of them
regardless of attempts. `attemptsAllowed` may be **"Unlimited"**, a number, or **"No limit"**;
the attempts-used figure is derived from the stored attempt history.

---

## Quiz data contract

A quiz is a JSON/JSONC object:

```jsonc
{
  "id": "demo-5-questions",            // slug, unique
  "title": "Demo — Five Question Warm-up",
  "courseId": "dem505",                // optional; links to courses.json
  "course": "Sample Assessment Lab",   // fallback display string
  "description": "A tiny practice paper…",
  "timeLimitMinutes": 10,              // fractional values are supported
  "attemptsAllowed": "Unlimited",      // or "1", "3", "No limit"
  "instructions": "Answer every question you can, then submit.",
  "passMarkPercent": 60,               // optional, default 50
  "randomize": {                       // optional; all default to false
    "questions": true,                 // shuffle MCQs among MCQs only
    "written": true,                   // shuffle written among written only
    "options": true                    // shuffle each MCQ's options
  },
  "student": {                         // optional; fictional test identity
    "name": "TEST TESTYMCFACE STU-TST",
    "username": "251234A@test.edu.sg"
  },
  "questions": [
    {
      "type": "mcq",
      "topic": "Topic 1",              // optional chip
      "points": 1,
      "stem": "Which option is correct?",
      "options": ["…", "…", "…", "…"],
      "correct": 1,                    // 0-based index
      "explanation": "…"               // optional
    },
    {
      "type": "written",
      "topic": "Topic 2",
      "points": 3,
      "stem": "**Explain (3 marks).** …",
      "modelAnswer": "…",
      "keywords": ["term", "idea"]     // optional hint only
    }
  ]
}
```

Notes:

- **`correctAnswer` is an alias for `correct`**, e.g. `"correctAnswer": "B"`. It is resolved
  to a 0-based index before any option shuffle. If both are present, `correct` wins.
- `passMarkPercent` defaults to `50`.
- **Fractional time limits work.** `1.2` is 72 seconds and `0.1` is 6 seconds. The timer is
  computed from wall-clock time, not by decrementing a counter.
- **`"shuffle": true`** is shorthand for all three randomisation flags.
- `randomize.questions` shuffles only the MCQ block. `randomize.written` shuffles only the
  written block. MCQs always come before written questions, so the paper keeps its shape.
- `randomize.options` shuffles each MCQ's options and keeps the correct answer attached to
  the right option. If a letter alias is used, it is converted to an index first.
- The shuffle layout is computed **once when an attempt is created** and stored with that
  attempt in `localStorage`. Refreshing does not reshuffle; starting a new attempt (including
  **Retake Quiz**) re-rolls. The results review shows the same order the student saw.
- `student` is optional. Without it the summary uses the fictional test identity above.
- Stems, descriptions, instructions, model answers and explanations support a deliberately
  tiny safe markdown subset: `**bold**`, `*italic*`, `` `code` ``, and newlines. All text is
  HTML-escaped first, so a quiz file cannot inject markup.
- Written responses are **not auto-marked**. After submission you compare with the model
  answer and choose **I got this ✓** or **I missed this ✗**. That award is full marks or zero.

### JSONC support

`assets/jsonc.js` accepts:

- `// line comments` and `/* block comments */`;
- trailing commas before `}` or `]`;
- a leading UTF-8 BOM.

It is a character scanner, not a regex. `//` or `/*` inside a string literal — most
importantly URLs such as `"https://lms.example.edu/"` — is left untouched. Parse errors are
reported as `Line N: …` in both the app's import report and the build script. The three
`quizzes/diagnostics-*.json` fixtures exercise comments, trailing commas and fractional time
limits.

### Validation

The player validates quizzes in the UI instead of crashing:

- required top-level fields and types;
- a non-empty `questions` array;
- `options` with at least two choices for MCQs;
- `correct` in range (or a usable `correctAnswer` letter);
- positive `points` on every question;
- a `modelAnswer` on written questions;
- valid `randomize` flag types;
- duplicate quiz `id`s across the loaded set.

Files that fail are rejected with a readable import report (including a line number for a
JSONC syntax error) and nothing is stored.

---

## Adding a quiz or course

### Agent / developer path (preferred)

1. Add a `.json` or `.jsonc`-style quiz to `quizzes/`. Comments are fine.
2. Add or edit courses in `courses.json` if the quiz needs a new tile.
3. Regenerate the offline registry:

   ```bash
   node tools/build-registry.mjs
   ```

4. Reload `index.html`. The course tile and quiz list update.

`registry.js` is loaded with a normal `<script src="quizzes/registry.js">`. That avoids the
`file://` CORS block that would happen if the app tried to `fetch()` local JSON. The build is
idempotent.

### Human path (no terminal)

1. Open the app.
2. In **Getting Started with Mockdown**, click **Load a quiz file…**, or drag a quiz file
   anywhere onto the window.
3. Imported quizzes are validated, parsed as JSONC, and stored in `localStorage` so they
   survive a refresh. They appear under their course (or **Practice**). Use the small × beside
   an imported quiz in the same card to remove it.

### Public build

```bash
node tools/build-registry.mjs --public
```

The `--public` build deliberately excludes personal study files whose names match the pattern
in `.gitignore`, so a published registry can never embed personal content. Without the flag,
every quiz in `quizzes/` is included. Regenerate the registry for your own machine after a
public build if you want your personal files back.

---

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| `Tab` / `Shift+Tab` | Normal focus movement; the submit dialog traps focus |
| `Enter` / `Space` | Activate a course-nav menu button |
| `ArrowDown` | Open a course-nav menu and focus its first available item |
| `Esc` | Close a course-nav menu or the submit dialog |
| `1`–`6` | Select the option in that position on the current MCQ |
| `←` / `→` | Previous / next question |
| `S` | Save immediately |
| `Enter` | Confirm submission while the submit dialog is open |

Typing in a written-response textarea does not trigger quiz shortcuts. Course-nav menus open
on hover **and** keyboard focus, and wait about 120 ms on mouse-out so the pointer can travel
into the dropdown.

---

## Behaviour notes

### Autosave

- Answers are written to `localStorage` after ~400 ms of inactivity, and immediately when you
  press **Save**, move between questions, or leave the page.
- The save chip is real state: **Not saved**, **Saving…**, **Saved**.
- Each quiz's current attempt is stored under `mockdown.attempt.v1.<quizId>`; submitted
  attempts are stored under `mockdown.history.v1.<quizId>`.
- The attempt record includes `answers`, `selfMarks`, `flagged`, `currentIndex` and the
  randomisation `layout`. Refreshing restores all of it.

### Timer

- The countdown is computed from `Date.now() - attempt.startedAt`. Backgrounding the tab does
  not pause it, and a throttled interval cannot make it drift.
- During the attempt it displays as `H:MM:SS` (for example `0:37:00`). It turns amber under
  5:00 and red under 1:00, and announces those warnings in a live region.
- The 22 px ring beside the clock is a **time-remaining dial**, driven by `remaining / total`,
  not by answered questions. It drains as the countdown runs and uses the same colour states
  as the clock: blue normally, amber under 5:00 and red under 1:00.
- At zero the current answers are saved and submitted automatically.
- Fractional limits show a real clock (for example `0:01:12` for `1.2`, `0:00:06` for `0.1`).

### Submit warning

The submit dialog states how many questions have been answered, warns that unanswered
questions will be marked incomplete, and reports flagged questions. `Esc` cancels and `Enter`
confirms. Focus is trapped in the dialog and the attempt underneath is inert.

### Results, submissions and past attempts

- The score is `earned / total`, with a percentage and a pass/fail chip against
  `passMarkPercent`.
- MCQ marks are automatic and are resolved through the stored option shuffle. Written marks
  are self-assessed full-or-zero and update the score immediately on the results page.
- Each review card is rendered in the same question order and option order the student saw.
- The last submitted attempt is used for `#/results`, so the route is refresh-safe.
- The submissions page lists every submitted attempt newest first with its percentage, plus
  the highest-attempt overall grade. Each Grade cell ends with a small `×`: one click deletes
  that attempt and shows an **Undo** toast that restores it at its original position in the
  list. A quiz with no attempts shows `No attempts yet.`
- Opening `Attempt N` from the submissions page renders the same review UI from the stored
  history record. It honours the saved question and option order and is **read-only**: no
  retake and no self-mark toggles, because changing history would corrupt the record.
- The attempt page is a focused quiz frame (no site header or course nav). The question
  navigator sits on the left in a three-column grid with a `✓`/`--` status line, and the timer
  uses `H:MM:SS`.
- A print stylesheet hides navigation and chrome.

### Accessibility

- Real `<input type="radio">` controls inside `<label>` rows, and `<fieldset>`/`<legend>` per
  question.
- Visible focus rings, sensible heading order, a skip link, live save/timer announcements, and
  `aria-current` in the question navigation.
- Course dropdowns open on focus, close on `Esc`, and expose `aria-expanded`, `aria-haspopup`
  and menu roles. Disabled menu items are marked `aria-disabled="true"`.
- The modal uses `role="dialog"`, `aria-modal`, focus trapping and an inert underlay.
- Motion is reduced when the OS asks for `prefers-reduced-motion`.

### Privacy

No network calls. No external fonts, icons, scripts, images, or analytics. Everything is
local: the app, the CSS, the registry, the fonts and the saved attempts all live in this
folder and this browser profile. Clearing site data deletes attempts and imported quizzes.

---

## Fonts and licences

The real font files are bundled locally in `assets/fonts/` and declared with `@font-face` in
`assets/app.css` (no CDN, no network):

- **Lato** — weights 400 and 700. **Lato is the primary UI font.** © Łukasz Dziedzic, used
  under the **SIL Open Font License 1.1**.
- **BC Sans** — weights 300, 400, 700 plus italics. Kept as the fallback family so saved
  layouts and any older text rendering stay consistent. © Province of British Columbia, used
  under the **Open Government Licence – British Columbia**.

The body and utility stacks are `"Lato", "BC Sans", "Segoe UI", system-ui, sans-serif`. Both
families load from `file://` via paths relative to `assets/app.css`, so the page resolves to
Lato without any network request.

---

## Public-release hygiene

- `.gitignore` keeps the generated registry and personal study quizzes out of the repository:
  the generated file is rebuilt per machine, and personal files stay local.
- The phase `BRIEF*.md` notes are gitignored local working notes, not published project files.
- `node tools/build-registry.mjs --public` builds a registry from sample quizzes only.
- Every course, name, role suffix, email, announcement and code in this repository's sample
  data is fictional. Avatar initials are **TT**; the test identity is
  `TEST TESTYMCFACE STU-TST` / `251234A@test.edu.sg`; the institution is **Mockdown Institute**.

---

## Development checks

```bash
node tools/test-jsonc.mjs          # parser checks, including all three diagnostics files
node tools/build-registry.mjs      # local registry (all quizzes)
node tools/build-registry.mjs --public
node --check assets/app.js
node --check assets/jsonc.js
```

Manual smoke test:

1. Open `index.html` from `file://`.
2. Open a course tile, then **Assessment → Quizzes**.
3. Open a quiz, start it, answer a question, wait for **Saved**, refresh. Confirm the answer,
   question number and randomisation order are unchanged.
4. Complete and submit. Confirm the result score and the review order match what you saw.
5. Open **Assessment → Quizzes**, then follow **Feedback: On Attempt** to the submissions
   page. Confirm every attempt is listed, the highest grade is shown, and **Attempt N** opens
   the stored review in its original shuffled order with no self-mark controls.
6. Retake. Confirm the question/option order can change and the timer restarts.
7. Open the 10-second fixture and confirm it auto-submits at zero.
8. Load a malformed JSONC file and confirm the import report includes a line number.

The console should show no errors, and `performance.getEntriesByType("resource")` should
contain no `http://` or `https://` entries.

---

## Known limitations

- **Written questions are self-marked.** There is no NLP marking, keyword scoring or partial
  credit. Keyword counts are a hint, never a mark.
- **Storage is per browser and per profile.** Attempts do not sync between browsers or
  devices, and clearing site data removes them. Private windows may discard storage when
  closed.
- **The timer is a study aid, not tamper-proof.** It uses the local clock and local storage.
  A determined user can edit either. This is deliberately not a lockdown application.
- **No cross-tab conflict handling.** If the same attempt is open in two tabs, the last write
  wins. Use one tab per attempt.
- **Attempt-limit enforcement is client-side.** The UI hides new starts after the limit, but
  there is no server.
- **No gradebook, exports, partial credit or rich-text editor.** The experiment is
  intentionally small.
- **Printing** is styled for the results page; other states are not print-optimised.
- The `screenshots/reference-*.png` files are layout references kept from the first phase.
  Mockdown reproduces the design pattern, not any vendor's identity or branding.

---

## Screenshots

Unless noted, the current captures are 1280×800 (420×800 for mobile):

`p2-01-courses-top.png`, `p2-02-courses-scrolled.png`, `p2-03-course-home-top.png`,
`p2-04-course-home-scrolled.png`, `p2-05-assessment-hover.png`, `p2-06-quiz-list.png`,
`p2-07-summary.png`, `p2-08-attempt.png`, `p2-09-submit.png`, `p2-10-results.png`,
`p2-11-mobile-courses.png`.

Phase 3 adds:

`p3-01-quiz-list-before-attempt.png`, `p3-02-quiz-list-after-attempt.png`,
`p3-03-submissions.png`, `p3-04-attempt-detail.png`, `p3-05-attempt-left-nav.png`,
`p3-06-attempt-mobile.png`.

In phase 3, `p2-06-quiz-list.png`, `p2-08-attempt.png` and `p2-09-submit.png` were re-shot for
the new feedback link and the focused attempt frame.

Phase 4 adds:

`p4-01-quiz-removed-undo.png`, `p4-02-attempt-flagged.png`, `p4-03-timer-dial.png`.

`p2-06-quiz-list.png`, `p3-01-quiz-list-before-attempt.png`, `p3-02-quiz-list-after-attempt.png`,
`p3-03-submissions.png`, `p3-05-attempt-left-nav.png` and `p3-06-attempt-mobile.png` were
re-shot for the new `×` controls, the single bookmark and the 22 px timer dial.
`p2-08-attempt.png` and `p2-09-submit.png` were refreshed for the same attempt-chrome changes.
`p4-03-timer-dial.png` is cropped to the attempt title bar (1280×53).

The `reference-*.png` files from phase 1 document the target layout and are kept for
comparison.
