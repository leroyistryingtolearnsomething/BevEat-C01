import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getStallOrders } from "../api.js";
import { clearSession, getSession } from "../session.js";
import AppIcon from "../components/AppIcon.jsx";
import Icon from "../components/Icon.jsx";

// Hawker landing page. For now it only lists today's orders for the stall (GET /api/stall/orders);
// marking ready and collecting by code come next.
export default function HawkerHome() {
  const navigate = useNavigate();
  const { token, name } = getSession();
  const [orders, setOrders] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    getStallOrders(token)
      .then((d) => setOrders(d.orders))
      .catch((err) => setError(err.message));
  }, [token]);

  const logOut = () => {
    clearSession();
    navigate("/", { replace: true });
  };

  return (
    <main className="screen parent hawker">
      <AppIcon hawker />
      <h1>Hello, {name}</h1>
      <p className="lead">Today's orders for your stall.</p>

      <section className="stack" aria-label="Orders">
        {error && <p className="form-error" role="alert">{error}</p>}
        {orders && !orders.length && <p className="lead">No orders yet today.</p>}
        {orders?.map((o) => (
          <article className="card" key={o.orderId}>
            <h2>#{o.queueNumber}</h2>
            <p className="card__lead">{o.stallName} · {o.ready ? "Ready" : "Cooking"}</p>
          </article>
        ))}
      </section>

      <button type="button" className="btn btn--outline" onClick={logOut}>
        <Icon name="logOut" size={20} /> Log out
      </button>
    </main>
  );
}
