// Model: dishes a kid ordered before (order again) + what is on sale (surprise me) + my lunch week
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

// my lunch week: the kid's orders since the start of the day 6 days ago (Singapore time), with what was in them
async function getWeekOrders(childId) {
  const { rows } = await pool.query(
    `SELECT o.order_id, o.total_amount, s.name AS stall_name,
            to_char(o.placed_at AT TIME ZONE 'Asia/Singapore', 'YYYY-MM-DD') AS day,
            to_char(o.placed_at AT TIME ZONE 'Asia/Singapore', 'HH24:MI') AS time,
            json_agg(json_build_object('name', oi.item_name, 'qty', oi.quantity) ORDER BY oi.order_item_id) AS items
     FROM orders o
     JOIN stalls s ON s.stall_id = o.stall_id
     JOIN order_items oi ON oi.order_id = o.order_id
     WHERE o.child_id = $1 AND o.status <> 'cancelled'
       AND o.placed_at >= (date_trunc('day', now() AT TIME ZONE 'Asia/Singapore') - interval '6 days') AT TIME ZONE 'Asia/Singapore'
     GROUP BY o.order_id, s.name
     ORDER BY o.placed_at`,
    [childId]
  );
  return rows;
}

module.exports = { getRecentItems, getOnSaleItems, getWeekOrders };
