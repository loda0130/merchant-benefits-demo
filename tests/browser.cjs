// 在项目根目录运行，依赖测试环境中的 playwright-core 与本机 Chrome。
const { chromium } = require("playwright-core");
const fs = require("node:fs"),
  assert = require("node:assert/strict"),
  { fork } = require("node:child_process");
fs.mkdirSync(".tmp", { recursive: true });
const dir = fs.mkdtempSync(".tmp/check-");
for (const x of ["docs", "specs", "serve.mjs"]) fs.cpSync(x, dir + "/" + x, { recursive: true });
const srv = fork(dir + "/serve.mjs", ["0"]);
srv.once("message", async ({ port }) => {
  let browser, p;
  try {
    browser = await chromium.launch({ channel: "chrome" });
    console.log("Chrome", browser.version(), dir);
    const url = "http://127.0.0.1:" + port + "/";
    p = await (await browser.newContext()).newPage();
    const errs = [];
    p.on("pageerror", (err) => {
      errs.push(err.message);
      console.error(err);
    });
    p.setDefaultTimeout(3000);
    const go = async (path) => {
      await p.goto(url + "#" + path);
      await p.locator("#workspace h1").first().waitFor();
    };
    const shot = (name) => p.screenshot({ path: dir + "/" + name + ".png" });
    const doIt = async (action, id) =>
      p
        .locator('[data-do="' + action + '"]' + (id ? '[data-id="' + id + '"]' : ""))
        .first()
        .click();
    const form = async (n) => p.locator("#modalForm [type=submit]").click();
    const fill = (k, v) =>
      p
        .locator('[name="' + k + '"]')
        .first()
        .fill(v);
    const see = async (l, sel = "body") => p.locator(sel).filter({ hasText: l }).first().waitFor();
    const text = async (sel = "body") => p.locator(sel).innerText();
    const close = () => p.keyboard.press("Escape");
    await go("coupons");
    const picker = p.locator("#benefits-theme");
    assert.equal(await picker.inputValue(), "original");
    const draft = p.locator("#filters textarea, #filters input").first();
    await draft.fill("1234");
    await picker.selectOption("qianniu");
    assert.equal(await draft.inputValue(), "1234");
    assert.equal(await p.locator("body").evaluate((el) => getComputedStyle(el).backgroundColor), "rgb(255, 255, 255)");
    await p.reload();
    assert.equal(await picker.inputValue(), "qianniu");
    if (process.env.BENEFITS_THEME !== "qianniu") await picker.selectOption("original");
    for (const [width, height] of [
      [1920, 1080],
      [1440, 900],
      [1280, 800],
      [390, 844],
    ]) {
      await p.setViewportSize({ width, height });
      for (const path of [
        "coupons",
        "mall",
        "packages",
        "orders",
        "subs",
        "records",
        "mine",
        "rights",
        "edit/PKG101",
        "gift/PKG101",
      ]) {
        await go(path);
        const overflow = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        assert(overflow <= 1, "overflow " + path + " " + width + " " + overflow);
        if (path === "mall" && width >= 1280)
          assert(
            await p
              .locator(".buy-actions")
              .evaluateAll((nodes) =>
                nodes.every((n) => n.getBoundingClientRect().bottom <= innerHeight),
              ),
          );
        if (width === 1440 || ["coupons", "mall"].includes(path))
          await shot(path.replace("/", "-") + width);
        if (path === "coupons") {
          await doIt("apply");
          await shot("apply" + width);
          await close();
          const stats = await p.evaluate(() => {
            const table = document.querySelector("table"),
              td = table.querySelector("td"),
              style = getComputedStyle(td),
              h = getComputedStyle(table.querySelector("th")),
              el = table.parentElement;
            el.scrollLeft = el.scrollWidth;
            return [
              getComputedStyle(document.querySelector("h1")).fontSize,
              style.fontSize,
              style.padding,
              h.padding,
              el.scrollWidth - el.clientWidth,
              Math.round(
                el.getBoundingClientRect().right -
                  table.querySelector("tr>:last-child").getBoundingClientRect().right,
              ),
            ];
          });
          console.log(width, stats);
        }
      }
    }
    await p.setViewportSize({ width: 1440, height: 900 });
    await go("coupons");
    await doIt("apply");
    await fill("amount", "100");
    await close();
    assert.equal(await p.locator("tbody tr").count(), 5);
    await doIt("apply");
    await fill("amount", "25000");
    await form();
    await see("低于基础价格", "#modal");
    await fill("amount", "3250.50");
    await form();
    await see("3,250.50", "tbody");
    await shot("pending");
    await go("mall");
    assert(!(await text(".product:first-child")).includes("券减"));
    await go("coupons");
    await doIt("approve");
    await form();
    await see("可使用", "tbody tr:first-child");
    await doIt("asShop");
    await see("16,749.50", ".product:first-child");
    await shot("discount");
    await p.locator("#shop").selectOption("100102");
    await see("18,800.00", ".product:first-child");
    await p.locator("#shop").selectOption("100101");
    await p.locator('[href="#buy/PKG101"]').click();
    await see("16,749.50", "#pay");
    await p.getByText("组合支付", { exact: true }).click();
    await fill("part", "8000");
    await see("8,749.50", "#breakdown");
    await shot("checkout");
    await p.locator("#pay").click();
    await see("模拟支付结果", "#modal");
    await form();
    await see("已支付", "tbody tr:first-child");
    await p.reload();
    await see("券减", "tbody tr:first-child");
    await shot("paid");
    await go("coupons");
    await see("已使用", "tbody tr:first-child");
    await doIt("apply");
    await p.selectOption("[name=priceScope]", "both");
    await fill("amount", "2000");
    await see("8,000.00", "#estimate");
    await p.selectOption("[name=priceScope]", "renewal");
    await form();
    await see("仅续订活动价", "tbody tr:first-child");
    await doIt("approve");
    await see("仅续订活动价", "#modal");
    await form();
    await go("buy/PKG101");
    await see("续订活动价抵扣", "#checkout");
    await see("8,000.00", "#pay");
    await p.click("#pay");
    await see("已支付", "tbody tr:first-child");
    await go("coupons");
    await see("已使用", "tbody tr:first-child");
    await doIt("approve");
    await p.selectOption("[name=result]", "驳回");
    await form();
    await p.locator("tbody tr").filter({hasText:"CP1019"}).filter({hasText:"已驳回"}).waitFor();
    console.log("coupon PASS");
    await go("gift/PKG101");
    await doIt("sms");
    await fill("sms", "123456");
    await p.check("[name=auto]");
    await p.locator("#pay").click();
    await see("赠送给", "tbody tr:first-child");
    await p.locator("#shop").selectOption("100102");
    await see("被赠", "tbody tr:first-child");
    await see("¥0.00", "tbody tr:first-child");
    await go("rights");
    await see("分档权益生效安排");
    await go("subs");
    await doIt("subscription", "SU1002");
    await see("下次扣款预估", "#modal");
    await doIt("orderDetail");
    await see("购买时权益快照", "#modal");
    await close();
    await doIt("log", "SU1006");
    await see("商家主动关闭", "#modal");
    await close();
    console.log("gift PASS");
    await go("packages");
    await doIt("sort", "PKG103");
    await fill("sort", "1");
    await form();
    await see("PKG103", "tbody tr:first-child");
    await go("new");
    await fill("name", "新建包");
    await fill("desc", "演示简介");
    assert(await p.locator("[name=code]").isDisabled());
    await p.check("[name=has_fast]");
    await fill("price", "1590");
    await p.selectOption("[name=scope]", "指定店铺ID");
    await fill("ids", "100102\n100103");
    await p.check("[name=promo]");
    await fill("promoPrice0", "500");
    await doIt("addEvent");
    await fill("promoPrice1", "600");
    await p.click("#editor button[type=submit]");
    await see("重叠", "[data-error]");
    await doIt("removeEvent", "1");
    await p.click("#editor button[type=submit]");
    await see("新建包", "tbody");
    await go("mall");
    await see("新建包");
    await p.locator("#shop").selectOption("100101");
    assert(!(await text()).includes("新建包"));
    await go("edit/PKG101");
    await p.selectOption("[name=scope]", "指定条件");
    await doIt("addGroup");
    await p.selectOption("[name=kind0]", "店铺类型");
    await p.check("[name=type0_0]");
    await doIt("addGroup");
    await fill("values1", "601");
    await see("601", "#expression");
    await p.click("#editor button[type=submit]");
    await see("店铺类型", "tbody");
    console.log("edit PASS");
    await go("mine");
    await doIt("demo");
    await doIt("advance", "7");
    await go("subs");
    await see("2 次", "tbody");
    await go("packages");
    await fill("name", "没有的名称");
    await p.locator("#filters button[type=submit]").click();
    await see("没有匹配记录");
    await doIt("reset");
    await p.selectOption("[name=pageSize]", "5");
    await doIt("page", "2");
    await see("2 / 2");
    await doIt("demo");
    await doIt("addShop");
    await p.locator("#modal [name=id]").fill("9001001");
    await p.locator("#modal [name=name]").fill("蓝天铺子");
    await form();
    await see("权益优惠发放", "#workspace");
    await doIt("apply");
    assert.equal(await p.inputValue("#modal [name=shop]"), "9001001");
    await fill("amount", "200.01");
    await form();
    const other = await p.context().newPage();
    other.setDefaultTimeout(3000);
    await other.goto(url + "#mall");
    await other.selectOption("#shop", "9001001");
    await other.locator('[href="#buy/PKG103"]').click();
    await other.locator("#pay").waitFor();
    await doIt("approve");
    await form();
    await see("可使用", "tbody tr:first-child");
    await other.click("#pay");
    await other.locator("#checkout [data-error]").filter({ hasText: "重新确认" }).waitFor();
    await other.reload();
    assert.match(await other.innerText("#pay"), /4,799.99/);
    await other.getByText("微信支付", { exact: true }).filter({ visible: true }).click();
    await other.click("#pay");
    await see("已锁定", "tbody tr:first-child");
    await other.selectOption("#modal [name=result]", "支付失败");
    await other.locator("#modal button[type=submit]").click();
    await see("可使用", "tbody tr:first-child");
    await other.close();
    await doIt("demo");
    await doIt("restore");
    await form();
    await see("CP1019");
    assert(!(await text()).includes("蓝天铺子"));
    console.log("cancel, custom shop, cross-tab stale checkout, lock and release PASS");
    await p.click(".prd-entry");
    await p.waitForSelector(".prd-editor:visible");
    await close();
    await p.click(".mn-entry");
    await p.fill("#mn-list textarea", "操作演示");
    await p.fill("#mn-memos textarea", "备忘演示");
    await p.click("[data-mn-action=close]");
    await p.waitForSelector(".mn-dialog", { state: "hidden" });
    assert(fs.readFileSync(dir + "/specs/MEETING_NOTES.md", "utf8").includes("操作演示"));
    const writes = [];
    await p.route("**/*", (r) => {
      const u = r.request().url();
      if (r.request().method() !== "GET") writes.push(u);
      const file = u
        .replace("https://sample.github.io/demo/", dir + "/docs/")
        .replace("https://raw.githubusercontent.com/sample/demo/main/specs/", dir + "/specs/");
      if (!file.startsWith(dir + "/") || !fs.existsSync(file)) return r.abort();
      return r.fulfill({ path: file, headers: { "access-control-allow-origin": "*" } });
    });
    for (const file of ["index.html", "components.html"]) {
      await p.goto("https://sample.github.io/demo/" + file);
      await p.click(".mn-entry");
      await see("操作演示", ".mn-dialog");
      await see("备忘演示", ".mn-dialog");
      assert.equal(await p.locator(".mn-dialog textarea").count(), 0);
      await close();
      await p.click(".prd-entry");
      await p.waitForSelector(".prd-scroll:visible");
      assert.equal(await p.locator(".prd-editor").count(), 0);
      await close();
    }
    assert.deepEqual(writes, []);
    assert.deepEqual(errs, []);
    console.log("subscription, query, local notes, public simulation PASS");
  } catch (e) {
    console.error(e);
    if (p) {
      console.log((await p.locator("body").innerText()).slice(-450));
      await p.screenshot({ path: dir + "/error.png" });
    }
    process.exitCode = 1;
  } finally {
    await browser?.close();
    srv.disconnect();
  }
});
