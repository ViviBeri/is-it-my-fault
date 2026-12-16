# Shared Product Contract

**Product:** Is it my fault?  
**Contract version:** 1.0  
**Reference client:** Static JavaScript/CSS GitHub Pages V1

This document defines platform-neutral behaviour for the web, Flutter, and Jetpack Compose clients. Platform implementations may differ internally, but they must produce equivalent assessments for equivalent evidence.

## 1. Input and scope

- Input is a GitHub pull request URL in the form `https://github.com/{owner}/{repository}/pull/{number}`.
- Resolve the pull request head commit SHA and base branch from GitHub.
- Analyse completed failed or timed-out workflow runs for that exact head SHA.
- Compare a failed job/step only against base-branch history from the same workflow and event context.
- Compare reruns and other completed runs for the same head SHA, workflow, and event context.
- Use GitHub data visible to the user and the supplied read-only token, if any.

## 2. Normalised evidence record

A step evidence record has these fields:

| Field | Type | Meaning |
|---|---|---|
| `jobName` | string | Displayed GitHub job name |
| `stepName` | string | Displayed GitHub step name |
| `conclusion` | string | GitHub step conclusion, or `unknown` |
| `runId` | integer or null | Workflow run identifier |
| `attempt` | integer or null | Run attempt number |
| `runCreatedAt` | ISO-8601 string or null | Workflow run creation time |
| `commit` | string or null | Workflow run head SHA |
| `workflowName` | string or null | Workflow display name |
| `jobUrl` | HTTPS URL or null | Link to the job |
| `runUrl` | HTTPS URL or null | Link to the workflow run |

Job/step identity is the trimmed, whitespace-collapsed, case-insensitive pair `jobName + stepName`. Matrix labels remain part of the job name; different matrix labels are not assumed equivalent.

## 3. Verdict priority

Apply the following rules in order to each failed step:

1. **Probably not yours** — the same normalised job/step identity has conclusion `failure` or `timed_out` in the selected latest completed eligible push run for the base branch and matching workflow context.
2. **Possibly flaky** — for the same pull request head SHA and matching workflow context, the same job/step identity has a failed attempt/run followed by a later successful attempt/run.
3. **Check your change** — the same normalised job/step identity exists in the selected base run and its conclusion is not a failure or timeout.
4. **Not enough data** — none of the above can be established from available evidence.

A base-branch failure has priority over a same-commit pass. This is a conservative heuristic, not a statement that the pull request introduced no additional defect.

## 4. Evidence and uncertainty

- Each verdict must include a concise reason and links to the relevant failed job/run and comparison evidence where available.
- Missing job details, inaccessible runs, API errors, incomplete pagination, and rate limits must not be treated as proof that no matching evidence exists.
- If required evidence cannot be retrieved, report an error or an inconclusive result; do not silently downgrade missing data into a successful comparison.
- A failed job without a failed step detail may be represented by a job-level placeholder, but should normally be classified as **Not enough data**.
- A successful rerun suggests possible flakiness; it does not prove randomness or establish root cause.

## 5. GitHub API and security

- Use GitHub REST API read operations only.
- Do not trigger workflows, change pull requests, write repository contents, or create checks.
- Public repository analysis should work without a token when GitHub visibility and rate limits permit.
- Optional tokens must be least-privilege and must not be written to URLs, logs, source files, cookies, or persistent browser storage.
- Do not cache authenticated API responses or tokens in a future PWA service worker.
- Validate pagination links and restrict API requests to the expected GitHub API origin.
- Explain rate limits, permission failures, and unavailable resources in user-readable language.

## 6. Cross-client conformance

Every client must run the shared cases in `../fixtures/verdict-cases.json` (relative to this document's repository root) and add regression cases when behaviour changes. A fixture's `expectedVerdict` is normative. Do not introduce platform-specific verdict rules.

## 7. Explicit non-goals

- Proving causation or assigning blame.
- Modifying repositories, pull requests, branches, workflows, or checks.
- Requiring a backend, database, paid service, or account sign-in for public repositories.
- Treating different matrix job labels as the same job without explicit matching evidence.
