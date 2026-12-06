import { useEffect, useState } from "react";
import { getStarsCard } from "../api.js";
import TransitionLink from "./TransitionLink.jsx";
import DressedBao from "./DressedBao.jsx";
import "../stars.css";

// Kid Home: Bao as the kid dressed him, the star balance and level, and the birthday message
// (Leslie, CB69-76 balance on the kid home screen, CB69-77 avatar on the kid home screen,
// CB69-80 birthday message on the kid home screen). Tapping it opens My Stars.
// It only looks, so new stars are still celebrated with the "+N stars!" screen when Stars opens.
// Stays hidden if it can't load: Home works without it.
const shortDay = (d) => new Date(`${d}T00:00:00`).toLocaleDateString("en-SG", { day: "numeric", month: "short" });

export default function KidHomeStars({ token, name }) {
  const [card, setCard] = useState(null);

  useEffect(() => {
    let current = true;
    getStarsCard(token).then((c) => current && setCard(c)).catch(() => {});
    return () => { current = false; };
  }, [token]);

  if (!card) return null;
  const bday = card.birthday && !card.birthday.request;

  return (
    <>
      {bday && (
        <TransitionLink to="/kid/stars/rewards" className="st-bday">
          <span aria-hidden="true">🎂</span>
          <div><strong>Happy birthday, {name}!</strong><p>Pick a free birthday treat. It lasts till {shortDay(card.birthday.until)}.</p></div>
          <span aria-hidden="true">›</span>
        </TransitionLink>
      )}
      <TransitionLink to="/kid/stars" className="st-level hk-stars" aria-label={`My stars: ${card.balance} stars, level ${card.level.level}`}>
        <DressedBao avatar={card.avatar} size={72} />
        <div className="st-level__text">
          <p className="st-kicker">Level {card.level.level} · {card.level.name}</p>
          <p className="st-big">{card.balance} <span>stars</span></p>
          {!card.starsOn
            ? <p className="st-small">Mum has turned stars off for now</p>
            : card.waiting > 0
              ? <span className="st-chip">🎉 New stars waiting! Tap to collect</span>
              : <p className="st-small">Tap to see quests and dress up Bao</p>}
        </div>
        <span aria-hidden="true">›</span>
      </TransitionLink>
    </>
  );
}
