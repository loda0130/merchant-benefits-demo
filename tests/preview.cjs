const { chromium } = require("playwright-core");
const fs = require("node:fs"),
  assert = require("node:assert/strict"),
  { fork } = require("node:child_process");
fs.mkdirSync(".tmp", { recursive: true });
const dir = fs.mkdtempSync(".tmp/view-");
console.log(dir);
for (const name of ["docs", "specs", "serve.mjs"])
  fs.cpSync(name, dir + "/" + name, { recursive: true });
fs.writeFileSync(dir + "/specs/PRD.md", "需求文档\n".repeat(100));
const srv = fork(dir + "/serve.mjs", ["0"]);
srv.once("message", async ({ port }) => {
  let browser;
  try {
    browser = await chromium.launch({ channel: process.argv[2] || "chrome", args: ["--disable-gpu"] });
    console.log(browser.version());
    const base = "http://127.0.0.1:" + port + "/";
    for (const mode of ["draft", "saved", "public", "mobile"]) {
      const mobile = mode === "mobile",
        external = mobile || mode === "public";
      const p = await browser.newPage({
        viewport: mobile ? { width: 390, height: 740 } : { width: 1440, height: 900 },
        hasTouch: mobile,
        isMobile: mobile,
      });
      p.setDefaultTimeout(4500);
      const writes = [],
        errors = [],
        urls = [];
      p.on("pageerror", (e) => errors.push(e.message));
      p.on("request", (r) => {
        urls.push(r.url());
        if (r.method() !== "GET") writes.push(r.url());
      });
      if (external)
        await p.route("**/*", (route) => {
          const url = route.request().url();
          const file = url
            .replace("https://sample.github.io/demo/", dir + "/docs/")
            .replace("https://raw.githubusercontent.com/sample/demo/main/specs/", dir + "/specs/");
          if (!file.startsWith(dir + "/") || !fs.existsSync(file)) return route.abort();
          return route.fulfill({ path: file, headers: { "access-control-allow-origin": "*" } });
        });
      await p.goto(
        (external ? "https://sample.github.io/demo/" : base) +
          (["draft", "public"].includes(mode) ? "index.html" : "components.html"),
      );
      await p.click(".prd-entry");
      await p.waitForSelector(".prd-scroll:visible");
      if (mode === "draft") {
        await p.fill(".prd-editor", "草稿保留");
        await p.evaluate(async () => {
          const dt = new DataTransfer();
          for (const [w, h] of [
            [7200, 520],
            [480, 8400],
          ]) {
            const c = document.createElement("canvas");
            c.width = w;
            c.height = h;
            const g = c.getContext("2d");
            g.fillStyle = "white";
            g.fillRect(0, 0, w, h);
            for (let i = 0; i < Math.max(w, h); i += 300) {
              const x = w > h ? i : 40,
                y = w > h ? 140 : i;
              g.fillStyle = "#e3f0ff";
              g.fillRect(x, y, 230, 110);
              g.fillStyle = "#135894";
              g.font = "28px sans-serif";
              g.fillText("流程 " + i / 300, x + 35, y + 65);
              g.fillText(w > h ? "→" : "↓", w > h ? x + 240 : x + 100, w > h ? y + 65 : y + 160);
            }
            dt.items.add(
              new File([await new Promise((r) => c.toBlob(r))], "test.png", { type: "image/png" }),
            );
          }
          document
            .querySelector(".prd-editor")
            .dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true }));
        });
      }
      assert.equal(await p.locator(".prd-editor").count(), external ? 0 : 1);
      await p.waitForSelector(".prd-thumbnail");
      assert.equal(await p.locator(".prd-thumbnail").count(), 2);
      const value = () =>
        p.evaluate(
          () =>
            document.querySelector(".prd-editor")?.value ??
            document.querySelector(".prd-context-view").textContent,
        );
      const original = await value();
      assert(original.includes("草稿保留"));
      for (const i of [0, 1]) {
        const axis = i ? "scrollTop" : "scrollLeft";
        await p.locator(".prd-scroll").evaluate((e) => (e.scrollTop = 100));
        const pos = await p.locator(".prd-scroll").evaluate((e) => e.scrollTop);
        await p.locator(".prd-thumbnail").nth(i).click();
        await p.waitForFunction(() => document.querySelector(".prd-viewer output").textContent);
        const state = () =>
          p.evaluate(() => {
            const c = document.querySelector(".prd-canvas"),
              img = c.querySelector("img"),
              r = img.getBoundingClientRect();
            return {
              x: r.x,
              y: r.y,
              w: r.width,
              h: r.height,
              cw: c.clientWidth,
              ch: c.clientHeight,
              scrollTop: c.scrollTop,
              scrollLeft: c.scrollLeft,
            };
          });
        const fit = await state();
        assert(
          fit.w <= fit.cw + 1 && fit.h <= fit.ch + 1 && Math.min(fit.cw - fit.w, fit.ch - fit.h) < 2,
          JSON.stringify(fit),
        );
        assert.equal(await p.locator("dialog[open]").count(), 2);
        await p.click('[data-scale="actual"]');
        assert.equal(await p.textContent(".prd-tools output"), "100%");
        const a = await state();
        if (mobile) {
          await p.setViewportSize({ width: 740, height: 390 });
          await p.setViewportSize({ width: 390, height: 740 });
          await p.waitForSelector(".prd-canvas.can-pan");
          const client = await p.context().newCDPSession(p);
          for (const [type, points] of [
            ["touchStart", [{ x: 210, y: 450 }]],
            ["touchMove", [{ x: 125, y: 310 }]],
            ["touchEnd", []],
          ])
            await client.send("Input.dispatchTouchEvent", { type, touchPoints: points });
        } else {
          await p.mouse.move(640, 420);
          await p.mouse.wheel(0, -120);
          await p.waitForFunction(
            () => document.querySelector(".prd-tools output").textContent === "120%",
          );
          const b = await state();
          assert(Math.abs(i ? (420 - a.y) * 1.2 + b.y - 420 : (640 - a.x) * 1.2 + b.x - 640) < 2);
          await p.mouse.move(750, 470);
          await p.mouse.down();
          await p.mouse.move(600, 310, { steps: 5 });
          await p.mouse.up();
        }
        const after = await state();
        assert(after[axis] > a[axis] + 40, JSON.stringify({ a, after }));
        await p.click('[data-scale="1.25"]');
        await p.click('[data-scale="0.8"]');
        await p.screenshot({ path: dir + "/" + mode + i + ".png" });
        await p.click('[data-scale="fit"]');
        assert(Math.abs((await state()).w - fit.w) < 2);
        if (i) await p.click(".prd-tools .button-text");
        else await p.keyboard.press("Escape");
        await p.waitForSelector(".prd-viewer", { state: "hidden" });
        assert.equal(await value(), original);
        assert.equal(await p.locator(".prd-scroll").evaluate((e) => e.scrollTop), pos);
        assert.equal(await p.locator(".prd-dialog[open]").count(), 1);
        assert.equal(writes.length, 0);
      }
      if (mobile) {
        await p.setViewportSize({ width: 740, height: 390 });
        await p.locator(".prd-thumbnail").first().click();
        await p.evaluate(() => {
          const c = document.createElement("canvas");
          c.width = 600;
          c.height = 140;
          document.querySelector(".prd-canvas img").src = c.toDataURL();
        });
        await p.waitForFunction(() => document.querySelector(".prd-canvas img").naturalWidth === 600);
        await p.click('[data-scale="actual"]');
        await p.waitForSelector(".prd-canvas:not(.can-pan)");
        await p.setViewportSize({ width: 390, height: 740 });
        await p.waitForSelector(".prd-canvas.can-pan");
        await p.keyboard.press("Escape");
      }
      await p.click("[data-prd-action=close]");
      await p.waitForSelector(".prd-dialog", { state: "hidden" });
      assert.equal(writes.length, mode === "draft" ? 1 : 0);
      assert.equal(fs.readFileSync(dir + "/specs/PRD_CONTEXT.md", "utf8"), original);
      assert.equal(fs.readdirSync(dir + "/specs/references/prd-images").length, 2);
      assert.deepEqual(errors, []);
      if (external) assert(!urls.some((url) => url.includes("__prd")));
      console.log(mode, "PASS", writes.length, "writes");
      await p.close();
    }
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  } finally {
    await browser?.close();
    srv.disconnect();
  }
});
