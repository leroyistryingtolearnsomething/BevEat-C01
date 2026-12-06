// Model: dishes a kid ordered before (for "Order again" on kid home)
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

module.exports = { getRecentItems };
