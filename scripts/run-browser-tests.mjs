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
  ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json; charset=utf-8"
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
  assert.equal(summary, "27 / 27 tests passed.", "Browser verdict test suite must pass");
  const testRows = await page.locator("#test-results li").allInnerTexts();
  assert.equal(testRows.length, 27, "Expected 18 unit tests and 9 shared fixtures");
  assert.ok(testRows.every(row => row.startsWith("PASS —")), "Every test row must pass");

  const fixtureResponse = await page.request.get(baseUrl + "/fixtures/verdict-cases.json");
  assert.equal(fixtureResponse.status(), 200, "Shared fixture file must be served");
  const fixtureSet = await fixtureResponse.json();
  assert.equal(fixtureSet.cases.length, 9, "Expected nine shared verdict fixtures");

  const manifestResponse = await page.request.get(baseUrl + "/manifest.webmanifest");
  assert.equal(manifestResponse.status(), 200, "PWA manifest must be served");
  const manifest = await manifestResponse.json();
  assert.equal(manifest.display, "standalone", "PWA must request standalone display mode");
  assert.equal(manifest.start_url, "./", "PWA start URL must remain within the GitHub Pages project path");
  assert.ok(manifest.icons.some(icon => icon.sizes === "192x192"));
  assert.ok(manifest.icons.some(icon => icon.sizes === "512x512"));

  await page.evaluate(async () => {
    await navigator.serviceWorker.register("./sw.js", { scope: "./" });
    await navigator.serviceWorker.ready;
  });
  const workerPolicy = await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration("./");
    const response = await fetch("./sw.js", { cache: "no-store" });
    return {
      registered: Boolean(registration?.active || registration?.installing || registration?.waiting),
      scope: registration?.scope,
      source: await response.text()
    };
  });
  assert.equal(workerPolicy.registered, true, "Static-shell service worker must register on localhost");
  assert.ok(workerPolicy.scope.endsWith("/"), "Service worker scope must be directory-scoped");
  assert.ok(workerPolicy.source.includes('url.origin !== self.location.origin'),
    "Service worker must ignore cross-origin requests, including GitHub API requests");
  assert.ok(workerPolicy.source.includes('request.method !== "GET"'),
    "Service worker must not intercept non-GET requests");
  assert.ok(workerPolicy.source.includes('"./offline.html"'),
    "Service worker must provide an offline navigation fallback");

  const offlinePage = await browser.newPage();
  await offlinePage.goto(baseUrl + "/", { waitUntil: "networkidle" });
  await offlinePage.evaluate(() => navigator.serviceWorker.ready);
  await offlinePage.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await offlinePage.context().setOffline(true);
  await offlinePage.reload({ waitUntil: "domcontentloaded" });
  assert.equal(await offlinePage.locator("h1").innerText(), "You are offline",
    "Offline navigation must return the cached offline fallback");
  await offlinePage.context().setOffline(false);
  await offlinePage.reload({ waitUntil: "networkidle" });
  assert.equal(await offlinePage.title(), "Is it my fault?",
    "The app must recover after connectivity returns");
  await offlinePage.close();

  const appPage = await browser.newPage();
  appPage.on("pageerror", error => pageErrors.push(error.message));
  await appPage.goto(baseUrl + "/", { waitUntil: "networkidle" });
  assert.equal(await appPage.title(), "Is it my fault?");
  assert.equal(await appPage.locator("#github-token").getAttribute("type"), "password");
  assert.equal(await appPage.locator("#github-token").getAttribute("autocomplete"), "off");

  const tokenDescriptionId = await appPage.locator("#github-token").getAttribute("aria-describedby");
  assert.equal(tokenDescriptionId, "token-note", "Token input must reference its security guidance");
  assert.equal(await appPage.locator("#token-note").count(), 1, "Token guidance must exist");
  assert.equal(await appPage.locator("#status").getAttribute("role"), "status");
  assert.equal(await appPage.locator("#status").getAttribute("aria-atomic"), "true");
  assert.equal(await appPage.locator("#results").getAttribute("aria-live"), "polite");
  assert.equal(await appPage.locator("#results").getAttribute("aria-atomic"), "true");

  await appPage.keyboard.press("Tab");
  assert.equal(await appPage.evaluate(() => document.activeElement?.classList.contains("brand")), true,
    "Keyboard navigation must focus the first page link");
  const focusOutline = await appPage.evaluate(() => {
    const style = getComputedStyle(document.activeElement);
    return { style: style.outlineStyle, width: style.outlineWidth };
  });
  assert.equal(focusOutline.style, "solid", "Keyboard focus must have a visible outline");
  assert.equal(focusOutline.width, "3px", "Keyboard focus outline must meet the app's visible focus rule");

  const mobilePage = await browser.newPage({ viewport: { width: 320, height: 740 } });
  await mobilePage.goto(baseUrl + "/", { waitUntil: "networkidle" });
  const mobileWidths = await mobilePage.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth
  }));
  assert.ok(mobileWidths.content <= mobileWidths.viewport,
    "The app must not overflow horizontally at a 320px viewport");
  await mobilePage.close();
  await appPage.locator("#pr-url").fill("https://example.com/owner/repo/pull/42");
  await appPage.locator("#analyse-button").click();
  await appPage.locator("#status").filter({ hasText: "Only https://github.com pull request URLs are supported." }).waitFor();

  assert.deepEqual(pageErrors, [], "No uncaught browser JavaScript errors are allowed");

  process.stdout.write("PASS: " + summary + "\n");
  process.stdout.write("PASS: 9 shared JSON fixtures loaded\n");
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
