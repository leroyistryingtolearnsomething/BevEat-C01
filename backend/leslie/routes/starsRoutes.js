// Routes: Stars rewards (Leslie, CB69-76..84). Kid side under /stars, parent side per child.
const express = require("express");
const Stars = require("../controllers/starsController");
const { requireAuth, requireRole, requireOwnChild } = require("../../middleware/auth");

const router = express.Router();
const kid = [requireAuth, requireRole("child")];
const parent = [requireAuth, requireRole("parent")];
const parentOfKid = [...parent, requireOwnChild];

// kid
router.get("/stars/me", ...kid, Stars.myStars);
router.get("/stars/card", ...kid, Stars.card);
router.get("/stars/shop", ...kid, Stars.shop);
router.post("/stars/shop/:key", ...kid, Stars.buy);
router.put("/stars/avatar", ...kid, Stars.wear);
router.get("/stars/rewards", ...kid, Stars.rewards);
router.post("/stars/treats/:treatId/ask", ...kid, Stars.askTreat);
router.post("/stars/share", ...kid, Stars.share);
router.post("/stars/birthday", ...kid, Stars.askBirthday);

// parent
router.get("/children/:childId/stars", ...parentOfKid, Stars.forParent);
router.put("/children/:childId/star-rules", ...parentOfKid, Stars.saveRules);
router.post("/children/:childId/star-treats", ...parentOfKid, Stars.addTreat);
router.delete("/children/:childId/star-treats/:treatId", ...parentOfKid, Stars.removeTreat);
router.get("/star-treats/pending", ...parent, Stars.pending);
router.put("/star-treats/:requestId", ...parent, Stars.decide);

module.exports = router;
