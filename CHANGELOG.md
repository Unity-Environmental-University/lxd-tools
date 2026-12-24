# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

### Changed

- Removed the rubric organize tool from rubric pages, since Canvas now offers this natively.
- The SpeedGrader export buttons are now smaller and sit to the left of the "Graded" count. On narrow windows (1350px or less) they stack vertically.
- Share section detection across syllabus sync and import so callout, content-container, and bare-heading layouts preserve the course’s learning materials and correctly place imported content.

### Fixed

- Set Bios replaces the existing instructor column on legacy Home pages without adding a nested box that can collapse the desktop layout.

- Set Bios previews the selected page and checks that the biography fits before saving. Across Canvas instances, it finds instructor pages by layout, falls back to Home when needed, and skips ambiguous matches.
- Set Bios recognizes the separate Meet Your Instructor page in older Career Edge courses before falling back to Home.
- Manage Sections now loads when a section has neither a module start date nor dated assignments.
- Set Bios now reads tagged Faculty Bios pages the same way as manual search. If the Faculty Bios course cannot be found, Manage Sections identifies the current Canvas site and suggests what to check.
- The SpeedGrader export buttons appear again. Canvas changed the SpeedGrader header, so the extension could no longer find where to put them; it now waits for the header to load and re-adds the buttons if Canvas redraws it.
- Added check to package.json scripts to quickly run all tests and checks that the push action runs.

### Internal

## 3.3.3

### Changed

- ueu-canvas bumped to handle the CE term name.
- The unpacked build zip on each GitHub Release now gets its own Chrome extension ID instead of the managed one, so it is no longer blocked by policy when it isn't the managed install. The release no longer includes the Chrome `.crx`, which browsers wouldn't install from there; it is still published to the Cloudflare downloads for the managed install.

### Internal

- Added `npm run build:unpacked`, which writes a key-less build to `dist-unpacked/` for the release zip.
- Fixed the open Dependabot alerts in the release tools (`cross-spawn`, `node-forge` and `css-what`) by updating their lockfile and pinning `css-what` to a patched version.
- Pull request test builds now use the key-less unpacked build too, so the downloadable artifact can be loaded without clashing with the managed extension.

## 3.3.2

### Added

- Resurfaced export across sections button for speed grader
- New `CE "How do I earn it" pages` validation for career institute courses. It finds "How do I earn it" pages that link to the DE badges page or say "DE", and the fix points the link to the CE badges page and changes "DE" to "CE" in the page text.
- New `"to to" typo` validation. It finds "How do I earn it" pages with the doubled word "to to", and the fix removes the extra "to".
- Validation comparing assignment points to rubric point value

### Changed

- The Update Start Date panel no longer flickers or resets (losing a date you had picked) while validations run.
- Fixed a false "Start date mismatch" error that appeared right after a successful start date change, until the page was refreshed. The panel was comparing against a stale copy of the syllabus. For the same reason, changing the start date after another syllabus change (such as Sync Syllabus) in the same window now builds on the current syllabus instead of the old one.

### Internal

- Made the extension smaller. Replaced the `assert` package (about 1 MB of source in every bundle) with the tiny version that now ships in `@ueu/ueu-canvas`, and moved React, `@ueu/ueu-canvas`, the datepicker libraries, and the polyfills that several Canvas page scripts shared into common files under `js/shared/`, so each is included once instead of once per script. The generated manifest lists those files automatically.
- Installed knip
- Got rid of unused dependencies, exports, types, and files
- Removed old kaltura migration files that were sitting unused since 2024.
- Stopped the Admin results panels and the Blueprint publish interface from being remounted on every re-render. They were components declared inside other components, so React treated them as new each time and reset their state.
- Renamed the local development build folder from `lxd-extension-build/` to `dist-dev/`. `npm run build:dev` and `npm run watch:dev` now write there, still with the separate local extension identity. If you loaded the old folder as an unpacked extension, load `dist-dev/` instead.

## 3.3.1

### Changed

- "Set Selected Bios" now updates only the sections that are checked. It used to rewrite the profile page on every section.
- Set Bios now shows the error for every section that fails, not only the last one.
- Publish and Set Bios skip sections that have no course id and name them in the status message, instead of sending "undefined" to Canvas. Unchecked sections are no longer counted in the "Published N sections" message.
- If publishing fails, or the section list can't be refreshed afterwards, the section manager now shows the error. Before, it stayed stuck on loading.
- Course eval validation handles the scenario where more than one module has Module 5 in the title. It picks the one containing Learning Materials, and reports that attention is needed if none or several do.
- The Course Evaluation page added by the course eval validation now has a "must view" completion requirement in its module.
- Canvas fetch errors are now surfaced instead of leaving screens stuck or failing silently:
  - Reporting (courses, enrollments, instructors, terms) sets a failed status and rethrows.
  - Admin course search stops the searching indicator and keeps the results found so far.
  - SpeedGrader "Rubrics:Term" export shows an error message if retrieving data fails.
  - Async effects log errors rather than causing unhandled rejections.
- The Kaltura size validation reports "LTI endpoint not found" only for a 404. Other failures (401, 403, 5xx) now show the actual error.
- The reporting instructor fetch now passes the teacher enrollment filter, so it only returns teachers.
- The "Lock All" button on the modules page now checks blueprint status by calling `course.isBlueprint()`; before, it always appeared.
- Fixed Reporting "Find Users" sending an endless stream of roster requests to Canvas. Each course's teachers are now requested once, only teachers (not every enrolled user) are requested, and only for the account's courses in the selected terms.
- Reporting no longer saves course rosters, enrollments or course data in the browser's storage; only terms and account ids are kept. Rosters saved by earlier versions are cleared on first use.
- Fixed Reporting dropping or duplicating courses and enrollments, and the Find Users list not showing instructors.
- Fixed "Loading Courses..." getting stuck in Reporting.

### Internal

- Write production and development extension builds inside the source repository; align packaging and CI artifact paths with the new locations.
- AGENTS.md file added.
- Legacy publish script removed from repo and package scripts.
- Introduce a package-lock version check into the version-check workflow
- Add .npmrc file that sets git-tag-version to false to make npm version only bump version number in package and package-lock without a commit or a tag.
- Update documentation to instruct the use of npm version.
- The section manager checks blueprint status with `course.isBlueprint()` instead of testing the method itself, which was always truthy.
- Stop treating refreshed Course objects as changed when all sections remain selected in Publish Interface.
- The `build:dev` script and the webpack output default and local-identity check now use in-repo paths (`dist/`, `lxd-extension-build/`).
- Update `.gitignore`, README, `docs/BUILD_PROCESS.md` and `docs/KNOWLEDGE_BASE.md` for the new build and versioning process.
- Add tests for section selection, course eval validation, Kaltura size validation and the instructor thunk.
- Docs: the user-facing install guide (formerly `README.dist.md`) is now the repository `README.md` and points to GitHub Releases for downloads; the developer guide moved to `CONTRIBUTING.md`. `webpack.config.js`, `mkdocs.yml` and `AGENTS.md` updated to match.
- Deploy workflow: remove the "Push to lxd-tools-build" step, since that repository is being archived. Built packages are now distributed through GitHub Releases and Cloudflare R2. The `LXD_TOOLS_BUILD_TOKEN` secret is no longer used; `docs/BUILD_PROCESS.md` updated to match.
- The Publish app checks for the latest extension version from `package.json` on `main` in lxd-tools instead of the manifest in the lxd-tools-build repository, so that repository can be archived.
- Deploy workflow: the release tag is now `v`-prefixed (e.g. `v3.3.1`) and is created together with a GitHub Release by one `gh release create` call. The release notes come from the version's `CHANGELOG.md` section (falling back to generated notes), and the release includes the signed `.crx`, the signed `.xpi` and a zip of the unpacked build.
- Deploy workflow: the "Tag deployed version and create release branch" step is split into "Create release branch" and "Tag deployed version and create release". The release is created last, and a version counts as deployed once its GitHub Release (or a legacy unprefixed tag) exists, so a failed run can be re-run. The release branch step skips a branch that already exists, and the job has a 45 minute timeout.
- Docs: remove the `npm run publish` instructions from the README and describe the automated deploy; update `docs/BUILD_PROCESS.md` and `AGENTS.md` for the release changes.
- Removed debug logging of user records from Reporting.
- Reporting requests course teachers directly instead of through ueu-canvas `getUserGenerator`, which (as of 0.0.17) drops the `enrollment_type` filter.

## 3.3.0

### Added

- Validation adding a course evaluation reminder page to the last module of a course.
- Syllabus Sync functionality added

### Internal

- Release workflow: `main-deploy.yml` now runs on push to `main` or manual dispatch (main only), uses a `production` environment, and is the only workflow that publishes. The old `manual-deploy.yml` ("Build testing") is removed; `build-testing.yml` (renamed from `pr-build.yml`) is the single build-only workflow and also runs manually.
- Pins workflow actions to commit SHAs and installs with `npm ci` (lockfile enforced) in the build, test and deploy workflows
- crx3 and web-ext are pinned in `.github/release-tools/` with their own lockfile instead of being fetched unpinned with `npx` during a release
- Release workflow: the Chrome signing key is only on disk while the .crx is packed, and the checkout no longer persists the write-scoped git token during the build
- Switching npm run build to NODE_ENV: production
- Minifying production builds, shipping with source maps for debugging purposes
- Introduces bootstrap-slim to avoid shipping all of bootstrap, for size purposes
- Adding name differential for local builds
- Remove persistent id from local builds to allow dual loading a local build alongside the live extension
- Removed duplicate course.js entry in the manifest that was causing duplicate buttons to be rendered in Firefox

## 3.2.5

### Added

- New course overview formatting validation
- Introduces a validation to add "Begin Course" and "Contract Your Instructor" buttons to home page in UG courses.

### Changed

- Finish Migration and Lock All continue when an individual blueprint item cannot be locked, then report the items and Canvas errors that failed. External tools are skipped, and home/profile pages remain unlocked for section profile writes.
- Handles previously uncaught errors in the process of getting faculty bios.
- Handles bug where error would be thrown on attempt to lock external tools in a blueprint.
- getFullCourses now catches errors.
- Handles duplicate tab bug in search.

### Internal

- Update dependencies to patch vulnerabilities

## 3.2.4

### Changed

- Fixed Finish Migration not completing: the course is now set as a blueprint before its content is locked. Locking first always failed because Canvas has no blueprint template until the course is a blueprint, which left the migration unfinished. Errors during this step now show the actual Canvas message.
- Fixed locking during Finish Migration sending the wrong content type and id to Canvas (module item `Assignment` / module item id instead of `assignment` / content id), which made Canvas reject every item with a 400.
- Removed the "initial sync" step from Finish Migration. Canvas rejects a sync with "No associated courses to migrate to", and a newly created blueprint can't have associated courses yet. The pre-3.2.2 flow never synced.
- Removed the annotations button from the course update interface.
- Fix an issue where no addendum page would result in a 404 that would cause the Copy Form Email button to fail. 404s now simply result in the addendum section of the form email being an empty string.

## 3.2.3

### Changed
- Made changes to fix the date input interpreting calendar select as a blank entry and flagging it as an invalid date entry.

## 3.2.2

### Added

- Career Edge Canvas instance support: the popup now detects Unity vs. Career Edge from the active tab, lists the matching subaccounts, and course search runs against the selected instance even if it isn't the active tab.
- Legacy profile support: if a blueprint has no pages tagged with `data-profile-*` attributes, profile resolution falls back to the home page (matched by `home` slug or `front_page` flag).

### Changed

- Blueprint migration finish workflow is more reliable: locking is chunked to avoid rate limiting, shows progress, tracks completion state, syncs only after locking, and can resume after a reload.
- Bug fixed where date keystroke entry was wonky on Update State Date. Also limited date selection to within 365 days of current day to prevent runaway dates happening by mistake.
- Confirmation modal now pops up confirming when validations are complete.
- Validation rows should remain stationairy when validations run, fixing an issue where you could miss a fix button when the positioning shifts.
- Fixes start date text input from inferring valid dates from an invalidly entered date. Red error highlight to make sure you know your date entry wasn't accepted.

### Internal

- In all GitHub Action workflows, updated node version to 24 and pinned Ubunutu to 22.04 at the recommendation of GitHub. Previously using node v20, which is deprecating in October. Ubuntu was previously using latest, pinning it to a specific version just to avoid unexpected problems from future updates.
- Wrapped `let currentContentItem = await CurrentContentClass?.getFromUrl();` in ui/course/main.tsx in a try/catch block to prevent an issue where BP and Section buttons weren't rendering on the syllabus.

## 3.2.1

### Added

- Added support for instructor profile page
- Module elemented required validation reintroduced
- LISA search added to the pop up

### Changed

- Removed old validations to lighten the extension and start fresh

### Internal

- Canvas URL dynamically generated instead of always pointing at unity.instructure.com

## 3.2.0

### Changed

- Majorty of validations removed from the extension

## 3.1.9

### Changed

- Flipped the switch to turn Citations Module button back on in MakeBp Screen

### Internal

- Changed devCourseId to templateCourseId in EmailLink(more accurate)
- Change EmailLink from hardcoding template course IDs to having the IDs as variables, increasing clarity of which ID is for which level

## 3.1.8

### Changed

- Corrected dev template course IDs in EmailLink

## 3.1.7

### Changed

- Hid Academic Integrity Assignment button(MakeBp.tsx)
- Narrowed the courses that AI Literacy Assignment button shows up on in grad(PROF510, SBUS503, PROF510)
- Updates to courseOverviewTest validation language

### Internal

- Changed build.yml to manual-deploy.yml
- Fixed and updated dependencies
- Removed SourceMapDevToolPlugin because it was causing duplication of source maps

## 3.1.6

### Changed

- Policy tech link for honor code in syllabus

## 3.1.5

### Added

- Validation added for Kaltura videos rendering at the wrong size

### Changed

- Course Overview Test updated to reflect correct language
- Updated documentation

## 3.1.4

### Added

- Learning Materials link added to Salesforce Navigation drop down in the extension popup, will filter the report based on course if user tab is a Canvas course

### Changed

- Course Overview Page validation link to student handbook changed for grad and undergrad
- Import Week 1 Learning Materials button improved

## 3.1.3

### Changed

- Remove inline height style from grad honor code section of syllabus

## 3.1.2

### Added

- AI Literacy Assignment Automation that lives on the Manage DEV -> BP interface

### Internal

- Dependency security patch

## 3.1.1

### Added

- Syllabus validations added to check for updates to language for grad syllabi

### Changed

- BP functionality(Archive, Finish Migration) will work now with 4-credit course codes

### Internal

- Removed GitHub Release step from main-deploy
- Changed main-deploy to push to stable branch in lxd-tools-build
- Dependencies updated to address security vulnerabilities

## 3.1.0

### Added

- Grading policy test added to syllabus tests to check for "extenuating circumstance" line
- ImportHelpers created to house helper functions for extracting & importing content into syllabus body
- handleImportClicks created as main handler for import button click
- Test coverage for the import suite

### Changed

- README updated to reflect ueu-canvas being a npm package
- README.dist updated to expand on extension features to help user understanding
- resizeBanner.ts change so fileName will end with .png
- copy-webpack-plugin dependency updated
- updateStartDate refactored to handle edge case where malformed syllabus error throws silently
- push-test now includes linting and type checks
- The course overview test was refactored to accomodate both UG and Grad langauge
- The academic integrity process has changed to reflect the module name changing to "Citation and Attribution Learning Module"
- Syllabus and course overview tests now checking for the old policy tech link

### Internal

- package-lock.json removed from gitignore
- CHANGELOG.md added(very meta)
- Information about CHANGELOG added to README
- docs/KNOWLEDGE_BASE.md created to host specific knowledge about this code base
- Deployed dependabot for dependency alerts/updates
- Intentionally unused variables now universally feature a leading underscore
- URL checking patterns updated to avoid partial match injection
- main-delpoy workflow changed to accomodate new bucket for auto-update files
- main-deploy automates releases and pulls release notes from the changelog
- build.yml created as manual testing for the file deploy system
- Dependencies updated
- Dependabot changed to only alert, not open PR requests, to avoid PR requests to main that trigger the build pipeline
