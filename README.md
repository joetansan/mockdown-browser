# Mockdown Browser

**Mock exams, locked down.**

Mockdown Browser is a small, offline, dependency-free quiz player that imitates the feel
of the Nanyang Polytechnic Brightspace (D2L) quiz screen. It is a *rehearsal* tool, not a
lockdown tool: you can leave, refresh, or open another tab whenever you like. That is the
joke in the name.

Everything runs in your browser. There is no server, no network request, no analytics and
no build step required to use it.

> Mockdown Browser is an unofficial practice tool. It is not affiliated with Respondus,
> D2L, Brightspace, or any institution.

---

## Run it

1. Open `index.html` by double-clicking it in File Explorer (or `File → Open` in a browser).
2. Pick a quiz from the library, or click **Load a quiz file…** / drag a `.json` file onto
   the window.
3. The address bar uses a hash route, so every state can be bookmarked, refreshed, and
   reached with the browser's Back and Forward buttons.

There is no package install, local server, or build step for the app itself. Chrome, Edge,
Firefox and Safari are supported. `file://` is the intended deployment mode.

### Routes

| Route | State |
| --- | --- |
| `#/` | Quiz library |
| `#/quiz/:id` | Before quiz — summary and start page |
| `#/quiz/:id/attempt` | During quiz |
| `#/quiz/:id/submit` | Submit confirmation modal over the attempt |
| `#/quiz/:id/results` | Results and answer review |

Refresh any of these and the saved attempt/result is restored from `localStorage`.

---

## What is in the box

```
Mockdown Browser/
├── index.html
├── assets/
│   ├── app.css
│   └── app.js
├── quizzes/
│   ├── rais-test-1.json      # supplied 18-question paper
│   ├── demo-5-questions.json # 3 MCQ + 2 written warm-up
│   └── registry.js           # generated — do not hand-edit
├── tools/
│   └── build-registry.mjs
├── screenshots/
├── README.md
└── BRIEF.md
```

### Quiz files

`rais-test-1.json` — *RAIS — Test 1 Mock Paper*: 18 questions, 25 points, 40 minutes
(15 MCQs + 3 written responses). The original file is left untouched.

`demo-5-questions.json` — *Demo — Five Question Warm-up*: 5 questions, 8 points,
10 minutes (3 MCQs + 2 written responses). Useful for checking the multi-quiz library,
the `correctAnswer` letter alias, the timer, submit warnings and self-marking.

The library displays each quiz's title, course, question count, points, time limit, attempts
allowance, and best previous score if one exists.

---

## Data contract

A quiz is a JSON object with this shape:

```jsonc
{
  "id": "rais-test-1",                 // slug, unique across the library
  "title": "RAIS — Test 1 Mock Paper",
  "course": "Responsible AI for Sustainability",
  "description": "…",
  "timeLimitMinutes": 40,
  "attemptsAllowed": "Unlimited",      // or "1", "3", "No limit"
  "instructions": "…",
  "passMarkPercent": 50,               // optional, default 50
  "student": {                         // optional; neutral default if absent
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
      "keywords": ["conformance", "performance"]   // optional, used for a hint count
    }
  ]
}
```

Notes:

- **`correctAnswer` is accepted as an alias** for `correct`, e.g. `"correctAnswer": "B"`.
  It is converted to a 0-based index. If both `correct` and `correctAnswer` are present,
  `correct` wins.
- `passMarkPercent` defaults to `50`.
- `attemptsAllowed` may be `"Unlimited"`, a number string such as `"3"`, or a number.
  The attempt limit is enforced for new attempts.
- `student` is optional. Without it the summary shows a neutral placeholder
  (`Student`, `student@example.edu`). Add the field to show a real name.
- Stems, descriptions, instructions, model answers and explanations support a deliberately
  tiny safe markdown subset: `**bold**`, `*italic*`, `` `code` ``, and newlines. All text
  is HTML-escaped first, so a quiz file cannot inject markup.
- Written responses are **not** auto-marked. After submission you read the model answer and
  choose **I got this ✓** or **I missed this ✗**. That award is full marks or zero.

### Validation

The player validates quizzes in the UI rather than crashing:

- required top-level fields and types;
- a non-empty `questions` array;
- `options` with at least two choices for MCQs;
- `correct` in range (or a usable `correctAnswer` letter);
- positive `points` on every question;
- a `modelAnswer` on written questions;
- duplicate quiz `id`s across the library.

Broken registry quizzes appear as red cards with the reasons. Files dropped onto the page
that fail validation are rejected with a readable import report (and nothing is stored).
Duplicate IDs are refused by the importer.

---

## Adding a quiz

### Agent / developer path (preferred)

1. Drop a valid `my-quiz.json` file into `quizzes/`.
2. Regenerate the offline registry:

   ```bash
   node tools/build-registry.mjs
   ```

   The script reads every `*.json` in `quizzes/`, writes `quizzes/registry.js`, and is
   idempotent. No Node dependencies are used.
3. Reload `index.html`. The new quiz is in the library.

`registry.js` exposes `window.MOCKDOWN_REGISTRY` and is loaded with a normal
`<script src="quizzes/registry.js">`. That avoids the `file://` CORS block that would
happen if the app tried to `fetch()` local JSON.

### Human path (no terminal)

1. Open the app.
2. Click **Load a quiz file…**, or drag a `.json` file anywhere onto the window.
3. To remove a quiz loaded this way, click the small **×** on its library card.

Imported quizzes are validated, then stored in `localStorage` so they survive a refresh.
They are separate from `registry.js`; the × removes only that local copy.

---

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| `1`–`6` | Select MCQ option 1–6 on the current question |
| `←` / `→` | Previous / next question |
| `S` | Save immediately |
| `Tab` / `Shift+Tab` | Normal focus movement; the submit dialog traps focus |
| `Esc` | Close the mobile Quiz Info drawer; cancel the submit dialog |
| `Enter` | Confirm submission while the submit dialog is open |

Typing in a written-response textarea does not trigger quiz shortcuts.

---

## Behaviour notes

### Autosave

- Answers are written to `localStorage` after ~400 ms of inactivity, and immediately when
  you press **Save**, move between questions, or leave the page.
- The save chip is real state: **Not saved**, **Saving…**, **Saved** (with a blue check).
- Each quiz's current attempt is stored under `mockdown.attempt.v1.<quizId>`; submitted
  attempts are stored under `mockdown.history.v1.<quizId>`.
- Refreshing an attempt restores the current question, every answer, and the elapsed time.

### Timer

- The countdown is computed from `Date.now() - attempt.startedAt`, not by decrementing a
  counter. Backgrounding the tab does not pause it, and a throttled interval cannot make
  it drift.
- It turns amber under 5:00 and red under 1:00. A hidden live region announces the 5-minute
  and 1-minute warnings.
- At zero the current answers are saved and submitted automatically.
- The attempt start time is in `localStorage`, so closing and reopening the page does not
  pause the clock.

### Submit warning

The submit dialog states how many questions have been answered. If any are unanswered it
adds D2L's neutral warning: “Unanswered questions will be marked as incomplete.” It also
mentions flagged questions. `Esc` cancels and `Enter` confirms. Focus is trapped in the
dialog, and the attempt underneath is inert/dimmed.

### Results

- The score is `earned / total`, with the percentage and a pass/fail chip against
  `passMarkPercent`.
- MCQ marks are automatic. Written marks are self-assessed full-or-zero and update the
  score live.
- Each card shows the stem, the correct option (green check), your wrong option (red cross),
  your written answer, the model answer, keyword hints when available, and the explanation.
- The last submitted attempt is used for `#/results`, so the route is refresh-safe.
- Results include a print stylesheet that hides navigation and chrome.

### Accessibility

- Real `<input type="radio">` controls inside `<label>` rows, and `<fieldset>`/`<legend>`
  around each question.
- Visible focus rings, sensible heading order, a skip link, live save/timer announcements,
  and `aria-current` in the navigation grid.
- The modal uses `role="dialog"`, `aria-modal`, focus trapping, and an inert underlay.
- Motion is reduced when the OS asks for `prefers-reduced-motion`.

### Privacy

No network calls. No external fonts, icons, scripts, or analytics. Everything is local:
the app, the CSS, the registry and the saved attempts all live in this folder and this
browser profile. Clearing site data deletes attempts and imported quizzes.

---

## Known limitations

- **Fonts:** BC Sans is proprietary and is not bundled. The stack falls back to Segoe UI
  (Windows), then the system UI font. On a machine with BC Sans installed it is used first.
- **Written questions are self-marked.** There is no NLP marking, keyword scoring or
  partial credit. Keyword counts are a hint, never a mark.
- **Storage is per browser and per profile.** Attempts do not sync between browsers or
  devices, and clearing site data removes them. Private windows may discard storage when
  closed.
- **The timer is a study aid, not tamper-proof.** It uses the local clock and local storage.
  A determined user can edit either. This is deliberately not a lockdown application.
- **No cross-tab conflict handling.** If the same attempt is open in two tabs, the last
  write wins. Use one tab per attempt.
- **Attempt limit enforcement is client-side.** The UI hides new starts after the limit,
  but there is no server.
- **No export/import of attempts**, no gradebook, no per-question partial credit, and no
  rich-text editor. The experiment is intentionally small.
- **Asset weight:** the readable, unminified runtime (`app.js` + `app.css`) is around 109 KiB,
  above the brief's ~70 KiB guideline. I kept the accessible markup and maintainable source
  rather than shipping a minified build.
- **Printing** is styled for the results page; other states are not print-optimised.
- The reference screenshots in `screenshots/reference-*.png` are of the original Brightspace
  pages, captured for comparison. The original page has known standalone-rendering quirks
  (duplicated shadow-DOM text); Mockdown Browser reproduces the design, not those artefacts.

---

## Development checks

- Registry script:

  ```bash
  node tools/build-registry.mjs
  node --check assets/app.js
  ```

- Manual smoke test:
  1. Open `index.html` from `file://`.
  2. Start the RAIS paper, answer a question, wait for **Saved**, refresh.
  3. Confirm the answer and question number are restored and the timer has advanced.
  4. Open Quiz Info, jump around, check the answered fills and current ring.
  5. Submit with unanswered questions, confirm the warning, then check the score and
     self-mark a written response.
  6. Drop a quiz JSON on the page, confirm it appears, then remove it with ×.

- Console should show no errors, and no `http://` or `https://` resource entries should
  appear in `performance.getEntriesByType("resource")`.

### Screenshots

`screenshots/01-library.png` … `06-during-quiz-mobile.png` are captured at 1280×800
(420×800 for mobile). The `reference-*.png` files are the original Brightspace captures
used for visual comparison; `comparison-03-vs-reference.png` places the original attempt
page and the Mockdown attempt page side by side.
