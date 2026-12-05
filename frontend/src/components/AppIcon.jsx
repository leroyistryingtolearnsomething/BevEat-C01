import Bao from "./Bao.jsx";

// App icon: the grown-up Bao on parent green, or the chef Bao on the hawker's indigo
export default function AppIcon({ hawker = false }) {
  return (
    <div className="app-icon" aria-hidden="true">
      {hawker ? <Bao size={44} chef /> : <Bao size={40} elder />}
    </div>
  );
}
