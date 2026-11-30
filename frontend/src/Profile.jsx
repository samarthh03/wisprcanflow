"use client";

import { tr } from "./i18n";
import React, { useState, useEffect, useRef } from "react";
import { MotionConfig, AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Flower2, Mic, Volume2, Check, Pause, RotateCcw, ShieldCheck, Heart, CalendarDays, Activity, Users, Headphones, LogOut, Play, Plus, WifiOff, CheckCircle2, AlertCircle, ChevronRight, Download, MessageCircle, Settings, Leaf, Sun, Sparkles, Clock, Search, SlidersHorizontal, ArrowLeft, BookOpen, LayoutDashboard, BarChart3, X, Accessibility, RefreshCw } from "lucide-react";
import locales from "./locales.json";
import { api, queue, formFor, syncQueue } from "./api";
import { openMic, capture, speak, Recognition } from "./audio";
import { Reveal, VoiceOrb, PhrasePreview, Week, SessionRail, Skeleton, Status } from "./ui";
import { langName } from "./shared";
export default function Profile({
  me,
  refresh,
  logout
}) {
  const [consent, setConsent] = useState(!!me.consent),
    [caregiver, setCaregiver] = useState(!!me.caregiver),
    [message, setMessage] = useState(""),
    [deleteConfirm, setDeleteConfirm] = useState(false);
  async function save() {
    try {
      await api("/api/consent", {
        method: "PATCH",
        body: JSON.stringify({
          consent,
          caregiver
        })
      });
      await refresh();
      setMessage(tr("Preferences saved."));
    } catch (e) {
      setMessage(e.message);
    }
  }
  async function remove() {
    try {
      await api("/api/my-data", {
        method: "DELETE"
      });
      for (const x of await queue("getAll")) if (x.uid === me.id) await queue("delete", x.id);
      localStorage.removeItem("cached-profile");
      await refresh();
      setMessage(tr("Recordings, notes and practice history deleted."));
      setDeleteConfirm(false);
    } catch (e) {
      setMessage(e.message);
    }
  }
  return <main className="profile panel">
      <a href="#patient">{tr("Back to practice")}</a>
      <h1>{tr("Your profile & consent")}</h1>
      <p>
        {me.name} / {langName(me.language)}
      </p>
      <label className="check">
        <input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} />{tr("Allow practice audio storage, live transcription via Sarvam when configured, and access by my linked therapist.")}</label>
      <label className="check">
        <input type="checkbox" checked={caregiver} onChange={e => setCaregiver(e.target.checked)} />{tr("Enable a weekly caregiver text summary.")}</label>
      <p>{tr("Browser voice commands may use your browser vendor\u2019s speech service. Unsent recordings stay on this device until uploaded or deleted. Do not use shared devices for private practice.")}</p>
      <div className="button-row">
        <button className="primary" onClick={save}>{tr("Save preferences")}</button>
        <button className="secondary" onClick={logout}>{tr("Sign out")}</button>
      </div>
      <hr />
      <button className="text-button danger" onClick={() => setDeleteConfirm(true)}>{tr("Delete my recordings and practice history")}</button>
      {deleteConfirm && <div className="notice">
          <p>{tr("This permanently removes server recordings, notes, practice history and this device\u2019s queued recordings.")}</p>
          <button className="secondary" onClick={remove}>{tr("Delete permanently")}</button>
          <button className="text-button" onClick={() => setDeleteConfirm(false)}>{tr("Cancel")}</button>
        </div>}
      {message && <p role="status">{message}</p>}
    </main>;
}
