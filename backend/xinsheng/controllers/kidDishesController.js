// Kid home "Order again" + "My favourites" + "Surprise me": dishes shown as the same dish cards as the menu
const KidDishes = require("../models/kidDishesModel");
const Rating = require("../models/ratingModel");
const { sgToday, buildWeek } = require("../services/lunchWeek");
const Menu = require("../../raghav/models/menuModel");
const { loadChildContext, buildDishCards } = require("../../raghav/services/menuService");

const RECENT_DAYS = 7;
const RECENT_MAX = 6;
const MAX_IDS = 12; // same as the favourites limit in the app

// item ids -> Raghav's dish cards in the same order, so allergy / Mum says no locks still show.
// sold out dishes drop out (getAvailableDishesByIds skips them)
async function cardsFor(childId, itemIds) {
  if (itemIds.length === 0) return [];
  const [child, rows] = await Promise.all([loadChildContext(childId), Menu.getAvailableDishesByIds(itemIds)]);
  if (!child) return []; // no profile = can't check allergies, so show nothing
  const stallOf = new Map(rows.map((r) => [r.item_id, r.stall_id]));
  const cards = new Map((await buildDishCards(rows, child)).map(({ card }) => [card.id, card]));
  return itemIds
    .filter((id) => cards.has(id))
    .map((id) => ({ ...cards.get(id), stallId: stallOf.get(id) })); // stallId so the dish page knows where it's from
}

// GET /api/me/recent-dishes
async function getRecentDishes(req, res, next) {
  try {
    const [recent, yummyIds] = await Promise.all([
      KidDishes.getRecentItems(req.user.id, RECENT_DAYS, RECENT_MAX),
      Rating.getYummyItemIds(req.user.id),
    ]);
    const times = new Map(recent.map((r) => [r.item_id, r.times]));
    const yummy = new Set(yummyIds);
    const dishes = (await cardsFor(req.user.id, recent.map((r) => r.item_id)))
      .map((d) => ({ ...d, timesOrdered: times.get(d.id), yummy: yummy.has(d.id) }))
      .sort((a, b) => b.yummy - a.yummy); // 👍 dishes first, otherwise newest first (sort keeps the order)
    res.json({ dishes });
  } catch (err) {
    next(err);
  }
}

// GET /api/me/dish-cards?ids=4,9,2  (kid home "My favourites", the ids are saved in the browser)
// the browser list is only ids, every dish still gets judged here for allergies / Mum's rules
async function getDishCards(req, res, next) {
  try {
    const ids = String(req.query.ids || "")
      .split(",")
      .map(Number)
      .filter((n) => Number.isInteger(n) && n > 0);
    const unique = [...new Set(ids)].slice(0, MAX_IDS);
    res.json({ dishes: await cardsFor(req.user.id, unique) });
  } catch (err) {
    next(err);
  }
}

// GET /api/me/surprise?centre=1  (kid home "Surprise me")
// a random dish the kid is allowed to eat AND can still pay for today, or null if there isn't one
async function getSurprise(req, res, next) {
  try {
    const centre = Number(req.query.centre);
    const ids = await KidDishes.getOnSaleItems(Number.isInteger(centre) && centre > 0 ? centre : null);
    const ok = (await cardsFor(req.user.id, ids)).filter((d) => d.status === "allowed" && !d.overBudget);
    const dish = ok.length ? ok[Math.floor(Math.random() * ok.length)] : null;
    res.json({ dish, choices: ok.length });
  } catch (err) {
    next(err);
  }
}

// GET /api/me/lunch-week  (kid "My lunch week" page)
async function getLunchWeek(req, res, next) {
  try {
    res.json(buildWeek(await KidDishes.getWeekOrders(req.user.id), sgToday()));
  } catch (err) {
    next(err);
  }
}

module.exports = { getRecentDishes, getDishCards, getSurprise, getLunchWeek, cardsFor };
