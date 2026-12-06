// My lunch week: days are built right (Singapore dates, empty days, totals). Run with: npm test
const { sgToday, daysBefore, buildWeek } = require("../xinsheng/services/lunchWeek");

let failed = 0;
function check(passed, name) {
  console.log(`${passed ? "PASS" : "FAIL"}  ${name}`);
  if (!passed) failed++;
}

check(sgToday(new Date("2026-12-05T17:30:00Z")) === "2026-12-06", "1:30am in Singapore is already the next day");
check(daysBefore("2026-12-02", 3) === "2026-11-29", "going back crosses the month");

const rows = [
  { order_id: 1, day: "2026-11-29", time: "12:01", stall_name: "Old", total_amount: "9.00", items: [] }, // 7 days ago, not in the week
  { order_id: 2, day: "2026-12-01", time: "12:10", stall_name: "Ah Hock", total_amount: "3.50", items: [{ name: "Chicken rice", qty: 1 }] },
  { order_id: 3, day: "2026-12-01", time: "12:20", stall_name: "Drinks", total_amount: "1.20", items: [{ name: "Milo", qty: 1 }] },
  { order_id: 4, day: "2026-12-06", time: "11:55", stall_name: "Prata", total_amount: "2.10", items: [{ name: "Plain prata", qty: 2 }] },
];
const week = buildWeek(rows, "2026-12-06");
check(week.days.length === 7 && week.days[0].date === "2026-11-30" && week.days[6].date === "2026-12-06", "7 days, oldest first, ends today");
check(week.days[1].orders.length === 2 && week.days[1].spent === 4.7, "two orders on one day add up");
check(week.days[0].orders.length === 0 && week.days[0].spent === 0, "a day with no lunch is still there");
check(week.weekSpent === 6.8, "week total leaves out older orders");
check(week.days[6].orders[0].items[0].qty === 2, "items come through");

console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exitCode = failed ? 1 : 0;
