// Rate my lunch: kid gives 👍 / 👎 once they have their food
const Rating = require("../models/ratingModel");
const Queue = require("../models/orderQueueModel");

const toId = (v) => (/^\d+$/.test(String(v)) ? Number(v) : null);

// only the kid's own order, and only after they got it
async function ownCollectedOrder(req, res) {
  const orderId = toId(req.params.orderId);
  if (!orderId) {
    res.status(400).json({ error: "Invalid order id" });
    return null;
  }
  const order = await Queue.getOrder(orderId);
  if (!order || order.child_id !== req.user.id) {
    res.status(404).json({ error: "Order not found" });
    return null;
  }
  if (!order.collected_at) {
    res.status(409).json({ error: "You can rate it after you get your food" });
    return null;
  }
  return order;
}

// GET /api/orders/:orderId/rating -> { yummy: true | false | null }
async function getRating(req, res, next) {
  try {
    const order = await ownCollectedOrder(req, res);
    if (!order) return;
    res.json({ yummy: await Rating.getRating(order.order_id) });
  } catch (err) {
    next(err);
  }
}

// PUT /api/orders/:orderId/rating { yummy: true | false }
async function rate(req, res, next) {
  if (typeof (req.body && req.body.yummy) !== "boolean") return res.status(400).json({ error: "yummy must be true or false" });
  try {
    const order = await ownCollectedOrder(req, res);
    if (!order) return;
    await Rating.saveRating(order.order_id, req.user.id, req.body.yummy);
    res.json({ yummy: req.body.yummy });
  } catch (err) {
    if (err.code === Rating.NO_TABLE) return res.status(503).json({ error: "Ratings aren't set up yet" });
    next(err);
  }
}

module.exports = { getRating, rate };
