// Offline (every non-loopback request fails) and no on-device model: a failed turn keeps the
// visitor's message and offers "Send again", which resends it once the network is back.
// Run against the local fictional-shop demo (npm run dev:hybrid). No request leaves loopback.
import assert from "node:assert/strict";
import { chromium } from "playwright";

const base = new URL(process.env.FINDER_URL || "http://localhost:8088");
assert.ok(["localhost", "127.0.0.1"].includes(base.hostname), "Use the local demo");
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
try {
  for (const path of ["/", "/s/akari/"]) {
    const page = await browser.newPage();
    const external = [];
    await page.route("**/*", route => {
      const url = new URL(route.request().url());
      if (url.origin === base.origin) return route.continue();
      external.push(url.hostname);
      return route.abort("internetdisconnected");
    });
    await page.addInitScript(() => { window.LanguageModel = undefined; });
    await page.goto(new URL(path, base).href);
    const input = page.locator("#ns-input");
    await page.locator(".hybrid-usage-note").waitFor({ state: "attached", timeout: 30000 });
    if (!(await input.isVisible())) await page.locator("#assistant-toggle").click();
    await page.locator("#ns-send:not([disabled])").waitFor({ timeout: 30000 });
    // A cross-shop question on the town guide and a live check on the shop page both need the cloud.
    const question = path === "/" ? "Compare Trattoria Sole and Canton Ryu for a group dinner"
      : "Check availability for 2 guests tomorrow at 19:00";
    await input.fill(question);
    await page.locator("#ns-send").click();
    const failure = page.locator("#ns-msgs .ns-msg.bot", { hasText: "⚠️" }).last();
    await failure.waitFor({ timeout: 60000 });
    const retry = failure.locator(".hybrid-retry");
    await retry.waitFor();
    assert.equal(await page.locator("#ns-msgs .ns-msg.user").last().textContent(), question, "the message is preserved");
    assert.ok(external.length > 0, "the cloud request was attempted and failed");
    const usersBefore = await page.locator("#ns-msgs .ns-msg.user").count();
    await retry.click();
    await page.waitForFunction(count => document.querySelectorAll("#ns-msgs .ns-msg.user").length === count + 1, usersBefore);
    assert.equal(await page.locator("#ns-msgs .ns-msg.user").last().textContent(), question, "Send again resends the same message");
    await page.locator("#ns-msgs .ns-msg.bot", { hasText: "⚠️" }).nth(1).waitFor({ timeout: 60000 });
    assert.equal(await page.locator("#ns-msgs .hybrid-retry").count(), 1, "only the latest failure offers a retry");
    console.log(`ok ${path}: failure kept the message and Send again resent it`);
    await page.close();
  }
} finally { await browser.close(); }
