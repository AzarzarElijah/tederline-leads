"use client";
import { useState } from "react";

export default function Login() {
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setErr("");
    const r = await fetch("/api/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password: pw }) });
    if (r.ok) { window.location.href = "/"; return; }
    const j = await r.json().catch(() => ({}));
    setErr(j.error || "Could not sign in."); setBusy(false);
  }

  return (
    <main className="login">
      <section className="art" aria-hidden="true">
        <div className="brand"><i>T</i>Tederline</div>
        <h1>Every lead, in one place.</h1>
        <div className="bars"><div style={{ width: "100%" }} /><div style={{ width: "78%" }} /><div style={{ width: "54%" }} /><div style={{ width: "30%" }} /></div>
      </section>
      <section className="side">
        <form onSubmit={submit}>
          <h2>Sign in</h2>
          <label htmlFor="pw">Team password
            <input id="pw" type="password" autoFocus autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} required />
          </label>
          <p className="err" role="alert">{err}</p>
          <button className="btn pri" disabled={busy || !pw}>{busy ? "Signing in…" : "Sign in"}</button>
        </form>
      </section>
    </main>
  );
}
