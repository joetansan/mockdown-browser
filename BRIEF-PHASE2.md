# BRIEF PHASE 2 — "Mockdown Browser" v0.2

Phase 1 built a working quiz player. This phase turns it into a **full LMS recreation**: the whole
click-path a student walks before they ever see a question, plus per-quiz randomisation and
comment-tolerant JSON.

Working directory is `the project folder`. **Build only inside it.**
**Never run git commands** — the human handles version control. Phase 1's code is the starting point;
extend it, do not throw it away.

---

## 0. PUBLIC-RELEASE RULE (read this first — it overrides everything)

This is going to be published publicly. **Nothing real goes in.**

| Never write | Write instead |
|---|---|
| Any real person's name | `TEST TESTYMCFACE STU-TST` |
| Any real email / admin number | `251234A@test.edu.sg` |
| Any real institution (polytechnic, university, school) | **Mockdown Institute** (fictional) |
| Any real course code or module name | `26S2-DEM101`, `26S2-DEM202`, `26S2-GEN303` etc. |
| Any real lecturer name | `A. LECTURER STF-TST` or similar fictional |
| Any real URL or institution domain | `https://lms.example.edu/` |
| Any LMS vendor brand or logo | The app's own **Mockdown** wordmark |

The recreation is of the **layout and interaction pattern**, not of anyone's identity or branding.
Colours, spacing, font and flow should match the reference; names, logos and content must not.

Avatar initials become **`TT`** on the green square. Role suffix `STU-TST`, staff suffix `STF-TST`.

---

## 1. What phase 1 already has (keep all of it)

`index.html`, `assets/app.css`, `assets/app.js`, `tools/build-registry.mjs`, `quizzes/*.json`,
`quizzes/registry.js`, `README.md`. The four states (summary → attempt → submit → results) work.
You are **adding a shell in front of them** and **extending the quiz schema**.

---

## 2. New navigation flow (this is the core of the phase)

```
#/                          Courses home (START PAGE)
#/course/:courseId          Course home
#/course/:courseId/quizzes   Quiz list for that course
#/quiz/:quizId              Quiz summary  (existing "before quiz")
#/quiz/:quizId/attempt      During quiz   (existing)
#/quiz/:quizId/submit       Submit dialog (existing)
#/quiz/:quizId/results      Results       (existing)
```

The old standalone "quiz library" page is removed. `#/` is now the **Courses** page.
Quizzes belong to a course; the quiz list is per-course.

---

## 3. Screen-by-screen visual spec

Reference screenshots are in `the reference screenshots folder\` (`courses-1.png`,
`courses-2.png`, `course-page-1.png`, `course-page-2.png`, `course-page-hover-over-assessment-to-get-to-quiz.png`,
`quiz-list.png`). You cannot view images — this spec is the transcription. Follow it literally.

### 3.1 Global header (every screen) — 64px tall, white, 1px `#e6e6e6` bottom border

- **Left:** wordmark **`MOCKDOWN`** — BC Sans Bold, 17px, `letter-spacing:1.5px`, colour `#006fbf`;
  then a 1px dotted vertical `#c8c8c8` separator ~20px tall; then secondary wordmark **`INSTITUTE`**
  in 15px `#494c4e` with `letter-spacing:2px`.
- **Right (vertical centre, 18px icons, `#494c4e`):** grid icon (3×3 dots), chat bubble, bell
  **with a 7px orange `#e8710a` dot at top-right**, vertical-ellipsis, then a **32×32 rounded-4px
  green `#217346` square with white `TT`** (13px bold), the name **`TEST TESTYMCFACE STU-TST`**
  (14px `#202122`), then a gear icon.
- Icons must be **inline SVG**, not emoji, not icon fonts.

### 3.2 Secondary nav bar — white, 48px, 1px `#e6e6e6` bottom border

Left-aligned, gap 28px, 14px `#494c4e`:
`Resources ▾` · `Go to Portal` · `Courses` · `Module Evaluation ▾`
All inert except `Courses` → `#/`. Hover = text `#006fbf`. The `▾` is a small inline chevron SVG.

### 3.3 Courses home (`#/`)

**Hero banner** — full width, **180px** tall, background: a CSS gradient that stands in for the
photo (`linear-gradient(115deg,#2c4a5e 0%,#3d6a84 45%,#1e3543 100%)`) with a subtle diagonal
light streak overlay. Overlaid text, left padding 40px, vertically centred:
**`SCHOOL OF APPLIED COMPUTING`** — BC Sans Bold, 34px, white, uppercase, `letter-spacing:.5px`.

**Body** — background `#f5f5f5`, content `max-width:1180px`, centred, padding `24px 24px 48px`.
Two columns: **left ~68%**, **right ~30%**, gap 24px.

**Left — "My Courses"**
- Heading `My Courses`, 20px semibold `#202122`, margin-bottom 14px.
- Filter row, 14px, gap 22px, colour `#494c4e`:
  `All` · `ShortCourses` · `PEM` · **`26S2`** · `26S1` · `25S2` · `25S1` · `›`
  Active tab (**26S2**): colour `#202122`, and a **3px `#006fbf` underline** sitting flush on the
  container's bottom border. Inactive tabs get a transparent 3px underline so nothing shifts.
- **Course grid: 2 columns, gap 20px.**
  Card: white, 1px `#e3e3e3`, radius 6px, `overflow:hidden`, subtle hover lift
  (`box-shadow:0 2px 10px rgba(0,0,0,.10)`).
  - Thumbnail: **16:9**, a distinct CSS gradient per course (pass one in the data as
    `"thumbnail": "linear-gradient(...)"`). No external images.
  - Title bar: padding `14px 16px`, **14px, uppercase, semibold, `#202122`**, line-height 1.35.
  - Whole card is a link to `#/course/:id`.

**Right column — three cards** (white, 1px `#e3e3e3`, radius 6px, margin-bottom 20px):
1. **Announcements** — header row: 15px semibold `#202122` + chevron-down on the right; body is a
   bordered empty state (`1px dashed #dcdcdc`, centred, `#666`, 13px):
   *"There are no announcements to display."*
2. **Attendance for e-Lecture** — header same style; body is a callout with
   `border-left:3px solid #0f7b6c`, background `#f0f7f6`, padding 12px, 13px:
   *"Dear Learner, During the scheduled e-Lecture, you are required to click on the module to go
   through all the e-Lecture learning content and activities. Attendance will be automatically
   marked if you access your e-Lecture during the scheduled e-Lecture week."*
3. **Getting Started with Mockdown** — same header; one short paragraph at 13px.

**Seed 6 course tiles** (all fictional): `26S2-DEM101 — INTRODUCTION TO SAMPLE STUDIES`,
`26S2-DEM202 — PRACTICE AND ASSESSMENT`, `26S2-GEN303 — GENERIC COURSE THREE`,
`26S2-GEN404 — ANOTHER SAMPLE MODULE`, plus one tile per real course that actually has quizzes
(generated from the catalog, see §5). Tiles with no quizzes still open to a course page.

**Footer of page:** one muted line, 12px `#666`:
*"Unofficial study tool. Not affiliated with any learning management system vendor."*

### 3.4 Course home (`#/course/:courseId`)

- **Header** identical, except between the wordmark and the right-hand icons sits the
  **course title** (15px, `#202122`, max-width 40%, `text-overflow:ellipsis`, nowrap):
  `26S2-DEM101 - INTRODUCTION TO SAMPLE STUDIES`.
- **Course nav bar** — white, 1px `#e6e6e6` bottom border, tabs 15px `#494c4e`, padding `14px 16px`:
  `Content` · `My Class ▾` · **`Assessment ▾`** · `Communication ▾` · `Course Tools ▾` · `Zoom` · `Analytics ▾`
  Hover on a tab: **text turns `#006fbf` only** — no background fill, no coloured underline
  (this matches the reference).
- **Dropdown** (opens on hover AND on keyboard focus, closes on `Esc` / mouse-out with a ~120ms grace
  so the pointer can travel into it):
  - White, `1px solid #d9d9d9`, radius 4px, `box-shadow:0 3px 10px rgba(0,0,0,.16)`, min-width 200px.
  - A small **upward notch** (8px rotated square, white fill, 1px left/top border) centred under the tab.
  - Items: 13.5px `#202122`, padding `10px 16px`, no separators.
  - **Hover item: background `#e6eff2`, text stays dark.**
  - `Assessment` items in this exact order: **Assignments · Awards · Grades · Quizzes · Video Assignments**
  - Only `Quizzes` navigates (→ `#/course/:id/quizzes`). The others are present but inert
    (`aria-disabled="true"`, no navigation, cursor default).
  - `My Class`, `Communication`, `Course Tools`, `Analytics` each get a plausible fictional
    dropdown too (3–5 items) so the nav behaves consistently.
- **Body** — `#f5f5f5`, two columns like the courses page.
  - **Left (wider): "Announcements"** card. Each announcement: blue link title (15px `#006fbf`),
    meta line `A. LECTURER STF-TST posted on 12 November 2026 3:22 PM` (12px `#666`), body text 14px.
    4–5 seed announcements of *fictional* content. Footer link **`Show All Announcements`**.
  - **Right: "Content Navigator"** card. Rows: left = item name (14px, blue link), right = a **circular
    progress ring** (20px SVG, `#006fbf` stroke on `#e3e3e3` track, percentage as `stroke-dasharray`)
    plus a chevron. Seed ~6 rows with varied percentages (0%, 100%, 71%, 67%, 60%, 56%).
    Indent sub-items (`Lecture`, `Practical Labs`) one level.

### 3.5 Quiz list (`#/course/:courseId/quizzes`)

- Page heading **`Quiz List`** — 28px semibold `#202122`, margin `8px 0 20px`.
- **Two sections**, each with a full-width band row (background `#eef2f4`, 14px semibold `#202122`,
  padding `10px 14px`):
  - **`Current Quizzes`**
  - **`Future Quizzes`**
- Each section is a **3-column table**, header row 13px `#666`, columns:
  **Quiz** (≈55%) · **Evaluation Status** (≈30%) · **Attempts** (≈15%).
  Rows separated by `1px #e9e9e9`. Row height min 56px, vertical-align top, padding 12px 14px.
  - **Quiz** cell: the quiz title as a **blue link** (`#006fbf`, 15px) → `#/quiz/:quizId`.
  - **Evaluation Status** cell:
    - Current quiz: `Feedback: On Attempt` (14px `#494c4e`).
    - Future quiz: two lines — `Due on 29 November 2026 11:59 PM` (14px) and, smaller/greyer 12.5px,
      `Available on 22 November 2026 12:01 AM until 29 November 2026 11:59 PM`.
  - **Attempts** cell: `2 / Unlimited` or `0 / 2` (14px).
- Seed the **Current** section with the quizzes that have attempts used (or all available quizzes if
  none), and **Future** with a fictional locked quiz. If there are no quizzes for a course, show an
  empty state: *"There are no quizzes for this course."*

### 3.6 Existing quiz screens

Keep the four states working. **Restyled** to the same shell: header + course nav bar above the
question area, so the during-quiz screen now has the site header *and* the course nav, with the quiz
toolbar (title + timer + Quiz Info panel) beneath it. Don't regress phase 1's behaviour.

---

## 4. NEW: randomisation flags in the quiz JSON

Add an optional object to the quiz schema:

```jsonc
"randomize": {
  "questions": true,   // shuffle the MCQ questions among themselves
  "written":   true,   // shuffle the written-response questions among themselves
  "options":   true    // shuffle each MCQ's options and remap `correct`
}
```

**Semantics that must be exact:**

- `questions` shuffles **only within the MCQ block**; `written` shuffles **only within the written
  block**. MCQs always come before written questions, so the paper keeps its shape.
- `options` shuffles each question's option array and **remaps the `correct` index accordingly**.
  If `"correctAnswer":"B"` was used, resolve it to an index *first*, then shuffle, then store the index.
- **Stability:** the shuffle is computed **once per attempt** and stored in the attempt state
  (localStorage) alongside answers. Refreshing must NOT reshuffle. A **new attempt re-rolls**.
- Absent or `false` = current behaviour (original order).
- The **results/review screen must show the same order the student saw**, with correctness still
  resolved correctly through the shuffle.

Also support top-level shorthand `"shuffle": true` = all three flags on (convenience).

---

## 5. NEW: course catalog

Quizzes are grouped into courses. Add `courses.json` at the project root (JSONC allowed):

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

- A quiz links to a course with **`"courseId": "dem101"`**. If absent, fall back to matching the
  existing `"course"` display string, and if that fails, put the quiz in an auto-created
  **`Practice`** course so nothing is orphaned.
- `tools/build-registry.mjs` reads `courses.json` + every `quizzes/*.json` and emits
  `quizzes/registry.js` containing **both**:
  `window.MOCKDOWN_COURSES = [...]` and `window.MOCKDOWN_REGISTRY = [...]` (quizzes).
- The quiz list for a course shows only that course's quizzes.
- `"attemptsAllowed"` may be `"Unlimited"`, a number, or `"No limit"`; `attemptsUsed` should be
  derived from stored attempts.

---

## 6. NEW: comment-tolerant JSON (JSONC)

A quiz file with `//` comments currently throws a syntax error. Fix it **properly**, in a single
shared implementation used by both the app and the build script:

- Accept `// line comments` and `/* block comments */`.
- Accept **trailing commas** before `}` or `]`.
- Strip a UTF-8 **BOM**.
- **Must not** corrupt `//` or `/*` that appear **inside string literals** — most importantly URLs
  like `"https://lms.example.edu/"`. Write a real character-scanner that tracks quote state and
  escape sequences; a regex will get this wrong.
- Errors must report the **line number** of the failure and be shown in the UI, not thrown raw.

Test fixtures already exist in `quizzes/`: `diagnostics-v0.1.0-alpha - Copy.json` contains `//`
comments, and two others use `//` too. All three must import cleanly. Keep them.

---

## 7. NEW: exact font

The real font files are already downloaded into `assets/fonts/`:
`BCSans-Light/-Regular/-Bold/-Italic/-LightItalic/-BoldItalic.woff2` and `Lato-400/-700.woff2`.

- Declare `@font-face` for **BC Sans** at weights **300 / 400 / 700** plus italics, and **Lato** 400/700,
  all `src: url("fonts/…woff2") format("woff2")` — **relative to `assets/app.css`** so it resolves
  under `file://`.
- `font-display: swap`.
- Body font stack: `"BC Sans", "Segoe UI", system-ui, sans-serif`. Use Lato only where the reference
  uses it (small utility text).
- Add a short **licence note** in README: BC Sans © Province of British Columbia (Open Government
  Licence – BC); Lato © Łukasz Dziedzic (SIL OFL 1.1).
- **No CDN, no network.** Verify these load from `file://`.

---

## 8. Public-release hygiene (do this too)

- `.gitignore` at project root:
  ```
  quizzes/registry.js
  quizzes/rais-*.json
  ```
  (Personal study quizzes stay local; the generated registry is rebuilt per machine. The human will
  handle `git rm --cached` for already-tracked files — you just write the .gitignore.)
- `tools/build-registry.mjs --public` → build the registry from **sample quizzes only** (exclude
  anything matching `rais-*`), so a published build can never embed personal content. Document it.
- README: replace every real detail with the generic identity. The example JSON in README must use
  `"name": "TEST TESTYMCFACE STU-TST"` and `"username": "251234A@test.edu.sg"`.
- README must not claim affiliation with any institution or LMS vendor.

---

## 9. Screenshots (deliverable)

Capture at **1280×800**, into `screenshots/`, and delete the old `_work-*`/phase-1 shots that no
longer reflect the design:

| File | What |
|---|---|
| `p2-01-courses-top.png` | Courses home, top (header + hero + first row of cards) |
| `p2-02-courses-scrolled.png` | Courses home, scrolled to show remaining tiles + widgets |
| `p2-03-course-home-top.png` | Course home, top (header + course nav + announcements start) |
| `p2-04-course-home-scrolled.png` | Course home, scrolled (content navigator rows) |
| `p2-05-assessment-hover.png` | Course nav with **Assessment** dropdown open, **Quizzes** item hovered |
| `p2-06-quiz-list.png` | Quiz list with Current + Future sections |
| `p2-07-summary.png` | Quiz summary |
| `p2-08-attempt.png` | During quiz |
| `p2-09-submit.png` | Submit dialog |
| `p2-10-results.png` | Results |
| `p2-11-mobile-courses.png` | Courses page at 420×800 |

Keep `reference-*.png` from phase 1 (they document the target).

---

## 10. Definition of done

- [ ] `#/` is the Courses page; clicking a tile → course home; hovering **Assessment** → dropdown;
      **Quizzes** → quiz list; clicking a quiz → summary. Whole path works with the Back button.
- [ ] Keyboard: dropdowns open on focus, `Esc` closes, tab order sane.
- [ ] Three randomisation flags work, are stable across refresh, and re-roll on retake.
- [ ] Results still mark correctly **after** option shuffling.
- [ ] All three diagnostics JSONs import despite `//` comments; trailing commas and BOM tolerated;
      a malformed file reports a line number.
- [ ] Fractional `timeLimitMinutes` works — `1.2` = 72s, `0.1` = 6s (the diagnostics exist to test this).
- [ ] BC Sans renders (verify computed `font-family` and a visible weight difference).
- [ ] **Zero** real names, institutions, course codes, emails or vendor brands anywhere in tracked files.
- [ ] `file://` load, no console errors, no network requests, no external assets.
- [ ] Screenshots listed in §9 exist.
- [ ] README updated: new flow, new schema fields (`randomize`, `courseId`), JSONC support,
      `--public` build, font licences, generic identity.

Print a short report at the end: what you built, decisions, anything you could not do.
