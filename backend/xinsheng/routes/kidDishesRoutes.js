// Routes: kid's own dishes (order again, favourites)
const express = require("express");
const c = require("../controllers/kidDishesController");
const { requireAuth, requireRole } = require("../../middleware/auth");

const router = express.Router();

router.get("/me/recent-dishes", requireAuth, requireRole("child"), c.getRecentDishes);
router.get("/me/dish-cards", requireAuth, requireRole("child"), c.getDishCards);

module.exports = router;
