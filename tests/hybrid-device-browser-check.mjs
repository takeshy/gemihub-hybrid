// Run against the local fictional-shop demo. Chrome's LanguageModel is
// simulated; no request leaves loopback and no real reservation is made.
import assert from "node:assert/strict";
import { chromium } from "playwright";

const base = new URL(process.env.FINDER_URL || "http://localhost:8088");
assert.ok(["localhost", "127.0.0.1"].includes(base.hostname), "Use the local demo");
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
try {
  for (const [path, initial] of [["/", "available"], ["/", "downloadable"], ["/s/akari/", "downloadable"], ["/", "unsupported"]]) {
    const page = await browser.newPage();
    await page.route("**/*", route => new URL(route.request().url()).origin === base.origin
      ? route.continue() : route.abort());
    await page.addInitScript(state => {
      window.deviceLoadStarts = 0;
      window.LanguageModel = state === "unsupported" ? undefined : {
        async availability() { return state; },
        create({ monitor } = {}) {
          window.deviceLoadStarts++;
          if (window.deviceLoadStarts > 1) return Promise.resolve({
            prompt: async () => "We open at 17:00.",
            promptStreaming: () => new ReadableStream({ start(controller) {
              controller.enqueue("We open at 17:00."); controller.close();
            } }),
            destroy() {},
          });
          return new Promise(resolve => {
            window.finishDeviceLoad = () => { state = "available"; resolve({ destroy() {} }); };
            monitor?.({ addEventListener(_type, report) { report({ loaded: 0.4, total: 1 }); } });
          });
        },
      };
    }, initial);

    await page.goto(new URL(path, base).href);
    const input = page.locator("#ns-input");
    const send = page.locator("#ns-send");
    const chip = page.locator(".hybrid-chip[data-kind=local]");
    if (path !== "/" && !(await input.isVisible())) {
      const open = page.locator("#assistant-toggle");
      await open.click();
    }
    const usage = page.locator(".hybrid-usage-note");
    await usage.waitFor();
    if (path === "/") assert.match(await usage.locator("strong").innerText(), /^On-device AI .*shop hours and addresses offline, with no call limit/);
    assert.match(await usage.textContent(), /40 calls per 10 minutes/);
    assert.equal(await input.isEnabled(), true);
    assert.equal(await send.isEnabled(), true);
    assert.equal(await chip.isEnabled(), true);
    const settings = page.locator("#ai-settings-open");
    if (initial === "unsupported") {
      assert.equal(await page.evaluate(() => window.deviceLoadStarts), 0);
      await page.close();
      continue;
    }
    if (initial === "downloadable") {
      assert.equal(await page.evaluate(() => window.deviceLoadStarts), 0);
      await settings.click();
      await page.getByRole("dialog").getByText(/Open saved town.*ask Nano about saved shop details.*offline/).waitFor();
      await page.locator(".hybrid-controls button").click();
    }
    await page.waitForFunction(() => typeof window.finishDeviceLoad === "function");
    await page.evaluate(() => window.finishDeviceLoad());
    await page.waitForFunction(() => document.querySelector("#ns-send")?.disabled === false);
    assert.equal(await chip.isDisabled(), false);
    await page.waitForFunction(() => document.querySelector("#ai-settings-open")?.dataset.device === "ready");
    assert.match(await settings.textContent(), /On-device AI ready/);
    if (initial === "downloadable") await page.locator("#ai-setup-close").click();
    await chip.click();
    await page.locator("#ns-msgs .ns-msg.user").waitFor();
    await page.close();
  }
} finally { await browser.close(); }
console.log("Optional Nano setup and cloud chat controls passed.");
