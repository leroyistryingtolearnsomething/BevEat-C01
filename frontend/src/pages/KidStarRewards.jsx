import { useState } from "react";
import { askBirthdayTreat, askStarTreat, getStarRewards, shareStars } from "../api.js";
import KidTabs from "../components/KidTabs.jsx";
import { StarsHeader, useKidStars } from "./KidStars.jsx";
import "../stars.css";

// Big Rewards (Figma S8), Leslie, CB69-80 / CB69-81: Mum's real treats (she says yes before
// any stars come off), the birthday treat voucher, and Share-a-Meal.
export default function KidStarRewards() {
  const { data, error, reload, token } = useKidStars(getStarRewards);
  const [msg, setMsg] = useState({ text: "", err: false });
  const [busy, setBusy] = useState("");

  async function act(key, call, okText) {
    setBusy(key);
    setMsg({ text: "", err: false });
    try {
      await call();
      setMsg({ text: okText, err: false });
      await reload();
    } catch (err) {
      setMsg({ text: err.message, err: true });
    } finally {
      setBusy("");
    }
  }

  if (error) return <main className="screen kid home-kid st"><p role="alert">{error}</p></main>;
  if (!data) return <main className="screen kid home-kid st"><p>Loading…</p></main>;
  const { share, birthday } = data;
  const mealPct = ((share.schoolStars % share.mealStars) / share.mealStars) * 100;

  return (
    <main className="screen kid home-kid st">
      <StarsHeader title="Big Rewards" sub="Real treats need Mum's OK first" balance={data.balance} back="/kid/stars" />
      {!data.starsOn && <p className="st-note">Mum has turned stars off for now.</p>}
      {msg.text && <p className={msg.err ? "st-note st-note--err" : "st-note st-note--ok"} role={msg.err ? "alert" : "status"}>{msg.text}</p>}

      {birthday && (
        <section className="st-bday st-bday--card" aria-label="Birthday treat">
          <span aria-hidden="true">🎂</span>
          <div>
            <strong>Birthday treat voucher</strong>
            {birthday.request ? (
              <p>{birthday.request.emoji} {birthday.request.name}: {statusText(birthday.request.status)}</p>
            ) : (
              <>
                <p>Free! Pick one (up to ${birthday.limit.toFixed(2)}). Mum says yes first.</p>
                <div className="st-bday__options">
                  {birthday.options.map((o) => (
                    <button key={o.key} type="button" className="st-btn st-btn--white" disabled={!!busy}
                      onClick={() => act(o.key, () => askBirthdayTreat(token, o.key), `Sent to Mum: ${o.name}`)}>
                      {o.emoji} {o.name}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </section>
      )}

      <section>
        <h2 className="st-h2">Mum's treats for {data.childName}</h2>
        {!data.treatsOn && <p className="st-note">Mum has turned real treats off for now.</p>}
        {data.treats.length === 0 && <p className="hk-sub">No treats yet. Ask Mum to add some!</p>}
        <ul className="st-treats">
          {data.treats.map((t) => {
            const pending = t.request?.status === "pending";
            const short = Math.max(0, t.cost - data.balance);
            return (
              <li key={t.id} className="st-treat">
                <span className="st-treat__icon" aria-hidden="true">{t.emoji}</span>
                <div className="st-treat__text">
                  <p className="st-quest__title">{t.name}</p>
                  <div className="st-bar st-bar--thin"><span style={{ width: `${Math.min(100, (data.balance / t.cost) * 100)}%` }} /></div>
                  <p className="st-small">
                    {t.cost} ⭐{t.request && !pending ? ` · Last time: ${statusText(t.request.status)}` : ""}
                  </p>
                </div>
                {pending ? (
                  <span className="st-tag st-tag--wait">⏳ Waiting</span>
                ) : short > 0 ? (
                  <span className="st-tag">Save up · {short} to go</span>
                ) : (
                  <button type="button" className="st-btn st-btn--dark st-btn--small" disabled={!data.treatsOn || !data.starsOn || !!busy}
                    onClick={() => act(`t${t.id}`, () => askStarTreat(token, t.id), `Asked Mum for "${t.name}"!`)}>Ask Mum</button>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      <section className="st-share" aria-label="Share-a-Meal">
        <h2>💛 Share-a-Meal</h2>
        <p className="st-small">{share.mealStars} ⭐ from kids = 1 hawker meal for a student who needs one</p>
        <div className="st-bar"><span style={{ width: `${mealPct}%` }} /></div>
        <p className="st-small">Our school: <strong>{share.schoolMeals} meal{share.schoolMeals === 1 ? "" : "s"}</strong> so far · you gave {share.mine} ⭐</p>
        <button type="button" className="st-btn st-btn--dark" disabled={!data.shareOn || !data.starsOn || data.balance < share.step || !!busy}
          onClick={() => act("share", () => shareStars(token, share.step), `Thank you! You gave ${share.step} stars.`)}>
          Give {share.step} ⭐
        </button>
        {!data.shareOn && <p className="st-small">Mum has turned Share-a-Meal off.</p>}
      </section>
      <KidTabs active="stars" />
    </main>
  );
}

const statusText = (s) => (s === "approved" ? "Mum said yes! 🎉" : s === "denied" ? "Not this time" : "waiting for Mum");
