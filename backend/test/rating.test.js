// Rate my lunch (GET/PUT /api/orders/:orderId/rating) + 👍 dishes first in order again
// models are fakes, so no Supabase is needed. Run with: npm test

process.env.JWT_SECRET = "test-secret";

const jwt = require("jsonwebtoken");
const request = require("supertest");

const fake = (path, exports) => {
  const p = require.resolve(path);
  require.cache[p] = { id: p, filename: p, loaded: true, exports };
};

// order 1: kid 10, collected. order 2: kid 10, not collected yet. order 3: kid 12
const orders = {
  1: { order_id: 1, child_id: 10, collected_at: new Date() },
  2: { order_id: 2, child_id: 10, collected_at: null },
  3: { order_id: 3, child_id: 12, collected_at: new Date() },
};
const ratings = {};
let tableMissing = false;
const noTable = () => Object.assign(new Error("no table"), { code: "42P01" });
fake("../xinsheng/models/orderQueueModel", { getOrder: async (id) => orders[id] });
fake("../xinsheng/models/ratingModel", {
  NO_TABLE: "42P01",
  getRating: async (id) => (id in ratings ? ratings[id] : null),
  saveRating: async (id, _child, yummy) => { if (tableMissing) throw noTable(); ratings[id] = yummy; },
  getYummyItemIds: async () => [7], // kid said dish 7 was yummy
});
fake("../xinsheng/models/kidDishesModel", {
  getRecentItems: async () => [{ item_id: 5, times: 1 }, { item_id: 7, times: 2 }],
});
fake("../raghav/models/menuModel", {
  getAvailableDishesByIds: async (ids) => ids.map((id) => ({ item_id: id, stall_id: 1 })),
});
fake("../raghav/services/menuService", {
  loadChildContext: async (childId) => ({ childId }),
  buildDishCards: async (rows) => rows.map((r) => ({ card: { id: r.item_id, status: "allowed" } })),
});

const express = require("express");
const app = express();
app.use(express.json());
app.use("/api", require("../xinsheng/routes/kidDishesRoutes"));

const kid = "Bearer " + jwt.sign({ id: 10, role: "child" }, process.env.JWT_SECRET);

let failed = 0;
function check(passed, name) {
  console.log(`${passed ? "PASS" : "FAIL"}  ${name}`);
  if (!passed) failed++;
}

async function run() {
  let res = await request(app).get("/api/orders/1/rating").set("Authorization", kid);
  check(res.status === 200 && res.body.yummy === null, "not rated yet gives null");

  res = await request(app).put("/api/orders/1/rating").set("Authorization", kid).send({ yummy: true });
  check(res.status === 200 && ratings[1] === true, "kid can say 👍");
  res = await request(app).put("/api/orders/1/rating").set("Authorization", kid).send({ yummy: false });
  check(res.status === 200 && ratings[1] === false, "kid can change it to 👎");

  check((await request(app).put("/api/orders/1/rating").set("Authorization", kid).send({ yummy: "yes" })).status === 400, "yummy has to be true or false");
  check((await request(app).put("/api/orders/2/rating").set("Authorization", kid).send({ yummy: true })).status === 409, "can't rate before getting the food");
  check((await request(app).put("/api/orders/3/rating").set("Authorization", kid).send({ yummy: true })).status === 404, "can't rate someone else's order");
  check((await request(app).put("/api/orders/abc/rating").set("Authorization", kid).send({ yummy: true })).status === 400, "bad order id");

  tableMissing = true;
  check((await request(app).put("/api/orders/1/rating").set("Authorization", kid).send({ yummy: true })).status === 503, "table not made yet gives a clear error");
  tableMissing = false;

  res = await request(app).get("/api/me/recent-dishes").set("Authorization", kid);
  check(res.body.dishes.map((d) => d.id).join() === "7,5" && res.body.dishes[0].yummy === true, "order again puts 👍 dishes first");

  console.log(failed ? `\n${failed} failed` : "\nall passed");
  process.exitCode = failed ? 1 : 0;
}

run();
