// Hawker (stall owner) log in tests
// Uses a fake in-memory database, so no Supabase connection is needed.

process.env.JWT_SECRET = "test-secret";

const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const request = require("supertest");

const hash = bcrypt.hashSync("noodles88", 4);
const users = [
  { user_id: 10, role: "stall_owner", is_active: true, display_name: "Hakim", email: "hakim@hakimsgrill.sg", password_hash: hash },
  { user_id: 11, role: "stall_owner", is_active: false, display_name: "Old Stall", email: "old@stall.sg", password_hash: hash },
  { user_id: 12, role: "parent", is_active: true, display_name: "Sarah", email: "sarah@example.com", password_hash: hash },
];

const fakePool = {
  query: async (sql, params = []) =>
    sql.includes("LOWER(email)") && sql.includes("'stall_owner'")
      ? { rows: users.filter((u) => u.role === "stall_owner" && u.is_active && u.email === params[0].toLowerCase()) }
      : { rows: [] },
};

const dbPath = require.resolve("../config/db");
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: fakePool };
const app = require("../server");

let failed = 0;
function check(passed, name) {
  console.log(`${passed ? "PASS" : "FAIL"}  ${name}`);
  if (!passed) failed++;
}
const login = (body) => request(app).post("/api/auth/hawker-login").send(body);

async function run() {
  let res = await login({ email: "hakim@hakimsgrill.sg", password: "noodles88" });
  const payload = res.body.token && jwt.verify(res.body.token, process.env.JWT_SECRET);
  check(res.status === 200 && res.body.hawker.id === 10 && res.body.hawker.name === "Hakim", "stall owner logs in");
  check(payload && payload.id === 10 && payload.role === "stall_owner", "token has the stall_owner role");
  check(!("password_hash" in res.body.hawker), "password hash is not sent back");

  res = await login({ email: " HAKIM@hakimsgrill.sg ", password: "noodles88" });
  check(res.status === 200, "email is not case sensitive");

  check((await login({ email: "hakim@hakimsgrill.sg", password: "wrong" })).status === 401, "wrong password is rejected");
  check((await login({ email: "nobody@stall.sg", password: "noodles88" })).status === 401, "unknown email is rejected");
  check((await login({ email: "old@stall.sg", password: "noodles88" })).status === 401, "inactive stall owner cannot log in");
  check((await login({ email: "sarah@example.com", password: "noodles88" })).status === 401, "a parent cannot use the hawker login");
  check((await login({})).status === 400, "missing email or password is rejected");

  console.log(failed ? `\n${failed} failed` : "\nall passed");
  process.exitCode = failed ? 1 : 0;
}

run();
