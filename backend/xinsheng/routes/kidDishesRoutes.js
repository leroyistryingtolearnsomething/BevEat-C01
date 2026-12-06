// Routes: kid's own dishes (order again, favourites, surprise me)
const express = require("express");
const c = require("../controllers/kidDishesController");
const { requireAuth, requireRole } = require("../../middleware/auth");

const router = express.Router();

router.get("/me/recent-dishes", requireAuth, requireRole("child"), c.getRecentDishes);
router.get("/me/dish-cards", requireAuth, requireRole("child"), c.getDishCards);
router.get("/me/surprise", requireAuth, requireRole("child"), c.getSurprise);

module.exports = router;
