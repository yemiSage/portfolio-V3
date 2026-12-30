import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { chromium } from "playwright-core";

const baseURL = process.env.RESPONSIVE_BASE_URL || "http://localhost:3000";
const widths = [280, 320, 360, 375, 390, 414, 480, 640, 767, 768, 820, 912, 1024, 1199, 1200, 1280, 1440, 1920, 2560];
const routes = ["/", "/about", "/guestbook", "/projects/limestone", "/projects/stayafrika", "/projects/tasafrica", "/resume"];
let browser;

before(async () => {
  browser = await chromium.launch({ channel: "chrome", headless: true });
});
after(async () => browser?.close());

async function openPage(route, viewport = { width: 375, height: 900 }) {
  const page = await browser.newPage({ viewport, reducedMotion: "reduce" });
  await page.goto(new URL(route, baseURL).href, { waitUntil: "domcontentloaded" });
  await page.locator("#root .portfolio, #root .case-study-page").waitFor();
  await page.locator(".preloader").waitFor({ state: "detached" });
  return page;
}

for (const route of routes) {
  test(`${route} fits phone, tablet and desktop widths`, async () => {
    const page = await openPage(route);
    try {
      for (const width of widths) {
        await page.setViewportSize({ width, height: 900 });
        // Let ResizeObserver-based figures settle at the new viewport size.
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        const header = page.locator(".shared-site-header");
        if (width < 1200) await header.waitFor({ state: "visible" });
        else await header.waitFor({ state: "hidden" });
        const layout = await page.evaluate(() => ({
          viewport: innerWidth,
          document: document.documentElement.scrollWidth,
          overlaps: [...document.querySelectorAll(".identity-top")].filter(e => e.getClientRects().length && getComputedStyle(e).display !== "none").some(row => {
            const children = [...row.children].filter(e => e.getClientRects().length).map(e => e.getBoundingClientRect());
            return children.length > 1 && children[0].right > children[1].left + 1;
          }),
          resumeOverflow: [...document.querySelectorAll(".resume-toolbar a")].some(e => e.getBoundingClientRect().right > innerWidth + 1),
        }));
        assert.ok(layout.document <= layout.viewport + 1, `${route} overflows at ${width}px: ${JSON.stringify(layout)}`);
        assert.equal(layout.overlaps, false, `${route} navigation overlaps at ${width}px`);
        assert.equal(layout.resumeOverflow, false, `Resume actions overflow at ${width}px`);
      }
    } finally { await page.close(); }
  });
}

for (const route of ["/", "/about"]) {
  test(`${route} navigation works in landscape and resets after resizing`, async () => {
    const page = await openPage(route, { width: 844, height: 390 });
    try {
      await page.getByRole("button", { name: "Open navigation menu", exact: true }).click();
      await page.getByRole("navigation", { name: "Mobile navigation", exact: true }).waitFor();
      await page.getByRole("navigation", { name: "Mobile navigation", exact: true }).getByRole("link", { name: "Resume", exact: true }).scrollIntoViewIfNeeded();
      await page.keyboard.press("Escape");
      await page.getByRole("navigation", { name: "Mobile navigation", exact: true }).waitFor({ state: "hidden" });
      await page.getByRole("button", { name: "Open navigation menu", exact: true }).click();
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.getByRole("navigation", { name: "Mobile navigation", exact: true }).waitFor({ state: "hidden" });
      assert.notEqual(await page.evaluate(() => document.body.style.overflow), "hidden", "Desktop must allow scrolling after the menu closes");
      await page.setViewportSize({ width: 375, height: 812 });
      await page.getByRole("button", { name: "Open navigation menu", exact: true }).waitFor();
    } finally { await page.close(); }
  });
}

test("Direct resume visits render both pages and offer the same public PDF", async () => {
  const page = await openPage("/resume");
  try {
    const pages = page.locator(".resume-pages img");
    await pages.nth(1).waitFor();
    await pages.evaluateAll(images => Promise.all(images.map(image => image.decode())));
    assert.equal(await pages.count(), 2);
    assert.equal(new URL(page.url()).pathname, "/resume");
    const previewRequests = await page.evaluate(() =>
      performance.getEntriesByType("resource").map(entry => new URL(entry.name).pathname)
    );
    assert.ok(!previewRequests.some(path => path.endsWith(".pdf") || path.includes("pdf.worker")));

    const href = await page.getByRole("link", { name: "Open PDF" }).getAttribute("href");
    assert.equal(href, "/resume/opeyemi-adegboye-resume.pdf");
    assert.equal(await page.locator(".resume-actions a[download]").getAttribute("href"), href);
    const response = await page.request.get(new URL(href, baseURL).href);
    assert.equal(response.status(), 200);
    assert.match(response.headers()["content-type"], /^application\/pdf\b/);
    assert.equal((await response.body()).subarray(0, 5).toString(), "%PDF-");
  } finally {
    await page.close();
  }
});

test("Resume links open in the site browser on both pages", async () => {
  const page = await openPage("/resume");
  try {
    const links = page.locator(".resume-page a");
    assert.equal(await links.count(), 12);
    const destinations = await links.evaluateAll(anchors => anchors.map(anchor => anchor.href));
    for (const url of [
      "https://www.linkedin.com/company/tasafrica/",
      "https://www.linkedin.com/company/lights-on-heights/",
      "https://linktr.ee/stemaschoolbypha",
      "https://www.producthubafrica.org/",
      "https://tsesltd.com.ng/",
    ]) {
      assert.ok(destinations.includes(url), `Missing résumé link: ${url}`);
    }
    assert.equal(await page.locator('.resume-page a[href^="mailto:"]').count(), 2);
    assert.equal(await page.locator('.resume-page a[href^="tel:"]').count(), 1);
    // Simulate the same-origin portfolio link on production without loading third-party sites.
    await links.first().evaluate(link => { link.href = location.origin + "/"; });
    await page.route("**/*", route => route.request().isNavigationRequest()
      ? route.fulfill({ contentType: "text/html", body: "Preview" })
      : route.continue());
    for (const width of [375, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const link of await page.locator('.resume-page a[href^="http"]').all()) {
        const href = await link.getAttribute("href");
        await link.click();
        const sheet = page.locator(".iab-sheet");
        await sheet.waitFor();
        assert.equal(await sheet.locator(".iab-open").getAttribute("href"), href);
        const host = new URL(href).hostname;
        if (["wa.me", "tsesltd.com.ng", "www.linkedin.com", "linktr.ee"].includes(host)) {
          if (host === "wa.me") assert.match(href, /^https:\/\/wa\.me\/\d+$/);
          await sheet.locator(".iab-fallback").waitFor();
          assert.equal(await sheet.locator(".iab-fallback a").getAttribute("href"), href);
        } else {
          assert.equal(await sheet.locator("iframe").getAttribute("src"), href);
        }
        await sheet.getByRole("button", { name: "Close", exact: true }).click();
        await sheet.waitFor({ state: "detached" });
      }
    }
    assert.equal(new URL(page.url()).pathname, "/resume");
  } finally { await page.close(); }
});

test("Resume preview controls fit narrow phones", async () => {
  const page = await openPage("/about", { width: 280, height: 700 });
  try {
    await page.route("https://example.com/", route => route.fulfill({ contentType: "text/html", body: "Preview" }));
    await page.evaluate(() => window.dispatchEvent(new CustomEvent("open-in-app-browser", { detail: "https://example.com/" })));
    await page.locator(".iab-header").waitFor();
    for (const width of [280, 320, 375, 430]) {
      await page.setViewportSize({ width, height: 700 });
      assert.ok(await page.locator(".iab-address").evaluate(e => e.clientWidth >= 100), `Preview address is squeezed at ${width}px`);
      assert.ok(await page.locator(".iab-header").evaluate(e => e.scrollWidth <= e.clientWidth + 1), `Preview toolbar overflows at ${width}px`);
    }
  } finally { await page.close(); }
});
