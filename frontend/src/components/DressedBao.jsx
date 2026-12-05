// Bao wearing what the kid picked in Bao's Room (Stars, CB69-77, Figma S6 / S7).
// Same body as Bao.jsx, drawn in a bigger box so hats, capes and the pet fit around him.
// avatar = { hat, face, neck, pet, skin } item keys from GET /api/stars/me (or null).
const INK = "#1F2041";

function Hat({ kind }) {
  if (kind === "crown")
    return <path d="M24 16L28 -6L38 8L45 -10L52 8L62 -6L66 16Z" fill="#FFC93C" stroke={INK} strokeWidth="3.5" strokeLinejoin="round" />;
  if (kind === "chef" || kind === "superchef") {
    const band = kind === "superchef" ? "#FF6B5B" : "#fff";
    return (
      <g stroke={INK} strokeWidth="3.5" strokeLinejoin="round">
        <path d="M27 14C18 12 18 -2 28 -2C29 -12 41 -14 45 -6C49 -14 61 -12 62 -2C72 -2 72 12 63 14Z" fill="#fff" />
        <rect x="27" y="10" width="36" height="9" rx="3" fill={band} />
        {kind === "superchef" && <path d="M45 1L47 5L51 5L48 8L49 12L45 10L41 12L42 8L39 5L43 5Z" fill="#FFC93C" strokeWidth="1.5" />}
      </g>
    );
  }
  return null;
}

function Face({ kind }) {
  if (kind !== "shades") return null;
  return (
    <g stroke={INK} strokeWidth="3" strokeLinejoin="round">
      <rect x="23" y="41" width="19" height="13" rx="5" fill={INK} />
      <rect x="48" y="41" width="19" height="13" rx="5" fill={INK} />
      <path d="M42 46H48" />
    </g>
  );
}

function Neck({ kind }) {
  if (kind === "scarf")
    return (
      <g stroke={INK} strokeWidth="3" strokeLinejoin="round">
        <path d="M14 66C30 74 60 74 76 66L77 74C60 82 30 82 13 74Z" fill="#7ED9B5" />
        <path d="M58 74L62 90L70 88L66 72Z" fill="#7ED9B5" />
      </g>
    );
  if (kind === "cape")
    return (
      <g stroke={INK} strokeWidth="3" strokeLinejoin="round">
        <path d="M10 58C-2 70 -4 86 2 92L88 92C94 86 92 70 80 58C70 70 20 70 10 58Z" fill="#FF6B5B" />
        <circle cx="45" cy="70" r="4" fill="#FFC93C" />
      </g>
    );
  return null;
}

export default function DressedBao({ avatar = {}, size = 120, label }) {
  const skin = avatar.skin === "golden" ? "#FFD95A" : "#FFFDF5";
  const cape = avatar.neck === "cape";
  return (
    <svg width={size} height={size} viewBox="-12 -16 124 116" fill="none"
      role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {cape && <Neck kind="cape" />}
      <path d="M6 55.5C6 30.75 24.75 13.5 45 13.5C65.25 13.5 84 30.75 84 55.5C84 73.5 67.5 81 45 81C22.5 81 6 73.5 6 55.5Z" fill={skin} stroke={INK} strokeWidth="4" />
      <path d="M57 25.5C51.75 24 47.25 20.25 45 13.5C42.75 20.25 38.25 24 33 25.5M45 13.5V24.75" stroke={INK} strokeWidth="3.5" strokeLinecap="round" />
      <ellipse cx="33.75" cy="49.5" rx="4.125" ry="5.625" fill={INK} />
      <ellipse cx="56.25" cy="49.5" rx="4.125" ry="5.625" fill={INK} />
      <circle cx="35.25" cy="47.25" r="1.5" fill="#fff" />
      <circle cx="57.75" cy="47.25" r="1.5" fill="#fff" />
      <path d="M39 60C43 64.5 47 64.5 51 60" stroke={INK} strokeWidth="3.5" strokeLinecap="round" />
      <ellipse cx="24" cy="60" rx="6" ry="3.75" fill="#FF9EC4" />
      <ellipse cx="66" cy="60" rx="6" ry="3.75" fill="#FF9EC4" />
      {avatar.skin === "golden" && <path d="M74 22L76 27L81 28L76 30L74 35L72 30L67 28L72 27Z" fill="#fff" stroke={INK} strokeWidth="1.5" />}
      <Face kind={avatar.face} />
      {!cape && <Neck kind={avatar.neck} />}
      <Hat kind={avatar.hat} />
      {avatar.pet === "kopi" && <text x="86" y="92" fontSize="26" textAnchor="middle">🐱</text>}
    </svg>
  );
}
