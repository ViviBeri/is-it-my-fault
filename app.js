(() => {
  "use strict";

  const API_ROOT = "https://api.github.com";
  const API_VERSION = "2022-11-28";
  const VERDICTS = Object.freeze({
    NOT_YOURS: "Probably not yours",
    FLAKY: "Possibly flaky",
    CHECK_CHANGE: "Check your change",
    NOT_ENOUGH: "Not enough data"
  });

  function normalizeText(value) {
    return String(value || "").trim().replace(/\s+/g, " ").toLowerCase();
  }

  function stepIdentity(jobName, stepName) {
    return normalizeText(jobName) + "::" + normalizeText(stepName);
  }

  function isFailure(value) {
    return value === "failure" || value === "timed_out";
  }

  function classifyFailure(failure, baseRecords, sameCommitRecords) {
    const key = stepIdentity(failure.jobName, failure.stepName);
    const baseMatch = baseRecords.find(record =>
      stepIdentity(record.jobName, record.stepName) === key &&
      isFailure(record.conclusion)
    );

    if (baseMatch) {
      return {
        verdict: VERDICTS.NOT_YOURS,
        reason: "The same job and step failed in the latest completed push run on the base branch.",
        evidence: [baseMatch]
      };
    }

    const commitMatches = sameCommitRecords
      .filter(record => stepIdentity(record.jobName, record.stepName) === key)
      .sort((a, b) => {
        const dateDifference =
          new Date(a.runCreatedAt || 0).getTime() -
          new Date(b.runCreatedAt || 0).getTime();
        return dateDifference || a.attempt - b.attempt;
      });
    let failedRecord = null;
    let passedRecord = null;
    for (let index = 0; index < commitMatches.length; index += 1) {
      if (isFailure(commitMatches[index].conclusion)) {
        failedRecord = commitMatches[index];
        passedRecord = commitMatches.slice(index + 1).find(record =>
          record.conclusion === "success"
        );
        if (passedRecord) break;
      }
    }

    if (failedRecord && passedRecord) {
      return {
        verdict: VERDICTS.FLAKY,
        reason: "The same job and step failed and later passed on this pull request commit.",
        evidence: [failedRecord, passedRecord]
      };
    }

    const comparable = baseRecords.find(record =>
      stepIdentity(record.jobName, record.stepName) === key
    );

    if (comparable) {
      return {
        verdict: VERDICTS.CHECK_CHANGE,
        reason: "The same job and step exists in the latest completed base-branch push run, but it did not fail there.",
        evidence: [comparable]
      };
    }

    return {
      verdict: VERDICTS.NOT_ENOUGH,
      reason: "No matching job and step was found in the available base-branch or same-commit history.",
      evidence: []
    };
  }

  function deduplicateFailures(failures) {
    const grouped = new Map();

    for (const failure of failures) {
      const key = String(failure.workflowId || "unknown") + "::" +
        stepIdentity(failure.jobName, failure.stepName);
      const run = {
        runId: failure.runId,
        runUrl: failure.runUrl,
        jobUrl: failure.jobUrl,
        runAttempt: failure.runAttempt
      };
      const existing = grouped.get(key);
      if (!existing) {
        grouped.set(key, { ...failure, observedRuns: [run] });
        continue;
      }

      if (!existing.observedRuns.some(item =>
        item.runId === run.runId && item.runAttempt === run.runAttempt
      )) {
        existing.observedRuns.push(run);
      }
    }

    return Array.from(grouped.values());
  }

  function parsePullRequestUrl(value) {
    let url;
    try {
      url = new URL(value);
    } catch {
      throw new Error("Enter a valid GitHub pull request URL.");
    }

    if (url.protocol !== "https:" || url.hostname.toLowerCase() !== "github.com") {
      throw new Error("Only https://github.com pull request URLs are supported.");
    }

    const match = url.pathname.match(/^\/([^/]+)\/([^/]+)\/pull\/(\d+)(?:\/|$)/);
    if (!match) {
      throw new Error("URL must look like https://github.com/owner/repository/pull/123.");
    }

    return {
      owner: decodeURIComponent(match[1]),
      repo: decodeURIComponent(match[2]),
      number: Number(match[3])
    };
  }

  function parseNextLink(header) {
    if (!header) return null;
    for (const part of header.split(",")) {
      const match = part.match(/<([^>]+)>;\s*rel="next"/);
      if (match) return match[1];
    }
    return null;
  }

  function createApiClient(token) {
    async function request(url) {
      const target = new URL(url, API_ROOT);
      if (target.origin !== API_ROOT) {
        throw new Error("Blocked an unexpected API destination.");
      }

      const headers = {
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": API_VERSION
      };
      if (token) headers.Authorization = "Bearer " + token;

      let response;
      try {
        response = await fetch(target.href, {
          method: "GET",
          headers,
          cache: "no-store",
          credentials: "omit",
          referrerPolicy: "no-referrer"
        });
      } catch {
        throw new Error("Network request failed. Check your connection and try again.");
      }

      if (!response.ok) {
        const remaining = response.headers.get("X-RateLimit-Remaining");
        const reset = response.headers.get("X-RateLimit-Reset");
        const retryAfter = response.headers.get("Retry-After");
        if (response.status === 401) {
          throw new Error("GitHub rejected the token. Check it or clear it to retry public access.");
        }
        if (response.status === 403 && (remaining === "0" || retryAfter)) {
          const resetText = reset ? " Rate limit reset: " + new Date(Number(reset) * 1000).toLocaleTimeString() + "." : "";
          throw new Error("GitHub API rate limit reached." + resetText);
        }
        if (response.status === 429) {
          throw new Error("GitHub API rate limit reached. Retry after " + (retryAfter || "a short wait") + ".");
        }
        if (response.status === 403) {
          throw new Error("GitHub denied access. Check token permissions or repository organisation policy.");
        }
        if (response.status === 404) {
          throw new Error("Repository, pull request, or workflow data was not found. The repository may be private or inaccessible.");
        }
        if (response.status >= 500) {
          throw new Error("GitHub is temporarily unavailable (HTTP " + response.status + "). Try again later.");
        }
        throw new Error("GitHub API request failed (HTTP " + response.status + ").");
      }

      return {
        data: await response.json(),
        next: parseNextLink(response.headers.get("Link"))
      };
    }

    async function allPages(url, collectionKey) {
      const values = [];
      const visited = new Set();
      let nextUrl = url;

      while (nextUrl) {
        const target = new URL(nextUrl, API_ROOT);
        if (target.origin !== API_ROOT) {
          throw new Error("GitHub returned an unsafe pagination URL.");
        }
        if (visited.has(target.href)) {
          throw new Error("GitHub returned a repeated pagination URL.");
        }
        visited.add(target.href);

        const page = await request(target.href);
        const items = page.data && page.data[collectionKey];
        if (!Array.isArray(items)) {
          throw new Error("GitHub returned an unexpected response for " + collectionKey + ".");
        }
        values.push(...items);
        nextUrl = page.next;
      }

      return values;
    }

    return { request, allPages };
  }

  function repoPath(pr, suffix) {
    return "/repos/" + encodeURIComponent(pr.owner) + "/" +
      encodeURIComponent(pr.repo) + suffix;
  }

  function toStepRecords(jobs, run, attempt) {
    const records = [];
    for (const job of jobs) {
      const steps = Array.isArray(job.steps) ? job.steps : [];
      for (const step of steps) {
        if (!step.name) continue;
        records.push({
          jobName: job.name || "(unnamed job)",
          stepName: step.name,
          conclusion: step.conclusion || "unknown",
          jobUrl: job.html_url || null,
          runUrl: run.html_url || null,
          runId: run.id,
          attempt,
          runCreatedAt: run.created_at || null,
          commit: run.head_sha || null,
          workflowName: run.name || null
        });
      }
    }
    return records;
  }

  async function fetchJobsForAttempt(api, pr, run, attempt) {
    const path = repoPath(pr, "/actions/runs/" + run.id +
      "/attempts/" + attempt + "/jobs?per_page=100");
    return api.allPages(API_ROOT + path, "jobs");
  }

  async function fetchRunHistory(api, pr, run, includeAllAttempts) {
    const lastAttempt = Math.max(1, Number(run.run_attempt) || 1);
    const attempts = includeAllAttempts
      ? Array.from({ length: lastAttempt }, (_, index) => index + 1)
      : [lastAttempt];
    const records = [];

    for (const attempt of attempts) {
      const jobs = await fetchJobsForAttempt(api, pr, run, attempt);
      records.push(...toStepRecords(jobs, run, attempt));
    }
    return records;
  }

  async function fetchRuns(api, pr, query) {
    const url = new URL(API_ROOT + repoPath(pr, "/actions/runs"));
    url.searchParams.set("per_page", "100");
    for (const [key, value] of Object.entries(query)) {
      url.searchParams.set(key, String(value));
    }
    return api.allPages(url.href, "workflow_runs");
  }

  function latestCompletedPushRun(runs) {
    return runs
      .filter(run =>
        run.event === "push" &&
        run.status === "completed" &&
        (run.conclusion === "success" || isFailure(run.conclusion))
      )
      .sort((a, b) =>
        new Date(b.updated_at || b.created_at).getTime() -
        new Date(a.updated_at || a.created_at).getTime()
      )[0] || null;
  }

  async function analysePullRequest(pr, token) {
    const api = createApiClient(token);
    const prResponse = await api.request(
      API_ROOT + repoPath(pr, "/pulls/" + pr.number)
    );
    const pull = prResponse.data;

    if (!pull.head || !pull.head.sha || !pull.base || !pull.base.ref) {
      throw new Error("GitHub returned incomplete pull request metadata.");
    }
    if (pull.state !== "open" && pull.state !== "closed") {
      throw new Error("GitHub returned an unknown pull request state.");
    }

    const headSha = pull.head.sha;
    const baseBranch = pull.base.ref;

    const prRuns = await fetchRuns(api, pr, { head_sha: headSha });
    const relevantRuns = prRuns.filter(run =>
      run.head_sha === headSha &&
      run.status === "completed" &&
      (run.conclusion === "failure" || run.conclusion === "timed_out")
    );

    // Compare each failed run only with history from its own workflow and event.
    const histories = new Map();
    async function historyFor(run) {
      const key = run.workflow_id + ":" + run.event;
      if (histories.has(key)) return histories.get(key);

      const url = new URL(API_ROOT + repoPath(pr,
        "/actions/workflows/" + run.workflow_id + "/runs"));
      url.searchParams.set("branch", baseBranch);
      url.searchParams.set("event", "push");
      url.searchParams.set("status", "completed");
      url.searchParams.set("per_page", "20");
      const baseRuns = await api.allPages(url.href, "workflow_runs");
      const baseRun = latestCompletedPushRun(baseRuns);
      const baseRecords = baseRun
        ? await fetchRunHistory(api, pr, baseRun, false)
        : [];

      const sameCommitRecords = [];
      for (const item of prRuns.filter(other =>
        other.workflow_id === run.workflow_id &&
        other.event === run.event &&
        other.status === "completed" &&
        (other.conclusion === "success" || isFailure(other.conclusion))
      )) {
        sameCommitRecords.push(...await fetchRunHistory(api, pr, item, true));
      }

      const history = { baseRecords, sameCommitRecords };
      histories.set(key, history);
      return history;
    }

    const failedJobs = [];
    const runsWithoutJobDetails = [];
    for (const run of relevantRuns) {
      const attempt = Math.max(1, Number(run.run_attempt) || 1);
      const jobs = await fetchJobsForAttempt(api, pr, run, attempt);
      if (!jobs.length) {
        runsWithoutJobDetails.push({
          runId: run.id,
          runUrl: run.html_url || null,
          workflowName: run.name || "Workflow",
          conclusion: run.conclusion,
          runAttempt: attempt
        });
        continue;
      }
      const { baseRecords, sameCommitRecords } = await historyFor(run);
      for (const job of jobs) {
        if (!isFailure(job.conclusion)) continue;
        const failedSteps = (Array.isArray(job.steps) ? job.steps : [])
          .filter(step => isFailure(step.conclusion));
        const stepsToShow = failedSteps.length
          ? failedSteps
          : [{ name: "Job failed; GitHub reported no failed step detail.", conclusion: job.conclusion }];

        for (const step of stepsToShow) {
          const failure = {
            jobName: job.name || "(unnamed job)",
            stepName: step.name,
            conclusion: step.conclusion || job.conclusion
          };
          const assessment = classifyFailure(
            failure,
            baseRecords,
            sameCommitRecords
          );
          failedJobs.push({
            jobName: failure.jobName,
            stepName: failure.stepName,
            conclusion: failure.conclusion,
            jobUrl: job.html_url || null,
            runUrl: run.html_url || null,
            runAttempt: attempt,
            runId: run.id,
            workflowId: run.workflow_id,
            verdict: assessment.verdict,
            reason: assessment.reason,
            evidence: assessment.evidence
          });
        }
      }
    }

    const uniqueFailedJobs = deduplicateFailures(failedJobs);

    return {
      repository: pr.owner + "/" + pr.repo,
      pullNumber: pr.number,
      pullTitle: pull.title || "Pull request #" + pr.number,
      pullUrl: pull.html_url,
      headSha,
      baseBranch,
      prRunCount: prRuns.length,
      failedRunCount: relevantRuns.length,
      failedJobCount: uniqueFailedJobs.length,
      runsWithoutJobDetails,
      failedJobs: uniqueFailedJobs
    };
  }

  function safeExternalLink(url, label) {
    if (!url) return null;
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== "https:" || parsed.hostname !== "github.com") return null;
      const link = document.createElement("a");
      link.href = parsed.href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = label;
      return link;
    } catch {
      return null;
    }
  }

  function renderResults(result, container) {
    container.replaceChildren();
    const heading = document.createElement("h2");
    heading.className = "result-heading";
    heading.textContent = "Results for " + result.repository + " #" + result.pullNumber;
    container.append(heading);

    const summary = document.createElement("p");
    summary.className = "result-meta";
    summary.textContent = result.pullTitle + " · base: " + result.baseBranch +
      " · commit: " + result.headSha.slice(0, 12) +
      " · " + result.prRunCount + " workflow run(s) inspected";
    container.append(summary);

    const prLink = safeExternalLink(result.pullUrl, "Open pull request");
    if (prLink) container.append(prLink);

    const unavailableRuns = Array.isArray(result.runsWithoutJobDetails)
      ? result.runsWithoutJobDetails
      : [];
    if (unavailableRuns.length) {
      const note = document.createElement("p");
      note.className = "panel empty-state";
      note.setAttribute("role", "note");
      note.textContent = unavailableRuns.length +
        " failed workflow run(s) did not return job details. Their steps could not be classified.";
      container.append(note);

      const unavailableLinks = document.createElement("ul");
      unavailableLinks.className = "evidence-list";
      for (const run of unavailableRuns) {
        const link = safeExternalLink(run.runUrl, "Open " + run.workflowName + " failed run");
        if (!link) continue;
        const item = document.createElement("li");
        item.append(link);
        unavailableLinks.append(item);
      }
      if (unavailableLinks.childElementCount) container.append(unavailableLinks);
    }

    if (!result.failedJobs.length) {
      const empty = document.createElement("p");
      empty.className = "panel empty-state";
      if (Number(result.failedRunCount) > 0) {
        empty.textContent = "GitHub reported " + result.failedRunCount +
          " failed workflow run(s), but no failed job steps were available. " +
          "No verdict can be assigned from this data.";
      } else {
        empty.textContent = "No completed failed workflow jobs were found for this pull request commit. " +
          "This is not a verdict that the changes are safe.";
      }
      container.append(empty);
      return;
    }

    for (const item of result.failedJobs) {
      const card = document.createElement("article");
      card.className = "result-card";

      const title = document.createElement("h3");
      title.textContent = item.jobName;
      card.append(title);

      const verdict = document.createElement("span");
      verdict.className = "verdict " + (
        item.verdict === VERDICTS.NOT_YOURS ? "not-yours" :
        item.verdict === VERDICTS.FLAKY ? "flaky" :
        item.verdict === VERDICTS.CHECK_CHANGE ? "check-change" : "not-enough"
      );
      verdict.textContent = item.verdict;
      card.append(verdict);

      const step = document.createElement("p");
      step.textContent = "Failed step: " + item.stepName;
      card.append(step);

      const reason = document.createElement("p");
      reason.className = "result-meta";
      const observedRuns = Array.isArray(item.observedRuns) && item.observedRuns.length
        ? item.observedRuns
        : [{ runId: item.runId, runUrl: item.runUrl, jobUrl: item.jobUrl, runAttempt: item.runAttempt }];
      reason.textContent = item.reason + " (observed in " + observedRuns.length +
        " failed run(s); latest attempt " + item.runAttempt + ")";
      card.append(reason);

      const links = document.createElement("ul");
      links.className = "evidence-list";
      const jobLink = safeExternalLink(item.jobUrl, "Open failed job");
      if (jobLink) {
        const li = document.createElement("li");
        li.append(jobLink);
        links.append(li);
      }
      for (const observedRun of observedRuns) {
        const runLink = safeExternalLink(
          observedRun.runUrl,
          "Open pull request workflow run #" + observedRun.runId
        );
        if (!runLink) continue;
        const li = document.createElement("li");
        li.append(runLink);
        links.append(li);
      }

      for (const evidence of item.evidence) {
        const li = document.createElement("li");
        const label = evidence.conclusion + " in " + evidence.jobName +
          " / " + evidence.stepName +
          (evidence.attempt ? " (attempt " + evidence.attempt + ")" : "");
        const link = safeExternalLink(evidence.jobUrl || evidence.runUrl, label);
        if (link) li.append(link);
        else li.textContent = label;
        links.append(li);
      }

      if (links.childNodes.length) {
        const evidenceHeading = document.createElement("h4");
        evidenceHeading.textContent = "Evidence";
        card.append(evidenceHeading, links);
      }
      container.append(card);
    }
  }

  function initialisePage() {
    const form = document.getElementById("analysis-form");
    if (!form) return;

    const urlInput = document.getElementById("pr-url");
    const tokenInput = document.getElementById("github-token");
    const button = document.getElementById("analyse-button");
    const clearButton = document.getElementById("clear-token");
    const status = document.getElementById("status");
    const results = document.getElementById("results");

    let tokenInMemory = "";

    clearButton.addEventListener("click", () => {
      tokenInMemory = "";
      tokenInput.value = "";
      status.className = "status";
      status.setAttribute("role", "status");
      status.textContent = "Token cleared from this page's memory.";
    });

    form.addEventListener("submit", async event => {
      event.preventDefault();
      results.replaceChildren();
      results.setAttribute("aria-busy", "true");
      form.setAttribute("aria-busy", "true");
      status.className = "status";
      status.setAttribute("role", "status");
      status.textContent = "Contacting GitHub and collecting workflow evidence…";
      button.disabled = true;
      button.textContent = "Analysing…";

      tokenInMemory = tokenInput.value.trim();

      try {
        const pr = parsePullRequestUrl(urlInput.value.trim());
        const result = await analysePullRequest(pr, tokenInMemory);
        renderResults(result, results);
        status.className = "status success";
        status.textContent = "Analysis complete. Review the evidence links before drawing a conclusion.";
      } catch (error) {
        status.className = "status error";
        status.setAttribute("role", "alert");
        status.textContent = error instanceof Error ? error.message : "Unexpected error.";
      } finally {
        results.setAttribute("aria-busy", "false");
        form.setAttribute("aria-busy", "false");
        button.disabled = false;
        button.textContent = "Analyse checks";
      }
    });
  }

  window.IITMF = Object.freeze({
    VERDICTS,
    parsePullRequestUrl,
    classifyFailure,
    deduplicateFailures,
    latestCompletedPushRun,
    createApiClient,
    analysePullRequest,
    renderResults
  });

  if ("serviceWorker" in navigator && location.protocol !== "file:") {
    navigator.serviceWorker.register("./sw.js", { scope: "./" }).catch(error => {
      console.warn("Offline app-shell support could not be enabled.", error);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initialisePage, { once: true });
  } else {
    initialisePage();
  }
})();