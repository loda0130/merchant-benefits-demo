"use strict";
const discount = (p, a) => Number(((10 * a.price) / p.price).toFixed(2)) + " 折";
const icon = `<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M3 9h18v12H3zM2 6h20v4H2zM12 6v15M12 6C11 1 5 0 6 4q.5 2 6 2c1-5 7-6 6-2q-.5 2-6 2"/></svg>`;
function campaign(p, t) {
  const a = B.active(p, t),
    n = B.upcoming(p, t);
  if (!a && !n) return '<div class="tint muted">暂无续购优惠活动</div>';
  return `<div class="tint"><div class="page-context"><b>${a ? "限时续购 " + discount(p, a) : "还有 " + Math.ceil((n.start - t) / DAY) + " 天开始"}</b>${btn("查看详情", "eventInfo", p.id)}</div>
 ${a ? money(a.price) + " · 截至 " + time(a.end) : ""}${n ? note("下一期 " + discount(p, n) + " · " + time(n.start) + " 开始") : ""}
 ${p.rights.ad ? note("活动赠送广告金 " + money((a || n).ad)) : ""}</div>`;
}
function mall() {
  const t = now();
  const cards = sorted()
    .filter((p) => B.visible(p, shop(), t))
    .map((p) => {
      const q = B.quote(db, shopId, p.id, t);
      return `<article class="panel product">
 <div class="product-title"><span class="icon">${icon}</span><div><h2>${esc(p.name)}</h2><p class="muted">${esc(p.desc)}</p></div></div>
 <div class="price">${money(q.due)} <small>/ ${p.days}天</small> ${p.ref ? `<del>${money(p.ref)}</del>` : ""}</div>
 ${q.coupon ? `<div class="ticket">定向券减 ${money(q.discount)} · ${q.activity ? "续订活动价" : "原价"} ${money(q.due + q.discount)}${note("有效至 " + time(lookup(db.coupons, q.coupon).end))}</div>` : q.activity ? '<div class="ticket">已享续购活动价</div>' : ""}
 <ul class="benefits">${rightList(q.benefits, false, p.variant)}</ul>
 ${campaign(p, t)}
 <div class="buy-actions">${link("立即购买", "buy/" + p.id, "primary")}${link("赠送其它店铺", "gift/" + p.id, "secondary")}</div></article>`;
    })
    .join("");
  return (
    head(
      "权益包商城",
      "为店铺选择合适的经营权益，按周期购买。",
      link("我的权益包 ›", "mine", "secondary"),
    ) +
    `<div class="banner"><h1>组合购买，经营更省心</h1><p>上新、审核、保护与经营工具，按需选择。</p></div>
 <div class="cards">${cards || empty("本店暂无可购买的权益包")}</div>` +
    block(
      "购买说明",
      pair("续购优惠", "活动期间，同一店铺在该包有效期内或到期后 24 小时内续购可享。") +
        pair("定向优惠", "手动自购时按券的适用价格自动择优，符合条件的续订活动价可再减一张券。") +
        pair("支付方式", "支持店铺余额、微信、支付宝、对公汇款，也可用余额加微信或支付宝组合支付。") +
        pair("连续订阅", "后续自动续费仅从付款店铺余额扣款，与本次支付方式无关。"),
    )
  );
}
function eventInfo(id) {
  const p = pack(id);
  dialog(
    "续购活动详情 · " + esc(p.name),
    p.events
      .filter((x) => !x.closed && x.end > now())
      .sort((a, b) => a.start - b.start)
      .map((a) => {
        const r = { ...p.rights };
        if (r.ad) {
          if (a.ad) r.ad = a.ad;
          else delete r.ad;
        }
        return block(
          (a.start > now() ? "即将开始" : "进行中") + " · " + discount(p, a),
          time(a.start) +
            " 至 " +
            time(a.end) +
            pair("基础价 / 活动价", money(p.price) + " / " + cash(a.price)) +
            (p.rights.ad ? pair("原价 / 活动广告金", money(p.rights.ad) + " / " + money(a.ad)) : "") +
            '<ul class="benefits">' +
            rightList(r, false, p.variant) +
            "</ul>",
        );
      })
      .join("") || empty("活动已结束"),
  );
}
let checkout;
function buy() {
  const [path, id] = route.split("/"),
    p = pack(id),
    gift = path === "gift",
    mode = gift ? "gift" : "self",
    q = B.quote(db, shopId, id, now(), mode);
  if (!q.available) return empty("该权益包暂不可购买。" + link("返回商城", "mall"));
  checkout = { mode, id, shop: shopId, q, sent: false, snapshot: JSON.stringify(p) };
  const targetOptions = db.shops.filter((s) => s.id !== shopId).map((s) => [s.id, label(s.id)]);
  return (
    head(
      gift ? "确认赠送" : "确认购买",
      "本次操作仅用于演示，不会发生真实交易。",
      link("返回商城", "mall", "secondary"),
    ) +
    `<form id="checkout" class="split"><div class="stack">` +
    (gift
      ? block(
          "接收店铺信息",
          `<div class="form-grid">${field("接收店铺名称", select("target", targetOptions))}${field("接收店铺邮箱", input("email", "", "email", "required"))}${field("本店绑定手机验证码", input("sms", "", "text", 'required maxlength="6"'))}<div class="actions">${btn("获取验证码", "sms", "", "secondary")}<span id="smsTip">发送至赠送方本店绑定手机</span></div></div>`,
        )
      : "") +
    block(
      esc(p.name) + " · " + p.days + " 天",
      esc(p.desc) + `<ul class="benefits columns">${rightList(q.benefits, false, p.variant)}</ul>`,
    ) +
    block(
      "支付方式",
      `<div class="actions methods">${B.methods.map((m, i) => `<label class="tick"><input type="radio" name="method" value="${m}" ${i ? "" : "checked"}>${m}</label>`).join("")}</div>
 <p class="muted">可用店铺余额 ${money(shop().balance)}</p>
 <div id="mix" class="tint"><div class="form-grid">${field("店铺余额支付（元）", amountInput("part", Math.min(800000, Math.floor(q.due * 0.4)), "required"))}<div><p>剩余部分</p>${["微信支付", "支付宝"].map((m, i) => `<label class="tick"><input type="radio" name="channel" value="${m}" ${i ? "" : "checked"}>${m}</label>`).join("")}</div></div></div>
 <p id="methodHint" class="muted"></p>`,
    ) +
    block(
      gift ? "连续赠送" : "连续订阅",
      tick("auto", gift ? "开通连续赠送" : "开通连续订阅") +
        `<p class="muted">${gift ? "后续仅从赠送方店铺余额自动扣款，权益发放给接收店铺。" : "到期后仅从本店余额自动续费。"}定向券仅用于本次自购。</p><div id="future"></div>`,
    ) +
    `</div><div> <div class="sticky">${block("订单明细", pair("付款店铺", label(shopId)) + (gift ? pair("接收店铺", '<span id="recipient"></span>') : "") + pair("权益包", esc(p.name)) + pair("基础价格", money(q.base)) + pair("续购优惠", "− " + money(q.base - q.due - q.discount)) + pair(q.coupon ? (q.activity ? "续订活动价抵扣" : "原价抵扣") : "定向优惠券", "− " + money(q.discount) + (q.coupon ? note(q.coupon) : "")) + (q.other ? note("续购活动更优惠或同价，保留定向券。") : "") + `<div class="total">${pair("应付金额", cash(q.due))}</div><div id="breakdown"></div>${errorBox}<button id="pay" class="button button-primary"></button>`)}</div></div></form>`
  );
}
function updateBuy(e) {
  const f = $("#checkout"),
    { id, mode, q } = checkout,
    v = data(f),
    gift = mode === "gift",
    mix = v.method === "组合支付";
  if (gift) {
    const s = shop(v.target);
    if (!e || e.target.name === "target") f.elements.email.value = s.email;
    $("#recipient").textContent = label(s.id);
  }
  $("#mix").hidden = !mix;
  f.elements.part.disabled = !mix;
  const part = Math.round(Number(f.elements.part.value) * 100);
  $("#breakdown").innerHTML = mix
    ? pair("店铺余额", money(part)) + pair(v.channel, money(Math.max(0, q.due - part)))
    : pair(v.method, money(q.due));
  $("#methodHint").textContent = mix
    ? "第三方支付成功后扣除指定店铺余额。"
    : v.method === "店铺余额"
      ? "提交后模拟余额扣款并发放权益。"
      : "提交后模拟" + (v.method === "对公汇款" ? "汇款审核" : "支付回调") + "，确认成功后发放权益。";
  const due = Math.max(now(), B.period(db, gift ? v.target : shopId, id)) + pack(id).days * DAY;
  $("#future").textContent = v.auto
    ? "预计 " +
      time(due) +
      " 扣款 " +
      money(gift ? pack(id).price : (B.active(pack(id), due)?.price ?? pack(id).price)) +
      "，以此金额为本次授权上限。"
    : "";
  $("#pay").textContent =
    (gift
      ? v.auto
        ? "支付并开通连续赠送"
        : "支付并赠送"
      : v.auto
        ? "支付并开通连续订阅"
        : "确认支付") +
    " " +
    money(q.due);
}
function bindBuy() {
  const f = $("#checkout");
  f.oninput = updateBuy;
  updateBuy();
  f.onsubmit = async (e) => {
    e.preventDefault();
    const v = data(f),
      { id, mode, q, snapshot, sent } = checkout;
    const gift = mode === "gift";
    e.submitter.disabled = true;
    try {
      let o = await commit(
        (d, t) => {
          check(
            shopId === checkout.shop &&
              snapshot === JSON.stringify(pack(id)) &&
              JSON.stringify(B.quote(d, shopId, id, t, mode)) === JSON.stringify(q),
            "价格或权益已更新，请返回商城重新确认",
          );
          if (gift) {
            check(v.email.trim() === shop(v.target).email, "接收店铺邮箱与店铺不匹配");
            check(sent && v.sms === "123456", "请获取并输入正确的模拟验证码");
          }
          return B.order(
            d,
            {
              shop: shopId,
              target: gift ? v.target : shopId,
              pack: id,
              auto: !!v.auto,
              method: v.method,
              balance: v.method === "组合支付" ? fen(v.part) : 0,
              channel: v.channel,
            },
            t,
          );
        },
        "",
        "records",
      );
      if (o.paid) toast("支付成功，权益已发放 · " + o.id);
      else if (route === "records") settleDialog(o.id);
      else
        addEventListener(
          "hashchange",
          () => {
            if (route === "records") settleDialog(o.id);
          },
          { once: true },
        );
    } catch (err) {
      report(err);
    } finally {
      e.submitter.disabled = false;
    }
  };
}
function settleDialog(id) {
  const o = lookup(db.orders, id);
  check(o.status === "待支付", "订单已处理");
  dialog(
    "模拟支付结果 · " + id,
    pair("应付金额", cash(o.due)) +
      pair("支付渠道", o.channel + " " + money(o.due - o.balance)) +
      (o.balance ? pair("成功后扣余额", money(o.balance)) : "") +
      field("回调结果", select("result", ["支付成功", "支付失败"])) +
      note("关闭后仍可在购买记录中模拟回调。"),
    "确认回调",
    (v) =>
      commit(
        (d, t) => check(B.settle(d, id, v.result === "支付成功", t), "订单已处理"),
        v.result === "支付成功" ? "支付成功，权益已发放" : "支付失败，未扣余额，已释放锁定的券",
      ),
  );
}
function mine() {
  const t = now(),
    items = [];
  for (const p of db.packs) {
    const until = B.period(db, shopId, p.id);
    if (!until) continue;
    const sub = db.subs.find((s) => s.shop === shopId && s.to === shopId && s.pack === p.id);
    const q = B.quote(db, shopId, p.id, until, "auto");
    const state = until > t ? "生效中" : "已到期";
    const latest = db.orders
      .filter((o) => o.paid && o.to === shopId && o.pack === p.id)
      .sort((a, b) => b.until - a.until)[0];
    items.push({
      state,
      html: block(
        esc(latest.name) + "　" + tag(state),
        pair("权益包周期", latest.days + " 天 / 次") +
          pair("到期时间", time(until)) +
          pair(
            "连续订阅",
            state === "已到期" && !sub?.enabled
              ? "已暂停 " + esc(sub?.reason)
              : btn(sub?.enabled ? "关闭连续订阅" : "开通连续订阅", "toggle", p.id, "secondary"),
          ) +
          (sub?.enabled
            ? pair("下次预计扣款", money(q.due) + " · 店铺余额") +
              pair("扣款时间", time(until)) +
              pair("授权上限", money(sub.cap)) +
              (q.due > sub.cap ? btn("确认新授权金额", "reauth", sub.id) : "") +
              (q.activity && p.rights.ad
                ? `<p class="muted">原价购买赠广告金 ${money(p.rights.ad)}，本次活动价续订赠 ${money(q.benefits.ad || 0)}。${btn("查看活动详情", "eventInfo", p.id)}</p>`
                : "")
            : "") +
          `<ul class="benefits">${rightList(latest.benefits, false, latest.variant)}</ul>` +
          (B.visible(p, shop(), t) ? link("立即续购", "buy/" + p.id, "primary") : tag("暂不可续购")),
      ),
    });
  }
  const gifts = db.subs
    .filter((s) => s.shop === shopId && s.to !== shopId)
    .map((s) =>
      pair(
        esc(pack(s.pack).name) + " → " + label(s.to),
        s.enabled
          ? time(B.period(db, s.to, s.pack)) +
              " · 店铺余额 " +
              money(pack(s.pack).price) +
              " " +
              btn("关闭连续赠送", "stopGift", s.id)
          : "已暂停",
      ),
    )
    .join("");
  return (
    head("我的权益包", "管理已购权益包，续购与连续订阅。", link("查看我的权益", "rights", "secondary")) +
    `<div class="tabs">${["", "生效中", "已到期"].map((x) => btn((x || "全部") + "（" + items.filter((a) => !x || x === a.state).length + "）", "tab", x, "text", `aria-pressed="${tab === x}"`)).join("")}</div><div class="cards">${
      items
        .filter((a) => !tab || a.state === tab)
        .map((a) => a.html)
        .join("") || empty("暂无权益包")
    }</div>` +
    (gifts ? block("连续赠送", gifts) : "") +
    '<p class="muted">此处展示权益包周期，各项权益的实际生效期请查看“我的权益”。</p>'
  );
}
function duration(ms) {
  return (
    Math.floor(ms / DAY) +
    " 天 " +
    Math.floor((ms % DAY) / 3600000) +
    " 小时 " +
    Math.floor((ms % 3600000) / 60000) +
    " 分"
  );
}
function rightsPage() {
  const s = shop(),
    t = now(),
    cards = [];
  const metrics = {
    limit: (v) =>
      "已使用 " +
      s.listed.toLocaleString("zh-CN") +
      " 个，剩余 " +
      Math.max(0, v - s.listed).toLocaleString("zh-CN") +
      " 个",
    fast: () => "累计已快速审核 " + s.fast + " 个商品",
    protect: () => "正在保护中 " + s.protected + " 个商品",
    commission: () => "累计已为您减免佣金 " + money(Math.round(s.gmv * 0.05)),
  };
  for (const [k, l] of Object.entries(B.rights)) {
    if (k === "tags") continue;
    if (k === "ad") {
      const ledger = db.orders.filter((o) => o.to === s.id && o.paid && o.benefits.ad);
      if (ledger.length)
        cards.push(
          block(
            l + "　" + tag("当前生效"),
            pair("余额 / 总累计金额", cash(ledger.reduce((n, o) => n + o.benefits.ad, 0))) +
              "<p>直通车实际到账 €" +
              (ledger.reduce((n, o) => n + o.euro, 0) / 100).toFixed(2) +
              "</p><details><summary>入账明细</summary>" +
              ledger
                .map((o) => pair(o.id, money(o.benefits.ad) + " · €" + (o.euro / 100).toFixed(2)))
                .join("") +
              "</details>",
          ),
        );
      continue;
    }
    const a = B.schedule(db, s.id, k, t);
    if (!a.length) continue;
    const first = a[0];
    cards.push(
      block(
        l + "　" + tag("当前生效"),
        `<h3>${rightName(k, first.value, first.variant)}</h3><p class="accent">${metrics[k]?.(first.value) || "权益已开通"}</p>` +
          pair("当前档位剩余", duration(first.ms)) +
          pair("累计剩余", duration(a.at(-1).end - t)) +
          pair("到期时间", time(a.at(-1).end)) +
          "<details " +
          (a.length > 1 ? "open" : "") +
          "><summary>分档权益生效安排</summary>" +
          a
            .map(
              (x, i) =>
                `<div class="tint">${i ? "等待生效" : "当前生效"} · ${rightName(k, x.value, x.variant)}${note(time(x.start) + " 至 " + time(x.end))}${note("来源 " + x.sources.join("、"))}</div>`,
            )
            .join("") +
          "</details>",
      ),
    );
  }
  return (
    head(
      "我的权益",
      "按权益汇总当前效果、剩余时长与后续生效安排。",
      link("我的权益包", "mine", "secondary") + link("购买记录", "records", "secondary"),
    ) +
    `<div class="cards">${cards.join("") || empty("暂无生效权益")}</div>` +
    block(
      "权益叠加说明",
      "功能权益时长相加。商品上限与佣金优惠优先使用高档，低档暂停计时。权益包到期不清除已累计的权益。",
    )
  );
}
Object.assign(actions, {
  eventInfo,
  settle: settleDialog,
  reauth: (id) => {
    let s = lookup(db.subs, id);
    const estimate = (d) =>
      B.quote(d, s.shop, s.pack, B.period(d, s.to, s.pack), s.shop === s.to ? "auto" : "gift").due;
    const amount = estimate(db);
    dialog(
      "确认新授权金额",
      pair("原上限", money(s.cap)) + pair("新上限", cash(amount)),
      "确认授权",
      () =>
        commit((d) => {
          check(estimate(d) === amount, "价格已更新，请重新确认");
          lookup(d.subs, id).cap = amount;
        }, "授权上限已更新"),
    );
  },
  sms: () => {
    checkout.sent = true;
    $("#smsTip").textContent = "模拟验证码 123456，发往本店绑定手机";
  },
  stopGift: (id) =>
    dialog(
      "关闭连续赠送",
      "不再自动扣款，接收方已获权益保留。",
      "确认关闭",
      () =>
        commit(
          (d, t) => B.toggle(d, lookup(d.subs, id), false, t, "商家主动关闭", shop().name),
          "已关闭连续赠送",
        ),
      "danger",
    ),
  toggle: (id) => {
    const find = () => db.subs.find((s) => s.shop === shopId && s.to === shopId && s.pack === id);
    const enable = !find()?.enabled;
    dialog(
      enable ? "开通连续订阅" : "关闭连续订阅",
      esc(pack(id).name) +
        (enable
          ? " 到期后自动从本店余额扣费，授权上限 " +
            money(B.quote(db, shopId, id, B.period(db, shopId, id), "auto").due) +
            "。"
          : " 关闭后不再自动扣款，已购权益保留。"),
      "确认",
      () =>
        commit((d, t) => {
          let s = find();
          if (enable)
            check(B.visible(pack(id), shop(), t) && B.period(d, shopId, id) > t, "该包暂不可订阅");
          if (!s) {
            s = {
              id: B.next(d, "SU"),
              shop: shopId,
              to: shopId,
              pack: id,
              opened: t,
              log: [],
              total: 0,
              count: 0,
              result: "未执行",
            };
            d.subs.unshift(s);
          }
          if (enable) s.cap = B.quote(d, shopId, id, B.period(d, shopId, id), "auto").due;
          B.toggle(d, s, enable, t, enable ? "" : "商家主动关闭", shop().name);
        }, "连续订阅状态已更新"),
      enable ? "primary" : "danger",
    );
  },
});
