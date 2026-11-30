/* ==========================================================================
   Mockdown Browser — an offline Mockdown Institute course shell and quiz player.
   Plain ES2020. No dependencies, no fetch(), no build step for the app itself.
   ========================================================================== */
(function () {
  "use strict";

  /* ---------- Constants ---------- */
  var LS = {
    custom: "mockdown.custom.v1",
    attempt: function (id) { return "mockdown.attempt.v1." + id; },
    history: function (id) { return "mockdown.history.v1." + id; },
    hidden: "mockdown.hidden.v1"
  };
  var DEFAULT_STUDENT = { name: "TEST TESTYMCFACE STU-TST", username: "251234A@test.edu.sg" };
  var SAVE_DELAY = 400;

  var $ = function (id) { return document.getElementById(id); };
  function icon(name, box) {
    return '<svg viewBox="0 0 ' + (box || 18) + ' ' + (box || 18) + '" aria-hidden="true"><use href="#i-' + name + '"/></svg>';
  }
  var ICONS = {
    brand: icon("brand", 24), check: icon("check"), dash: icon("dash"),
    close: icon("close"), info: icon("info"), bookmark: icon("bookmark"),
    bookmarkSolid: icon("bookmark-solid"),
    radio: icon("radio"), cross: icon("cross"),
    grid: icon("grid"), chat: icon("chat"), bell: icon("bell"),
    more: icon("more"), gear: icon("gear"), chevronDown: icon("chevron-down"),
    chevronRight: icon("chevron-right")
  };

  var app = $("app");
  var toastRegion = $("toast-region");
  var fileInput = $("quiz-file");
  var dropOverlay = $("drop-overlay");

  var state = {
    route: null,
    quiz: null,
    course: null,
    attempt: null,
    resultEntry: null,
    timerHandle: null,
    timer: null,
    saveTimer: null,
    saveStatus: "notsaved",
    finishing: false,
    importErrors: [],
    courseNavCleanup: null
  };

  var SEED_ANNOUNCEMENTS = [
    {
      title: "Welcome to the sample module",
      author: "A. LECTURER STF-TST",
      date: "12 November 2026 3:22 PM",
      body: "The module guide and the first practice set are available under Assessment → Quizzes. Work through them in any order; each attempt is saved in this browser."
    },
    {
      title: "Week 4 clinic moved online",
      author: "A. LECTURER STF-TST",
      date: "5 November 2026 9:05 AM",
      body: "The Thursday clinic will run as an online session this week. Bring one question you found difficult and one idea you want to test."
    },
    {
      title: "Practice paper now open",
      author: "B. TUTOR STF-TST",
      date: "29 October 2026 2:40 PM",
      body: "A short practice paper is available. It is self-marked after submission and can be attempted as many times as you like while it is open."
    },
    {
      title: "Reading list updated",
      author: "A. LECTURER STF-TST",
      date: "21 October 2026 11:18 AM",
      body: "Two optional readings have been added to the revision checklist. They are not assessed, but they give useful context for the written questions."
    },
    {
      title: "Check your device clock before a timed attempt",
      author: "B. TUTOR STF-TST",
      date: "14 October 2026 4:02 PM",
      body: "The countdown uses your device clock and keeps running if you change tabs. Check the time before you start, and submit before the limit is reached."
    }
  ];

  var SEED_CONTENT = [
    { label: "Module Overview", percent: 0, indent: 0 },
    { label: "Lecture", percent: 100, indent: 1 },
    { label: "Practical Labs", percent: 71, indent: 1 },
    { label: "Assessment Brief", percent: 67, indent: 0 },
    { label: "Revision Checklist", percent: 60, indent: 0 },
    { label: "Exam Technique Clinic", percent: 56, indent: 0 }
  ];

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

  function toast(message, type, duration, action) {
    if (!toastRegion) return;
    var node = document.createElement("div");
    node.className = "toast " + (type || "info");
    node.textContent = message;
    if (action && typeof action.onClick === "function") {
      var actionBtn = document.createElement("button");
      actionBtn.type = "button";
      actionBtn.className = "toast-action";
      actionBtn.textContent = action.label || "Undo";
      actionBtn.addEventListener("click", function () {
        node.remove();
        action.onClick();
      });
      node.appendChild(actionBtn);
    }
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
  function submissionsHash(id) { return quizHash(id) + "/submissions"; }
  function attemptDetailHash(quizId, attemptId) {
    return quizHash(quizId) + "/attempts/" + encodeURIComponent(attemptId);
  }
  function courseHash(id) { return "#/course/" + encodeURIComponent(id); }
  function courseQuizzesHash(id) { return courseHash(id) + "/quizzes"; }

  function totalSeconds(minutes) {
    var value = Number(minutes);
    return Number.isFinite(value) && value > 0 ? Math.max(1, Math.round(value * 60)) : 0;
  }

  function formatTimer(seconds) {
    var whole = Math.max(0, Math.round(Number(seconds) || 0));
    var hours = Math.floor(whole / 3600);
    var minutes = Math.floor((whole % 3600) / 60);
    var secs = whole % 60;
    return hours + ":" + String(minutes).padStart(2, "0") + ":" + String(secs).padStart(2, "0");
  }

  function formatLongDate(timestamp) {
    try {
      var date = new Date(timestamp);
      var day = date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
      var time = date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false });
      return day + ", " + time;
    } catch (error) {
      return formatDate(timestamp);
    }
  }

  function timeLimitText(minutes) {
    var value = Number(minutes);
    if (!Number.isFinite(value) || value <= 0) return "No time limit";
    var seconds = totalSeconds(value);
    if (Math.abs(value - Math.round(value)) < 0.0001) {
      var whole = Math.round(value);
      return whole + " " + plural(whole, "minute", "minutes");
    }
    var mins = Math.floor(seconds / 60);
    var secs = seconds % 60;
    var clockParts = [];
    if (mins) clockParts.push(mins + " " + plural(mins, "minute", "minutes"));
    if (secs) clockParts.push(secs + " " + plural(secs, "second", "seconds"));
    return value + " minutes (" + clockParts.join(" ") + ")";
  }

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
    if (typeof raw.courseId === "string" && raw.courseId.trim()) quiz.courseId = raw.courseId.trim();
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
    if (quiz.courseId !== undefined && (typeof quiz.courseId !== "string" || !quiz.courseId.trim())) {
      problems.push("courseId must be a non-empty string when present.");
    }
    if (quiz.shuffle !== undefined && typeof quiz.shuffle !== "boolean") {
      problems.push("shuffle must be true or false when present.");
    }
    if (quiz.randomize !== undefined) {
      if (!quiz.randomize || typeof quiz.randomize !== "object" || Array.isArray(quiz.randomize)) {
        problems.push("randomize must be an object with questions / written / options booleans when present.");
      } else {
        ["questions", "written", "options"].forEach(function (flag) {
          if (quiz.randomize[flag] !== undefined && typeof quiz.randomize[flag] !== "boolean") {
            problems.push("randomize." + flag + " must be true or false when present.");
          }
        });
      }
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

  /* ---------- Course catalogue ---------- */
  function builtInCourses() {
    return Array.isArray(window.MOCKDOWN_COURSES) ? window.MOCKDOWN_COURSES : [];
  }

  function normalizeCourse(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    if (typeof raw.id !== "string" || !raw.id.trim()) return null;
    var code = typeof raw.code === "string" && raw.code.trim() ? raw.code.trim() : raw.id.trim();
    var name = typeof raw.name === "string" && raw.name.trim() ? raw.name.trim() : code;
    return {
      id: raw.id.trim(),
      code: code,
      name: name,
      term: typeof raw.term === "string" && raw.term.trim() ? raw.term.trim() : "",
      thumbnail: typeof raw.thumbnail === "string" && raw.thumbnail.trim()
        ? raw.thumbnail.trim()
        : "linear-gradient(135deg,#3b6ea5,#1d3f63)",
      auto: raw.auto === true
    };
  }

  function practiceCourse() {
    return {
      id: "practice",
      code: "PRACTICE",
      name: "Practice",
      term: "Local",
      thumbnail: "linear-gradient(135deg,#5c6b73 0%,#2c363c 100%)",
      auto: true
    };
  }

  function resolveCourseForQuiz(quiz, catalog) {
    if (!quiz) return null;
    var wantedId = typeof quiz.courseId === "string" ? quiz.courseId.trim().toLowerCase() : "";
    if (wantedId) {
      var byId = catalog.find(function (course) { return course.id.toLowerCase() === wantedId; });
      if (byId) return byId;
    }
    var label = typeof quiz.course === "string" ? quiz.course.trim().toLowerCase() : "";
    if (label) {
      var byLabel = catalog.find(function (course) {
        return course.name.toLowerCase() === label ||
          course.code.toLowerCase() === label ||
          course.id.toLowerCase() === label ||
          (course.code + " - " + course.name).toLowerCase() === label;
      });
      if (byLabel) return byLabel;
    }
    return null;
  }

  function courseCatalog() {
    var seen = {};
    var catalog = [];
    builtInCourses().forEach(function (raw) {
      var course = normalizeCourse(raw);
      if (!course || seen[course.id.toLowerCase()]) return;
      seen[course.id.toLowerCase()] = true;
      catalog.push(course);
    });
    var orphan = libraryEntries().some(function (entry) {
      return entry.quiz && !resolveCourseForQuiz(entry.quiz, catalog);
    });
    if (orphan && !seen.practice) catalog.push(practiceCourse());
    return catalog;
  }

  function findCourse(id) {
    var wanted = String(id || "").trim().toLowerCase();
    return courseCatalog().find(function (course) {
      return course.id.toLowerCase() === wanted;
    }) || null;
  }

  function courseForQuiz(quiz) {
    var catalog = courseCatalog();
    return resolveCourseForQuiz(quiz, catalog) || catalog.find(function (course) {
      return course.auto;
    }) || practiceCourse();
  }

  function quizzesForCourse(courseId) {
    var wanted = String(courseId || "").trim().toLowerCase();
    var hidden = hiddenQuizIds();
    return libraryEntries().filter(function (entry) {
      var course = courseForQuiz(entry.quiz);
      if (hidden.indexOf(String(entry.quiz.id)) !== -1) return false;
      return course.id.toLowerCase() === wanted;
    });
  }

  function courseTitle(course) {
    return course.code + " - " + course.name;
  }

  function attemptsDisplay(quiz) {
    var label = attemptsLabel(quiz).trim();
    if (/^(unlimited|no limit|∞)$/i.test(label)) return "Unlimited";
    if (Number.isFinite(Number(label))) return String(Number(label));
    return label;
  }

  function attemptsUsed(quiz) {
    return readHistory(quiz.id).length;
  }

  /* ---------- Per-attempt randomisation layout ----------
     A layout holds display orders only. Answers stay keyed by the original
     question index and the original option index, so marking is unaffected by
     either shuffle and a refresh can always recreate exactly what was seen. */
  function randomizeFlags(quiz) {
    var flags = { questions: false, written: false, options: false };
    if (!quiz) return flags;
    if (quiz.shuffle === true) {
      flags.questions = true;
      flags.written = true;
      flags.options = true;
    }
    var settings = quiz.randomize;
    if (settings && typeof settings === "object" && !Array.isArray(settings)) {
      ["questions", "written", "options"].forEach(function (flag) {
        if (settings[flag] === true) flags[flag] = true;
      });
    }
    return flags;
  }

  function hasRandomize(quiz) {
    var flags = randomizeFlags(quiz);
    return flags.questions || flags.written || flags.options;
  }

  function shuffleList(list) {
    for (var i = list.length - 1; i > 0; i -= 1) {
      var j = Math.floor(Math.random() * (i + 1));
      var swap = list[i];
      list[i] = list[j];
      list[j] = swap;
    }
    return list;
  }

  function identityOrder(count) {
    var order = [];
    for (var i = 0; i < count; i += 1) order.push(i);
    return order;
  }

  function isPermutation(order, count) {
    if (!Array.isArray(order) || order.length !== count) return false;
    var seen = {};
    for (var i = 0; i < order.length; i += 1) {
      var value = order[i];
      if (!Number.isInteger(value) || value < 0 || value >= count || seen[value]) return false;
      seen[value] = true;
    }
    return true;
  }

  function buildLayout(quiz) {
    var flags = randomizeFlags(quiz);
    var mcq = [];
    var written = [];
    quiz.questions.forEach(function (question, index) {
      if (question && question.type === "written") written.push(index);
      else mcq.push(index);
    });
    if (flags.questions) shuffleList(mcq);
    if (flags.written) shuffleList(written);
    var optionOrder = {};
    quiz.questions.forEach(function (question, index) {
      var count = question && Array.isArray(question.options) ? question.options.length : 0;
      optionOrder[String(index)] = identityOrder(count);
    });
    if (flags.options) {
      quiz.questions.forEach(function (question, index) {
        if (!question || question.type !== "mcq" || !Array.isArray(question.options)) return;
        shuffleList(optionOrder[String(index)]);
      });
    }
    return { questionOrder: mcq.concat(written), optionOrder: optionOrder };
  }

  /* Validate a stored layout against the current quiz without ever re-rolling
     it. A missing layout belongs to a phase-1 attempt and means original order. */
  function ensureLayout(quiz, entry) {
    if (!quiz || !entry) return entry;
    var existing = entry.layout && typeof entry.layout === "object" ? entry.layout : null;
    var order = existing && existing.questionOrder;
    if (!isPermutation(order, quiz.questions.length)) order = identityOrder(quiz.questions.length);
    var optionOrder = {};
    quiz.questions.forEach(function (question, index) {
      var count = question && Array.isArray(question.options) ? question.options.length : 0;
      var stored = existing && existing.optionOrder ? existing.optionOrder[String(index)] : null;
      optionOrder[String(index)] = isPermutation(stored, count) ? stored.slice() : identityOrder(count);
    });
    entry.layout = { questionOrder: order.slice(), optionOrder: optionOrder };
    return entry;
  }

  function paperOrder(quiz, entry) {
    ensureLayout(quiz, entry);
    return entry.layout.questionOrder;
  }

  function paperQuestion(quiz, entry, displayIndex) {
    var order = paperOrder(quiz, entry);
    var originalIndex = order[displayIndex];
    if (!Number.isInteger(originalIndex) || !quiz.questions[originalIndex]) return null;
    return {
      question: quiz.questions[originalIndex],
      originalIndex: originalIndex,
      number: displayIndex + 1
    };
  }

  function optionOrderFor(quiz, entry, originalIndex) {
    ensureLayout(quiz, entry);
    var question = quiz.questions[originalIndex];
    var count = question && Array.isArray(question.options) ? question.options.length : 0;
    var order = entry.layout.optionOrder[String(originalIndex)];
    return isPermutation(order, count) ? order : identityOrder(count);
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
    if (raw.layout && typeof raw.layout === "object") attempt.layout = raw.layout;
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
      lastSavedAt: now,
      layout: buildLayout(quiz)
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
        layout: entry.layout && typeof entry.layout === "object" ? entry.layout : null,
        autoSubmitted: entry.autoSubmitted === true
      };
    });
  }

  function writeHistory(quizId, history) {
    return writeJson(LS.history(quizId), history);
  }

  /* ---------- Removed quizzes ----------
     Removing a quiz cannot delete the JSON file it came from, so a removal is
     recorded locally and the quiz is filtered out of the list. It stays
     restorable, and a direct link to it still works. */
  function hiddenQuizIds() {
    var raw = readJson(LS.hidden, []);
    if (!Array.isArray(raw)) return [];
    return raw.filter(function (id) { return typeof id === "string" && id; });
  }

  function setQuizHidden(quizId, hidden) {
    var id = String(quizId);
    var ids = hiddenQuizIds().filter(function (item) { return item !== id; });
    if (hidden) ids.push(id);
    writeJson(LS.hidden, ids);
    return ids;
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
  function siteHeader(course) {
    var title = course
      ? '<span class="header-course-title" title="' + escapeHtml(courseTitle(course)) + '">' +
        escapeHtml(courseTitle(course)) + '</span>'
      : "";
    return '<header class="site-header">' +
      '<div class="site-header-inner">' +
        '<a class="wordmark" href="#/" aria-label="Mockdown Institute home">' +
          '<span class="wordmark-main">MOCKDOWN</span>' +
          '<span class="wordmark-rule" aria-hidden="true"></span>' +
          '<span class="wordmark-secondary">INSTITUTE</span>' +
        '</a>' + title +
        '<div class="header-right">' +
          '<span class="header-icon" aria-hidden="true">' + ICONS.grid + '</span>' +
          '<span class="header-icon" aria-hidden="true">' + ICONS.chat + '</span>' +
          '<span class="header-icon header-bell" aria-hidden="true">' + ICONS.bell +
            '<span class="bell-dot"></span></span>' +
          '<span class="header-icon header-extra" aria-hidden="true">' + ICONS.more + '</span>' +
          '<span class="header-avatar" aria-hidden="true">TT</span>' +
          '<span class="header-name">TEST TESTYMCFACE STU-TST</span>' +
          '<span class="header-icon header-extra" aria-hidden="true">' + ICONS.gear + '</span>' +
        '</div>' +
      '</div>' +
    '</header>';
  }

  function secondaryNav() {
    return '<nav class="secondary-nav" aria-label="Institute">' +
      '<div class="secondary-nav-inner">' +
        '<span class="secondary-link">Resources ' + ICONS.chevronDown + '</span>' +
        '<span class="secondary-link">Go to Portal</span>' +
        '<a class="secondary-link" href="#/" aria-current="page">Courses</a>' +
        '<span class="secondary-link">Module Evaluation ' + ICONS.chevronDown + '</span>' +
      '</div>' +
    '</nav>';
  }

  function courseMenuItemsHtml(items) {
    return items.map(function (item) {
      if (item.href) {
        return '<a class="menu-item" role="menuitem" href="' + item.href + '">' + escapeHtml(item.label) + '</a>';
      }
      return '<span class="menu-item is-disabled" role="menuitem" aria-disabled="true">' +
        escapeHtml(item.label) + '</span>';
    }).join("");
  }

  function courseNav(course) {
    var quizzesHref = courseQuizzesHash(course.id);
    var menus = [
      { id: "my-class", label: "My Class", items: [
        { label: "Classlist" }, { label: "Groups" }, { label: "Attendance" }
      ] },
      { id: "assessment", label: "Assessment", items: [
        { label: "Assignments" }, { label: "Awards" }, { label: "Grades" },
        { label: "Quizzes", href: quizzesHref }, { label: "Video Assignments" }
      ] },
      { id: "communication", label: "Communication", items: [
        { label: "Announcements" }, { label: "Discussions" }, { label: "Email" }
      ] },
      { id: "course-tools", label: "Course Tools", items: [
        { label: "Course Admin" }, { label: "Groups" }, { label: "Rubrics" }
      ] },
      { id: "analytics", label: "Analytics", items: [
        { label: "Course Overview" }, { label: "Progress" }, { label: "Quiz Results" }
      ] }
    ];

    var menuHtml = menus.map(function (menu) {
      var triggerId = "course-menu-" + menu.id + "-button";
      var panelId = "course-menu-" + menu.id;
      var zoom = menu.id === "analytics" ? '<span class="course-tab is-inert">Zoom</span>' : "";
      return zoom + '<div class="nav-menu" data-course-menu>' +
        '<button class="course-tab" type="button" id="' + triggerId + '" aria-expanded="false" ' +
          'aria-haspopup="true" aria-controls="' + panelId + '">' + escapeHtml(menu.label) +
          ICONS.chevronDown + '</button>' +
        '<div class="course-dropdown" id="' + panelId + '" role="menu" aria-labelledby="' + triggerId + '">' +
          '<span class="drop-notch" aria-hidden="true"></span>' +
          courseMenuItemsHtml(menu.items) +
        '</div>' +
      '</div>';
    }).join("");

    return '<nav class="course-nav" aria-label="Course">' +
      '<div class="course-nav-inner">' +
        '<span class="course-tab is-inert">Content</span>' +
        menuHtml +
      '</div>' +
    '</nav>';
  }

  function setupCourseNav() {
    var root = document.querySelector(".course-nav");
    if (!root) return;
    var menus = Array.prototype.slice.call(root.querySelectorAll("[data-course-menu]"));
    var closeTimer = null;

    function closeMenu(wrapper, restoreFocus) {
      var trigger = wrapper.querySelector(".course-tab");
      wrapper.classList.remove("is-open");
      if (trigger) trigger.setAttribute("aria-expanded", "false");
      if (restoreFocus && trigger) trigger.focus();
    }

    function closeAll(except) {
      menus.forEach(function (wrapper) {
        if (wrapper !== except) closeMenu(wrapper, false);
      });
    }

    function openMenu(wrapper) {
      if (closeTimer) { window.clearTimeout(closeTimer); closeTimer = null; }
      closeAll(wrapper);
      wrapper.classList.add("is-open");
      var trigger = wrapper.querySelector(".course-tab");
      if (trigger) trigger.setAttribute("aria-expanded", "true");
    }

    function onDocumentClick(event) {
      if (!root.contains(event.target)) closeAll(null);
    }

    menus.forEach(function (wrapper) {
      var trigger = wrapper.querySelector(".course-tab");
      if (!trigger) return;

      wrapper.addEventListener("mouseenter", function () { openMenu(wrapper); });
      wrapper.addEventListener("mouseleave", function () {
        if (closeTimer) window.clearTimeout(closeTimer);
        closeTimer = window.setTimeout(function () {
          closeTimer = null;
          if (!wrapper.contains(document.activeElement)) closeMenu(wrapper, false);
        }, 120);
      });
      wrapper.addEventListener("focusin", function () { openMenu(wrapper); });
      wrapper.addEventListener("focusout", function (event) {
        if (event.relatedTarget && wrapper.contains(event.relatedTarget)) return;
        window.setTimeout(function () {
          if (!wrapper.contains(document.activeElement)) closeMenu(wrapper, false);
        }, 0);
      });
      trigger.addEventListener("click", function (event) {
        event.preventDefault();
        if (wrapper.classList.contains("is-open")) closeMenu(wrapper, false);
        else openMenu(wrapper);
      });
      trigger.addEventListener("keydown", function (event) {
        if (event.key === "ArrowDown") {
          event.preventDefault();
          openMenu(wrapper);
          var first = wrapper.querySelector('[role="menuitem"]:not([aria-disabled="true"]), a[role="menuitem"]');
          if (first) first.focus();
        } else if (event.key === "Escape") {
          event.preventDefault();
          closeMenu(wrapper, true);
        }
      });
      wrapper.addEventListener("keydown", function (event) {
        if (event.key === "Escape") {
          event.preventDefault();
          closeMenu(wrapper, true);
        }
      });
    });

    document.addEventListener("click", onDocumentClick);
    root.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        var open = menus.find(function (wrapper) { return wrapper.classList.contains("is-open"); });
        if (open) { event.preventDefault(); closeMenu(open, true); }
      }
    });

    root.querySelectorAll(".menu-item[href]").forEach(function (link) {
      link.addEventListener("click", function () { closeAll(null); });
    });

    state.courseNavCleanup = function () {
      document.removeEventListener("click", onDocumentClick);
      if (closeTimer) { window.clearTimeout(closeTimer); closeTimer = null; }
    };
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
    if (!path) return { name: "courses" };
    var parts = path.split("/");
    var id;
    try { id = decodeURIComponent(parts[1] || ""); } catch (error) { id = parts[1] || ""; }

    if (parts[0] === "course" && parts[1]) {
      if (parts.length === 2) return { name: "course", id: id };
      if (parts.length === 3 && parts[2] === "quizzes") return { name: "courseQuizzes", id: id };
      return { name: "notfound" };
    }
    if (parts[0] !== "quiz" || !parts[1]) return { name: "notfound" };
    var tail = parts[2] || "";
    if (!tail && parts.length === 2) return { name: "before", id: id };
    if (parts.length === 4 && tail === "attempts" && parts[3]) {
      var attemptId = parts[3];
      try { attemptId = decodeURIComponent(parts[3]); } catch (error) { attemptId = parts[3]; }
      return { name: "attemptDetail", id: id, attemptId: attemptId };
    }
    if (parts.length !== 3) return { name: "notfound" };
    if (tail === "attempt") return { name: "attempt", id: id };
    if (tail === "submit") return { name: "submit", id: id };
    if (tail === "results") return { name: "results", id: id };
    if (tail === "submissions") return { name: "submissions", id: id };
    return { name: "notfound" };
  }

  function render() {
    stopTimer();
    flushPendingSave();
    if (state.courseNavCleanup) {
      state.courseNavCleanup();
      state.courseNavCleanup = null;
    }
    document.body.classList.remove("modal-open");
    document.body.classList.remove("attempt-mode");
    state.quiz = null;
    state.course = null;
    state.attempt = null;
    state.resultEntry = null;
    state.finishing = false;
    state.saveStatus = "notsaved";
    state.route = parseRoute();
    try {
      if (state.route.name === "courses") renderCourses();
      else if (state.route.name === "course") renderCourseHome(state.route.id);
      else if (state.route.name === "courseQuizzes") renderQuizList(state.route.id);
      else if (state.route.name === "before") renderBeforeQuiz(state.route.id);
      else if (state.route.name === "attempt") renderAttempt(state.route.id, false);
      else if (state.route.name === "submit") renderAttempt(state.route.id, true);
      else if (state.route.name === "results") renderResults(state.route.id);
      else if (state.route.name === "submissions") renderSubmissions(state.route.id);
      else if (state.route.name === "attemptDetail") renderAttemptDetail(state.route.id, state.route.attemptId);
      else renderNotFound();
    } catch (error) {
      console.error(error);
      renderCrash(error);
      return;
    }
    window.scrollTo(0, 0);
  }

  /* ---------- Courses home ---------- */
  function courseCardHtml(course) {
    return '<a class="course-card" href="' + courseHash(course.id) + '" ' +
      'aria-label="' + escapeHtml(courseTitle(course)) + '">' +
      '<span class="course-thumb" style="background:' + escapeHtml(course.thumbnail) + '"></span>' +
      '<span class="course-title-bar">' + escapeHtml(course.code + " - " + course.name) + '</span>' +
    '</a>';
  }

  function importedQuizzesHtml() {
    var custom = customQuizzes();
    if (!custom.length) return "";
    return '<div class="imported-quizzes">' +
      '<p>Imported quizzes</p><ul>' + custom.map(function (quiz) {
        var title = quiz && typeof quiz.title === "string" ? quiz.title : (quiz && quiz.id) || "Untitled";
        var id = quiz && typeof quiz.id === "string" ? quiz.id : "";
        return '<li><span>' + escapeHtml(title) + '</span>' +
          (id ? '<button type="button" class="imported-remove" data-remove-quiz="' + escapeHtml(id) +
            '" aria-label="Remove ' + escapeHtml(title) + ' from this browser">×</button>' : "") +
          '</li>';
      }).join("") + '</ul></div>';
  }

  function renderCourses() {
    document.title = "Courses — Mockdown Institute";
    var courses = courseCatalog();
    var cards = courses.map(courseCardHtml).join("");
    var filters = ["All", "ShortCourses", "PEM", "26S2", "26S1", "25S2", "25S1"]
      .map(function (label) {
        var active = label === "26S2";
        return '<span class="course-filter' + (active ? " is-active" : "") + '"' +
          (active ? ' aria-current="true"' : ' aria-disabled="true"') + '>' + label + '</span>';
      }).join("") + '<span class="course-filter-arrow" aria-hidden="true">›</span>';

    app.innerHTML = siteHeader(null) + secondaryNav() +
      '<main id="main" class="courses-page" tabindex="-1">' +
        '<section class="courses-hero" aria-labelledby="school-title">' +
          '<div class="hero-copy"><h1 id="school-title">SCHOOL OF APPLIED COMPUTING</h1></div>' +
        '</section>' +
        '<div class="courses-body">' +
          '<section class="courses-list" aria-labelledby="my-courses-title">' +
            renderImportErrors() +
            '<h2 id="my-courses-title">My Courses</h2>' +
            '<div class="course-filter-bar" aria-label="Course filters">' + filters + '</div>' +
            '<div class="course-grid">' + cards + '</div>' +
          '</section>' +
          '<aside class="courses-side" aria-label="Course news and help">' +
            '<section class="widget-card">' +
              '<div class="widget-head"><h2>Announcements</h2>' + ICONS.chevronDown + '</div>' +
              '<div class="widget-body"><div class="widget-empty">There are no announcements to display.</div></div>' +
            '</section>' +
            '<section class="widget-card">' +
              '<div class="widget-head"><h2>Attendance for e-Lecture</h2>' + ICONS.chevronDown + '</div>' +
              '<div class="widget-body"><div class="attendance-callout">Dear Learner, During the scheduled ' +
                'e-Lecture, you are required to click on the module to go through all the e-Lecture learning ' +
                'content and activities. Attendance will be automatically marked if you access your e-Lecture ' +
                'during the scheduled e-Lecture week.</div></div>' +
            '</section>' +
            '<section class="widget-card">' +
              '<div class="widget-head"><h2>Getting Started with Mockdown</h2>' + ICONS.chevronDown + '</div>' +
              '<div class="widget-body"><p>Open a course tile, choose <strong>Assessment → Quizzes</strong>, ' +
                'then select a quiz to see its summary. Everything runs offline in this browser.</p>' +
                '<button class="widget-link" type="button" id="load-quiz">Load a quiz file…</button>' +
                importedQuizzesHtml() +
              '</div>' +
            '</section>' +
          '</aside>' +
        '</div>' +
      '</main>';

    var loadButton = $("load-quiz");
    if (loadButton) loadButton.addEventListener("click", openFilePicker);
    var dismiss = $("dismiss-import-errors");
    if (dismiss) dismiss.addEventListener("click", function () {
      state.importErrors = [];
      renderCourses();
    });
    app.querySelectorAll("[data-remove-quiz]").forEach(function (button) {
      button.addEventListener("click", function () { removeCustomQuiz(button.getAttribute("data-remove-quiz")); });
    });
  }

  /* ---------- Course home ---------- */
  function announcementHtml(course, item) {
    return '<article class="announcement">' +
      '<h3><a href="' + courseHash(course.id) + '">' + escapeHtml(item.title) + '</a></h3>' +
      '<p class="announcement-meta">' + escapeHtml(item.author) + ' posted on ' + escapeHtml(item.date) + '</p>' +
      '<p class="announcement-body">' + escapeHtml(item.body) + '</p>' +
    '</article>';
  }

  function progressRingHtml(percent) {
    var radius = 8;
    var circumference = 2 * Math.PI * radius;
    var filled = (Math.max(0, Math.min(100, percent)) / 100) * circumference;
    return '<span class="progress-ring-wrap" role="img" aria-label="' + percent + '% complete">' +
      '<svg class="progress-ring" viewBox="0 0 20 20" aria-hidden="true">' +
        '<circle class="ring-track" cx="10" cy="10" r="' + radius + '"></circle>' +
        '<circle class="ring-fill" cx="10" cy="10" r="' + radius + '" ' +
          'stroke-dasharray="' + filled.toFixed(2) + ' ' + circumference.toFixed(2) + '"></circle>' +
      '</svg></span>';
  }

  function contentNavigatorHtml(course) {
    var quizzesHref = courseQuizzesHash(course.id);
    return SEED_CONTENT.map(function (row) {
      return '<a class="content-nav-row' + (row.indent ? " is-child" : "") + '" href="' + quizzesHref + '">' +
        '<span class="content-nav-name">' + escapeHtml(row.label) + '</span>' +
        '<span class="content-nav-end">' + progressRingHtml(row.percent) +
          '<span class="content-chevron" aria-hidden="true">' + ICONS.chevronRight + '</span></span>' +
      '</a>';
    }).join("");
  }

  function renderCourseHome(courseId) {
    var course = findCourse(courseId);
    if (!course) return renderNotFound();
    document.title = courseTitle(course) + " — Mockdown Institute";
    app.innerHTML = siteHeader(course) + courseNav(course) +
      '<main id="main" class="course-home" tabindex="-1">' +
        '<h1 class="sr-only">' + escapeHtml(courseTitle(course)) + '</h1>' +
        '<div class="course-columns">' +
          '<section class="panel announcements-card" aria-labelledby="announcements-title">' +
            '<div class="panel-head"><h2 id="announcements-title">Announcements</h2></div>' +
            '<div class="announcement-list">' + SEED_ANNOUNCEMENTS.map(function (item) {
              return announcementHtml(course, item);
            }).join("") + '</div>' +
            '<div class="panel-foot"><a href="' + courseHash(course.id) + '">Show All Announcements</a></div>' +
          '</section>' +
          '<aside class="panel content-nav-card" aria-labelledby="content-nav-title">' +
            '<div class="panel-head"><h2 id="content-nav-title">Content Navigator</h2></div>' +
            '<div class="content-nav-list">' + contentNavigatorHtml(course) + '</div>' +
          '</aside>' +
        '</div>' +
      '</main>';
    setupCourseNav();
  }

  /* ---------- Quiz list ---------- */
  function quizListStatusHtml(entry, future) {
    if (future) {
      return '<span class="quiz-due">' + escapeHtml(future.due) + '</span>' +
        '<span class="quiz-availability">' + escapeHtml(future.available) + '</span>';
    }
    if (!entry || !entry.quiz || !attemptsUsed(entry.quiz)) {
      return '<span class="quiz-feedback is-inert" aria-disabled="true">Feedback: On Attempt</span>';
    }
    return '<a class="quiz-feedback" href="' + submissionsHash(entry.quiz.id) + '">Feedback: On Attempt</a>';
  }

  function quizSectionHtml(title, rows, emptyMessage) {
    return '<section class="quiz-section">' +
      '<div class="quiz-section-band">' + escapeHtml(title) + '</div>' +
      (rows.length
        ? '<table class="quiz-table">' +
            '<thead><tr><th scope="col">Quiz</th><th scope="col">Evaluation Status</th>' +
            '<th scope="col">Attempts</th></tr></thead>' +
            '<tbody>' + rows.map(function (row) {
              return '<tr>' +
                '<td class="quiz-cell-title">' + row.titleHtml + '</td>' +
                '<td class="quiz-cell-status">' + row.statusHtml + '</td>' +
                '<td class="quiz-cell-attempts">' + escapeHtml(row.attempts) + '</td>' +
              '</tr>';
            }).join("") + '</tbody>' +
          '</table>'
        : '<p class="quiz-empty">' + escapeHtml(emptyMessage || "There are no quizzes for this course.") + '</p>') +
    '</section>';
  }

  function renderQuizList(courseId) {
    var course = findCourse(courseId);
    if (!course) return renderNotFound();
    document.title = "Quiz List — " + courseTitle(course);
    var entries = quizzesForCourse(course.id);
    var currentRows = entries.map(function (entry) {
      var quiz = entry.quiz;
      return {
        titleHtml: '<span class="quiz-title-wrap">' +
            '<a class="quiz-title-link" href="' + quizHash(quiz.id) + '">' + escapeHtml(quiz.title) + '</a>' +
            '<button class="quiz-remove" type="button" data-remove-quiz="' + escapeHtml(quiz.id) + '" ' +
              'aria-label="Remove ' + escapeHtml(quiz.title) + ' from the quiz list" ' +
              'title="Remove this quiz">' + ICONS.close + '</button>' +
          '</span>',
        statusHtml: quizListStatusHtml(entry, null),
        attempts: attemptsUsed(quiz) + " / " + attemptsDisplay(quiz)
      };
    });
    var hiddenHere = hiddenQuizIds().filter(function (id) {
      var hiddenEntry = findEntry(id);
      return hiddenEntry && courseForQuiz(hiddenEntry.quiz).id.toLowerCase() === course.id.toLowerCase();
    }).length;
    var futureRows = entries.length ? [{
      titleHtml: '<span class="quiz-title-future" aria-disabled="true">Sample Final Assessment</span>',
      statusHtml: quizListStatusHtml(null, {
        due: "Due on 29 November 2026 11:59 PM",
        available: "Available on 22 November 2026 12:01 AM until 29 November 2026 11:59 PM"
      }),
      attempts: "0 / 1"
    }] : [];

    app.innerHTML = siteHeader(course) + courseNav(course) +
      '<main id="main" class="quiz-list-page" tabindex="-1">' +
        '<div class="quiz-list-inner">' +
          '<h1>Quiz List</h1>' +
          (entries.length
            ? quizSectionHtml("Current Quizzes", currentRows) +
              quizSectionHtml("Future Quizzes", futureRows)
            : '<p class="quiz-empty">There are no quizzes for this course.</p>') +
          (hiddenHere
            ? '<p class="quiz-removed-note">' + hiddenHere + ' removed quiz' +
                (hiddenHere === 1 ? '' : 'zes') + ' in this course. ' +
                '<button class="linkish" type="button" id="restore-quizzes">Restore</button></p>'
            : '') +
        '</div>' +
      '</main>';
    setupCourseNav();
    setupQuizListActions(course);
  }

  function setupQuizListActions(course) {
    var main = $("main");
    if (!main) return;
    main.addEventListener("click", function (event) {
      var removeBtn = event.target.closest("[data-remove-quiz]");
      if (removeBtn) {
        var id = removeBtn.getAttribute("data-remove-quiz");
        var entry = findEntry(id);
        var title = entry ? entry.quiz.title : "this quiz";
        setQuizHidden(id, true);
        renderQuizList(course.id);
        toast("Removed \u201C" + title + "\u201D from the quiz list.", "success", 8000, {
          label: "Undo",
          onClick: function () {
            setQuizHidden(id, false);
            renderQuizList(course.id);
          }
        });
        return;
      }
      if (event.target.closest("#restore-quizzes")) {
        hiddenQuizIds().forEach(function (hiddenId) {
          var hiddenEntry = findEntry(hiddenId);
          if (hiddenEntry && courseForQuiz(hiddenEntry.quiz).id.toLowerCase() === course.id.toLowerCase()) {
            setQuizHidden(hiddenId, false);
          }
        });
        renderQuizList(course.id);
      }
    });
  }

  /* ---------- Quiz submissions ---------- */
  function renderSubmissions(id) {
    var entry = findEntry(id);
    if (!entry) return renderNotFound();
    var quiz = entry.quiz;
    var problems = entry.problems || validateQuiz(quiz);
    if (problems.length) return renderInvalidQuiz(quiz, problems);
    var course = courseForQuiz(quiz);
    var history = readHistory(quiz.id);
    var scores = history.map(function (item) { return computeScore(quiz, item); });
    var highest = scores.reduce(function (best, score) {
      return !best || score.percent > best.percent ? score : best;
    }, null);
    var rows = history.map(function (item, index) {
      return { number: index + 1, score: scores[index] };
    }).reverse();
    var body = rows.map(function (row) {
      var record = history[row.number - 1];
      return '<tr>' +
        '<td><a class="submissions-attempt-link" href="' +
          attemptDetailHash(quiz.id, record.id) + '">Attempt ' + row.number + '</a></td>' +
        '<td class="submissions-grade-cell">' +
          '<span>' + Math.round(row.score.percent) + '%</span>' +
          '<button class="attempt-remove" type="button" data-remove-attempt="' + escapeHtml(record.id) + '" ' +
            'aria-label="Delete attempt ' + row.number + '" title="Delete this attempt">' +
            ICONS.close + '</button>' +
        '</td>' +
      '</tr>';
    }).join("");
    if (!rows.length) {
      body = '<tr><td class="submissions-empty" colspan="2">No attempts yet.</td></tr>';
    } else {
      body += '<tr class="submissions-overall">' +
        '<td class="submissions-overall-label"><strong>Overall Grade</strong> (highest attempt):</td>' +
        '<td>' + Math.round(highest.percent) + '%</td>' +
      '</tr>';
    }
    document.title = "Quiz Submissions - " + quiz.title + " — Mockdown Browser";
    app.innerHTML = siteHeader(course) + courseNav(course) +
      '<main id="main" class="submissions-page" tabindex="-1">' +
        '<div class="submissions-inner">' +
          breadcrumbs([
            { label: "Quiz List", href: courseQuizzesHash(course.id) },
            { label: "Submissions" }
          ]) +
          '<h1 class="submissions-title">Quiz Submissions – ' + escapeHtml(quiz.title) +
            '<span class="submissions-chevron" aria-hidden="true">›</span></h1>' +
          '<table class="submissions-table">' +
            '<thead><tr><th scope="col">Individual Attempts</th><th scope="col">Grade</th></tr></thead>' +
            '<tbody>' + body + '</tbody>' +
          '</table>' +
          '<p class="submissions-foot"><a class="btn secondary" href="' + courseQuizzesHash(course.id) +
            '">Back to Quiz List</a></p>' +
        '</div>' +
      '</main>';
    setupCourseNav();
    setupSubmissionActions(quiz);
  }

  function setupSubmissionActions(quiz) {
    var main = $("main");
    if (!main) return;
    main.addEventListener("click", function (event) {
      var btn = event.target.closest("[data-remove-attempt]");
      if (!btn) return;
      var attemptId = btn.getAttribute("data-remove-attempt");
      var history = readHistory(quiz.id);
      var removedIndex = -1;
      history.forEach(function (item, i) {
        if (item.id === attemptId) removedIndex = i;
      });
      var removedRecord = removedIndex >= 0 ? history[removedIndex] : null;
      writeHistory(quiz.id, history.filter(function (item) { return item.id !== attemptId; }));
      renderSubmissions(quiz.id);
      toast("Attempt deleted.", "success", 8000, {
        label: "Undo",
        onClick: function () {
          if (!removedRecord) return;
          var restored = readHistory(quiz.id);
          restored.splice(Math.min(removedIndex, restored.length), 0, removedRecord);
          writeHistory(quiz.id, restored);
          renderSubmissions(quiz.id);
        }
      });
    });
  }

  /* ---------- Import report ---------- */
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
    toast("Removed “" + (found.title || id) + "” from this browser.");
    if (state.route && state.route.name === "courses") renderCourses();
    else go("#/");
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
          if (!window.MockdownJSONC || typeof window.MockdownJSONC.parse !== "function") {
            throw new Error("The shared JSONC parser did not load.");
          }
          var parsed = window.MockdownJSONC.parse(read.text);
          var list = Array.isArray(parsed) ? parsed : [parsed];
          return { name: file.name, quizzes: list.map(normalizeQuiz), problems: [] };
        } catch (error) {
          return { name: file.name, quizzes: [], problems: [error && error.message ? error.message : "Invalid JSON."] };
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
              problems.push("A quiz with id \"" + quiz.id + "\" is already loaded in this browser.");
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
        toast("Added " + added.length + " " + plural(added.length, "quiz", "quizzes") + " to this browser.", "success");
      }
      if (failures.length) {
        toast("Some quiz files could not be added — see the report on the courses page.", "error", 5200);
      }
      flushPendingSave();
      if (state.route && state.route.name === "courses") renderCourses();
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
    var course = courseForQuiz(quiz);
    state.course = course;

    document.title = "Summary - " + quiz.title + " — Mockdown Browser";
    var history = readHistory(quiz.id);
    var active = readAttempt(quiz.id);
    var limit = attemptsLimit(quiz);
    var canStart = history.length < limit;
    var student = quiz.student || DEFAULT_STUDENT;
    var description = quiz.description ? renderMarkdown(quiz.description) : '<p class="review-note">No description supplied.</p>';
    var instructions = quiz.instructions ? renderMarkdown(quiz.instructions) : '<span class="review-note">No instructions supplied.</span>';
    var shuffleNote = hasRandomize(quiz)
      ? '<p class="shuffle-note">Questions and options may be shuffled for each attempt. The order is fixed once an attempt starts.</p>'
      : "";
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

    app.innerHTML = siteHeader(course) + courseNav(course) +
      '<main id="main" class="pre-quiz" tabindex="-1">' +
        breadcrumbs([
          { label: "Courses", href: "#/" },
          { label: course.code, href: courseHash(course.id) },
          { label: "Quiz List", href: courseQuizzesHash(course.id) },
          { label: "Summary" }
        ]) +
        '<h1>Summary - ' + escapeHtml(quiz.title) + '</h1>' +
        '<h2>Description</h2>' +
        '<div class="prose">' + description + '</div>' + shuffleNote +
        '<h2>Quiz Details</h2>' +
        '<table class="details-table"><tbody>' +
          '<tr><th scope="row">Current User</th><td><span class="student-line">' + escapeHtml(student.name) +
            '</span><span class="student-username">(username: ' + escapeHtml(student.username) + ')</span></td></tr>' +
          '<tr><th scope="row">Time Limit</th><td>' + escapeHtml(timeLimitText(quiz.timeLimitMinutes)) + '</td></tr>' +
          '<tr><th scope="row">Attempts</th><td>Allowed - ' + escapeHtml(attemptsLabel(quiz)) +
            ', Completed - ' + history.length + '</td></tr>' +
          '<tr><th scope="row">Instructions</th><td>' + instructions + '</td></tr>' +
        '</tbody></table>' +
        '<div class="pre-quiz-actions">' + startControls + '</div>' +
      '</main>';

    setupCourseNav();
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
    var course = courseForQuiz(quiz);
    app.innerHTML = siteHeader(course) + courseNav(course) +
      '<main id="main" class="error-page" tabindex="-1">' +
        breadcrumbs([
          { label: "Courses", href: "#/" },
          { label: course.code, href: courseHash(course.id) },
          { label: "Quiz List", href: courseQuizzesHash(course.id) },
          { label: "Validation" }
        ]) +
        '<h1>This quiz cannot be opened yet</h1>' +
        '<p><strong>' + escapeHtml(title) + '</strong> has ' + problems.length + " " +
          plural(problems.length, "problem", "problems") + ' that need fixing:</p>' +
        '<ul class="problem-list">' + problems.map(function (problem) {
          return "<li>" + escapeHtml(problem) + "</li>";
        }).join("") + '</ul>' +
        '<p style="margin-top:24px"><a class="btn secondary" href="' + courseQuizzesHash(course.id) +
          '">Back to quiz list</a></p>' +
      '</main>';
    setupCourseNav();
  }

  function renderNotFound() {
    document.title = "Page not found — Mockdown Browser";
    app.innerHTML = siteHeader(null) + secondaryNav() +
      '<main id="main" class="error-page" tabindex="-1">' +
        '<h1>Page not found</h1>' +
        '<p>That route does not exist. It may have been mistyped, or the quiz may have been removed.</p>' +
        '<p><a class="btn primary" href="#/">Back to courses</a></p>' +
      '</main>';
  }

  function renderCrash(error) {
    document.title = "Something went wrong — Mockdown Browser";
    app.innerHTML = siteHeader(null) + secondaryNav() +
      '<main id="main" class="error-page" tabindex="-1">' +
        '<h1>Something went wrong</h1>' +
        '<p>The page hit an unexpected error. Your saved answers are still in this browser.</p>' +
        '<pre style="overflow:auto;padding:12px;background:#f8f8f8;border:1px solid #e7e7e7;border-radius:6px">' +
          escapeHtml(error && error.message ? error.message : String(error)) + '</pre>' +
        '<p><a class="btn primary" href="#/">Back to courses</a></p>' +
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
    ensureLayout(quiz, attempt);
    attempt.currentIndex = Math.max(0, Math.min(attempt.currentIndex || 0, quiz.questions.length - 1));
    state.quiz = quiz;
    state.course = courseForQuiz(quiz);
    state.attempt = attempt;
    document.title = quiz.title + " — Mockdown Browser";
    renderAttemptView(modal);
  }

  function renderAttemptView(modal) {
    var quiz = state.quiz;
    var attempt = state.attempt;
    var modalHtml = modal ? submitDialogHtml(quiz, attempt) : "";
    document.body.classList.add("attempt-mode");

    app.innerHTML = '<div class="attempt-page">' +
      '<div id="attempt-underlay"' + (modal ? ' inert aria-hidden="true"' : '') + '>' +
        '<header class="quiz-topbar">' +
          '<h1 class="quiz-topbar-title" title="' + escapeHtml(quiz.title) + '">' + escapeHtml(quiz.title) + '</h1>' +
          '<div class="quiz-topbar-tools">' +
            progressIconHtml() +
            timerHtml(quiz) +
            '<a class="quiz-close" id="quiz-close" href="' + quizHash(quiz.id) + '" aria-label="Close this quiz" ' +
              'title="Close quiz — answers are saved">' + ICONS.close + '</a>' +
          '</div>' +
        '</header>' +
        '<div class="attempt-layout" id="attempt-layout">' +
          navPanelHtml(quiz, attempt) +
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

  function progressIconHtml() {
    var circumference = (2 * Math.PI * 10).toFixed(3);
    return '<svg class="topbar-progress" id="topbar-progress" viewBox="0 0 24 24" aria-hidden="true">' +
      '<circle class="tp-track" cx="12" cy="12" r="10"></circle>' +
      '<circle class="tp-fill" id="topbar-progress-fill" cx="12" cy="12" r="10" ' +
        'stroke-dasharray="' + circumference + '" stroke-dashoffset="' + circumference + '"></circle>' +
    '</svg>';
  }

  function timerHtml(quiz) {
    return '<div class="quiz-timer" id="quiz-timer" role="timer" aria-live="off" ' +
      'aria-label="' + escapeHtml(timeLimitText(quiz.timeLimitMinutes)) + ' time limit">' +
      '<span class="timer-text" id="timer-text">' + formatTimer(totalSeconds(quiz.timeLimitMinutes)) + '</span>' +
      '<span class="timer-label">remaining</span>' +
    '</div>';
  }

  function navPanelHtml(quiz, attempt) {
    var total = quiz.questions.length;
    var answered = countAnswered(quiz, attempt);
    return '<aside class="quiz-nav-panel" aria-label="Question navigation">' +
      '<p class="page-label"><strong>Page 1:</strong></p>' +
      '<div class="question-nav" id="question-nav">' +
        navButtonsHtml(quiz, attempt) + '</div>' +
      '<p class="nav-answered" id="nav-answered">' + answered + ' of ' + total + ' answered</p>' +
    '</aside>';
  }

  function navButtonsHtml(quiz, attempt) {
    return paperOrder(quiz, attempt).map(function (originalIndex, displayIndex) {
      var question = quiz.questions[originalIndex];
      var answered = answerPresent(question, attempt.answers[String(originalIndex)]);
      var flagged = attempt.flagged[String(originalIndex)] === true;
      var current = displayIndex === attempt.currentIndex;
      return '<button class="qnav' + (answered ? " is-answered" : "") + (flagged ? " is-flagged" : "") +
        (current ? " is-current" : "") + '" type="button" data-jump="' + displayIndex + '"' +
        (current ? ' aria-current="step"' : "") +
        ' aria-label="Question ' + (displayIndex + 1) + (answered ? ", answered" : ", unanswered") +
        (flagged ? ", flagged" : "") + (current ? ", current" : "") + '">' +
        '<span class="qnav-num">' + (displayIndex + 1) + '</span>' +
        '<span class="qnav-status" aria-hidden="true">' + (answered ? "✓" : "--") + '</span>' +
      '</button>';
    }).join("");
  }

  function questionHtml(quiz, attempt, displayIndex) {
    var item = paperQuestion(quiz, attempt, displayIndex);
    if (!item) return "";
    var question = item.question;
    var originalIndex = item.originalIndex;
    var answer = attempt.answers[String(originalIndex)];
    var answered = answerPresent(question, answer);
    var flagged = attempt.flagged[String(originalIndex)] === true;
    var kind = state.saveStatus === "saving" ? "saving" : answered ? "saved" : "notsaved";
    var points = formatPoints(question.points) + " " + plural(Number(question.points), "point", "points");
    var topic = typeof question.topic === "string" && question.topic.trim()
      ? '<span class="topic-chip">' + escapeHtml(question.topic) + '</span>' : '';
    var body = "";

    if (question.type === "mcq") {
      var order = optionOrderFor(quiz, attempt, originalIndex);
      body = '<fieldset class="option-list"><legend class="sr-only">Question ' + (displayIndex + 1) + ' options</legend>' +
        order.map(function (optionIndex, optionPosition) {
          var option = question.options[optionIndex];
          var checked = Number.isInteger(answer) && answer === optionIndex;
          return '<label class="option' + (checked ? " is-selected" : "") + '">' +
            '<input type="radio" name="q-' + escapeHtml(attempt.id) + '-' + originalIndex + '" value="' + optionIndex + '"' +
              (checked ? " checked" : "") + ' data-option-index="' + optionIndex + '" data-option-position="' +
              optionPosition + '">' +
            '<span class="option-text">' + renderMarkdown(option) + '</span>' +
          '</label>';
        }).join("") + '</fieldset>';
    } else {
      var value = typeof answer === "string" ? answer : "";
      var words = value.trim() ? value.trim().split(/\s+/).length : 0;
      body = '<div class="written-wrap">' +
        '<label class="sr-only" for="written-' + displayIndex + '">Your answer to question ' + (displayIndex + 1) + '</label>' +
        '<textarea id="written-' + displayIndex + '" rows="7" data-written="1" ' +
          'aria-describedby="written-hint-' + displayIndex + '" placeholder="Type your answer here…">' +
          escapeHtml(value) + '</textarea>' +
        '<p class="written-hint" id="written-hint-' + displayIndex + '">' +
          '<span>Autosaves as you type · <span id="word-count">' + words + '</span> words</span>' +
          '<span>Self-marked after submission</span></p>' +
      '</div>';
    }

    return '<fieldset class="question-fieldset" data-question-index="' + originalIndex + '">' +
      '<legend class="sr-only">Question ' + (displayIndex + 1) + '</legend>' +
      '<div class="question-head">' +
        '<h2 class="question-title" id="question-title">Question ' + (displayIndex + 1) +
          ' <span class="points">(' + points + ')</span>' + topic + '</h2>' +
        saveChipHtml(kind) +
        '<button class="flag-btn' + (flagged ? " is-flagged" : "") + '" type="button" id="flag-btn" ' +
          'aria-pressed="' + (flagged ? "true" : "false") + '" aria-label="' +
          (flagged ? "Remove flag from question " : "Flag question ") + (displayIndex + 1) + '" title="' +
          (flagged ? "Remove flag" : "Flag for review") + '">' +
          '<span class="flag-icon flag-icon-outline">' + ICONS.bookmark + '</span>' +
          '<span class="flag-icon flag-icon-solid">' + ICONS.bookmarkSolid + '</span>' +
        '</button>' +
      '</div>' +
      '<div class="question-stem">' + renderMarkdown(question.stem) + '</div>' +
      body +
    '</fieldset>';
  }

  function currentAttemptItem() {
    if (!state.quiz || !state.attempt) return null;
    return paperQuestion(state.quiz, state.attempt, state.attempt.currentIndex);
  }

  function renderQuestionInto() {
    var quiz = state.quiz;
    var attempt = state.attempt;
    if (!quiz || !attempt) return;
    var index = Math.max(0, Math.min(attempt.currentIndex, quiz.questions.length - 1));
    attempt.currentIndex = index;
    var item = paperQuestion(quiz, attempt, index);
    state.saveStatus = item && answerPresent(item.question, attempt.answers[String(item.originalIndex)])
      ? "saved" : "notsaved";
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
      var item = currentAttemptItem();
      if (!item) return;
      var optionIndex = Number(input.getAttribute("data-option-index"));
      attempt.answers[String(item.originalIndex)] = optionIndex;
      region.querySelectorAll(".option").forEach(function (label) {
        label.classList.toggle("is-selected", label.contains(input));
      });
      markDirty();
      updateChrome();
    });

    region.addEventListener("input", function (event) {
      var textarea = event.target.closest("textarea[data-written]");
      if (!textarea) return;
      var item = currentAttemptItem();
      if (!item) return;
      attempt.answers[String(item.originalIndex)] = textarea.value;
      var count = $("word-count");
      if (count) count.textContent = String(textarea.value.trim() ? textarea.value.trim().split(/\s+/).length : 0);
      markDirty();
      updateChrome();
    });

    region.addEventListener("click", function (event) {
      var flag = event.target.closest("#flag-btn");
      if (!flag) return;
      var item = currentAttemptItem();
      if (!item) return;
      var key = String(item.originalIndex);
      if (attempt.flagged[key]) delete attempt.flagged[key];
      else attempt.flagged[key] = true;
      var on = attempt.flagged[key] === true;
      flag.classList.toggle("is-flagged", on);
      flag.setAttribute("aria-pressed", on ? "true" : "false");
      flag.setAttribute("aria-label", (on ? "Remove flag from question " : "Flag question ") +
        (attempt.currentIndex + 1));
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
    var close = $("quiz-close");
    if (close) close.addEventListener("click", function () { saveNow(false); });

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
      var order = paperOrder(quiz, attempt);
      nav.querySelectorAll(".qnav").forEach(function (button) {
        var i = Number(button.getAttribute("data-jump"));
        var originalIndex = order[i];
        var question = quiz.questions[originalIndex];
        var isAnswered = question && answerPresent(question, attempt.answers[String(originalIndex)]);
        var flagged = attempt.flagged[String(originalIndex)] === true;
        var isCurrent = i === index;
        button.classList.toggle("is-answered", isAnswered);
        button.classList.toggle("is-flagged", flagged);
        button.classList.toggle("is-current", isCurrent);
        var status = button.querySelector(".qnav-status");
        if (status) status.textContent = isAnswered ? "✓" : "--";
        if (isCurrent) button.setAttribute("aria-current", "step");
        else button.removeAttribute("aria-current");
        button.setAttribute("aria-label", "Question " + (i + 1) +
          (isAnswered ? ", answered" : ", unanswered") + (flagged ? ", flagged" : "") +
          (isCurrent ? ", current" : ""));
      });
    }
    var navAnswered = $("nav-answered");
    if (navAnswered) navAnswered.textContent = answered + " of " + total + " answered";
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
    var live = $("timer-live");
    if (!text || !timerNode) {
      stopTimer();
      return;
    }
    var seconds = Math.ceil(remaining / 1000);
    text.textContent = formatTimer(seconds);
    timerNode.classList.toggle("is-warning", remaining <= 300000 && remaining > 60000);
    timerNode.classList.toggle("is-danger", remaining <= 60000);

    /* The ring beside the clock is a time-remaining dial: it empties as the
       timer runs down, not as questions are answered. */
    var ring = $("topbar-progress-fill");
    var ringBox = $("topbar-progress");
    if (ring && timer.total > 0) {
      var ringCirc = 2 * Math.PI * 10;
      var fraction = Math.max(0, Math.min(1, remaining / timer.total));
      ring.setAttribute("stroke-dashoffset", String((ringCirc * (1 - fraction)).toFixed(2)));
    }
    if (ringBox) {
      ringBox.classList.toggle("is-warning", remaining <= 300000 && remaining > 60000);
      ringBox.classList.toggle("is-danger", remaining <= 60000);
    }
    if (!timer.warnedFive && remaining <= 300000 && remaining > 0 && timer.total > 300000) {
      timer.warnedFive = true;
      if (live) live.textContent = "5 minutes remaining.";
    }
    if (!timer.warnedOne && remaining <= 60000 && remaining > 0 && timer.total > 60000) {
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
      layout: clone(attempt.layout),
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
    ensureLayout(quiz, attempt);
    var course = courseForQuiz(quiz);
    state.quiz = quiz;
    state.course = course;
    state.resultEntry = attempt;
    document.title = "Results - " + quiz.title + " — Mockdown Browser";
    renderReviewView({
      quiz: quiz,
      course: course,
      attempt: attempt,
      attemptNumber: history.length,
      history: history,
      readOnly: false
    });
  }

  function renderAttemptDetail(id, attemptId) {
    var entry = findEntry(id);
    if (!entry) return renderNotFound();
    var quiz = entry.quiz;
    var problems = entry.problems || validateQuiz(quiz);
    if (problems.length) return renderInvalidQuiz(quiz, problems);
    var history = readHistory(quiz.id);
    var position = history.findIndex(function (item) { return item.id === attemptId; });
    if (position === -1) return renderNotFound();
    var attempt = history[position];
    ensureLayout(quiz, attempt);
    var course = courseForQuiz(quiz);
    state.quiz = quiz;
    state.course = course;
    state.resultEntry = attempt;
    document.title = "Attempt " + (position + 1) + " - " + quiz.title + " — Mockdown Browser";
    renderReviewView({
      quiz: quiz,
      course: course,
      attempt: attempt,
      attemptNumber: position + 1,
      history: history,
      readOnly: true
    });
  }

  function renderReviewView(options) {
    var quiz = options.quiz;
    var course = options.course;
    var attempt = options.attempt;
    var attemptNumber = options.attemptNumber;
    var history = options.history;
    var readOnly = options.readOnly === true;
    var score = computeScore(quiz, attempt);
    var crumbs = readOnly
      ? [
          { label: "Courses", href: "#/" },
          { label: course.code, href: courseHash(course.id) },
          { label: "Quiz List", href: courseQuizzesHash(course.id) },
          { label: "Submissions", href: submissionsHash(quiz.id) },
          { label: "Attempt " + attemptNumber }
        ]
      : [
          { label: "Courses", href: "#/" },
          { label: course.code, href: courseHash(course.id) },
          { label: "Quiz List", href: courseQuizzesHash(course.id) },
          { label: "Results" }
        ];
    var banner = readOnly
      ? '<section class="submission-banner">' +
          submissionIcon() +
          '<div><p class="eyebrow">Attempt review</p>' +
            '<h1>Attempt ' + attemptNumber + ' review</h1>' +
            '<p class="sub-title">' + escapeHtml(quiz.title) + '</p>' +
            '<p class="attempt-meta">Attempt ' + attemptNumber + ' · submitted ' +
              escapeHtml(formatLongDate(attempt.submittedAt)) +
              ' · <span class="attempt-percent">' + Math.round(score.percent) + '%</span></p></div>' +
        '</section>'
      : '<section class="submission-banner">' +
          submissionIcon() +
          '<div><p class="eyebrow">Submission complete</p>' +
            '<h1>Quiz submitted — Attempt ' + attemptNumber + '</h1>' +
            '<p class="sub-title">' + escapeHtml(quiz.title) + ' · submitted ' + escapeHtml(formatDate(attempt.submittedAt)) +
              (attempt.autoSubmitted ? ' · auto-submitted when the timer expired' : '') + '</p></div>' +
        '</section>';
    var actions = readOnly
      ? '<div class="results-actions">' +
          '<a class="btn secondary" href="' + submissionsHash(quiz.id) + '">Back to Submissions</a>' +
        '</div>'
      : resultsActionsHtml(quiz, history);
    var reviewNote = readOnly
      ? 'Multiple-choice answers are marked automatically. Written answers were self-assessed when the attempt was submitted.'
      : 'Multiple-choice answers are marked automatically. Written answers are self-assessed.';

    app.innerHTML = siteHeader(course) + courseNav(course) +
      '<main id="main" class="results-page' + (readOnly ? ' is-readonly' : '') + '" tabindex="-1">' +
        breadcrumbs(crumbs) +
        banner +
        scoreCardHtml(quiz, score, readOnly) +
        actions +
        '<div class="review-heading"><h2>Question review</h2>' +
          '<p>' + reviewNote + '</p></div>' +
        '<div class="review-list" id="review-list">' +
          paperOrder(quiz, attempt).map(function (originalIndex, displayIndex) {
            return reviewCardHtml(quiz, attempt, originalIndex, score, displayIndex + 1, readOnly);
          }).join("") +
        '</div>' +
      '</main>';

    setupCourseNav();
    if (readOnly) return;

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
        var order = paperOrder(quiz, state.resultEntry);
        var displayIndex = -1;
        for (var i = 0; i < order.length; i += 1) {
          if (order[i] === index) { displayIndex = i; break; }
        }
        card.outerHTML = reviewCardHtml(quiz, state.resultEntry, index,
          computeScore(quiz, state.resultEntry), displayIndex + 1, false);
      }
      updateScoreSummary(quiz, state.resultEntry);
      var fresh = document.querySelector('[data-review-index="' + index + '"] [data-self-mark="' + (value ? "yes" : "no") + '"]');
      if (fresh) fresh.focus();
    });
  }

  function renderNoResults(quiz) {
    document.title = "No result yet — Mockdown Browser";
    var course = courseForQuiz(quiz);
    app.innerHTML = siteHeader(course) + courseNav(course) +
      '<main id="main" class="error-page" tabindex="-1">' +
        breadcrumbs([
          { label: "Courses", href: "#/" },
          { label: course.code, href: courseHash(course.id) },
          { label: "Quiz List", href: courseQuizzesHash(course.id) },
          { label: "Results" }
        ]) +
        '<h1>No submitted attempt yet</h1>' +
        '<p>There is no result to show for <strong>' + escapeHtml(quiz.title) + '</strong>. Start the quiz first, then submit it.</p>' +
        '<p><a class="btn primary" href="' + quizHash(quiz.id) + '">Go to the quiz summary</a></p>' +
      '</main>';
    setupCourseNav();
  }

  function submissionIcon() {
    return '<svg class="submission-icon" viewBox="0 0 144 144" aria-hidden="true"><use href="#i-submission"/></svg>';
  }

  function scoreCardHtml(quiz, score, readOnly) {
    var note = readOnly ? lockedSelfMarkNote(score) : selfMarkNote(score);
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
      '<p class="self-mark-note" data-self-note>' + note + '</p>' +
    '</section>';
  }

  function lockedSelfMarkNote(score) {
    if (!score.writtenCount) return "This paper has no written responses, so every mark is automatic.";
    return "Written answers were self-assessed for this attempt. Self-marks are locked in a past attempt.";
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
    var course = courseForQuiz(quiz);
    return '<div class="results-actions">' +
      '<button class="btn primary" type="button" id="retake-quiz"' + (canRetake ? "" : " disabled") +
        (canRetake ? "" : ' title="No attempts remaining"') + '>Retake Quiz</button>' +
      '<a class="btn secondary" href="' + courseQuizzesHash(course.id) + '">Back to Quiz List</a>' +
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

  function reviewCardHtml(quiz, entry, index, score, displayNumber, readOnly) {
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
      ? reviewOptionsHtml(question, answer, optionOrderFor(quiz, entry, index))
      : writtenReviewHtml(question, answer, index, mark, readOnly);

    var explanation = typeof question.explanation === "string" && question.explanation.trim()
      ? '<div class="explanation"><h4>Explanation</h4>' + renderMarkdown(question.explanation) + '</div>'
      : "";

    return '<article class="review-card" data-review-index="' + index + '">' +
      '<header>' + statusIcon(kind, statusLabel) +
        '<h3>Question ' + displayNumber + '</h3>' + note +
        '<span class="review-points">' + formatPoints(earned) + ' / ' + formatPoints(points) + " " +
          plural(points, "point", "points") + '</span>' +
      '</header>' +
      '<div class="review-body">' +
        '<div class="review-stem">' + renderMarkdown(question.stem) + '</div>' +
        body + explanation +
      '</div>' +
    '</article>';
  }

  function reviewOptionsHtml(question, answer, order) {
    return '<div class="review-options">' + order.map(function (optionIndex) {
      var option = question.options[optionIndex];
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

  function writtenReviewHtml(question, answer, index, mark, readOnly) {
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
      (readOnly
        ? '<p class="readonly-mark">' + (mark === true ? 'Self-marked correct when this attempt was reviewed.' :
            mark === false ? 'Self-marked missed when this attempt was reviewed.' :
            'This written answer was not self-marked.') + '</p>'
        : '<div class="self-mark"><span>Self-mark:</span>' +
            '<button type="button" data-self-mark="yes" data-index="' + index + '" aria-pressed="' +
              (mark === true ? "true" : "false") + '"' + (mark === true ? ' class="is-active"' : "") +
              '>I got this ✓</button>' +
            '<button type="button" data-self-mark="no" data-index="' + index + '" aria-pressed="' +
              (mark === false ? "true" : "false") + '"' + (mark === false ? ' class="is-active"' : "") +
              '>I missed this ✗</button>' +
          '</div>') +
      keywordHtml;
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
    var item = currentAttemptItem();
    var question = item && item.question;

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

  function selectOption(position) {
    var input = document.querySelector('#question-region input[type=radio][data-option-position="' + position + '"]');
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
    version: "3.0.0",
    getState: function () { return state; },
    computeScore: computeScore,
    validateQuiz: function (raw) { return validateQuiz(normalizeQuiz(raw)); },
    normalizeQuiz: normalizeQuiz,
    randomizeFlags: randomizeFlags,
    buildLayout: buildLayout,
    ensureLayout: ensureLayout,
    paperOrder: paperOrder
  };
})();
