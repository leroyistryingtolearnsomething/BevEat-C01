// Hawker (stall owner) log in
const express = require("express");
const { hawkerLogin } = require("../controllers/hawkerAuthController");

const router = express.Router();

router.post("/auth/hawker-login", hawkerLogin);

module.exports = router;
