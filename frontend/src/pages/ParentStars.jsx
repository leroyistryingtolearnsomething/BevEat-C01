import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { addStarTreat, decideStarTreat, getKidStars, removeStarTreat, saveStarRules } from "../api.js";
import { KidSwitcher, PageHeader, ParentTabs, useKids } from "../components/ParentShell.jsx";
import "../stars.css";

// Parent Stars (Leslie). Figma P2 "Ethan's stars": progress (CB69-82), treat requests (CB69-81),
// "My treats for Ethan", passport (CB69-79) and recent activity. Figma P1 "Stars & rewards"
// (the rules, CB69-81 / 83 / 84) is at /parent/stars/rules.
export default function ParentStars() {
  const { kids, kid, select, error, token } = useKids();
  return (
    <main className="screen parent with-tabs ps">
      {error && <p className="form-error" role="alert">{error}</p>}
      {!kids && !error && <p className="lead">Loading…</p>}
      {kids?.length === 0 && <p className="lead">Add a child first to set up stars.</p>}
      {kid && <KidStarsView key={kid.id} token={token} kid={kid} kids={kids} select={select} />}
      <ParentTabs active="home" kidId={kid?.id} />
    </main>
  );
}

// loads GET /children/:id/stars, with reload() after a change
export function useKidStarsParent(token, kidId) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const reload = () => getKidStars(token, kidId).then(setData).catch((err) => setError(err.message));
  useEffect(() => { setData(null); reload(); }, [kidId]); // eslint-disable-line react-hooks/exhaustive-deps
  return { data, error, reload };
}

function KidStarsView({ token, kid, kids, select }) {
  const { data, error, reload } = useKidStarsParent(token, kid.id);
  const [status, setStatus] = useState({ busy: false, msg: "", err: "" });

  async function run(work, msg) {
    setStatus({ busy: true, msg: "", err: "" });
    try {
      await work();
      await reload();
      setStatus({ busy: false, msg, err: "" });
      return true;
    } catch (err) {
      setStatus({ busy: false, msg: "", err: err.message });
      return false;
    }
  }

  return (
    <>
      <PageHeader title={`${kid.name}'s stars`} subtitle="This week" backTo={`/parent/home?kid=${kid.id}`} />
      <KidSwitcher kids={kids} kid={kid} onSelect={select} />
      {error && <p className="form-error" role="alert">{error}</p>}
      {!data && !error && <p className="lead">Loading…</p>}
      {data && (
        <>
          {data.birthdayTomorrow && <p className="ps-remind" role="status">🎂 {kid.name}'s birthday is tomorrow! Their birthday treat voucher opens then.</p>}
          {!data.rules.starsOn && <p className="ps-remind">Stars are off for {kid.name}. Turn them on in Star rules.</p>}

          <section className="ps-hero" aria-label="Stars this week">
            <div className="ps-hero__top">
              <p className="ps-hero__big">⭐ {data.balance} stars</p>
              <span className="ps-hero__chip">+{data.earnedThisWeek} this week</span>
            </div>
            {data.weekSpend.cap !== null && (
              <p className="ps-hero__level">Spent {data.weekSpend.spent} of {data.weekSpend.cap} stars allowed this week</p>
            )}
            <p className="ps-hero__level">Level {data.level.level} · {data.level.name}{data.streak > 1 ? ` · 🔥 ${data.streak}-day healthy streak` : ""}</p>
            <div className="ps-stats">
              <div><strong>{data.week.healthyMeals}</strong><span>healthy meals</span></div>
              <div><strong>{data.week.newVeg}</strong><span>new veg</span></div>
              <div><strong>{data.week.questsDone}/{data.week.questsTotal}</strong><span>quests today</span></div>
            </div>
          </section>

          {status.msg && <p className="ps-ok" role="status">{status.msg}</p>}
          {status.err && <p className="form-error" role="alert">{status.err}</p>}

          {data.requests.map((r) => (
            <section key={r.requestId} className="card ps-request" aria-label="Treat request">
              <p className="ps-request__kicker">{r.birthday ? "Birthday treat" : "Treat request"}</p>
              <p className="ps-request__title">{r.emoji} {kid.name} wants: {r.name}</p>
              <p className="card__hint">
                {r.birthday ? `Free birthday voucher · about $${r.price.toFixed(2)}` : `Costs ${r.cost} ⭐ · ${kid.name} has ${data.balance}`}
              </p>
              <div className="ps-request__buttons">
                <button className="btn btn--secondary" disabled={status.busy}
                  onClick={() => run(() => decideStarTreat(token, r.requestId, "denied"), `Said not now to "${r.name}".`)}>Not now</button>
                <button className="btn btn--primary" disabled={status.busy}
                  onClick={() => run(() => decideStarTreat(token, r.requestId, "approved"), `Approved "${r.name}". ${kid.name} will see it.`)}>Approve ✓</button>
              </div>
            </section>
          ))}

          <Link to={`/parent/stars/rules?kid=${kid.id}`} className="m-home-link">
            <span>Star rules: how {kid.name} earns and spends</span><span aria-hidden="true">›</span>
          </Link>

          <MyTreats token={token} kid={kid} data={data} run={run} busy={status.busy} />

          <section className="card">
            <div className="section-head"><h2>Today's quests</h2><span className="card__hint">{data.week.questsDone} of {data.week.questsTotal} done</span></div>
            <ul className="ps-list">
              {data.quests.map((q) => (
                <li key={q.key}><span>{q.icon} {q.title}</span><span className={q.done ? "ps-done" : "card__hint"}>{q.done ? "Done ✓" : `+${q.stars}`}</span></li>
              ))}
            </ul>
          </section>

          <section className="card">
            <div className="section-head"><h2>Veggie Passport</h2><span className="card__hint">{data.passport.got} of {data.passport.total} stamps</span></div>
            <ul className="ps-stamps">
              {data.passport.veg.map((v) => (
                <li key={v.key} className={v.got ? "ps-stamp ps-stamp--got" : "ps-stamp"} title={v.name}>
                  <span aria-hidden="true">{v.got ? v.emoji : "·"}</span><span>{v.name}</span>
                </li>
              ))}
            </ul>
            <p className="card__hint">{data.passport.stalls.length} stall{data.passport.stalls.length === 1 ? "" : "s"} tried</p>
          </section>

          <section className="card">
            <h2>Recent star activity</h2>
            {data.history.length === 0 ? <p className="card__hint">Nothing yet. Stars come when {kid.name} collects a meal.</p> : (
              <ul className="ps-list">
                {data.history.map((h) => (
                  <li key={h.id}><span>{h.label}</span><strong className={h.amount < 0 ? "ps-minus" : "ps-plus"}>{h.amount > 0 ? `+${h.amount}` : h.amount}</strong></li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </>
  );
}

// "My treats for Ethan" with "+ Add your own treat" and one-tap ideas
function MyTreats({ token, kid, data, run, busy }) {
  const [name, setName] = useState("");
  const [cost, setCost] = useState("100");
  const ideas = data.options.treatIdeas.filter((i) => !data.treats.some((t) => t.name === i.name));

  function add(e) {
    e.preventDefault();
    const n = Number(cost);
    run(() => addStarTreat(token, kid.id, { name: name.trim(), cost: n }), `Added "${name.trim()}".`).then((ok) => ok && setName(""));
  }

  return (
    <section className="card">
      <h2>My treats for {kid.name}</h2>
      <p className="card__lead">{kid.name} saves stars for these and asks you first. Stars only come off when you approve.</p>
      {!data.rules.realTreats && <p className="card__hint">Real treats are switched off in Star rules.</p>}
      {data.treats.length > 0 && (
        <ul className="ps-list">
          {data.treats.map((t) => (
            <li key={t.id}>
              <span>{t.emoji} {t.name}</span>
              <span className="ps-treat-cost">{t.cost} ⭐
                <button type="button" className="ps-x" aria-label={`Remove ${t.name}`} disabled={busy}
                  onClick={() => run(() => removeStarTreat(token, kid.id, t.id), `Removed "${t.name}".`)}>✕</button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {ideas.length > 0 && (
        <div className="ps-ideas">
          {ideas.map((i) => (
            <button key={i.name} type="button" className="ps-idea" disabled={busy}
              onClick={() => run(() => addStarTreat(token, kid.id, i), `Added "${i.name}".`)}>+ {i.emoji} {i.name} · {i.cost} ⭐</button>
          ))}
        </div>
      )}
      <form className="ps-add" onSubmit={add}>
        <label className="sr-only" htmlFor="treat-name">Treat</label>
        <input id="treat-name" placeholder="Add your own treat" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
        <label className="sr-only" htmlFor="treat-cost">Stars</label>
        <input id="treat-cost" type="number" min="1" max="5000" inputMode="numeric" value={cost} onChange={(e) => setCost(e.target.value)} aria-label="Stars" />
        <button className="btn btn--primary" disabled={busy || !name.trim() || !(Number(cost) >= 1)}>Add</button>
      </form>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------
// Figma P1 "Stars & rewards": how the kid earns, what stars can buy, quests, cap, birthday
const EARN = [
  { key: "healthyPicks", title: "Healthy picks", hint: "+10 when a meal has veg and isn't fried, +5 for a low-sugar drink, +3 a day for a healthy streak" },
  { key: "newVeg", title: "Trying new veg", hint: "+5 for each new Veggie Passport stamp, +20 for a full row" },
  { key: "underLimit", title: "Staying under the limit", hint: "+5 each school day they finish under their daily limit" },
];
const SPEND = [
  { key: "cosmetics", title: "Bao outfits & stickers", hint: "Just for fun, no real money" },
  { key: "realTreats", title: "Real treats", hint: "They ask, you approve each one" },
  { key: "shareMeal", title: "Share-a-Meal", hint: "Let them donate stars to fund meals" },
];

export function ParentStarRules() {
  const { kids, kid, select, error, token } = useKids();
  return (
    <main className="screen parent with-tabs ps">
      {error && <p className="form-error" role="alert">{error}</p>}
      {!kids && !error && <p className="lead">Loading…</p>}
      {kid && <RulesForm key={kid.id} token={token} kid={kid} kids={kids} select={select} />}
      <ParentTabs active="home" kidId={kid?.id} />
    </main>
  );
}

function RulesForm({ token, kid, kids, select }) {
  const { data, error } = useKidStarsParent(token, kid.id);
  const [form, setForm] = useState(null);
  const [status, setStatus] = useState({ busy: false, msg: "", err: "" });

  useEffect(() => {
    if (!data) return;
    const r = data.rules;
    setForm({ ...r, quests: r.questsPicked.length ? r.questsPicked : data.options.defaultQuests, birthday: r.birthday || "" });
  }, [data]);

  if (error) return <p className="form-error" role="alert">{error}</p>;
  if (!data || !form) return <p className="lead">Loading…</p>;
  const set = (k, v) => setForm({ ...form, [k]: v });
  const toggleQuest = (key) => {
    const on = form.quests.includes(key);
    if (!on && form.quests.length >= 3) return setStatus({ busy: false, msg: "", err: "Pick up to 3 quests. Untick one first." });
    set("quests", on ? form.quests.filter((q) => q !== key) : [...form.quests, key]);
  };

  async function save() {
    setStatus({ busy: true, msg: "", err: "" });
    const changes = {
      starsOn: form.starsOn, healthyPicks: form.healthyPicks, newVeg: form.newVeg, underLimit: form.underLimit,
      cosmetics: form.cosmetics, realTreats: form.realTreats, shareMeal: form.shareMeal, weeklyCap: form.weeklyCap,
      weeklySpendCap: form.weeklySpendCap,
      birthdayTreatOn: form.birthdayTreatOn, birthdayTreatLimit: form.birthdayTreatLimit,
      birthday: form.birthday || null,
    };
    const before = data.rules.questsPicked.length ? data.rules.questsPicked : data.options.defaultQuests;
    if (form.quests.join() !== before.join()) changes.quests = form.quests;
    try {
      const { rules } = await saveStarRules(token, kid.id, changes);
      setStatus({ busy: false, err: "", msg: rules.questsFrom ? "Saved. The new quests start tomorrow." : "Star rules saved." });
    } catch (err) {
      setStatus({ busy: false, msg: "", err: err.message });
    }
  }

  const switchRow = (k, title, hint) => (
    <li key={k} className="rule-row">
      <div>
        <p className="rule-row__title" id={`sr-${k}`}>{title}</p>
        {hint && <p className="card__hint">{hint}</p>}
      </div>
      <button type="button" role="switch" className="switch" aria-checked={!!form[k]} aria-labelledby={`sr-${k}`} onClick={() => set(k, !form[k])}>
        <span className="switch__knob" />
      </button>
    </li>
  );

  return (
    <>
      <PageHeader title="Stars & rewards" subtitle={`How ${kid.name} earns and spends stars`} backTo={`/parent/stars?kid=${kid.id}`} />
      <KidSwitcher kids={kids} kid={kid} onSelect={select} />

      <section className="card">
        <ul className="rule-list">{switchRow("starsOn", `Stars for ${kid.name}`,
          form.starsOn ? `On: ${kid.name} earns and spends stars` : "Off: no stars are earned or spent")}</ul>
      </section>

      <section className="card">
        <h2>How {kid.name} earns stars</h2>
        <ul className="rule-list">{EARN.map((r) => switchRow(r.key, r.title, r.hint))}</ul>
        <div className="rule-row">
          <div>
            <p className="rule-row__title">Weekly star cap</p>
            <p className="card__hint">Most stars {kid.name} can earn a week</p>
          </div>
          <div className="ps-stepper">
            <button type="button" aria-label="Lower the cap" onClick={() => set("weeklyCap", Math.max(0, form.weeklyCap - 50))}>−</button>
            <span aria-live="polite">{form.weeklyCap}</span>
            <button type="button" aria-label="Raise the cap" onClick={() => set("weeklyCap", Math.min(2000, form.weeklyCap + 50))}>+</button>
          </div>
        </div>
      </section>

      <section className="card">
        <h2>Daily quests</h2>
        <p className="card__lead">Pick up to 3. Changes start tomorrow. Quests are about kinds of food, never a dish, so they never suggest an allergy food.</p>
        <ul className="ps-quest-pick">
          {data.options.quests.map((q) => (
            <li key={q.key}>
              <label className="ps-check">
                <input type="checkbox" checked={form.quests.includes(q.key)} onChange={() => toggleQuest(q.key)} />
                <span>{q.icon} <strong>{q.title}</strong> <span className="card__hint">+{q.stars} ⭐ · {q.hint}</span></span>
              </label>
            </li>
          ))}
        </ul>
        {data.rules.questsFrom && <p className="card__hint">New quests saved: they start tomorrow.</p>}
      </section>

      <section className="card">
        <h2>What stars can buy</h2>
        <ul className="rule-list">
          {SPEND.map((r) => switchRow(r.key, r.title, r.hint))}
          {/* CB69-81: most stars the kid can spend a week (Mon-Sun). Off = no limit. */}
          <li className="rule-row">
            <div>
              <p className="rule-row__title" id="sr-spendcap">Weekly spend limit</p>
              <p className="card__hint">
                {form.weeklySpendCap === null
                  ? "Off: no limit on stars spent each week"
                  : `Most stars ${kid.name} can spend Monday to Sunday (spent ${data.weekSpend.spent} this week)`}
              </p>
            </div>
            <button type="button" role="switch" className="switch" aria-checked={form.weeklySpendCap !== null} aria-labelledby="sr-spendcap"
              onClick={() => set("weeklySpendCap", form.weeklySpendCap === null ? 100 : null)}>
              <span className="switch__knob" />
            </button>
          </li>
        </ul>
        {form.weeklySpendCap !== null && (
          <div className="rule-row">
            <p className="rule-row__title">Up to</p>
            <div className="ps-stepper">
              <button type="button" aria-label="Lower the spend limit" onClick={() => set("weeklySpendCap", Math.max(0, form.weeklySpendCap - 25))}>−</button>
              <span aria-live="polite">{form.weeklySpendCap}</span>
              <button type="button" aria-label="Raise the spend limit" onClick={() => set("weeklySpendCap", Math.min(5000, form.weeklySpendCap + 25))}>+</button>
            </div>
          </div>
        )}
      </section>

      <section className="card">
        <h2>Birthday treat</h2>
        <div className="ps-field">
          <label htmlFor="bday">{kid.name}'s birthday</label>
          <input id="bday" type="date" value={form.birthday} max={new Date().toISOString().slice(0, 10)} onChange={(e) => set("birthday", e.target.value)} />
        </div>
        <ul className="rule-list">{switchRow("birthdayTreatOn", "Free birthday treat", "A voucher opens on the birthday and lasts 7 days. You approve the pick. You get a reminder the day before.")}</ul>
        <div className="ps-field">
          <label htmlFor="bday-limit">Treat limit: up to ${Number(form.birthdayTreatLimit).toFixed(2)}</label>
          <input id="bday-limit" type="range" min="0" max="10" step="1" value={form.birthdayTreatLimit}
            onChange={(e) => set("birthdayTreatLimit", Number(e.target.value))} />
          <p className="card__hint">
            {data.options.birthdayTreats.filter((t) => t.price <= form.birthdayTreatLimit).map((t) => `${t.emoji} ${t.name}`).join(" · ") || "No treats under this limit"}
          </p>
        </div>
      </section>

      {status.err && <p className="form-error" role="alert">{status.err}</p>}
      {status.msg && <p className="ps-ok" role="status">{status.msg}</p>}
      <button className="btn btn--primary ps-save" disabled={status.busy} onClick={save}>{status.busy ? "Saving…" : "Save star rules"}</button>
    </>
  );
}
