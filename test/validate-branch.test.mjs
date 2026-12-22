import test from "node:test";
import assert from "node:assert/strict";
import { loadScript } from "./helpers.mjs";

const { ctx } = loadScript();
const { validateBranch_ } = ctx;

const VALID_BRANCHES = [
  "archive",
  "feature/my-branch",
  "feature/v1.0",
  "feature/a.b/c",
  "foo.locked",
  "foo./bar",
  "foo/-bar",
  "a@b",
  "@",
  "a}",
  "a!b",
  "sync/2026-12",
];

const INVALID_BRANCHES = [
  // Empty / non-string
  "",
  null,
  undefined,
  // Reserved / default
  "main",
  "master",
  "HEAD",
  // Leading/trailing slashes, dots, dashes
  "-foo",
  "/foo",
  "foo/",
  "foo//bar",
  "foo.",
  "foo/bar.",
  ".hidden",
  "foo/.hidden",
  "foo/.",
  "foo/..",
  // Forbidden sequences and suffixes
  "foo..bar",
  "foo/bar..baz",
  "a@{b}",
  "@{u}",
  "foo.lock",
  "foo.lock/bar",
  "foo/bar.lock",
  // Whitespace and forbidden characters
  " ",
  "a b",
  "a\tb",
  "a\nb",
  "foo~1",
  "foo^1",
  "foo:bar",
  "foo?bar",
  "foo*bar",
  "foo[0]",
  "foo\\bar",
  "foo\x00bar",
  "foo\x1fbar",
  "foo\x7fbar",
];

test("validateBranch_ accepts valid branch names", () => {
  for (const name of VALID_BRANCHES) {
    assert.doesNotThrow(() => validateBranch_(name), `expected valid: ${JSON.stringify(name)}`);
  }
});

test("validateBranch_ rejects invalid branch names per git check-ref-format rules", () => {
  for (const name of INVALID_BRANCHES) {
    assert.throws(() => validateBranch_(name), /BRANCH/, `expected invalid: ${JSON.stringify(name)}`);
  }
});
