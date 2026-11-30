"use client";

import { tr } from "./i18n";
import React, { useState, useEffect } from "react";
import { Flower2, Volume2, Check, ShieldCheck, Heart, CalendarDays, MessageCircle, ArrowLeft, Bell } from "lucide-react";
import locales from "./locales.json";
import { api } from "./api";
import { speak } from "./audio";
import { Reveal, Week, Skeleton, Status } from "./ui";
import { langName } from "./shared";
export default function Caregiver({
  me
}) {
  const t = locales[me.language] || locales["en-IN"];
  const [data, setData] = useState(null),
    [error, setError] = useState(""),
    [copied, setCopied] = useState(false),
    [view, setView] = useState("summary"),
    // "summary" | "help"
    [reminderTime, setReminderTime] = useState(() => localStorage.getItem("caregiver-reminder-" + me.id) || "");
  useEffect(() => {
    api("/api/patients/" + me.id + "/summary").then(setData).catch(e => setError(e.message));
  }, [me.id]);
  const shareText = data ? `${data.text}${data.recognition !== null ? ` (${data.recognition}% ${tr("Clarity")})` : ""}` : "";
  return <main className="caregiver">
      <a href="#patient" className="back-link">
        <ArrowLeft size={18} /> {t.back}
      </a>
      <Reveal className="summary-hero">
        <span className="family-emblem">
          <Heart size={38} />
          <i>✦</i>
        </span>
        <h1>{t.family}</h1>
        <p>
          {me.name} / {langName(me.language)}
        </p>
        <div className="button-row" style={{
        marginTop: 12
      }}>
          <button type="button" className={view === "summary" ? "primary" : "secondary"} onClick={() => setView("summary")}>
            {t.week}
          </button>
          <button type="button" className={view === "help" ? "primary" : "secondary"} onClick={() => setView("help")}>
            <Bell size={18} />{tr("Caregiver help & reminders")}</button>
        </div>
      </Reveal>

      {error && <Status type="error">{error}</Status>}
      {!data && !error && <Skeleton />}

      {view === "help" ? <Reveal className="summary-card" delay={0.08}>
          <h2>{tr("How to help at home")}</h2>
          <p className="muted">{tr("Find a quiet room, sit comfortably at arm's length from the microphone, and give each phrase unhurried time.")}</p>
          <div className="form-grid" style={{
        marginTop: 16
      }}>
            <label>{tr("Daily practice reminder (saved on this device)")}<input type="time" value={reminderTime} onChange={e => {
            setReminderTime(e.target.value);
            localStorage.setItem("caregiver-reminder-" + me.id, e.target.value);
          }} />
            </label>
          </div>
          <div className="privacy-note" style={{
        marginTop: 16
      }}>
            <ShieldCheck size={19} />
            <span>{tr("Caregiver sharing is")}{me.caregiver === 1 ? tr("enabled") : tr("off")}{tr(". You can update permissions anytime in")}<a href="#settings">{tr("Profile & consent")}</a>.
            </span>
          </div>
        </Reveal> : data && <Reveal className="summary-card" delay={0.1}>
            <div className="summary-card-top">
              <span className="pill">
                <CalendarDays size={15} /> {t.week}
              </span>
            </div>
            <p className="summary-text" lang={me.language}>
              {data.text}
            </p>
            <div className="summary-stat">
              <span className="feature-icon lavender">
                <CalendarDays size={24} />
              </span>
              <b>{data.sessions}</b>
              <div>
                <strong>{t.homePractice}</strong>
                {data.recognition !== null && <small style={{
            display: "block",
            color: "var(--muted)"
          }}>{tr("Confirmed average:")}{data.recognition}%
                  </small>}
              </div>
              <div className="summary-petals" aria-hidden="true">
                <Flower2 size={96} strokeWidth={0.8} />
              </div>
            </div>
            <Week days={me.practice_days || []} language={me.language} simulated={me.demo_history} />
            {me.demo_history && <p className="demo-banner">{t.demoBanner}</p>}
            <div className="button-row">
              <button className="primary" onClick={() => speak(data.text, me.language)}>
                <Volume2 size={23} />
                {t.listen}
              </button>
              <a className="secondary" style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 8,
          textDecoration: "none",
          padding: "12px 20px",
          borderRadius: 999
        }} href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noopener noreferrer">
                <MessageCircle size={20} />{tr("Share on WhatsApp")}</a>
              <button className="secondary" onClick={async () => {
          try {
            await navigator.clipboard.writeText(shareText);
            setCopied(true);
          } catch {
            setError(tr("Select the summary text to copy it."));
          }
        }}>
                {copied ? <Check size={20} /> : <MessageCircle size={20} />}{" "}
                {copied ? t.copied : t.copy}
              </button>
            </div>
            <div className="privacy-note">
              <ShieldCheck size={19} /> {t.shared}
            </div>
          </Reveal>}
    </main>;
}
