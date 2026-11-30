#!/usr/bin/env node
/**
 * Dependency-free checks for the shared JSONC parser.
 * Usage: node tools/test-jsonc.mjs
 */
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const jsonc = require("../assets/jsonc.js");
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");

let checks = 0;
let failures = 0;
function check(label, condition, extra = "") {
  checks += 1;
  if (condition) return;
  failures += 1;
  console.error(`✖ ${label}${extra ? ` — ${extra}` : ""}`);
}
function expectLine(label, text, expectedLine) {
  try {
    jsonc.parse(text);
    check(label, false, "expected a parse error");
  } catch (error) {
    check(label, error.line === expectedLine, `line ${error.line}, expected ${expectedLine}: ${error.message}`);
    check(`${label} (message)`, /^Line \d+: /.test(error.message), error.message);
  }
}

/* The three diagnostics fixtures that must import despite their quirks. */
const diagnostics = [
  "diagnostics-v0.1.0-alpha - Copy.json",
  "diagnostics-v0.1.0-alpha.json",
  "diagnostics-v0.1.0-alpha-10secs.json",
];
for (const file of diagnostics) {
  const text = await readFile(join(root, "quizzes", file), "utf8");
  try {
    const quiz = jsonc.parse(text);
    check(`${file}: parses`, quiz && typeof quiz.id === "string");
    check(`${file}: linked to a course`, quiz.courseId === "gen606", quiz.courseId);
    check(`${file}: keeps questions`, Array.isArray(quiz.questions) && quiz.questions.length === 3);
  } catch (error) {
    check(`${file}: parses`, false, error.message);
  }
}

/* Catalogue also uses comments and a trailing comma. */
const courses = await readFile(join(root, "courses.json"), "utf8");
try {
  const parsed = jsonc.parse(courses);
  check("courses.json: catalogue has at least the six sample courses", Array.isArray(parsed.courses) && parsed.courses.length >= 6);
  check("courses.json: unique ids", new Set(parsed.courses.map((course) => course.id)).size === parsed.courses.length);
} catch (error) {
  check("courses.json: parses", false, error.message);
}

/* URL-looking strings must survive the scanner untouched. */
const urlSample = [
  "\uFEFF{",
  "  // a line comment",
  '  "home": "https://lms.example.edu/a//b",',
  '  "wild": "/* not a comment */",',
  '  "quote": "a \\" // still inside the string",',
  "  /* a block",
  "     comment */",
  '  "list": [1, 2, 3,],',
  "}",
].join("\n");
const urlResult = jsonc.parse(urlSample);
check("url with // preserved", urlResult.home === "https://lms.example.edu/a//b", urlResult.home);
check("/* */ in string preserved", urlResult.wild === "/* not a comment */", urlResult.wild);
check("escaped quote + // preserved", urlResult.quote === 'a " // still inside the string', urlResult.quote);
check("trailing comma removed", urlResult.list.length === 3);

expectLine("malformed object reports the failing line", '{\n  "a": 1\n  "b": 2\n}\n', 3);
expectLine("unterminated block comment reports its start line", '{\n  "a": 1,\n  /* oops\n}\n', 3);

if (failures) {
  console.error(`\n✖ ${failures} of ${checks} JSONC checks failed.`);
  process.exit(1);
}
console.log(`✔ ${checks} JSONC checks passed, including all ${diagnostics.length} diagnostics files.`);
