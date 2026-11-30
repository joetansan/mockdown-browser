# BRIEF PHASE 3 — Mockdown Browser v0.3

Extend the existing app in `C:\Users\Tansan\Desktop\Hermes\Mockdown Browser`. **Build only inside it.**
**Never run git commands.** Section 0 of `BRIEF-PHASE2.md` still applies absolutely: **no real names,
institutions, course codes, emails or vendor brands anywhere.**

Already implemented in v0.2 — **do not rebuild, just don't regress**:
- `randomize.questions` / `randomize.written` (MCQ block and written block shuffled separately)
- `randomize.options` (MCQ choices shuffled, `correct` remapped) + `"shuffle": true`
- Per-attempt layout stability, JSONC parser, course catalogue, full nav flow, screenshots

---

## 1. BUG — a quiz disappears once you sit another one  (fix first, it is one line)

In `renderQuizList`:

```js
var currentEntries = entries.filter(function (entry) { return attemptsUsed(entry.quiz) > 0; });
if (!currentEntries.length) currentEntries = entries;   // <-- fallback only when ALL are zero
```

**Symptom:** a course with Test 1 and Test 2 shows both. Sit Test 1 → Test 1 has an attempt, Test 2
has none → the filter keeps only Test 1 and **Test 2 vanishes from the quiz list**.

**Cause:** "Current Quizzes" is being derived from *attempt count* instead of *availability*.

**Fix:** `Current Quizzes` must list **every available quiz for the course, regardless of attempts**.
Attempt count belongs only in the Attempts column. Remove the filter and the fallback entirely.
Nothing else in that function should change.

**Regression check:** screenshot the quiz list for a course with two quizzes **before** any attempt and
**after** submitting one — both quizzes must still be listed both times.

---

## 2. FONT — Lato is the font

The reference renders in **Lato**, not BC Sans. Both families are already bundled in `assets/fonts/`.

- Change the primary stack: `--font: "Lato", "BC Sans", "Segoe UI", system-ui, sans-serif;`
- `--utility` stays Lato-first too.
- Keep every `@font-face` declaration (BC Sans remains a fallback so nothing breaks).
- Update the README "Fonts and licences" section to say **Lato is the primary UI font**, BC Sans the
  fallback. Both licences are already listed — keep them.

---

## 3. NEW PAGE — Quiz Submissions

Reference: `C:\Users\Tansan\Downloads\quiz html\Quiz Submissions – DSA Test 1 (15%) - ... .html`
and the screenshot `quiz subm.png`. (You cannot view images — this is the transcription.)

### 3.1 Route

`#/quiz/:quizId/submissions`

### 3.2 Entry point from the quiz list

In the **Evaluation Status** column of the quiz list, the text `Feedback: On Attempt` becomes a
**blue link** (`#006fbf`) to that route **when the quiz has at least one submitted attempt**. With zero
attempts, render it as plain muted text (not a link, `aria-disabled`).

### 3.3 Page layout

- Site header + course nav bar, same as the course pages.
- **Breadcrumb** above the heading, 13px: `Quiz List` (blue link → `#/course/:courseId/quizzes`) then a
  `›` separator then `Submissions` (plain, current).
- **Heading:** `Quiz Submissions – <quiz title>` — 27px semibold `#202122`. A small chevron glyph
  follows the title.
- **Table**, full content width, `1px solid #dcdcdc`, collapsed borders:
  - Header row: background `#eef2f4`, 13px semibold `#202122`, two columns —
    **`Individual Attempts`** (≈70%) and **`Grade`** (≈30%).
  - One row **per submitted attempt**, newest first:
    - Left cell: **`Attempt N`** as a **blue link** → `#/quiz/:quizId/attempts/:attemptId`
      (N = 1-based attempt number, oldest = Attempt 1).
    - Right cell: the percentage for that attempt, e.g. `85%`. For a quiz whose written answers are
      self-marked, use the same score the results page shows.
    - Rows separated by `1px solid #e9e9e9`, padding `12px 14px`, vertical-align middle.
  - **Footer row:** left cell right-aligned bold `Overall Grade (highest attempt):`;
    right cell the **highest** percentage across attempts. If there are no attempts at all, render one
    row saying `No attempts yet.` spanning both columns, and omit the footer row.
- Below the table, a `Back to Quiz List` secondary button is acceptable but keep it visually minor.

---

## 4. NEW ROUTE — view a specific past attempt

`#/quiz/:quizId/attempts/:attemptId`

This is the **existing results/review screen**, but driven by a **stored history record** rather than the
just-finished attempt. History entries already carry everything needed (`readHistory` returns
`{id, startedAt, submittedAt, answers, selfMarks, flagged, layout, autoSubmitted}`).

Requirements:
- Render the same review UI as the results page: score block, per-question review, correct/incorrect
  marking, model answers, explanations.
- **Honour the stored `layout`** so the question order and option order are exactly what the student
  saw in that attempt. This is essential — a shuffled attempt must not be re-rendered in the original
  order.
- Include an attempt header line: `Attempt N · submitted 16 November 2026, 14:32` and a percentage.
- **Read-only:** no "Retake" button and no self-mark toggles in this view (changing a past attempt's
  marks would corrupt the history). Keep `Back to Submissions`.
- Unknown / missing attempt id → the existing not-found screen.
- The current results route (`#/quiz/:quizId/results`) must keep working unchanged for the attempt just
  submitted, and should still allow self-marking.

---

## 5. QUIZ ATTEMPT PAGE — match the real thing (question nav on the LEFT)

Reference: `C:\Users\Tansan\Downloads\quiz html\quiz-itself-bugged.png`. Transcription:

### 5.1 Frame — no site chrome

The attempt page is a **focused quiz frame**. Remove the site header and the course nav bar **on this
route only** (`#/quiz/:quizId/attempt`). The summary, submissions and results pages keep them.

### 5.2 Quiz title bar

- Full width, white, `1px #e6e6e6` bottom border, height ~52px.
- **Quiz title centred**, 15px semibold `#202122`, single line with ellipsis.
- **Right cluster**, right-aligned: a small circular progress icon (16px, `#006fbf` ring), then the
  timer in **`H:MM:SS`** format (e.g. `0:37:00`), 14px, then a `×` close icon that navigates back to
  the quiz summary (with the existing leave-confirmation behaviour).
- The timer keeps its amber-under-5-minutes / red-under-1-minute colouring.

### 5.3 Left navigation panel — THE KEY CHANGE

The question navigator moves from the right to the **left**, and changes shape:

- Fixed width **~186px**, sitting under the title bar, with a `1px #e6e6e6` right border, its **own
  vertical scrollbar** (`overflow-y:auto`), and padding `14px 12px`.
- Label **`Page 1:`** — 13px, `#494c4e`, margin-bottom 10px.
- **Grid of numbered cells, 3 per row**, gap 6px. Each cell is a button, `1fr` wide, min-height 44px,
  white, `1px solid #d4d4d4`, radius 3px, with **two stacked lines**:
  - the **number**, 14px `#202122`
  - a **status line** beneath it: `✓` in `#006fbf` when the question has an answer, otherwise `--`
    in `#999`, 11px.
- **Current question cell:** `2px solid #006fbf`, number `#006fbf` bold.
- Answered-but-not-current cells: keep the tick, border `#c9dced`.
- Clicking a cell jumps to that question (same handler as today).
- At the bottom of the panel, one compact muted line: `7 of 25 answered` (12px `#666`). Do **not**
  bring back the old "Quiz Information" table.

### 5.4 Question area (right of the panel)

- Padding `26px 34px`, max-width **740px**, left-aligned within the remaining width.
- `Question N` bold 19px + `(X point / X points)` in 15px `#666` on the same line.
- Save status at the far right of that line: check icon + `Saved` (grey when unsaved).
- Two bookmark icons at the top-right of the question block: an outline bookmark and a filled
  `#006fbf` bookmark when flagged. Clicking toggles the flag (the data model already has `flagged`).
- Question stem 19px, line-height 1.5, `#202122`.
- Options: radio at the left, label text 19px, generous vertical padding (~10px), full-row hover
  shade, pale-blue selected row. **No duplicated labels** — one label per option (phase 1 already got
  this right; don't regress it).
- Bottom action bar pinned under the question: `Save`, `Previous`, `Next`, and `Go to Submit Quiz` on
  the last question — plus the existing progress line `Question N of M` / `N of M answered`.
- Keyboard shortcuts stay as they are.

---

## 6. Don't break

- Randomisation must still be stable across refresh and re-roll only on a new attempt — the new
  attempt-detail view depends on the stored `layout`, so prove it end to end: enable
  `randomize.options`, sit an attempt, open it from the submissions page, and confirm the option order
  matches what was shown.
- JSONC, the diagnostics fixtures, fractional timers, `--public` build and the generic identity all
  stay exactly as they are.

---

## 7. Screenshots (replace the affected ones)

Add to `screenshots/`, 1280×800 unless noted:

| File | What |
|---|---|
| `p3-01-quiz-list-two-quizzes.png` | Quiz list, course with **two** quizzes, **zero attempts** |
| `p3-02-quiz-list-after-attempt.png` | Same course **after** submitting one — both must still be listed |
| `p3-03-submissions.png` | Quiz Submissions page with 2–3 attempts and the overall grade row |
| `p3-04-attempt-detail.png` | A specific past attempt opened from the submissions page |
| `p3-05-attempt-left-nav.png` | During quiz, showing the left navigator with ticks and current cell |
| `p3-06-attempt-mobile.png` | During quiz at 420×800 (navigator collapses above the question) |

Keep the existing `p2-*.png` except where the design changed — re-shoot `p2-08-attempt.png` (no site
chrome now) and `p2-06-quiz-list.png` (new status link).

---

## 8. Definition of done

- [ ] Sitting one quiz no longer hides another; verified by before/after screenshots.
- [ ] `Feedback: On Attempt` is a working blue link to the submissions page.
- [ ] Submissions page lists every attempt with its grade plus the highest-attempt overall grade.
- [ ] Clicking `Attempt N` renders that attempt's review **in its original shuffled order**, read-only.
- [ ] Attempt page: quiz title centred, `H:MM:SS` timer top-right, **navigator on the left** in a
      3-column grid with `✓`/`--` status lines and the current cell outlined, no site header/nav.
- [ ] Body font resolves to **Lato** (check the computed font-family in the browser, not just the CSS).
- [ ] Randomisation, JSONC, fractional timers and the public build all still pass.
- [ ] No real names/institutions/course codes/vendor brands anywhere.
- [ ] README updated: new routes, submissions flow, Lato as primary font.
- [ ] `file://` load, no console errors, no network requests.

Print a short report: what changed, what you verified, anything you could not do.
