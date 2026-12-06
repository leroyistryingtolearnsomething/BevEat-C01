// Fake in-memory database for the Stars tests (Leslie, CB69-76..84), no Supabase needed.
// Dates are worked out from today, so the tests pass on any day. Call install() BEFORE requiring ../../server.
const N = require("../../leslie/services/nutrition");
const S = require("../../leslie/services/stars");

const today = N.sgToday();
// the last three school days before today, oldest first
const d1 = S.prevSchoolDay(today);
const d2 = S.prevSchoolDay(d1);
const d3 = S.prevSchoolDay(d2);

// dishes, with the facts migration 009 adds (veg) and the live is_fried / sugar_g
const DISH = {
  chickenRice: { itemId: 1, name: "Steamed Chicken Rice", veg: ["cucumber"], isFried: false, isLowSugar: false, sugarG: "3.0", isDrink: false },
  meeGoreng: { itemId: 5, name: "Mee Goreng", veg: ["cabbage", "tomato"], isFried: true, isLowSugar: false, sugarG: "9.0", isDrink: false },
  grilled: { itemId: 29, name: "Grilled Chicken with Mashed Potato", veg: ["potato", "broccoli", "carrot"], isFried: false, isLowSugar: false, sugarG: "4.0", isDrink: false },
  fishball: { itemId: 15, name: "Fishball Noodle Soup", veg: ["greens"], isFried: false, isLowSugar: false, sugarG: "3.0", isDrink: false },
  meeSoto: { itemId: 16, name: "Mee Soto", veg: ["beansprouts"], isFried: false, isLowSugar: false, sugarG: "4.0", isDrink: false },
  thosai: { itemId: 20, name: "Plain Thosai with Dhal", veg: ["onion", "tomato"], isFried: false, isLowSugar: false, sugarG: "2.0", isDrink: false },
  nuggets: { itemId: 28, name: "Chicken Nuggets & Fries", veg: ["potato"], isFried: true, isLowSugar: false, sugarG: "2.0", isDrink: false },
  soya: { itemId: 22, name: "Soya Bean Milk", veg: [], isFried: false, isLowSugar: false, sugarG: "14.0", isDrink: true },
  milo: { itemId: 10, name: "Milo Ice", veg: [], isFried: false, isLowSugar: false, sugarG: "26.0", isDrink: true },
};
const STALL = { 1: "Lim's Chicken Rice", 2: "Mariam Nasi Lemak", 3: "Kumar's Prata Corner", 4: "Wong's Drinks & Desserts", 5: "Hakim's Western Grill" };
const order = (orderId, day, stallId, items) => ({ orderId, day, stallId, stallName: STALL[stallId], items });
const ETHAN = 3; // parent 1
const AISYAH = 5; // parent 1, no orders
const CHLOE = 4; // parent 2
const kids = {
  [ETHAN]: { parent_id: 1, display_name: "Ethan", daily_limit: "6.00", birthday: null },
  [AISYAH]: { parent_id: 1, display_name: "Aisyah", daily_limit: "5.00", birthday: null },
  [CHLOE]: { parent_id: 2, display_name: "Chloe", daily_limit: "5.00", birthday: null },
};
const dbOrders = [
  { ...order(101, d3, 1, [DISH.chickenRice]), child: ETHAN, status: "collected", total: 3.5 },
  { ...order(102, d3, 4, [DISH.soya]), child: ETHAN, status: "collected", total: 1.5 },
  { ...order(103, d2, 5, [DISH.grilled]), child: ETHAN, status: "collected", total: 5.8 },
  { ...order(104, d1, 2, [DISH.meeGoreng]), child: ETHAN, status: "collected", total: 3.5 },
  { ...order(105, today, 1, [DISH.fishball]), child: ETHAN, status: "collected", total: 3.5 },
  { ...order(106, today, 5, [DISH.nuggets]), child: ETHAN, status: "ready", total: 2 }, // not collected yet: no stars
];
let starRules = {}; // child_id -> row
let events = [];
let nextEvent = 1;
let items = []; // { child_id, item_key, equipped }
let treats = [];
let nextTreat = 1;
let requests = [];
let nextRequest = 1;
const sqlLog = [];

const balanceOf = (id) => events.filter((e) => e.child_id === id).reduce((n, e) => n + e.amount, 0);
const dup = () => Object.assign(new Error("duplicate key"), { code: "23505" });

async function fakeQuery(sql, params = []) {
  const flat = sql.replace(/\s+/g, " ");
  sqlLog.push(flat);
  const [p1, p2, p3, p4, p5, p6, p7] = params;
  if (/^(BEGIN|COMMIT|ROLLBACK)$/.test(flat.trim())) return { rows: [] };
  if (flat.includes("FROM child_profiles WHERE child_id = $1 AND parent_id = $2"))
    return { rows: kids[p1]?.parent_id === p2 ? [{ child_id: p1 }] : [] };
  if (flat.includes("FROM child_profiles WHERE child_id = $1 FOR UPDATE")) return { rows: [{}] };
  if (flat.includes("FROM child_day_limits")) return { rows: [] };

  // kid + rules
  if (flat.includes("LEFT JOIN child_star_rules r") && !flat.includes("FOR UPDATE OF q")) {
    const k = kids[p1];
    if (!k) return { rows: [] };
    const r = starRules[p1];
    return { rows: [{ child_id: p1, ...k, has_rules: r ? p1 : null, ...(r || {}) }] };
  }
  if (flat.includes("INSERT INTO child_star_rules")) {
    starRules[p1] = {
      stars_on: p2, healthy_picks: p3, new_veg: p4, under_limit: p5, cosmetics: p6, real_treats: p7, share_meal: params[7],
      weekly_cap: params[8], quests: params[9], quests_next: params[10], quests_from: params[11],
      birthday_treat_on: params[12], birthday_treat_limit: String(params[13]), weekly_spend_cap: params[14],
    };
    return { rows: [] };
  }
  if (flat.includes("UPDATE child_profiles SET birthday")) { kids[p1].birthday = p2; return { rows: [] }; }

  // orders
  if (flat.includes("o.status = 'collected'"))
    return { rows: dbOrders.filter((o) => o.child === p1 && o.status === "collected").map((o) => ({ order_id: o.orderId, stall_id: o.stallId, stall_name: o.stallName, day: o.day, items: o.items })) };
  if (flat.includes("SUM(total_amount) AS spent")) {
    const byDay = {};
    for (const o of dbOrders.filter((x) => x.child === p1 && x.status !== "cancelled")) byDay[o.day] = (byDay[o.day] || 0) + o.total;
    return { rows: Object.entries(byDay).map(([day, spent]) => ({ day, spent: String(spent) })) };
  }

  // ledger
  if (flat.includes("SELECT event_id, amount, kind, label, ref") && flat.includes("WHERE child_id = $1"))
    return { rows: events.filter((e) => e.child_id === p1).map((e) => ({ ...e })) };
  if (flat.includes("INSERT INTO star_events (child_id, amount, kind, label, ref, day)")) {
    const added = [];
    p2.forEach((amount, i) => {
      if (events.some((e) => e.child_id === p1 && e.ref === p5[i])) return;
      const e = { event_id: nextEvent++, child_id: p1, amount, kind: p3[i], label: p4[i], ref: p5[i], day: p6[i], created_at: new Date() };
      events.push(e);
      added.push({ ...e });
    });
    return { rows: added };
  }
  if (flat.includes("INSERT INTO star_events (child_id, amount, kind, label, ref) VALUES")) {
    if (events.some((e) => e.child_id === p1 && e.ref === p5)) throw dup();
    events.push({ event_id: nextEvent++, child_id: p1, amount: p2, kind: p3, label: p4, ref: p5, day: today, created_at: new Date() });
    return { rows: [] };
  }
  if (flat.includes("AS balance FROM star_events")) return { rows: [{ balance: balanceOf(p1) }] };
  if (flat.includes("AS spent_week FROM star_events"))
    return { rows: [{ spent_week: -events.filter((e) => e.child_id === p1 && e.amount < 0 && e.day >= p2).reduce((n, e) => n + e.amount, 0) }] };
  if (flat.includes("ref LIKE 'stickers-%'")) return { rows: [{ n: events.filter((e) => e.child_id === p1 && e.ref.startsWith("stickers-")).length }] };
  if (flat.includes("COUNT(*)::int AS n FROM star_events WHERE child_id = $1 AND kind = 'share'"))
    return { rows: [{ n: events.filter((e) => e.child_id === p1 && e.kind === "share").length }] };
  if (flat.includes("-SUM(amount)")) return { rows: [{ stars: -events.filter((e) => e.kind === "share").reduce((n, e) => n + e.amount, 0) }] };

  // wardrobe
  if (flat.includes("item_key LIKE 'sticker-%'")) return { rows: items.filter((i) => i.child_id === p1 && i.item_key.startsWith("sticker-")) };
  if (flat.includes("SELECT item_key, equipped FROM child_star_items")) return { rows: items.filter((i) => i.child_id === p1).map((i) => ({ ...i })) };
  if (flat.includes("INSERT INTO child_star_items (child_id, item_key, equipped)")) {
    for (const k of p2) if (!items.some((i) => i.child_id === p1 && i.item_key === k)) items.push({ child_id: p1, item_key: k, equipped: true });
    return { rows: [] };
  }
  if (flat.includes("INSERT INTO child_star_items (child_id, item_key) VALUES")) {
    if (items.some((i) => i.child_id === p1 && i.item_key === p2)) return { rows: [], rowCount: 0 };
    items.push({ child_id: p1, item_key: p2, equipped: false });
    return { rows: [{ item_key: p2 }], rowCount: 1 };
  }
  if (flat.includes("UPDATE child_star_items SET equipped")) {
    for (const i of items) if (i.child_id === p1 && p3.includes(i.item_key)) i.equipped = i.item_key === p2;
    return { rows: [] };
  }

  // treats
  if (flat.includes("FROM star_treats WHERE child_id = $1 AND treat_id = $2"))
    return { rows: treats.filter((t) => t.child_id === p1 && t.treat_id === p2 && t.active) };
  if (flat.includes("FROM star_treats WHERE child_id = $1 AND active")) return { rows: treats.filter((t) => t.child_id === p1 && t.active) };
  if (flat.includes("INSERT INTO star_treats")) {
    const t = { treat_id: nextTreat++, child_id: p1, name: p2, emoji: p3, cost: p4, active: true };
    treats.push(t);
    return { rows: [{ ...t }] };
  }
  if (flat.includes("UPDATE star_treats SET active = false")) {
    const t = treats.find((x) => x.child_id === p1 && x.treat_id === p2 && x.active);
    if (t) t.active = false;
    return { rows: [], rowCount: t ? 1 : 0 };
  }

  // treat requests
  const reqRow = (q) => ({ ...q, child_name: kids[q.child_id].display_name });
  if (flat.includes("INSERT INTO star_treat_requests")) {
    const clash = requests.some((q) => q.child_id === p1 && (
      (p2 !== null && q.treat_id === p2 && q.status === "pending") || (p6 !== null && q.birthday_year === p6 && q.status !== "denied")));
    if (clash) throw dup();
    const q = { request_id: nextRequest++, child_id: p1, treat_id: p2, name: p3, emoji: p4, cost: p5, birthday_year: p6, price: p7, status: "pending", created_at: new Date(), decided_at: null };
    requests.push(q);
    return { rows: [{ ...q }] };
  }
  if (flat.includes("FOR UPDATE OF q"))
    return { rows: requests.filter((q) => q.request_id === p1 && kids[q.child_id].parent_id === p2)
      .map((q) => ({ ...q, weekly_spend_cap: starRules[q.child_id]?.weekly_spend_cap ?? null })) };
  if (flat.includes("UPDATE star_treat_requests SET status")) {
    const q = requests.find((x) => x.request_id === p1);
    Object.assign(q, { status: p2, decided_at: new Date() });
    return { rows: [{ ...q }] };
  }
  if (flat.includes("FROM star_treat_requests q") && flat.includes("WHERE q.child_id = $1"))
    return { rows: requests.filter((q) => q.child_id === p1).reverse().map(reqRow) };
  if (flat.includes("FROM star_treat_requests q") && flat.includes("c.parent_id = $1"))
    return { rows: requests.filter((q) => kids[q.child_id].parent_id === p1 && q.status === "pending").reverse().map(reqRow) };
  if (flat.includes("c.birthday IS NOT NULL"))
    return { rows: Object.entries(kids).filter(([, k]) => k.parent_id === p1 && k.birthday).map(([id, k]) => ({ child_id: Number(id), display_name: k.display_name, birthday: k.birthday })) };

  throw new Error(`fake db: unexpected query: ${flat.slice(0, 120)}`);
}

function install() {
  const dbPath = require.resolve("../../config/db");
  const fakePool = { query: fakeQuery, connect: async () => ({ query: fakeQuery, release() {} }) };
  require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: fakePool };
}

module.exports = { install, today, d1, d2, d3, DISH, STALL, order, ETHAN, AISYAH, CHLOE, kids, dbOrders, events, sqlLog };

