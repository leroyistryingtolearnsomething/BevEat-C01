import { useState } from "react";
import { Link } from "react-router-dom";
import { buyStarItem, getStarShop, wearStarItem } from "../api.js";
import KidTabs from "../components/KidTabs.jsx";
import DressedBao from "../components/DressedBao.jsx";
import { StarsHeader, useKidStars } from "./KidStars.jsx";
import "../stars.css";

// Star Shop (Figma S6) and Bao's Room (Figma S7), Leslie, CB69-77.
// Outfits are just for fun: no real money. Mum can turn the shop off in her star rules.

const TABS = [["bao", "Bao style"], ["stickers", "Stickers"], ["badges", "Badges"]];

export default function KidStarShop() {
  const { data, error, reload, token } = useKidStars(getStarShop);
  const [tab, setTab] = useState("bao");
  const [msg, setMsg] = useState({ text: "", err: false });
  const [busy, setBusy] = useState("");

  async function buy(key) {
    setBusy(key);
    setMsg({ text: "", err: false });
    try {
      const out = await buyStarItem(token, key);
      setMsg({ text: out.sticker ? `You got a ${out.sticker.name} sticker ${out.sticker.emoji}!` : "Got it! Put it on in Bao's Room.", err: false });
      await reload();
    } catch (err) {
      setMsg({ text: err.message, err: true });
    } finally {
      setBusy("");
    }
  }

  if (error) return <main className="screen kid home-kid st"><p role="alert">{error}</p></main>;
  if (!data) return <main className="screen kid home-kid st"><p>Loading…</p></main>;
  const deal = data.items.find((i) => i.deal);
  const rest = data.items.filter((i) => !i.deal);

  return (
    <main className="screen kid home-kid st">
      <StarsHeader title="Star Shop" sub="What will Bao wear today?" balance={data.balance} back="/kid/stars" />
      <div className="st-tabs" role="group" aria-label="Show">
        {TABS.map(([k, label]) => <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)}>{label}</button>)}
        <Link to="/kid/stars/rewards" className="st-tabs__link">Treats</Link>
      </div>
      {!data.cosmeticsOn && <p className="st-note">Mum has turned the Star Shop off for now.</p>}
      {msg.text && <p className={msg.err ? "st-note st-note--err" : "st-note st-note--ok"} role={msg.err ? "alert" : "status"}>{msg.text}</p>}

      {tab === "bao" && (
        <>
          {deal && (
            <section className="st-deal">
              <DressedBao avatar={{ ...data.avatar, neck: deal.key }} size={90} />
              <div>
                <p className="st-kicker">This week only</p>
                <p className="st-deal__name">{deal.name}</p>
                <ItemButton item={deal} data={data} busy={busy} onBuy={buy} dark />
              </div>
            </section>
          )}
          <ul className="st-grid">
            {rest.map((it) => (
              <li key={it.key} className={it.lock ? "st-item st-item--locked" : "st-item"}>
                <DressedBao avatar={{ [it.slot]: it.key }} size={70} />
                <p className="st-item__name">{it.name}</p>
                <ItemButton item={it} data={data} busy={busy} onBuy={buy} />
              </li>
            ))}
          </ul>
        </>
      )}

      {tab === "stickers" && (
        <>
          <section className="st-deal st-deal--lavender">
            <span className="st-deal__emoji" aria-hidden="true">🎁</span>
            <div>
              <p className="st-deal__name">{data.stickerPack.name}</p>
              <p className="st-small">1 random hawker sticker</p>
              <button type="button" className="st-btn st-btn--buy" disabled={!data.cosmeticsOn || busy === "stickers" || data.balance < data.stickerPack.cost}
                onClick={() => buy("stickers")}>{data.stickerPack.cost} ⭐</button>
            </div>
          </section>
          <ul className="st-grid st-grid--stickers">
            {data.stickers.map((s) => (
              <li key={s.key} className={s.owned ? "st-sticker st-sticker--got" : "st-sticker"}>
                <span aria-hidden="true">{s.owned ? s.emoji : "?"}</span>
                <span className="st-small">{s.owned ? s.name : "Not yet"}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      {tab === "badges" && <Badges badges={data.badges} />}
      <KidTabs active="stars" />
    </main>
  );

}

// Buy button / Wearing / Owned / locked, under each item
function ItemButton({ item, data, busy, onBuy, dark }) {
  if (item.equipped) return <span className="st-tag st-tag--on">✓ Wearing</span>;
  if (item.owned) return <Link to="/kid/stars/room" className="st-tag">Owned · wear it</Link>;
  if (item.lock) return <span className="st-tag st-tag--lock">🔒 {item.lock}</span>;
  const short = data.balance < item.cost;
  return (
    <button type="button" className={dark ? "st-btn st-btn--dark st-btn--small" : "st-btn st-btn--buy"}
      disabled={!data.cosmeticsOn || busy === item.key || short} onClick={() => onBuy(item.key)}
      aria-label={`Get ${item.name} for ${item.cost} stars`}>
      {item.cost === 0 ? "Get it free" : `${item.cost} ⭐`}{dark ? " · Get it" : ""}
    </button>
  );
}

export function Badges({ badges }) {
  return (
    <section className="st-card">
      <div className="hk-row-head"><h2>My badges</h2><span className="st-small">{badges.filter((b) => b.got).length} of {badges.length}</span></div>
      <ul className="st-badges">
        {badges.map((b) => (
          <li key={b.key} className={b.got ? "st-badge st-badge--got" : "st-badge"} title={b.hint}>
            <span className="st-badge__icon" aria-hidden="true">{b.emoji}</span>
            <span className="st-small">{b.name}</span>
            {!b.got && <span className="st-badge__hint">{b.hint}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}

const SLOT_TABS = [["hat", "Hat", "👑"], ["face", "Face", "🕶️"], ["neck", "Neck", "🧣"], ["pet", "Pet", "🐱"], ["skin", "Colour", "✨"]];

// Figma S7 Bao's Room: try on what you own, see your badges
export function KidBaoRoom() {
  const { data, setData, error, token } = useKidStars(getStarShop);
  const [slot, setSlot] = useState("hat");
  const [err, setErr] = useState("");

  async function wear(key) {
    setErr("");
    try {
      const { avatar } = await wearStarItem(token, slot, key);
      setData({ ...data, avatar, items: data.items.map((i) => (i.slot === slot ? { ...i, equipped: i.key === key } : i)) });
    } catch (e) {
      setErr(e.message);
    }
  }

  if (error) return <main className="screen kid home-kid st"><p role="alert">{error}</p></main>;
  if (!data) return <main className="screen kid home-kid st"><p>Loading…</p></main>;
  const inSlot = data.items.filter((i) => i.slot === slot);
  const owned = inSlot.filter((i) => i.owned);

  return (
    <main className="screen kid home-kid st">
      <StarsHeader title="Bao's Room" sub="Dress up and show off your badges" balance={data.balance} back="/kid/stars" />
      <section className="st-room">
        <span className="st-room__tag">Bao · Lv {data.level.level} {data.level.name}</span>
        <DressedBao avatar={data.avatar} size={200} label="Your Bao" />
      </section>

      <div className="st-slots" role="group" aria-label="What to change">
        {SLOT_TABS.map(([k, label, icon]) => (
          <button key={k} type="button" aria-pressed={slot === k} onClick={() => setSlot(k)}>
            <span aria-hidden="true">{icon}</span>{label}
          </button>
        ))}
      </div>

      <section className="st-card">
        <div className="hk-row-head"><h2>{SLOT_TABS.find((s) => s[0] === slot)[1]}</h2><span className="st-small">{owned.length} of {inSlot.length} owned</span></div>
        {err && <p className="st-note st-note--err" role="alert">{err}</p>}
        <ul className="st-wardrobe">
          <li>
            <button type="button" className="st-wear" aria-pressed={!data.avatar[slot]} onClick={() => wear(null)}>
              <span aria-hidden="true">🚫</span><span className="st-small">None</span>
            </button>
          </li>
          {inSlot.map((i) => (
            <li key={i.key}>
              {i.owned ? (
                <button type="button" className="st-wear" aria-pressed={data.avatar[slot] === i.key} onClick={() => wear(i.key)}>
                  <span aria-hidden="true">{i.emoji}</span><span className="st-small">{i.name}</span>
                </button>
              ) : (
                <Link to="/kid/stars/shop" className="st-wear st-wear--shop">
                  <span aria-hidden="true">{i.emoji}</span><span className="st-small">{i.lock ? "🔒" : i.cost ? `${i.cost} ⭐` : "Free"}</span>
                </Link>
              )}
            </li>
          ))}
        </ul>
      </section>

      <Badges badges={data.badges} />
      <KidTabs active="stars" />
    </main>
  );
}
