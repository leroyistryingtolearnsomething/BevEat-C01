import { useEffect, useState } from "react";
import { getRecentDishes } from "../api.js";
import DishCard from "./menu/DishCard.jsx";
import "../kidDishes.css";

// kid home: dishes I had this week, tap one to open it and add it to the tray again.
// same dish cards as the menu so a dish Mum locked today still looks locked
export default function OrderAgainCard({ token }) {
  const [dishes, setDishes] = useState([]);

  useEffect(() => {
    getRecentDishes(token).then((d) => setDishes(d.dishes)).catch(() => {}); // just hide the row if it fails
  }, [token]);

  if (dishes.length === 0) return null; // nothing ordered this week, no row

  return (
    <section className="kd-row">
      <h2>Order again</h2>
      <div className="hk-pics__row">
        {dishes.map((d) => (
          <div key={d.id} className="hk-pics__card">
            <DishCard dish={d} />
            <p className="kd-times">
              {d.yummy && <span className="kd-yummy">👍 Yummy · </span>}
              {d.timesOrdered === 1 ? "Had it once" : `Had it ${d.timesOrdered} times`} this week
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
