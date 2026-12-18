"use client";
import { useEffect, useMemo, useRef, useState } from "react";

const STAGES = [
  { s: "New", c: "#57504b" },
  { s: "Contacted", c: "#7a6f68" },
  { s: "Qualified", c: "#b0502f" },
  { s: "Proposal", c: "#d9481f" },
  { s: "Won", c: "#ff4a1c" },
  { s: "Lost", c: "#3a312d" },
];
const colorOf = (s) => STAGES.find((x) => x.s === s)?.c || "#888";
const OPEN = ["New", "Contacted", "Qualified", "Proposal"];
const CUR = process.env.NEXT_PUBLIC_CURRENCY || "ILS";
const money = (n) =>
  CUR === "ILS"
    ? `${new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(n || 0)} ₪`
    : new Intl.NumberFormat(undefined, { style: "currency", currency: CUR, maximumFractionDigits: 0 }).format(n || 0);
const today = () => new Date().toLocaleDateString("en-CA");
const fmtDate = (d) => {
  if (!d) return "";
  const [y, m, day] = d.split("-").map(Number);
  return new Date(y, m - 1, day).toLocaleDateString(undefined, { month: "short", day: "numeric", year: y === new Date().getFullYear() ? undefined : "numeric" });
};
const KINDS = ["קולי", "קוף", "וו", "למד", "יוד", "AI"];
const BLANK = { name: "", company: "", email: "", phone: "", source: "", status: "New", kind: "", website: "", value: "", followUp: "", notes: "" };
const CSV_COLS = ["name", "company", "email", "phone", "source", "status", "kind", "website", "value", "followUp", "notes", "createdAt"];

function parseCSV(text) {
  const rows = []; let row = [], f = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { f += '"'; i++; }
      else if (ch === '"') q = false;
      else f += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") { row.push(f); f = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(f); f = ""; if (row.some((x) => x.trim())) rows.push(row); row = [];
    } else f += ch;
  }
  row.push(f); if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}

function headerKey(h) {
  const k = h.toLowerCase().replace(/[^a-z]/g, "");
  if (/^(name|fullname|contact|contactname|firstname)$/.test(k)) return "name";
  if (/company|business|organi[sz]ation|account/.test(k)) return "company";
  if (/email/.test(k)) return "email";
  if (/phone|mobile|tel/.test(k)) return "phone";
  if (/source|channel|origin/.test(k)) return "source";
  if (/^(kind|type|category)$/.test(k)) return "kind";
  if (/website|site|url|web/.test(k)) return "website";
  if (/status|stage/.test(k)) return "status";
  if (/value|amount|deal|budget|price/.test(k)) return "value";
  if (/follow|nextstep|due/.test(k)) return "followUp";
  if (/note|comment|description/.test(k)) return "notes";
  return null;
}

async function api(path, opts = {}) {
  const r = await fetch(path, { ...opts, headers: { "Content-Type": "application/json" } });
  if (r.status === 401) { window.location.href = "/login"; throw new Error("Signed out"); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Something went wrong");
  return j;
}

export default function Leads() {
  const [leads, setLeads] = useState(null);
  const [q, setQ] = useState("");
  const [stage, setStage] = useState("All");
  const [sort, setSort] = useState({ k: "createdAt", d: -1 });
  const [edit, setEdit] = useState(null);
  const [toast, setToast] = useState(null);
  const fileRef = useRef(null);
  const searchRef = useRef(null);

  useEffect(() => {
    api("/api/leads").then((j) => setLeads(j.leads)).catch((e) => { setLeads([]); flash(e.message); });
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest("input,textarea,select")) return;
      if (e.key === "n" && !edit) { e.preventDefault(); setEdit({ ...BLANK }); }
      if (e.key === "/") { e.preventDefault(); searchRef.current?.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [edit]);

  function flash(msg, action) {
    setToast({ msg, action, id: Date.now() });
  }
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.action ? 7000 : 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const all = leads || [];
  const t = today();
  const counts = Object.fromEntries(STAGES.map(({ s }) => [s, all.filter((l) => l.status === s).length]));
  const openValue = all.filter((l) => OPEN.includes(l.status)).reduce((a, l) => a + (l.value || 0), 0);
  const wonValue = all.filter((l) => l.status === "Won").reduce((a, l) => a + (l.value || 0), 0);
  const due = all.filter((l) => l.followUp && l.followUp <= t && OPEN.includes(l.status)).length;
  const weekAgo = Date.now() - 7 * 864e5;
  const newThisWeek = all.filter((l) => new Date(l.createdAt).getTime() > weekAgo).length;

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let r = all.filter((l) =>
      (stage === "All" || (stage === "Due" ? l.followUp && l.followUp <= t && OPEN.includes(l.status) : l.status === stage)) &&
      (!needle || [l.name, l.company, l.email, l.phone, l.source, l.kind, l.website, l.notes].some((v) => (v || "").toLowerCase().includes(needle)))
    );
    const { k, d } = sort;
    return [...r].sort((a, b) => {
      let x = a[k] ?? "", y = b[k] ?? "";
      if (k === "status") { x = STAGES.findIndex((s) => s.s === x); y = STAGES.findIndex((s) => s.s === y); }
      if (k === "followUp") { x = x || "9999"; y = y || "9999"; }
      return (x > y ? 1 : x < y ? -1 : 0) * d;
    });
  }, [all, q, stage, sort, t]);

  const sortBy = (k) => setSort((s) => ({ k, d: s.k === k ? -s.d : k === "createdAt" || k === "value" ? -1 : 1 }));
  const arrow = (k) => (sort.k === k ? (sort.d > 0 ? " ↑" : " ↓") : "");

  async function save(form) {
    const body = JSON.stringify(form);
    if (form.id) {
      const { lead } = await api(`/api/leads/${form.id}`, { method: "PATCH", body });
      setLeads((ls) => ls.map((l) => (l.id === lead.id ? lead : l)));
      flash("Lead updated");
    } else {
      const { leads: created } = await api("/api/leads", { method: "POST", body });
      setLeads((ls) => [...created, ...ls]);
      flash("Lead added");
    }
    setEdit(null);
  }

  async function remove(lead) {
    await api(`/api/leads/${lead.id}`, { method: "DELETE" });
    setLeads((ls) => ls.filter((l) => l.id !== lead.id));
    setEdit(null);
    flash(`Deleted ${lead.name || lead.company || "lead"}`, {
      label: "Undo",
      run: async () => {
        const { id, ...rest } = lead;
        const { leads: c } = await api("/api/leads", { method: "POST", body: JSON.stringify(rest) });
        setLeads((ls) => [...c, ...ls]);
        setToast(null);
      },
    });
  }

  async function importCSV(file) {
    const rows = parseCSV(await file.text());
    if (rows.length < 2) return flash("That file has no rows to import");
    const keys = rows[0].map(headerKey);
    if (!keys.some(Boolean)) return flash("Couldn't find columns like Name, Company or Email");
    const items = rows.slice(1).map((r) => Object.fromEntries(keys.map((k, i) => [k, r[i]]).filter(([k]) => k)));
    try {
      const { leads: c } = await api("/api/leads", { method: "POST", body: JSON.stringify(items) });
      setLeads((ls) => [...c, ...ls]);
      flash(`Imported ${c.length} lead${c.length === 1 ? "" : "s"}`);
    } catch (e) { flash(e.message); }
  }

  function exportCSV() {
    const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const csv = [CSV_COLS.join(","), ...rows.map((l) => CSV_COLS.map((c) => esc(l[c])).join(","))].join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = `tederline-leads-${t}.csv`;
    a.click();
  }

  async function logout() {
    await fetch("/api/logout", { method: "POST" });
    window.location.href = "/login";
  }

  return (
    <>
      <header className="top">
        <div className="wrap">
          <div className="brand"><i>T</i>Tederline Leads</div>
          <button className="btn ghost" onClick={logout}>Sign out</button>
        </div>
      </header>

      <section className="hero">
        <div className="wrap">
          <h1>{leads === null ? "Loading leads…" : all.length ? `${counts.New + counts.Contacted + counts.Qualified + counts.Proposal} open leads in the pipeline` : "Your pipeline starts here"}</h1>
          <p className="sub">Click a stage to filter. Press N to add a lead, / to search.</p>
          <div className="pipe" role="group" aria-label="Pipeline by stage">
            {STAGES.map(({ s, c }) => (
              <button key={s} className={stage === s ? "on" : ""} style={{ background: c, flexGrow: counts[s] || 0.35 }}
                onClick={() => setStage(stage === s ? "All" : s)} aria-pressed={stage === s} title={`${s}: ${counts[s]}`}>
                <b>{counts[s]}</b><span>{s}</span>
              </button>
            ))}
          </div>
          <div className="stats">
            <div><b>{money(openValue)}</b><span>Open pipeline value</span></div>
            <div><b>{money(wonValue)}</b><span>Won</span></div>
            <div><b>{newThisWeek}</b><span>Added in the last 7 days</span></div>
            <div className={due ? "hot" : ""}><b>{due}</b><span>Follow-ups due</span></div>
          </div>
        </div>
      </section>

      <main className="wrap">
        <div className="tools">
          <input ref={searchRef} id="search" className="search" type="search" placeholder="Search name, company, email, notes…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search leads" />
          <select id="stage" value={stage} onChange={(e) => setStage(e.target.value)} aria-label="Filter by stage">
            <option value="All">All stages</option>
            <option value="Due">Follow-up due</option>
            {STAGES.map(({ s }) => <option key={s}>{s}</option>)}
          </select>
          <button className="btn" onClick={() => fileRef.current?.click()}>Import CSV</button>
          <button className="btn" onClick={exportCSV} disabled={!rows.length}>Export</button>
          <button className="btn pri" onClick={() => setEdit({ ...BLANK })}>+ Add lead</button>
          <input ref={fileRef} id="csv" type="file" accept=".csv,text/csv" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) importCSV(f); e.target.value = ""; }} />
        </div>

        {leads !== null && !all.length ? (
          <div className="empty">
            <h2>No leads yet</h2>
            <p>Add your first lead by hand, or import a spreadsheet saved as CSV. Columns like Name, Company, Email, Phone, Source, Status, Value and Notes are picked up automatically.</p>
            <div className="row">
              <button className="btn pri" onClick={() => setEdit({ ...BLANK })}>+ Add your first lead</button>
              <button className="btn" onClick={() => fileRef.current?.click()}>Import CSV</button>
            </div>
          </div>
        ) : leads !== null && (
          <div className="tbl">
            <table className="stack">
              <thead>
                <tr>
                  <th onClick={() => sortBy("name")}>Lead{arrow("name")}</th>
                  <th onClick={() => sortBy("email")}>Contact{arrow("email")}</th>
                  <th onClick={() => sortBy("status")}>Stage{arrow("status")}</th>
                  <th onClick={() => sortBy("source")}>Source{arrow("source")}</th>
                  <th className="r" onClick={() => sortBy("value")}>Value{arrow("value")}</th>
                  <th onClick={() => sortBy("followUp")}>Follow up{arrow("followUp")}</th>
                  <th onClick={() => sortBy("createdAt")}>Added{arrow("createdAt")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((l) => (
                  <tr key={l.id} onClick={() => setEdit({ ...BLANK, ...l })} tabIndex={0} onKeyDown={(e) => e.key === "Enter" && setEdit({ ...BLANK, ...l })}>
                    <td data-l="Lead"><div className="nm">{l.name || "—"}</div>{l.company && <div className="co">{l.company}</div>}{l.kind && <div className="co">{l.kind}</div>}{l.website && <div className="co"><a href={l.website} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>{l.website.replace(/^https?:\/\//, "").replace(/\/$/, "")}</a></div>}</td>
                    <td data-l="Contact"><div className="ct">{l.email}</div><div className="ct">{l.phone}</div></td>
                    <td data-l="Stage"><span className="chip" style={{ "--c": colorOf(l.status) }}>{l.status}</span></td>
                    <td data-l="Source">{l.source}</td>
                    <td data-l="Value" className="r">{l.value ? money(l.value) : ""}</td>
                    <td data-l="Follow up" className={l.followUp && l.followUp <= t && OPEN.includes(l.status) ? "due" : ""}>{fmtDate(l.followUp)}</td>
                    <td data-l="Added">{fmtDate(new Date(l.createdAt).toLocaleDateString("en-CA"))}</td>
                  </tr>
                ))}
                {!rows.length && <tr><td colSpan={7} style={{ textAlign: "center", color: "var(--mute)", padding: 32 }}>No leads match this search.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </main>

      {edit && <Drawer lead={edit} onClose={() => setEdit(null)} onSave={save} onDelete={remove} />}
      {toast && (
        <div className="toast" role="status">
          {toast.msg}
          {toast.action && <button onClick={toast.action.run}>{toast.action.label}</button>}
        </div>
      )}
    </>
  );
}

function Drawer({ lead, onClose, onSave, onDelete }) {
  const [f, setF] = useState(lead);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function submit(e) {
    e.preventDefault();
    if (!f.name && !f.company && !f.email) return setErr("Add at least a name, company or email.");
    setBusy(true); setErr("");
    try { await onSave(f); } catch (e) { setErr(e.message); setBusy(false); }
  }

  return (
    <>
      <div className="scrim" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-labelledby="dt">
        <header>
          <h2 id="dt">{lead.id ? lead.name || lead.company || "Edit lead" : "New lead"}</h2>
          <button className="btn ghost" onClick={onClose} aria-label="Close">Close</button>
        </header>
        <form id="leadform" onSubmit={submit}>
          <div className="two">
            <label htmlFor="f-name">Name<input id="f-name" value={f.name} onChange={set("name")} autoFocus /></label>
            <label htmlFor="f-company">Company<input id="f-company" value={f.company} onChange={set("company")} /></label>
          </div>
          <div className="two">
            <label htmlFor="f-email">Email<input id="f-email" type="email" value={f.email} onChange={set("email")} /></label>
            <label htmlFor="f-phone">Phone<input id="f-phone" type="tel" value={f.phone} onChange={set("phone")} /></label>
          </div>
          <div>
            <span className="meta" style={{ display: "block", marginBottom: 6, fontSize: 14, fontWeight: 500 }}>Stage</span>
            <div className="stages" role="radiogroup" aria-label="Stage">
              {STAGES.map(({ s }) => (
                <button type="button" key={s} role="radio" aria-checked={f.status === s} className={f.status === s ? "on" : ""} onClick={() => setF((x) => ({ ...x, status: s }))}>{s}</button>
              ))}
            </div>
          </div>
          <div className="two">
            <label htmlFor="f-value">Deal value ({CUR})<input id="f-value" inputMode="decimal" value={f.value} onChange={set("value")} placeholder="0" /></label>
            <label htmlFor="f-follow">Follow up on<input id="f-follow" type="date" value={f.followUp} onChange={set("followUp")} /></label>
          </div>
          <div className="two">
            <label htmlFor="f-kind">Type<select id="f-kind" value={f.kind} onChange={set("kind")}><option value="">—</option>{KINDS.map((k) => <option key={k} value={k}>{k}</option>)}</select></label>
            <label htmlFor="f-website">Website<input id="f-website" type="url" inputMode="url" value={f.website} onChange={set("website")} placeholder="https://" /></label>
          </div>
          <label htmlFor="f-source">Source<input id="f-source" list="sources" value={f.source} onChange={set("source")} placeholder="Referral, website, cold call…" /></label>
          <datalist id="sources">{["Referral", "Website", "Cold call", "Cold email", "LinkedIn", "Instagram", "Event", "Ads", "קולי", "AI"].map((s) => <option key={s} value={s} />)}</datalist>
          <label htmlFor="f-notes">Notes<textarea id="f-notes" value={f.notes} onChange={set("notes")} placeholder="What they need, last conversation, next step…" /></label>
          {lead.id && <p className="meta">Added {new Date(lead.createdAt).toLocaleString()} · Updated {new Date(lead.updatedAt).toLocaleString()}</p>}
          {err && <p className="meta" style={{ color: "var(--warn)" }} role="alert">{err}</p>}
        </form>
        <footer>
          {lead.id && <button type="button" className="btn danger" onClick={() => onDelete(lead)}>Delete</button>}
          <span className="sp" />
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="submit" form="leadform" className="btn pri" disabled={busy}>{busy ? "Saving…" : lead.id ? "Save changes" : "Add lead"}</button>
        </footer>
      </aside>
    </>
  );
}
