# Is it my fault?

A static GitHub Pages app that compares failed GitHub Actions jobs on a pull request with base-branch and same-commit workflow history.

> **Status: V1 published; PWA implementation merged.** Production deployment and real Android install/offline validation are tracked separately. Verdicts are evidence-based heuristics, not proof of causation.

## Architecture and roadmap

The approved delivery path is **Web → Reliability → PWA → Flutter → optional Jetpack Compose**. The web app remains the production reference client; mobile clients will follow the shared contract and fixtures.

![Compact project roadmap](docs/project-roadmap.png)

- [Open the editable Mermaid source](docs/project-roadmap.mmd)
- [Open the editable draw.io diagram](https://app.diagrams.net/?url=https%3A%2F%2Fraw.githubusercontent.com%2FViviBeri%2Fis-it-my-fault%2Fmain%2Fdocs%2Fproject-roadmap.drawio)
- [View the generated SVG source](docs/project-roadmap.svg)

The roadmap preview is generated as PNG for reliable display in GitHub README. The SVG is retained as a scalable export; GitHub's SVG sanitization can prevent Mermaid's embedded HTML labels from displaying consistently.

GitHub Actions workflow: [Generate roadmap diagrams](.github/workflows/generate-roadmap-svg.yml).

- Runs when the README, Mermaid source, renderer configuration, or workflow changes on `main`.
- Runs every Monday at 06:17 UTC and can be started manually from **Actions → Generate roadmap SVG → Run workflow**.
- Generates both SVG and PNG from `docs/project-roadmap.mmd`.
- Commits generated diagrams to this repository using the workflow's `GITHUB_TOKEN` with `contents: write` permission.
- Edit the Mermaid source first; do not hand-edit generated diagrams.

## What it does

1. Paste a GitHub pull request URL.
2. Optionally provide a fine-grained GitHub token. Public repositories can be analysed without one, subject to GitHub API visibility and rate limits.
3. The app retrieves the pull request head commit, failed workflow runs, jobs, steps, rerun attempts, and matching base-branch history.
4. Each failed job and step receives one of four evidence-based verdicts with links to supporting evidence.

## Verdict priority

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
- Base-branch comparison is scoped to the matching workflow and push event; all pages of that workflow's run history are inspected before selecting the latest eligible run.
- A job failure without failed-step detail is represented by a job-level placeholder and will normally receive **Not enough data**. If a failed workflow run returns no job records, the app reports missing job details and does not present the run as clean.
- Fork pull requests and private repositories may have restricted workflow visibility.
- Three live public PR scenarios have been checked against GitHub API evidence and added as shared fixtures: [TypeScript PR #65367](https://github.com/microsoft/TypeScript/pull/65367) supports **Check your change**; [TypeScript PR #65293](https://github.com/microsoft/TypeScript/pull/65293) supports **Possibly flaky** because the same lint step failed and then passed on the same commit; [VS Code PR #353746](https://github.com/microsoft/vscode/pull/353746) supports **Not enough data** because the matching workflow exposed no eligible base-branch push history. These are API-evidence checks, not end-to-end runs through the published app. A live base-branch-failure scenario and real Android device validation remain outstanding.
- The app does not trigger workflows, change pull requests, write to repositories, or create GitHub checks.

## Tests and shared fixtures

Open `tests.html` in a browser. The browser test runner contains focused unit tests plus shared conformance fixtures. A GitHub Actions Chromium workflow executes the real browser test page on pushes and pull requests. Passing local tests does not verify live GitHub API access, pagination, token permissions, rerun retrieval, GitHub Pages deployment, or every repository configuration.

The shared cross-client cases are in [fixtures/verdict-cases.json](fixtures/verdict-cases.json). Any future Flutter or Compose implementation must produce the fixture's expected verdict for each case. Add a regression case whenever a verdict rule changes or a defect is fixed.

## Privacy and permissions

There is no backend, analytics, tracking, or persistent token storage. GitHub API requests are made directly from your browser. The app is read-only. Never include secrets in issues, commits, fixtures, or pull request URLs.

## License

MIT License. Copyright (c) 2026 B. Bernard Vivian.
