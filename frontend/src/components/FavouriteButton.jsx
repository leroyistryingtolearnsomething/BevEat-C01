import { useState } from "react";
import { getSession } from "../session.js";
import { loadFavs, saveFavs, toggleFav } from "../favourites.js";
import "../kidDishes.css";

// dish page: star to save the dish to "My favourites" on kid home
export default function FavouriteButton({ itemId }) {
  const { token } = getSession();
  const [favs, setFavs] = useState(() => loadFavs(token));
  const saved = favs.includes(itemId);

  function tap() {
    const next = toggleFav(favs, itemId);
    saveFavs(token, next);
    setFavs(next);
  }

  return (
    <button type="button" className={`kd-fav${saved ? " kd-fav--on" : ""}`} onClick={tap} aria-pressed={saved}>
      {saved ? "⭐ In my favourites" : "☆ Save to my favourites"}
    </button>
  );
}
