import { useEffect, useState } from "react";
import { getOrderRating, rateOrder } from "../api.js";
import "../kidDishes.css";

// pickup page, after "Order received": was it yummy? 👍 dishes go first in "Order again"
export default function RateLunch({ token, orderId }) {
  const [yummy, setYummy] = useState(null); // null = not rated yet
  const [err, setErr] = useState("");

  useEffect(() => {
    getOrderRating(token, orderId).then((r) => setYummy(r.yummy)).catch(() => {});
  }, [orderId]);

  function rate(value) {
    setErr("");
    const before = yummy;
    setYummy(value); // show it straight away
    rateOrder(token, orderId, value).catch((e) => { setYummy(before); setErr(e.message); });
  }

  return (
    <div className="kd-rate">
      <p className="kd-rate__q">Was it yummy?</p>
      <div className="kd-rate__btns">
        <button type="button" className={`kd-rate__btn${yummy === true ? " kd-rate__btn--on" : ""}`} onClick={() => rate(true)} aria-pressed={yummy === true}>
          👍 Yummy!
        </button>
        <button type="button" className={`kd-rate__btn${yummy === false ? " kd-rate__btn--on" : ""}`} onClick={() => rate(false)} aria-pressed={yummy === false}>
          👎 Not really
        </button>
      </div>
      {yummy !== null && !err && <p className="kd-rate__thanks">Thanks for telling us!</p>}
      {err && <p className="kd-rate__thanks" role="alert">{err}</p>}
    </div>
  );
}
