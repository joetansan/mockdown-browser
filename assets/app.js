/* ==========================================================================
   Mockdown Browser — a tiny, offline Brightspace-style quiz player.
   Plain ES2020. No dependencies, no fetch(), no build step.
   ========================================================================== */
(function () {
  "use strict";

  /* ---------- Constants ---------- */
  var LS = {
    custom: "mockdown.custom.v1",
    attempt: function (id) { return "mockdown.attempt.v1." + id; },
    history: function (id) { return "mockdown.history.v1." + id; }
  };
  var DEFAULT_STUDENT = { name: "Student", username: "student@example.edu" };
  var SAVE_DELAY = 400;

  var $ = function (id) { return document.getElementById(id); };
  function icon(name, box) {
    return '<svg viewBox="0 0 ' + (box || 18) + ' ' + (box || 18) + '" aria-hidden="true"><use href="#i-' + name + '"/></svg>';
  }
  var ICONS = {
    brand: icon("brand", 24), check: icon("check"), dash: icon("dash"),
    close: icon("close"), info: icon("info"), bookmark: icon("bookmark"),
    radio: icon("radio"), cross: icon("cross")
  };

  var app = $("app");
  var toastRegion = $("toast-region");
  var fileInput = $("quiz-file");
  var dropOverlay = $("drop-overlay");

  var state = {
    route: null,
    quiz: null,
    attempt: null,
    resultEntry: null,
    timerHandle: null,
    timer: null,
    saveTimer: null,
    saveStatus: "notsaved",
    infoOpen: true,
    finishing: false,
    importErrors: []
  };

  /* ---------- Small helpers ---------- */
  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function renderMarkdown(value) {
    var escaped = escapeHtml(value);
    var parts = escaped.split(/(`[^`]+`)/g);
    return parts.map(function (part) {
      if (part.length > 2 && part.charAt(0) === "`" && part.charAt(part.length - 1) === "`") {
        return "<code>" + part.slice(1, -1) + "</code>";
      }
      return part
        .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
        .replace(/\*([^*]+)\*/g, "<em>$1</em>")
        .replace(/\n/g, "<br>");
    }).join("");
  }

  function readJson(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch (error) {
      return fallback;
    }
  }

  function writeJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (error) {
      return false;
    }
  }

  function clone(value) {
    try { return JSON.parse(JSON.stringify(value)); } catch (error) { return {}; }
  }

  function formatPoints(value) {
    var number = Number(value);
    if (!Number.isFinite(number)) return "0";
    return String(Math.round(number * 100) / 100);
  }

  function plural(count, one, many) {
    return count === 1 ? one : many;
  }

  function formatDate(timestamp) {
    try {
      return new Date(timestamp).toLocaleString("en-GB", {
        day: "2-digit", month: "short", year: "numeric",
        hour: "2-digit", minute: "2-digit"
      });
    } catch (error) {
      return new Date(timestamp).toISOString();
    }
  }

  function timeAgo(timestamp) {
    var minutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60000));
    if (minutes < 1) return "just now";
    if (minutes === 1) return "1 minute ago";
    if (minutes < 60) return minutes + " minutes ago";
    var hours = Math.floor(minutes / 60);
    return hours === 1 ? "1 hour ago" : hours + " hours ago";
  }

  function toast(message, type, duration) {
    if (!toastRegion) return;
    var node = document.createElement("div");
    node.className = "toast " + (type || "info");
    node.textContent = message;
    toastRegion.appendChild(node);
    window.setTimeout(function () {
      node.style.opacity = "0";
      node.style.transition = "opacity .18s ease";
      window.setTimeout(function () { node.remove(); }, 200);
    }, duration || 3600);
  }

  function quizHash(id) { return "#/quiz/" + encodeURIComponent(id); }
  function attemptHash(id) { return quizHash(id) + "/attempt"; }
  function submitHash(id) { return quizHash(id) + "/submit"; }
  function resultsHash(id) { return quizHash(id) + "/results"; }

  function go(hash) {
    if (location.hash === hash) render();
    else location.hash = hash;
  }

  function replaceHash(hash) {
    try { history.replaceState(null, "", hash); } catch (error) { location.hash = hash; return; }
    render();
  }

  /* ---------- Data normalisation and validation ---------- */
  function letterToIndex(value) {
    if (typeof value !== "string") return null;
    var match = value.trim().match(/^([A-Za-z])$/);
    return match ? match[1].toUpperCase().charCodeAt(0) - 65 : null;
  }

  function normalizeQuestion(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw;
    var question = Object.assign({}, raw);
    if (question.type === "mcq") {
      var hasCorrect = question.correct !== undefined && question.correct !== null;
      question._correctIndex = hasCorrect ? question.correct : letterToIndex(question.correctAnswer);
    }
    return question;
  }

  function normalizeQuiz(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw;
    var quiz = Object.assign({}, raw);
    quiz.questions = Array.isArray(raw.questions) ? raw.questions.map(normalizeQuestion) : [];
    quiz.passMarkPercent = typeof raw.passMarkPercent === "number" ? raw.passMarkPercent : 50;
    quiz.student = raw.student && typeof raw.student === "object"
      ? {
          name: typeof raw.student.name === "string" && raw.student.name.trim() ? raw.student.name : DEFAULT_STUDENT.name,
          username: typeof raw.student.username === "string" && raw.student.username.trim() ? raw.student.username : DEFAULT_STUDENT.username
        }
      : { name: DEFAULT_STUDENT.name, username: DEFAULT_STUDENT.username };
    quiz.attemptsAllowed = typeof raw.attemptsAllowed === "number" ? String(raw.attemptsAllowed) : raw.attemptsAllowed;
    return quiz;
  }

  function validateQuiz(quiz) {
    var problems = [];
    if (!quiz || typeof quiz !== "object" || Array.isArray(quiz)) {
      return ["The quiz must be a JSON object."];
    }
    if (typeof quiz.id !== "string" || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(quiz.id)) {
      problems.push("id must be a non-empty slug using letters, numbers, dots, dashes or underscores.");
    }
    if (typeof quiz.title !== "string" || !quiz.title.trim()) problems.push("title must be a non-empty string.");
    if (typeof quiz.course !== "string" || !quiz.course.trim()) problems.push("course must be a non-empty string.");
    if (typeof quiz.description !== "string") problems.push("description must be a string (it may be empty).");
    if (typeof quiz.instructions !== "string") problems.push("instructions must be a string (it may be empty).");
    if (!Number.isFinite(quiz.timeLimitMinutes) || quiz.timeLimitMinutes <= 0) {
      problems.push("timeLimitMinutes must be a positive number.");
    }
    if (typeof quiz.attemptsAllowed !== "string" || !quiz.attemptsAllowed.trim()) {
      problems.push("attemptsAllowed must be a non-empty string such as \"Unlimited\" or \"3\".");
    }
    if (!Number.isFinite(quiz.passMarkPercent) || quiz.passMarkPercent < 0 || quiz.passMarkPercent > 100) {
      problems.push("passMarkPercent must be a number between 0 and 100.");
    }
    if (!Array.isArray(quiz.questions) || quiz.questions.length === 0) {
      problems.push("questions must be a non-empty array.");
      return problems;
    }
    quiz.questions.forEach(function (question, index) {
      var label = "questions[" + index + "]";
      if (!question || typeof question !== "object" || Array.isArray(question)) {
        problems.push(label + " must be an object.");
        return;
      }
      if (question.type !== "mcq" && question.type !== "written") {
        problems.push(label + ".type must be \"mcq\" or \"written\".");
      }
      if (!Number.isFinite(question.points) || question.points <= 0) {
        problems.push(label + ".points must be a positive number.");
      }
      if (typeof question.stem !== "string" || !question.stem.trim()) {
        problems.push(label + ".stem must be a non-empty string.");
      }
      if (question.topic !== undefined && typeof question.topic !== "string") {
        problems.push(label + ".topic must be a string when present.");
      }
      if (question.explanation !== undefined && typeof question.explanation !== "string") {
        problems.push(label + ".explanation must be a string when present.");
      }
      if (question.type === "mcq") {
        if (!Array.isArray(question.options) || question.options.length < 2) {
          problems.push(label + ".options must contain at least two choices.");
        } else {
          question.options.forEach(function (option, optionIndex) {
            if (typeof option !== "string" || !option.trim()) {
              problems.push(label + ".options[" + optionIndex + "] must be a non-empty string.");
            }
          });
          if (!Number.isInteger(question._correctIndex) ||
              question._correctIndex < 0 || question._correctIndex >= question.options.length) {
            problems.push(label + " needs a valid correct index (or a correctAnswer letter A–Z).");
          }
        }
      }
      if (question.type === "written") {
        if (typeof question.modelAnswer !== "string" || !question.modelAnswer.trim()) {
          problems.push(label + ".modelAnswer must be a non-empty string.");
        }
        if (question.keywords !== undefined) {
          if (!Array.isArray(question.keywords) ||
              question.keywords.some(function (word) { return typeof word !== "string" || !word.trim(); })) {
            problems.push(label + ".keywords must be an array of non-empty strings when present.");
          }
        }
      }
    });
    return problems;
  }

  function builtInQuizzes() {
    return Array.isArray(window.MOCKDOWN_REGISTRY) ? window.MOCKDOWN_REGISTRY : [];
  }

  function customQuizzes() {
    var stored = readJson(LS.custom, []);
    return Array.isArray(stored) ? stored.filter(function (quiz) {
      return quiz && typeof quiz === "object" && !Array.isArray(quiz);
    }) : [];
  }

  function libraryEntries() {
    var entries = [];
    builtInQuizzes().forEach(function (raw) {
      entries.push({ quiz: normalizeQuiz(raw), custom: false });
    });
    customQuizzes().forEach(function (raw) {
      entries.push({ quiz: normalizeQuiz(raw), custom: true });
    });
    return entries;
  }

  function libraryContext() {
    var entries = libraryEntries();
    var counts = {};
    entries.forEach(function (entry) {
      var id = entry.quiz && entry.quiz.id;
      if (typeof id === "string") counts[id] = (counts[id] || 0) + 1;
    });
    entries.forEach(function (entry) {
      var id = entry.quiz && entry.quiz.id;
      var list = validateQuiz(entry.quiz);
      if (typeof id === "string" && counts[id] > 1) {
        list = list.concat("id \"" + id + "\" is used by more than one quiz.");
      }
      entry.problems = list;
    });
    return entries;
  }

  function findEntry(id) {
    var entries = libraryContext();
    return entries.find(function (entry) { return entry.quiz && entry.quiz.id === id; }) || null;
  }

  function attemptsLimit(quiz) {
    var value = String(quiz && quiz.attemptsAllowed != null ? quiz.attemptsAllowed : "").trim().toLowerCase();
    if (!value || value === "unlimited" || value === "no limit" || value === "∞") return Infinity;
    var match = value.match(/\d+/);
    return match ? Number(match[0]) : Infinity;
  }

  function attemptsLabel(quiz) {
    var value = quiz && quiz.attemptsAllowed;
    return typeof value === "string" && value.trim() ? value.trim() : "Unlimited";
  }

  function questionPoints(quiz) {
    return quiz.questions.reduce(function (sum, question) {
      return sum + (Number(question.points) || 0);
    }, 0);
  }

  /* ---------- Attempt storage ---------- */
  function sanitizeAttempt(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw) || !Number.isFinite(Number(raw.startedAt))) return null;
    var attempt = {
      id: String(raw.id || raw.startedAt),
      startedAt: Number(raw.startedAt),
      answers: {},
      selfMarks: {},
      flagged: {},
      currentIndex: Number.isInteger(raw.currentIndex) ? Math.max(0, raw.currentIndex) : 0,
      lastSavedAt: Number.isFinite(Number(raw.lastSavedAt)) ? Number(raw.lastSavedAt) : Number(raw.startedAt)
    };
    if (raw.answers && typeof raw.answers === "object") attempt.answers = raw.answers;
    if (raw.selfMarks && typeof raw.selfMarks === "object") attempt.selfMarks = raw.selfMarks;
    if (raw.flagged && typeof raw.flagged === "object") attempt.flagged = raw.flagged;
    return attempt;
  }

  function readAttempt(quizId) {
    return sanitizeAttempt(readJson(LS.attempt(quizId), null));
  }

  function persistAttempt(quizId, attempt) {
    if (!attempt) return false;
    attempt.lastSavedAt = Date.now();
    return writeJson(LS.attempt(quizId), attempt);
  }

  function removeAttempt(quizId) {
    try { localStorage.removeItem(LS.attempt(quizId)); } catch (error) { /* ignore */ }
  }

  function createAttempt(quiz) {
    var now = Date.now();
    var attempt = {
      id: String(now) + "-" + Math.random().toString(36).slice(2, 6),
      startedAt: now,
      answers: {},
      selfMarks: {},
      flagged: {},
      currentIndex: 0,
      lastSavedAt: now
    };
    persistAttempt(quiz.id, attempt);
    return attempt;
  }

  function readHistory(quizId) {
    var raw = readJson(LS.history(quizId), []);
    if (!Array.isArray(raw)) return [];
    return raw.filter(function (entry) {
      return entry && typeof entry === "object" && Number.isFinite(Number(entry.submittedAt));
    }).map(function (entry) {
      return {
        id: String(entry.id || entry.submittedAt),
        startedAt: Number(entry.startedAt) || Number(entry.submittedAt),
        submittedAt: Number(entry.submittedAt),
        answers: entry.answers && typeof entry.answers === "object" ? entry.answers : {},
        selfMarks: entry.selfMarks && typeof entry.selfMarks === "object" ? entry.selfMarks : {},
        flagged: entry.flagged && typeof entry.flagged === "object" ? entry.flagged : {},
        autoSubmitted: entry.autoSubmitted === true
      };
    });
  }

  function writeHistory(quizId, history) {
    return writeJson(LS.history(quizId), history);
  }

  function answerPresent(question, value) {
    if (!question) return false;
    if (question.type === "mcq") {
      return Number.isInteger(value) && value >= 0 &&
        Array.isArray(question.options) && value < question.options.length;
    }
    return typeof value === "string" && value.trim().length > 0;
  }

  function countAnswered(quiz, attempt) {
    return quiz.questions.reduce(function (count, question, index) {
      return count + (answerPresent(question, attempt.answers[String(index)]) ? 1 : 0);
    }, 0);
  }

  function computeScore(quiz, entry) {
    var result = {
      earned: 0, max: 0,
      mcqEarned: 0, mcqMax: 0,
      writtenEarned: 0, writtenMax: 0,
      writtenMarked: 0, writtenCount: 0,
      answered: 0
    };
    var answers = entry && entry.answers ? entry.answers : {};
    var marks = entry && entry.selfMarks ? entry.selfMarks : {};
    quiz.questions.forEach(function (question, index) {
      var points = Number(question.points) || 0;
      var key = String(index);
      var answer = answers[key];
      result.max += points;
      if (question.type === "mcq") {
        result.mcqMax += points;
        if (answerPresent(question, answer)) result.answered += 1;
        if (Number.isInteger(answer) && answer === question._correctIndex) result.mcqEarned += points;
      } else if (question.type === "written") {
        result.writtenMax += points;
        result.writtenCount += 1;
        if (answerPresent(question, answer)) result.answered += 1;
        var mark = marks[key];
        if (mark === true || mark === false) {
          result.writtenMarked += 1;
          if (mark === true) result.writtenEarned += points;
        }
      }
    });
    result.earned = result.mcqEarned + result.writtenEarned;
    result.percent = result.max > 0 ? (result.earned / result.max) * 100 : 0;
    result.passMark = Number.isFinite(Number(quiz.passMarkPercent)) ? Number(quiz.passMarkPercent) : 50;
    result.passed = result.percent >= result.passMark;
    return result;
  }

  function bestResult(quiz) {
    var best = null;
    readHistory(quiz.id).forEach(function (entry) {
      var score = computeScore(quiz, entry);
      if (!best || score.percent > best.percent) best = score;
    });
    return best;
  }

  /* ---------- Shared markup ---------- */
  function siteHeader() {
    return '<header class="app-header">' +
      '<div class="app-header-inner">' +
        '<a class="brand" href="#/" aria-label="Mockdown Browser home">' +
          '<span class="brand-mark">' + ICONS.brand + '</span>' +
          '<span class="brand-text"><span class="brand-name">Mockdown Browser</span>' +
          '<span class="brand-tagline">Mock exams, locked down.</span></span>' +
        '</a>' +
        '<nav class="header-nav" aria-label="Primary">' +
          '<a href="#/"' + (state.route && state.route.name === "library" ? ' aria-current="page"' : '') + '>Quiz library</a>' +
        '</nav>' +
      '</div>' +
    '</header>';
  }

  function breadcrumbs(items) {
    return '<ol class="breadcrumbs" aria-label="Breadcrumb">' + items.map(function (item) {
      if (item.href) return '<li><a href="' + item.href + '">' + escapeHtml(item.label) + '</a></li>';
      return '<li><span aria-current="page">' + escapeHtml(item.label) + '</span></li>';
    }).join("") + '</ol>';
  }

  function saveChipContent(kind) {
    var icon = kind === "saved" ? ICONS.check :
      kind === "saving" ? '<span class="save-spinner" aria-hidden="true"></span>' : ICONS.dash;
    var label = kind === "saved" ? "Saved" : kind === "saving" ? "Saving…" : "Not saved";
    return icon + "<span>" + label + "</span>";
  }

  function saveChipHtml(kind) {
    return '<span class="save-chip" id="save-status" role="status" aria-live="polite" data-state="' +
      kind + '">' + saveChipContent(kind) + "</span>";
  }

  function statusIcon(kind, label) {
    if (kind === "pending") {
      return '<span class="status-icon pending" role="img" aria-label="' + escapeHtml(label) + '">?</span>';
    }
    return '<span class="status-icon ' + kind + '" role="img" aria-label="' + escapeHtml(label) + '">' +
      (kind === "correct" ? ICONS.check : ICONS.cross) + "</span>";
  }

  /* ---------- Router ---------- */
  function parseRoute() {
    var raw = location.hash && location.hash.charAt(0) === "#" ? location.hash.slice(1) : "";
    var path = raw.replace(/^\/+|\/+$/g, "");
    if (!path) return { name: "library" };
    var parts = path.split("/");
    if (parts[0] !== "quiz" || !parts[1]) return { name: "notfound" };
    var id;
    try { id = decodeURIComponent(parts[1]); } catch (error) { id = parts[1]; }
    var tail = parts[2] || "";
    if (parts.length > 3) return { name: "notfound" };
    if (!tail) return { name: "before", id: id };
    if (tail === "attempt") return { name: "attempt", id: id };
    if (tail === "submit") return { name: "submit", id: id };
    if (tail === "results") return { name: "results", id: id };
    return { name: "notfound" };
  }

  function render() {
    stopTimer();
    flushPendingSave();
    document.body.classList.remove("modal-open");
    state.quiz = null;
    state.attempt = null;
    state.resultEntry = null;
    state.finishing = false;
    state.saveStatus = "notsaved";
    state.route = parseRoute();
    try {
      if (state.route.name === "library") renderLibrary();
      else if (state.route.name === "before") renderBeforeQuiz(state.route.id);
      else if (state.route.name === "attempt") renderAttempt(state.route.id, false);
      else if (state.route.name === "submit") renderAttempt(state.route.id, true);
      else if (state.route.name === "results") renderResults(state.route.id);
      else renderNotFound();
    } catch (error) {
      console.error(error);
      renderCrash(error);
      return;
    }
    window.scrollTo(0, 0);
  }

  /* ---------- Library ---------- */
  function renderLibrary() {
    document.title = "Quiz library — Mockdown Browser";
    var entries = libraryContext();
    var cards = entries.map(function (entry) {
      return quizCardHtml(entry);
    }).join("");
    var importHtml = renderImportErrors();
    var empty = entries.length === 0
      ? '<div class="empty-library"><p>No quizzes have been added yet.</p>' +
        '<button class="btn secondary" id="load-quiz-empty">Load a quiz file…</button></div>'
      : '<div class="quiz-grid">' + cards + '</div>';

    app.innerHTML = siteHeader() +
      '<main id="main" class="library-page" tabindex="-1">' +
        '<section class="library-hero" aria-labelledby="library-title">' +
          '<p class="eyebrow">Offline quiz rehearsal</p>' +
          '<h1 id="library-title">Mock exams, locked down.</h1>' +
          '<p class="lede">Rehearse Brightspace-style quizzes in a quiet, local player. ' +
            'Answers autosave, the clock keeps running, and nothing leaves this browser.</p>' +
          '<div class="hero-actions">' +
            '<button class="btn on-blue" id="load-quiz">Load a quiz file…</button>' +
            '<span class="drop-hint">…or drop a <strong>.json</strong> file anywhere on this window.</span>' +
          '</div>' +
        '</section>' +
        importHtml +
        '<div class="section-head"><h2>Available quizzes</h2><span>' +
          entries.length + " " + plural(entries.length, "quiz", "quizzes") + '</span></div>' +
        empty +
      '</main>';

    var loadButton = $("load-quiz");
    if (loadButton) loadButton.addEventListener("click", openFilePicker);
    var emptyLoadButton = $("load-quiz-empty");
    if (emptyLoadButton) emptyLoadButton.addEventListener("click", openFilePicker);
    var dismiss = $("dismiss-import-errors");
    if (dismiss) dismiss.addEventListener("click", function () {
      state.importErrors = [];
      renderLibrary();
    });
    app.querySelectorAll("[data-remove-quiz]").forEach(function (button) {
      button.addEventListener("click", function () { removeCustomQuiz(button.getAttribute("data-remove-quiz")); });
    });
  }

  function quizCardHtml(entry) {
    var quiz = entry.quiz;
    var problems = entry.problems || [];
    var id = quiz && quiz.id;
    var title = quiz && typeof quiz.title === "string" ? quiz.title : "Untitled quiz";
    var course = quiz && typeof quiz.course === "string" ? quiz.course : "Uncategorised";
    var description = quiz && typeof quiz.description === "string" ? quiz.description : "";
    var questionCount = quiz && Array.isArray(quiz.questions) ? quiz.questions.length : 0;
    var points = quiz && Array.isArray(quiz.questions) ? questionPoints(quiz) : 0;
    var time = quiz && Number.isFinite(quiz.timeLimitMinutes) ? quiz.timeLimitMinutes + " min" : "— min";
    var best = problems.length ? null : bestResult(quiz);
    var bestHtml = best
      ? '<span class="best-score">Best: ' + formatPoints(best.earned) + " / " + formatPoints(best.max) +
        " (" + Math.round(best.percent) + "%)</span>"
      : '<span class="best-score none">Not attempted yet</span>';
    var remove = entry.custom && typeof id === "string"
      ? '<button class="card-remove" type="button" data-remove-quiz="' + escapeHtml(id) + '" aria-label="Remove ' +
        escapeHtml(title) + ' from the library" title="Remove from library">×</button>'
      : '<span class="pill blue">' + (problems.length ? "Needs fixing" : "Built in") + '</span>';

    var openLink = problems.length || typeof id !== "string"
      ? ""
      : '<a class="btn secondary" href="' + quizHash(id) + '">Open quiz</a>';
    var cardProblems = problems.length
      ? '<ul class="card-problems">' + problems.slice(0, 4).map(function (problem) {
          return "<li>" + escapeHtml(problem) + "</li>";
        }).join("") + (problems.length > 4 ? "<li>…and " + (problems.length - 4) + " more.</li>" : "") + "</ul>"
      : '<p class="card-desc">' + escapeHtml(description) + '</p>';

    return '<article class="quiz-card' + (problems.length ? " invalid" : "") + '">' +
      '<div class="card-top"><span class="pill">' + escapeHtml(time) + '</span>' + remove + '</div>' +
      '<p class="card-course">' + escapeHtml(course) + '</p>' +
      '<h3>' + (openLink ? '<a href="' + quizHash(id) + '">' + escapeHtml(title) + '</a>' : escapeHtml(title)) + '</h3>' +
      cardProblems +
      '<div class="card-meta">' +
        '<span class="pill">' + questionCount + " " + plural(questionCount, "question", "questions") + '</span>' +
        '<span class="pill">' + formatPoints(points) + " points</span>" +
        '<span class="pill">' + escapeHtml(attemptsLabel(quiz)) + " " +
          plural(attemptsLimit(quiz), "attempt", "attempts") + '</span>' +
      '</div>' +
      '<div class="card-footer">' + openLink + bestHtml + '</div>' +
    '</article>';
  }

  function renderImportErrors() {
    if (!state.importErrors.length) return "";
    return '<section class="import-errors" id="import-errors" role="alert" aria-labelledby="import-title">' +
      '<h2 id="import-title">Could not add ' + state.importErrors.length + " " +
        plural(state.importErrors.length, "file", "files") + '</h2>' +
      '<ul>' + state.importErrors.map(function (item) {
        return "<li><strong>" + escapeHtml(item.name) + "</strong><ul>" +
          item.problems.map(function (problem) { return "<li>" + escapeHtml(problem) + "</li>"; }).join("") +
          "</ul></li>";
      }).join("") + '</ul>' +
      '<button class="btn secondary" type="button" id="dismiss-import-errors">Dismiss</button>' +
    '</section>';
  }

  function removeCustomQuiz(id) {
    var custom = customQuizzes();
    var found = custom.find(function (quiz) { return quiz && quiz.id === id; });
    if (!found) return;
    writeJson(LS.custom, custom.filter(function (quiz) { return !quiz || quiz.id !== id; }));
    removeAttempt(id);
    try { localStorage.removeItem(LS.history(id)); } catch (error) { /* ignore */ }
    toast("Removed “" + (found.title || id) + "” from your library.");
    renderLibrary();
  }

  /* ---------- File import ---------- */
  function openFilePicker() {
    if (fileInput) fileInput.click();
  }

  function readFileText(file) {
    return new Promise(function (resolve) {
      var reader = new FileReader();
      reader.onload = function () { resolve({ ok: true, text: String(reader.result || "") }); };
      reader.onerror = function () { resolve({ ok: false, error: "The file could not be read." }); };
      reader.readAsText(file);
    });
  }

  function handleFiles(fileList) {
    var files = Array.prototype.slice.call(fileList || []);
    if (!files.length) return;
    var pending = files.map(function (file) {
      return readFileText(file).then(function (read) {
        if (!read.ok) return { name: file.name, quizzes: [], problems: [read.error] };
        try {
          var parsed = JSON.parse(read.text);
          var list = Array.isArray(parsed) ? parsed : [parsed];
          return { name: file.name, quizzes: list.map(normalizeQuiz), problems: [] };
        } catch (error) {
          return { name: file.name, quizzes: [], problems: ["Invalid JSON: " + error.message] };
        }
      });
    });

    Promise.all(pending).then(function (results) {
      var existing = libraryEntries().map(function (entry) { return entry.quiz && entry.quiz.id; });
      var custom = customQuizzes();
      var added = [];
      var failures = [];

      results.forEach(function (result) {
        var fileFailures = [];
        if (result.problems.length) {
          fileFailures = fileFailures.concat(result.problems);
        }
        result.quizzes.forEach(function (quiz, index) {
          var label = result.quizzes.length > 1 ? "Quiz " + (index + 1) + ": " : "";
          var problems = validateQuiz(quiz);
          if (!problems.length && quiz && typeof quiz.id === "string") {
            if (existing.indexOf(quiz.id) !== -1 || custom.some(function (item) { return item.id === quiz.id; })) {
              problems.push("A quiz with id \"" + quiz.id + "\" is already in the library.");
            }
          }
          if (problems.length) {
            fileFailures = fileFailures.concat(problems.map(function (problem) { return label + problem; }));
          } else {
            custom.push(quiz);
            existing.push(quiz.id);
            added.push(quiz.title || quiz.id);
          }
        });
        if (fileFailures.length) failures.push({ name: result.name, problems: fileFailures });
      });

      if (added.length) writeJson(LS.custom, custom);
      state.importErrors = failures;
      if (added.length) {
        toast("Added " + added.length + " " + plural(added.length, "quiz", "quizzes") + " to your library.", "success");
      }
      if (failures.length) {
        toast("Some quiz files could not be added — see the report in the library.", "error", 5200);
      }
      flushPendingSave();
      if (state.route && state.route.name === "library") renderLibrary();
      else go("#/");
    });
  }

  /* ---------- Before quiz ---------- */
  function renderBeforeQuiz(id) {
    var entry = findEntry(id);
    if (!entry) return renderNotFound();
    var quiz = entry.quiz;
    var problems = entry.problems || validateQuiz(quiz);
    if (problems.length) return renderInvalidQuiz(quiz, problems);

    document.title = "Summary - " + quiz.title + " — Mockdown Browser";
    var history = readHistory(quiz.id);
    var active = readAttempt(quiz.id);
    var limit = attemptsLimit(quiz);
    var canStart = history.length < limit;
    var student = quiz.student || DEFAULT_STUDENT;
    var description = quiz.description ? renderMarkdown(quiz.description) : '<p class="review-note">No description supplied.</p>';
    var instructions = quiz.instructions ? renderMarkdown(quiz.instructions) : '<span class="review-note">No instructions supplied.</span>';
    var startControls = "";

    if (active) {
      startControls = '<a class="btn primary" href="' + attemptHash(quiz.id) + '">Resume attempt</a>' +
        '<span class="action-note">Attempt in progress · started ' + escapeHtml(timeAgo(active.startedAt)) +
        '. The timer keeps running.</span>';
    } else if (canStart) {
      startControls = '<button class="btn primary" id="start-quiz" type="button">Start Quiz!</button>' +
        '<span class="action-note">This paper has <strong>' + quiz.questions.length + " " +
        plural(quiz.questions.length, "question", "questions") + '</strong> and is worth <strong>' +
        formatPoints(questionPoints(quiz)) + ' points</strong>.</span>';
    } else {
      startControls = '<span class="pill">No attempts remaining</span>' +
        '<span class="action-note">You have used all ' + limit + " allowed " + plural(limit, "attempt", "attempts") + '.</span>';
    }

    if (history.length) {
      startControls += '<a class="result-link" href="' + resultsHash(quiz.id) + '">View last result</a>';
    }
    if (active && history.length && canStart) {
      startControls += '<span class="action-note">Completed attempts: <strong>' + history.length + '</strong>.</span>';
    }

    app.innerHTML = siteHeader() +
      '<main id="main" class="pre-quiz" tabindex="-1">' +
        breadcrumbs([{ label: "Quiz List", href: "#/" }, { label: "Summary" }]) +
        '<h1>Summary - ' + escapeHtml(quiz.title) + '</h1>' +
        '<h2>Description</h2>' +
        '<div class="prose">' + description + '</div>' +
        '<h2>Quiz Details</h2>' +
        '<table class="details-table"><tbody>' +
          '<tr><th scope="row">Current User</th><td><span class="student-line">' + escapeHtml(student.name) +
            '</span><span class="student-username">(username: ' + escapeHtml(student.username) + ')</span></td></tr>' +
          '<tr><th scope="row">Time Limit</th><td>' + quiz.timeLimitMinutes + " minutes</td></tr>" +
          '<tr><th scope="row">Attempts</th><td>Allowed - ' + escapeHtml(attemptsLabel(quiz)) +
            ', Completed - ' + history.length + '</td></tr>' +
          '<tr><th scope="row">Instructions</th><td>' + instructions + '</td></tr>' +
        '</tbody></table>' +
        '<div class="pre-quiz-actions">' + startControls + '</div>' +
      '</main>';

    var start = $("start-quiz");
    if (start) start.addEventListener("click", function () {
      var existing = readAttempt(quiz.id);
      var attempts = readHistory(quiz.id);
      if (existing) {
        go(attemptHash(quiz.id));
        return;
      }
      if (attempts.length >= attemptsLimit(quiz)) {
        toast("No attempts left for this quiz.", "error");
        return;
      }
      createAttempt(quiz);
      go(attemptHash(quiz.id));
    });
  }

  function renderInvalidQuiz(quiz, problems) {
    document.title = "Fix this quiz — Mockdown Browser";
    var title = quiz && typeof quiz.title === "string" ? quiz.title : "Untitled quiz";
    app.innerHTML = siteHeader() +
      '<main id="main" class="error-page" tabindex="-1">' +
        breadcrumbs([{ label: "Quiz List", href: "#/" }, { label: "Validation" }]) +
        '<h1>This quiz cannot be opened yet</h1>' +
        '<p><strong>' + escapeHtml(title) + '</strong> has ' + problems.length + " " +
          plural(problems.length, "problem", "problems") + ' that need fixing:</p>' +
        '<ul class="problem-list">' + problems.map(function (problem) {
          return "<li>" + escapeHtml(problem) + "</li>";
        }).join("") + '</ul>' +
        '<p style="margin-top:24px"><a class="btn secondary" href="#/">Back to quiz list</a></p>' +
      '</main>';
  }

  function renderNotFound() {
    document.title = "Page not found — Mockdown Browser";
    app.innerHTML = siteHeader() +
      '<main id="main" class="error-page" tabindex="-1">' +
        '<h1>Page not found</h1>' +
        '<p>That route does not exist. It may have been mistyped, or the quiz may have been removed.</p>' +
        '<p><a class="btn primary" href="#/">Back to quiz list</a></p>' +
      '</main>';
  }

  function renderCrash(error) {
    document.title = "Something went wrong — Mockdown Browser";
    app.innerHTML = siteHeader() +
      '<main id="main" class="error-page" tabindex="-1">' +
        '<h1>Something went wrong</h1>' +
        '<p>The page hit an unexpected error. Your saved answers are still in this browser.</p>' +
        '<pre style="overflow:auto;padding:12px;background:#f8f8f8;border:1px solid #e7e7e7;border-radius:6px">' +
          escapeHtml(error && error.message ? error.message : String(error)) + '</pre>' +
        '<p><a class="btn primary" href="#/">Back to quiz list</a></p>' +
      '</main>';
  }

  /* ---------- During quiz ---------- */
  function renderAttempt(id, modal) {
    var entry = findEntry(id);
    if (!entry) return renderNotFound();
    var quiz = entry.quiz;
    var problems = entry.problems || validateQuiz(quiz);
    if (problems.length) return renderInvalidQuiz(quiz, problems);

    var attempt = readAttempt(quiz.id);
    if (!attempt) {
      var history = readHistory(quiz.id);
      if (history.length >= attemptsLimit(quiz)) {
        toast("No attempts left for this quiz.", "error");
        return replaceHash(quizHash(quiz.id));
      }
      attempt = createAttempt(quiz);
    }
    attempt.currentIndex = Math.max(0, Math.min(attempt.currentIndex || 0, quiz.questions.length - 1));
    state.quiz = quiz;
    state.attempt = attempt;
    state.infoOpen = window.matchMedia("(min-width: 1121px)").matches;
    document.title = quiz.title + " — Mockdown Browser";
    renderAttemptView(modal);
  }

  function renderAttemptView(modal) {
    var quiz = state.quiz;
    var attempt = state.attempt;
    var infoClasses = "attempt-layout" + (state.infoOpen ? "" : " is-info-closed");
    var modalHtml = modal ? submitDialogHtml(quiz, attempt) : "";

    app.innerHTML = '<div class="attempt-page">' +
      '<div id="attempt-underlay"' + (modal ? ' inert aria-hidden="true"' : '') + '>' +
        '<header class="quiz-topbar">' +
          '<h1 class="quiz-topbar-title" title="' + escapeHtml(quiz.title) + '">' + escapeHtml(quiz.title) + '</h1>' +
          '<div class="quiz-topbar-tools">' +
            timerHtml(quiz) +
            '<button class="icon-btn" type="button" id="info-toggle" aria-expanded="' + (state.infoOpen ? "true" : "false") +
              '" aria-controls="quiz-info" aria-label="' + (state.infoOpen ? "Hide quiz info" : "Show quiz info") +
              '" title="Quiz info">' + ICONS.info + '</button>' +
            '<a class="icon-btn" href="' + quizHash(quiz.id) + '" aria-label="Close this quiz" ' +
              'title="Close quiz — answers are saved">' + ICONS.close + '</a>' +
          '</div>' +
        '</header>' +
        '<div class="' + infoClasses + '" id="attempt-layout">' +
          '<main id="main" class="attempt-main" tabindex="-1">' +
            '<div class="question-region" id="question-region"></div>' +
            '<div class="attempt-progress">' +
              '<div class="progress-labels"><span id="progress-label"></span><span id="progress-count"></span></div>' +
              '<div class="progress-track" role="progressbar" aria-label="Questions answered" aria-valuemin="0" ' +
                'aria-valuemax="' + quiz.questions.length + '" aria-valuenow="0" id="progress-track">' +
                '<div class="progress-fill" id="progress-fill"></div></div>' +
            '</div>' +
            '<div class="attempt-actions">' +
              '<button class="btn secondary" type="button" id="save-btn">Save</button>' +
              '<span class="actions-spacer"></span>' +
              '<button class="btn secondary" type="button" id="prev-btn">Previous</button>' +
              '<button class="btn primary" type="button" id="next-btn">Next</button>' +
              '<button class="btn primary" type="button" id="submit-btn" hidden>Go to Submit Quiz</button>' +
            '</div>' +
          '</main>' +
          infoPanelHtml(quiz, attempt) +
          '<div class="drawer-scrim" id="drawer-scrim"></div>' +
        '</div>' +
      '</div>' + modalHtml +
      '<p class="sr-only" id="timer-live" aria-live="assertive"></p>' +
      '<p class="sr-only" id="question-live" aria-live="polite"></p>' +
    '</div>';

    bindAttempt();
    renderQuestionInto();
    updateChrome();
    startTimer(quiz, attempt);
    if (modal) setupSubmitDialog();
  }

  function timerHtml(quiz) {
    var circumference = (2 * Math.PI * 10).toFixed(3);
    return '<div class="quiz-timer" id="quiz-timer" role="timer" aria-live="off" ' +
      'aria-label="' + quiz.timeLimitMinutes + ' minute time limit">' +
      '<svg class="timer-ring" viewBox="0 0 24 24" aria-hidden="true">' +
        '<circle class="ring-track" cx="12" cy="12" r="10"></circle>' +
        '<circle class="ring-fill" id="timer-ring-fill" cx="12" cy="12" r="10" ' +
          'stroke-dasharray="' + circumference + '" stroke-dashoffset="0"></circle>' +
      '</svg>' +
      '<span class="timer-text" id="timer-text">' + quiz.timeLimitMinutes + ':00</span>' +
      '<span class="timer-label">remaining</span>' +
    '</div>';
  }

  function infoPanelHtml(quiz, attempt) {
    var answered = countAnswered(quiz, attempt);
    return '<aside class="quiz-info" id="quiz-info" aria-label="Quiz information">' +
      '<div class="quiz-info-head"><h2>Quiz Info</h2>' +
        '<button class="icon-btn info-close" type="button" id="info-close" aria-label="Close quiz info">' +
          ICONS.close + '</button></div>' +
      '<h3>Question Navigation</h3>' +
      '<p class="page-label"><strong>Page 1:</strong></p>' +
      '<div class="question-nav" id="question-nav" aria-label="Question navigation">' +
        navButtonsHtml(quiz, attempt) + '</div>' +
      '<h3>Quiz Information</h3>' +
      '<dl class="info-list">' +
        '<div><dt>Time limit</dt><dd>' + quiz.timeLimitMinutes + ' minutes</dd></div>' +
        '<div><dt>Questions answered</dt><dd id="info-answered">' + answered + " of " + quiz.questions.length + '</dd></div>' +
        '<div><dt>Points</dt><dd>' + formatPoints(questionPoints(quiz)) + ' total</dd></div>' +
        '<div><dt>Attempt</dt><dd>' + (readHistory(quiz.id).length + 1) + '</dd></div>' +
      '</dl>' +
    '</aside>';
  }

  function navButtonsHtml(quiz, attempt) {
    return quiz.questions.map(function (question, index) {
      var answered = answerPresent(question, attempt.answers[String(index)]);
      var flagged = attempt.flagged[String(index)] === true;
      var current = index === attempt.currentIndex;
      return '<button class="qnav' + (answered ? " is-answered" : "") + (flagged ? " is-flagged" : "") +
        (current ? " is-current" : "") + '" type="button" data-jump="' + index + '"' +
        (current ? ' aria-current="step"' : "") +
        ' aria-label="Question ' + (index + 1) + (answered ? ", answered" : ", unanswered") +
        (flagged ? ", flagged" : "") + (current ? ", current" : "") + '">' + (index + 1) + '</button>';
    }).join("");
  }

  function questionHtml(quiz, attempt, index) {
    var question = quiz.questions[index];
    var answer = attempt.answers[String(index)];
    var answered = answerPresent(question, answer);
    var flagged = attempt.flagged[String(index)] === true;
    var kind = state.saveStatus === "saving" ? "saving" : answered ? "saved" : "notsaved";
    var points = formatPoints(question.points) + " " + plural(Number(question.points), "point", "points");
    var topic = typeof question.topic === "string" && question.topic.trim()
      ? '<span class="topic-chip">' + escapeHtml(question.topic) + '</span>' : '';
    var body = "";

    if (question.type === "mcq") {
      body = '<fieldset class="option-list"><legend class="sr-only">Question ' + (index + 1) + ' options</legend>' +
        question.options.map(function (option, optionIndex) {
          var checked = Number.isInteger(answer) && answer === optionIndex;
          return '<label class="option' + (checked ? " is-selected" : "") + '">' +
            '<input type="radio" name="q-' + escapeHtml(attempt.id) + '-' + index + '" value="' + optionIndex + '"' +
              (checked ? " checked" : "") + ' data-option-index="' + optionIndex + '">' +
            '<span class="option-text">' + renderMarkdown(option) + '</span>' +
          '</label>';
        }).join("") + '</fieldset>';
    } else {
      var value = typeof answer === "string" ? answer : "";
      var words = value.trim() ? value.trim().split(/\s+/).length : 0;
      body = '<div class="written-wrap">' +
        '<label class="sr-only" for="written-' + index + '">Your answer to question ' + (index + 1) + '</label>' +
        '<textarea id="written-' + index + '" rows="7" data-written="1" ' +
          'aria-describedby="written-hint-' + index + '" placeholder="Type your answer here…">' +
          escapeHtml(value) + '</textarea>' +
        '<p class="written-hint" id="written-hint-' + index + '">' +
          '<span>Autosaves as you type · <span id="word-count">' + words + '</span> words</span>' +
          '<span>Self-marked after submission</span></p>' +
      '</div>';
    }

    return '<fieldset class="question-fieldset" data-question-index="' + index + '">' +
      '<legend class="sr-only">Question ' + (index + 1) + '</legend>' +
      '<div class="question-head">' +
        '<h2 class="question-title" id="question-title">Question ' + (index + 1) +
          ' <span class="points">(' + points + ')</span>' + topic + '</h2>' +
        saveChipHtml(kind) +
        '<button class="flag-btn' + (flagged ? " is-flagged" : "") + '" type="button" id="flag-btn" ' +
          'aria-pressed="' + (flagged ? "true" : "false") + '" aria-label="' +
          (flagged ? "Remove flag from question " : "Flag question ") + (index + 1) + '" title="' +
          (flagged ? "Remove flag" : "Flag for review") + '">' + ICONS.bookmark + '</button>' +
      '</div>' +
      '<div class="question-stem">' + renderMarkdown(question.stem) + '</div>' +
      body +
    '</fieldset>';
  }

  function renderQuestionInto() {
    var quiz = state.quiz;
    var attempt = state.attempt;
    if (!quiz || !attempt) return;
    var index = Math.max(0, Math.min(attempt.currentIndex, quiz.questions.length - 1));
    attempt.currentIndex = index;
    var question = quiz.questions[index];
    state.saveStatus = answerPresent(question, attempt.answers[String(index)]) ? "saved" : "notsaved";
    var region = $("question-region");
    if (!region) return;
    region.innerHTML = questionHtml(quiz, attempt, index);
    var live = $("question-live");
    if (live) live.textContent = "Question " + (index + 1) + " of " + quiz.questions.length;
  }

  function bindAttempt() {
    var quiz = state.quiz;
    var attempt = state.attempt;
    var region = $("question-region");

    region.addEventListener("change", function (event) {
      var input = event.target.closest("input[type=radio][data-option-index]");
      if (!input) return;
      var index = Number(input.getAttribute("data-option-index"));
      attempt.answers[String(attempt.currentIndex)] = index;
      region.querySelectorAll(".option").forEach(function (label) {
        label.classList.toggle("is-selected", label.contains(input));
      });
      markDirty();
      updateChrome();
    });

    region.addEventListener("input", function (event) {
      var textarea = event.target.closest("textarea[data-written]");
      if (!textarea) return;
      attempt.answers[String(attempt.currentIndex)] = textarea.value;
      var count = $("word-count");
      if (count) count.textContent = String(textarea.value.trim() ? textarea.value.trim().split(/\s+/).length : 0);
      markDirty();
      updateChrome();
    });

    region.addEventListener("click", function (event) {
      var flag = event.target.closest("#flag-btn");
      if (!flag) return;
      var key = String(attempt.currentIndex);
      if (attempt.flagged[key]) delete attempt.flagged[key];
      else attempt.flagged[key] = true;
      var on = attempt.flagged[key] === true;
      flag.classList.toggle("is-flagged", on);
      flag.setAttribute("aria-pressed", on ? "true" : "false");
      flag.setAttribute("aria-label", (on ? "Remove flag from question " : "Flag question ") + (attempt.currentIndex + 1));
      flag.title = on ? "Remove flag" : "Flag for review";
      persistAttempt(quiz.id, attempt);
      updateChrome();
    });

    $("prev-btn").addEventListener("click", function () { jumpTo(attempt.currentIndex - 1); });
    $("next-btn").addEventListener("click", function () { jumpTo(attempt.currentIndex + 1); });
    $("submit-btn").addEventListener("click", function () {
      saveNow(false);
      go(submitHash(quiz.id));
    });
    $("save-btn").addEventListener("click", function () { saveNow(true); });

    $("info-toggle").addEventListener("click", toggleInfo);
    var infoClose = $("info-close");
    if (infoClose) infoClose.addEventListener("click", toggleInfo);
    $("drawer-scrim").addEventListener("click", closeInfo);

    $("question-nav").addEventListener("click", function (event) {
      var button = event.target.closest("[data-jump]");
      if (!button) return;
      jumpTo(Number(button.getAttribute("data-jump")));
    });
  }

  function jumpTo(index) {
    var quiz = state.quiz;
    var attempt = state.attempt;
    if (!quiz || !attempt) return;
    if (index < 0 || index >= quiz.questions.length) return;
    saveNow(false);
    attempt.currentIndex = index;
    persistAttempt(quiz.id, attempt);
    renderQuestionInto();
    updateChrome();
    if (window.matchMedia("(max-width: 1120px)").matches) closeInfo();
    window.scrollTo(0, 0);
    var heading = $("question-title");
    if (heading) { heading.tabIndex = -1; heading.focus({ preventScroll: true }); }
  }

  function markDirty() {
    state.saveStatus = "saving";
    updateSaveChip("saving");
    if (state.saveTimer) window.clearTimeout(state.saveTimer);
    state.saveTimer = window.setTimeout(function () {
      state.saveTimer = null;
      saveNow(false);
    }, SAVE_DELAY);
  }

  function saveNow(announce) {
    if (state.saveTimer) {
      window.clearTimeout(state.saveTimer);
      state.saveTimer = null;
    }
    if (!state.quiz || !state.attempt) return;
    var ok = persistAttempt(state.quiz.id, state.attempt);
    state.saveStatus = ok ? "saved" : "notsaved";
    updateSaveChip(state.saveStatus);
    if (announce) {
      if (ok) toast("All answers saved.", "success", 1800);
      else toast("Could not save to this browser. Storage may be full or blocked.", "error", 5200);
    }
  }

  function flushPendingSave() {
    if (state.saveTimer) {
      window.clearTimeout(state.saveTimer);
      state.saveTimer = null;
    }
    if (state.quiz && state.attempt) persistAttempt(state.quiz.id, state.attempt);
  }

  function updateSaveChip(kind) {
    var chip = $("save-status");
    if (!chip) return;
    chip.dataset.state = kind;
    chip.innerHTML = saveChipContent(kind);
  }

  function updateChrome() {
    var quiz = state.quiz;
    var attempt = state.attempt;
    if (!quiz || !attempt) return;
    var index = attempt.currentIndex;
    var total = quiz.questions.length;
    var answered = countAnswered(quiz, attempt);
    var percent = total ? Math.round((answered / total) * 100) : 0;

    var progressLabel = $("progress-label");
    if (progressLabel) progressLabel.innerHTML = "<strong>Question " + (index + 1) + " of " + total + "</strong>";
    var progressCount = $("progress-count");
    if (progressCount) progressCount.textContent = answered + " of " + total + " answered";
    var fill = $("progress-fill");
    if (fill) fill.style.width = percent + "%";
    var track = $("progress-track");
    if (track) track.setAttribute("aria-valuenow", String(answered));

    var prev = $("prev-btn");
    if (prev) prev.disabled = index === 0;
    var next = $("next-btn");
    if (next) next.hidden = index === total - 1;
    var submit = $("submit-btn");
    if (submit) submit.hidden = index !== total - 1;

    var nav = $("question-nav");
    if (nav) {
      nav.querySelectorAll(".qnav").forEach(function (button) {
        var i = Number(button.getAttribute("data-jump"));
        var question = quiz.questions[i];
        var isAnswered = answerPresent(question, attempt.answers[String(i)]);
        var flagged = attempt.flagged[String(i)] === true;
        var isCurrent = i === index;
        button.classList.toggle("is-answered", isAnswered);
        button.classList.toggle("is-flagged", flagged);
        button.classList.toggle("is-current", isCurrent);
        if (isCurrent) button.setAttribute("aria-current", "step");
        else button.removeAttribute("aria-current");
        button.setAttribute("aria-label", "Question " + (i + 1) +
          (isAnswered ? ", answered" : ", unanswered") + (flagged ? ", flagged" : "") +
          (isCurrent ? ", current" : ""));
      });
    }
    var infoAnswered = $("info-answered");
    if (infoAnswered) infoAnswered.textContent = answered + " of " + total;
  }

  function toggleInfo() {
    var layout = $("attempt-layout");
    var button = $("info-toggle");
    if (!layout || !button) return;
    var mobile = window.matchMedia("(max-width: 1120px)").matches;
    if (mobile) {
      var open = !layout.classList.contains("is-drawer-open");
      layout.classList.toggle("is-drawer-open", open);
      layout.classList.toggle("is-info-closed", !open);
      state.infoOpen = open;
      button.setAttribute("aria-expanded", open ? "true" : "false");
      button.setAttribute("aria-label", open ? "Hide quiz info" : "Show quiz info");
      if (open) {
        var close = $("info-close");
        if (close) window.setTimeout(function () { close.focus(); }, 30);
      }
    } else {
      var closed = layout.classList.toggle("is-info-closed");
      layout.classList.remove("is-drawer-open");
      state.infoOpen = !closed;
      button.setAttribute("aria-expanded", closed ? "false" : "true");
      button.setAttribute("aria-label", closed ? "Show quiz info" : "Hide quiz info");
    }
  }

  function closeInfo() {
    var layout = $("attempt-layout");
    var button = $("info-toggle");
    if (!layout) return;
    layout.classList.remove("is-drawer-open");
    if (window.matchMedia("(max-width: 1120px)").matches) layout.classList.add("is-info-closed");
    state.infoOpen = false;
    if (button) {
      button.setAttribute("aria-expanded", "false");
      button.setAttribute("aria-label", "Show quiz info");
      button.focus();
    }
  }

  function syncInfoLayout() {
    var layout = $("attempt-layout");
    if (!layout) return;
    var mobile = window.matchMedia("(max-width: 1120px)").matches;
    if (mobile && state.infoOpen) {
      layout.classList.add("is-drawer-open");
      layout.classList.remove("is-info-closed");
    } else if (mobile) {
      layout.classList.remove("is-drawer-open");
      layout.classList.add("is-info-closed");
    } else {
      layout.classList.remove("is-drawer-open");
      layout.classList.toggle("is-info-closed", !state.infoOpen);
    }
  }

  /* ---------- Timer ---------- */
  function startTimer(quiz, attempt) {
    stopTimer();
    var total = quiz.timeLimitMinutes * 60 * 1000;
    state.timer = {
      total: total,
      deadline: attempt.startedAt + total,
      warnedFive: false,
      warnedOne: false
    };
    tickTimer();
    state.timerHandle = window.setInterval(tickTimer, 250);
  }

  function stopTimer() {
    if (state.timerHandle) {
      window.clearInterval(state.timerHandle);
      state.timerHandle = null;
    }
    state.timer = null;
  }

  function tickTimer() {
    if (!state.timer || !state.quiz || !state.attempt) return;
    var timer = state.timer;
    var remaining = Math.max(0, Math.min(timer.total, timer.deadline - Date.now()));
    var text = $("timer-text");
    var timerNode = $("quiz-timer");
    var ring = $("timer-ring-fill");
    var live = $("timer-live");
    if (!text || !timerNode) {
      stopTimer();
      return;
    }
    var seconds = Math.ceil(remaining / 1000);
    var minutes = Math.floor(seconds / 60);
    var secs = seconds % 60;
    text.textContent = String(minutes).padStart(2, "0") + ":" + String(secs).padStart(2, "0");
    timerNode.classList.toggle("is-warning", remaining <= 300000 && remaining > 60000);
    timerNode.classList.toggle("is-danger", remaining <= 60000);
    if (ring) {
      var circumference = 2 * Math.PI * 10;
      ring.setAttribute("stroke-dashoffset", String((circumference * (1 - remaining / timer.total)).toFixed(2)));
    }
    if (!timer.warnedFive && remaining <= 300000 && remaining > 0) {
      timer.warnedFive = true;
      if (live) live.textContent = "5 minutes remaining.";
    }
    if (!timer.warnedOne && remaining <= 60000 && remaining > 0) {
      timer.warnedOne = true;
      if (live) live.textContent = "1 minute remaining.";
    }
    if (remaining <= 0 && !state.finishing) {
      if (live) live.textContent = "Time is up. Submitting your quiz.";
      submitCurrentAttempt(true);
    }
  }

  /* ---------- Submit dialog / submission ---------- */
  function submitDialogHtml(quiz, attempt) {
    var answered = countAnswered(quiz, attempt);
    var total = quiz.questions.length;
    var flagged = Object.keys(attempt.flagged).filter(function (key) {
      return attempt.flagged[key] === true && quiz.questions[Number(key)];
    }).length;
    return '<div class="modal-backdrop" id="submit-backdrop">' +
      '<section class="submit-dialog" id="submit-dialog" role="dialog" aria-modal="true" ' +
        'aria-labelledby="submit-title" aria-describedby="submit-desc" tabindex="-1">' +
        '<h2 id="submit-title">Submit Quiz?</h2>' +
        '<div id="submit-desc">' +
          '<p>You have answered <strong id="submit-answered">' + answered + '</strong> of <strong>' + total + '</strong> questions.</p>' +
          (answered < total ? '<p>Unanswered questions will be marked as incomplete.</p>' : "") +
          (flagged ? '<p>You have flagged <strong>' + flagged + '</strong> ' +
            plural(flagged, "question", "questions") + ' for review.</p>' : "") +
          '<p class="dialog-note">You can cancel and keep reviewing. The timer continues while this dialog is open.</p>' +
        '</div>' +
        '<div class="dialog-summary">' +
          '<span class="pill blue">' + answered + ' answered</span>' +
          '<span class="pill">' + Math.max(0, total - answered) + ' unanswered</span>' +
          (flagged ? '<span class="pill">' + flagged + ' flagged</span>' : "") +
        '</div>' +
        '<div class="modal-actions">' +
          '<button class="btn secondary" type="button" id="cancel-submit">Cancel</button>' +
          '<button class="btn primary" type="button" id="confirm-submit">Submit Quiz</button>' +
        '</div>' +
      '</section>' +
    '</div>';
  }

  function setupSubmitDialog() {
    document.body.classList.add("modal-open");
    var dialog = $("submit-dialog");
    if (!dialog) return;
    var confirm = $("confirm-submit");
    var cancel = $("cancel-submit");
    var focusables = [cancel, confirm];
    dialog.focus();
    dialog.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        go(attemptHash(state.quiz.id));
        return;
      }
      if (event.key === "Enter") {
        event.preventDefault();
        event.stopPropagation();
        submitCurrentAttempt(false);
        return;
      }
      if (event.key !== "Tab") return;
      var active = document.activeElement;
      var current = focusables.indexOf(active);
      if (current === -1) {
        event.preventDefault();
        focusables[event.shiftKey ? focusables.length - 1 : 0].focus();
      } else if (!event.shiftKey && current === focusables.length - 1) {
        event.preventDefault();
        focusables[0].focus();
      } else if (event.shiftKey && current === 0) {
        event.preventDefault();
        focusables[focusables.length - 1].focus();
      }
    });
    cancel.addEventListener("click", function () { go(attemptHash(state.quiz.id)); });
    confirm.addEventListener("click", function () { submitCurrentAttempt(false); });
  }

  function submitCurrentAttempt(auto) {
    if (state.finishing || !state.quiz || !state.attempt) return;
    state.finishing = true;
    var quiz = state.quiz;
    var attempt = state.attempt;
    saveNow(false);
    var entry = {
      id: attempt.id,
      startedAt: attempt.startedAt,
      submittedAt: Date.now(),
      answers: clone(attempt.answers),
      selfMarks: clone(attempt.selfMarks),
      flagged: clone(attempt.flagged),
      autoSubmitted: auto === true
    };
    var history = readHistory(quiz.id);
    history.push(entry);
    if (!writeHistory(quiz.id, history)) {
      state.finishing = false;
      toast("Could not save the result. Storage may be full or blocked.", "error", 5200);
      return;
    }
    try { localStorage.removeItem(LS.attempt(quiz.id)); } catch (error) { /* ignore */ }
    state.attempt = null;
    stopTimer();
    document.body.classList.remove("modal-open");
    toast(auto ? "Time is up — your quiz was submitted automatically." : "Quiz submitted. Your answers are saved.",
      auto ? "error" : "success", 4200);
    go(resultsHash(quiz.id));
  }

  /* ---------- Results ---------- */
  function renderResults(id) {
    var entry = findEntry(id);
    if (!entry) return renderNotFound();
    var quiz = entry.quiz;
    var problems = entry.problems || validateQuiz(quiz);
    if (problems.length) return renderInvalidQuiz(quiz, problems);
    var history = readHistory(quiz.id);
    if (!history.length) return renderNoResults(quiz);
    var attempt = history[history.length - 1];
    state.quiz = quiz;
    state.resultEntry = attempt;
    document.title = "Results - " + quiz.title + " — Mockdown Browser";
    var score = computeScore(quiz, attempt);
    var attemptNumber = history.length;

    app.innerHTML = siteHeader() +
      '<main id="main" class="results-page" tabindex="-1">' +
        breadcrumbs([{ label: "Quiz List", href: "#/" }, { label: "Results" }]) +
        '<section class="submission-banner">' +
          submissionIcon() +
          '<div><p class="eyebrow">Submission complete</p>' +
            '<h1>Quiz submitted — Attempt ' + attemptNumber + '</h1>' +
            '<p class="sub-title">' + escapeHtml(quiz.title) + ' · submitted ' + escapeHtml(formatDate(attempt.submittedAt)) +
              (attempt.autoSubmitted ? ' · auto-submitted when the timer expired' : '') + '</p></div>' +
        '</section>' +
        scoreCardHtml(quiz, score) +
        resultsActionsHtml(quiz, history) +
        '<div class="review-heading"><h2>Question review</h2>' +
          '<p>Multiple-choice answers are marked automatically. Written answers are self-assessed.</p></div>' +
        '<div class="review-list" id="review-list">' +
          quiz.questions.map(function (question, index) {
            return reviewCardHtml(quiz, attempt, index, score);
          }).join("") +
        '</div>' +
      '</main>';

    var retake = $("retake-quiz");
    if (retake) retake.addEventListener("click", function () {
      if (readHistory(quiz.id).length >= attemptsLimit(quiz)) {
        toast("No attempts left for this quiz.", "error");
        return;
      }
      removeAttempt(quiz.id);
      createAttempt(quiz);
      go(attemptHash(quiz.id));
    });

    $("review-list").addEventListener("click", function (event) {
      var button = event.target.closest("[data-self-mark]");
      if (!button) return;
      var index = Number(button.getAttribute("data-index"));
      var value = button.getAttribute("data-self-mark") === "yes";
      state.resultEntry.selfMarks[String(index)] = value;
      var latest = readHistory(quiz.id);
      var position = latest.findIndex(function (item) { return item.id === state.resultEntry.id; });
      if (position === -1) latest.push(state.resultEntry);
      else latest[position] = state.resultEntry;
      if (!writeHistory(quiz.id, latest)) {
        toast("Could not save your self-mark.", "error");
        return;
      }
      var card = button.closest(".review-card");
      if (card) {
        card.outerHTML = reviewCardHtml(quiz, state.resultEntry, index, computeScore(quiz, state.resultEntry));
      }
      updateScoreSummary(quiz, state.resultEntry);
      var fresh = document.querySelector('[data-review-index="' + index + '"] [data-self-mark="' + (value ? "yes" : "no") + '"]');
      if (fresh) fresh.focus();
    });
  }

  function renderNoResults(quiz) {
    document.title = "No result yet — Mockdown Browser";
    app.innerHTML = siteHeader() +
      '<main id="main" class="error-page" tabindex="-1">' +
        breadcrumbs([{ label: "Quiz List", href: "#/" }, { label: "Results" }]) +
        '<h1>No submitted attempt yet</h1>' +
        '<p>There is no result to show for <strong>' + escapeHtml(quiz.title) + '</strong>. Start the quiz first, then submit it.</p>' +
        '<p><a class="btn primary" href="' + quizHash(quiz.id) + '">Go to the quiz summary</a></p>' +
      '</main>';
  }

  function submissionIcon() {
    return '<svg class="submission-icon" viewBox="0 0 144 144" aria-hidden="true"><use href="#i-submission"/></svg>';
  }

  function scoreCardHtml(quiz, score) {
    return '<section class="score-card" aria-label="Score summary">' +
      '<div class="score-main">' +
        '<div class="score-big"><span data-score-earned>' + formatPoints(score.earned) + '</span>' +
          '<span class="score-den"> / <span data-score-max>' + formatPoints(score.max) + '</span></span></div>' +
        '<div class="score-side"><span class="score-percent" data-score-percent>' + Math.round(score.percent) + '%</span>' +
          '<span class="status-chip ' + (score.passed ? "pass" : "fail") + '" data-pass-chip>' +
            (score.passed ? "PASS" : "FAIL") + '</span></div>' +
      '</div>' +
      '<dl class="breakdown">' +
        '<div><dt>Auto-marked (MCQ)</dt><dd><span data-score-mcq>' + formatPoints(score.mcqEarned) + ' / ' +
          formatPoints(score.mcqMax) + '</span></dd></div>' +
        '<div><dt>Written (self-marked)</dt><dd><span data-score-written>' + formatPoints(score.writtenEarned) + ' / ' +
          formatPoints(score.writtenMax) + '</span></dd></div>' +
      '</dl>' +
      '<p class="self-mark-note" data-self-note>' + selfMarkNote(score) + '</p>' +
    '</section>';
  }

  function selfMarkNote(score) {
    if (!score.writtenCount) return "This paper has no written responses, so every mark is automatic.";
    if (score.writtenMarked < score.writtenCount) {
      return "Written answers are self-assessed: award yourself full marks or zero after comparing with the model answer. " +
        "You have marked " + score.writtenMarked + " of " + score.writtenCount + " written responses.";
    }
    return "Written answers are self-assessed, not auto-marked. Change any self-mark below to update the score immediately.";
  }

  function resultsActionsHtml(quiz, history) {
    var limit = attemptsLimit(quiz);
    var canRetake = history.length < limit;
    return '<div class="results-actions">' +
      '<button class="btn primary" type="button" id="retake-quiz"' + (canRetake ? "" : " disabled") +
        (canRetake ? "" : ' title="No attempts remaining"') + '>Retake Quiz</button>' +
      '<a class="btn secondary" href="#/">Back to Quiz List</a>' +
    '</div>';
  }

  function updateScoreSummary(quiz, entry) {
    var score = computeScore(quiz, entry);
    function setText(selector, value) {
      var node = document.querySelector(selector);
      if (node) node.textContent = value;
    }
    setText("[data-score-earned]", formatPoints(score.earned));
    setText("[data-score-max]", formatPoints(score.max));
    setText("[data-score-percent]", Math.round(score.percent) + "%");
    setText("[data-score-mcq]", formatPoints(score.mcqEarned) + " / " + formatPoints(score.mcqMax));
    setText("[data-score-written]", formatPoints(score.writtenEarned) + " / " + formatPoints(score.writtenMax));
    setText("[data-self-note]", selfMarkNote(score));
    var chip = document.querySelector("[data-pass-chip]");
    if (chip) {
      chip.textContent = score.passed ? "PASS" : "FAIL";
      chip.className = "status-chip " + (score.passed ? "pass" : "fail");
    }
  }

  function reviewCardHtml(quiz, entry, index, score) {
    var question = quiz.questions[index];
    var answer = entry.answers[String(index)];
    var mark = entry.selfMarks[String(index)];
    var points = Number(question.points) || 0;
    var earned = 0;
    var kind;
    var statusLabel;
    var note = "";

    if (question.type === "mcq") {
      var correct = Number.isInteger(answer) && answer === question._correctIndex;
      earned = correct ? points : 0;
      kind = correct ? "correct" : "incorrect";
      statusLabel = correct ? "Correct" : "Incorrect";
      if (!answerPresent(question, answer)) note = '<span class="review-note">No answer</span>';
    } else {
      var markedCorrect = mark === true;
      earned = markedCorrect ? points : 0;
      kind = mark === true ? "correct" : mark === false ? "incorrect" : "pending";
      statusLabel = mark === true ? "Self-marked correct" : mark === false ? "Self-marked missed" : "Not self-marked";
    }

    var body = question.type === "mcq"
      ? reviewOptionsHtml(question, answer)
      : writtenReviewHtml(question, answer, index, mark);

    var explanation = typeof question.explanation === "string" && question.explanation.trim()
      ? '<div class="explanation"><h4>Explanation</h4>' + renderMarkdown(question.explanation) + '</div>'
      : "";

    return '<article class="review-card" data-review-index="' + index + '">' +
      '<header>' + statusIcon(kind, statusLabel) +
        '<h3>Question ' + (index + 1) + '</h3>' + note +
        '<span class="review-points">' + formatPoints(earned) + ' / ' + formatPoints(points) + " " +
          plural(points, "point", "points") + '</span>' +
      '</header>' +
      '<div class="review-body">' +
        '<div class="review-stem">' + renderMarkdown(question.stem) + '</div>' +
        body + explanation +
      '</div>' +
    '</article>';
  }

  function reviewOptionsHtml(question, answer) {
    return '<div class="review-options">' + question.options.map(function (option, optionIndex) {
      var isCorrect = optionIndex === question._correctIndex;
      var isYourAnswer = Number.isInteger(answer) && answer === optionIndex;
      var classes = "review-option" + (isCorrect ? " is-correct" : "") +
        (!isCorrect && isYourAnswer ? " is-wrong" : "");
      var marker = isCorrect ? ICONS.check : (!isCorrect && isYourAnswer ? ICONS.cross : ICONS.radio);
      var badge = "";
      if (isCorrect && isYourAnswer) badge = '<span class="badge">Correct answer · your answer</span>';
      else if (isCorrect) badge = '<span class="badge">Correct answer</span>';
      else if (isYourAnswer) badge = '<span class="badge">Your answer</span>';
      return '<div class="' + classes + '"><span class="marker">' + marker + '</span>' +
        '<span>' + renderMarkdown(option) + '</span>' + badge + '</div>';
    }).join("") + '</div>';
  }

  function writtenReviewHtml(question, answer, index, mark) {
    var value = typeof answer === "string" ? answer : "";
    var keywordHtml = "";
    if (Array.isArray(question.keywords) && question.keywords.length) {
      var lower = value.toLowerCase();
      var matched = question.keywords.filter(function (word) {
        return lower.indexOf(String(word).toLowerCase()) !== -1;
      });
      keywordHtml = '<p class="keyword-hint"><strong>' + matched.length + ' / ' + question.keywords.length +
        '</strong> key terms mentioned' +
        (matched.length ? " (" + matched.map(escapeHtml).join(", ") + ")" : "") +
        '. This is a hint, not an automatic mark.</p>';
    }
    return '<div class="answer-block"><h4>Your answer</h4><div class="answer-text">' +
        (value.trim() ? escapeHtml(value) : '<span class="review-note">No answer submitted.</span>') +
        '</div></div>' +
      '<div class="answer-block model"><h4>Model answer</h4><div class="answer-text">' +
        renderMarkdown(question.modelAnswer) + '</div></div>' +
      '<div class="self-mark"><span>Self-mark:</span>' +
        '<button type="button" data-self-mark="yes" data-index="' + index + '" aria-pressed="' +
          (mark === true ? "true" : "false") + '"' + (mark === true ? ' class="is-active"' : "") +
          '>I got this ✓</button>' +
        '<button type="button" data-self-mark="no" data-index="' + index + '" aria-pressed="' +
          (mark === false ? "true" : "false") + '"' + (mark === false ? ' class="is-active"' : "") +
          '>I missed this ✗</button>' +
      '</div>' + keywordHtml;
  }

  /* ---------- Global events ---------- */
  function hasFileDrag(event) {
    var transfer = event.dataTransfer;
    return !!(transfer && Array.prototype.indexOf.call(transfer.types || [], "Files") !== -1);
  }

  function setupDropZone() {
    var depth = 0;
    window.addEventListener("dragenter", function (event) {
      if (!hasFileDrag(event)) return;
      event.preventDefault();
      depth += 1;
      dropOverlay.hidden = false;
    });
    window.addEventListener("dragover", function (event) {
      if (!hasFileDrag(event)) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
    });
    window.addEventListener("dragleave", function (event) {
      if (!hasFileDrag(event)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) dropOverlay.hidden = true;
    });
    window.addEventListener("drop", function (event) {
      if (!hasFileDrag(event)) return;
      event.preventDefault();
      depth = 0;
      dropOverlay.hidden = true;
      handleFiles(event.dataTransfer.files);
    });
  }

  function onGlobalKeydown(event) {
    if (event.defaultPrevented) return;
    if (event.key === "Escape" && state.route && state.route.name === "attempt") {
      var layout = $("attempt-layout");
      if (layout && layout.classList.contains("is-drawer-open")) {
        event.preventDefault();
        closeInfo();
        return;
      }
    }
    if (!state.route || state.route.name !== "attempt") return;
    if (document.body.classList.contains("modal-open")) return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    var target = event.target;
    var typing = target && (target.tagName === "TEXTAREA" ||
      (target.tagName === "INPUT" && ["text", "search", "email", "number", "password"].indexOf(target.type) !== -1));
    if (typing) return;
    var quiz = state.quiz;
    var attempt = state.attempt;
    if (!quiz || !attempt) return;
    var question = quiz.questions[attempt.currentIndex];

    if (/^[1-6]$/.test(event.key)) {
      var choice = Number(event.key) - 1;
      if (question && question.type === "mcq" && choice < question.options.length) {
        event.preventDefault();
        selectOption(choice);
      }
    } else if (event.key === "ArrowLeft") {
      if (attempt.currentIndex > 0) { event.preventDefault(); jumpTo(attempt.currentIndex - 1); }
    } else if (event.key === "ArrowRight") {
      if (attempt.currentIndex < quiz.questions.length - 1) { event.preventDefault(); jumpTo(attempt.currentIndex + 1); }
    } else if (event.key === "s" || event.key === "S") {
      event.preventDefault();
      saveNow(true);
    }
  }

  function selectOption(index) {
    var input = document.querySelector('#question-region input[type=radio][data-option-index="' + index + '"]');
    if (!input) return;
    input.checked = true;
    input.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function boot() {
    var skip = document.querySelector(".skip-link");
    if (skip) skip.addEventListener("click", function (event) {
      event.preventDefault();
      var main = $("main");
      if (main) { main.focus(); main.scrollIntoView(); }
    });
    if (fileInput) {
      fileInput.addEventListener("change", function () {
        handleFiles(fileInput.files);
        fileInput.value = "";
      });
    }
    setupDropZone();
    document.addEventListener("keydown", onGlobalKeydown);
    window.addEventListener("hashchange", render);
    window.addEventListener("resize", syncInfoLayout, { passive: true });
    window.addEventListener("pagehide", flushPendingSave);
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "hidden") flushPendingSave();
      else tickTimer();
    });
    render();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();

  // Exposed only for the screenshot/demo workflow and for debugging from the console.
  window.MockdownBrowser = {
    version: "1.0.0",
    getState: function () { return state; },
    computeScore: computeScore,
    validateQuiz: validateQuiz
  };
})();
