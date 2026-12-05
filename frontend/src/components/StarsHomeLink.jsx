import { useEffect, useState } from "react";
import { getStarTreatsPending } from "../api.js";
import TransitionLink from "./TransitionLink.jsx";

// Parent Home: the way into Stars & rewards (Leslie, CB69-81 / CB69-84), with any treat requests
// waiting for a yes, and the reminder the day before a kid's birthday.
export default function StarsHomeLink({ token, kid }) {
  const [pending, setPending] = useState({ requests: [], birthdays: [] });
  useEffect(() => {
    getStarTreatsPending(token).then(setPending).catch(() => {}); // the link still works without it
  }, [token]);

  return (
    <>
      {pending.birthdays.map((b) => (
        <p key={b.childId} className="ps-remind" role="status">🎂 {b.name}'s birthday is tomorrow! Their birthday treat voucher opens then.</p>
      ))}
      {pending.requests.map((r) => (
        <TransitionLink key={r.requestId} to={`/parent/stars?kid=${r.childId}`} className="m-home-link ps-ping">
          <span>⭐ {r.childName} wants: {r.emoji} {r.name}</span>
          <span aria-hidden="true">›</span>
        </TransitionLink>
      ))}
      <TransitionLink to={`/parent/stars?kid=${kid.id}`} className="m-home-link">
        <span>⭐ {kid.name}'s stars & rewards</span>
        <span aria-hidden="true">›</span>
      </TransitionLink>
    </>
  );
}
