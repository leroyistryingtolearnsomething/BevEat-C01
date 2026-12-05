import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { hawkerLogin } from "../api.js";
import { saveSession } from "../session.js";
import { focusFirst, loginErrors } from "../validate.js";
import Field from "../components/Field.jsx";
import AppIcon from "../components/AppIcon.jsx";
import BackButton from "../components/BackButton.jsx";

// Stall owners log in here, not on the parent or kid pages. No sign up: the team sets stalls up.
export default function HawkerLogin() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: "", password: "" });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    const errs = loginErrors(form);
    setErrors(errs);
    setFormError("");
    if (Object.keys(errs).length) return focusFirst(errs);
    setBusy(true);
    try {
      const { token, hawker } = await hawkerLogin(form.email.trim(), form.password);
      saveSession({ token, role: "stall_owner", name: hawker.name });
      navigate("/hawker/home", { replace: true });
    } catch (err) {
      setFormError(err.status === 401 ? "That email and password don't match. Try again." : err.message);
      setBusy(false);
    }
  }

  return (
    <main className="screen parent hawker">
      <BackButton to="/" />
      <AppIcon hawker />
      <h1>Hawker login</h1>
      <p className="lead">Run your stall's orders from your phone.</p>

      <form className="stack" onSubmit={submit} noValidate>
        <Field id="email" label="Stall email" type="email" autoComplete="email" inputMode="email"
          placeholder="stall@example.com" value={form.email} onChange={set("email")} error={errors.email} />
        <Field id="password" label="Password" type="password" autoComplete="current-password"
          placeholder="Your password" value={form.password} onChange={set("password")} error={errors.password} />
        {formError && <p className="form-error" role="alert">{formError}</p>}
        <button className="btn btn--primary" disabled={busy}>{busy ? "Logging in…" : "Log in"}</button>
      </form>

      <p className="foot">
        Not a hawker? <Link to="/">Back to start</Link>
      </p>
    </main>
  );
}
