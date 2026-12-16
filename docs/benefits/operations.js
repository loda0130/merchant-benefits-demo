"use strict";
const packStates = ["待上架", "已上架", "已下架"];
function expression(p) {
  if (p.scope === "全部商家") return p.scope;
  if (p.scope === "指定店铺ID") return "指定店铺 " + esc(p.ids.join("、"));
  return p.groups.reduce((s, g, i) => {
    const values = esc(g.values.join(" 或 ") || "未选择");
    const group = g.kind + "（" + values + "）";
    return i ? "（" + s + "） " + g.op + " " + group : group;
  }, "");
}
const sorted = () => [...db.packs].sort((a, b) => a.sort - b.sort || a.id.localeCompare(b.id));
function packages() {
  let t = now();
  let rows = sorted()
    .filter(
      (p) =>
        includes(p.id, "id") &&
        includes(p.name, "name") &&
        exact(B.status(p, t), "state") &&
        (!tab || tab === B.status(p, t)),
    )
    .map((p) => {
      const state = B.status(p, t),
        a = B.active(p, t) || B.upcoming(p, t);
      return [
        p.sort + note(btn("调整排序", "sort", p.id)),
        p.id + note(esc(p.code)),
        `<b>${esc(p.name)}</b>`,
        `<div class="summary">${esc(p.desc)}</div>`,
        `<details><summary>${Object.keys(p.rights).length} 项权益</summary><ul>${rightList(p.rights, true, p.variant)}</ul></details>` +
          note(rightName(...Object.entries(p.rights)[0])),
        p.days + " 天",
        cash(p.price),
        a
          ? (a.start > t ? "待开始" : "进行中") +
            " · " +
            money(a.price) +
            note(time(a.start) + "<br>至 " + time(a.end))
          : "—",
        `<div class="summary">${expression(p)}</div>`,
        tag(state) +
          (state === "待上架" ? note("上架时间 " + time(p.start)) : "") +
          `<div class="actions">${btn("查看", "viewPack", p.id)} ${link("编辑", "edit/" + p.id)} ${link("复制", "copy/" + p.id)} ${btn(p.off || state === "已下架" ? "上架" : "下架", "shelf", p.id)}</div>`,
      ];
    });
  return (
    head(
      "权益包管理",
      "独立配置不同天数的权益包，统一管理售卖与续购。",
      link("＋ 创建权益包", "new", "primary"),
    ) +
    query([
      ["id", "权益包ID"],
      ["name", "名称"],
      ["state", "状态", packStates],
    ]) +
    grid(
      [
        "排序",
        "权益包ID",
        "权益包名称",
        "简介",
        "权益内容",
        "权益天数",
        ">基础价格",
        "续购活动",
        "可见范围",
        "状态 / 操作",
      ],
      rows,
      packStates,
      "每个权益包仅配置一个天数（1–365 天），均支持店铺余额连续订阅。",
    )
  );
}
function coupons() {
  const t = now();
  const rows = db.coupons
    .filter(
      (c) =>
        includes(c.id, "id") &&
        multi(c.shop, "shop") &&
        exact(c.pack, "pack") &&
        exact(B.couponState(c, t), "state") &&
        (!tab || tab === c.approval),
    )
    .map((c) => [
      `<b>${c.id}</b>` + note(time(c.created)),
      shop(c.shop).name + note(c.shop),
      esc(pack(c.pack).name) + note(c.pack),
      cash(c.amount) + note(B.priceScopes[c.priceScope ?? "base"]),
      time(c.start) + note("至 " + time(c.end)),
      c.applicant + note(c.flow),
      tag(c.approval) + note(time(c.reviewed)),
      c.approval === "已通过" ? tag(B.couponState(c, t)) + note(c.used || c.lock || "") : "—",
      `<div class="actions">${btn("详情", "coupon", c.id)}${c.approval === "待审批" ? btn("模拟审批回调", "approve", c.id) : c.approval === "已通过" ? btn("商家视角", "asShop", c.shop) : ""}</div>`,
    ]);
  return (
    head(
      "权益优惠发放",
      "为指定店铺申请权益包优惠券，审批通过后在有效期内抵扣。",
      btn("＋ 申请优惠券", "apply", "", "primary"),
    ) +
    query([
      ["id", "申请单号"],
      ["shop", "店铺ID", "multi"],
      ["pack", "权益包", sorted().map((p) => [p.id, p.name])],
      ["state", "券状态", ["未生效", "可使用", "已锁定", "已使用", "已过期"]],
    ]) +
    grid(
      [
        "申请单号 / 时间",
        "店铺名称与ID",
        "权益包 / ID",
        ">优惠金额 / 适用价格",
        "券有效期",
        "申请人 / 审批单",
        "审批状态",
        "券状态",
        "操作",
      ],
      rows,
      ["待审批", "已通过", "已驳回"],
      "时间均为北京时间。提交申请仅触发模拟审批，不生成购买订单。",
    )
  );
}
function applyDialog() {
  const t = now();
  dialog(
    "申请优惠券",
    `<div class="form-grid">${field(
      "权益包",
      select(
        "pack",
        sorted().map((p) => [p.id, p.name + " · " + p.id + " · " + money(p.price)]),
      ),
      true,
    )}
 ${field("店铺ID", input("shop", shopId, "text", 'required list="shopList" inputmode="numeric"') + `<datalist id="shopList">${options(db.shops.map((s) => [s.id, s.name]))}</datalist>`)}
 ${field("优惠券金额（元）", input("amount", "", "number", 'min="0.01" step="0.01" required placeholder="请输入减免金额"'))}
 ${field("适用价格", select("priceScope", Object.entries(B.priceScopes), "base", "required"), true)}
 ${field("生效时间", date("start", t))}${field("失效时间", date("end", t + 7 * DAY))}</div><div class="tint" id="estimate"></div><p class="muted">使用演示店铺 ID，可在「演示设置」中添加虚构店铺。</p>`,
    "提交审批",
    (v) =>
      commit(
        (d, t) => {
          let result = B.apply(
            d,
            { ...v, amount: fen(v.amount), start: parse(v.start), end: parse(v.end) },
            t,
          );
          filters = {};
          page = 1;
          tab = "待审批";
          return result;
        },
        (c) => c.id + " 已提交审批 · " + c.flow,
      ),
  );
  function update() {
    let v = data($("#modalForm")),
      s = db.shops.find((x) => x.id === v.shop),
      p = pack(v.pack);
    const amount = Math.round(Number(v.amount) * 100);
    const preview = (price) =>
      money(price) +
      (amount > 0 ? (amount < price ? " → 券后 " + money(price - amount) : "（金额不足以抵扣）") : "");
    const lines = [s ? label(s.id) : "请输入演示店铺 ID"];
    if (v.priceScope !== "renewal") lines.push("原价 " + preview(p.price));
    if (v.priceScope !== "base") {
      const events = p.events.filter(
        (a) => !a.closed && a.start < parse(v.end) && a.end > Math.max(now(), parse(v.start)),
      );
      for (const a of events)
        lines.push("续订活动价 " + preview(a.price) + " · " + time(a.start) + " 起");
      lines.push(
        events.length ? "需满足续购资格，同一张券仅抵扣一次。" : "券期内暂无匹配活动，活动价暂不可用。",
      );
    }
    if (s && !B.match(p, s)) lines.push("该店铺暂不满足可见条件，发券不改变可见范围。");
    $("#estimate").replaceChildren(
      ...lines.map((line) => {
        const row = document.createElement("p");
        row.textContent = line;
        return row;
      }),
    );
  }
  $("#modalForm").oninput = update;
  update();
}
function couponInfo(id, review) {
  const c = lookup(db.coupons, id);
  const body =
    pair("审批单号", c.flow + " · " + tag(c.approval)) +
    pair("店铺", label(c.shop)) +
    pair("权益包", esc(c.name) + " · " + c.pack) +
    pair("减免金额", cash(c.amount)) +
    pair("适用价格", B.priceScopes[c.priceScope ?? "base"]) +
    pair("有效期", time(c.start) + " 至 " + time(c.end)) +
    pair("提交申请", c.applicant + " · " + time(c.created));
  if (review)
    dialog(
      "模拟审批回调 · " + id,
      body +
        field("审批结果", select("result", ["通过", "驳回"])) +
        field("审批意见", area("reason", "", "选填")),
      "确认回调",
      (v) =>
        commit((d, t) => {
          check(
            B.callback(d, c.flow, v.result === "通过", t, v.reason.trim()),
            "该审批单已有回调结果，请刷新",
          );
          filters = {};
          tab = "";
          page = 1;
        }, "审批结果已回写"),
    );
  else
    dialog(
      "优惠申请详情 · " + id,
      body +
        pair("审批回调", time(c.reviewed) + " " + esc(c.reason)) +
        pair("券状态", tag(B.couponState(c, now()))) +
        pair("关联订单", c.used || c.lock || "—"),
    );
}
const purpose = (o, id) => (o.to === o.shop ? "自用" : o.to === id ? "被赠" : "赠送");
const related = (o, id) =>
  o.to === o.shop ? "—" : o.to === id ? "赠送方 " + label(o.shop) : "赠送给 " + label(o.to);
const grant = (o) => (o.status === "已支付" ? "已发放" : "未发放");
function orders(ops) {
  const fields = ops
    ? [
        ["id", "订单号"],
        ["shop", "店铺ID", "multi"],
        ["owner", "负责小二"],
        ["name", "权益包名称"],
        ["code", "权益包编码", "multi"],
        ["type", "购买类型", ["首次购买", "续购", "自动续订"]],
        ["method", "支付方式", B.methods],
        ["grant", "发放状态", ["已发放", "未发放"]],
      ]
    : [
        ["id", "订单号"],
        ["name", "权益包名称"],
        ["pack", "权益包ID"],
        ["method", "支付方式", B.methods],
      ];
  const dateLabel = ops ? "支付成功时间" : "购买时间";
  fields.push(
    ["purpose", "订单用途", ["自用", "赠送", "被赠"]],
    ["from", dateLabel + "起", "date"],
    ["to", dateLabel + "止", "date"],
  );
  const rows = [];
  for (const o of db.orders) {
    const sides = ops
      ? [...new Set([o.shop, ...(o.paid ? [o.to] : [])])]
      : [shopId].filter((id) => id === o.shop || (o.to === id && o.paid));
    for (const id of sides) {
      const dir = purpose(o, id),
        receive = dir === "被赠";
      if (
        (tab && tab !== o.status) ||
        !includes(o.id, "id") ||
        !multi(id, "shop") ||
        !includes(shop(id).owner, "owner") ||
        !includes(o.name, "name") ||
        !multi(o.code, "code") ||
        !includes(o.pack, "pack") ||
        !exact(dir, "purpose") ||
        !exact(o.type, "type") ||
        !exact(o.method, "method") ||
        !exact(grant(o), "grant") ||
        !range(ops ? o.paid : o.created)
      )
        continue;
      rows.push([
        o.id,
        ...(ops ? [shop(id).name + note(id)] : []),
        esc(o.name) + note(o.pack + " · " + o.days + " 天"),
        o.type,
        dir,
        related(o, id),
        money(receive ? 0 : o.due) +
          " / " +
          (o.paid ? cash(receive ? 0 : o.due) : "—") +
          (!receive && o.discount ? note("券减 " + money(o.discount)) : ""),
        receive ? "赠送方支付" : o.method,
        tag(o.status) + (ops ? note(grant(o)) : ""),
        time(o.created).replace(" ", "<br>"),
        ...(ops ? [time(o.paid).replace(" ", "<br>")] : []),
        btn("查看详情", "orderDetail", o.id + "|" + id) +
          (o.status === "待支付" ? note(btn("模拟支付结果", "settle", o.id)) : ""),
      ]);
    }
  }
  return (
    head(
      ops ? "权益包订单" : "购买记录",
      ops
        ? "查询商家购买、支付结果与权益发放情况。赠送订单按双方视角分行展示。"
        : "查询本店的购买、赠送和收赠记录。",
    ) +
    query(fields, ops ? "查询" : "搜索") +
    grid(
      [
        "订单号",
        ...(ops ? ["店铺名称与ID"] : []),
        "权益包 / 天数",
        "购买类型",
        "订单用途",
        "关联店铺",
        ">应付 / 实付",
        "支付方式",
        ops ? "订单 / 发放状态" : "订单状态",
        "创建时间",
        ...(ops ? ["支付成功时间"] : []),
        "操作",
      ],
      rows,
      ["待支付", "已支付", "支付失败"],
      "待支付和支付失败订单不计入已获权益。",
    )
  );
}
function orderDetail(key) {
  const [id, s] = key.split("|"),
    o = lookup(db.orders, id),
    received = purpose(o, s) === "被赠";
  dialog(
    "订单详情 · " + id,
    "<h2>交易信息</h2>" +
      pair("店铺", label(s)) +
      (route === "records" ? "" : pair("负责小二", shop(s).owner)) +
      pair("购买类型", o.type) +
      pair("权益包", esc(o.name) + " · " + o.pack + " · " + o.days + " 天") +
      pair("订单用途", purpose(o, s) + " " + related(o, s)) +
      pair("状态", tag(o.status) + " " + grant(o)) +
      (received
        ? pair("本店实付", "¥0.00 · 赠送方支付")
        : pair("基础价格", money(o.base)) +
          pair("续购优惠", money(o.base - o.due - o.discount)) +
          pair(
            o.coupon ? (o.activity ? "续订活动价抵扣" : "原价抵扣") : "定向优惠",
            money(o.discount) + " " + (o.coupon || ""),
          ) +
          pair("应付 / 实付", money(o.due) + " / " + money(o.paid ? o.due : null)) +
          pair(
            "支付方式",
            o.method +
              (o.method === "组合支付"
                ? " · 余额 " + money(o.balance) + " + " + o.channel + " " + money(o.due - o.balance)
                : ""),
          )) +
      pair("创建时间", time(o.created)) +
      pair("支付成功时间", time(o.paid)) +
      "<h2>购买时权益快照</h2>" +
      pair("权益有效期", o.paid ? time(o.since) + " 至 " + time(o.until) : "—") +
      `<ul class="benefits">${rightList(o.benefits, ["orders", "subs"].includes(route), o.variant)}</ul>`,
  );
}
function subscriptions() {
  const rows = db.subs
    .filter(
      (s) =>
        (!tab || tab === (s.enabled ? "订阅中" : "已暂停")) &&
        includes(s.id, "id") &&
        multi(s.shop, "shop") &&
        includes(pack(s.pack).name, "name") &&
        multi(pack(s.pack).code, "code") &&
        exact(s.result, "result") &&
        range(s.enabled ? B.period(db, s.to, s.pack) : 0),
    )
    .map((s) => {
      const p = pack(s.pack),
        due = B.period(db, s.to, s.pack);
      return [
        s.id,
        shop(s.shop).name + note(s.shop),
        esc(p.name) + note(p.days + " 天" + (s.to !== s.shop ? " · 赠送给 " + label(s.to) : "")),
        tag(s.enabled ? "订阅中" : "已暂停"),
        cash(s.total),
        s.count + " 次",
        s.enabled ? time(due) : "—",
        s.enabled ? money(B.quote(db, s.shop, s.pack, due, s.to === s.shop ? "auto" : "gift").due) : "—",
        tag(s.result),
        esc(s.reason) || "—",
        btn("查看详情", "subscription", s.id) + note(btn("查看关闭记录", "log", s.id)),
      ];
    });
  return (
    head("连续订阅记录", "查询商家订阅状态、预计扣款与历史执行结果。") +
    query([
      ["id", "订阅ID"],
      ["shop", "店铺ID", "multi"],
      ["name", "权益包名称"],
      ["code", "权益包编码", "multi"],
      ["result", "最近扣款结果", ["扣款成功", "扣款失败", "待确认", "未执行"]],
      ["from", "下次扣款时间起", "date"],
      ["to", "下次扣款时间止", "date"],
    ]) +
    grid(
      [
        "订阅ID",
        "店铺名称与ID",
        "权益包 / 周期",
        "订阅状态",
        ">累计扣款金额",
        ">累计扣款次数",
        "下次扣款时间",
        ">预计续订金额",
        "最近执行结果",
        "暂停/关闭原因",
        "操作",
      ],
      rows,
      ["订阅中", "已暂停"],
      "仅累计本订阅自动续订成功实扣金额及次数，不含首次购买、手动续期和失败扣款。",
    )
  );
}
Object.assign(actions, {
  apply: applyDialog,
  approve: (id) => couponInfo(id, true),
  coupon: (id) => couponInfo(id, false),
  asShop: (id) => switchShop(id, "mall"),
  orderDetail,
  log: (id) =>
    dialog(
      "关闭记录 · " + id,
      lookup(db.subs, id)
        .log.map(
          (x) =>
            pair("关闭时间", time(x.at)) +
            pair("关闭原因", esc(x.reason)) +
            pair("操作人", esc(x.actor)),
        )
        .join("<hr>") || empty("暂无关闭记录"),
    ),
  subscription: (id) => {
    const s = lookup(db.subs, id),
      p = pack(s.pack),
      until = B.period(db, s.to, s.pack);
    const a = B.active(p, until),
      q = B.quote(db, s.shop, s.pack, until, s.shop === s.to ? "auto" : "gift");
    const log = db.orders.filter(
      (o) => o.shop === s.shop && o.to === s.to && o.pack === s.pack && o.paid >= s.opened,
    );
    dialog(
      "订阅详情 · " + id,
      "<h2>订阅信息</h2>" +
        pair("店铺", label(s.shop)) +
        pair("负责小二", shop(s.shop).owner) +
        pair("权益包", esc(p.name) + " · " + p.days + " 天") +
        pair("开通时间", time(s.opened)) +
        pair("当前权益有效期", time(log.at(-1)?.since || s.opened) + " 至 " + time(until)) +
        pair("支付方式", "店铺余额") +
        pair("累计扣款金额 / 次数", cash(s.total) + " / " + s.count + " 次") +
        "<h2>下次扣款预估</h2>" +
        (s.enabled
          ? pair("下次扣款时间", time(until)) +
            pair("预计续订金额", money(q.due)) +
            pair("基础价格 / 授权上限", money(p.price) + " / " + money(s.cap)) +
            pair(
              "命中活动",
              q.activity ? discount(p, a) + " · " + time(a.start) + " 至 " + time(a.end) : "—",
            ) +
            note("按预计扣款时间匹配活动。超授权金额需商家确认。")
          : pair("暂停原因", esc(s.reason))) +
        "<h2>关联订单与执行记录</h2>" +
        log
          .map((o) =>
            pair(
              time(o.paid),
              o.type +
                " · " +
                money(o.due) +
                " · 成功 " +
                btn("查看订单", "orderDetail", o.id + "|" + s.shop),
            ),
          )
          .join("") +
        s.log.map((l) => pair(time(l.at), esc(l.reason))).join(""),
    );
  },
  sort: (id) =>
    dialog(
      "调整排序 · " + id,
      field("新排序值", input("sort", pack(id).sort, "number", 'min="1" max="99999" required')),
      "确定",
      (v) =>
        commit((d) => {
          const p = pack(id),
            old = p.sort,
            target = +v.sort;
          for (const x of d.packs) {
            if (old > target && x.sort >= target && x.sort < old) x.sort++;
            else if (old < target && x.sort <= target && x.sort > old) x.sort--;
          }
          p.sort = target;
        }, "商城排序已同步"),
    ),
  shelf: (id) => {
    const p = pack(id),
      off = B.status(p, now()) !== "已下架";
    dialog(
      (off ? "下架" : "上架") + "权益包",
      esc(p.name) +
        (off ? " 下架后将停止售卖，已购权益保留。" : " 将立即上架。已过期的下架时间会清除。"),
      off ? "确认下架" : "确认上架",
      () =>
        commit((d, t) => {
          let x = pack(id);
          x.off = off;
          if (!off) {
            x.start = t;
            if (x.end <= t) x.end = null;
          }
        }, "状态已更新"),
      off ? "danger" : "primary",
    );
  },
  viewPack: (id) => {
    const p = pack(id);
    dialog(
      "权益包详情 · " + id,
      pair("名称", esc(p.name)) +
        pair("编码", esc(p.code)) +
        pair("简介", esc(p.desc)) +
        pair("售卖时间", time(p.start) + " 至 " + (p.end ? time(p.end) : "永不下架")) +
        pair("可见范围", expression(p)) +
        pair("基础价格", money(p.price) + " / " + p.days + " 天") +
        `<ul class="benefits">${rightList(p.rights, true, p.variant)}</ul>` +
        p.events
          .map((a, i) =>
            pair(
              "续购活动 " + (i + 1),
              time(a.start) +
                " 至 " +
                time(a.end) +
                " · " +
                money(a.price) +
                " " +
                (a.closed
                  ? "已提前关闭"
                  : a.end <= now()
                    ? "已结束"
                    : btn("提前关闭", "endEvent", id + "|" + a.start)),
            ),
          )
          .join(""),
    );
  },
  endEvent: (key) => {
    const [id, start] = key.split("|");
    dialog(
      "提前关闭活动",
      "确认关闭 " + time(+start) + " 开始的续购活动？已支付订单不受影响。",
      "确认关闭",
      () =>
        commit((d, t) => {
          pack(id).events.find((a) => !a.closed && a.start === +start).closed = t;
        }, "活动已关闭"),
      "danger",
    );
  },
});
