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
export default function Notes({
  patient,
  notes,
  reload
}) {
  const [text, setText] = useState(""),
    [audio, setAudio] = useState(null),
    [recording, setRecording] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const abort = useRef(null),
    mic = useRef(null);
  useEffect(() => () => {
    abort.current?.abort();
    mic.current?.getTracks().forEach(t => t.stop());
  }, []);
  async function record() {
    setError("");
    try {
      mic.current = await openMic();
      abort.current = new AbortController();
      setRecording(true);
      const r = await capture(mic.current, {
        maxSeconds: 15,
        autoStop: false,
        signal: abort.current.signal
      });
      setAudio(r.blob);
    } catch (e) {
      if (e.name !== "AbortError") setError(e.message);
    } finally {
      mic.current?.getTracks().forEach(t => t.stop());
      setRecording(false);
    }
  }
  async function send(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const f = new FormData();
      f.append("text", text);
      if (audio) f.append("audio", audio, "note.wav");
      await api("/api/patients/" + patient.id + "/notes", {
        method: "POST",
        body: f
      });
      setText("");
      setAudio(null);
      reload();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return <div className="panel">
      <h2>{tr("A little encouragement goes a long way.")}</h2>
      <p className="muted">{tr("Write in")}{langName(patient.language)}{tr("or record a voice note (15 seconds).")}</p>
      <form onSubmit={send}>
        {patient.pack?.length > 0 && <label>{tr("Include a phrase for \"Practise this\"")}<select defaultValue="" onChange={e => {
          if (!e.target.value) return;
          setText(prev => prev ? `${prev.trim()} — ${e.target.value}` : e.target.value);
        }}>
              <option value="">{tr("Choose a phrase from their pack\u2026")}</option>
              {patient.pack.map((p, i) => <option key={i} value={p.text}>{p.text}</option>)}
            </select>
          </label>}
        <label>{tr("Message")}<textarea value={text} onChange={e => setText(e.target.value)} maxLength={2000} rows={4} placeholder={tr("A personal note for your patient\u2026")} />
        </label>
        <div className="button-row">
          <button type="button" className="secondary" onClick={record} disabled={recording}>
            {recording ? <Activity /> : <Mic />}
            {recording ? tr("Recording for 15 seconds\u2026") : audio ? tr("Record again") : tr("Record voice note")}
          </button>
          <button className="primary" disabled={busy || recording || !text.trim() && !audio}>{tr("Send note")}</button>
        </div>
        {audio && <p>{tr("Voice note ready to send.")}</p>}
        {error && <p role="alert">{error}</p>}
      </form>
      <div className="notes-list">
        {notes.map(n => <article key={n.id}>
            <small>{new Date(n.created).toLocaleString()}</small>
            <p>{n.text}</p>
            {n.audio && <audio controls src={"/api/audio/" + n.id} />}
          </article>)}
      </div>
    </div>;
}
