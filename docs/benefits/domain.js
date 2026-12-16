// 金额一律为人民币分，业务时间为毫秒。调用方在副本上执行写操作，成功后一次保存。
const Benefits = (() => {
  const DAY = 86400000;
  const rights = {
    limit: "店铺刊登权益",
    fast: "快速审核权益",
    protect: "免竞标保护权益",
    ad: "赠送广告金",
    commission: "佣金优惠权益",
    quota: "活动提报双倍额度权益",
    affiliate: "联盟推广补贴权益",
    group: "集运仓站外投放资源包",
    overseas: "海外仓站外投放资源包",
    ship: "开通自发货",
    tags: "打自定义标签",
  };
  const commissions = {
    standard: "佣金优惠权益 24%",
    special: "海外仓电子烟佣金 15%",
    group: "集运仓 10% 佣金",
    overseas: "海外仓非电子烟佣金 10%",
  };
  const types = ["集运店铺", "自发货店铺", "海外仓店铺", "自营1688店铺"];
  const methods = ["店铺余额", "微信支付", "支付宝", "对公汇款", "组合支付"];
  const check = (condition, message) => {
    if (!condition) throw Error(message);
  };
  function fen(s) {
    check(/^\d{1,8}(\.\d{1,2})?$/.test(String(s)), "请填写非负金额，整数最多 8 位，小数最多 2 位");
    return Math.round(Number(s) * 100);
  }
  const money = (n) =>
    n == null
      ? "—"
      : "¥" + (n / 100).toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const time = (t) => (t ? new Date(t + 8 * 3600000).toISOString().slice(0, 19).replace("T", " ") : "—");
  const parse = (s) => (s ? Date.parse(s.replace(" ", "T") + "+08:00") : null);
  const lookup = (list, id) => {
    let item = list.find((x) => x.id === id);
    check(item, "记录不存在，请刷新");
    return item;
  };
  const next = (db, prefix) => prefix + ++db.seq;
  const status = (p, t) =>
    p.off || (p.end && t >= p.end) ? "已下架" : t < p.start ? "待上架" : "已上架";
  function match(p, s) {
    if (p.scope === "全部商家") return true;
    if (p.scope === "指定店铺ID") return p.ids.includes(s.id);
    return p.groups.reduce((prev, g, i) => {
      const hit = g.values.some((v) => (g.kind === "店铺类型" ? s.type === v : s.tags.includes(v)));
      return !i ? hit : g.op === "或" ? prev || hit : g.op === "非" ? prev && !hit : prev && hit;
    }, false);
  }
  const visible = (p, s, t) => status(p, t) === "已上架" && match(p, s);
  const active = (p, t) => p.events.find((a) => !a.closed && a.start <= t && t < a.end);
  const upcoming = (p, t) =>
    p.events.filter((a) => !a.closed && a.start > t).sort((a, b) => a.start - b.start)[0];
  function validate(db, p) {
    check(
      p.name && p.name.length <= 50 && p.code && p.desc && p.desc.length <= 200,
      "请填写名称、编码及简介",
    );
    check(!db.packs.some((x) => x.id !== p.id && x.code === p.code), "权益包编码已存在");
    check(Number.isInteger(p.days) && p.days >= 1 && p.days <= 365, "权益天数须为 1 至 365 的整数");
    check(p.start && (!p.end || p.end > p.start), "下架时间须晚于上架时间");
    check(p.price > 0 && (!p.ref || p.ref >= p.price), "基础价格须大于零，划线价不能低于基础价格");
    let r = p.rights;
    check(
      Object.keys(r).some((k) => k !== "tags"),
      "至少选择一项商家可见权益",
    );
    if ("limit" in r) check([2000, 5000, 8000].includes(r.limit), "请选择商品总量上限档位");
    if ("ad" in r) check(r.ad >= 100 && r.ad <= 10000000, "广告金须为 1 至 100000 元");
    if ("commission" in r) check([10, 15, 24].includes(r.commission), "请选择佣金率");
    if ("tags" in r) check(r.tags.length && r.tags.every(isId), "请输入有效的自定义标签 ID");
    if (p.scope === "指定店铺ID") check(p.ids.length && p.ids.every(isId), "每行请输入一个有效店铺 ID");
    if (p.scope === "指定条件")
      check(
        p.groups.length &&
          p.groups.every(
            (g) =>
              g.values.length &&
              g.values.every((v) => (g.kind === "店铺类型" ? types.includes(v) : isId(v))),
          ),
        "请完整配置每个条件组",
      );
    let last = 0;
    for (let a of p.events.filter((a) => !a.closed).sort((a, b) => a.start - b.start)) {
      check(a.start && a.end > a.start, "续购活动结束时间须晚于开始时间");
      check(a.start >= last, "续购活动时间不能重叠");
      check(a.price > 0 && a.price < p.price, "续购价须大于零且低于基础价");
      check(a.ad >= 0 && a.ad <= 10000000, "活动广告金须在 0 至 100000 元之间");
      last = a.end;
    }
    return p;
  }
  const isId = (v) => /^[1-9]\d{0,19}$/.test(v);
  const priceScopes = { base: "仅原价", renewal: "仅续订活动价", both: "原价和续订活动价都生效" };
  function apply(db, { shop, pack, amount, start, end, priceScope = "base" }, t) {
    const p = lookup(db.packs, pack);
    check(Object.hasOwn(priceScopes, priceScope), "请选择适用价格");
    check(isId(shop) && db.shops.some((s) => s.id === shop), "店铺 ID 不存在，请选择演示店铺");
    check(Number.isInteger(amount) && amount > 0 && amount < p.price, "券金额须大于零且低于基础价格");
    check(start && end > start && end > t, "结束时间须晚于开始时间和当前时间");
    const c = {
      id: next(db, "CP"),
      flow: next(db, "SP"),
      shop,
      pack,
      name: p.name,
      priceScope,
      amount,
      start,
      end,
      created: t,
      approval: "待审批",
      applicant: "运营演示员",
    };
    db.coupons.unshift(c);
    return c;
  }
  function callback(db, flow, approved, t, reason = "") {
    const c = db.coupons.find((c) => c.flow === flow);
    check(c && typeof approved === "boolean", "无效的审批回调");
    if (c.approval !== "待审批") return false;
    c.approval = approved ? "已通过" : "已驳回";
    c.reviewed = t;
    c.reason = reason;
    return true;
  }
  function couponState(c, t) {
    if (c.approval !== "已通过") return c.approval;
    if (c.used) return "已使用";
    if (c.lock) return "已锁定";
    return t < c.start ? "未生效" : t >= c.end ? "已过期" : "可使用";
  }
  function period(db, shop, pack) {
    return Math.max(
      0,
      ...db.orders
        .filter((o) => o.to === shop && o.pack === pack && o.status === "已支付")
        .map((o) => o.until),
    );
  }
  // 分别计算两种价格下的合法报价。平价保留券，再优先活动和临期券。
  function quote(db, shop, pack, t, mode = "self") {
    const p = lookup(db.packs, pack),
      s = lookup(db.shops, shop);
    const until = period(db, shop, pack);
    const event = mode !== "gift" && until && t <= until + DAY ? active(p, t) : null;
    const offers = [{ due: event?.price ?? p.price, campaign: event, coupon: null }];
    if (mode === "self") {
      for (const c of db.coupons) {
        if (c.shop !== shop || c.pack !== pack || couponState(c, t) !== "可使用") continue;
        const scope = c.priceScope ?? "base";
        if ((scope === "base" || scope === "both") && c.amount < p.price)
          offers.push({ due: p.price - c.amount, campaign: null, coupon: c });
        if (event && (scope === "renewal" || scope === "both") && c.amount < event.price)
          offers.push({ due: event.price - c.amount, campaign: event, coupon: c });
      }
    }
    offers.sort(
      (a, b) =>
        a.due - b.due ||
        Number(!!a.coupon) - Number(!!b.coupon) ||
        Number(!!b.campaign) - Number(!!a.campaign) ||
        (a.coupon?.end ?? 0) - (b.coupon?.end ?? 0),
    );
    const { due, campaign, coupon } = offers[0];
    const benefits = { ...p.rights };
    if (campaign && benefits.ad) {
      if (campaign.ad) benefits.ad = campaign.ad;
      else delete benefits.ad;
    }
    return {
      available: visible(p, s, t),
      base: p.price,
      due,
      discount: coupon?.amount ?? 0,
      coupon: coupon?.id ?? null,
      activity: campaign?.start ?? null,
      benefits,
      until,
      other: !coupon && offers.length > 1 ? offers[1].coupon.id : null,
    };
  }
  function order(db, input, t) {
    let {
      shop,
      pack,
      method,
      auto = false,
      subId = null,
      target = shop,
      channel = "",
      balance = 0,
    } = input;
    const p = lookup(db.packs, pack),
      s = lookup(db.shops, shop),
      receiver = lookup(db.shops, target);
    const gift = shop !== target;
    const q = quote(db, shop, pack, t, gift ? "gift" : subId ? "auto" : "self");
    check(q.available, "权益包已下架或当前店铺不可见");
    if (gift) check(match(p, receiver), "接收店铺不符合该包的可见条件");
    check(methods.includes(method), "请选择支付方式");
    if (method === "组合支付") {
      check(["微信支付", "支付宝"].includes(channel), "请选择补付渠道");
      check(
        Number.isInteger(balance) && balance > 0 && balance < q.due,
        "余额支付部分须大于零且小于应付金额",
      );
    } else {
      balance = method === "店铺余额" ? q.due : 0;
      channel = method;
    }
    check(!balance || balance <= s.balance, "店铺可用余额不足，请调整支付方式或余额金额");
    const o = {
      id: next(db, "EQ"),
      shop,
      to: target,
      pack,
      name: p.name,
      code: p.code,
      variant: p.variant,
      days: p.days,
      method,
      auto,
      subId,
      channel,
      balance,
      created: t,
      status: "待支付",
      type: subId ? "自动续订" : period(db, target, pack) ? "续购" : "首次购买",
      ...q,
    };
    db.orders.unshift(o);
    if (o.coupon) lookup(db.coupons, o.coupon).lock = o.id;
    if (method === "店铺余额") settle(db, o.id, true, t);
    return o;
  }
  function settle(db, id, ok, t) {
    const o = lookup(db.orders, id);
    if (o.status !== "待支付") return false;
    const c = o.coupon && lookup(db.coupons, o.coupon);
    if (c) {
      check(c.lock === id, "券锁定状态异常");
      delete c.lock;
      if (ok) c.used = id;
    }
    if (!ok) {
      o.status = "支付失败";
      return true;
    }
    const s = lookup(db.shops, o.shop);
    // 回调按发起时的快照扣余额，不二次校验
    s.balance -= o.balance;
    o.since = Math.max(period(db, o.to, o.pack), t);
    o.until = o.since + o.days * DAY;
    o.status = "已支付";
    o.paid = t;
    // 模拟入账凭证，商家页面只汇总已入账的欧分
    if (o.benefits.ad) o.euro = Math.round(o.benefits.ad / 8.04);
    const recipient = lookup(db.shops, o.to);
    if (o.benefits.tags) recipient.tags = [...new Set([...recipient.tags, ...o.benefits.tags])];
    let sub = db.subs.find((x) => x.shop === o.shop && x.to === o.to && x.pack === o.pack);
    if (o.auto && !sub) {
      sub = {
        id: next(db, "SU"),
        shop: o.shop,
        to: o.to,
        pack: o.pack,
        opened: t,
        count: 0,
        total: 0,
        log: [],
        result: "未执行",
      };
      db.subs.unshift(sub);
    }
    if (o.auto) {
      sub.enabled = true;
      sub.reason = "";
      if (!o.subId) sub.cap = quote(db, o.shop, o.pack, o.until, o.shop === o.to ? "auto" : "gift").due;
    }
    if (o.subId) {
      sub.total += o.due;
      sub.count++;
      sub.result = "扣款成功";
    }
    return true;
  }
  function toggle(db, sub, enabled, t, reason, actor) {
    if (sub.enabled === enabled) return;
    sub.enabled = enabled;
    sub.reason = enabled ? "" : reason;
    if (!enabled) sub.log.unshift({ at: t, reason, actor });
  }
  function renew(db, id, t) {
    const sub = lookup(db.subs, id);
    check(sub.enabled && period(db, sub.to, sub.pack) <= t, "未到扣款时间或已暂停");
    const due = quote(db, sub.shop, sub.pack, t, sub.shop === sub.to ? "auto" : "gift").due;
    if (due > sub.cap) {
      sub.result = "待确认";
      toggle(db, sub, false, t, "超过授权金额，待商家确认", "系统");
      return null;
    }
    try {
      return order(
        db,
        { shop: sub.shop, target: sub.to, pack: sub.pack, subId: id, auto: true, method: "店铺余额" },
        t,
      );
    } catch (e) {
      sub.result = "扣款失败";
      toggle(db, sub, false, t, e.message, "系统");
      return null;
    }
  }
  // 以每次支付成功为事件，先消费上个区间，再插入新档位，低佣金率优先。
  function schedule(db, shop, k, t) {
    const orders = db.orders
      .filter((o) => o.to === shop && o.paid <= t && o.benefits[k])
      .sort((a, b) => a.paid - b.paid);
    const queue = [];
    let cursor = orders[0]?.paid ?? t;
    function consume(end) {
      let span = end - cursor;
      for (const x of queue) {
        const used = Math.min(span, x.ms);
        x.ms -= used;
        span -= used;
        if (!span) break;
      }
      cursor = end;
    }
    for (const o of orders) {
      consume(o.paid);
      queue.push({ value: o.benefits[k], ms: o.days * DAY, source: o.id, variant: o.variant });
      queue.sort((a, b) => (k === "commission" ? a.value - b.value : b.value - a.value));
    }
    consume(t);
    const groups = [];
    for (let item of queue.filter((x) => x.ms)) {
      let last = groups.at(-1);
      if (!last || last.value !== item.value) {
        last = { value: item.value, variant: item.variant, start: cursor, ms: 0, sources: [] };
        groups.push(last);
      }
      last.sources.push(item.source);
      last.ms += item.ms;
      cursor += item.ms;
      last.end = cursor;
    }
    return groups;
  }
  return {
    DAY,
    rights,
    commissions,
    types,
    methods,
    check,
    fen,
    money,
    time,
    parse,
    lookup,
    next,
    status,
    match,
    visible,
    active,
    upcoming,
    validate,
    apply,
    priceScopes,
    callback,
    couponState,
    period,
    quote,
    order,
    settle,
    toggle,
    renew,
    schedule,
  };
})();
if (typeof module !== "undefined") module.exports = Benefits;
