// Stars rewards tests (Leslie, CB69-76..84). Part 1 checks the maths in leslie/services/stars.js,
// part 2 runs the real routes against a fake in-memory database, so no Supabase is needed.
// Dates are worked out from today, so the test passes on any day. Run with: npm test

process.env.JWT_SECRET = "test-secret";

const jwt = require("jsonwebtoken");
const request = require("supertest");
const N = require("../leslie/services/nutrition");
const S = require("../leslie/services/stars");

let failed = 0;
function check(passed, name) {
  console.log(`${passed ? "PASS" : "FAIL"}  ${name}`);
  if (!passed) failed++;
}

const db = require("./fixtures/starsDb");
const { today, d1, d2, d3, DISH, order, ETHAN, AISYAH, kids, dbOrders, events, sqlLog } = db;
const rules = (over = {}) => ({ ...S.DEFAULT_RULES, ...over });
const sum = (list) => list.reduce((n, a) => n + a.amount, 0);
const ref = (list, r) => list.find((a) => a.ref === r);

// =============================== part 1: the maths ===============================
function maths() {
  // ----- meals (CB69-76) -----
  check(S.mealStars(order(1, d1, 1, [DISH.chickenRice])).stars === S.HEALTHY_PICK, "chicken rice with cucumber is a healthy pick: +10");
  check(S.mealStars(order(2, d1, 2, [DISH.meeGoreng])).stars === 0, "fried food earns 0 stars, even with veg in it");
  check(S.mealStars(order(3, d1, 4, [DISH.soya])).stars === S.LOW_SUGAR_DRINK, "Soya Bean Milk (14 g sugar) is a low-sugar drink: +5");
  check(S.mealStars(order(4, d1, 4, [DISH.milo])).stars === 0, "Milo Ice (26 g sugar) earns 0");

  // ----- levels (Figma S1: 128 stars = Level 4 Star Chef, 28 more to Level 5) -----
  const lv = S.levelFor(128);
  check(lv.level === 4 && lv.name === "Star Chef" && lv.toNext === 28, "128 stars earned = Level 4 Star Chef, 28 more to Level 5");
  check(S.levelFor(0).level === 1 && S.levelFor(10000).toNext === 0, "levels start at 1 and stop at the top");

  // ----- streaks -----
  const streakOrders = [order(1, d3, 1, [DISH.chickenRice]), order(2, d2, 5, [DISH.grilled]), order(3, d1, 1, [DISH.fishball])];
  let awards = S.allAwards({ orders: streakOrders, rules: rules(), today });
  check(!ref(awards, `streak-${d3}`) && ref(awards, `streak-${d2}`)?.label === "Healthy streak: day 2" && ref(awards, `streak-${d1}`)?.label === "Healthy streak: day 3",
    "a healthy streak pays from day 2, over weekends");
  check(S.currentStreak(streakOrders, today) === 3, "the streak is still going today (3 days)");
  awards = S.allAwards({ orders: [order(1, d3, 1, [DISH.chickenRice]), order(2, d2, 2, [DISH.meeGoreng]), order(3, d1, 1, [DISH.fishball])], rules: rules(), today });
  check(!awards.some((a) => a.kind === "streak"), "a fried lunch breaks the streak");

  // ----- Veggie Passport (CB69-79) -----
  const rowOne = [
    order(1, d3, 1, [DISH.chickenRice]), // cucumber
    order(2, d3, 3, [DISH.thosai]), // onion, tomato
    order(3, d2, 5, [DISH.grilled]), // potato, broccoli, carrot
    order(4, d2, 1, [DISH.fishball]), // greens
    order(5, d1, 2, [DISH.meeSoto]), // beansprouts
  ];
  awards = S.allAwards({ orders: rowOne, rules: rules(), today });
  check(awards.filter((a) => a.kind === "stamp" && a.ref.startsWith("stamp-")).length === 8, "one stamp per new vegetable (8 here)");
  check(ref(awards, "passport-row-1")?.amount === S.PASSPORT_ROW && ref(awards, "passport-row-1").day === d1, "filling row 1 gives +20 on the day it's filled");
  check(!ref(awards, "passport-row-2"), "row 2 isn't filled yet");
  const pp = S.passport(rowOne);
  check(pp.got === 8 && pp.total === 12 && pp.rowsDone === 1 && pp.stalls.length === 4, "passport: 8 of 12 veg, 1 row, 4 stalls");
  check(S.badges({ orders: rowOne, spend: [], today }).find((b) => b.key === "veg_start").got, "Veg Starter badge for a full row");
  awards = S.allAwards({ orders: rowOne, rules: rules({ newVeg: false }), today });
  check(awards.filter((a) => a.kind === "stamp").every((a) => a.amount === 0), "'Trying new veg' off: stamps still show but earn 0");

  // ----- daily quests (CB69-78 / CB69-83) -----
  const day = [order(1, today, 1, [DISH.chickenRice]), order(2, today, 4, [DISH.milo])];
  let qs = S.todaysQuests(day, rules(), today);
  check(qs.map((q) => q.key).join() === S.DEFAULT_QUESTS.join(), "no quests picked = the 3 default quests");
  check(qs.find((q) => q.key === "eat_veg").done && !qs.find((q) => q.key === "no_sugary").done && qs.find((q) => q.key === "not_fried").done,
    "veg ✓, sweet drink ✗ (Milo), not fried ✓");
  check(S.todaysQuests([], rules(), today).every((q) => !q.done), "nothing eaten yet = no quest done (not even 'skip the sweet drink')");
  awards = S.allAwards({ orders: day, rules: rules(), today });
  check(ref(awards, `quest-eat_veg-${today}`)?.amount === 10 && !ref(awards, `quest-no_sugary-${today}`), "a done quest pays once for the day");
  const newStall = [order(1, d1, 1, [DISH.chickenRice]), order(2, today, 1, [DISH.fishball]), order(3, today, 5, [DISH.grilled])];
  qs = S.todaysQuests(newStall, rules({ quests: ["new_stall"] }), today);
  check(qs.length === 1 && qs[0].done, "'Try a new stall' is done by Hakim's (first time today)");
  check(!S.todaysQuests([order(1, d1, 1, [DISH.chickenRice]), order(2, today, 1, [DISH.fishball])], rules({ quests: ["new_stall"] }), today)[0].done,
    "same stall as yesterday doesn't count");
  const later = rules({ quests: ["eat_veg"], questsNext: ["two_veg"], questsFrom: N.addDays(today, 1) });
  check(S.questsOn(later, today)[0].key === "eat_veg" && S.questsOn(later, N.addDays(today, 1))[0].key === "two_veg", "Mum's new quests start tomorrow");
  check(S.cleanQuests(["eat_veg", "eat_veg"]).quests.length === 1, "repeated quests are kept once");
  check(!!S.cleanQuests(["eat_veg", "no_sugary", "not_fried", "two_veg"]).error, "more than 3 quests is an error");
  check(!!S.cleanQuests(["play_games"]).error, "an unknown quest is an error");

  // ----- budget days -----
  const spend = [{ day: d2, spent: 3.5, limit: 5 }, { day: d1, spent: 5, limit: 5 }, { day: today, spent: 1, limit: 5 }];
  awards = S.allAwards({ orders: [], spend, rules: rules(), today });
  check(ref(awards, `budget-${d2}`)?.amount === S.BUDGET_DAY && !ref(awards, `budget-${d1}`) && !ref(awards, `budget-${today}`),
    "a finished day under the limit earns +5; spending the whole limit, or today, doesn't");

  // ----- weekly cap -----
  const ten = (n) => ({ ref: `x${n}`, kind: "meal", amount: 10, label: "Lunch", day: today });
  const capped = S.capWeekly([ten(1), ten(2), ten(3), ten(4)], { [N.mondayOf(today)]: 5 }, 30);
  check(capped.map((a) => a.amount).join() === "10,10,5,0" && capped[3].label.endsWith("(weekly cap reached)"), "weekly cap: 5 already + 30 cap = 10, 10, 5, then 0");

  // ----- stars off -----
  check(S.allAwards({ orders: rowOne, spend, rules: rules({ starsOn: false }), today }).length === 0, "stars off = nothing earned");

  // ----- ledger -----
  const t = S.totals([{ amount: 50, day: today }, { amount: -20, day: today }, { amount: 30, day: N.addDays(N.mondayOf(today), -7) }], today);
  check(t.balance === 60 && t.earned === 80 && t.earnedThisWeek === 50, "balance 60, earned 80 (spending never lowers it), 50 this week");

  // ----- shop -----
  check(S.shopLock(S.shopItem("superchef"), { level: 4, passportRows: 0 }) === "Reach Level 5 to unlock", "Super Chef hat waits for Level 5");
  check(S.shopLock(S.shopItem("superchef"), { level: 5, passportRows: 0 }) === null, "…and unlocks at Level 5");
  check(S.shopLock(S.shopItem("golden"), { level: 1, passportRows: 1 }) === null, "Golden Bao unlocks with a passport row");
  const av = S.avatarFrom([{ item_key: "scarf", equipped: true }, { item_key: "crown", equipped: true }, { item_key: "chef", equipped: false }]);
  check(av.neck === "scarf" && av.hat === "crown" && av.face === null, "avatar = the equipped item in each slot");
  const owned = new Set(S.STICKERS.slice(1).map((s) => s.key));
  check(S.randomSticker(owned, () => 0.99).key === S.STICKERS[0].key, "a sticker pack gives one you don't have yet");

  // ----- birthday (CB69-80 / CB69-84) -----
  const yearsAgo = (date, n) => `${Number(date.slice(0, 4)) - n}${date.slice(4)}`;
  check(S.birthdayVoucher(yearsAgo(today, 9), rules(), today)?.from === today, "birthday today = voucher open");
  check(S.birthdayVoucher(yearsAgo(N.addDays(today, -6), 9), rules(), today) !== null, "still open 6 days later");
  check(S.birthdayVoucher(yearsAgo(N.addDays(today, -7), 9), rules(), today) === null, "gone after 7 days");
  check(S.birthdayVoucher(yearsAgo(today, 9), rules({ birthdayTreatOn: false }), today) === null, "no voucher when Mum turns the treat off");
  check(S.birthdayTomorrow(yearsAgo(N.addDays(today, 1), 9), today) && !S.birthdayTomorrow(yearsAgo(today, 9), today), "reminder the day before only");
  check(S.birthdayIn(2027, "2016-02-29") === "2027-02-28" && S.birthdayIn(2028, "2016-02-29") === "2028-02-29", "29 Feb birthdays use 28 Feb in other years");
  check(S.birthdayOptions(5).every((o) => o.price <= 5) && S.birthdayOptions(5).length === 4, "birthday treats are kept within Mum's $5");
  check(S.birthdayVoucher("2017-12-30", rules(), "2027-01-02")?.year === 2026, "a 30 Dec voucher still works on 2 Jan");
}

// =============================== part 2: the API, fake database ===============================
db.install();
const app = require("../server");
const token = (id, role) => "Bearer " + jwt.sign({ id, role }, process.env.JWT_SECRET);
const as = (id, role) => ({
  get: (url) => request(app).get(url).set("Authorization", token(id, role)),
  put: (url, body) => request(app).put(url).set("Authorization", token(id, role)).send(body),
  post: (url, body) => request(app).post(url).set("Authorization", token(id, role)).send(body),
  del: (url) => request(app).delete(url).set("Authorization", token(id, role)),
});
const ethan = as(ETHAN, "child");
const aisyah = as(AISYAH, "child");
const mumA = as(1, "parent");
const mumB = as(2, "parent");

async function api() {
  // ----- kid Home card (CB69-76 / 77 / 80): looks without saving -----
  let res = await ethan.get("/api/stars/card");
  check(res.status === 200 && res.body.waiting > 0 && res.body.balance === 0 && res.body.avatar.neck === "scarf" && res.body.level.level === 1,
    "Home card: Bao in his scarf and 'new stars waiting', before Stars has opened");
  check(!events.some((e) => e.child_id === ETHAN), "the Home card doesn't save stars (so Stars can still celebrate them)");
  check((await mumA.get("/api/stars/card")).status === 403, "a parent can't open the kid Home card");

  // ----- earning (CB69-76) -----
  res = await ethan.get("/api/stars/me");
  const first = res.body;
  check(res.status === 200 && first.balance > 0 && first.newly.length > 0, `Ethan's collected meals earn stars (${first.balance})`);
  check(first.balance === events.filter((e) => e.child_id === ETHAN).reduce((n, e) => n + e.amount, 0), "balance = the sum of the saved ledger");
  check(!events.some((e) => e.ref === "meal-106"), "an order that's only 'ready' earns nothing yet");
  check(events.find((e) => e.ref === "meal-104")?.amount === 0, "the fried Mee Goreng is in the history with 0 stars");
  check(first.history.length > 0 && first.history[0].day >= first.history.at(-1).day, "history is newest first");
  check(first.quests.length === 3 && first.passport.got === 7 && first.avatar.neck === "scarf", "My Stars has quests, passport (7 veg) and Bao in the free scarf");

  res = await ethan.get("/api/stars/me");
  check(res.body.balance === first.balance && res.body.newly.length === 0, "opening Stars again doesn't give the same stars twice");

  dbOrders.find((o) => o.orderId === 106).status = "collected";
  res = await ethan.get("/api/stars/me");
  check(res.body.newly.some((n) => n.label.startsWith("Healthy streak")) || res.body.balance >= first.balance, "collecting the next order syncs on the next open");
  check(events.find((e) => e.ref === "meal-106")?.amount === 0, "nuggets & fries (fried) earn 0");
  const start = res.body.balance;

  // ----- parent can only see their own kid (CB69-82) -----
  check((await mumB.get(`/api/children/${ETHAN}/stars`)).status === 404, "another parent gets 404 for Ethan's stars");
  check((await ethan.get(`/api/children/${ETHAN}/stars`)).status === 403, "a kid can't open the parent page");
  res = await mumA.get(`/api/children/${ETHAN}/stars`);
  check(res.status === 200 && res.body.balance === start && res.body.passport.total === 12 && res.body.quests.length === 3,
    "parent sees balance, passport and today's quests");
  check(res.body.week.questsTotal === 3 && typeof res.body.week.healthyMeals === "number", "parent sees this week's numbers");

  // ----- Star Shop + Bao's Room (CB69-77) -----
  res = await ethan.post("/api/stars/shop/shades");
  check(res.status === 201 && res.body.balance === start - 40, "buying Cool shades takes 40 stars");
  check((await ethan.post("/api/stars/shop/shades")).status === 409, "can't buy the same thing twice");
  check((await ethan.post("/api/stars/shop/golden")).status === 403, "Golden Bao is locked until a passport row is filled");
  check((await ethan.post("/api/stars/shop/rocket")).status === 404, "an unknown item is 404");
  res = await aisyah.post("/api/stars/shop/shades");
  check(res.status === 409 && /more stars/.test(res.body.error), "not enough stars: friendly 409");
  check((await ethan.put("/api/stars/avatar", { slot: "hat", key: "crown" })).status === 403, "can't wear a crown you haven't bought");
  check((await ethan.put("/api/stars/avatar", { slot: "hat", key: "shades" })).status === 400, "shades don't go on the hat slot");
  res = await ethan.put("/api/stars/avatar", { slot: "face", key: "shades" });
  check(res.status === 200 && res.body.avatar.face === "shades", "Bao puts the shades on");
  res = await ethan.put("/api/stars/avatar", { slot: "neck", key: null });
  check(res.body.avatar.neck === null, "taking the scarf off");
  res = await ethan.post("/api/stars/shop/stickers");
  check(res.status === 201 && res.body.sticker && res.body.balance === start - 65, "a mystery sticker pack costs 25 and gives a sticker");
  res = await ethan.get("/api/stars/shop");
  check(res.body.items.find((i) => i.key === "shades").equipped && res.body.stickers.filter((s) => s.owned).length === 1, "the shop shows what's owned and worn");

  // ----- real treats (CB69-81) -----
  res = await mumA.post(`/api/children/${ETHAN}/star-treats`, { name: "Pick tonight's dinner", emoji: "🍽️", cost: 10 });
  const dinner = res.body.treat;
  check(res.status === 201 && dinner.cost === 10, "Mum adds a treat");
  check((await mumA.post(`/api/children/${ETHAN}/star-treats`, { name: "", cost: 10 })).status === 400, "a treat needs a name");
  check((await mumA.post(`/api/children/${ETHAN}/star-treats`, { name: "Trip", cost: 0 })).status === 400, "a treat needs at least 1 star");
  check((await mumB.post(`/api/children/${ETHAN}/star-treats`, { name: "Trip", cost: 5 })).status === 404, "another parent can't add treats");
  const pricey = (await mumA.post(`/api/children/${ETHAN}/star-treats`, { name: "Theme park", cost: 5000 })).body.treat;
  check((await ethan.post(`/api/stars/treats/${pricey.id}/ask`)).status === 409, "can't ask for a treat you can't afford");
  res = await ethan.post(`/api/stars/treats/${dinner.id}/ask`);
  const askId = res.body.requestId;
  check(res.status === 201 && res.body.status === "pending", "Ethan asks Mum for the treat");
  check((await ethan.post(`/api/stars/treats/${dinner.id}/ask`)).status === 409, "asking twice is 409");
  check((await ethan.get("/api/stars/me")).body.balance === start - 65, "asking doesn't take stars yet");
  res = await mumA.get("/api/star-treats/pending");
  check(res.body.requests.length === 1 && res.body.requests[0].childName === "Ethan", "Mum sees the request");
  check((await mumB.put(`/api/star-treats/${askId}`, { decision: "approved" })).status === 404, "another parent can't answer it");
  check((await mumA.put(`/api/star-treats/${askId}`, { decision: "maybe" })).status === 400, "decision must be approved or denied");
  res = await mumA.put(`/api/star-treats/${askId}`, { decision: "approved" })
  check(res.status === 200 && res.body.status === "approved", "Mum approves");
  check((await mumA.put(`/api/star-treats/${askId}`, { decision: "denied" })).status === 409, "can't change an answer");
  res = await ethan.get("/api/stars/rewards");
  const shown = res.body.treats.find((t) => t.id === dinner.id);
  check(res.body.balance === start - 75 && shown.request.status === "approved", "a yes takes the 10 stars and Ethan sees 'approved'");
  check((await mumA.del(`/api/children/${ETHAN}/star-treats/${pricey.id}`)).status === 204, "Mum removes a treat");
  check(!(await ethan.get("/api/stars/rewards")).body.treats.some((t) => t.id === pricey.id), "a removed treat is gone from Big Rewards");

  // ----- Share-a-Meal -----
  check((await ethan.post("/api/stars/share", { stars: 15 })).status === 400, "share in steps of 20");
  res = await ethan.post("/api/stars/share", { stars: 20 });
  check(res.status === 201 && res.body.schoolStars === 20 && res.body.balance === start - 95, "giving 20 stars to Share-a-Meal");
  check((await aisyah.post("/api/stars/share", { stars: 20 })).status === 409, "can't give stars you don't have");
  res = await ethan.get("/api/stars/card");
  check(res.body.balance === start - 95 && res.body.waiting === 0, "Home card shows the same balance once Stars has opened");

  // ----- Mum's weekly spend limit (CB69-81, migration 010). Spent so far this week: 40 + 25 + 10 + 20 = 95 -----
  check((await mumA.put(`/api/children/${ETHAN}/star-rules`, { weeklySpendCap: -1 })).status === 400, "spend limit can't be negative");
  check((await mumA.put(`/api/children/${ETHAN}/star-rules`, { weeklySpendCap: "lots" })).status === 400, "spend limit must be a number");
  res = await mumA.put(`/api/children/${ETHAN}/star-rules`, { weeklySpendCap: 100 });
  check(res.status === 200 && res.body.rules.weeklySpendCap === 100, "Mum sets a weekly spend limit of 100");
  res = await mumA.get(`/api/children/${ETHAN}/stars`);
  check(res.body.weekSpend.spent === 95 && res.body.weekSpend.left === 5, "parent sees 95 spent, 5 left this week");
  res = await ethan.post("/api/stars/share", { stars: 20 });
  check(res.status === 409 && /5 left/.test(res.body.error), "giving 20 more would pass the limit: friendly 409");
  check((await ethan.post("/api/stars/shop/stickers")).status === 409, "the limit counts the Star Shop too");
  const snack = (await mumA.post(`/api/children/${ETHAN}/star-treats`, { name: "Extra snack", cost: 10 })).body.treat;
  check((await ethan.post(`/api/stars/treats/${snack.id}/ask`)).status === 409, "can't even ask for a treat that would pass the limit");
  await mumA.put(`/api/children/${ETHAN}/star-rules`, { weeklySpendCap: null });
  const snackAsk = (await ethan.post(`/api/stars/treats/${snack.id}/ask`)).body.requestId;
  await mumA.put(`/api/children/${ETHAN}/star-rules`, { weeklySpendCap: 100 });
  res = await mumA.put(`/api/star-treats/${snackAsk}`, { decision: "approved" });
  check(res.status === 409 && /weekly limit of 100/.test(res.body.error), "Mum's own limit stops a yes that would pass it");
  res = await mumA.put(`/api/children/${ETHAN}/star-rules`, { weeklySpendCap: null });
  check(res.body.rules.weeklySpendCap === null, "Mum takes the limit off (none)");
  check((await mumA.put(`/api/star-treats/${snackAsk}`, { decision: "denied" })).status === 200, "Mum says not now to the snack");

  // ----- Mum's rules (CB69-81 / CB69-83) -----
  res = await mumA.put(`/api/children/${ETHAN}/star-rules`, { cosmetics: false, weeklyCap: 100 });
  check(res.status === 200 && res.body.rules.cosmetics === false && res.body.rules.weeklyCap === 100, "Mum turns the shop off and sets a cap");
  check((await ethan.post("/api/stars/shop/chef")).status === 403, "shop off: can't buy");
  check((await mumA.put(`/api/children/${ETHAN}/star-rules`, { weeklyCap: -5 })).status === 400, "cap can't be negative");
  check((await mumA.put(`/api/children/${ETHAN}/star-rules`, { starsOn: "yes" })).status === 400, "switches must be true/false");
  check((await mumA.put(`/api/children/${ETHAN}/star-rules`, {})).status === 400, "nothing to change is 400");
  res = await mumA.put(`/api/children/${ETHAN}/star-rules`, { quests: ["new_stall", "two_veg"] });
  check(res.body.rules.questsToday.join() === S.DEFAULT_QUESTS.join() && res.body.rules.questsPicked.join() === "new_stall,two_veg"
    && res.body.rules.questsFrom === N.addDays(today, 1), "new quests are saved for tomorrow; today keeps the defaults");
  check((await mumA.put(`/api/children/${ETHAN}/star-rules`, { quests: ["a", "b", "c", "d"] })).status === 400, "4 quests is 400");
  res = await mumA.get(`/api/children/${ETHAN}/stars`);
  check(res.body.quests.map((q) => q.key).join() === S.DEFAULT_QUESTS.join() && res.body.rules.questsFrom, "parent page still shows today's quests");

  // ----- birthday (CB69-80 / CB69-84) -----
  const birthday = `${Number(today.slice(0, 4)) - 9}${today.slice(4)}`;
  check((await mumA.put(`/api/children/${ETHAN}/star-rules`, { birthday: N.addDays(today, 3) })).status === 400, "birthday can't be in the future");
  res = await mumA.put(`/api/children/${ETHAN}/star-rules`, { birthday, birthdayTreatLimit: 5 });
  check(res.status === 200 && res.body.rules.birthday === birthday, "Mum sets Ethan's birthday");
  res = await ethan.get("/api/stars/me");
  check(res.body.birthday && res.body.birthday.options.every((o) => o.price <= 5), "Ethan sees a birthday voucher with treats under $5");
  check((await ethan.post("/api/stars/birthday", { key: "big-treat" })).status === 400, "a treat over Mum's limit is refused");
  res = await ethan.post("/api/stars/birthday", { key: "cake" });
  const bdayId = res.body.requestId;
  check(res.status === 201, "Ethan picks the cake");
  check((await ethan.post("/api/stars/birthday", { key: "ice-cream" })).status === 409, "the voucher works once");
  const before = (await ethan.get("/api/stars/rewards")).body.balance;
  res = await mumA.put(`/api/star-treats/${bdayId}`, { decision: "approved" });
  check(res.status === 200 && (await ethan.get("/api/stars/rewards")).body.balance === before, "approving the birthday treat costs no stars");
  kids[AISYAH].birthday = `${Number(today.slice(0, 4)) - 8}${N.addDays(today, 1).slice(4)}`;
  res = await mumA.get("/api/star-treats/pending");
  check(res.body.birthdays.some((b) => b.childId === AISYAH), "Mum is reminded the day before Aisyah's birthday");

  // ----- stars off -----
  await mumA.put(`/api/children/${ETHAN}/star-rules`, { starsOn: false, cosmetics: true });
  res = await ethan.get("/api/stars/me");
  check(res.body.starsOn === false, "Ethan sees stars are off");
  check((await ethan.post("/api/stars/share", { stars: 20 })).status === 403, "stars off: can't spend");

  check(!sqlLog.some((q) => q.includes("UPDATE star_events") || q.includes("DELETE FROM star_events")), "the ledger is only ever added to");
}

async function run() {
  maths();
  await api();
  console.log(failed ? `\n${failed} test(s) failed` : "\nAll Stars tests passed");
  process.exit(failed ? 1 : 0);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
