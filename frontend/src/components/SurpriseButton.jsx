import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { getSurprise } from "../api.js";
import "../kidDishes.css";

// kid home: can't decide? the server picks a random dish that's safe for me and that I can pay for
export default function SurpriseButton({ token, centre }) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  function surprise() {
    setBusy(true);
    setMsg("");
    getSurprise(token, centre)
      .then(({ dish }) => {
        if (dish) navigate(`/kid/dishes/${dish.id}`, { state: { img: dish.imageUrl, name: dish.name, price: dish.price, status: dish.status, stallId: dish.stallId } });
        else setMsg("Nothing safe you can buy right now. Try another hawker centre!");
      })
      .catch(() => setMsg("Oops, try again!"))
      .finally(() => setBusy(false));
  }

  return (
    <div className="kd-surprise">
      <button type="button" className="kd-surprise__btn" onClick={surprise} disabled={busy}>
        🎲 {busy ? "Picking…" : "Can't decide? Surprise me!"}
      </button>
      {msg && <p className="kd-surprise__msg" role="status">{msg}</p>}
    </div>
  );
}
