function createDemo(t, B = Benefits) {
  const { DAY, order, apply, callback, toggle } = B;
  const shops = ["云杉生活馆", "白帆家居", "山野优选", "橙湾百货"].map((name, i) => ({
    name,
    id: String(100101 + i),
    email: "demo" + (i + 1) + "@example.test",
    type: B.types[i],
    tags: [String(601 + i)],
    balance: 12000000,
    owner: ["林小二", "周小二"][i % 2],
    listed: 3200,
    fast: 86,
    protected: 128,
    gmv: 500000,
  }));
  const db = { version: 1, seq: 1000, offset: 0, shops, packs: [], orders: [], subs: [], coupons: [] };
  const event = (start, end, price, ad) => ({
    start: t + start * DAY,
    end: t + end * DAY,
    price: price * 100,
    ad: ad * 100,
  });
  function pack(name, desc, price, rights, events = [], days = 30) {
    let n = db.packs.length + 1;
    db.packs.push({
      id: "PKG10" + n,
      code: "VIP-00" + n,
      sort: n,
      variant: { 10: "group", 15: "special", 24: "standard" }[rights.commission],
      name,
      desc,
      price: price * 100,
      ref: price * 125,
      days,
      rights,
      events,
      scope: "全部商家",
      groups: [],
      ids: [],
      start: t - 80 * DAY,
      end: null,
      off: false,
    });
  }
  pack(
    "金牌 VIP 权益包",
    "提高店铺刊登额度，享快速审核与推广补贴。",
    20000,
    {
      limit: 5000,
      fast: true,
      protect: true,
      ad: 2000000,
      commission: 24,
      quota: true,
      affiliate: true,
    },
    [event(-10, 12, 10000, 10000), event(18, 50, 14000, 14000)],
  );
  pack(
    "集运仓成长包",
    "拓展站外流量，提升新品曝光与成交机会。",
    1500,
    { ad: 60000, commission: 10, quota: true, group: true, ship: true, tags: ["815"] },
    [event(-45, 40, 750, 50)],
  );
  pack(
    "店铺刊登进阶包",
    "增加商品容量，缩短新品审核等待时间。",
    5000,
    { limit: 8000, fast: true, protect: true },
    [event(6, 66, 3500, 0)],
    90,
  );
  pack("海外仓推广包", "为海外仓店铺提供站外资源。", 1000, {
    overseas: true,
    affiliate: true,
    commission: 10,
  });
  Object.assign(db.packs[3], {
    variant: "overseas",
    scope: "指定条件",
    groups: [{ kind: "店铺类型", values: ["海外仓店铺"], op: "且" }],
  });
  pack("大促提报包", "提升活动提报额度。", 600, { quota: true, affiliate: true });
  Object.assign(db.packs[4], {
    start: t + 2 * DAY,
    end: t + 15 * DAY,
    scope: "指定店铺ID",
    ids: ["100101", "100102"],
  });
  pack("快速审核包", "优先进入快速审核通道。", 300, { fast: true });
  db.packs[5].off = true;
  const buy = (i, j, d, target = i, auto = false, method = "店铺余额") =>
    order(
      db,
      { shop: shops[i].id, target: shops[target].id, pack: db.packs[j].id, method, auto },
      t - d * DAY,
    );
  buy(0, 1, 55, 0, true);
  B.renew(db, db.subs[0].id, t - 25 * DAY);
  buy(0, 2, 18, 1);
  buy(1, 2, 14, 0, true);
  toggle(db, db.subs[0], false, t - 9 * DAY, "商家主动关闭", "白帆家居");
  buy(2, 3, 7, 2, true);
  let fail = buy(0, 0, 3, 0, false, "支付宝");
  B.settle(db, fail.id, false, t - 3 * DAY + 1000);
  buy(1, 0, 1, 1, false, "微信支付");
  function ticket(i, j, amount, start, end, approved) {
    let c = apply(
      db,
      {
        shop: shops[i].id,
        pack: db.packs[j].id,
        amount: amount * 100,
        start: t + start * DAY,
        end: t + end * DAY,
      },
      t - 20 * DAY,
    );
    if (approved != null) callback(db, c.flow, approved, t - 19 * DAY, approved ? "" : "请核对申请额度");
  }
  ticket(2, 3, 200, -10, -1, true);
  ticket(1, 1, 300, -7, 7, false);
  ticket(0, 2, 500, 2, 15, true);
  ticket(1, 0, 1200, -3, 15, true);
  ticket(0, 0, 2000, -1, 7);
  return db;
}
if (typeof module !== "undefined") module.exports = createDemo;
