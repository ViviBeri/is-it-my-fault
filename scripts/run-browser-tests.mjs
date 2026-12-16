import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { chromium } from "playwright";

const root = resolve(process.cwd());
const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml"
};

const server = createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, "http://127.0.0.1").pathname);
    const relativePath = pathname === "/" ? "/index.html" : pathname;
    const filePath = resolve(root, "." + relativePath);

    if (!filePath.startsWith(root + sep)) {
      response.writeHead(403).end("Forbidden");
      return;
    }

    const fileStat = await stat(filePath);
    if (!fileStat.isFile()) {
      response.writeHead(404).end("Not found");
      return;
    }

    const body = await readFile(filePath);
    response.writeHead(200, {
      "Content-Type": mimeTypes[extname(filePath)] || "application/octet-stream",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    });
    response.end(body);
  } catch {
    response.writeHead(404).end("Not found");
  }
});

let browser;

try {
  await new Promise((resolveListen, rejectListen) => {
    server.once("error", rejectListen);
    server.listen(0, "127.0.0.1", resolveListen);
  });

  const address = server.address();
  assert.ok(address && typeof address === "object");
  const baseUrl = "http://127.0.0.1:" + address.port;

  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.message));

  await page.goto(baseUrl + "/tests.html", { waitUntil: "networkidle" });
  await page.locator("#test-summary").waitFor({ state: "visible" });
  await page.waitForFunction(() => {
    const summary = document.querySelector("#test-summary");
    return summary && !summary.textContent.includes("Waiting to run.");
  });

  const summary = (await page.locator("#test-summary").innerText()).trim();
  assert.equal(summary, "19 / 19 tests passed.", "Browser verdict test suite must pass");
  const testRows = await page.locator("#test-results li").allInnerTexts();
  assert.equal(testRows.length, 19, "Expected 13 unit tests and 6 shared fixtures");
  assert.ok(testRows.every(row => row.startsWith("PASS —")), "Every test row must pass");

  const fixtureResponse = await page.request.get(baseUrl + "/fixtures/verdict-cases.json");
  assert.equal(fixtureResponse.status(), 200, "Shared fixture file must be served");
  const fixtureSet = await fixtureResponse.json();
  assert.equal(fixtureSet.cases.length, 6, "Expected six shared verdict fixtures");

  const appPage = await browser.newPage();
  appPage.on("pageerror", error => pageErrors.push(error.message));
  await appPage.goto(baseUrl + "/", { waitUntil: "networkidle" });
  assert.equal(await appPage.title(), "Is it my fault?");
  assert.equal(await appPage.locator("#github-token").getAttribute("type"), "password");
  assert.equal(await appPage.locator("#github-token").getAttribute("autocomplete"), "off");
  await appPage.locator("#pr-url").fill("https://example.com/owner/repo/pull/42");
  await appPage.locator("#analyse-button").click();
  await appPage.locator("#status").filter({ hasText: "Only https://github.com pull request URLs are supported." }).waitFor();

  assert.deepEqual(pageErrors, [], "No uncaught browser JavaScript errors are allowed");

  process.stdout.write("PASS: " + summary + "\n");
  process.stdout.write("PASS: 6 shared JSON fixtures loaded\n");
  process.stdout.write("PASS: application loads and rejects a non-GitHub host\n");
  process.stdout.write("PASS: token input remains password-only with autocomplete disabled\n");
  process.stdout.write("PASS: no uncaught browser JavaScript errors\n");
} catch (error) {
  process.stderr.write((error instanceof Error ? error.stack : String(error)) + "\n");
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  await new Promise(resolveClose => server.close(resolveClose));
}
