// Routes: kid's own dishes (order again)
const express = require("express");
const c = require("../controllers/kidDishesController");
const { requireAuth, requireRole } = require("../../middleware/auth");

const router = express.Router();

router.get("/me/recent-dishes", requireAuth, requireRole("child"), c.getRecentDishes);

module.exports = router;
