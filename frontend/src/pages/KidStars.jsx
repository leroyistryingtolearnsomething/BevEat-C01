import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { getMyStars } from "../api.js";
import { clearSession, getSession } from "../session.js";
import KidTabs from "../components/KidTabs.jsx";
import BackButton from "../components/BackButton.jsx";
import DressedBao from "../components/DressedBao.jsx";
import TransitionLink from "../components/TransitionLink.jsx";
import "../stars.css";

// Stars rewards, kid side (Leslie, CB69-76 / 78 / 79, Figma S1 My Stars, S4 Food Quests, S5 Stars earned).
// The minigames (S2 Star Arcade, S3 Rainbow Plate) are left out on purpose.

export const StarPill = ({ n }) => <span className="st-pill" aria-label={`${n} stars`}>⭐ {n}</span>;

// Header used on every Stars page: back arrow (inner pages), title, subtitle, star balance
export function StarsHeader({ title, sub, balance, back }) {
  return (
    <header className="hk-header st-header">
      {back && <BackButton to={back} />}
      <div>
        <h1>{title}</h1>
        {sub && <p className="hk-sub">{sub}</p>}
      </div>
      {balance !== undefined && <StarPill n={balance} />}
    </header>
  );
}

// Loads one Stars endpoint for the logged-in kid; a dead login goes back to the kid log in
export function useKidStars(load, deps = []) {
  const { token } = getSession();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const reload = () =>
    load(token)
      .then(setData)
      .catch((err) => {
        if (err.status === 401) { clearSession(); navigate("/kid/login", { replace: true }); }
        else setError(err.message);
      });
  useEffect(() => { reload(); }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  return { data, setData, error, reload, token };
}

export default function KidStars() {
  // the "+18 stars!" screen: kept from the answer that brought new stars, even if a second load
  // straight after (which finds nothing new) lands first
  const [party, setParty] = useState(null);
  const { data, error } = useKidStars((token) =>
    getMyStars(token).then((d) => {
      if (d.newly.length) setParty(d);
      return d;
    })
  );

  if (error) return <main className="screen kid home-kid st"><p role="alert">{error}</p><KidTabs active="stars" /></main>;
  if (!data) return <main className="screen kid home-kid st"><p>Loading…</p><KidTabs active="stars" /></main>;

  const done = data.quests.filter((q) => q.done).length;

  return (
    <main className="screen kid home-kid st">
      <div className="blob blob--sun" aria-hidden="true" />
      <StarsHeader title="My Stars" sub={`Hi ${data.child.name}! Bao is hungry for stars`} balance={data.balance} />

      {!data.starsOn && <p className="st-note">Mum has turned stars off for now. Your stars are safe!</p>}

      <section className="st-level" aria-label="My level">
        <DressedBao avatar={data.avatar} size={110} />
        <div className="st-level__text">
          <p className="st-kicker">Level {data.level.level} · {data.level.name}</p>
          <p className="st-big">{data.balance} <span>stars</span></p>
          <div className="st-bar" role="progressbar" aria-label="To the next level" aria-valuemin={0} aria-valuemax={100}
            aria-valuenow={Math.round(data.level.progress * 100)}>
            <span style={{ width: `${data.level.progress * 100}%` }} />
          </div>
          <p className="st-small">{data.level.nextAt ? `${data.level.toNext} more to Level ${data.level.level + 1}` : "Top level!"}</p>
          {data.streak > 1 && <span className="st-chip">🔥 {data.streak}-day healthy streak</span>}
        </div>
      </section>

      {data.birthday && !data.birthday.request && (
        <Link to="/kid/stars/rewards" className="st-bday">
          <span aria-hidden="true">🎂</span>
          <div><strong>Happy birthday, {data.child.name}!</strong><p>Pick a free birthday treat. It lasts till {shortDay(data.birthday.until)}.</p></div>
          <span aria-hidden="true">›</span>
        </Link>
      )}

      <section className="st-card">
        <div className="hk-row-head"><h2>Today's quests</h2><span className="st-small">{done} of {data.quests.length} done</span></div>
        <QuestList quests={data.quests} />
      </section>

      <section>
        <h2 className="st-h2">Ways to earn and spend</h2>
        <div className="st-tiles">
          <Tile to="/kid/stars/quests" colour="mint" icon="🗺️" title="Food Quests" text="Quests + Veggie Passport" />
          <Tile to="/kid/stars/shop" colour="lavender" icon="🛍️" title="Star Shop" text="Outfits for Bao" />
          <Tile to="/kid/stars/room" colour="sky" icon="🏠" title="Bao's Room" text="Dress up + badges" />
          <Tile to="/kid/stars/rewards" colour="coral" icon="🎁" title="Big Rewards" text="Mum's treats + Share-a-Meal" />
        </div>
      </section>

      <section className="st-card">
        <h2>My star history</h2>
        {data.history.length === 0
          ? <p className="hk-sub">Collect a healthy lunch to earn your first stars!</p>
          : <History rows={data.history} />}
      </section>

      {party && <StarsEarned data={party} onClose={() => setParty(null)} />}
      <KidTabs active="stars" />
    </main>
  );
}

const shortDay = (d) => new Date(`${d}T00:00:00`).toLocaleDateString("en-SG", { day: "numeric", month: "short" });

function Tile({ to, colour, icon, title, text }) {
  return (
    <TransitionLink to={to} className={`st-tile st-tile--${colour}`}>
      <span className="st-tile__icon" aria-hidden="true">{icon}</span>
      <strong>{title}</strong>
      <span>{text}</span>
    </TransitionLink>
  );
}

export function QuestList({ quests }) {
  return (
    <ul className="st-quests">
      {quests.map((q) => (
        <li key={q.key} className={q.done ? "st-quest st-quest--done" : "st-quest"}>
          <span className="st-quest__icon" aria-hidden="true">{q.icon}</span>
          <div>
            <p className="st-quest__title">{q.title}</p>
            <p className="st-small">{q.goal ? `${q.hint} · ${q.count}/${q.goal}` : q.hint}</p>
            {q.goal && <div className="st-bar st-bar--thin"><span style={{ width: `${(q.count / q.goal) * 100}%` }} /></div>}
          </div>
          <span className="st-reward">{q.done ? "✓ " : ""}+{q.stars} ⭐</span>
        </li>
      ))}
    </ul>
  );
}

export function History({ rows }) {
  return (
    <ul className="st-history">
      {rows.map((h) => (
        <li key={h.id}>
          <span className="st-small">{shortDay(h.day)}</span>
          <span className="st-history__label">{h.label}</span>
          <strong className={h.amount < 0 ? "st-minus" : h.amount === 0 ? "st-zero" : "st-plus"}>{h.amount > 0 ? `+${h.amount}` : h.amount}</strong>
        </li>
      ))}
    </ul>
  );
}

// Figma S5: the yellow "+18 stars!" screen after a collected meal
function StarsEarned({ data, onClose }) {
  const gained = data.newly.reduce((n, e) => n + e.amount, 0);
  const levelledUp = data.levelBefore < data.level.level;
  return (
    <div className="st-party" role="dialog" aria-modal="true" aria-label={`You earned ${gained} stars`}>
      <div className="st-party__inner">
        <p className="st-kicker">Stars earned</p>
        <DressedBao avatar={data.avatar} size={130} />
        <p className="st-party__big">+{gained} stars!</p>
        <ul className="st-party__list">
          {data.newly.slice(0, 6).map((n, i) => (
            <li key={i}><span>{n.label}</span><strong>+{n.amount}</strong></li>
          ))}
          {data.newly.length > 6 && <li><span>…and {data.newly.length - 6} more</span></li>}
        </ul>
        {levelledUp && (
          <p className="st-levelup">🎉 LEVEL UP! You're Level {data.level.level}: {data.level.name}
            {data.level.level === 5 ? ". Bao unlocked the Super Chef hat!" : ""}</p>
        )}
        <Link to="/kid/stars/room" className="st-btn st-btn--dark">Yay! Dress up Bao →</Link>
        <button type="button" className="st-btn st-btn--plain" onClick={onClose}>Close</button>
        <p className="st-small">{data.balance} stars total</p>
      </div>
    </div>
  );
}

// Figma S4: Food Quests + Veggie Passport
export function KidStarQuests() {
  const { data, error } = useKidStars(getMyStars);
  if (error) return <main className="screen kid home-kid st"><p role="alert">{error}</p></main>;
  if (!data) return <main className="screen kid home-kid st"><p>Loading…</p></main>;
  const { passport } = data;
  return (
    <main className="screen kid home-kid st">
      <StarsHeader title="Food Quests" sub="Try new things, collect stamps!" balance={data.balance} back="/kid/stars" />

      <section className="st-passport" aria-label="Veggie Passport">
        <div className="hk-row-head"><h2>🛂 Veggie Passport</h2><span className="st-pill st-pill--white">{passport.got}/{passport.total}</span></div>
        <ul className="st-stamps">
          {passport.veg.map((v) => (
            <li key={v.key} className={v.got ? "st-stamp st-stamp--got" : "st-stamp"} title={v.got ? `${v.name}: got it!` : "Not yet"}>
              <span aria-hidden="true">{v.got ? v.emoji : "?"}</span>
              <span className="st-stamp__name">{v.got ? v.name : "???"}</span>
            </li>
          ))}
        </ul>
        <p className="st-small">Every new veg = +5 ⭐ · Fill a row of 6 = +20 ⭐ and unlock Golden Bao · All 12 = Veggie Hero badge</p>
      </section>

      <section className="st-card">
        <div className="hk-row-head"><h2>Today's quests</h2><span className="st-small">Reset at midnight</span></div>
        <QuestList quests={data.quests} />
      </section>

      <section className="st-card">
        <h2>This week's quests</h2>
        <QuestList quests={data.weekly} />
      </section>

      <section className="st-card">
        <h2>Stalls I've tried</h2>
        {passport.stalls.length === 0
          ? <p className="hk-sub">No stalls yet. Your first lunch gets a stamp!</p>
          : <ul className="st-stalls">{passport.stalls.map((s) => <li key={s.id}>🏪 {s.name}</li>)}</ul>}
      </section>
      <KidTabs active="stars" />
    </main>
  );
}
