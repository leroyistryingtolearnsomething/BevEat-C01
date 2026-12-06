// Stars rewards maths (Leslie, CB69-76..84, Figma section 41:13 without the minigames).
// No database here, so it is easy to test: the model reads orders and the star ledger, this file
// works out what a kid has earned, and the model saves it. Every award has a ref so it only
// ever happens once, however often the Stars page is opened.

const { sgToday, addDays, mondayOf } = require("./nutrition");

// ---------- what earns stars ----------

const HEALTHY_PICK = 10; // a non-drink dish with veg in it that isn't fried
const LOW_SUGAR_DRINK = 5; // a drink under the "sugary" line
const SUGARY_G = 15; // same line as Mum's "No sugary drinks" rule (raghav/services/dishSafety)
const NEW_STAMP = 5; // first time a vegetable shows up in the kid's food
const PASSPORT_ROW = 20; // every row of 6 stamps filled
const STREAK_DAY = 3; // each school day that keeps a healthy streak going (day 2 onwards)
const BUDGET_DAY = 5; // a finished school day with money left under the limit

// The 12 Veggie Passport stamps, in two rows of 6 (menu_items.veg uses these keys)
const VEG = [
  { key: "cucumber", name: "Cucumber", emoji: "🥒" },
  { key: "tomato", name: "Tomato", emoji: "🍅" },
  { key: "carrot", name: "Carrot", emoji: "🥕" },
  { key: "greens", name: "Chye sim", emoji: "🥬" },
  { key: "beansprouts", name: "Bean sprouts", emoji: "🌱" },
  { key: "onion", name: "Onion", emoji: "🧅" },
  { key: "cabbage", name: "Cabbage", emoji: "🥗" },
  { key: "potato", name: "Potato", emoji: "🥔" },
  { key: "peas", name: "Peas", emoji: "🫛" },
  { key: "corn", name: "Corn", emoji: "🌽" },
  { key: "broccoli", name: "Broccoli", emoji: "🥦" },
  { key: "lettuce", name: "Lettuce", emoji: "🥗" },
];
const ROW = 6;

// Daily quests a parent can pick from (CB69-83). They talk about kinds of food, never a dish,
// so a quest can never push a kid towards something they're allergic to.
const QUESTS = [
  { key: "eat_veg", title: "Eat something with veg", hint: "Pick a dish with vegetables in it", stars: 10, icon: "🥦" },
  { key: "no_sugary", title: "Skip the sweet drink", hint: "No sugary drinks today", stars: 5, icon: "💧" },
  { key: "not_fried", title: "Pick something not fried", hint: "Steamed, soup or grilled counts", stars: 5, icon: "🍲" },
  { key: "new_stall", title: "Try a new stall", hint: "Order from a stall you've never tried", stars: 10, icon: "🧭" },
  { key: "two_veg", title: "Eat 2 different veg", hint: "Two kinds of vegetables today", stars: 15, icon: "🥕" },
];
const DEFAULT_QUESTS = ["eat_veg", "no_sugary", "not_fried"];
const MAX_QUESTS = 3;

// Weekly quests (Figma S4 "This week's quests"), always on
const WEEKLY = [
  { key: "stall_explorer", title: "Stall Explorer", hint: "Order from 3 different stalls", goal: 3, stars: 20, icon: "🗺️" },
  { key: "budget_boss", title: "Budget Boss", hint: "Stay under your daily limit 3 days", goal: 3, stars: 25, icon: "💰" },
  { key: "veg_week", title: "Veggie Week", hint: "Eat veg on 3 different days", goal: 3, stars: 15, icon: "🥗" },
];

// Levels go up with every star EARNED (spending never takes a level away)
const LEVELS = [
  { at: 0, name: "Little Bao" },
  { at: 20, name: "Snack Scout" },
  { at: 50, name: "Lunch Buddy" },
  { at: 90, name: "Star Chef" },
  { at: 156, name: "Super Chef" },
  { at: 240, name: "Hawker Hero" },
  { at: 340, name: "Food Explorer" },
  { at: 460, name: "Bao Legend" },
];

// ---------- what stars buy ----------

// Bao's outfits (CB69-77). slot = where it goes on Bao. Free ones come with every kid.
// needs: "level:5" = unlocked by reaching that level, "passport" = first Veggie Passport row filled.
const SHOP = [
  { key: "scarf", name: "Mint scarf", slot: "neck", cost: 0, emoji: "🧣" },
  { key: "shades", name: "Cool shades", slot: "face", cost: 40, emoji: "🕶️" },
  { key: "chef", name: "Chef hat", slot: "hat", cost: 50, emoji: "👨‍🍳" },
  { key: "crown", name: "Gold crown", slot: "hat", cost: 80, emoji: "👑" },
  { key: "cape", name: "Hawker Hero cape", slot: "neck", cost: 60, emoji: "🦸", deal: true },
  { key: "kopi", name: "Pet: Kopi cat", slot: "pet", cost: 120, emoji: "🐱" },
  { key: "superchef", name: "Super Chef hat", slot: "hat", cost: 0, emoji: "🌟", needs: "level:5" },
  { key: "golden", name: "Golden Bao", slot: "skin", cost: 50, emoji: "✨", needs: "passport" },
];
const SLOTS = ["hat", "face", "neck", "pet", "skin"];
const FREE_ITEMS = SHOP.filter((i) => i.cost === 0 && !i.needs).map((i) => i.key);

const STICKER_PACK = { key: "stickers", name: "Mystery sticker pack", cost: 25 };
const STICKERS = [
  { key: "sticker-satay", name: "Satay", emoji: "🍢" },
  { key: "sticker-kaya", name: "Kaya toast", emoji: "🍞" },
  { key: "sticker-chilli", name: "Chilli padi", emoji: "🌶️" },
  { key: "sticker-durian", name: "Durian", emoji: "🍈" },
  { key: "sticker-teh", name: "Teh tarik", emoji: "🍵" },
  { key: "sticker-dumpling", name: "Dumpling", emoji: "🥟" },
  { key: "sticker-prawn", name: "Prawn cracker", emoji: "🦐" },
  { key: "sticker-mango", name: "Mango", emoji: "🥭" },
];

const SHARE_STEP = 20; // a kid gives 20 stars at a time
const MEAL_STARS = 200; // 200 stars from kids = 1 hawker meal for a student who needs one

// Treat ideas a parent can add in one tap ("+ Add your own treat" is free text)
const TREAT_IDEAS = [
  { name: "Pick tonight's dinner", emoji: "🍽️", cost: 100 },
  { name: "+15 min screen time", emoji: "📱", cost: 90 },
  { name: "Ice cream on Friday", emoji: "🍦", cost: 150 },
  { name: "Weekend park trip", emoji: "🎡", cost: 300 },
];

// Birthday treats (CB69-80): picked within Mum's dollar limit, cost no stars
const BIRTHDAY_TREATS = [
  { key: "ice-cream", name: "Ice cream cone", emoji: "🍦", price: 2 },
  { key: "ice-kacang", name: "Ice Kacang", emoji: "🍧", price: 3 },
  { key: "cake", name: "Slice of birthday cake", emoji: "🍰", price: 4 },
  { key: "fav-meal", name: "Favourite meal + drink", emoji: "🍱", price: 5 },
  { key: "big-treat", name: "Big birthday lunch", emoji: "🎉", price: 8 },
];
const BIRTHDAY_DAYS = 7; // the voucher lasts a week from the birthday

// ---------- small helpers ----------

const isSchoolDay = (date) => ![0, 6].includes(new Date(`${date}T00:00:00Z`).getUTCDay());
// the school day before this one (Mon -> Fri)
function prevSchoolDay(date) {
  let d = addDays(date, -1);
  while (!isSchoolDay(d)) d = addDays(d, -1);
  return d;
}

const num = (v) => (v === null || v === undefined ? null : Number(v));
const isDrink = (item) => item.isDrink === true;
const isSugary = (item) => !item.isLowSugar && num(item.sugarG) !== null && num(item.sugarG) >= SUGARY_G;
const isHealthyPick = (item) => !isDrink(item) && !item.isFried && (item.veg || []).length > 0;
const isLowSugarDrink = (item) => isDrink(item) && !isSugary(item);

// Default rules (no child_star_rules row yet)
const DEFAULT_RULES = {
  starsOn: true, healthyPicks: true, newVeg: true, underLimit: true,
  cosmetics: true, realTreats: true, shareMeal: true, weeklyCap: 300,
  quests: [], questsNext: null, questsFrom: null,
  birthdayTreatOn: true, birthdayTreatLimit: 5,
  weeklySpendCap: null, // most stars the kid can spend Mon-Sun (CB69-81); null = no limit
};

// Which quests count on a date: Mum's new picks start on questsFrom, none picked = the defaults
function questsOn(rules, date) {
  const picked = rules.questsFrom && rules.questsNext && date >= rules.questsFrom ? rules.questsNext : rules.quests;
  const keys = (picked && picked.length ? picked : DEFAULT_QUESTS).filter((k) => QUESTS.some((q) => q.key === k));
  return keys.map((k) => QUESTS.find((q) => q.key === k));
}

// Mum's quest picks: up to 3 known keys, no repeats. Returns { quests } or { error }
function cleanQuests(list) {
  if (!Array.isArray(list)) return { error: "quests must be a list" };
  const keys = [...new Set(list)];
  if (keys.length > MAX_QUESTS) return { error: `Pick up to ${MAX_QUESTS} quests` };
  const bad = keys.find((k) => !QUESTS.some((q) => q.key === k));
  if (bad !== undefined) return { error: `Unknown quest: ${bad}` };
  return { quests: keys };
}

function levelFor(earned) {
  let i = 0;
  while (i + 1 < LEVELS.length && earned >= LEVELS[i + 1].at) i++;
  const next = LEVELS[i + 1];
  return {
    level: i + 1,
    name: LEVELS[i].name,
    nextAt: next ? next.at : null,
    toNext: next ? next.at - earned : 0,
    // how far through this level, 0..1, for the bar on My Stars
    progress: next ? (earned - LEVELS[i].at) / (next.at - LEVELS[i].at) : 1,
  };
}

// ---------- reading what the kid ate ----------

// orders = collected orders, any order (model rows mapped to { orderId, day, stallId, stallName, items })
// Returns per-day facts used by quests, streaks and the passport.
function dayFacts(orders) {
  const days = new Map();
  for (const o of [...orders].sort(byOrder)) {
    if (!days.has(o.day)) days.set(o.day, { day: o.day, orders: [], veg: new Set(), healthy: false, sugary: false, notFried: false, stalls: new Set() });
    const d = days.get(o.day);
    d.orders.push(o);
    d.stalls.add(o.stallId);
    for (const it of o.items) {
      for (const v of it.veg || []) d.veg.add(v);
      if (isHealthyPick(it)) d.healthy = true;
      if (isDrink(it) && isSugary(it)) d.sugary = true;
      if (!isDrink(it) && !it.isFried) d.notFried = true;
    }
  }
  return days;
}
const byOrder = (a, b) => (a.day === b.day ? a.orderId - b.orderId : a.day < b.day ? -1 : 1);

// First day each vegetable and each stall showed up
function firstSeen(orders) {
  const veg = new Map();
  const stalls = new Map();
  for (const o of [...orders].sort(byOrder)) {
    if (!stalls.has(o.stallId)) stalls.set(o.stallId, { day: o.day, name: o.stallName });
    for (const it of o.items) for (const v of it.veg || []) if (!veg.has(v)) veg.set(v, o.day);
  }
  return { veg, stalls };
}

// ---------- working out the awards ----------

// What a collected meal earns, item by item (CB69-76: veg dish = good, low-sugar drink = ok, fried = 0)
function mealStars(order) {
  let stars = 0;
  const reasons = [];
  for (const it of order.items) {
    if (isHealthyPick(it)) { stars += HEALTHY_PICK; reasons.push(`${it.name}: healthy pick`); }
    else if (isLowSugarDrink(it)) { stars += LOW_SUGAR_DRINK; reasons.push(`${it.name}: low sugar`); }
  }
  return { stars, reasons };
}

// All the awards a kid has earned, oldest first: [{ ref, kind, amount, label, day }].
// The caller drops the refs already saved and runs capWeekly() over the rest.
//   orders:   collected orders (see dayFacts)
//   spend:    [{ day, spent, limit }] for days with orders (for budget days)
//   rules:    the kid's star rules (DEFAULT_RULES shape)
//   today:    "YYYY-MM-DD" Singapore
function allAwards({ orders, spend = [], rules, today = sgToday() }) {
  if (!rules.starsOn) return [];
  const out = [];
  const add = (ref, kind, amount, label, day) => out.push({ ref, kind, amount, label, day });

  // 1. meals
  for (const o of [...orders].sort(byOrder)) {
    const { stars, reasons } = mealStars(o);
    const dish = o.items.map((i) => i.name).join(", ");
    if (!rules.healthyPicks) add(`meal-${o.orderId}`, "meal", 0, `${dish} (healthy picks are off)`, o.day);
    else add(`meal-${o.orderId}`, "meal", stars, stars ? `${dish}: ${reasons.length > 1 ? "healthy picks" : reasons[0].split(": ")[1]}` : `${dish}: no stars this time`, o.day);
  }

  // 2. Veggie Passport stamps + full rows
  const seen = firstSeen(orders);
  const stampDays = [];
  for (const v of VEG) {
    const day = seen.veg.get(v.key);
    if (!day) continue;
    stampDays.push(day);
    add(`stamp-${v.key}`, "stamp", rules.newVeg ? NEW_STAMP : 0, `New Veggie Passport stamp: ${v.name}`, day);
  }
  for (let r = 0; r < VEG.length / ROW; r++) {
    const row = VEG.slice(r * ROW, (r + 1) * ROW).map((v) => seen.veg.get(v.key));
    if (row.every(Boolean)) {
      const day = row.sort().at(-1);
      add(`passport-row-${r + 1}`, "stamp", rules.newVeg ? PASSPORT_ROW : 0, `Veggie Passport row ${r + 1} filled!`, day);
    }
  }

  // 3. healthy streaks (school days in a row with a healthy pick)
  const facts = dayFacts(orders);
  for (const d of facts.values()) {
    if (!d.healthy) continue;
    const n = streakEndingOn(facts, d.day);
    if (n >= 2) add(`streak-${d.day}`, "streak", rules.healthyPicks ? STREAK_DAY : 0, `Healthy streak: day ${n}`, d.day);
  }

  // 4. budget days: only once the day is over, so later orders can't undo it
  for (const s of spend) {
    if (s.day >= today || !isSchoolDay(s.day)) continue;
    if (Number(s.spent) < Number(s.limit))
      add(`budget-${s.day}`, "budget", rules.underLimit ? BUDGET_DAY : 0, `Under your $${Number(s.limit).toFixed(2)} limit`, s.day);
  }

  // 5. daily quests, checked on every day the kid ate
  const ever = new Set();
  for (const d of facts.values()) {
    for (const q of questsOn(rules, d.day))
      if (questDone(q.key, d, ever)) add(`quest-${q.key}-${d.day}`, "quest", q.stars, `Quest done: ${q.title}`, d.day);
    d.stalls.forEach((s) => ever.add(s));
  }

  // 6. weekly quests, awarded as soon as the goal is hit
  for (const w of weeklyProgressAll(facts, spend, today)) {
    if (w.done) add(`week-${w.key}-${w.week}`, "quest", w.stars, `Weekly quest done: ${w.title}`, w.doneDay);
  }

  return out.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0));
}

// earlierStalls = stalls ordered from before this day (for "Try a new stall")
function questDone(key, d, earlierStalls) {
  switch (key) {
    case "eat_veg": return d.veg.size > 0 && [...d.orders].some((o) => o.items.some((i) => !isDrink(i) && (i.veg || []).length));
    case "no_sugary": return !d.sugary;
    case "not_fried": return d.notFried;
    case "new_stall": return [...d.stalls].some((s) => !earlierStalls.has(s));
    case "two_veg": return d.veg.size >= 2;
    default: return false;
  }
}

function streakEndingOn(facts, day) {
  let n = 0;
  let d = day;
  while (facts.get(d)?.healthy) { n++; d = prevSchoolDay(d); }
  return n;
}

// Weekly quest progress for every week the kid ate in, plus the current week
function weeklyProgressAll(facts, spend, today) {
  const weeks = new Set([...facts.keys()].map(mondayOf));
  weeks.add(mondayOf(today));
  return [...weeks].flatMap((week) => weeklyProgress(facts, spend, week, today));
}

function weeklyProgress(facts, spend, week, today) {
  const days = [...facts.values()].filter((d) => mondayOf(d.day) === week).sort((a, b) => (a.day < b.day ? -1 : 1));
  const budgetDays = spend
    .filter((s) => mondayOf(s.day) === week && s.day < today && isSchoolDay(s.day) && Number(s.spent) < Number(s.limit))
    .map((s) => s.day).sort();
  return WEEKLY.map((w) => {
    let count = 0;
    let doneDay = null;
    if (w.key === "stall_explorer") {
      const stalls = new Set();
      for (const d of days) { d.stalls.forEach((s) => stalls.add(s)); if (!doneDay && stalls.size >= w.goal) doneDay = d.day; }
      count = stalls.size;
    } else if (w.key === "budget_boss") {
      count = budgetDays.length;
      if (count >= w.goal) doneDay = budgetDays[w.goal - 1];
    } else {
      const vegDays = days.filter((d) => d.veg.size > 0);
      count = vegDays.length;
      if (count >= w.goal) doneDay = vegDays[w.goal - 1].day;
    }
    return { ...w, week, count: Math.min(count, w.goal), done: count >= w.goal, doneDay };
  });
}

// Mum's weekly cap (Figma P1 "Weekly star cap: most stars he can earn a week").
// newAwards = awards not saved yet; earnedByWeek = { "2026-11-30": 120 } from saved events.
// Awards past the cap are kept with amount 0, so they're not looked at again.
function capWeekly(newAwards, earnedByWeek, cap) {
  const sums = { ...earnedByWeek };
  return newAwards.map((a) => {
    if (a.amount <= 0) return a;
    const week = mondayOf(a.day);
    const room = Math.max(0, cap - (sums[week] || 0));
    const amount = Math.min(a.amount, room);
    sums[week] = (sums[week] || 0) + amount;
    if (amount === a.amount) return a;
    return { ...a, amount, label: amount ? `${a.label} (weekly cap)` : `${a.label} (weekly cap reached)` };
  });
}

// ---------- summing the ledger ----------

// events = saved star_events rows ({ amount, kind, day })
function totals(events, today = sgToday()) {
  let balance = 0;
  let earned = 0;
  let earnedThisWeek = 0;
  let spentThisWeek = 0;
  const week = mondayOf(today);
  const byWeek = {};
  for (const e of events) {
    const n = Number(e.amount);
    balance += n;
    if (n < 0 && mondayOf(e.day) === week) spentThisWeek -= n;
    if (n > 0) {
      earned += n;
      const w = mondayOf(e.day);
      byWeek[w] = (byWeek[w] || 0) + n;
      if (w === week) earnedThisWeek += n;
    }
  }
  return { balance: Math.max(0, balance), earned, earnedThisWeek, spentThisWeek, byWeek };
}

// Current healthy streak (today or the last school day counts as still going)
function currentStreak(orders, today = sgToday()) {
  const facts = dayFacts(orders);
  if (facts.get(today)?.healthy) return streakEndingOn(facts, today);
  return streakEndingOn(facts, prevSchoolDay(today));
}

// Today's quests with done / not done (kid's My Stars and the parent's progress page)
function todaysQuests(orders, rules, today = sgToday()) {
  const facts = dayFacts(orders);
  const earlier = new Set();
  for (const d of facts.values()) if (d.day < today) d.stalls.forEach((s) => earlier.add(s));
  const d = facts.get(today);
  return questsOn(rules, today).map((q) => ({
    key: q.key, title: q.title, hint: q.hint, stars: q.stars, icon: q.icon,
    // "Skip the sweet drink" only counts once something has been eaten today
    done: !!d && questDone(q.key, d, earlier),
  }));
}

function thisWeeksQuests(orders, spend, today = sgToday()) {
  return weeklyProgress(dayFacts(orders), spend, mondayOf(today), today).map(({ key, title, hint, goal, stars, icon, count, done }) => ({
    key, title, hint, goal, stars, icon, count, done,
  }));
}

function passport(orders) {
  const seen = firstSeen(orders);
  const veg = VEG.map((v) => ({ ...v, got: seen.veg.has(v.key), day: seen.veg.get(v.key) || null }));
  return {
    veg,
    got: veg.filter((v) => v.got).length,
    total: VEG.length,
    rowsDone: [0, 1].filter((r) => veg.slice(r * ROW, (r + 1) * ROW).every((v) => v.got)).length,
    stalls: [...seen.stalls.entries()].map(([id, s]) => ({ id, name: s.name, day: s.day })),
  };
}

// Badges on Bao's Room (the minigame badges are left out)
function badges({ orders, spend, today = sgToday() }) {
  const pp = passport(orders);
  const facts = dayFacts(orders);
  let best = 0;
  for (const d of facts.values()) if (d.healthy) best = Math.max(best, streakEndingOn(facts, d.day));
  const budgetDays = spend.filter((s) => s.day < today && Number(s.spent) < Number(s.limit)).length;
  return [
    { key: "budget_boss", name: "Budget Boss", emoji: "💰", hint: "5 days under your limit", got: budgetDays >= 5 },
    { key: "streak7", name: "7-day Streak", emoji: "🔥", hint: "7 healthy school days in a row", got: best >= 7 },
    { key: "stall_explorer", name: "Stall Explorer", emoji: "🗺️", hint: "Eat at 5 different stalls", got: pp.stalls.length >= 5 },
    { key: "veg_start", name: "Veg Starter", emoji: "🌱", hint: "Fill a Veggie Passport row", got: pp.rowsDone >= 1 },
    { key: "veggie_hero", name: "Veggie Hero", emoji: "🥦", hint: "Collect all 12 veg stamps", got: pp.got === VEG.length },
  ];
}

// ---------- shop ----------

// Why an item can't be bought yet, or null. owned = Set of item keys.
function shopLock(item, { level, passportRows }) {
  if (!item.needs) return null;
  if (item.needs.startsWith("level:")) {
    const need = Number(item.needs.slice(6));
    return level >= need ? null : `Reach Level ${need} to unlock`;
  }
  if (item.needs === "passport") return passportRows >= 1 ? null : "Fill a Veggie Passport row to unlock";
  return null;
}

function shopItem(key) {
  return SHOP.find((i) => i.key === key) || null;
}

// The avatar Bao wears: { hat, face, neck, pet, skin } of item keys (or null)
function avatarFrom(items) {
  const avatar = Object.fromEntries(SLOTS.map((s) => [s, null]));
  for (const it of items) {
    const shop = shopItem(it.item_key);
    if (shop && it.equipped) avatar[shop.slot] = shop.key;
  }
  return avatar;
}

const randomSticker = (owned, rand = Math.random) => {
  const left = STICKERS.filter((s) => !owned.has(s.key));
  const pool = left.length ? left : STICKERS;
  return pool[Math.floor(rand() * pool.length)];
};

// ---------- birthday (CB69-80 / CB69-84) ----------

// birthday = "YYYY-MM-DD" (any year). The birthday this year, as a date string; 29 Feb -> 28 Feb.
function birthdayIn(year, birthday) {
  const md = birthday.slice(5);
  if (md === "02-29" && !(year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0))) return `${year}-02-28`;
  return `${year}-${md}`;
}

// Is there a birthday voucher right now? { year, from, until } or null.
// The voucher opens on the birthday and lasts 7 days (a December birthday can run into January).
function birthdayVoucher(birthday, rules, today = sgToday()) {
  if (!birthday || !rules.birthdayTreatOn) return null;
  const year = Number(today.slice(0, 4));
  for (const y of [year, year - 1]) {
    const from = birthdayIn(y, birthday);
    const until = addDays(from, BIRTHDAY_DAYS - 1);
    if (today >= from && today <= until) return { year: y, from, until };
  }
  return null;
}

// Parent reminder the day before (CB69-84)
const birthdayTomorrow = (birthday, today = sgToday()) => {
  if (!birthday) return false;
  const tomorrow = addDays(today, 1);
  return birthdayIn(Number(tomorrow.slice(0, 4)), birthday) === tomorrow;
};

const birthdayOptions = (limit) => BIRTHDAY_TREATS.filter((t) => t.price <= Number(limit));

module.exports = {
  HEALTHY_PICK, LOW_SUGAR_DRINK, NEW_STAMP, PASSPORT_ROW, STREAK_DAY, BUDGET_DAY, SUGARY_G,
  VEG, QUESTS, DEFAULT_QUESTS, MAX_QUESTS, WEEKLY, LEVELS, SHOP, SLOTS, FREE_ITEMS, STICKER_PACK, STICKERS,
  SHARE_STEP, MEAL_STARS, TREAT_IDEAS, BIRTHDAY_TREATS, BIRTHDAY_DAYS, DEFAULT_RULES,
  isSchoolDay, prevSchoolDay, isHealthyPick, isLowSugarDrink, isSugary,
  questsOn, cleanQuests, levelFor, mealStars, allAwards, capWeekly, totals, currentStreak,
  todaysQuests, thisWeeksQuests, passport, badges, shopLock, shopItem, avatarFrom, randomSticker,
  birthdayIn, birthdayVoucher, birthdayTomorrow, birthdayOptions,
};
