// Stars rewards (Leslie, CB69-76..84, Figma section 41:13 minus the minigames).
// Kid side: My Stars, Food Quests + Veggie Passport, Star Shop, Bao's Room, Big Rewards.
// Parent side: Stars & rewards rules (P1) and the kid's progress + treat requests (P2).
// Stars are worked out from collected orders each time a Stars page opens (see sync()).
const Stars = require("../models/starsModel");
const S = require("../services/stars");
const DayLimit = require("../../xinsheng/models/dayLimitModel");
const { limitFor, weekdayOf } = require("../../xinsheng/services/moneyService");
const { sgToday, addDays, mondayOf, isDate } = require("../services/nutrition");

const UNIQUE = "23505";
const HISTORY = 20;

// ---------- loading + syncing ----------

// child_profiles + child_star_rules row -> rules in the shape services/stars.js uses
function rulesFrom(kid) {
  if (!kid.has_rules) return { ...S.DEFAULT_RULES };
  return {
    starsOn: kid.stars_on, healthyPicks: kid.healthy_picks, newVeg: kid.new_veg, underLimit: kid.under_limit,
    cosmetics: kid.cosmetics, realTreats: kid.real_treats, shareMeal: kid.share_meal, weeklyCap: Number(kid.weekly_cap),
    quests: kid.quests || [], questsNext: kid.quests_next, questsFrom: kid.quests_from,
    birthdayTreatOn: kid.birthday_treat_on, birthdayTreatLimit: Number(kid.birthday_treat_limit),
    weeklySpendCap: kid.weekly_spend_cap === null || kid.weekly_spend_cap === undefined ? null : Number(kid.weekly_spend_cap),
  };
}

// Reads everything about a kid's stars and saves any stars earned since last time.
// save: false only looks (kid Home card), so the "+N stars!" screen still gets them on Stars.
// Returns null if there's no such kid.
async function sync(childId, { save = true } = {}) {
  const kid = await Stars.getKid(childId);
  if (!kid) return null;
  const rules = rulesFrom(kid);
  const today = sgToday();
  const [orders, spendRows, dayRows, events] = await Promise.all([
    Stars.getCollectedOrders(childId),
    Stars.getSpendByDay(childId),
    DayLimit.getDayLimits(childId),
    Stars.getEvents(childId),
  ]);
  const spend = spendRows.map((s) => ({ day: s.day, spent: Number(s.spent), limit: limitFor(kid.daily_limit, dayRows, weekdayOf(s.day)) }));

  const saved = new Set(events.map((e) => e.ref));
  const fresh = S.allAwards({ orders, spend, rules, today }).filter((a) => !saved.has(a.ref));
  const capped = S.capWeekly(fresh, S.totals(events, today).byWeek, rules.weeklyCap);
  if (!save) {
    const waiting = capped.reduce((n, a) => n + (a.amount > 0 ? a.amount : 0), 0);
    return { kid, rules, orders, spend, events, added: [], waiting, today };
  }
  const added = await Stars.addAwards(childId, capped);
  return { kid, rules, orders, spend, events: [...events, ...added], added, today };
}

// Mum's weekly spend limit for this week, as the model wants it (CB69-81)
const weekOf = (data) => ({ cap: data.rules.weeklySpendCap, from: mondayOf(data.today) });
const overLimitForKid = (err) =>
  err.spent >= err.cap
    ? `You've spent all ${err.cap} stars Mum allows this week. More from Monday!`
    : `Mum lets you spend ${err.cap} stars a week. You have ${err.cap - err.spent} left this week.`;

const historyJson = (events, n = HISTORY) =>
  [...events]
    .sort((a, b) => (a.day === b.day ? b.event_id - a.event_id : a.day < b.day ? 1 : -1))
    .filter((e) => Number(e.amount) !== 0 || e.kind === "meal")
    .slice(0, n)
    .map((e) => ({ id: e.event_id, day: e.day, kind: e.kind, label: e.label, amount: Number(e.amount) }));

const requestJson = (r) => ({
  requestId: r.request_id, childId: r.child_id, childName: r.child_name, treatId: r.treat_id,
  name: r.name, emoji: r.emoji, cost: Number(r.cost), birthday: r.birthday_year !== null && r.birthday_year !== undefined,
  price: r.price === null || r.price === undefined ? null : Number(r.price),
  status: r.status, createdAt: r.created_at, decidedAt: r.decided_at,
});

// The kid's rules as the parent page shows them. questsPicked = what Mum chose ([] = defaults).
function rulesJson(rules, kid, today) {
  const startsLater = rules.questsFrom && rules.questsFrom > today;
  return {
    starsOn: rules.starsOn, healthyPicks: rules.healthyPicks, newVeg: rules.newVeg, underLimit: rules.underLimit,
    cosmetics: rules.cosmetics, realTreats: rules.realTreats, shareMeal: rules.shareMeal, weeklyCap: rules.weeklyCap,
    weeklySpendCap: rules.weeklySpendCap,
    questsToday: S.questsOn(rules, today).map((q) => q.key),
    questsPicked: rules.questsNext && rules.questsFrom ? rules.questsNext : rules.quests,
    questsFrom: startsLater ? rules.questsFrom : null,
    birthday: kid.birthday, birthdayTreatOn: rules.birthdayTreatOn, birthdayTreatLimit: rules.birthdayTreatLimit,
  };
}

async function birthdayJson(data, requests) {
  const voucher = S.birthdayVoucher(data.kid.birthday, data.rules, data.today);
  if (!voucher) return null;
  const used = requests.find((r) => r.birthday_year === voucher.year && r.status !== "denied");
  return {
    ...voucher,
    limit: data.rules.birthdayTreatLimit,
    options: S.birthdayOptions(data.rules.birthdayTreatLimit),
    request: used ? requestJson(used) : null,
  };
}

// The numbers My Stars and the parent page both show
function summary(data) {
  const t = S.totals(data.events, data.today);
  return {
    balance: t.balance,
    earned: t.earned,
    earnedThisWeek: t.earnedThisWeek,
    // Mum's weekly spend limit (CB69-81): left = null when there's no limit
    weekSpend: {
      spent: t.spentThisWeek,
      cap: data.rules.weeklySpendCap,
      left: data.rules.weeklySpendCap === null ? null : Math.max(0, data.rules.weeklySpendCap - t.spentThisWeek),
    },
    level: S.levelFor(t.earned),
    streak: S.currentStreak(data.orders, data.today),
  };
}

const mine = (req) => req.user.id;
const notFound = (res) => res.status(404).json({ error: "Child not found" });
const starsOff = (res) => res.status(403).json({ error: "Mum has turned stars off for now" });

// ---------- kid ----------

// GET /api/stars/me  (Figma S1 My Stars, S4 Food Quests + Veggie Passport, S5 Stars earned)
async function myStars(req, res, next) {
  try {
    const data = await sync(mine(req));
    if (!data) return notFound(res);
    const items = await ensureItems(mine(req));
    const requests = await Stars.getRequests(mine(req));
    const newly = data.added.filter((e) => Number(e.amount) > 0);
    const sum = summary(data);
    res.json({
      child: { id: data.kid.child_id, name: data.kid.display_name },
      starsOn: data.rules.starsOn,
      ...sum,
      // the level before these new stars, so the kid's screen can say "LEVEL UP!"
      levelBefore: S.levelFor(sum.earned - newly.reduce((n, e) => n + Number(e.amount), 0)).level,
      quests: S.todaysQuests(data.orders, data.rules, data.today),
      weekly: S.thisWeeksQuests(data.orders, data.spend, data.today),
      passport: S.passport(data.orders),
      badges: S.badges(data),
      avatar: S.avatarFrom(items),
      history: historyJson(data.events),
      // just earned (the "+18 stars!" screen)
      newly: newly.map((e) => ({ label: e.label, amount: Number(e.amount), kind: e.kind })),
      birthday: await birthdayJson(data, requests),
      can: { cosmetics: data.rules.cosmetics, treats: data.rules.realTreats, share: data.rules.shareMeal },
    });
  } catch (err) {
    next(err);
  }
}

// GET /api/stars/card  -> the small Stars card on the kid's Home screen (CB69-76 balance,
// CB69-77 Bao, CB69-80 birthday). Only looks: new stars are saved (and celebrated) when Stars opens.
async function card(req, res, next) {
  try {
    const data = await sync(mine(req), { save: false });
    if (!data) return notFound(res);
    const [items, requests] = await Promise.all([ensureItems(mine(req)), Stars.getRequests(mine(req))]);
    const sum = summary(data);
    res.json({
      starsOn: data.rules.starsOn,
      balance: sum.balance,
      level: sum.level,
      waiting: data.waiting, // stars earned but not opened yet ("New stars waiting!")
      avatar: S.avatarFrom(items),
      birthday: await birthdayJson(data, requests),
    });
  } catch (err) {
    next(err);
  }
}

// Every kid owns the free items; rows are made the first time Stars opens
async function ensureItems(childId) {
  let items = await Stars.getItems(childId);
  const missing = S.FREE_ITEMS.filter((k) => !items.some((i) => i.item_key === k));
  if (missing.length) {
    await Stars.giveFreeItems(childId, missing);
    items = await Stars.getItems(childId);
  }
  return items;
}

// GET /api/stars/shop  (Figma S6 Star Shop + S7 Bao's Room)
async function shop(req, res, next) {
  try {
    const data = await sync(mine(req));
    if (!data) return notFound(res);
    const items = await ensureItems(mine(req));
    const owned = new Map(items.map((i) => [i.item_key, i.equipped]));
    const sum = summary(data);
    const pp = S.passport(data.orders);
    res.json({
      balance: sum.balance,
      level: sum.level,
      cosmeticsOn: data.rules.cosmetics && data.rules.starsOn,
      avatar: S.avatarFrom(items),
      items: S.SHOP.map((it) => ({
        key: it.key, name: it.name, slot: it.slot, cost: it.cost, emoji: it.emoji, deal: !!it.deal,
        owned: owned.has(it.key), equipped: owned.get(it.key) === true,
        lock: owned.has(it.key) ? null : S.shopLock(it, { level: sum.level.level, passportRows: pp.rowsDone }),
      })),
      stickerPack: S.STICKER_PACK,
      stickers: S.STICKERS.map((s) => ({ ...s, owned: owned.has(s.key) })),
      badges: S.badges(data),
    });
  } catch (err) {
    next(err);
  }
}

// POST /api/stars/shop/:key  (key "stickers" = a mystery sticker pack)
async function buy(req, res, next) {
  const key = req.params.key;
  const item = key === S.STICKER_PACK.key ? S.STICKER_PACK : S.shopItem(key);
  if (!item) return res.status(404).json({ error: "That isn't in the Star Shop" });
  try {
    const data = await sync(mine(req));
    if (!data) return notFound(res);
    if (!data.rules.starsOn) return starsOff(res);
    if (!data.rules.cosmetics) return res.status(403).json({ error: "Mum has turned the Star Shop off for now" });

    if (item === S.STICKER_PACK) {
      const out = await Stars.buyStickers(mine(req), item.cost, (owned) => S.randomSticker(owned), weekOf(data));
      return res.status(201).json({ sticker: out.sticker, balance: out.balance });
    }
    const lock = S.shopLock(item, { level: summary(data).level.level, passportRows: S.passport(data.orders).rowsDone });
    if (lock) return res.status(403).json({ error: lock });
    const out = await Stars.buyItem(mine(req), item, weekOf(data));
    res.status(201).json({ item: item.key, balance: out.balance });
  } catch (err) {
    if (err instanceof Stars.NotEnoughStars)
      return res.status(409).json({ error: `You need ${err.cost - err.balance} more stars for that. Keep going!`, balance: err.balance });
    if (err instanceof Stars.OverWeeklyLimit) return res.status(409).json({ error: overLimitForKid(err) });
    if (err instanceof Stars.AlreadyOwned) return res.status(409).json({ error: "Bao already has that one" });
    next(err);
  }
}

// PUT /api/stars/avatar  body { slot: "hat", key: "crown" | null }
async function wear(req, res, next) {
  const { slot, key } = req.body || {};
  if (!S.SLOTS.includes(slot)) return res.status(400).json({ error: `slot must be one of ${S.SLOTS.join(", ")}` });
  const slotKeys = S.SHOP.filter((i) => i.slot === slot).map((i) => i.key);
  if (key !== null && !slotKeys.includes(key)) return res.status(400).json({ error: "That doesn't go there" });
  try {
    const items = await ensureItems(mine(req));
    if (key !== null && !items.some((i) => i.item_key === key))
      return res.status(403).json({ error: "Get it in the Star Shop first" });
    await Stars.equip(mine(req), key, slotKeys);
    res.json({ avatar: S.avatarFrom(await Stars.getItems(mine(req))) });
  } catch (err) {
    next(err);
  }
}

// GET /api/stars/rewards  (Figma S8 Big Rewards: Mum's treats + Share-a-Meal + birthday)
async function rewards(req, res, next) {
  try {
    const data = await sync(mine(req));
    if (!data) return notFound(res);
    const [treats, requests, shared] = await Promise.all([
      Stars.getTreats(mine(req)), Stars.getRequests(mine(req)), Stars.sharedTotal(),
    ]);
    const myShare = -data.events.filter((e) => e.kind === "share").reduce((n, e) => n + Number(e.amount), 0);
    res.json({
      childName: data.kid.display_name,
      balance: summary(data).balance,
      starsOn: data.rules.starsOn,
      treatsOn: data.rules.realTreats,
      shareOn: data.rules.shareMeal,
      treats: treats.map((t) => {
        const last = requests.find((r) => r.treat_id === t.treat_id);
        return { id: t.treat_id, name: t.name, emoji: t.emoji, cost: Number(t.cost), request: last ? requestJson(last) : null };
      }),
      share: { step: S.SHARE_STEP, mealStars: S.MEAL_STARS, schoolStars: shared, schoolMeals: Math.floor(shared / S.MEAL_STARS), mine: myShare },
      birthday: await birthdayJson(data, requests),
    });
  } catch (err) {
    next(err);
  }
}

// POST /api/stars/treats/:treatId/ask  -> asks Mum. Stars only come off when she says yes.
async function askTreat(req, res, next) {
  const treatId = Number(req.params.treatId);
  if (!Number.isInteger(treatId) || treatId <= 0) return res.status(400).json({ error: "Invalid treat id" });
  try {
    const data = await sync(mine(req));
    if (!data) return notFound(res);
    if (!data.rules.starsOn) return starsOff(res);
    if (!data.rules.realTreats) return res.status(403).json({ error: "Mum has turned real treats off for now" });
    const treat = await Stars.getTreat(mine(req), treatId);
    if (!treat) return res.status(404).json({ error: "Treat not found" });
    const { balance, weekSpend } = summary(data);
    if (balance < treat.cost)
      return res.status(409).json({ error: `Save up ${treat.cost - balance} more stars first!`, balance });
    if (weekSpend.cap !== null && weekSpend.spent + Number(treat.cost) > weekSpend.cap)
      return res.status(409).json({ error: overLimitForKid({ spent: weekSpend.spent, cap: weekSpend.cap }) });
    const row = await Stars.addRequest(mine(req), { treatId, name: treat.name, emoji: treat.emoji, cost: Number(treat.cost) });
    res.status(201).json({ requestId: row.request_id, status: row.status });
  } catch (err) {
    if (err.code === UNIQUE) return res.status(409).json({ error: "You already asked Mum. Hang on!" });
    next(err);
  }
}

// POST /api/stars/share  body { stars: 20 }  (Share-a-Meal)
async function share(req, res, next) {
  const stars = Number(req.body?.stars ?? S.SHARE_STEP);
  if (!Number.isInteger(stars) || stars <= 0 || stars % S.SHARE_STEP !== 0 || stars > 1000)
    return res.status(400).json({ error: `Give stars in steps of ${S.SHARE_STEP}` });
  try {
    const data = await sync(mine(req));
    if (!data) return notFound(res);
    if (!data.rules.starsOn) return starsOff(res);
    if (!data.rules.shareMeal) return res.status(403).json({ error: "Mum has turned Share-a-Meal off for now" });
    const out = await Stars.share(mine(req), stars, weekOf(data));
    const shared = await Stars.sharedTotal();
    res.status(201).json({ balance: out.balance, schoolStars: shared, schoolMeals: Math.floor(shared / S.MEAL_STARS) });
  } catch (err) {
    if (err instanceof Stars.NotEnoughStars)
      return res.status(409).json({ error: "You don't have enough stars to give right now", balance: err.balance });
    if (err instanceof Stars.OverWeeklyLimit) return res.status(409).json({ error: overLimitForKid(err) });
    next(err);
  }
}

// POST /api/stars/birthday  body { key: "ice-cream" }  (CB69-80: goes to Mum before it can be used)
async function askBirthday(req, res, next) {
  const key = req.body?.key;
  try {
    const data = await sync(mine(req));
    if (!data) return notFound(res);
    const voucher = S.birthdayVoucher(data.kid.birthday, data.rules, data.today);
    if (!voucher) return res.status(403).json({ error: "There's no birthday treat right now" });
    const option = S.birthdayOptions(data.rules.birthdayTreatLimit).find((o) => o.key === key);
    if (!option) return res.status(400).json({ error: "Pick a treat from the list" });
    const row = await Stars.addRequest(mine(req), {
      name: option.name, emoji: option.emoji, cost: 0, birthdayYear: voucher.year, price: option.price,
    });
    res.status(201).json({ requestId: row.request_id, status: row.status });
  } catch (err) {
    if (err.code === UNIQUE) return res.status(409).json({ error: "You already picked your birthday treat" });
    next(err);
  }
}

// ---------- parent ----------

// GET /api/children/:childId/stars  (Figma P1 + P2, CB69-79 passport, CB69-82 progress)
async function forParent(req, res, next) {
  try {
    const data = await sync(req.childId);
    if (!data) return notFound(res);
    const [treats, requests] = await Promise.all([Stars.getTreats(req.childId), Stars.getRequests(req.childId)]);
    const week = mondayOf(data.today);
    const thisWeek = data.orders.filter((o) => mondayOf(o.day) === week);
    const pp = S.passport(data.orders);
    const quests = S.todaysQuests(data.orders, data.rules, data.today);
    res.json({
      child: { id: data.kid.child_id, name: data.kid.display_name },
      ...summary(data),
      week: {
        healthyMeals: thisWeek.filter((o) => o.items.some(S.isHealthyPick)).length,
        newVeg: pp.veg.filter((v) => v.got && mondayOf(v.day) === week).length,
        questsDone: quests.filter((q) => q.done).length,
        questsTotal: quests.length,
      },
      quests,
      weekly: S.thisWeeksQuests(data.orders, data.spend, data.today),
      passport: pp,
      history: historyJson(data.events, 8),
      treats: treats.map((t) => ({ id: t.treat_id, name: t.name, emoji: t.emoji, cost: Number(t.cost) })),
      requests: requests.filter((r) => r.status === "pending").map(requestJson),
      rules: rulesJson(data.rules, data.kid, data.today),
      birthdayTomorrow: S.birthdayTomorrow(data.kid.birthday, data.today),
      options: { quests: S.QUESTS, treatIdeas: S.TREAT_IDEAS, birthdayTreats: S.BIRTHDAY_TREATS, defaultQuests: S.DEFAULT_QUESTS },
    });
  } catch (err) {
    next(err);
  }
}

const BOOL_RULES = ["starsOn", "healthyPicks", "newVeg", "underLimit", "cosmetics", "realTreats", "shareMeal", "birthdayTreatOn"];

// PUT /api/children/:childId/star-rules  body: any of the switches, weeklyCap, quests, birthday,
// birthdayTreatLimit. New quests start tomorrow (CB69-83); everything else straight away.
async function saveRules(req, res, next) {
  const body = req.body || {};
  const known = [...BOOL_RULES, "weeklyCap", "weeklySpendCap", "quests", "birthday", "birthdayTreatLimit"];
  if (!Object.keys(body).some((k) => known.includes(k))) return res.status(400).json({ error: "Nothing to change" });
  for (const k of BOOL_RULES)
    if (k in body && typeof body[k] !== "boolean") return res.status(400).json({ error: `${k} must be true or false` });
  if ("weeklyCap" in body && !(Number.isInteger(body.weeklyCap) && body.weeklyCap >= 0 && body.weeklyCap <= 2000))
    return res.status(400).json({ error: "Weekly cap must be a whole number from 0 to 2000" });
  if ("weeklySpendCap" in body && body.weeklySpendCap !== null
      && !(Number.isInteger(body.weeklySpendCap) && body.weeklySpendCap >= 0 && body.weeklySpendCap <= 5000))
    return res.status(400).json({ error: "Weekly spend limit must be a whole number from 0 to 5000, or none" });
  if ("birthdayTreatLimit" in body) {
    const n = Number(body.birthdayTreatLimit);
    if (!(typeof body.birthdayTreatLimit === "number" && n >= 0 && n <= 50 && Math.round(n * 100) === n * 100))
      return res.status(400).json({ error: "Birthday treat limit must be between $0 and $50" });
  }
  let quests;
  if ("quests" in body) {
    const checked = S.cleanQuests(body.quests);
    if (checked.error) return res.status(400).json({ error: checked.error });
    quests = checked.quests;
  }
  const today = sgToday();
  if ("birthday" in body && body.birthday !== null) {
    if (!isDate(body.birthday) || body.birthday > today || body.birthday < "2000-01-01")
      return res.status(400).json({ error: "Birthday must be a real date (YYYY-MM-DD), not in the future" });
  }

  try {
    const kid = await Stars.getKid(req.childId);
    if (!kid) return notFound(res);
    const rules = rulesFrom(kid);
    for (const k of BOOL_RULES) if (k in body) rules[k] = body[k];
    if ("weeklyCap" in body) rules.weeklyCap = body.weeklyCap;
    if ("weeklySpendCap" in body) rules.weeklySpendCap = body.weeklySpendCap;
    if ("birthdayTreatLimit" in body) rules.birthdayTreatLimit = Number(body.birthdayTreatLimit);
    if (quests) {
      // today keeps today's quests; Mum's new picks take over tomorrow
      // ([] = the default quests, so a kid on the defaults stays on them today)
      if (rules.questsNext && rules.questsFrom && rules.questsFrom <= today) rules.quests = rules.questsNext;
      rules.questsNext = quests;
      rules.questsFrom = addDays(today, 1);
    }
    await Stars.saveRules(req.childId, rules);
    if ("birthday" in body) {
      await Stars.setBirthday(req.childId, body.birthday);
      kid.birthday = body.birthday;
    }
    res.json({ rules: rulesJson(rules, kid, today) });
  } catch (err) {
    next(err);
  }
}

// POST /api/children/:childId/star-treats  body { name, emoji?, cost }
async function addTreat(req, res, next) {
  const { name, emoji, cost } = req.body || {};
  const cleanName = typeof name === "string" ? name.trim() : "";
  if (!cleanName || cleanName.length > 40) return res.status(400).json({ error: "Give the treat a name (up to 40 letters)" });
  if (!Number.isInteger(cost) || cost < 1 || cost > 5000) return res.status(400).json({ error: "Stars must be a whole number from 1 to 5000" });
  const cleanEmoji = typeof emoji === "string" && emoji.trim() && [...emoji.trim()].length <= 4 ? emoji.trim() : "🎁";
  try {
    const t = await Stars.addTreat(req.childId, { name: cleanName, emoji: cleanEmoji, cost });
    res.status(201).json({ treat: { id: t.treat_id, name: t.name, emoji: t.emoji, cost: Number(t.cost) } });
  } catch (err) {
    next(err);
  }
}

// DELETE /api/children/:childId/star-treats/:treatId
async function removeTreat(req, res, next) {
  const treatId = Number(req.params.treatId);
  if (!Number.isInteger(treatId) || treatId <= 0) return res.status(400).json({ error: "Invalid treat id" });
  try {
    if (!(await Stars.removeTreat(req.childId, treatId))) return res.status(404).json({ error: "Treat not found" });
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}

// GET /api/star-treats/pending  -> every kid's treat asks + tomorrow's birthdays (parent Home)
async function pending(req, res, next) {
  try {
    const [rows, kids] = await Promise.all([Stars.getPendingForParent(req.user.id), Stars.getKidsWithBirthdays(req.user.id)]);
    const today = sgToday();
    res.json({
      requests: rows.map(requestJson),
      birthdays: kids.filter((k) => S.birthdayTomorrow(k.birthday, today)).map((k) => ({ childId: k.child_id, name: k.display_name, birthday: k.birthday })),
    });
  } catch (err) {
    next(err);
  }
}

// PUT /api/star-treats/:requestId  body { decision: "approved" | "denied" }
async function decide(req, res, next) {
  const requestId = Number(req.params.requestId);
  const { decision } = req.body || {};
  if (!Number.isInteger(requestId) || requestId <= 0) return res.status(400).json({ error: "Invalid request id" });
  if (!["approved", "denied"].includes(decision)) return res.status(400).json({ error: "decision must be approved or denied" });
  try {
    const out = await Stars.decideRequest(requestId, req.user.id, decision, mondayOf(sgToday()));
    if (!out) return res.status(404).json({ error: "Request not found" });
    if (out.stale) return res.status(409).json({ error: `You already said ${out.stale.status === "approved" ? "yes" : "no"} to this one` });
    res.json({ requestId: out.request_id, status: out.status, decidedAt: out.decided_at });
  } catch (err) {
    if (err instanceof Stars.NotEnoughStars)
      return res.status(409).json({ error: `They only have ${err.balance} stars now, and this costs ${err.cost}` });
    if (err instanceof Stars.OverWeeklyLimit)
      return res.status(409).json({ error: `That would go over your weekly limit of ${err.cap} stars (they've spent ${err.spent} this week). Raise the limit in Star rules, or say not now.` });
    next(err);
  }
}

module.exports = {
  sync, rulesFrom,
  myStars, card, shop, buy, wear, rewards, askTreat, share, askBirthday,
  forParent, saveRules, addTreat, removeTreat, pending, decide,
};
