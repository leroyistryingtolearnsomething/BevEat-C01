// Model: dishes a kid ordered before (order again) + what is on sale (surprise me)
const pool = require("../../config/db");

// dishes from the kid's orders in the last few days, newest first, with how many times they had it
async function getRecentItems(childId, days, limit) {
  const { rows } = await pool.query(
    `SELECT oi.item_id, COUNT(DISTINCT o.order_id)::int AS times, MAX(o.placed_at) AS last_at
     FROM order_items oi JOIN orders o ON o.order_id = oi.order_id
     WHERE o.child_id = $1 AND o.status <> 'cancelled'
       AND o.placed_at >= now() - make_interval(days => $2)
     GROUP BY oi.item_id
     ORDER BY last_at DESC
     LIMIT $3`,
    [childId, days, limit]
  );
  return rows;
}

// every dish on sale right now at an open stall, in one hawker centre (or all of them)
async function getOnSaleItems(centreId) {
  const { rows } = await pool.query(
    `SELECT m.item_id
     FROM menu_items m JOIN stalls s ON s.stall_id = m.stall_id
     WHERE m.is_available AND s.is_open AND ($1::int IS NULL OR s.centre_id = $1)`,
    [centreId]
  );
  return rows.map((r) => r.item_id);
}

module.exports = { getRecentItems, getOnSaleItems };
