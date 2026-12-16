import { chromium } from "playwright";

const appUrl = "https://viviberi.github.io/is-it-my-fault/";
const pullRequestUrl = "https://github.com/ViviBeri/is-it-my-fault/pull/1";
const expectedVerdict = "Probably not yours";

const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(30_000);

  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));

  await page.goto(appUrl, { waitUntil: "domcontentloaded" });
  await page.locator("#pr-url").fill(pullRequestUrl);
  await page.locator("#analyse-button").click();

  await page.waitForFunction(() => {
    const status = document.querySelector("#status")?.textContent || "";
    return status.startsWith("Analysis complete.") ||
      status.includes("GitHub") ||
      status.includes("Network request failed") ||
      status.includes("not found") ||
      status.includes("denied") ||
      status.includes("rate limit");
  }, { timeout: 90_000 });

  const status = await page.locator("#status").innerText();
  if (!status.startsWith("Analysis complete.")) {
    throw new Error(`Published app did not complete analysis: ${status}`);
  }

  const verdicts = await page.locator(".verdict").allTextContents();
  const evidence = await page.locator(".evidence-list").allTextContents();

  if (!verdicts.includes(expectedVerdict)) {
    throw new Error(
      `Expected "${expectedVerdict}", received: ${JSON.stringify(verdicts)}`
    );
  }

  if (!evidence.some(text => text.includes("Intentional controlled failure"))) {
    throw new Error("Expected base-branch failed-step evidence was not rendered.");
  }

  if (pageErrors.length) {
    throw new Error(`Uncaught browser errors: ${pageErrors.join("; ")}`);
  }

  console.log(JSON.stringify({
    status: "passed",
    appUrl,
    pullRequestUrl,
    expectedVerdict,
    verdicts,
    evidence,
    pageErrors
  }, null, 2));
} finally {
  await browser.close();
}
