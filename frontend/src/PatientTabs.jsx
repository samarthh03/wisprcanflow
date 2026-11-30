"use client";

import React from "react";
import { tr } from "./i18n";
import { Mic, Volume2, Plus, MessageCircle, Sun, Clock, Trash2, CalendarDays, HelpCircle, BarChart3, Heart, ShieldCheck } from "lucide-react";
import { Reveal, Week } from "./ui";
import { initials } from "./shared";

export default function PatientTabs({
  tab,
  setTab,
  me,
  t,
  todayPlanPack,
  notePracticeTarget,
  start,
  say,
  downloadReminderIcs,
  personalPhrases,
  newPhrase,
  setNewPhrase,
  newShare,
  setNewShare,
  dictating,
  dictateNote,
  dictatePersonal,
  addPersonalPhrase,
  toggleSharePersonal,
  deletePersonal,
  todayAttempt,
  earlierAttempt,
  defaultPack,
}) {
  const realDays = me.demo_history ? 0 : (me.practice_days || []).length;
  return (
    <>
      {tab === "today" && (
        <div className="patient-secondary-grid">
          <Reveal className="p-card today-plan-card" delay={0.04}>
            <div className="card-title">
              <h3>{tr("Today's plan")}</h3>
              <span className="duration"><Clock size={16} /> {tr("About 5 minutes")}</span>
            </div>
            <p className="muted-copy">
              {tr("3 phrases picked for you")}
              {realDays > 0 ? ` · ${realDays} ${t.days}` : me.demo_history ? ` · ${t.demoBanner}` : ""}
            </p>
            <ul className="plan-preview-list">
              {todayPlanPack().map((item, idx) => (
                <li key={idx}>
                  <span>{item.text}</span>
                  <button type="button" className="icon-button" aria-label={t.listen} onClick={() => say(item.text)}>
                    <Volume2 size={18} />
                  </button>
                </li>
              ))}
            </ul>
            <div className="button-row" style={{ marginTop: 12, justifyContent: "flex-start" }}>
              <button type="button" className="chip-button" disabled={!me.consent} onClick={() => start(todayPlanPack(), "pack")}>
                <Mic size={18} /> {t.start}
              </button>
              <button type="button" className="chip-button ghost" onClick={downloadReminderIcs}>
                <CalendarDays size={18} /> {tr("Remind me daily")}
              </button>
            </div>
          </Reveal>

          <Reveal className="therapist-card" delay={0.08}>
            <div className="card-title">
              <h3>{t.therapistNote}</h3>
              <span className="feature-icon peach"><Heart size={20} /></span>
            </div>
            <p className="encouragement">
              {me.notes?.[0]?.text || (me.language === "hi-IN" ? "अपना समय लें। आराम से अभ्यास करें।" : t.hint)}
            </p>
            <div className="button-row" style={{ marginTop: 12, justifyContent: "flex-start" }}>
              <button type="button" className="chip-button" onClick={() => say(me.notes?.[0]?.text || t.hint)}>
                <Volume2 size={18} /> {t.listen}
              </button>
              <button type="button" className="chip-button ghost" disabled={!me.consent} onClick={() => start(notePracticeTarget(), "single")}>
                <Mic size={18} /> {t.practiseThis}
              </button>
            </div>
            {me.notes?.[0]?.audio && <audio controls src={"/api/audio/" + me.notes[0].id} style={{ marginTop: 10, width: "100%" }} />}
            <div className="therapist-signature">
              <span className="avatar">{initials(me.therapist_name || "Aditi Sharma")}</span>
              <strong>{me.therapist_name || tr("Your therapist")}</strong>
            </div>
          </Reveal>
        </div>
      )}

      {tab === "talk" && (
        <>
          <Reveal className="p-card voice-board-card" delay={0.04}>
            <div className="card-title">
              <h3>{tr("Everyday voice board")}</h3>
              <span className="muted-copy">{tr("Tap any tile to speak aloud")}</span>
            </div>
            <div className="voice-board-grid">
              {[
                tr("I need water"),
                tr("Call my son"),
                tr("I am in pain"),
                tr("Please speak slowly"),
                tr("Yes"),
                tr("No"),
                ...personalPhrases.map(p => p.text),
              ].map((label, idx) => (
                <button key={idx} type="button" className="voice-tile" onClick={() => say(label)}>
                  <Volume2 size={20} />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </Reveal>

          <Reveal className="p-card my-phrases-card" delay={0.08}>
            <div className="card-title">
              <h3>{t.myPhrases}</h3>
              {dictateNote && (
                <span className={`provider-chip ${dictateNote === "key_not_set" ? "muted" : "live"}`}>
                  {dictateNote === "key_not_set" ? tr("Key not set") : dictateNote}
                </span>
              )}
            </div>
            <form className="my-phrases-form" onSubmit={addPersonalPhrase}>
              <input value={newPhrase} maxLength={300} placeholder={t.addMyPhrase} onChange={e => setNewPhrase(e.target.value)} />
              <button type="button" className="chip-button ghost" onClick={dictatePersonal} disabled={dictating}>
                <Mic size={18} /> {dictating ? t.listening : tr("Speak to add a phrase")}
              </button>
              <label className="share-toggle">
                <input type="checkbox" checked={newShare} onChange={e => setNewShare(e.target.checked)} />
                <span>{t.shareWithTherapist}</span>
              </label>
              <button type="submit" className="chip-button">
                <Plus size={18} /> {t.addMyPhrase}
              </button>
            </form>
            {personalPhrases.length === 0 ? (
              <p className="empty-state">{t.addMyPhrase}</p>
            ) : (
              <ul className="my-phrases-list">
                {personalPhrases.map(item => (
                  <li key={item.id}>
                    <span>{item.text}</span>
                    <div className="my-phrases-actions">
                      <button type="button" className="chip-button" onClick={() => start([item], "single")}>
                        <Mic size={16} /> {t.practiseThis}
                      </button>
                      <button type="button" className="chip-button ghost" onClick={() => toggleSharePersonal(item)}>
                        {item.shared ? tr("Shared") : tr("Private")}
                      </button>
                      <button type="button" className="icon-button" aria-label={tr("Delete phrase")} onClick={() => deletePersonal(item)}>
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Reveal>

          {me.scenarios?.length > 0 && (
            <Reveal className="p-card scenarios-card" delay={0.12}>
              <div className="card-title">
                <h3>{tr("Situations library")}</h3>
              </div>
              <div className="scenarios-grid">
                {me.scenarios.map((sc, i) => (
                  <div key={i} className="scenario-tile">
                    <p className="muted-copy">{sc.cue}</p>
                    <strong>{sc.text}</strong>
                    <div className="button-row" style={{ marginTop: 8, justifyContent: "flex-start" }}>
                      <button type="button" className="chip-button ghost" onClick={() => say(sc.text)}>
                        <Volume2 size={16} /> {t.listen}
                      </button>
                      <button type="button" className="chip-button" disabled={!me.consent} onClick={() => start([sc], "conversation")}>
                        <Mic size={16} /> {t.practiseThis}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </Reveal>
          )}
        </>
      )}

      {tab === "progress" && (
        <div className="patient-secondary-grid">
          <Reveal delay={0.04}>
            <Week days={me.practice_days || []} language={me.language} simulated={me.demo_history} />
          </Reveal>
          <Reveal className="p-card earlier-vs-today" delay={0.08}>
            <div className="card-title">
              <h3>{tr("Voice diary")}</h3>
              <span className="muted-copy">{tr("Practice measure, not a clinical score")}</span>
            </div>
            {todayAttempt && earlierAttempt ? (() => {
              const dbDiff = (todayAttempt.payload?.db != null && earlierAttempt.payload?.db != null)
                ? (todayAttempt.payload.db - earlierAttempt.payload.db).toFixed(1)
                : null;
              return (
                <>
                  <p><strong>{todayAttempt.target}</strong></p>
                  {dbDiff !== null && (
                    <p className="diary-highlight">
                      {Number(dbDiff) >= 0 ? `+${dbDiff} dB` : `${dbDiff} dB`} vs earlier recording
                    </p>
                  )}
                  <div className="button-row" style={{ marginTop: 10, justifyContent: "flex-start" }}>
                    <button type="button" className="chip-button ghost" onClick={() => new Audio("/api/audio/" + earlierAttempt.id).play().catch(() => {})}>
                      <Volume2 size={18} /> {t.playEarlier}
                    </button>
                    <button type="button" className="chip-button" onClick={() => new Audio("/api/audio/" + todayAttempt.id).play().catch(() => {})}>
                      <Volume2 size={18} /> {t.playToday}
                    </button>
                  </div>
                </>
              );
            })() : (
              <p className="empty-state">{t.earlierVsToday} — record the same phrase across two sessions to compare your voice.</p>
            )}
          </Reveal>
        </div>
      )}

      {tab === "help" && (
        <Reveal className="p-card help-tab-card" delay={0.04}>
          <div className="card-title">
            <h3>{t.micRecoveryTitle}</h3>
          </div>
          <p>{t.micRecoverySteps}</p>
          <div className="button-row" style={{ marginTop: 12, justifyContent: "flex-start" }}>
            <button type="button" className="chip-button" onClick={() => start(defaultPack, "pack")}>
              <Mic size={18} /> {t.start}
            </button>
            <button type="button" className="chip-button ghost" onClick={downloadReminderIcs}>
              <CalendarDays size={18} /> {tr("Remind me daily")}
            </button>
          </div>
          <p className="privacy-note" style={{ marginTop: 14 }}>
            <ShieldCheck size={20} />
            {t.privacy}
          </p>
        </Reveal>
      )}

      <nav className="patient-bottom-nav" aria-label="Patient sections">
        {[
          { id: "today", label: tr("Today"), Icon: Sun },
          { id: "talk", label: tr("Talk"), Icon: MessageCircle },
          { id: "progress", label: tr("Progress"), Icon: BarChart3 },
          { id: "help", label: tr("Help"), Icon: HelpCircle },
        ].map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            className={`bottom-tab ${tab === id ? "on" : ""}`}
            aria-current={tab === id ? "page" : undefined}
            onClick={() => setTab(id)}
          >
            <Icon size={20} />
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </>
  );
}
