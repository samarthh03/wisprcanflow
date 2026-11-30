"use client";

import { tr } from "./i18n";
import React, { useState, useEffect, useRef } from "react";
import { MotionConfig, AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Flower2, Mic, Volume2, Check, Pause, RotateCcw, ShieldCheck, Heart, CalendarDays, Activity, Users, Headphones, LogOut, Play, Plus, WifiOff, CheckCircle2, AlertCircle, ChevronRight, Download, MessageCircle, Settings, Leaf, Sun, Sparkles, Clock, Search, SlidersHorizontal, ArrowLeft, BookOpen, LayoutDashboard, BarChart3, X, Accessibility, RefreshCw } from "lucide-react";
import locales from "./locales.json";
import { api, queue, formFor, syncQueue } from "./api";
import { openMic, capture, speak, Recognition } from "./audio";
import { Reveal, VoiceOrb, PhrasePreview, Week, SessionRail, Skeleton, Status } from "./ui";
import { post, langName } from "./shared";
export default function Plan({
  patient,
  saved
}) {
  const [target, setTarget] = useState(patient.target),
    [phrases, setPhrases] = useState(patient.pack),
    [language, setLanguage] = useState(patient.language),
    [paceMin, setPaceMin] = useState(patient.pace_min ?? 70),
    [paceMax, setPaceMax] = useState(patient.pace_max ?? 130),
    [greenCutoff, setGreenCutoff] = useState(patient.green_cutoff ?? 80),
    [amberCutoff, setAmberCutoff] = useState(patient.amber_cutoff ?? 50),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  async function save(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (language !== patient.language) throw Error(tr("Select the patient\u2019s profile language before assigning. You can export other-language packs."));
      await api("/api/patients/" + patient.id, {
        method: "PATCH",
        body: JSON.stringify({
          target: Number(target),
          pack: phrases,
          pace_min: Number(paceMin),
          pace_max: Number(paceMax),
          green_cutoff: Number(greenCutoff),
          amber_cutoff: Number(amberCutoff)
        })
      });
      saved();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  function exportPack() {
    const url = URL.createObjectURL(new Blob([JSON.stringify({
      language,
      phrases
    }, null, 2)], {
      type: "application/json"
    }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "phrase-pack-" + language + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <form className="panel plan" onSubmit={save}>
      <h2>{tr("A plan for everyday conversations")}</h2>
      <p className="muted">{tr("Use comfortable, individual targets. Relative microphone levels are not calibrated sound pressure levels. Speech recognition can be less accurate for disordered speech. Scores are a practice aid, not a diagnosis.")}</p>
      {error && <div className="notice" role="alert">
          {error}
        </div>}
      <div className="form-grid">
        <label>{tr("Target above baseline (dB)")}<input type="number" min="0" max="12" step="0.5" value={target} onChange={e => setTarget(e.target.value)} required />
        </label>
        <label>{tr("Phrase-pack language")}<select value={language} onChange={e => {
          setLanguage(e.target.value);
          setPhrases(e.target.value === patient.language ? patient.pack : locales[e.target.value].phrases);
        }}>
            {Object.entries(locales).filter(([code]) => code !== "ta-IN" || patient.language === code).map(([k, v]) => <option value={k} key={k}>
                {v.name}
              </option>)}
          </select>
        </label>
        <label>{tr("Calm pace min (wpm)")}<input type="number" min="30" max="180" value={paceMin} onChange={e => setPaceMin(e.target.value)} required />
        </label>
        <label>{tr("Calm pace max (wpm)")}<input type="number" min="50" max="240" value={paceMax} onChange={e => setPaceMax(e.target.value)} required />
        </label>
        <label>{tr("Green cutoff (%)")}<input type="number" min="40" max="100" value={greenCutoff} onChange={e => setGreenCutoff(e.target.value)} required />
        </label>
        <label>{tr("Amber cutoff (%)")}<input type="number" min="10" max="95" value={amberCutoff} onChange={e => setAmberCutoff(e.target.value)} required />
        </label>
      </div>
      {phrases.map((p, i) => <div className="phrase-editor" key={i}>
          <span>{i + 1}</span>
          <div>
            <label>{tr("Phrase")}<input value={p.text} required maxLength={300} onChange={e => setPhrases(ps => ps.map((x, j) => j === i ? {
            ...x,
            text: e.target.value
          } : x))} />
            </label>
            <label>{tr("Roman reading aid")}<input value={p.roman || ""} onChange={e => setPhrases(ps => ps.map((x, j) => j === i ? {
            ...x,
            roman: e.target.value
          } : x))} />
            </label>
          </div>
          <button type="button" className="text-button" disabled={phrases.length <= 1} onClick={() => setPhrases(ps => ps.filter((_, j) => j !== i))}>{tr("Remove")}</button>
        </div>)}
      <div className="button-row">
        <button type="button" className="secondary" disabled={phrases.length >= 30} onClick={() => setPhrases([...phrases, {
        text: "",
        roman: ""
      }])}>
          <Plus />{tr("Add phrase")}</button>
        <button type="button" className="secondary" onClick={exportPack}>
          <Download />{tr("Export pack")}</button>
        <button type="button" className="secondary" disabled={busy} onClick={async () => {
          setBusy(true);
          try {
            await post("/api/patients/" + patient.id + "/approve-phrases");
            saved();
          } catch (err) {
            setError(err.message);
          } finally {
            setBusy(false);
          }
        }}>
          <Check />{tr("Approve all")}</button>
        <button className="primary" disabled={busy}>{tr("Save plan")}</button>
      {phrases[0]?.text && <div className="panel" style={{ marginTop: 12, background: "#f5fafc", width: "100%" }}>
          <small className="muted">{tr("Patient preview")}</small>
          <p style={{ fontSize: 18, fontWeight: 600, margin: "4px 0 0" }}>{phrases[0].text}</p>
          {phrases[0].roman && <p className="muted" style={{ margin: "2px 0 0" }}>{phrases[0].roman}</p>}
        </div>}
      </div>
      <p className="microcopy">{tr("Patient sessions use the first five phrases. Language is fixed in the patient profile.")}</p>
    </form>;
}
