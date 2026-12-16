import { chromium } from "playwright";

const appUrl = "https://viviberi.github.io/is-it-my-fault/";
const pullRequestUrl = "https://github.com/ViviBeri/is-it-my-fault/pull/1";
const expectedVerdict = "Probably not yours";

const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(120_000);

  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));

  await page.goto(appUrl, { waitUntil: "networkidle" });
  await page.locator("#pr-url").fill(pullRequestUrl);
  await page.locator("#analyse-button").click();

  await page.locator("#status").filter({ hasText: "Analysis complete" }).waitFor();
  const resultCards = page.locator(".result-card");
  await resultCards.first().waitFor();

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
