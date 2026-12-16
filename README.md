# Is it my fault?

A static GitHub Pages app that compares failed GitHub Actions jobs on a pull request with base-branch and rerun history.

> **Status: V1 published; validation in progress.** The existing web app remains the reference implementation. Validate it against real pull requests and on a mobile browser before relying on its verdicts. Verdicts are evidence-based heuristics, not proof of causation.

## Roadmap

The project follows a **web-first** architecture: preserve the current JavaScript/CSS GitHub Pages V1, harden and validate it, then add a PWA, a Flutter mobile client, and later a separate Jetpack Compose Android client.

See [ROADMAP.md](ROADMAP.md) for the architecture decision, phase scope, shared product contract, and acceptance gates.

## What it does

1. Paste a GitHub pull request URL.
2. Optionally provide a fine-grained GitHub token. Public repositories can be analysed without one, subject to GitHub API rate limits.
3. The app retrieves the pull request commit, failed workflow runs, jobs, steps, and base-branch history.
4. Each failed job and step receives one of four evidence-based verdicts.

## Verdict priority

The app applies these rules in this order:

1. **Probably not yours** — the same job and step failed in the latest completed push run on the base branch.
2. **Possibly flaky** — the same job and step failed and later passed on the same pull request commit.
3. **Check your change** — a comparable job and step exists in the latest completed base-branch push run, but did not fail there.
4. **Not enough data** — comparable evidence is unavailable or incomplete.

These labels are heuristics. A base-branch failure does not prove that a pull request has no additional defect. A passing rerun does not prove that the original failure was random.

## Files

- `index.html` — app interface.
- `style.css` — responsive layout.
- `app.js` — GitHub API integration, history collection, verdict logic, and rendering.
- `tests.html` — self-contained local browser-based verdict tests.
- `ROADMAP.md` — approved web-first architecture and phased client roadmap.

## Run on Android

1. Open the published Pages URL on your phone.
2. Open `tests.html` on the same Pages site and confirm the verdict unit tests.
3. Test against a public pull request with known Actions failures before relying on the results.

## GitHub token

A token is optional for public repositories. For private repositories, use a fine-grained personal access token with read-only access to:
- Actions
- Pull requests

The token is held in page memory only. This app does not write it to browser storage, cookies, or the URL. Reloading or closing the page clears the token. The token is sent only in the Authorization header to `https://api.github.com`.

Do not paste a token into a shared device or an untrusted browser. A token entered into a static website is still available to that page's JavaScript while the page is open.

## Limitations

- The app uses GitHub REST API data visible to the supplied token or available publicly.
- GitHub API rate limits can prevent a complete comparison. Add a token with the minimum read-only permissions if needed.
- Matrix jobs are matched using their displayed job names and step names. Different matrix labels are treated as different jobs.
- Rerun attempts are inspected where GitHub exposes them. A missing attempt or unavailable job detail can reduce confidence.
- The base comparison uses the latest completed push workflow run returned for the base branch. It does not claim that every workflow on the branch has been checked.
- A job failure without a failed step detail is shown with a job-level placeholder and will normally receive **Not enough data**.
- Fork pull requests and private repositories may have restricted workflow visibility.
- The app does not trigger workflows, change pull requests, write to repositories, or create GitHub checks.

## Testing

Open `tests.html` in a browser. The test runner checks the verdict priority, name matching, matrix-job distinction, pull request URL parsing, and selection of the latest completed push run.

Passing these local tests verifies only the deterministic verdict rules. It does not verify live GitHub API access, pagination, token permissions, rerun retrieval, GitHub Pages deployment, or all repository configurations.

## Privacy

There is no backend, analytics, tracking, or persistent token storage. GitHub API requests are made directly from your browser. The repository is public, so do not include secrets in issues, commits, or pull request URLs.

## License

MIT License. Copyright (c) 2026 B. Bernard Vivian.
