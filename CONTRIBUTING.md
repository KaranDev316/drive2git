# Contributing

Contributions are welcome. Keep changes focused, English-only, and backed by automated tests.

## Development requirements

- Node.js 22.12 or newer (for running `npm test`, `node --test test/`, and the offline quickstart demo; `npm test` also works on earlier Node 22.x releases).
- No npm runtime dependencies. The tests and the demo run without installing anything; only the linter ([ESLint](https://eslint.org/)) is installed from npm, and it needs Node.js 22.13 or newer.
- All runtime code in `src/Code.gs` must run under Google Apps Script's V8 runtime using only built-in Apps Script services (`DriveApp`, `UrlFetchApp`, `Utilities`, `LockService`, `PropertiesService`, `ScriptApp`, `console`).

## Running tests locally

```bash
npm test
node --check < src/Code.gs
node --test test/
node examples/local-demo.mjs
```

These commands run completely offline with zero network calls and zero credentials.

The linter is separate. It downloads ESLint once, at the versions fixed in `package-lock.json`, and fails on any warning:

```bash
npm ci --ignore-scripts
npm run lint
```

## Coding guidelines

1. **JSDoc and tests**: every public function in `src/Code.gs` must include a JSDoc docstring with parameter and return types, plus unit/integration test coverage in `test/code.test.mjs`.
2. **Minimal OAuth scopes**: avoid adding Google OAuth scopes to `src/appsscript.json` unless strictly required and explicitly documented in `README.md` and `SECURITY.md`.
3. **No real secrets or identifiers**: never commit real GitHub tokens, real Google Drive file/folder IDs, personal email addresses, or real chat exports. Use tiny synthetic fixtures and obvious placeholders only.
4. **Respect service terms**: never add code that bypasses GitHub or Google Apps Script quotas, rate limits, or access controls.
5. **Deterministic output**: keep `render_()` deterministic (no wall-clock timestamps) so unchanged chats never trigger redundant commits.

## Pull request checklist

- [ ] `npm test` and `node --test test/` pass on Node 22.12 or newer.
- [ ] `node --check < src/Code.gs` passes.
- [ ] `node examples/local-demo.mjs` runs cleanly.
- [ ] `npm run lint` reports nothing.
- [ ] New behavior and bug fixes have regression tests in `test/code.test.mjs`.
- [ ] Documentation (`README.md`, `docs/DESIGN.md`, `SECURITY.md`) reflects any property, scope, or behavior changes.

## Changelog line

Please do not edit `CHANGELOG.md` in a pull request. Instead, fill in the
"Changelog line" section of the pull request description with one sentence
for users, or `none` for tests, CI and docs-only changes. The maintainer adds
these lines to `CHANGELOG.md` at release time, so pull requests merged on the
same day never conflict there.

## Recognition

Every merged pull request is credited in [CONTRIBUTORS.md](CONTRIBUTORS.md) and
in the release notes, and issue reports, reviews and discussion count as
contributions too. [GOVERNANCE.md](GOVERNANCE.md#recognition) has the details.

## Code of Conduct

Everyone who takes part in this project is expected to follow the [Code of Conduct](CODE_OF_CONDUCT.md).
