"use strict";
let draft;
const yuan = (n) => (n == null ? "" : n / 100);
const amountInput = (key, v, attr = "") => input(key, yuan(v), "number", 'min="0" step="0.01" ' + attr);
function configure() {
  const [mode, id] = route.split("/");
  const p = id
    ? structuredClone(pack(id))
    : {
        name: "",
        code: "",
        desc: "",
        rights: {},
        days: 30,
        events: [],
        groups: [],
        ids: [],
        scope: "全部商家",
      };
  if (mode === "copy") {
    p.name = p.name.slice(0, 47) + " 副本";
    p.code = "";
    p.off = false;
    p.start = null;
    p.end = null;
    p.events = p.events.filter((a) => !a.closed && a.end > now());
  }
  draft = p;
  const r = p.rights;
  const extras = {
    limit: select(
      "limit",
      [8000, 5000, 2000].map((n) => [n, "商品总量上限 " + n + " 个"]),
      r.limit ?? 5000,
      'aria-label="商品总量上限"',
    ),
    commission: select(
      "commission",
      Object.entries(B.commissions),
      p.variant,
      'aria-label="适用佣金优惠"',
    ),
    ad: amountInput("ad", r.ad ?? 60000, 'aria-label="广告金"') + " 元",
    tags: area("tags", r.tags?.join("\n"), "标签ID，每行一个"),
  };
  const rows = Object.entries(B.rights)
    .map(
      ([k, l]) =>
        `<div class="right-row">${tick("has_" + k, (k === "commission" ? "店铺佣金" : l) + (k === "tags" ? "（仅运营可见）" : k === "ship" ? "（集运店铺）" : ""), k in r)}${extras[k] ? `<div class="extra">${extras[k]}</div>` : ""}</div>`,
    )
    .join("");
  return (
    head(
      "权益包配置",
      mode === "edit" ? "编辑 " + id + "，历史订单保留成交快照。" : "一个权益包仅设置一个售卖周期。",
      link("返回列表", "packages", "secondary"),
    ) +
    `<form id="editor" class="split"><div class="stack">` +
    block(
      "01　基础信息",
      `<div class="form-grid">${field("权益包名称", input("name", p.name, "text", 'maxlength="50" required'))}${field("权益包编码", input("code", p.code, "text", 'disabled placeholder="保存后由系统生成"'))}${field("简介", `<textarea name="desc" maxlength="200" required>${esc(p.desc)}</textarea>`, true)}${field("权益天数（1–365 天）", input("days", p.days, "number", 'min="1" max="365" required'), true)}
 ${field("上架时间", select("startMode", ["当前时间", "指定时间"], p.start ? "指定时间" : "当前时间") + date("start", p.start || now()))}${field("下架时间", select("endMode", ["永不下架", "指定时间"], p.end ? "指定时间" : "永不下架") + date("end", p.end || now() + DAY * 30))}</div>`,
    ) +
    block("02　权益配置", `<div class="choices">${rows}</div>`) +
    block(
      "03　价格与续购",
      `<div class="form-grid">${field("基础价格（元）", amountInput("price", p.price, "required"))}${field("划线价（元，可选）", amountInput("ref", p.ref || null))}</div>${tick(
        "promo",
        "开启续购优惠",
        p.events.some((a) => !a.closed),
      )}<div id="events">${eventFields()}</div>`,
    ) +
    block(
      "04　可见范围",
      field("可见范围", select("scope", ["全部商家", "指定条件", "指定店铺ID"], p.scope)) +
        `<div id="byId">${field("店铺ID", area("ids", p.ids.join("\n"), "每行输入一个店铺ID，可粘贴多行"))}</div><div id="conditions">${groupFields()}</div>`,
    ) +
    `</div><div><div class="sticky">${block("商家展示预览", '<div id="preview"></div>')}<div class="panel box stack">${errorBox}<p class="muted">所有权益包均支持店铺余额连续订阅。${p.off ? "该包已手动下架，保存后需重新上架。" : ""}</p>${submit(mode === "edit" ? "保存修改" : "保存权益包")}${link("取消", "packages", "secondary")}</div></div></div></form>`
  );
}
function eventFields() {
  return (
    draft.events
      .map((a, i) =>
        a.closed
          ? note("已关闭 · " + time(a.start) + " 至 " + time(a.end))
          : `<div class="tint"><div class="page-context"><b>续购活动 ${i + 1}</b>${btn("移除", "removeEvent", i)}</div><div class="form-grid">${field("开始时间", date("begin" + i, a.start))}${field("结束时间", date("finish" + i, a.end))}${field("续购价格（元）", amountInput("promoPrice" + i, a.price, "required"))}${field("活动赠送广告金（元）", amountInput("promoAd" + i, a.ad ?? 0))}</div></div>`,
      )
      .join("") + btn("＋ 添加活动", "addEvent")
  );
}
function groupFields() {
  return (
    '<h3>店铺标签&类型</h3><p class="muted">组内命中任一项即可。组间从上到下计算，“非”表示排除下一组。</p>' +
    draft.groups
      .map(
        (g, i) =>
          `<div class="tint"><div class="actions">${i ? select("op" + i, ["且", "或", "非"], g.op) : ""}${select("kind" + i, ["店铺标签", "店铺类型"], g.kind)}${btn("移除", "removeGroup", i)}</div>${g.kind === "店铺类型" ? B.types.map((v, j) => tick("type" + i + "_" + j, v, g.values.includes(v))).join("") : area("values" + i, g.values.join("\n"), "多个标签 ID 换行分隔")}</div>`,
      )
      .join("") +
    btn("＋ 添加条件组", "addGroup") +
    '<p class="muted" id="expression"></p>'
  );
}
function readEditor(strict = false) {
  const v = data($("#editor")),
    p = draft;
  const readMoney = (x) => (strict ? fen(x || 0) : Math.round(Number(x || 0) * 100));
  Object.assign(p, {
    name: v.name.trim(),
    variant: v.commission,
    desc: v.desc.trim(),
    days: +v.days,
    start: v.startMode === "当前时间" ? now() : parse(v.start),
    end: v.endMode === "永不下架" ? null : parse(v.end),
    price: readMoney(v.price),
    ref: readMoney(v.ref),
    ids: list(v.ids || ""),
    scope: v.scope,
    rights: {},
  });
  for (const k of Object.keys(B.rights))
    if (v["has_" + k])
      p.rights[k] =
        k === "tags"
          ? list(v.tags || "")
          : k === "ad"
            ? readMoney(v.ad)
            : k === "commission"
              ? { standard: 24, special: 15, group: 10, overseas: 10 }[v[k]]
              : k === "limit"
                ? Number(v[k])
                : true;
  if (v.promo)
    p.events.forEach((a, i) => {
      if (!a.closed)
        Object.assign(a, {
          start: parse(v["begin" + i]),
          end: parse(v["finish" + i]),
          price: readMoney(v["promoPrice" + i]),
          ad: readMoney(v["promoAd" + i]),
        });
    });
  p.groups.forEach((g, i) => {
    let kind = v["kind" + i];
    g.values =
      kind !== g.kind
        ? []
        : kind === "店铺类型"
          ? B.types.filter((_, j) => v["type" + i + "_" + j])
          : list(v["values" + i] || "");
    g.kind = kind;
    g.op = v["op" + i] || "且";
  });
  if (strict) {
    if (!v.promo) p.events = p.events.map((a) => (a.closed ? a : { ...a, closed: now() }));
    else
      check(
        p.events.some((a) => !a.closed),
        "请添加续购活动或关闭续购优惠",
      );
  }
  return p;
}
function updateEditor(e) {
  const f = $("#editor"),
    v = f.elements;
  for (let k of ["start", "end"]) v[k].hidden = v[k].disabled = v[k + "Mode"].value !== "指定时间";
  for (let el of f.querySelectorAll(".extra")) {
    const hide = !el.parentNode.querySelector("input").checked;
    el.hidden = hide;
    el.querySelector("textarea,input,select").disabled = hide;
  }
  $("#events").hidden = !v.promo.checked;
  if (v.promo.checked && !draft.events.some((a) => !a.closed) && e?.target === v.promo) {
    draft.events.push({ start: now(), end: now() + DAY * 30, ad: 0 });
    $("#events").innerHTML = eventFields();
  }
  for (let el of f.querySelectorAll("#events input")) el.disabled = !v.promo.checked;
  $("#byId").hidden = v.scope.value !== "指定店铺ID";
  $("#conditions").hidden = v.scope.value !== "指定条件";
  const p = readEditor();
  if (e?.target.name.startsWith("kind")) $("#conditions").innerHTML = groupFields();
  $("#expression").innerHTML = "条件预览　" + expression(p);
  $("#preview").innerHTML =
    `<h2>${esc(p.name) || "权益包名称"}</h2><p class="muted">${esc(p.desc)}</p><h3>${money(p.price)} / ${p.days} 天</h3><ul class="benefits">${rightList(p.rights, false, p.variant)}</ul>`;
}
function bindEditor() {
  const f = $("#editor");
  f.oninput = updateEditor;
  updateEditor();
  f.onsubmit = async (e) => {
    e.preventDefault();
    try {
      const p = structuredClone(readEditor(true));
      await commit(
        (d, t) => {
          if (route.startsWith("edit/")) {
            check(JSON.stringify(pack(p.id)) === f.dataset.source, "该权益包已更新，请重新进入编辑页");
            B.validate(d, p);
            Object.assign(pack(p.id), p);
          } else {
            p.id = B.next(d, "PKG");
            p.code = p.id;
            p.sort = Math.max(...d.packs.map((x) => x.sort)) + 1;
            d.packs.push(B.validate(d, p));
          }
        },
        "权益包已保存",
        "packages",
      );
    } catch (err) {
      report(err);
    }
  };
  if (route.startsWith("edit/")) f.dataset.source = JSON.stringify(pack(draft.id));
}
function changeRows(kind, i) {
  readEditor();
  const events = kind === "events";
  if (i !== undefined) draft[kind].splice(+i, 1);
  else
    draft[kind].push(
      events
        ? { start: now(), end: now() + DAY * 30, ad: 0 }
        : { kind: "店铺标签", op: "且", values: [] },
    );
  $(events ? "#events" : "#conditions").innerHTML = events ? eventFields() : groupFields();
  updateEditor();
}
Object.assign(actions, {
  addEvent: () => changeRows("events"),
  removeEvent: (i) => changeRows("events", i),
  addGroup: () => changeRows("groups"),
  removeGroup: (i) => changeRows("groups", i),
});
