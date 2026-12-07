// Kid home "Order again" (GET /api/me/recent-dishes), "My favourites" (GET /api/me/dish-cards), "Surprise me" (GET /api/me/surprise)
// models + Raghav's menu service are fakes, so no Supabase is needed. Run with: npm test

process.env.JWT_SECRET = "test-secret";

const jwt = require("jsonwebtoken");
const request = require("supertest");

const fake = (path, exports) => {
  const p = require.resolve(path);
  require.cache[p] = { id: p, filename: p, loaded: true, exports };
};

// kid 10 had dish 5 most recently, then 2 (sold out today), then 7 three times
let asked = null;
fake("../xinsheng/models/kidDishesModel", {
  getRecentItems: async (childId, days, limit) => {
    asked = { days, limit };
    return childId === 10 ? [{ item_id: 5, times: 1 }, { item_id: 2, times: 2 }, { item_id: 7, times: 3 }] : [];
  },
  getOnSaleItems: async (centre) => { askedCentre = centre; return [5, 7, 8]; },
});
fake("../xinsheng/models/ratingModel", { getYummyItemIds: async () => [] });
let askedCentre;
fake("../raghav/models/menuModel", {
  getAvailableDishesByIds: async (ids) => ids.filter((id) => id !== 2).reverse().map((id) => ({ item_id: id, stall_id: 3 })),
});
fake("../raghav/services/menuService", {
  loadChildContext: async (childId) => (childId === 10 ? { childId } : null),
  buildDishCards: async (rows) => rows.map((r) => ({ card: { id: r.item_id, status: r.item_id === 7 ? "blocked_allergy" : "allowed", overBudget: r.item_id === 8 } })),
});

const express = require("express");
const app = express();
app.use("/api", require("../xinsheng/routes/kidDishesRoutes"));

const tokenFor = (id, role) => "Bearer " + jwt.sign({ id, role }, process.env.JWT_SECRET);

let failed = 0;
function check(passed, name) {
  console.log(`${passed ? "PASS" : "FAIL"}  ${name}`);
  if (!passed) failed++;
}

async function run() {
  let res = await request(app).get("/api/me/recent-dishes").set("Authorization", tokenFor(10, "child"));
  check(res.status === 200 && res.body.dishes.map((d) => d.id).join() === "5,7", "newest first, sold out dish dropped");
  check(res.body.dishes[1].timesOrdered === 3, "says how many times the kid had it");
  check(res.body.dishes[1].status === "blocked_allergy", "allergy lock still shows");
  check(res.body.dishes[0].stallId === 3, "each dish has its stall id");
  check(asked.days === 7 && asked.limit === 6, "looks back 7 days, up to 6 dishes");

  res = await request(app).get("/api/me/recent-dishes").set("Authorization", tokenFor(11, "child"));
  check(res.status === 200 && res.body.dishes.length === 0, "kid with no orders gets an empty list");

  check((await request(app).get("/api/me/recent-dishes").set("Authorization", tokenFor(1, "parent"))).status === 403, "parents can't use it");
  check((await request(app).get("/api/me/recent-dishes")).status === 401, "not logged in is rejected");

  // favourites
  res = await request(app).get("/api/me/dish-cards?ids=7,2,5,7,abc,-1").set("Authorization", tokenFor(10, "child"));
  check(res.status === 200 && res.body.dishes.map((d) => d.id).join() === "7,5", "favourites keep the saved order, skip sold out, bad and repeated ids");
  check(res.body.dishes[0].status === "blocked_allergy", "a favourite with an allergen still shows locked");
  res = await request(app).get("/api/me/dish-cards").set("Authorization", tokenFor(10, "child"));
  check(res.status === 200 && res.body.dishes.length === 0, "no ids gives no dishes");
  check((await request(app).get("/api/me/dish-cards?ids=5").set("Authorization", tokenFor(1, "parent"))).status === 403, "parents can't use favourites");

  // surprise me: 5 is fine, 7 has an allergen, 8 costs too much -> always 5
  res = await request(app).get("/api/me/surprise?centre=1").set("Authorization", tokenFor(10, "child"));
  check(res.status === 200 && res.body.dish.id === 5 && res.body.choices === 1, "surprise only picks a safe dish the kid can pay for");
  check(askedCentre === 1, "surprise looks in the picked hawker centre");
  await request(app).get("/api/me/surprise?centre=abc").set("Authorization", tokenFor(10, "child"));
  check(askedCentre === null, "a bad centre means all centres");
  res = await request(app).get("/api/me/surprise").set("Authorization", tokenFor(11, "child"));
  check(res.status === 200 && res.body.dish === null, "no profile gives no surprise");

  console.log(failed ? `\n${failed} failed` : "\nall passed");
  process.exitCode = failed ? 1 : 0;
}

run();
