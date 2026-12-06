// Kid home "Order again": dishes the kid had this week, shown as the same dish cards as the menu
const KidDishes = require("../models/kidDishesModel");
const Menu = require("../../raghav/models/menuModel");
const { loadChildContext, buildDishCards } = require("../../raghav/services/menuService");

const RECENT_DAYS = 7;
const RECENT_MAX = 6;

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
    const recent = await KidDishes.getRecentItems(req.user.id, RECENT_DAYS, RECENT_MAX);
    const times = new Map(recent.map((r) => [r.item_id, r.times]));
    const dishes = (await cardsFor(req.user.id, recent.map((r) => r.item_id))).map((d) => ({ ...d, timesOrdered: times.get(d.id) }));
    res.json({ dishes });
  } catch (err) {
    next(err);
  }
}

module.exports = { getRecentDishes, cardsFor };
