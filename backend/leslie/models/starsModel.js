// Model: Stars rewards (migration 009, CB69-76..84). The maths lives in services/stars.js.
const pool = require("../../config/db");

const SG_DAY = (col) => `to_char(${col} AT TIME ZONE 'Asia/Singapore', 'YYYY-MM-DD')`;

class NotEnoughStars extends Error {
  constructor(balance, cost) {
    super("Not enough stars");
    this.balance = balance;
    this.cost = cost;
  }
}
class AlreadyOwned extends Error {}
// Mum's weekly spend limit (CB69-81, migration 010) would be passed
class OverWeeklyLimit extends Error {
  constructor(spent, cap, cost) {
    super("Over this week's star limit");
    this.spent = spent;
    this.cap = cap;
    this.cost = cost;
  }
}

// ---------- the kid + Mum's star rules ----------

// name, limit, birthday and the rules row (null columns when Mum hasn't saved any rules yet)
async function getKid(childId) {
  const { rows } = await pool.query(
    `SELECT c.child_id, u.display_name, c.parent_id, c.daily_limit, to_char(c.birthday, 'YYYY-MM-DD') AS birthday,
            r.child_id AS has_rules, r.stars_on, r.healthy_picks, r.new_veg, r.under_limit, r.cosmetics,
            r.real_treats, r.share_meal, r.weekly_cap, r.weekly_spend_cap, r.quests, r.quests_next,
            to_char(r.quests_from, 'YYYY-MM-DD') AS quests_from, r.birthday_treat_on, r.birthday_treat_limit
       FROM child_profiles c
       JOIN users u ON u.user_id = c.child_id
       LEFT JOIN child_star_rules r ON r.child_id = c.child_id
      WHERE c.child_id = $1`,
    [childId]
  );
  return rows[0];
}

// Saves the whole rules row (the controller merges Mum's change into the current rules first)
async function saveRules(childId, r) {
  await pool.query(
    `INSERT INTO child_star_rules (child_id, stars_on, healthy_picks, new_veg, under_limit, cosmetics, real_treats,
            share_meal, weekly_cap, quests, quests_next, quests_from, birthday_treat_on, birthday_treat_limit, weekly_spend_cap, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, now())
     ON CONFLICT (child_id) DO UPDATE SET
            stars_on = EXCLUDED.stars_on, healthy_picks = EXCLUDED.healthy_picks, new_veg = EXCLUDED.new_veg,
            under_limit = EXCLUDED.under_limit, cosmetics = EXCLUDED.cosmetics, real_treats = EXCLUDED.real_treats,
            share_meal = EXCLUDED.share_meal, weekly_cap = EXCLUDED.weekly_cap, quests = EXCLUDED.quests,
            quests_next = EXCLUDED.quests_next, quests_from = EXCLUDED.quests_from,
            birthday_treat_on = EXCLUDED.birthday_treat_on, birthday_treat_limit = EXCLUDED.birthday_treat_limit,
            weekly_spend_cap = EXCLUDED.weekly_spend_cap, updated_at = now()`,
    [childId, r.starsOn, r.healthyPicks, r.newVeg, r.underLimit, r.cosmetics, r.realTreats, r.shareMeal, r.weeklyCap,
      r.quests, r.questsNext, r.questsFrom, r.birthdayTreatOn, r.birthdayTreatLimit, r.weeklySpendCap ?? null]
  );
}

async function setBirthday(childId, birthday) {
  await pool.query(`UPDATE child_profiles SET birthday = $2 WHERE child_id = $1`, [childId, birthday]);
}

// ---------- what the kid ate ----------

// Collected orders only (CB69-76: stars come when the food is picked up), each with its dishes
// and the facts stars need: veg, fried, sugar, and whether it came from the drinks stall.
async function getCollectedOrders(childId) {
  const { rows } = await pool.query(
    `SELECT o.order_id, o.stall_id, s.name AS stall_name, ${SG_DAY("o.placed_at")} AS day,
            json_agg(json_build_object(
              'itemId', oi.item_id,
              'name', oi.item_name,
              'veg', COALESCE(to_jsonb(m) -> 'veg', '[]'::jsonb),
              'isFried', COALESCE(m.is_fried, false),
              'isLowSugar', COALESCE(m.is_low_sugar, false),
              'sugarG', m.sugar_g,
              'isDrink', s.cuisine = 'Drinks'
            ) ORDER BY oi.order_item_id) AS items
       FROM orders o
       JOIN stalls s ON s.stall_id = o.stall_id
       JOIN order_items oi ON oi.order_id = o.order_id
       LEFT JOIN menu_items m ON m.item_id = oi.item_id
      WHERE o.child_id = $1 AND o.status = 'collected'
      GROUP BY o.order_id, s.name
      ORDER BY o.placed_at`,
    [childId]
  );
  return rows.map((r) => ({
    orderId: r.order_id, stallId: r.stall_id, stallName: r.stall_name, day: r.day, items: r.items,
  }));
}

// Money spent per Singapore day (every order that wasn't cancelled), for budget days
async function getSpendByDay(childId) {
  const { rows } = await pool.query(
    `SELECT ${SG_DAY("placed_at")} AS day, SUM(total_amount) AS spent
       FROM orders
      WHERE child_id = $1 AND status <> 'cancelled'
      GROUP BY 1
      ORDER BY 1`,
    [childId]
  );
  return rows;
}

// ---------- the star ledger ----------

async function getEvents(childId) {
  const { rows } = await pool.query(
    `SELECT event_id, amount, kind, label, ref, to_char(day, 'YYYY-MM-DD') AS day, created_at
       FROM star_events WHERE child_id = $1
      ORDER BY day, event_id`,
    [childId]
  );
  return rows;
}

// Saves new awards. A ref that is already there is skipped, so two tabs syncing at once
// can't give the same stars twice. Returns the rows really added.
async function addAwards(childId, awards) {
  if (!awards.length) return [];
  const { rows } = await pool.query(
    `INSERT INTO star_events (child_id, amount, kind, label, ref, day)
     SELECT $1, a.amount, a.kind, a.label, a.ref, a.day::date
       FROM unnest($2::int[], $3::text[], $4::text[], $5::text[], $6::text[]) AS a(amount, kind, label, ref, day)
     ON CONFLICT (child_id, ref) DO NOTHING
     RETURNING event_id, amount, kind, label, ref, to_char(day, 'YYYY-MM-DD') AS day, created_at`,
    [childId, awards.map((a) => a.amount), awards.map((a) => a.kind), awards.map((a) => a.label),
      awards.map((a) => a.ref), awards.map((a) => a.day)]
  );
  return rows;
}

// Mum's weekly spend limit (CB69-81): stars spent since Monday + this cost must fit under it.
// week = { cap, from: that Monday "YYYY-MM-DD" }, or null for no limit. Runs inside the kid's lock.
async function checkWeek(client, childId, cost, week) {
  if (!week || week.cap === null || week.cap === undefined || cost <= 0) return;
  const { rows } = await client.query(
    `SELECT COALESCE(-SUM(amount), 0)::int AS spent_week FROM star_events
      WHERE child_id = $1 AND amount < 0 AND day >= $2`,
    [childId, week.from]
  );
  const spent = Number(rows[0].spent_week);
  if (spent + cost > week.cap) throw new OverWeeklyLimit(spent, week.cap, cost);
}

// Spending runs inside one transaction: lock the kid, read the balance, take the stars.
// Two quick taps: the second waits for the lock, then sees the stars the first one spent.
async function spend(childId, cost, work, week = null) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT 1 FROM child_profiles WHERE child_id = $1 FOR UPDATE", [childId]);
    const { rows } = await client.query(
      `SELECT COALESCE(SUM(amount), 0)::int AS balance FROM star_events WHERE child_id = $1`,
      [childId]
    );
    const balance = Number(rows[0].balance);
    if (cost > balance) throw new NotEnoughStars(balance, cost);
    await checkWeek(client, childId, cost, week);
    const result = await work(client, balance);
    await client.query("COMMIT");
    return { ...result, balance: balance - cost };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

const insertSpend = (client, childId, amount, kind, label, ref) =>
  client.query(
    `INSERT INTO star_events (child_id, amount, kind, label, ref) VALUES ($1, $2, $3, $4, $5)`,
    [childId, -amount, kind, label, ref]
  );

// ---------- Bao's wardrobe ----------

async function getItems(childId) {
  const { rows } = await pool.query(
    `SELECT item_key, equipped FROM child_star_items WHERE child_id = $1 ORDER BY bought_at`,
    [childId]
  );
  return rows;
}

// Free items every kid gets; the scarf goes straight on (Figma S6 "Mint scarf · Wearing")
async function giveFreeItems(childId, keys) {
  if (!keys.length) return;
  await pool.query(
    `INSERT INTO child_star_items (child_id, item_key, equipped)
     SELECT $1, k, true FROM unnest($2::text[]) AS k
     ON CONFLICT (child_id, item_key) DO NOTHING`,
    [childId, keys]
  );
}

// Buy an outfit (cost may be 0 for an unlocked one). Throws NotEnoughStars or AlreadyOwned.
async function buyItem(childId, item, week = null) {
  return spend(childId, item.cost, async (client) => {
    const added = await client.query(
      `INSERT INTO child_star_items (child_id, item_key) VALUES ($1, $2)
       ON CONFLICT (child_id, item_key) DO NOTHING RETURNING item_key`,
      [childId, item.key]
    );
    if (added.rowCount === 0) throw new AlreadyOwned();
    if (item.cost > 0) await insertSpend(client, childId, item.cost, "shop", `Bought ${item.name} for Bao`, `shop-${item.key}`);
    return { item: item.key };
  }, week);
}

// Mystery sticker pack: pick = (ownedSet) => sticker, chosen inside the lock
async function buyStickers(childId, cost, pick, week = null) {
  return spend(childId, cost, async (client) => {
    const owned = await client.query(
      `SELECT item_key FROM child_star_items WHERE child_id = $1 AND item_key LIKE 'sticker-%'`,
      [childId]
    );
    const packs = await client.query(
      `SELECT COUNT(*)::int AS n FROM star_events WHERE child_id = $1 AND ref LIKE 'stickers-%'`,
      [childId]
    );
    const sticker = pick(new Set(owned.rows.map((r) => r.item_key)));
    await client.query(
      `INSERT INTO child_star_items (child_id, item_key) VALUES ($1, $2) ON CONFLICT (child_id, item_key) DO NOTHING`,
      [childId, sticker.key]
    );
    await insertSpend(client, childId, cost, "shop", `Mystery sticker pack: ${sticker.name}`, `stickers-${Number(packs.rows[0].n) + 1}`);
    return { sticker };
  }, week);
}

// Put one item on in a slot (slotKeys = every item key for that slot), or take the slot off (key null)
async function equip(childId, key, slotKeys) {
  await pool.query(
    `UPDATE child_star_items SET equipped = (item_key = $2)
      WHERE child_id = $1 AND item_key = ANY($3::text[])`,
    [childId, key, slotKeys]
  );
}

// ---------- Share-a-Meal ----------

async function share(childId, stars, week = null) {
  return spend(childId, stars, async (client) => {
    const n = await client.query(
      `SELECT COUNT(*)::int AS n FROM star_events WHERE child_id = $1 AND kind = 'share'`,
      [childId]
    );
    await insertSpend(client, childId, stars, "share", "Share-a-Meal: gave stars to a student", `share-${Number(n.rows[0].n) + 1}`);
    return {};
  }, week);
}

// Stars every kid has given (one school for now)
async function sharedTotal() {
  const { rows } = await pool.query(`SELECT COALESCE(-SUM(amount), 0)::int AS stars FROM star_events WHERE kind = 'share'`);
  return Number(rows[0].stars);
}

// ---------- real treats ----------

async function getTreats(childId) {
  const { rows } = await pool.query(
    `SELECT treat_id, name, emoji, cost FROM star_treats WHERE child_id = $1 AND active ORDER BY cost, treat_id`,
    [childId]
  );
  return rows;
}

async function getTreat(childId, treatId) {
  const { rows } = await pool.query(
    `SELECT treat_id, name, emoji, cost FROM star_treats WHERE child_id = $1 AND treat_id = $2 AND active`,
    [childId, treatId]
  );
  return rows[0];
}

async function addTreat(childId, { name, emoji, cost }) {
  const { rows } = await pool.query(
    `INSERT INTO star_treats (child_id, name, emoji, cost) VALUES ($1, $2, $3, $4)
     RETURNING treat_id, name, emoji, cost`,
    [childId, name, emoji, cost]
  );
  return rows[0];
}

// Taken off the list (kept for old requests). Returns true if there was one to take off.
async function removeTreat(childId, treatId) {
  const { rowCount } = await pool.query(
    `UPDATE star_treats SET active = false WHERE child_id = $1 AND treat_id = $2 AND active`,
    [childId, treatId]
  );
  return rowCount > 0;
}

const REQUEST_SELECT = `
  SELECT q.request_id, q.child_id, u.display_name AS child_name, q.treat_id, q.name, q.emoji, q.cost,
         q.birthday_year, q.price, q.status, q.created_at, q.decided_at
    FROM star_treat_requests q
    JOIN child_profiles c ON c.child_id = q.child_id
    JOIN users u ON u.user_id = q.child_id`;

// The kid's latest asks (newest first), for "Waiting" / "Mum said yes" on Big Rewards
async function getRequests(childId, limit = 20) {
  const { rows } = await pool.query(
    `${REQUEST_SELECT} WHERE q.child_id = $1 ORDER BY q.created_at DESC, q.request_id DESC LIMIT $2`,
    [childId, limit]
  );
  return rows;
}

async function getPendingForParent(parentId) {
  const { rows } = await pool.query(
    `${REQUEST_SELECT} WHERE c.parent_id = $1 AND q.status = 'pending' ORDER BY q.created_at DESC`,
    [parentId]
  );
  return rows;
}

// Kids of this parent with a birthday tomorrow (the reminder), as { child_id, display_name, birthday }
async function getKidsWithBirthdays(parentId) {
  const { rows } = await pool.query(
    `SELECT c.child_id, u.display_name, to_char(c.birthday, 'YYYY-MM-DD') AS birthday
       FROM child_profiles c JOIN users u ON u.user_id = c.child_id
      WHERE c.parent_id = $1 AND c.birthday IS NOT NULL`,
    [parentId]
  );
  return rows;
}

// A kid asks for a treat / the birthday treat. Throws the 23505 unique error if already asked.
async function addRequest(childId, { treatId = null, name, emoji, cost = 0, birthdayYear = null, price = null }) {
  const { rows } = await pool.query(
    `INSERT INTO star_treat_requests (child_id, treat_id, name, emoji, cost, birthday_year, price)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING request_id, status, created_at`,
    [childId, treatId, name, emoji, cost, birthdayYear, price]
  );
  return rows[0];
}

// Mum says yes or no. A yes takes the stars in the same transaction (birthday treats cost none).
// Returns the updated row, null when the request isn't this parent's, or { stale: row } when
// it was already answered. Throws NotEnoughStars if the kid has spent the stars since asking.
// weekFrom = this week's Monday, for Mum's weekly spend limit (the limit comes with the row).
async function decideRequest(requestId, parentId, decision, weekFrom) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const found = await client.query(
      `SELECT q.request_id, q.child_id, q.name, q.cost, q.status, r.weekly_spend_cap
         FROM star_treat_requests q JOIN child_profiles c ON c.child_id = q.child_id
         LEFT JOIN child_star_rules r ON r.child_id = q.child_id
        WHERE q.request_id = $1 AND c.parent_id = $2
        FOR UPDATE OF q`,
      [requestId, parentId]
    );
    const req = found.rows[0];
    if (!req) { await client.query("ROLLBACK"); return null; }
    if (req.status !== "pending") { await client.query("ROLLBACK"); return { stale: req }; }

    if (decision === "approved" && req.cost > 0) {
      await client.query("SELECT 1 FROM child_profiles WHERE child_id = $1 FOR UPDATE", [req.child_id]);
      const bal = await client.query(
        `SELECT COALESCE(SUM(amount), 0)::int AS balance FROM star_events WHERE child_id = $1`,
        [req.child_id]
      );
      const balance = Number(bal.rows[0].balance);
      if (req.cost > balance) throw new NotEnoughStars(balance, req.cost);
      const cap = req.weekly_spend_cap === null || req.weekly_spend_cap === undefined ? null : Number(req.weekly_spend_cap);
      await checkWeek(client, req.child_id, req.cost, { cap, from: weekFrom });
      await insertSpend(client, req.child_id, req.cost, "treat", `Treat: ${req.name}`, `treat-${req.request_id}`);
    }
    const { rows } = await client.query(
      `UPDATE star_treat_requests SET status = $2, decided_at = now() WHERE request_id = $1
       RETURNING request_id, child_id, name, cost, status, decided_at`,
      [requestId, decision]
    );
    await client.query("COMMIT");
    return rows[0];
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

module.exports = {
  NotEnoughStars, AlreadyOwned, OverWeeklyLimit,
  getKid, saveRules, setBirthday, getCollectedOrders, getSpendByDay, getEvents, addAwards,
  getItems, giveFreeItems, buyItem, buyStickers, equip, share, sharedTotal,
  getTreats, getTreat, addTreat, removeTreat, getRequests, getPendingForParent, getKidsWithBirthdays,
  addRequest, decideRequest,
};
