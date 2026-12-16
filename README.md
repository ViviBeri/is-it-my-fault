# Is it my fault?

Understand whether failed GitHub Actions checks are related to your pull request.

> **Status: In development.** This project is not ready for general use. The Step 2 integration is not fully tested, and the verdict system is not implemented.

## What this project aims to do

When a GitHub Actions check fails on a pull request, it can be difficult to tell whether the failure was introduced by the proposed changes or was already present in the target branch.

**Is it my fault?** aims to provide evidence that helps answer that question. It will compare failed checks on a pull request with relevant workflow history from the base branch and explain the result without presenting a guess as certainty.

The extension is intended to:
- Show relevant GitHub Actions failures directly on GitHub pull request pages.
- Identify the failed workflow jobs and steps.
- Compare pull request failures with historical workflow runs on the base branch.
- Explain the evidence behind a result and distinguish known facts from uncertainty.

## Current development status

| Area | Status |
| --- | --- |
| Step 1 — Architecture | Planned architecture defined |
| Step 2 — Core GitHub integration | Implementation in progress; not fully tested |
| Step 3 — Historical comparison and verdicts | Not implemented |
| Chrome browser testing | Not completed |

The repository is under active development. The current implementation must not be treated as a completed or reliable diagnostic tool.

## Planned verdict system

The eventual verdict system is intended to use historical workflow evidence, including whether a comparable failure has occurred on the base branch. It should account for incomplete runs and avoid overstating what the available data proves.

Possible outcomes and their wording will be defined as part of Step 3. No verdict should be produced until that evidence-based logic is implemented and tested.

## Technology

- Chrome Extension Manifest V3
- Plain HTML, CSS, and JavaScript
- GitHub REST API
- Chrome extension storage for the user's GitHub fine-grained personal access token

The project is designed to run without a backend, build step, analytics, or tracking.

## Security and permissions

The extension is designed to request only the permissions needed for its current functionality.

A fine-grained GitHub personal access token is required. Configure it with these repository permissions:
- **Actions:** Read-only
- **Pull requests:** Read-only

The token is stored using Chrome extension storage and authenticated API requests are handled by the extension's background service worker. The content script must not read the token.

The token is sent only to GitHub's API at `https://api.github.com`. Do not share your token or commit it to this repository.

Access to private repositories may depend on the token's repository selection and organization policies. Fine-grained token access can also be restricted for repositories where you are an outside collaborator. This project does not provide a classic-token fallback.

## Privacy

The project is intended to:
- Make GitHub API requests only when the extension needs pull request or Actions data.
- Avoid analytics and tracking.
- Avoid sending repository data to a project-operated backend.
- Keep authentication credentials out of page content scripts.

## Development roadmap

1. Define the extension architecture and security boundaries.
2. Implement core GitHub integration, pull request detection, workflow-run retrieval, failed-job retrieval, and token settings.
3. Compare pull request failures with base-branch workflow history and implement evidence-based verdicts.
4. Test the extension in Chrome across normal pull requests, fork pull requests, navigation, pagination, and API error scenarios.
5. Document installation, configuration, limitations, and release steps.

## Contributing

Contributions, bug reports, and focused suggestions are welcome. Please make it clear which behavior has been tested and include reproducible steps when reporting a problem.

Until the verdict system and browser tests are complete, please treat the project as experimental.

Verdict functionality has not been implemented.
