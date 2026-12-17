# Working on LXD Tools

## Repository and architecture

This is a Manifest V3 browser extension for Unity Environmental University's
Learning Experience Designers using Canvas. It targets Chrome-family browsers
and Firefox. It is not a standalone web app: most UI runs inside authenticated
Canvas pages, with separate extension popup and search pages.

- `webpack.config.js` defines the entry points and generated manifests.
  `manifest.source.json` defines content-script routes, permissions, and browser
  identities. Keep these in sync when adding an entry point.
- `src/background/` handles extension messages and privileged browser operations.
  `src/content/` contains injected page helpers and course navigation.
- `src/popup/` and `src/search/` are extension pages; search integrates with LISA.
- `src/ui/` contains Canvas page integrations, including syllabus import,
  course navigation, modules, and SpeedGrader tools.
- `src/publish/` handles Blueprint publishing, migrations, profile content, and
  course validations/fixes. Validation contracts and registration live under
  `src/publish/fixesAndUpdates/validations/`; follow the active registry rather
  than assuming every validation file is enabled. `validations/index.ts` is the
  active registry, and each category folder's `index` is a registry too.
  `courseSpecific/index.ts` has its validations switched off, and
  `references/index.ts` is intentionally empty. See "Validation layout" below.
- `src/reporting/` and `src/admin/` contain reporting and administrative UI.
- State management is per feature (for example, `src/reporting/` has its own Redux
  store); follow the affected feature's existing pattern.
- `@ueu/ueu-canvas` supplies Canvas API models and request utilities. It is an npm
  dependency, not source maintained in this repository. Check its installed
  declarations before assuming an export exists. `src/canvasInstances.ts`
  defines configurable Canvas origins/accounts.

## Validation layout

Each validation category folder under `src/publish/fixesAndUpdates/validations/`
(for example `courseContent/` and `assignments/`) follows one pattern:

- Each validation lives in its own file, named for the validation
  (`assignmentRubricPointsValidation.ts`), next to the registry. It exports
  the validation object and any helpers its tests need. It does not
  `export default` a list.
- The folder's `index.ts(x)` is a registry only: it imports validations and
  default-exports the array of them. It holds no validation logic.
- Tests go in the folder's `__tests__/` directory and import the validation
  file directly (`../assignmentRubricPointsValidation`), not the registry.
- `validations/index.ts` spreads each category registry into the single list
  the extension runs. A validation is active only if it is reachable from there.

## Setup and builds

Use npm and the committed `package-lock.json`; CI uses Node.js 24. The toolchain
(ESLint 10, jsdom 27) needs Node.js 20.19+, 22.13+, or 24+. Run `npm ci`
after switching to a branch with different dependencies. Do not change source
to work around an outdated `node_modules` installation.

| Command | Behavior |
| --- | --- |
| `npm run build` | Production build, minification and TypeScript checking; writes to `dist/` inside the repository. |
| `npm run build:dev` | Development build in `dist-dev/` inside the repository, with a separate local extension identity. |
| `npm run watch` | Development watcher writing to `dist/`; retains the normal extension identity. |
| `npm run watch:dev` | Development watcher writing to `dist-dev/`, using the separate local identity. |

Output paths resolve against the repository directory, not the shell working directory.
Both output folders are git-ignored and excluded from ESLint in `eslint.config.mjs`.
`BUILD_OUTPUT_DIR` can override the output path, but the separate local identity is
selected only for the exact `dist-dev/` override used by the dev scripts.
Development builds transpile without type checking; run `npm run typecheck`
separately. Generated artifacts are ignored; edit sources, not bundles. Version
values in the generated manifest and update manifests come from `package.json`.

Load the relevant output folder as an unpacked extension. After rebuilding,
reload that extension in the browser's extension manager and refresh existing
Canvas tabs. If the browser shows an old version, check the loaded folder and
its `manifest.json`; a successful build does not reload installed extensions.
Older builds wrote to a sibling `../dist/`; if the browser still loads that folder,
reload the extension from the in-repo output instead. Check for duplicate
installations before changing the output path. Each checkout or worktree has its
own output folders, so builds from different worktrees do not overwrite each
other, but each must be loaded as its own unpacked extension.

## Validation

- `npm test -- --runInBand` runs Jest once with a single worker. For focused
  checks, use `npm test -- --runInBand --runTestsByPath <test-file>`.
- `npm run typecheck` runs TypeScript without emitting files.
- `npm run lint` runs the flat ESLint configuration in `eslint.config.mjs`.
- `npm run knip` runs Knip, which reports unused files, exports, and
  dependencies. Its configuration is `knip.json`.
- `npm run check` runs tests, typecheck, lint, and Knip in sequence, stopping at the first
  failure. It mirrors the steps in `push-test.yaml`, so run it before pushing. Keep it in
  sync with that workflow if either changes. It does not run `npm ci` or a build.
- `npm run build` verifies the production bundles and manifest transforms.

`lint` and `typecheck` print a short "passed" message on success, so a clean run
is unambiguous. `knip` prints nothing when it finds nothing.

CI runs tests, lint, type checking, and Knip on pushes; the PR build workflow also
builds and uploads an unsigned extension. Run checks appropriate to code changes
and report actual failures, including existing failures, rather than claiming a
successful build proves tests pass. Documentation-only changes need link/path
review, not new implementation tests.

When Knip reports something that is intentional, record that rather than
deleting it. `knip.json` lists extra entry points under `entry` (including
`src/index.ts`, which is kept deliberately even though nothing imports it, and the
validation registries), files kept on purpose under `ignoreFiles`, and
dependencies it cannot see being used under `ignoreDependencies` (for example,
`assert`, which Knip reads as the Node built-in while webpack bundles the npm
package of the same name). Note that setting
`entry` replaces Knip's default entry patterns, so keep `src/index.ts` listed. An
export kept on purpose is tagged `/** @lintignore */`. A leading underscore on a
variable silences ESLint but does not make unused code intentional.

Property-based tests (fast-check, such as `syncSyllabus.property.test.ts`) run
100 cases per property by default. Set `FC_NUM_RUNS` for a deeper pass after
changing the code they cover, for example
`FC_NUM_RUNS=500 npm test -- --runInBand --runTestsByPath <test-file>`.

Jest uses jsdom, ts-jest, aliases from `tsconfig.json`, shared fixtures under
`src/__mocks__/`, and a browser API mock in `src/__mocks__/runtime.ts`.
Tests generally sit beside the feature or in its `__tests__/` directory.
For DOM or extension lifecycle changes, also verify the relevant browser flow
on a designated test course. Do not run course mutations against production
courses just to validate a change.

## Implementation conventions

TypeScript is strict; reuse the existing `@/` and `@publish/` aliases and nearby
React/Bootstrap patterns. Prefer existing Canvas models and request helpers,
including `src/fetch/apiWriteConfig.ts`, over duplicating API plumbing. Canvas
requests use the browser's authenticated session and CSRF handling, not a new
standalone API key. Preserve the selected Canvas instance when constructing
links and requests.

Parse fetched Canvas HTML with `parseHtmlInert` from `src/utils/html.ts` when
inspecting or transforming it. Inert parsing is not sanitization for rendering
untrusted HTML. Validate URL origins/hostnames structurally rather than checking
whether a raw URL contains a trusted hostname. Keep browser message handlers,
content scripts, and service-worker contexts distinct.

## Changes and releases

Work on a feature/fix branch, preferably in a separate worktree when the main
checkout needs to stay unchanged. Preserve unrelated user files and changes.
Record changes in the `[Unreleased]` section of `CHANGELOG.md`. A `release/x.y.z`
branch holds the work done after `vx.y.z` shipped, up to the next release, so
everything you change on it belongs under `[Unreleased]`, not in a version
section that has already been released. Past version sections are history; leave
them alone. User-facing changes go under Added/Changed/Fixed, and build, tooling,
and cleanup work goes under Internal. Write entries in plain, friendly language
that says what changed for the reader.

Use `.github/workflows/` as the authority for current automation:

- `push-test.yaml`: tests, lint, types, and Knip on pushes.
- `build-testing.yml`: PR/manual unsigned builds; artifacts come from
  `lxd-tools/dist-unpacked` (the key-less `npm run build:unpacked` build) because
  Actions checks out the source into `lxd-tools/` and webpack writes inside it.
- `main-deploy.yml`: production signing, R2 uploads/pruning, build-repository
  sync, release branches, and GitHub Releases (tag, changelog notes, and
  build assets) on eligible pushes/manual runs from main.
- `version-check.yml`: requires a changed package version for applicable PRs
  into main, and that both version fields in `package-lock.json` match
  `package.json`; Markdown/YAML-only and release-tools-only changes are excluded.

Bump versions with `npm version <version>` (or `patch`/`minor`/`major`), never by
hand-editing `package.json`: it updates `package.json` and both lockfile version
fields (`version` and `packages[""].version`) together. The repo's `.npmrc` sets
`git-tag-version=false`, so it makes no commit or tag; `main-deploy.yml` creates
the `v`-prefixed release tag (e.g. `v3.3.1`) and GitHub Release. Keep tokens out of `.npmrc`.

Do not remind the user about version bumps, changelog entries, or other release
housekeeping in routine task summaries. The developer already knows the release
process. Mention it only when they ask, or when a change would actually fail
`version-check.yml` and they are about to open or merge a PR.

Keep build, packaging, artifact discovery, and distribution-copy paths aligned
when changing output locations. Release tools have their own lockfile under
`.github/release-tools/`. See `docs/BUILD_PROCESS.md` for deployment details and
`docs/SYLLABUS_SYNC.md` for syllabus behavior. `README.md` is the user-facing install
guide (it is also copied into the built extension); developer setup and release steps
are in `CONTRIBUTING.md`.

Signing, publishing, deployment dispatch, and merging are separate actions from building or opening a PR. Keep private signing keys, tokens, `.env` files, and browser/session data out of commits and artifacts.
