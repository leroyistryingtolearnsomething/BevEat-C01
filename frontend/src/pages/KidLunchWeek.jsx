import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getLunchWeek } from "../api.js";
import { clearSession, getSession } from "../session.js";
import BackButton from "../components/BackButton.jsx";
import "./kidMenu.css";
import "../kidDishes.css";

// "2026-12-06" -> "Sun 6 Dec"
const dayName = (date) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).replace(",", "");

// "13:05" -> "1:05pm"
function timeText(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")}${h < 12 ? "am" : "pm"}`;
}

// kid page: what I ate each day this week and how much I spent
export default function KidLunchWeek() {
  const { token } = getSession();
  const navigate = useNavigate();
  const [week, setWeek] = useState(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    getLunchWeek(token)
      .then(setWeek)
      .catch((e) => {
        if (e.status === 401) {
          clearSession();
          navigate("/kid/login", { replace: true });
        } else setErr(e.message);
      });
  }, []);

  return (
    <main className="screen kid km-screen lunch-week">
      <header className="pickup__head">
        <BackButton to="/kid/home" />
        <h1 className="km-h2">My lunch week</h1>
      </header>
      {err && <p className="km-lead" role="alert">{err}</p>}
      {!week && !err && <p className="km-lead">Loading…</p>}
      {week && (
        <>
          <p className="kd-week__total">
            This week I spent <strong>${week.weekSpent.toFixed(2)}</strong>
          </p>
          {/* newest day at the top */}
          {[...week.days].reverse().map((d, i) => (
            <section key={d.date} className="kd-day">
              <div className="kd-day__head">
                <h2>{i === 0 ? "Today" : dayName(d.date)}</h2>
                {d.orders.length > 0 && <span className="kd-day__spent">${d.spent.toFixed(2)}</span>}
              </div>
              {d.orders.length === 0 ? (
                <p className="kd-day__none">No lunch bought</p>
              ) : (
                d.orders.map((o) => (
                  <div key={o.orderId} className="kd-day__order">
                    <p className="kd-day__stall">{o.stallName} · {timeText(o.time)}</p>
                    <p>{o.items.map((it) => (it.qty > 1 ? `${it.qty}× ${it.name}` : it.name)).join(", ")}</p>
                  </div>
                ))
              )}
            </section>
          ))}
        </>
      )}
    </main>
  );
}
