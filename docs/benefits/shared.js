"use strict";
const B = Benefits,
  { check, money, time, parse, fen, DAY, lookup } = B;
const $ = (s) => document.querySelector(s);
const root = $("#workspace"),
  modal = $("#modal");
const key = "merchant-benefits-demo.v1";
let db,
  shopId = sessionStorage.getItem(key + ".shop") || "100101",
  route,
  filters = {},
  page = 1,
  tab = "",
  pageSize = 10;
const now = () => Date.now() + db.offset;
const shop = (id) => lookup(db.shops, id || shopId),
  pack = (id) => lookup(db.packs, id);
const label = (id) => shop(id).name + "（" + id + "）";
const esc = (v) =>
  String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
const list = (s) => [...new Set(s.split(/\s+/).filter(Boolean))];
const note = (x) => `<span class="record-id">${x}</span>`;
const cash = (x) => `<b class="cash">${money(x)}</b>`;
const tag = (s) =>
  `<span class="badge ${["已通过", "可使用", "订阅中", "已上架", "已支付", "生效中", "扣款成功", "当前生效"].includes(s) ? "badge-active" : ["已驳回", "支付失败", "扣款失败"].includes(s) ? "bad" : ["未生效", "待审批", "待支付", "待上架", "已锁定"].includes(s) ? "badge-pending" : ""}">${s}</span>`;
const btn = (text, action, id = "", style = "text", extra = "") =>
  `<button type="button" class="button button-${style}" data-do="${action}" data-id="${esc(id)}" ${extra}>${text}</button>`;
const link = (text, path, style = "text") =>
  `<a class="button button-${style}" href="#${path}">${text}</a>`;
const options = (items, chosen) =>
  items
    .map((x) => {
      let [v, l] = Array.isArray(x) ? x : [x, x];
      return `<option value="${esc(v)}" ${v === chosen ? "selected" : ""}>${esc(l)}</option>`;
    })
    .join("");
const field = (l, body, wide = false) =>
  `<label class="field ${wide ? "field-wide" : ""}">${l}${body}</label>`;
const input = (name, value = "", type = "text", extra = "") =>
  `<input type="${type}" name="${name}" value="${esc(value)}" ${extra}>`;
const select = (name, items, value, extra = "") =>
  `<select name="${name}" ${extra}>${options(items, value)}</select>`;
const date = (name, t, required = true) =>
  input(
    name,
    t ? time(t).replace(" ", "T") : "",
    "datetime-local",
    'step="1" ' + (required ? "required" : ""),
  );
const tick = (name, l, on = false, attr = "") =>
  `<label class="tick"><input name="${name}" type="checkbox" ${on ? "checked" : ""} ${attr}>${l}</label>`;
const area = (name, value = "", hint = "多个换行分隔") =>
  `<textarea rows="2" name="${name}" placeholder="${hint}">${esc(value)}</textarea>`;
const data = (f) => Object.fromEntries(new FormData(f));
const head = (title, desc, actions = "") =>
  `<div class="page-heading"><div><h1>${title}</h1><p class="muted">${desc}</p></div><div class="actions">${actions}</div></div>`;
const block = (title, content) => `<section class="panel box"><h2>${title}</h2>${content}</section>`;
const pair = (l, v) => `<div class="pair"><span>${l}</span><div>${v}</div></div>`;
const empty = (msg) => `<div class="empty">${msg}</div>`;
const submit = (l, style = "primary") =>
  `<button type="submit" class="button button-${style}">${l}</button>`;
const errorBox = '<div class="feedback-error" role="alert" data-error></div>';
let timer;
function toast(s) {
  const el = $("#notice");
  el.textContent = s;
  el.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => (el.hidden = true), 3200);
}
function report(e) {
  const el = (modal.open ? modal : root).querySelector("[data-error]");
  if (el) {
    el.textContent = e.message;
    el.scrollIntoView({ block: "nearest" });
  } else toast(e.message);
}
function dialog(title, body, ok = "", onSave = null, style = "primary") {
  modal.innerHTML = `<form id="modalForm"><header class="dialog-heading page-context"><h2 id="modalTitle">${title}</h2>${btn("关闭", "close")}</header><div class="confirm-body">${body}${errorBox}</div><footer class="dialog-actions">${btn(ok ? "取消" : "确定", "close", "", "secondary", style === "danger" ? "autofocus" : "")}${ok ? submit(ok, style) : ""}</footer></form>`;
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
  modal.querySelector("[autofocus],input:not([type=hidden]),select")?.focus({ preventScroll: true });
  $("#modalForm").onsubmit = async (e) => {
    e.preventDefault();
    if (!onSave) return;
    const f = e.currentTarget,
      values = data(f);
    e.submitter.disabled = true;
    try {
      await onSave(values, f);
    } catch (err) {
      report(err);
    } finally {
      e.submitter.disabled = false;
    }
  };
}
function commit(fn, msg, path) {
  const run = () => {
    const old = db;
    try {
      db = JSON.parse(localStorage.getItem(key)) || old;
      const result = fn(db, now());
      localStorage.setItem(key, JSON.stringify(db));
      if (modal.open) modal.close();
      if (path && location.hash !== "#" + path) location.hash = path;
      else render();
      if (msg) toast(typeof msg === "function" ? msg(result) : msg);
      return result;
    } catch (e) {
      db = old;
      throw e;
    }
  };
  return navigator.locks ? navigator.locks.request(key, run) : Promise.resolve().then(run);
}
function query(fields, action = "查询") {
  return `<form id="filters" class="panel filters"><div class="filter-grid">${fields.map(([name, l, items]) => field(l, items === "multi" ? area(name, filters[name]) : items === "date" ? date(name, parse(filters[name]), false) : items ? select(name, [["", "全部"], ...items], filters[name]) : input(name, filters[name], "search", 'placeholder="请输入' + l + '"'))).join("")}<div class="actions">${submit(action)}${btn("重置", "reset", "", "secondary")}</div></div></form>`;
}
const includes = (v, k) =>
  !filters[k] || String(v).toLowerCase().includes(filters[k].trim().toLowerCase());
const exact = (v, k) => !filters[k] || v === filters[k];
const multi = (v, k) => !filters[k]?.trim() || list(filters[k]).includes(v);
const range = (t) =>
  (!filters.from || t >= parse(filters.from)) && (!filters.to || (t && t <= parse(filters.to)));
function grid(columns, rows, tabs = [], foot = "") {
  const max = Math.max(1, Math.ceil(rows.length / pageSize));
  page = Math.min(max, page);
  return `<section class="panel result">${tabs.length ? `<div class="tabs">${["", ...tabs].map((x) => btn(x || "全部", "tab", x, "text", `aria-pressed="${tab === x}"`)).join("")}</div>` : ""}
 <div class="table-scroll" tabindex="0"><table><thead><tr>${columns.map((x) => `<th class="${x.startsWith(">") ? "numeric" : ""}">${x.replace(/^>/, "")}</th>`).join("")}</tr></thead>
 <tbody>${
   rows
     .slice((page - 1) * pageSize, page * pageSize)
     .map(
       (cells) =>
         `<tr>${cells.map((v, i) => `<td class="${columns[i].startsWith(">") ? "numeric" : ""}">${v}</td>`).join("")}</tr>`,
     )
     .join("") ||
   `<tr><td class="empty-state" colspan="${columns.length}">${tab || Object.values(filters).some(Boolean) ? "没有匹配记录，请调整筛选条件" : "暂无记录"}</td></tr>`
 }</tbody></table></div>
 <div class="panel-footer"><span>${foot}</span><div class="pagination">共 ${rows.length} 条 ${select(
   "pageSize",
   [5, 10, 20].map((n) => [n, n + " 条/页"]),
   pageSize,
   'aria-label="每页条数"',
 )}${btn("上一页", "page", page - 1, "secondary", page === 1 ? "disabled" : "")} ${page} / ${max} ${btn("下一页", "page", page + 1, "secondary", page === max ? "disabled" : "")}</div></div></section>`;
}
function rightName(k, v, variant) {
  if (k === "limit") return "商品总量上限 " + v.toLocaleString("zh-CN") + " 个";
  if (k === "ad") return "赠送广告金 " + money(v);
  if (k === "commission") return B.commissions[variant] || "佣金优惠权益 " + v + "%";
  if (k === "tags") return "打自定义标签 " + esc(v.join("、"));
  return B.rights[k];
}
function rightList(r, ops = false, variant) {
  return Object.entries(r)
    .filter(([k]) => ops || k !== "tags")
    .map(([k, v]) => `<li>${rightName(k, v, variant)}</li>`)
    .join("");
}
const actions = {
  close: () => modal.close(),
  reset: () => {
    filters = {};
    tab = "";
    page = 1;
    render();
  },
  tab: (id) => {
    tab = id;
    page = 1;
    if (route === "packages") delete filters.state;
    render();
  },
  page: (id) => {
    page = Number(id);
    render();
  },
};
