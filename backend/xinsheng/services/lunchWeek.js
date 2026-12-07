// My lunch week: turn the kid's order rows into 7 days (oldest first), empty days included

// "2026-12-06" in Singapore time
const sgToday = (now = new Date()) => now.toLocaleDateString("en-CA", { timeZone: "Asia/Singapore" });

// "2026-12-06" minus 2 days -> "2026-12-04"
function daysBefore(date, n) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
}

const round2 = (n) => Math.round(n * 100) / 100;

// rows: { order_id, day, time, stall_name, total_amount, items: [{ name, qty }] }
function buildWeek(rows, today) {
  const days = [];
  for (let i = 6; i >= 0; i--) days.push({ date: daysBefore(today, i), spent: 0, orders: [] });
  const byDate = new Map(days.map((d) => [d.date, d]));
  for (const r of rows) {
    const day = byDate.get(r.day);
    if (!day) continue; // outside the week
    day.orders.push({ orderId: r.order_id, time: r.time, stallName: r.stall_name, total: Number(r.total_amount), items: r.items });
    day.spent = round2(day.spent + Number(r.total_amount));
  }
  return { days, weekSpent: round2(days.reduce((sum, d) => sum + d.spent, 0)) };
}

module.exports = { sgToday, daysBefore, buildWeek };
