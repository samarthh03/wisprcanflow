"use client";

import { tr } from "./i18n";
import React, { useState, useEffect, useRef } from "react";
import { MotionConfig, AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Flower2, Mic, Volume2, Check, Pause, RotateCcw, ShieldCheck, Heart, CalendarDays, Activity, Users, Headphones, LogOut, Play, Plus, WifiOff, CheckCircle2, AlertCircle, ChevronRight, Download, MessageCircle, Settings, Leaf, Sun, Sparkles, Clock, Search, SlidersHorizontal, ArrowLeft, BookOpen, LayoutDashboard, BarChart3, X, Accessibility, RefreshCw } from "lucide-react";
import locales from "./locales.json";
import { api, queue, formFor, syncQueue } from "./api";
import { openMic, capture, speak, Recognition } from "./audio";
import { Reveal, VoiceOrb, PhrasePreview, Week, SessionRail, Skeleton, Status } from "./ui";
import { post, langName, Trend, initials } from "./shared";
import Plan from "./Plan";
import Notes from "./Notes";
export default function Dashboard({
  me
}) {
  const [patients, setPatients] = useState([]),
    [selected, setSelected] = useState(""),
    [data, setData] = useState(null),
    [tab, setTab] = useState("overview"),
    [error, setError] = useState(""),
    [toast, setToast] = useState(""),
    [includeDemo, setIncludeDemo] = useState(true),
    [invite, setInvite] = useState(""),
    [query, setQuery] = useState(""),
    [daysCount, setDaysCount] = useState(14),
    [queueItems, setQueueItems] = useState([]),
    [digest, setDigest] = useState(null);
  const requestVersion = useRef(0);
  async function loadList() {
    try {
      const [ps, q] = await Promise.all([api("/api/patients"), api("/api/therapist/queue").catch(() => ({ items: [] }))]);
      setPatients(ps);
      setQueueItems(q?.items || []);
      if (ps.length) setSelected(s => s || ps[0].id);
    } catch (e) {
      setError(e.message);
    }
  }
  async function load() {
    if (!selected) return;
    const version = ++requestVersion.current;
    try {
      const [d, dg] = await Promise.all([api("/api/patients/" + selected), api("/api/patients/" + selected + "/digest").catch(() => null)]);
      if (version === requestVersion.current) {
        setData(d);
        setDigest(dg);
      }
    } catch (e) {
      if (version === requestVersion.current) setError(e.message);
    }
  }
  useEffect(() => {
    loadList();
  }, []);
  useEffect(() => {
    setData(null);
    setError("");
    load();
    return () => {
      requestVersion.current++;
    };
  }, [selected]);
  useEffect(() => {
    if (toast) {
      const id = setTimeout(() => setToast(""), 4500);
      return () => clearTimeout(id);
    }
  }, [toast]);
  const filtered = (data?.attempts || []).filter(a => includeDemo || !a.mock),
    review = filtered.filter(a => a.status === "review" || a.status === "pending"),
    recent = filtered.filter(a => Date.parse(a.created) > Date.now() - daysCount * 864e5);
  async function makeInvite() {
    try {
      setInvite((await post("/api/invites")).code);
    } catch (e) {
      setError(e.message);
    }
  }
  const searched = patients.filter(p => (p.name + " " + p.language).toLowerCase().includes(query.toLowerCase()));
  function exportReport() {
    if (!data) return;
    const rows = [[tr("Date"), tr("Exercise"), tr("Status"), tr("Simulated"), tr("Recognition percent"), tr("Relative dB"), tr("Pace wpm"), tr("Pauses")], ...recent.filter(a => !a.mock).map(a => [a.created, a.kind, a.status, "no", a.confirmed && a.status === "accepted" ? a.payload.recognition ?? "" : "", a.payload.delta ?? "", a.payload.pace ?? "", a.payload.pauses ?? ""])];
    const csv = rows.map(row => row.map(v => '"' + String(v).replaceAll('"', '""') + '"').join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], {
      type: "text/csv"
    }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "practice-report.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setToast(tr("Clinical CSV downloaded (simulated entries excluded)."));
  }
  return <main className="dashboard">
      <aside className="dashboard-sidebar">
        <div className="workspace-label">
          <span className="workspace-icon">
            <Heart size={21} />
          </span>
          <div>
            <strong>{tr("Care workspace")}</strong>
            <small>{tr("Speech therapy")}</small>
          </div>
        </div>
        <div className="sidebar-section">{tr("WORKSPACE")}</div>
        <button className="sidebar-nav active" onClick={() => setTab("overview")}>
          <LayoutDashboard size={19} />
          <span>{tr("Patient overview")}</span>
        </button>
        <button className={"sidebar-nav " + (tab === "review" ? "chosen" : "")} onClick={() => setTab("review")}>
          <Headphones size={19} />
          <span>{tr("Review queue")}</span>
          {data && <b>{review.length}</b>}
        </button>
        <button className={"sidebar-nav " + (tab === "pack" ? "chosen" : "")} onClick={() => setTab("pack")}>
          <BookOpen size={19} />
          <span>{tr("Practice plans")}</span>
        </button>
        <div className="list-heading">
          <span>{tr("Your patients")}<b>{patients.length}</b>
          </span>
          <button className="icon-button" onClick={makeInvite} aria-label={tr("Create patient invite")}>
            <Plus size={18} />
          </button>
        </div>
        <label className="search-field">
          <Search size={17} />
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder={tr("Find a patient\u2026")} aria-label={tr("Find a patient")} />
        </label>
        <div className="patient-list">
          {searched.map((p, i) => {
            const qItem = queueItems.find(q => q.patient_id === p.id);
            const subLine = qItem
              ? (qItem.type === "unconfirmed" ? `${qItem.count} to review` : qItem.type === "phrase_approval" ? `${qItem.count} phrase(s)` : qItem.type === "decline" ? `Decline (${qItem.latest}%)` : "Missed 3+ days")
              : langName(p.language);
            return <button className={p.id === selected ? "selected" : ""} key={p.id} onClick={() => {
              setSelected(p.id);
              setTab("overview");
            }}>
              <span className={"avatar tone" + i}>
                {initials(p.name)}
              </span>
              <span>
                <b>{p.name}</b>
                <small>{subLine}</small>
              </span>
              {p.id === selected && <span className="selection-dot" />}
            </button>;
          })}
          {!searched.length && <p className="muted">{tr("No matching patients.")}</p>}
        </div>
        <div className="sidebar-bottom">
          <div className="sidebar-flower" aria-hidden="true">
            <Flower2 size={104} strokeWidth={0.8} />
          </div>
          <h4>{tr("Care goes beyond")}<br />{tr("the clinic.")}</h4>
          <p>{tr("A little encouragement can make a daily difference.")}</p>
          <button onClick={() => setTab("notes")}>{tr("Send a note")}<MessageCircle size={16} />
          </button>
        </div>
        <div className="clinician">
          <span className="avatar">
            {initials(me.name)}
          </span>
          <div>
            <b>{me.name}</b>
            <small>{tr("Speech therapist")}</small>
          </div>
          <ShieldCheck size={18} />
        </div>
      </aside>
      <section className="dashboard-main">
        <div className="dashboard-topline">
          <span>{tr("Workspace")}<ChevronRight size={14} />{tr("Patients")}{" "}
            <ChevronRight size={14} />
            <b>{data?.patient.name || tr("Overview")}</b>
          </span>
          <span>
            <CalendarDays size={15} />
            {new Date().toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
            year: "numeric"
          })}
          </span>
        </div>
        <div className="dashboard-heading">
          <div>
            
            <h1>{tr("Patient progress")}</h1>
            <p>{tr("Review recent practice and adjust the care plan.")}</p>
          </div>
          <button className="secondary" onClick={exportReport} disabled={!data}>
            <Download size={18} />{tr("Export CSV")}</button>
          <button className="secondary" onClick={() => window.print()} disabled={!data}>
            {tr("Print report")}
          </button>
          {data && <a className="secondary" style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          textDecoration: "none",
          padding: "10px 16px",
          borderRadius: 12
        }} href={`/api/patients/${selected}/report?format=html`} target="_blank" rel="noopener noreferrer">
              <BookOpen size={18} />{tr("Printable report")}</a>}
        </div>
        {error && <Status type="error">{error}</Status>}
        <AnimatePresence>
          {toast && <motion.div className="toast" initial={{
          opacity: 0,
          y: -10
        }} animate={{
          opacity: 1,
          y: 0
        }} exit={{
          opacity: 0
        }} role="status">
              <CheckCircle2 size={19} />
              {toast}
              <button className="icon-button" onClick={() => setToast("")} aria-label={tr("Dismiss notification")}>
                <X size={16} />
              </button>
            </motion.div>}
        </AnimatePresence>
        {invite && <Reveal className="invite-box">
            <div>
              <span className="eyebrow">{tr("New one-use invite")}</span>
              <strong>{invite}</strong>
            </div>
            <button className="secondary" onClick={async () => {
          try {
            await navigator.clipboard.writeText(invite);
            setToast(tr("Invite copied."));
          } catch {
            setToast(tr("Select the invite code to copy."));
          }
        }}>{tr("Copy code")}</button>
            <button className="icon-button" onClick={() => setInvite("")} aria-label={tr("Close invite")}>
              <X size={18} />
            </button>
          </Reveal>}
        {!data && patients.length > 0 && <Skeleton />}
        {queueItems.length > 0 && <Reveal className="panel needs-today-card">
            <div className="panel-head">
              <h2>{tr("Needs you today")}</h2>
              <span className="pill">{queueItems.length}</span>
            </div>
            <ul className="queue-action-list">
              {queueItems.slice(0, 6).map((q, idx) => <li key={idx}>
                  <button type="button" className="queue-item-btn" onClick={() => {
                    setSelected(q.patient_id);
                    if (q.type === "unconfirmed") setTab("review");
                    else if (q.type === "phrase_approval") setTab("pack");
                    else setTab("overview");
                  }}>
                    <strong>{q.patient_name}</strong>
                    <span>
                      {q.type === "unconfirmed" ? `${q.count} unconfirmed` : q.type === "phrase_approval" ? `${q.count} phrase(s) to approve` : q.type === "decline" ? `3-session decline (${q.latest}%)` : "Missed 3+ days"}
                    </span>
                    <ChevronRight size={16} />
                  </button>
                </li>)}
            </ul>
          </Reveal>}
        {digest && <Reveal className="panel digest-card">
            <div className="panel-head">
              <h2>{tr("Auto weekly digest")}</h2>
              <button type="button" className="secondary" onClick={async () => {
                try {
                  await navigator.clipboard.writeText(digest.digest_text);
                  setToast(tr("Copied"));
                } catch {}
              }}>{tr("Copy code")}</button>
            </div>
            <p>{digest.digest_text}</p>
          </Reveal>}
        {!patients.length && !error && <div className="panel empty">
            <Users />
            <h2>{tr("Your care space is ready.")}</h2>
            <p>{tr("Create an invite to connect your first patient.")}</p>
            <button className="primary" onClick={makeInvite}>
              <Plus size={18} />{tr("Create invite")}</button>
          </div>}
        {data && <>
            <Reveal className="patient-profile-banner" key={selected}>
              <div className="patient-banner-person">
                <span className="avatar large">
                  {data.patient.name.split(" ").map(x => x[0]).join("").slice(0, 2)}
                </span>
                <div>
                  <h2>{data.patient.name}</h2>
                  <p>
                    <span>{langName(data.patient.language)}</span>
                    <span>{tr("Daily speech practice")}</span>
                    <span>
                      {data.patient.consent ? tr("Recording consent active") : tr("Recording consent off")}
                    </span>
                  </p>
                </div>
              </div>
              <div className="banner-actions">
                <span className="linked-tag">
                  <ShieldCheck size={15} />{tr("Linked patient")}</span>
                <button onClick={() => setTab("notes")}>
                  <MessageCircle size={17} />{tr("Send a note")}</button>
              </div>
              <div className="banner-decoration" aria-hidden="true" />
            </Reveal>
            <div className="dashboard-tabs" role="tablist" aria-label={tr("Patient workspace")}>
              {[{
            key: "overview",
            text: tr("Overview"),
            icon: LayoutDashboard
          }, {
            key: "review",
            text: tr("Review queue"),
            icon: Headphones
          }, {
            key: "pack",
            text: tr("Practice plan"),
            icon: BookOpen
          }, {
            key: "notes",
            text: tr("Messages"),
            icon: MessageCircle
          }].map(t => <button role="tab" aria-selected={tab === t.key} className={tab === t.key ? "active" : ""} key={t.key} onClick={() => setTab(t.key)}>
                  <t.icon size={17} />
                  {t.text}
                  {t.key === "review" && <span>{review.length}</span>}
                  {tab === t.key && <motion.i layoutId="dashboard-tab" className="tab-underline" />}
                </button>)}
            </div>
            <div className="dashboard-filters">
              <label className="check toggle">
                <input type="checkbox" checked={includeDemo} onChange={e => setIncludeDemo(e.target.checked)} />
                <span className="switch" />{tr("Show simulated demo history")}</label>
              <label className="period-select">{tr("Period")}<select value={daysCount} onChange={e => setDaysCount(Number(e.target.value))}>
                  <option value={14}>{tr("Last 14 days")}</option>
                  <option value={7}>{tr("Last 7 days")}</option>
                </select>
              </label>
            </div>
            <AnimatePresence mode="wait">
              <motion.div key={tab + selected} initial={{
            opacity: 0,
            y: 10
          }} animate={{
            opacity: 1,
            y: 0
          }} exit={{
            opacity: 0,
            y: -6
          }} transition={{
            duration: 0.2
          }}>
                {tab === "overview" && <>
                    <div className="stat-grid">
                      <div className="stat-card">
                        <span className="feature-icon lavender">
                          <CalendarDays size={21} />
                        </span>
                        <span>{tr("Days with practice")}</span>
                        <b>
                          {new Set(recent.map(a => a.created.slice(0, 10))).size}
                          <small>/ {daysCount} {tr("days")}</small>
                        </b>
                        <p>{tr("Every day is a new opportunity.")}</p>
                      </div>
                      <div className="stat-card">
                        <span className="feature-icon peach">
                          <Activity size={21} />
                        </span>
                        <span>{tr("Relative level target")}</span>
                        <b>
                          +{data.patient.target}
                          <small>{tr("dB vs baseline")}</small>
                        </b>
                        <p>{tr("Individual target. Comfortable effort.")}</p>
                      </div>
                      <div className="stat-card">
                        <span className="feature-icon mint">
                          <Headphones size={21} />
                        </span>
                        <span>{tr("Ready for your review")}</span>
                        <b>
                          {review.length}
                          <small>{tr("attempts")}</small>
                        </b>
                        <button className="text-button" onClick={() => setTab("review")}>{tr("Take a closer listen")}</button>
                      </div>
                    </div>
                    {filtered.some(a => a.mock) && <div className="metric-note" style={{ marginBottom: 10 }}>
                      <AlertCircle size={15} /> {tr("Simulated demo data is shown for preview and labeled separately from real recordings.")}
                    </div>}
                    <div className="charts">
                      <Trend attempts={filtered} metric="delta" label="Finding a steadier voice" unit="dB vs baseline" color="#205bb0" daysCount={daysCount} />
                      <Trend attempts={filtered} metric="recognition" label="Everyday words, recognised" unit="% phrase match" color="#08768a" daysCount={daysCount} />
                    </div>
                    <div className="metric-note">
                      <ShieldCheck size={15} />{tr("Relative levels are not calibrated SPL. Phrase matching is not clinical intelligibility.")}</div>
                    <div className="section-heading">
                      <div>
                        <h2>{tr("Recent practice")}</h2>
                        <p>{tr("A little context behind every attempt.")}</p>
                      </div>
                      <span className="pill">
                        {recent.length} {tr("attempts in this period")}</span>
                    </div>
                    <Attempts rows={recent.slice(0, 20)} reload={load} />
                  </>}
                {tab === "review" && <>
                    <div className="section-heading">
                      <div>
                        <h2>{tr("A closer listen")}</h2>
                        <p>{tr("Uncertain and unconfirmed attempts, ready for your judgment.")}</p>
                      </div>
                      <Headphones className="section-symbol" />
                    </div>
                    <div className="review-explainer">
                      <AlertCircle size={20} />
                      <p>{tr("A low match can reflect recognition error. Listen to the recording before changing a practice plan.")}</p>
                    </div>
                    <Attempts rows={review} reload={load} review />
                  </>}
                {tab === "pack" && <Plan key={selected} patient={data.patient} saved={async () => {
              await load();
              setToast(tr("Practice plan saved."));
            }} />}
                {tab === "notes" && <Notes patient={data.patient} notes={data.notes} reload={load} />}
              </motion.div>
            </AnimatePresence>
          </>}
      </section>
    </main>;
}
function Attempts({
  rows,
  reload,
  review = false
}) {
  const [error, setError] = useState("");
  async function resolve(id) {
    try {
      await post(`/api/attempts/${id}/review`);
      reload();
    } catch (e) {
      setError(e.message);
    }
  }
  return <div className="attempts">
      {error && <p role="alert">{error}</p>}
      {!rows.length ? <div className="empty">
          <CheckCircle2 />
          <h3>{tr("All clear here.")}</h3>
          <p>{tr("No attempts in this view.")}</p>
        </div> : rows.map(a => <article className="attempt" key={a.id}>
            <div className="attempt-icon">
              <Volume2 size={20} />
            </div>
            <div className="attempt-copy">
              <h4>{a.target || tr(a.kind) + " · " + tr("Exercise")}</h4>
              <p>
                {new Date(a.created).toLocaleString()} / {tr(a.status)}{" "}
                {a.mock ? "· SIMULATED" : ""}
              </p>
              {a.transcript && <p>{tr("Heard:")}{a.transcript}</p>}
              <div className="attempt-metrics">
                <span>{tr("Match:")}{" "}
                  {a.confirmed && a.status !== "rejected" ? (a.payload.recognition ?? "—") + "%" : tr("Unconfirmed")}
                </span>
                <span>{tr("Level:")}{a.payload.delta ?? "—"} dB</span>
                <span>{tr("Pace:")}{a.payload.pace ?? "—"}{tr("wpm")}</span>
                <span>{tr("Pauses:")}{a.payload.pauses ?? "—"}</span>
              </div>
              {a.audio ? <audio controls preload="none" src={"/api/audio/" + a.id} /> : <small>{tr("No audio \u2014 seeded example")}</small>}
            </div>
            <div>
              <span className={"status-pill " + (a.status === "review" ? "amber" : "")}>
                {tr(a.status)}
              </span>
              {review && <button className="secondary compact" onClick={() => resolve(a.id)}>{tr("Mark reviewed")}</button>}
            </div>
          </article>)}
    </div>;
}
