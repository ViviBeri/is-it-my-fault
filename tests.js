(() => {
  "use strict";

  const button = document.getElementById("run-tests");
  const summary = document.getElementById("test-summary");
  const list = document.getElementById("test-results");

  function assertEqual(actual, expected, message) {
    if (actual !== expected) {
      throw new Error(message + " — expected " + expected + ", got " + actual);
    }
  }

  function run() {
    const api = window.IITMF;
    const V = api.VERDICTS;
    const failure = { jobName: "Build (ubuntu-latest)", stepName: "Run tests" };
    const passedBase = [{
      jobName: failure.jobName,
      stepName: failure.stepName,
      conclusion: "success",
      runUrl: "https://github.com/example/repo/actions/runs/10"
    }];
    const failedBase = [{
      jobName: failure.jobName,
      stepName: failure.stepName,
      conclusion: "failure",
      runUrl: "https://github.com/example/repo/actions/runs/11"
    }];
    const failedSameCommit = [{
      jobName: failure.jobName,
      stepName: failure.stepName,
      conclusion: "failure",
      attempt: 1
    }];
    const failedThenPassed = failedSameCommit.concat([{
      jobName: failure.jobName,
      stepName: failure.stepName,
      conclusion: "success",
      attempt: 2
    }]);

    const tests = [
      ["Priority 1: base branch failed", () =>
        assertEqual(api.classifyFailure(failure, failedBase, failedThenPassed).verdict, V.NOT_YOURS, "Base failure must win by priority")],
      ["Priority 2: same commit failed then passed", () =>
        assertEqual(api.classifyFailure(failure, [], failedThenPassed).verdict, V.FLAKY, "Rerun pass should identify possible flakiness")],
      ["Priority 3: comparable base step passed", () =>
        assertEqual(api.classifyFailure(failure, passedBase, []).verdict, V.CHECK_CHANGE, "Comparable passing base step should suggest checking the change")],
      ["Priority 4: no comparable history", () =>
        assertEqual(api.classifyFailure(failure, [], []).verdict, V.NOT_ENOUGH, "Missing history must not produce a strong verdict")],
      ["Job and step matching ignores case and repeated whitespace", () =>
        assertEqual(api.classifyFailure(
          { jobName: " BUILD   (UBUNTU-LATEST) ", stepName: "run   tests" },
          passedBase,
          []
        ).verdict, V.CHECK_CHANGE, "Normalised names should match")],
      ["Different matrix job is not treated as the same job", () =>
        assertEqual(api.classifyFailure(
          { jobName: "Build (windows-latest)", stepName: "Run tests" },
          passedBase,
          []
        ).verdict, V.NOT_ENOUGH, "Different matrix job names should not match")],
      ["Pull request URL parser accepts standard GitHub URL", () => {
        const parsed = api.parsePullRequestUrl("https://github.com/owner/repo/pull/42");
        assertEqual(parsed.owner, "owner", "Owner");
        assertEqual(parsed.repo, "repo", "Repository");
        assertEqual(parsed.number, 42, "Pull request number");
      }],
      ["Pull request URL parser rejects non-GitHub host", () => {
        let rejected = false;
        try { api.parsePullRequestUrl("https://example.com/owner/repo/pull/42"); }
        catch { rejected = true; }
        assertEqual(rejected, true, "Non-GitHub URL must be rejected");
      }],
      ["Latest completed push run ignores cancelled and non-push runs", () => {
        const selected = api.latestCompletedPushRun([
          { id: 1, event: "push", status: "completed", conclusion: "cancelled", updated_at: "2026-01-03T00:00:00Z" },
          { id: 2, event: "pull_request", status: "completed", conclusion: "success", updated_at: "2026-01-04T00:00:00Z" },
          { id: 3, event: "push", status: "completed", conclusion: "success", updated_at: "2026-01-02T00:00:00Z" }
        ]);
        assertEqual(selected.id, 3, "Only completed push run should be selected");
      }]
    ];

    list.replaceChildren();
    let passed = 0;

    for (const [name, test] of tests) {
      const item = document.createElement("li");
      try {
        test();
        item.textContent = "PASS — " + name;
        item.style.color = "var(--success)";
        passed += 1;
      } catch (error) {
        item.textContent = "FAIL — " + name + ": " + error.message;
        item.style.color = "var(--danger)";
      }
      list.append(item);
    }

    summary.className = "status " + (passed === tests.length ? "success" : "error");
    summary.textContent = passed + " / " + tests.length + " tests passed.";
  }

  button.addEventListener("click", run);
  run();
})();
