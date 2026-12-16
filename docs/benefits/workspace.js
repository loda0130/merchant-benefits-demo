"use strict";
const opsMenu = {
  packages: "商家权益包管理",
  orders: "商家权益包订单",
  subs: "商家权益包连续订阅记录",
  coupons: "权益优惠发放",
};
const shopMenu = { mall: "权益包商城", mine: "我的权益包", rights: "我的权益", records: "购买记录" };
const views = {
  packages,
  orders: () => orders(true),
  subs: subscriptions,
  coupons,
  mall,
  mine,
  rights: rightsPage,
  records: () => orders(false),
  new: configure,
  edit: configure,
  copy: configure,
  buy,
  gift: buy,
};
const icons = {
  packages: "M3 8l9-5 9 5-9 5z M3 8v9l9 5 9-5V8M12 13v9",
  orders: "M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6",
  subs: "M4 10a8 8 0 1 1 2 8M4 4v6h6M12 7v5l3 2",
  coupons: "M3 5h18v5a2 2 0 0 0 0 4v5H3v-5a2 2 0 0 0 0-4zM15 5v3m0 3v2m0 3v3",
  mall: "M3 9l2-6h14l2 6q-2 5-6 1-3 4-6 0-4 4-6-1M5 12v9h14v-9M10 21v-6h4v6",
  mine: "M3 6h18v13H3zM3 10h18M6 15h4",
  rights: "M12 2l9 4v6q0 6-9 10-9-4-9-10V6zM8 12l3 3 5-6",
  records: "M4 12a8 8 0 1 1 2 5M3 6v6h6M12 7v5l3 2",
};
function switchShop(id, path) {
  shopId = id;
  sessionStorage.setItem(key + ".shop", id);
  if (path && location.hash !== "#" + path) location.hash = path;
  else navigate();
}
let stamp;
function boundary() {
  const t = now();
  return [
    db.packs.map((p) => [B.status(p, t), B.active(p, t)?.start, B.upcoming(p, t)?.start]),
    db.coupons.map((c) => B.couponState(c, t)),
    db.orders.map((o) => [o.until > t, o.until + DAY >= t]),
  ]
    .flat(3)
    .join("/");
}
function render() {
  const name = route.split("/")[0];
  const active =
    { edit: "packages", copy: "packages", new: "packages", buy: "mall", gift: "mall" }[name] || name;
  const ops = !!opsMenu[active],
    menu = ops ? opsMenu : shopMenu;
  const title = ops ? "商家运营管理" : "权益管理";
  document.title = menu[active] + " · 商家权益包";
  $("#roles").innerHTML =
    `<a href="#packages" ${ops ? 'aria-current="page"' : ""}>运营端</a><a href="#mall" ${ops ? "" : 'aria-current="page"'}>商家端</a>`;
  $("#shop").innerHTML = options(
    db.shops.map((s) => [s.id, label(s.id)]),
    shopId,
  );
  $("#shop").closest("label").hidden = ops;
  $("#menu").innerHTML =
    `<h2>${title}</h2>` +
    Object.entries(menu)
      .map(
        ([k, l]) =>
          `<a href="#${k}" ${k === active ? 'aria-current="page"' : ""}><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[k]}"/></svg>${l}</a>`,
      )
      .join("");
  root.innerHTML =
    `<div class="page-context"><nav class="breadcrumb"><ol><li>${title}</li><li>${menu[active]}</li></ol></nav><span class="muted" id="clock"></span></div>` +
    views[name]();
  clockText();
  if ($("#editor")) bindEditor();
  if ($("#checkout")) bindBuy();
  if ($("#filters"))
    $("#filters").onsubmit = (e) => {
      e.preventDefault();
      const v = data(e.currentTarget);
      if (v.from && v.to && parse(v.to) < parse(v.from)) return toast("结束时间不能早于开始时间");
      filters = v;
      page = 1;
      if (route === "packages") tab = v.state;
      render();
    };
  stamp = boundary();
}
function ensureShop() {
  if (!db.shops.some((s) => s.id === shopId)) {
    shopId = db.shops[0].id;
    sessionStorage.setItem(key + ".shop", shopId);
  }
}
function navigate() {
  ensureShop();
  if (modal.open) modal.close();
  route = location.hash.slice(1) || "coupons";
  if (
    !/^(?:packages|orders|subs|coupons|mall|mine|rights|records|new|(?:edit|copy|buy|gift)\/PKG\d+)$/.test(
      route,
    )
  )
    route = "coupons";
  filters = {};
  tab = "";
  page = 1;
  try {
    render();
  } catch (err) {
    if (!route.includes("/")) throw err;
    location.hash = "packages";
    toast(err.message);
  }
  window.scrollTo(0, 0);
}
function clockText() {
  if ($("#clock")) $("#clock").textContent = (db.offset ? "模拟时间 " : "演示环境 · ") + time(now());
}
function demo() {
  dialog(
    "演示设置",
    pair("北京时间", time(now())) +
      note("推进演示时间将按到期顺序执行连续扣款，关闭页面后下次打开会补算。") +
      `<div class="actions">${btn("前进 1 天", "advance", 1, "secondary")}${btn("前进 7 天", "advance", 7, "secondary")}${btn("前进 30 天", "advance", 30, "secondary")}</div>` +
      db.shops
        .map((s) =>
          pair(
            label(s.id),
            s.type +
              (opsMenu[route] ? " · 标签 " + s.tags.join("、") : "") +
              " · " +
              money(s.balance) +
              note(s.email),
          ),
        )
        .join("") +
      `<div class="actions">${btn("添加演示店铺", "addShop", "", "secondary") + link("查看定向券", "coupons", "secondary")}${btn("重置演示数据", "restore", "", "delete")}<a href="./components.html">组件库</a></div>`,
  );
}
function runDue(d, t) {
  let n = 0;
  while (true) {
    const sub = d.subs
      .filter((s) => s.enabled)
      .map((s) => ({ id: s.id, at: B.period(d, s.to, s.pack) }))
      .filter((s) => s.at && s.at <= t)
      .sort((a, b) => a.at - b.at)[0];
    if (!sub) break;
    B.renew(d, sub.id, sub.at);
    n++;
    check(n < 5000, "请缩小模拟时间跨度");
  }
  return n;
}
Object.assign(actions, {
  demo,
  addShop: () =>
    dialog(
      "添加演示店铺",
      note("仅用于本地演示，请使用虚构的店铺信息。") +
        field(
          "店铺ID",
          input("id", "", "text", 'required inputmode="numeric" pattern="[1-9][0-9]{0,19}"'),
        ) +
        field("店铺名称", input("name", "", "text", 'required maxlength="24"')) +
        field("店铺类型", select("kind", B.types)) +
        field("初始标签 ID（选填）", area("tags")),
      "添加并切换",
      (v) =>
        commit(
          (d) => {
            check(!d.shops.some((s) => s.id === v.id), "店铺 ID 已存在");
            check(
              /^[\p{L}\p{N} ·_-]+$/u.test(v.name.trim()),
              "店铺名称只支持文字、数字、空格、中点、横线与下划线",
            );
            const tags = list(v.tags);
            check(
              tags.every((v) => /^[1-9]\d{0,19}$/.test(v)),
              "请填写数字标签 ID",
            );
            d.shops.push({
              id: v.id,
              name: v.name.trim(),
              type: v.kind,
              tags,
              email: "demo" + v.id + "@example.test",
              balance: 12000000,
              owner: "周小二",
              listed: 0,
              fast: 0,
              protected: 0,
              gmv: 0,
            });
            shopId = v.id;
            sessionStorage.setItem(key + ".shop", shopId);
          },
          "已添加并切换演示店铺",
          "coupons",
        ),
    ),
  advance: (id) =>
    commit(
      (d, t) => {
        d.offset += Number(id) * DAY;
        return runDue(d, t + Number(id) * DAY);
      },
      (n) => "已推进 " + id + " 天，触发 " + n + " 次续订",
    ),
  restore: () =>
    dialog(
      "重置演示数据",
      "本项目的本地演示记录将恢复初始状态，PRD 和会议纪要保留。",
      "确认重置",
      () =>
        commit(
          (d) => {
            Object.assign(d, createDemo(Date.now()));
            shopId = "100101";
            sessionStorage.setItem(key + ".shop", shopId);
            filters = {};
            tab = "";
            page = 1;
          },
          "已恢复初始数据",
          "coupons",
        ),
      "danger",
    ),
});
document.addEventListener("click", async (e) => {
  const button = e.target.closest("[data-do]");
  if (!button) return;
  try {
    await actions[button.dataset.do](button.dataset.id, button);
  } catch (err) {
    report(err);
  }
});
document.addEventListener("change", (e) => {
  if (e.target.id === "shop") switchShop(e.target.value, route.includes("/") ? "mall" : route);
  if (e.target.name === "pageSize") {
    pageSize = Number(e.target.value);
    page = 1;
    render();
  }
});
addEventListener("hashchange", navigate);
function refresh() {
  const t = now();
  const editing =
    route.includes("/") ||
    route === "new" ||
    document.querySelector("dialog[open]") ||
    $("#filters")?.contains(document.activeElement);
  clockText();
  if (editing) return;
  if (db.subs.some((s) => s.enabled && B.period(db, s.to, s.pack) <= t))
    commit(runDue, "已模拟到期扣款").catch(report);
  else if (stamp !== boundary() || (route === "rights" && Math.floor(t / 1000) % 60 === 0)) render();
}
addEventListener("storage", (e) => {
  if (e.key !== key || !e.newValue) return;
  db = JSON.parse(e.newValue);
  ensureShop();
  stamp = "";
  if (modal.open || route.includes("/") || route === "new")
    toast("其他标签页已更新数据，提交时将重新校验");
  else refresh();
});
db = JSON.parse(localStorage.getItem(key));
if (!db) {
  db = createDemo(Date.now());
  localStorage.setItem(key, JSON.stringify(db));
}
navigate();
refresh();
setInterval(refresh, 1000);
