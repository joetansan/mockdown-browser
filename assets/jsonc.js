/* ==========================================================================
   Mockdown Browser — shared JSONC parser.

   One implementation, used by both the browser app (classic <script>) and
   tools/build-registry.mjs (Node CommonJS require). It accepts:
     - a leading UTF-8 BOM
     - line comments (two slashes) and block comments (slash-star ... star-slash)
     - trailing commas before a closing brace or bracket
   Comments and commas inside strings are never touched, and every removed
   character is replaced by a space while newlines are preserved, so the line
   number reported by JSON.parse still matches the original file.
   ========================================================================== */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MockdownJSONC = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function JsoncError(message, line, column) {
    this.name = "JsoncError";
    this.message = message;
    this.line = line || 1;
    this.column = column || 1;
    if (Error.captureStackTrace) Error.captureStackTrace(this, JsoncError);
    else this.stack = new Error(message).stack;
  }
  JsoncError.prototype = Object.create(Error.prototype);
  JsoncError.prototype.constructor = JsoncError;

  function countLine(text, position) {
    var line = 1;
    var column = 1;
    var limit = Math.max(0, Math.min(position, text.length));
    for (var i = 0; i < limit; i += 1) {
      if (text.charAt(i) === "\n") { line += 1; column = 1; }
      else column += 1;
    }
    return { line: line, column: column };
  }

  function makeError(message, line, column) {
    return new JsoncError("Line " + line + ": " + message, line, column);
  }

  /* Replaces comments with spaces without disturbing string literals or line
     numbers. Throws JsoncError for an unterminated block comment. */
  function stripComments(text) {
    var source = String(text);
    var out = "";
    var inString = false;
    var escaped = false;
    var line = 1;
    for (var i = 0; i < source.length; i += 1) {
      var ch = source.charAt(i);
      var next = source.charAt(i + 1);

      if (inString) {
        out += ch;
        if (escaped) escaped = false;
        else if (ch === "\\") escaped = true;
        else if (ch === "\"") inString = false;
        if (ch === "\n") line += 1;
        continue;
      }

      if (ch === "\"") {
        inString = true;
        out += ch;
        continue;
      }

      if (ch === "/" && next === "/") {
        out += "  ";
        i += 1;
        while (i + 1 < source.length) {
          var lineChar = source.charAt(i + 1);
          if (lineChar === "\n" || lineChar === "\r") break;
          // Keep the character count stable for error positions.
          out += " ";
          i += 1;
        }
        continue;
      }

      if (ch === "/" && next === "*") {
        var startLine = line;
        out += "  ";
        i += 2;
        var closed = false;
        for (; i < source.length; i += 1) {
          var blockChar = source.charAt(i);
          if (blockChar === "\n") { out += "\n"; line += 1; continue; }
          if (blockChar === "\r") { out += "\r"; continue; }
          if (blockChar === "*" && source.charAt(i + 1) === "/") {
            out += " ";
            i += 1;
            closed = true;
            break;
          }
          out += " ";
        }
        if (!closed) throw makeError("Unterminated block comment.", startLine, 1);
        continue;
      }

      if (ch === "\n") line += 1;
      out += ch;
    }
    return out;
  }

  /* Replaces a trailing comma before } or ] with a space. Assumes comments
     have already been removed; string literals are still respected. */
  function stripTrailingCommas(text) {
    var out = "";
    var inString = false;
    var escaped = false;
    for (var i = 0; i < text.length; i += 1) {
      var ch = text.charAt(i);
      if (inString) {
        out += ch;
        if (escaped) escaped = false;
        else if (ch === "\\") escaped = true;
        else if (ch === "\"") inString = false;
        continue;
      }
      if (ch === "\"") { inString = true; out += ch; continue; }
      if (ch === ",") {
        var j = i + 1;
        while (j < text.length && /\s/.test(text.charAt(j))) j += 1;
        var after = text.charAt(j);
        if (after === "}" || after === "]") { out += " "; continue; }
      }
      out += ch;
    }
    return out;
  }

  function clean(text) {
    var source = String(text == null ? "" : text);
    // Replace (rather than remove) the BOM so report positions stay aligned.
    if (source.charCodeAt(0) === 0xFEFF) source = " " + source.slice(1);
    return stripTrailingCommas(stripComments(source));
  }

  function lineFromParseError(cleaned, error) {
    var message = error && error.message ? String(error.message) : "Invalid JSON.";
    var match = /position\s+(\d+)/i.exec(message);
    if (match) {
      var spot = countLine(cleaned, Number(match[1]));
      return { line: spot.line, column: spot.column, message: message };
    }
    match = /line\s+(\d+)\s+column\s+(\d+)/i.exec(message);
    if (match) {
      return { line: Number(match[1]), column: Number(match[2]), message: message };
    }
    return { line: 1, column: 1, message: message };
  }

  function parseJsonc(text) {
    var cleaned;
    try {
      cleaned = clean(text);
    } catch (error) {
      if (error instanceof JsoncError) throw error;
      throw makeError(error && error.message ? error.message : "Could not read the file.", 1, 1);
    }
    try {
      return JSON.parse(cleaned);
    } catch (error) {
      var spot = lineFromParseError(cleaned, error);
      var tidy = String(spot.message)
        .replace(/\s+in JSON at position \d+.*$/i, "")
        .replace(/\s+at position \d+.*$/i, "")
        .replace(/^JSON\.parse:\s*/i, "")
        .trim();
      throw makeError(tidy || "Invalid JSON.", spot.line, spot.column);
    }
  }

  function parse(text) { return parseJsonc(text); }

  return {
    parse: parse,
    parseJsonc: parseJsonc,
    clean: clean,
    stripComments: stripComments,
    stripTrailingCommas: stripTrailingCommas,
    JsoncError: JsoncError
  };
});
