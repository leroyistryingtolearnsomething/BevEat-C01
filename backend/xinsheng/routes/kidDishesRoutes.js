// Routes: kid's own dishes (order again, favourites, surprise me, rate my lunch, lunch week)
const express = require("express");
const c = require("../controllers/kidDishesController");
const rating = require("../controllers/ratingController");
const { requireAuth, requireRole } = require("../../middleware/auth");

const router = express.Router();

router.get("/me/recent-dishes", requireAuth, requireRole("child"), c.getRecentDishes);
router.get("/me/dish-cards", requireAuth, requireRole("child"), c.getDishCards);
router.get("/me/surprise", requireAuth, requireRole("child"), c.getSurprise);
router.get("/me/lunch-week", requireAuth, requireRole("child"), c.getLunchWeek);
router.get("/orders/:orderId/rating", requireAuth, requireRole("child"), rating.getRating);
router.put("/orders/:orderId/rating", requireAuth, requireRole("child"), rating.rate);

module.exports = router;
