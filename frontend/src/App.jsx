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
import { post, langName, Brand } from "./shared";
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
    [reduce, setReduce] = useState(localStorage.getItem("reduced-motion") === "true");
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
  return <MotionConfig reducedMotion={reduce ? "always" : "user"}>
      <div className={`app-shell ${role === "therapist" ? "clinician-shell" : ""}`}>
        <a className="skip-link" href="#main-content">{tr("Skip to content")}</a>
        <header className="header">
          <Brand />
          <nav className="header-actions" aria-label={tr("Account")}>
            <button className={"motion-toggle " + (reduce ? "selected" : "")} onClick={() => setReduce(!reduce)} aria-pressed={reduce} title={tr("Reduce animations")}>
              <Accessibility size={19} />
              <span>{reduce ? tr("Motion reduced") : tr("Reduce motion")}</span>
            </button>
            {me ? <>
                <span className="header-divider" />
                <a href={role === "patient" ? "#settings" : "#therapist"} className="profile-link">
                  <span className="avatar small">
                    {me.name.split(" ").map(x => x[0]).slice(0, 2).join("")}
                  </span>
                  <span>
                    {me.name.split(" ")[0]}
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
      </div>
    </MotionConfig>;
}
