// Hawker (stall owner) log in with email + password. No sign up: stall accounts are made by the team.
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const User = require("../../xinsheng/models/userModel");

// POST /api/auth/hawker-login
async function hawkerLogin(req, res, next) {
  const { email, password } = req.body || {};
  if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password)
    return res.status(400).json({ error: "Email and password are required" });

  try {
    const owner = await User.findActiveStallOwnerByEmail(email.trim());
    // same error for wrong email or password
    const ok = owner && (await bcrypt.compare(password, owner.password_hash));
    if (!ok) return res.status(401).json({ error: "Wrong email or password" });
    res.json({
      token: jwt.sign({ id: owner.user_id, role: "stall_owner" }, process.env.JWT_SECRET, { expiresIn: "8h" }),
      hawker: { id: owner.user_id, name: owner.display_name, email: owner.email },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { hawkerLogin };
