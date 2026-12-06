import { useEffect, useState } from "react";
import { getDishCards } from "../api.js";
import { loadFavs } from "../favourites.js";
import DishCard from "./menu/DishCard.jsx";
import "../kidDishes.css";

// kid home: dishes I starred on the dish page. the server still checks each one,
// so a favourite that's locked today shows locked, and sold out ones are left out
export default function FavouritesCard({ token }) {
  const [dishes, setDishes] = useState([]);

  useEffect(() => {
    const ids = loadFavs(token);
    if (ids.length === 0) return;
    getDishCards(token, ids).then((d) => setDishes(d.dishes)).catch(() => {});
  }, [token]);

  if (dishes.length === 0) return null;

  return (
    <section className="kd-row">
      <h2>My favourites ⭐</h2>
      <div className="hk-pics__row">
        {dishes.map((d) => (
          <div key={d.id} className="hk-pics__card"><DishCard dish={d} /></div>
        ))}
      </div>
    </section>
  );
}
