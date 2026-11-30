"use client";

import { tr } from "./i18n";
import React, { useState, useEffect, useRef } from "react";
import { MotionConfig, AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Flower2, Mic, Volume2, Check, Pause, RotateCcw, ShieldCheck, Heart, CalendarDays, Activity, Users, Headphones, LogOut, Play, Plus, WifiOff, CheckCircle2, AlertCircle, ChevronRight, Download, MessageCircle, Settings, Leaf, Sun, Sparkles, Clock, Search, SlidersHorizontal, ArrowLeft, BookOpen, LayoutDashboard, BarChart3, X, Accessibility, RefreshCw } from "lucide-react";
import { setInterfaceLanguage } from "./i18n";
import locales from "./locales.json";
import { api, queue, formFor, syncQueue } from "./api";
import { openMic, capture, speak, Recognition } from "./audio";
import { Reveal, VoiceOrb, PhrasePreview, Week, SessionRail, Skeleton, Status } from "./ui";
import { post, langName, Brand, initials, shortDisplayName } from "./shared";
import Patient from "./Patient";
const Dashboard = React.lazy(() => import("./Dashboard"));
const Caregiver = React.lazy(() => import("./Caregiver"));
const Profile = React.lazy(() => import("./Profile"));
export default function App() {
  const [me, setMe] = useState(null),
    [config, setConfig] = useState(null),
    [loading, setLoading] = useState(true),
    [page, setPage] = useState(location.hash.slice(1) || "patient"),
    [error, setError] = useState(""),
    [reduce, setReduce] = useState(localStorage.getItem("reduced-motion") === "true"),
    [highContrast, setHighContrast] = useState(localStorage.getItem("high-contrast") === "true"),
    [tourStep, setTourStep] = useState(-1);
  async function load() {
    try {
      const c = await api("/api/config");
      setConfig(c);
      localStorage.setItem("cached-config", JSON.stringify(c));
      const u = await api("/api/me").catch(e => {
        if (e.status === 401) return null;
        throw e;
      });
      setMe(u);
      if (u?.role === "patient") localStorage.setItem("cached-profile", JSON.stringify(u));
      setError("");
    } catch (e) {
      if (!navigator.onLine) {
        const cached = localStorage.getItem("cached-profile");
        if (cached) setMe(JSON.parse(cached));
        setConfig(JSON.parse(localStorage.getItem("cached-config") || "null"));
      } else setError(e.message);
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    document.documentElement.dataset.contrast = highContrast ? "high" : "normal";
    localStorage.setItem("high-contrast", String(highContrast));
  }, [highContrast]);
  useEffect(() => {
    load();
    const visibility = () => document.documentElement.toggleAttribute("data-page-hidden", document.hidden);
    document.addEventListener("visibilitychange", visibility);
    const h = () => setPage(location.hash.slice(1) || "patient");
    window.addEventListener("hashchange", h);
    return () => { window.removeEventListener("hashchange", h); document.removeEventListener("visibilitychange", visibility); };
  }, []);
  useEffect(() => {
    document.documentElement.dataset.motion = reduce ? "reduced" : "system";
    localStorage.setItem("reduced-motion", String(reduce));
  }, [reduce]);
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  useEffect(() => {
    // AnimatePresence finishes the old screen before resetting the new page.
    const timer = window.setTimeout(() => window.scrollTo({
      top: 0,
      behavior: "instant"
    }), 260);
    return () => window.clearTimeout(timer);
  }, [me?.id, page]);
  useEffect(() => {
    const onStorage = event => {
      if (event.key === "practice-signout") {
        setMe(null);
        location.hash = "patient";
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  async function logout() {
    try {
      await post("/api/logout");
      localStorage.setItem("practice-signout", String(Date.now()));
      localStorage.removeItem("cached-profile");
      setMe(null);
      location.replace("/studio.html");
    } catch (e) {
      setError(e.message);
    }
  }
  useEffect(() => {
    if (!loading && !me && config && navigator.onLine) location.replace("/studio.html");
    document.documentElement.lang = me?.role === "patient" ? me.language : localStorage.getItem("practice-language") || "hi-IN";
  }, [loading, me, config]);
  setInterfaceLanguage(me?.role === "patient" ? me.language : localStorage.getItem("practice-language"));
  if (loading) return <div className="boot-screen">
        <div className="boot-orb" />
        <p>{tr("Opening your practice space\u2026")}</p>
      </div>;
  const role = me?.role;
  async function goTourStep(stepIdx) {
    setTourStep(stepIdx);
    try {
      if (stepIdx === 0) {
        await post("/api/demo?language=hi-IN&condition=parkinsons");
        location.hash = "patient";
      } else if (stepIdx === 1) {
        await post("/api/demo/therapist");
        location.hash = "therapist";
      } else if (stepIdx === 2) {
        await post("/api/demo?language=hi-IN&condition=parkinsons");
        location.hash = "caregiver";
      }
      await load();
    } catch {}
  }
  return <MotionConfig reducedMotion={reduce ? "always" : "user"}>
      <div className={`app-shell ${role === "therapist" ? "clinician-shell" : ""}`}>
        <a className="skip-link" href="#main-content">{tr("Skip to content")}</a>
        <header className="header">
          <Brand />
          <nav className="header-actions" aria-label={tr("Account")}>
            {config?.demo && <button type="button" className="motion-toggle" onClick={() => goTourStep(0)}>
                <Sparkles size={17} />
                <span>{tr("Demo tour")}</span>
              </button>}
            <button className={"motion-toggle " + (reduce ? "selected" : "")} onClick={() => setReduce(!reduce)} aria-pressed={reduce} title={tr("Reduce animations")}>
              <Accessibility size={19} />
              <span>{reduce ? tr("Motion reduced") : tr("Reduce motion")}</span>
            </button>
            <button className={"motion-toggle " + (highContrast ? "selected" : "")} onClick={() => setHighContrast(!highContrast)} aria-pressed={highContrast}>
              <span>{highContrast ? "High contrast on" : "High contrast"}</span>
            </button>
            {me ? <>
                <span className="header-divider" />
                <a href={role === "patient" ? "#settings" : "#therapist"} className="profile-link">
                  <span className="avatar small">
                    {initials(me.name)}
                  </span>
                  <span>
                    {shortDisplayName(me.name)}
                    <small>
                      {role === "therapist" ? tr("Care workspace") : langName(me.language)}
                    </small>
                  </span>
                </a>
                {role === "therapist" && <button onClick={logout} className="icon-button" aria-label={tr("Sign out")}>
                    <LogOut size={19} />
                  </button>}
              </> : <a href="#therapist-login" className="header-login">{tr("Sign in")}</a>}
          </nav>
        </header>
        {error && <div className="global-error">
            <Status type="error">
              {error}{" "}
              <button onClick={load} className="text-button">{tr("Try again")}</button>
            </Status>
          </div>}
        <div id="main-content">
          <AnimatePresence mode="wait">
            <motion.div key={!me ? "welcome" : role === "therapist" ? "therapist" : page} initial={{
            opacity: 0,
            y: 8
          }} animate={{
            opacity: 1,
            y: 0
          }} exit={{
            opacity: 0,
            y: -5
          }} transition={{
            duration: 0.2
          }}>
              {!me ? config ? <a href="/studio.html">{tr("Open voice studio")}</a> : <div className="connection-panel">
                    <WifiOff />
                    <h1>{tr("Let\u2019s reconnect.")}</h1>
                    <p>{tr("The app couldn\u2019t reach its server. Check that it is running, then try again.")}</p>
                    <button className="primary" onClick={load}>{tr("Reconnect")}</button>
                  </div> : role === "therapist" ? <React.Suspense fallback={<Skeleton />}><Dashboard me={me} /></React.Suspense> : page === "caregiver" ? <React.Suspense fallback={<Skeleton />}><Caregiver me={me} /></React.Suspense> : page === "settings" ? <React.Suspense fallback={<Skeleton />}><Profile me={me} refresh={load} logout={logout} /></React.Suspense> : <Patient me={me} config={config || {
              scorer: "unknown"
            }} refresh={load} />}
            </motion.div>
          </AnimatePresence>
        </div>
        <footer>
          <span>
            <ShieldCheck size={15} />{tr("Thoughtfully made for everyday practice.")}</span>
          <span>{tr("Home practice support. Not a diagnostic tool.")}</span>
          {role === "patient" && <a href="#settings">{tr("Profile & consent")}</a>}
        </footer>
        {tourStep >= 0 && <div className="tour-overlay" role="dialog" aria-label={tr("Demo tour")}>
            <div className="tour-card">
              <div className="tour-head">
                <span className="pill">{tr("Demo tour")} · {tourStep + 1} / 3</span>
                <button type="button" className="icon-button" aria-label="Close" onClick={() => setTourStep(-1)}>
                  <X size={18} />
                </button>
              </div>
              <h3>{tourStep === 0 ? "1. Patient: Live Feedback & Voice Board" : tourStep === 1 ? "2. Therapist: Needs You Today & Wispr Notes" : "3. Caregiver: Weekly Summary & WhatsApp Share"}</h3>
              <p>{tourStep === 0 ? "Try Today's 3-phrase plan with live loudness/pace meters, or open the Talk tab to tap Voice Board tiles and dictate phrases." : tourStep === 1 ? "See patients needing attention today, dictate clinical notes with Wispr, and export printable/CSV reports." : "View a plain-language weekly summary in the patient's language and share it directly on WhatsApp."}</p>
              <div className="button-row" style={{ marginTop: 12 }}>
                {tourStep < 2 ? <button type="button" className="primary" onClick={() => goTourStep(tourStep + 1)}>{tr("Next")}</button> : <button type="button" className="primary" onClick={() => setTourStep(-1)}>{tr("Got it")}</button>}
              </div>
            </div>
          </div>}
      </div>
    </MotionConfig>;
}
