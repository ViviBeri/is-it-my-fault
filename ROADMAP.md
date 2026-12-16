# Is it my fault? — Product Roadmap

## Architecture decision

**Direction: web-first.** Preserve the existing static JavaScript/CSS GitHub Pages application as V1. Add mobile clients in deliberate phases rather than rewriting or combining all technologies into one application.

### Client strategy

| Phase | Client | Technology | Purpose |
|---|---|---|---|
| V1 | Web | HTML, CSS, JavaScript | Existing published GitHub Pages app; remains the reference implementation |
| V1.1 | Web | HTML, CSS, JavaScript | Validate real GitHub Actions data, improve reliability and mobile usability |
| V1.5 | Installable web | PWA standards, service worker, web manifest | Installable experience and resilient app shell; analysis still requires network access |
| V2 | Cross-platform mobile | Flutter / Dart | Shared Android and iOS mobile client |
| V3 | Native Android | Kotlin / Jetpack Compose | Native Android client, justified by validated requirements that Flutter cannot meet adequately |

SwiftUI and Qt/QML are not in the committed implementation scope. They can be reconsidered only if there is a clear product requirement.

## Detailed milestone flowchart (top-down)

The flow below shows delivery order, validation gates, and conditions for moving between milestones. A failed gate returns work to the relevant phase; it does not silently advance the release.

```mermaid
flowchart TD
    A["Project: Is it my fault?"] --> B["Preserve published Web V1"]
    B --> C["V1: Validate core PR analysis"]
    C --> C1["Verify four verdicts and evidence links"]
    C1 --> C2["Verify pagination, reruns, rate limits and token handling"]
    C2 --> G1{"V1 acceptance gate passed?"}
    G1 -- "No" --> C3["Fix defect and add regression fixture"]
    C3 --> C
    G1 -- "Yes" --> D["V1.1: Reliability and accessibility"]
    D --> D1["Responsive layout, keyboard and screen-reader support"]
    D1 --> D2["Clear incomplete-data and API error states"]
    D2 --> D3["Chromium CI and regression suite"]
    D3 --> G2{"V1.1 quality gate passed?"}
    G2 -- "No" --> D4["Fix issue and rerun regression suite"]
    D4 --> D
    G2 -- "Yes" --> E["Real Android browser validation"]
    E --> G3{"Android device checks passed?"}
    G3 -- "No" --> E1["Record device/browser defect"]
    E1 --> D
    G3 -- "Yes" --> F["Validate remaining live GitHub PR scenarios"]
    F --> G4{"All four verdict scenarios evidence-checked?"}
    G4 -- "No" --> F1["Capture API evidence and add shared fixture"]
    F1 --> F
    G4 -- "Yes" --> H["V1 release freeze and tag"]
    H --> I["V1.5: PWA"]
    I --> I1["Manifest, install icons and service worker"]
    I1 --> I2["Cache static shell only; never cache tokens or authenticated API data"]
    I2 --> G5{"Install/offline safety checks passed?"}
    G5 -- "No" --> I3["Fix PWA behaviour and retest"]
    I3 --> I
    G5 -- "Yes" --> J["V2: Flutter / Dart client"]
    J --> J1["Implement shared contract and GitHub read-only API client"]
    J1 --> J2["Run shared verdict fixtures on Android and iOS"]
    J2 --> G6{"Flutter parity and security gate passed?"}
    G6 -- "No" --> J3["Fix parity/security issue and rerun fixtures"]
    J3 --> J
    G6 -- "Yes" --> K["V3 decision: Jetpack Compose"]
    K --> G7{"Native Android adds justified value?"}
    G7 -- "No" --> L["Maintain Web + PWA + Flutter"]
    G7 -- "Yes" --> M["Build Kotlin / Jetpack Compose client"]
    M --> M1["Reuse product contract and shared fixtures"]
    M1 --> G8{"Compose parity and release checks passed?"}
    G8 -- "No" --> M2["Fix implementation and rerun shared tests"]
    M2 --> M
    G8 -- "Yes" --> N["Cross-platform release and maintenance"]
    L --> N
```

### Milestone exit checklist

| Milestone | Exit evidence required |
|---|---|
| V1 | Published Pages app remains available; four verdict paths and representative live PR evidence are verified |
| V1.1 | Regression suite passes; errors, incomplete evidence, accessibility and responsive behaviour are checked |
| Android validation | Real Android browser checks pass on the published app and test runner |
| Live API validation | Base-branch failure, same-commit fail-then-pass, comparable passing base run, and insufficient-data scenarios are evidence-checked |
| V1 freeze | Acceptance evidence recorded; no unresolved critical defect |
| V1.5 PWA | Installability and offline shell work; authenticated GitHub data and tokens are never cached |
| V2 Flutter | Android/iOS clients pass the shared fixtures and security review |
| V3 Compose | Native client is justified and passes the same shared fixtures |
| Release | Cross-platform parity, documentation, security and regression checks are complete |

## Non-negotiable V1 preservation

- Keep the current GitHub Pages URL and static deployment.
- Keep the existing JavaScript/CSS implementation and four verdict categories.
- Do not introduce a backend, database, paid service, or mandatory build pipeline.
- Do not move or expose user tokens in URLs, persistent browser storage, logs, or source control.
- Keep GitHub access read-only. The product must not trigger workflows, modify pull requests, write to repositories, or create checks.
- Treat verdicts as evidence-based heuristics, never proof of causation.
- Native clients must not become a reason to delay V1 validation or break the published web app.

## Shared product contract

All clients must implement the same documented behaviour:

1. Accept a GitHub pull request URL.
2. Resolve the pull request, head commit, base branch, and relevant workflow runs.
3. Retrieve comparable jobs, steps, rerun attempts, and base-branch history within GitHub API visibility and rate limits.
4. Apply the same verdict priority:
   - **Probably not yours:** same job and step failed in the latest completed base-branch push run.
   - **Possibly flaky:** same job and step failed and later passed on the same pull request commit.
   - **Check your change:** a comparable job and step exists in the latest completed base-branch push run but did not fail there.
   - **Not enough data:** comparable evidence is missing or incomplete.
5. Explain the evidence, comparison scope, and limitations behind each verdict.
6. Handle incomplete API responses, rate limits, unavailable workflow details, fork restrictions, and ambiguous job/step matches without overstating confidence.

The shared contract should be expressed as platform-neutral documentation and representative JSON fixtures. Each client may use idiomatic platform code; identical source code across platforms is not required.

## Current implementation status

| Item | Status | Evidence |
|---|---|---|
| Preserve GitHub Pages V1 | Complete | Existing static client remains the reference implementation |
| Latest GitHub Pages deployment | Complete | [Deployment run #56](https://github.com/ViviBeri/is-it-my-fault/actions/runs/49744136442) completed successfully for commit `20612fe` |
| Document shared product contract | Complete | `docs/PRODUCT_CONTRACT.md` |
| Add shared verdict fixtures | Complete | `fixtures/verdict-cases.json` contains nine cross-client cases |
| Run shared fixtures in browser test page | 26/26 passed in desktop Chromium CI | [Browser tests #46](https://github.com/ViviBeri/is-it-my-fault/actions/runs/49744138315) |
| Validate on a real Android browser | Pending | Desktop Chromium CI passed; real Android device/browser check is still required |
| Validate representative live GitHub PR scenarios | Partially validated | TypeScript PR #65367 confirms a failed PR step with a passing base step; TypeScript PR #65293 confirms a failed step followed by a pass on the same commit; VS Code PR #353746 confirms missing base history remains inconclusive. A live base-failure case remains open. |
| PWA static shell | In progress | Manifest, SVG install icons, offline fallback, service worker and browser policy tests are implemented on `feat/pwa-static-shell`; PR validation pending |\n| Flutter, Jetpack Compose | Planned | Follow PWA validation and shared-contract mobile parity |

The browser test runner has been executed in GitHub Actions using headless Chromium. Browser tests #46 passed 26/26 checks on commit `20612fe`, including the Node.js 24-compatible action upgrade, nine shared fixtures, password-only token input, non-GitHub host rejection, and no uncaught browser JavaScript errors: [CI run #46](https://github.com/ViviBeri/is-it-my-fault/actions/runs/49744138315). GitHub Pages deployment #56 also succeeded for the same commit: [deployment #56](https://github.com/ViviBeri/is-it-my-fault/actions/runs/49744136442). Historical run #39 failed because its assertion expected 25 checks but the suite contained 26; #46 confirms the corrected count passes.

## Delivery phases and acceptance gates

### V1 — Preserve and validate the published web app

**Scope**
- Keep `index.html`, `style.css`, `app.js`, and `tests.html` as the live web implementation.
- Validate the published app on a real Android browser.
- Run the existing verdict tests and verify the visible pass/fail result.
- Test representative public pull requests: base-branch failure, same-commit failure followed by pass, comparable passing base run, and insufficient evidence. Three evidence-backed cases are recorded, including a same-commit failed-then-passed rerun; a live base-branch-failure case remains to be validated.
- Verify pagination, rerun handling, workflow-specific base history, rate-limit messaging, and token handling against live GitHub API responses.
- Record known limitations rather than silently guessing when evidence is missing.

**Exit criteria**
- Existing Pages URL remains available.
- Existing local test suite passes in a real browser.
- Representative live PR cases produce explainable results.
- No critical mobile layout, security, or data-classification defect remains.

### V1.1 — Reliability and accessibility

**Status: In progress.** Base-branch workflow history now uses the pagination client; the UI exposes keyboard focus and clearer live-region semantics; failed runs without job records remain explicitly inconclusive; regression coverage includes timeout classification and newest eligible run selection.

**Scope**
- Improve error states and evidence explanations based on V1 testing.
- Improve keyboard and screen-reader accessibility, responsive layouts, and loading feedback.
- Add regression fixtures for discovered GitHub API edge cases.
- Keep the app static and read-only.

**Exit criteria**
- Every verdict has an understandable evidence trail.
- API failures and incomplete data are clearly distinguished from negative evidence.
- Regression tests cover each fixed issue.

### V1.5 — PWA

**Scope**
- Add a web app manifest, install icons, and a service worker for the static application shell.
- Cache only safe static assets; do not cache authenticated GitHub API responses or tokens.
- Clearly explain that PR analysis requires a network connection.
- Preserve the same GitHub Pages deployment path.

**Exit criteria**
- Installable on supported mobile browsers.
- Offline shell works without presenting stale analysis as current.
- Online analysis and token handling remain unchanged.

### V2 — Flutter mobile client

**Scope**
- Build a Flutter/Dart client for Android and iOS.
- Reuse the documented product contract, verdict fixtures, and security requirements.
- Implement read-only GitHub API access, PR input, analysis progress, evidence details, and accessible verdict presentation.
- Keep credentials in memory by default; evaluate secure platform storage only if a deliberate product requirement justifies it.
- Do not remove or redirect the V1 web app.

**Exit criteria**
- Flutter client passes the shared verdict fixtures.
- Android and iOS builds behave consistently for supported scenarios.
- Token and API error handling meet the web client's security and clarity standards.

### V3 — Jetpack Compose native Android client

**Scope**
- Build a separate Kotlin/Jetpack Compose Android application only after Flutter has validated the mobile product contract.
- Reuse the same documented API behaviour, verdict fixtures, and security rules.
- Use native Android navigation, accessibility, lifecycle, and secure credential capabilities where justified.
- Keep feature parity focused on the core PR analysis workflow; do not add platform-specific verdict logic.

**Exit criteria**
- Compose client passes the same shared verdict fixtures.
- Equivalent PR evidence produces equivalent verdicts and explanations.
- Native Android maintenance cost is justified by measurable user or platform needs.

## Quality and release rules

- Every bug fix gets a regression test or fixture.
- Do not claim a test, browser check, or deployment passed unless it was actually run and observed.
- Keep GitHub Actions permissions least-privilege; use `GITHUB_TOKEN` only for repository automation that genuinely needs it.
- Never automate changes to upstream repositories. Any repository automation must target the user's own repository or fork.
- Keep production releases small and reversible. Validate V1 before adding another client.
- Track each phase as planned, in progress, blocked, or complete; do not mark a phase complete based only on code being written.

## Immediate next actions

1. Desktop Chromium regression run #46 passed all 26 checks and Pages deployment #56 succeeded on commit `20612fe`: [browser CI #46](https://github.com/ViviBeri/is-it-my-fault/actions/runs/49744138315) · [Pages deployment #56](https://github.com/ViviBeri/is-it-my-fault/actions/runs/49744136442).
2. Verify the live Pages app and test runner on a real Android browser; this remains a device-level acceptance gate.
3. Validate a live base-branch-failure scenario; retain the three evidence-backed PR cases as regression fixtures.
4. Add regression fixtures for any defects found during live validation.
5. Begin PWA work after the V1 validation gate is met; do not represent desktop CI as Android validation.
