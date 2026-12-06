// Model: kid's 👍 / 👎 for an order (order_ratings, SQL at the bottom of db/schema_requests.sql)
const pool = require("../../config/db");

const NO_TABLE = "42P01"; // table not made yet in Supabase

async function getRating(orderId) {
  try {
    const { rows } = await pool.query(`SELECT yummy FROM order_ratings WHERE order_id = $1`, [orderId]);
    return rows[0] ? rows[0].yummy : null;
  } catch (err) {
    if (err.code === NO_TABLE) return null;
    throw err;
  }
}

// rating again just changes it
async function saveRating(orderId, childId, yummy) {
  await pool.query(
    `INSERT INTO order_ratings (order_id, child_id, yummy) VALUES ($1, $2, $3)
     ON CONFLICT (order_id) DO UPDATE SET yummy = EXCLUDED.yummy, rated_at = now()`,
    [orderId, childId, yummy]
  );
}

// dishes from orders the kid said were yummy (for order again), empty if the table isn't there yet
async function getYummyItemIds(childId) {
  try {
    const { rows } = await pool.query(
      `SELECT DISTINCT oi.item_id
       FROM order_ratings r JOIN order_items oi ON oi.order_id = r.order_id
       WHERE r.child_id = $1 AND r.yummy`,
      [childId]
    );
    return rows.map((r) => r.item_id);
  } catch (err) {
    if (err.code === NO_TABLE) return [];
    throw err;
  }
}

module.exports = { getRating, saveRating, getYummyItemIds, NO_TABLE };
