# Is it my fault?

A static GitHub Pages app that compares failed GitHub Actions jobs on a pull request with base-branch and same-commit workflow history.

> **Status: V1 published; desktop Chromium CI and the latest GitHub Pages deployment verified on 16 December 2026.** Real Android-device validation and the remaining live GitHub API scenario checks are still outstanding. The JavaScript/CSS web app remains the production reference client. Its verdicts are evidence-based heuristics, not proof of causation. Live GitHub API scenarios and Android browser behaviour still require validation.

## Architecture

The project follows an approved **web-first** architecture:

1. **V1 — Web:** preserve and validate the existing static HTML, CSS, and JavaScript app on GitHub Pages.
2. **V1.1 — Reliability:** improve error handling, accessibility, mobile usability, and regression coverage.
3. **V1.5 — PWA:** make the web app installable without caching tokens or authenticated GitHub API responses.
4. **V2 — Flutter:** build a separate Flutter/Dart Android and iOS client.
5. **V3 — Jetpack Compose:** consider a separate native Kotlin Android client after the shared contract is validated.

The current web app will not be replaced by the mobile clients. SwiftUI and Qt/QML are not in the committed implementation scope.

See [ROADMAP.md](ROADMAP.md) for phases, acceptance gates, and the detailed top-down milestone flowchart, and [docs/PRODUCT_CONTRACT.md](docs/PRODUCT_CONTRACT.md) for the platform-neutral behaviour every client must follow.

## Automated roadmap SVG

The project roadmap diagram is generated from the Mermaid source in `docs/project-roadmap.mmd` and published as an SVG:

The roadmap is also available as an editable native draw.io diagram: [Open `docs/project-roadmap.drawio` in diagrams.net](https://app.diagrams.net/?url=https%3A%2F%2Fraw.githubusercontent.com%2FViviBeri%2Fis-it-my-fault%2Fmain%2Fdocs%2Fproject-roadmap.drawio). The Mermaid file remains the source of truth; update it first when milestone logic changes.

![Project roadmap and delivery milestones](docs/project-roadmap.svg)

GitHub Actions workflow: [Generate roadmap SVG](.github/workflows/generate-roadmap-svg.yml).

- Runs when the README, Mermaid source, renderer configuration, or workflow changes on `main`.
- Runs automatically every Monday at 06:17 UTC and can be started manually with **Actions → Generate roadmap SVG → Run workflow**.
- Renders `docs/project-roadmap.svg` with Mermaid CLI and verifies that the output is a non-empty SVG.
- Commits the generated SVG to this repository using the workflow's `GITHUB_TOKEN` with `contents: write` permission. No personal access token or external service is required.
- The generated SVG is not itself a source file. Edit `docs/project-roadmap.mmd`, then let the workflow regenerate the image.

The full milestone exit criteria and acceptance gates remain documented in [ROADMAP.md](ROADMAP.md#detailed-milestone-flowchart).

## What it does

1. Paste a GitHub pull request URL.
2. Optionally provide a fine-grained GitHub token. Public repositories can be analysed without one, subject to GitHub API visibility and rate limits.
3. The app retrieves the pull request head commit, failed workflow runs, jobs, steps, rerun attempts, and matching base-branch history.
4. Each failed job and step receives one of four evidence-based verdicts with links to supporting evidence.

## Verdict priority

The app applies these rules in this order:

1. **Probably not yours** — the same job and step failed in the latest eligible completed push run on the base branch for the matching workflow context.
2. **Possibly flaky** — the same job and step failed and later passed on the same pull request commit and matching workflow context.
3. **Check your change** — a comparable job and step exists in the selected base-branch run, but it did not fail there.
4. **Not enough data** — comparable evidence is unavailable or incomplete.

These labels are heuristics. A base-branch failure does not prove that a pull request has no additional defect. A passing rerun does not prove that the original failure was random.

## Repository files

- `index.html` — web app interface.
- `style.css` — responsive layout and visual styles.
- `app.js` — GitHub API integration, history collection, verdict logic, and rendering.
- `tests.html` — self-contained browser-based verdict tests.
- `ROADMAP.md` — approved architecture and delivery phases.
- `docs/PRODUCT_CONTRACT.md` — shared behaviour and security contract for every client.
- `fixtures/verdict-cases.json` — shared verdict cases for web, Flutter, and Compose conformance tests.

## Use on Android

1. Open the published Pages site: [Is it my fault?](https://viviberi.github.io/is-it-my-fault/).
2. Open the [browser test runner](https://viviberi.github.io/is-it-my-fault/tests.html).
3. Confirm the visible test summary and individual results.
4. Analyse a public pull request with known Actions failures and inspect the evidence links before relying on the verdict.

A successful local test run verifies the deterministic verdict rules only. It does not prove live GitHub API behaviour or complete mobile compatibility.

## GitHub token

A token is optional for public repositories. For private repositories, use a fine-grained personal access token with read-only access to:
- Actions
- Pull requests

The token is held in page memory only. This app does not write it to browser storage, cookies, or the URL. Reloading or closing the page clears the token. The token is sent only in the Authorization header to `https://api.github.com`.

Do not paste a token into a shared device or an untrusted browser. A token entered into a static website is still available to that page's JavaScript while the page is open.

## Current limitations and validation status

- The app uses GitHub REST API data visible to the supplied token or available publicly.
- GitHub API rate limits can prevent a complete comparison. Use a token with minimum read-only permissions if needed.
- Matrix jobs are matched using their displayed job names and step names. Different matrix labels are treated as different jobs.
- Rerun attempts are inspected where GitHub exposes them. Missing attempts or unavailable job details reduce confidence.
- Base-branch comparison is scoped to the matching workflow and push event; all pages of that workflow's run history are now inspected before selecting the latest eligible run.
- A job failure without failed-step detail is represented by a job-level placeholder and will normally receive **Not enough data**. If a failed workflow run returns no job records, the app reports missing job details and does not present the run as clean.
- Fork pull requests and private repositories may have restricted workflow visibility.
- Three live public PR scenarios have been checked against GitHub API evidence and added as shared fixtures: [TypeScript PR #65367](https://github.com/microsoft/TypeScript/pull/65367) supports **Check your change**; [TypeScript PR #65293](https://github.com/microsoft/TypeScript/pull/65293) supports **Possibly flaky** because the same lint step failed and then passed on the same commit; [VS Code PR #353746](https://github.com/microsoft/vscode/pull/353746) supports **Not enough data** because the matching workflow exposed no eligible base-branch push history. These are API-evidence checks, not end-to-end runs through the published app. A live base-branch-failure scenario and real Android device validation remain outstanding.
- The app does not trigger workflows, change pull requests, write to repositories, or create GitHub checks.

## Tests and shared fixtures

Open `tests.html` in a browser. The browser test runner contains 17 focused unit tests plus 9 shared conformance fixtures (26 checks total). It covers verdict priority, name matching, matrix-job distinction, pull request URL parsing, base-run selection, pagination safety, and every case in the shared fixture file. The fixture checks are loaded from this Pages site and run automatically. A GitHub Actions Chromium workflow also executes the real browser test page on pushes and pull requests. The latest Chromium run, Browser tests #44, passed all 26 checks: [Browser tests #44](https://github.com/ViviBeri/is-it-my-fault/actions/runs/49743738969). The run on commit `ab23cf6` also confirms the Node.js 24-compatible action upgrade, successful Chromium installation, all 26 regression checks, nine shared JSON fixtures, password-only token input, rejection of non-GitHub hosts, and no uncaught browser JavaScript errors. The matching GitHub Pages deployment #54 also succeeded: [Pages deployment #54](https://github.com/ViviBeri/is-it-my-fault/actions/runs/49743736993). This is desktop Chromium CI, not a substitute for Android device testing.

The shared cross-client cases are in [fixtures/verdict-cases.json](fixtures/verdict-cases.json). Any future Flutter or Compose implementation must produce the fixture's expected verdict for each case. Add a regression case whenever a verdict rule changes or a defect is fixed.

Passing local tests does not verify live GitHub API access, pagination, token permissions, rerun retrieval, GitHub Pages deployment, or every repository configuration.

## Latest CI verification — 16 December 2026

- Browser tests #44 passed on commit `ab23cf6`: 26/26 checks passed. The run verified the Node.js 24-compatible workflow action upgrade, Playwright/Chromium installation, nine shared JSON fixtures, password-only token input, rejection of non-GitHub hosts, and absence of uncaught browser JavaScript errors. [View Browser tests #44](https://github.com/ViviBeri/is-it-my-fault/actions/runs/49743738969).
- GitHub Pages deployment #54 completed successfully for the same commit. [View deployment #54](https://github.com/ViviBeri/is-it-my-fault/actions/runs/49743736993).
- Historical Browser tests #39 failed because the runner expected 25 checks while the actual suite contained 26 (`26 !== 25`). This was a stale test-count assertion, not a product verdict failure. The later #44 run passed all 26 checks.
- These results verify desktop headless Chromium CI and deployment only. They do not replace a real Android browser/device check or the remaining live GitHub API scenario validation.

## Privacy and permissions

There is no backend, analytics, tracking, or persistent token storage. GitHub API requests are made directly from your browser. The app is read-only. Never include secrets in issues, commits, fixtures, or pull request URLs.

## License

MIT License. Copyright (c) 2026 B. Bernard Vivian.
