const test = require("node:test");
const assert = require("node:assert/strict");
const B = require("../docs/benefits/domain.js");
const create = require("../docs/benefits/fixtures.js");
const { DAY } = B,
  t = B.parse("2026-12-16 10:00:00");
const shop = "100101",
  pack = "PKG101";
const ticket = { shop, pack, amount: 325050, start: t, end: t + DAY };
function setup() {
  const d = create(t, B);
  const c = B.apply(d, ticket, t);
  const q = (at = t) => B.quote(d, shop, pack, at);
  const approve = () => B.callback(d, c.flow, true, t);
  const pay = (options = {}) => B.order(d, { shop, pack, method: "店铺余额", ...options }, t);
  return { d, c, q, approve, pay };
}
for (const priceScope of ["base", "renewal", "both"]) {
  test("适用价格与权益快照 " + priceScope, () => {
    const { d, q, pay } = setup();
    pay();
    const c = B.apply(d, { ...ticket, priceScope }, t);
    B.callback(d, c.flow, true, t);
    assert.equal(q().due, priceScope === "base" ? 1000000 : 674950);
    const o = pay();
    assert.equal(o.benefits.ad, 1000000);
    assert.equal(c.used, priceScope === "base" ? undefined : o.id);
    assert.equal(q().due, 1000000);
  });
}
test("仅活动价不适用于首购，旧券仅原价，多券以最终应付择优", () => {
  const { d, q, c, approve, pay } = setup();
  const a = B.apply(d, { ...ticket, priceScope: "renewal", amount: 10000 }, t);
  B.callback(d, a.flow, true, t);
  assert.equal(q().coupon, null);
  pay();
  delete c.priceScope;
  approve();
  assert.equal(q().coupon, a.id);
  assert.equal(q().due, 990000);
  assert.equal(B.quote(d, shop, pack, t, "auto").discount, 0);
});
test("双价券可用于首购，活动价不足抵扣时不产生负价", () => {
  const { d, q, pay } = setup();
  const c = B.apply(d, { ...ticket, priceScope: "both" }, t);
  B.callback(d, c.flow, true, t);
  assert.equal(q().due, 1674950);
  pay();
  const a = B.apply(d, { ...ticket, priceScope: "renewal", amount: 1000000 }, t);
  B.callback(d, a.flow, true, t);
  assert.equal(q().coupon, null);
  assert.throws(() => B.apply(d, { ...ticket, priceScope: "unknown" }, t));
});
test("北京时间、分币精度", () => {
  assert.equal(B.time(t), "2026-12-16 10:00:00");
  assert.equal(B.fen("0.29"), 29);
  for (const x of ["-2", "1.009", "1e2", "", "NaN"]) assert.throws(() => B.fen(x));
});
test("无效申请不产生审批记录", () => {
  const { d } = setup(),
    n = d.coupons.length;
  for (const bad of [
    { amount: 0 },
    { amount: -1 },
    { amount: 1.9 },
    { amount: 2000000 },
    { pack: "x" },
    { shop: "123456789" },
    { end: t },
    { start: t + DAY },
  ])
    assert.throws(() => B.apply(d, { ...ticket, ...bad }, t));
  assert.equal(d.coupons.length, n);
});
test("申请和审批不产生订单，回调只生效一次", () => {
  const { d, c, q, approve } = setup(),
    n = d.orders.length;
  assert.equal(q().due, 2000000);
  assert.equal(B.couponState(c, t), "待审批");
  assert.equal(approve(), true);
  assert.equal(approve(), false);
  assert.equal(B.callback(d, c.flow, false, t), false);
  assert.equal(q().due, 1674950);
  assert.equal(d.orders.length, n);
});
test("驳回后迟到的通过回调无效", () => {
  const { d, c, approve, q } = setup();
  B.callback(d, c.flow, false, t, "不符合条件");
  assert.equal(approve(), false);
  assert.equal(c.reason, "不符合条件");
  assert.equal(q().discount, 0);
});
test("仅目标店铺、目标包及有效期内可用，含起不含止", () => {
  const { d, q, c, approve } = setup();
  approve();
  assert.equal(q(t - 1).coupon, null);
  assert.equal(q().coupon, c.id);
  assert.equal(q(t + DAY).coupon, null);
  assert.equal(B.quote(d, "100104", pack, t).discount, 0);
  assert.equal(B.quote(d, shop, "PKG103", t).discount, 0);
  assert.equal(B.quote(d, shop, pack, t, "gift").discount, 0);
  assert.equal(B.quote(d, shop, pack, t, "auto").discount, 0);
});
test("不覆盖可见条件，手动下架不能购买", () => {
  const { d, approve, pay } = setup();
  approve();
  const p = d.packs[0];
  p.scope = "指定店铺ID";
  p.ids = ["100102"];
  assert.throws(() => pay(), /不可见/);
  p.ids.push(shop);
  p.off = true;
  assert.throws(() => pay(), /下架/);
});
test("支付锁定单券，失败释放，可重新使用", () => {
  const { d, c, q, approve, pay } = setup();
  approve();
  const o = pay({ method: "微信支付" });
  assert.equal(q().coupon, null);
  assert.equal(B.couponState(c, t), "已锁定");
  assert.equal(B.settle(d, o.id, false, t), true);
  assert.equal(B.settle(d, o.id, true, t), false);
  assert.equal(q().coupon, c.id);
  assert.equal(pay().due, 1674950);
  assert.equal(c.used, d.orders[0].id);
  assert.equal(q().coupon, null);
});
test("失败释放时券过期不可复用", () => {
  const { d, c, approve, pay } = setup();
  approve();
  const o = pay({ method: "对公汇款" });
  B.settle(d, o.id, false, t + DAY);
  assert.equal(B.couponState(c, t + DAY), "已过期");
});
test("组合支付提交校验、第三方回调时可负余额，重复回调不重复扣款", () => {
  const { d, c, pay, approve } = setup();
  approve();
  const s = d.shops[0],
    args = { method: "组合支付", balance: 800000, channel: "支付宝" };
  s.balance = 799999;
  assert.throws(() => pay(args), /不足/);
  assert(!c.lock);
  s.balance = 800000;
  assert.throws(() => pay({ ...args, channel: "微信+支付宝" }));
  const o = pay(args);
  assert.equal(s.balance, 800000);
  assert.equal(o.due - o.balance, 874950);
  s.balance = 1;
  assert.equal(B.period(d, shop, pack), 0);
  assert(B.settle(d, o.id, true, t + 1));
  assert(!B.settle(d, o.id, true, t + 2));
  assert.equal(s.balance, -799999);
  assert.equal(c.used, o.id);
  assert.equal(B.period(d, shop, pack), t + 1 + 30 * DAY);
});
test("多券优先金额，平价优先临期，续购更低时保留券", () => {
  const { d, q, approve, pay } = setup();
  approve();
  const a = B.apply(d, { ...ticket, end: t + 1000 }, t);
  B.callback(d, a.flow, true, t);
  assert.equal(q().coupon, a.id);
  const o = pay();
  assert.equal(o.benefits.ad, 2000000);
  assert.equal(q().due, 1000000);
  assert.equal(q().benefits.ad, 1000000);
  assert.equal(q().coupon, null);
});
test("同包到期 24 小时边界与活动关闭", () => {
  const { d, pay, q } = setup(),
    o = pay();
  const a = d.packs[0].events[1];
  assert.equal(q(o.until + DAY).due, 1400000);
  assert.equal(q(o.until + DAY + 1).due, 2000000);
  a.closed = t;
  assert.equal(q(o.until).due, 2000000);
});
test("交易快照不随基础配置修改，支付后才开订阅", () => {
  const { d, pay } = setup();
  const o = pay({ method: "支付宝", auto: true });
  d.packs[0].rights.ad = 88;
  d.packs[0].days = 2;
  d.packs[0].price = 2;
  assert(!d.subs.some((s) => s.pack === pack));
  B.settle(d, o.id, true, t);
  assert.equal(o.benefits.ad, 2000000);
  assert.equal(o.days, 30);
  assert.equal(o.due, 2000000);
  assert(d.subs.some((s) => s.pack === pack));
});
test("赠送方扣款，接收方增加权益，赠送不用自用券", () => {
  const { d, c, pay, approve } = setup();
  approve();
  const target = "100102",
    s = d.shops[0],
    before = s.balance;
  const o = pay({ target, auto: true });
  assert.equal(o.due, 2000000);
  assert.equal(c.used, undefined);
  assert.equal(s.balance, before - o.due);
  assert.equal(B.period(d, shop, pack), 0);
  assert.equal(B.period(d, target, pack), t + 30 * DAY);
  assert.equal(d.subs[0].to, target);
});
test("同档合并与高档抢占，低档剩余不损失", () => {
  const { d } = setup();
  d.orders = [];
  const buy = (id, at) => B.order(d, { shop, pack: id, method: "店铺余额" }, at);
  buy(pack, t);
  buy("PKG103", t + 5 * DAY);
  buy(pack, t + 6 * DAY);
  const a = B.schedule(d, shop, "limit", t + 10 * DAY);
  assert.deepEqual(
    a.map((x) => [x.value, x.ms / DAY]),
    [
      [8000, 85],
      [5000, 55],
    ],
  );
  assert.equal(B.schedule(d, shop, "fast", t + 10 * DAY)[0].ms, 140 * DAY);
  assert.equal(B.schedule(d, shop, "limit", t + 96 * DAY)[0].ms, 54 * DAY);
});
test("已购低费率先消耗，档位和广告入账分别记录", () => {
  const { d, pay } = setup();
  pay();
  assert.equal(B.schedule(d, shop, "commission", t)[0].value, 10);
  assert.equal(B.schedule(d, shop, "commission", t + 6 * DAY)[0].value, 24);
  assert(Number.isInteger(d.orders[0].euro));
});
test("活动冲突与指定条件逐组计算，定时上架下架", () => {
  const { d } = setup(),
    p = d.packs[0];
  B.validate(d, p);
  p.events.push({ ...p.events[0] });
  assert.throws(() => B.validate(d, p), /重叠/);
  p.scope = "指定条件";
  p.groups = [
    { kind: "店铺标签", values: ["601"] },
    { op: "或", kind: "店铺类型", values: ["自发货店铺"] },
    { op: "非", kind: "店铺标签", values: ["602"] },
  ];
  assert(B.match(p, d.shops[0]));
  assert(!B.match(p, d.shops[1]));
  p.start = t;
  p.end = t + DAY;
  assert.equal(B.status(p, t - 1), "待上架");
  assert.equal(B.status(p, t), "已上架");
  assert.equal(B.status(p, t + DAY), "已下架");
});
test("手动续购顺延扣款，自动成功才增加累计", () => {
  const { d } = setup();
  const s = d.subs.find((s) => s.shop === shop),
    due = B.period(d, shop, s.pack);
  B.order(d, { shop, pack: s.pack, method: "店铺余额" }, t);
  assert.equal(s.count, 1);
  assert.throws(() => B.renew(d, s.id, due));
  B.renew(d, s.id, due + 30 * DAY);
  assert.equal(s.count, 2);
  assert.equal(s.total, 150000);
});
test("超授权或余额不足暂停且保留累计金额、关闭记录", () => {
  for (const why of ["授权", "不足"]) {
    const { d } = setup(),
      s = d.subs.find((s) => s.shop === shop);
    if (why === "授权") d.packs[1].events[0].closed = t;
    else d.shops[0].balance = 0;
    B.renew(d, s.id, B.period(d, shop, s.pack));
    assert(!s.enabled);
    assert(s.reason.includes(why));
    assert.equal(s.log.length, 1);
    assert.equal(s.total, 75000);
  }
});
