# LXD Tools Extension Build Process

## Overview

This document describes the automated build and deployment process for the LXD browser extension. The workflow runs when a `v*` tag (e.g. `v3.3.1`) is pushed, or when it is started manually with an existing `v*` tag selected as the ref, and handles building, signing, and distributing the extension across multiple platforms (Chrome and Firefox).

The deployment pipeline manages version control, package signing, storage on Cloudflare R2, and maintains a clean version history.

## Workflow Trigger

### When the workflow runs

- A `v{VERSION}` tag was pushed. Release by merging the `package.json` version bump to main, then tagging that commit: `git tag v{VERSION} && git push origin v{VERSION}`. A `verify` job runs first and the deploy only starts if it passes: the tag must be of the form `vX.Y.Z`, match `package.json` and both `package-lock.json` version fields, point at a commit on main, and not already be deployed. The `production` environment must allow `v*` tags in its deployment rules.
  - Pushes to main no longer deploy, so docs and workflow changes can land without a release.
- A manual run (Actions → "Deploy Extension Updates" → Run workflow). This is a fallback, for example to re-run a deploy that failed partway. Select the existing `v{VERSION}` tag as the ref; it builds that tag.

### What triggers it NOT to run

- A push to a branch, including main, or any pull request activity
- A tag that doesn't start with `v`
- A manual run started on a ref that is not a `v*` tag (the job is skipped)

Test builds that must not publish use the separate **Build testing** workflow (`build-testing.yml`), which runs on pull requests and can be started manually for any branch. It uploads an unsigned `dist-unpacked/` (the `npm run build:unpacked` build, which has no manifest `key` and so gets its own Chrome extension ID) as a workflow artifact and never uses the secrets below.

## Pre-requisites

### Repository requirements

- `package.json` and `package-lock.json` hold the version being released, and it matches the tag
- Extension source code follows the npm build pipeline
- `updates.json` and `update.xml` files are present in the dist directory

### Secrets and credentials

These are stored as secrets of the `production` GitHub environment, whose deployment rules must allow `v*` tags (the tag is checked to be on main by the `verify` job). Only the deploy job (`environment: production`) can read them, so workflows on other branches cannot.

| Secret Name             | Purpose                                                     |
| ----------------------- | ----------------------------------------------------------- |
| `CHROME_KEY_PEM_B64`    | Base64-encoded Chrome extension signing key (PEM format)    |
| `WEB_EXT_API_KEY`       | Firefox AMO API key for signing                             |
| `WEB_EXT_API_SECRET`    | Firefox AMO API secret for signing                          |
| `R2_ACCESS_KEY_ID`      | Cloudflare R2 access key ID for storage                     |
| `R2_SECRET_ACCESS_KEY`  | Cloudflare R2 secret access key                             |
| `CF_ACCOUNT_ID`         | Cloudflare account ID for R2 endpoint                       |
| `R2_BUCKET_NAME`        | Name of the Cloudflare R2 bucket for storage                |

## Build Process Steps

The workflow performs the following automated steps in sequence:

1. **Repository Checkout & Setup** — Clones the lxd-tools repository, sets up Node.js 24 and installs dependencies from the lockfile with `npm ci`. The packaging tools (`crx3`, `web-ext`) are installed at pinned versions from `.github/release-tools/` (see [Updating the release tools](#updating-the-release-tools)). 
2. **Version Verification (separate `verify` job)** — Runs before, and must pass for, the deploy job. It has no access to the `production` environment or its secrets. It fails unless the tag is of the form `vX.Y.Z`, equals `v` plus the `package.json` version, both `package-lock.json` version fields match, and the tagged commit is on main (full history is checked out for this). It also verifies the version hasn't been deployed before: a version counts as deployed once its GitHub Release (`v{VERSION}`) exists; the legacy unprefixed git tag `{VERSION}` used by older deploys is also checked. If a duplicate version is detected, the run fails with a clear error message to prevent accidental re-deployment. A bare `v{VERSION}` tag without a release does not block a re-run. The deploy job then reads the version from `package.json`.
3. **Extension Compilation** — Runs `npm run build` to compile the extension source code into `dist/` inside the source repository. Since Actions checks out the source into `lxd-tools/`, the workspace-relative artifact path is `lxd-tools/dist/`. Local development builds use repo-local `dist-dev/` with a separate extension identity.
4. **Platform-Specific Signing** — The compiled extension is signed for both platforms:
   - **Chrome**: Uses the crx3 tool with the private key to produce `lxd-extension-{VERSION}.crx`
   - **Firefox**: Uses the `web-ext sign` command with AMO API credentials to produce `lxd-extension-{VERSION}.xpi` signed for the unlisted channel

5. **Artifact Verification** — Validates that all required output files exist: both signed extensions (`.crx` and `.xpi`), plus the update manifests (`updates.json` and `update.xml`). File paths are captured for downstream steps.
6. **Upload to Cloudflare R2** — All artifacts are uploaded to the R2 bucket with appropriate content types. This includes both signed extensions and update manifests needed by the browser extension update mechanisms.
7. **Version Pruning** — Automatically deletes old versions from R2, keeping only the 5 most recent releases of each file type (`.crx` and `.xpi`). This reduces storage costs while maintaining version history.
8. **GitHub Release** — The final step creates a GitHub Release for the existing `v{VERSION}` tag (`gh release create --verify-tag`). The release notes are the `CHANGELOG.md` section for the version (headings `## 3.3.1`, `## [3.3.1]` or `## [3.3.1] - date`, with empty subsections dropped); if that section is missing or has no entries, a warning is logged and GitHub-generated notes are used instead. The release has two assets: the signed `.xpi` (Firefox) and `lxd-extension-{VERSION}-build.zip`, the unpacked build for "Load unpacked". It comes from a separate `npm run build:unpacked` build (`dist-unpacked/`) with no manifest `key`, so Chrome assigns it its own extension ID rather than the managed one; the `.xpi` and R2 files still come from `dist/`. The signed `.crx` is only uploaded to R2 (it is what the managed Chrome install downloads), not attached to the release. The release is created last on purpose: its existence is what marks the version as deployed.

## Important Considerations

### Version Management

- `package.json` version must be incremented and merged to main **BEFORE** you push the release tag
  - Bump it with `npm version <new version>` (e.g. `npm version 3.3.1` or `npm version patch`) rather than editing `package.json` by hand. This updates `package.json` and both version fields in `package-lock.json` (the top-level `version` and `packages[""].version`) in one step. The repository's `.npmrc` sets `git-tag-version=false`, so npm does not create a commit or a tag; you push the `v`-prefixed tag (e.g. `v3.3.1`) yourself.
  - The `verify` job fails the run if the tag differs from `package.json`, or if either `package-lock.json` version differs from it. If that happens, delete the tag (`git push origin :refs/tags/v{VERSION}`), land the fix on main, and tag again.
- Duplicate version deployments are prevented by the version validation step
- If the version's GitHub Release (or a legacy unprefixed tag) already exists, the entire build fails with a clear error message
- Add the release notes to `CHANGELOG.md` under a heading for the new version (rename `Unreleased`) before tagging, so the GitHub Release uses them

### Security

- The deploy job only runs for `vX.Y.Z` tags on commits in main and uses the `production` environment; the secrets are not available to branch or pull request runs
- All secrets are referenced via `${{ secrets.VAR_NAME }}` syntax, per GitHub Actions format
- Chrome key is base64-encoded; it is decoded to the runner's temp directory only inside the pack step and deleted when that step ends
- Firefox API credentials are environment variables, never logged
- The GitHub Release step uses the job's built-in `GITHUB_TOKEN`, which is scoped to this repository (`contents: write`) and expires when the job ends; no long-lived GitHub token is stored

### Storage Retention

- Only the 5 most recent versions are retained in R2
- Older versions are automatically pruned to control costs
- This applies to both `.xpi` and `.crx` files

### Repository Structure

- **Source code**: `lxd-tools` repository (main branch)
- **Built artifacts**: GitHub Releases in the `lxd-tools` repository (the `.xpi` and an unpacked-build zip for every version) and the Cloudflare R2 bucket (the 5 most recent versions plus the update manifests)
- The former `lxd-tools-build` repository is archived and is no longer written to by the workflow

## Workflow Execution Environment

- **Runner**: ubuntu-22.04
- **Permissions**: `contents: write` (for creating releases)
- **Timeout**: 45 minutes
- **Duration**: Typically 5-10 minutes depending on npm install time

## File Outputs

After successful execution, the following files are available:

| File                          | Location          | Platform | Purpose                     |
| ----------------------------- | ----------------- | -------- | --------------------------- |
| `lxd-extension-{VERSION}.crx` | R2 bucket & dist/ | Chrome   | Signed extension package    |
| `lxd-extension-{VERSION}.xpi` | R2 bucket & dist/ | Firefox  | Signed extension package    |
| `update.xml`                  | R2 bucket & dist/ | Chrome   | Update manifest for Chrome  |
| `updates.json`                | R2 bucket & dist/ | Firefox  | Update manifest for Firefox |

The GitHub Release for `v{VERSION}` additionally carries the `.xpi` and `lxd-extension-{VERSION}-build.zip` (the unpacked build) as downloadable assets.

## Troubleshooting

### Deploy does not start / version check fails

**Cause**: The `verify` job failed: the tag is not of the form `vX.Y.Z`, differs from the `package.json` version, is not on main, or that version already has a GitHub Release (or a legacy unprefixed tag)

**Solution**:

1. Check the tag name is `vX.Y.Z` and the tagged commit is on main
2. Check the tag matches the `package.json` and `package-lock.json` versions
3. If the version was already released, bump the version through a new pull request and tag again

### Re-running a failed deploy

After fixing the cause, start the workflow manually with the existing `v{VERSION}` tag selected as the ref (Actions → "Deploy Extension Updates" → Run workflow).

- Most failures can simply be re-run. The GitHub Release is created last, and it is what the duplicate-version check looks for, so a run that failed earlier leaves nothing that blocks the next one. The R2 upload is safe to repeat.
- If the run failed at the final step after creating the release, the version counts as deployed and the check will stop a re-run. Finish the remaining work by hand, or delete the release and the `v{VERSION}` tag first.
- If the failure came after the Firefox signing step, AMO has already used that version number and will reject signing it again. Bump the version through a new pull request and tag again.

### Chrome extension fails to sign

**Cause**: Invalid or missing `CHROME_KEY_PEM_B64` secret

**Solution**:

1. Verify the secret is properly base64-encoded
2. Check that the PEM file is valid (openssl x509 -in cert.pem -text -noout)
3. Update the secret in GitHub repository settings if needed
4. Re-run the workflow

## Monitoring and Notifications

The workflow produces the following artifacts for monitoring:

- **GitHub Actions logs**: Real-time build output in Actions tab
- **GitHub Releases**: A `v{VERSION}` release (with tag, notes and the `.xpi` and build zip assets) created on successful deployment

## Maintenance

### Before modifying the workflow

1. Test changes in a separate branch
2. Ensure all secrets are still available
3. Verify npm build script still works
4. Test signing keys are still valid
5. Review and test any version management changes



### Updating the release tools

`crx3` and `web-ext` are pinned in `.github/release-tools/package.json` and its own `package-lock.json`, separate from the extension's dependencies so the root `overrides` do not apply to them. To update them, change the versions there, run `npm install` in that folder, and commit both files. Merging a change to `.github/release-tools/` does not deploy anything; the new versions are used by the next tagged release. That `package.json` carries one `overrides` entry, `css-what` 8.1.0: `web-ext` reaches it through `cheerio-select`, which still asks for 6.x, and 6.x has open security advisories. Drop the override once `web-ext` pulls in a fixed version itself, and check `web-ext lint` still gives the same results after changing it. The Build testing workflow runs `npm ci --ignore-scripts` in that folder on every pull request, so an out-of-sync lockfile fails the PR.

## Related Documentation

- [Chrome Extension Documentation](https://developer.chrome.com/docs/extensions/)
- [Firefox Add-on Development](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/)
- [Cloudflare R2 Documentation](https://developers.cloudflare.com/r2/)
- [GitHub Actions Documentation](https://docs.github.com/en/actions)
