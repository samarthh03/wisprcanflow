"use client";

import { tr } from "./i18n";
import locales from "./locales.json";
import React, { useState, useEffect, useRef } from "react";
import { motion, useReducedMotion, AnimatePresence } from "motion/react";
import { Mic, Check, Volume2, Activity, Sun, Heart, ShieldCheck, CalendarDays, Sparkles, ChevronRight, MessageCircle, Headphones } from "lucide-react";
export const Reveal = React.forwardRef(function Reveal({
  children,
  className = "",
  delay = 0,
  ...props
}, ref) {
  const reduced = useReducedMotion();
  return <motion.div ref={ref} className={className} initial={reduced ? false : {
    opacity: 0,
    y: 14
  }} animate={{
    opacity: 1,
    y: 0
  }} transition={{
    duration: 0.45,
    delay,
    ease: [0.2, 0.7, 0.2, 1]
  }} {...props}>
      {children}
    </motion.div>;
});
export function VoiceOrb({
  live = false,
  level = -70,
  onActivate,
  label,
  className = ""
}) {
  const ref = useRef(null);
  const lastAngle = useRef(0);
  const strength = live ? Math.max(0, Math.min(1, (level + 65) / 50)) : 0;
  const calm = () => document.documentElement.dataset.motion === "reduced" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const clamp = v => Math.max(-1, Math.min(1, v));
  // The orb follows the cursor anywhere on the page: it tilts toward it, its sheen moves
  // with it, and the highlight on the ring points at it. Closer means a stronger glow.
  useEffect(() => {
    let frame = 0,
      last = null;
    function apply() {
      frame = 0;
      const el = ref.current;
      if (!el || !last || calm()) return;
      const r = el.getBoundingClientRect();
      const half = r.width / 2 || 1;
      const rx = last.x - (r.left + half),
        ry = last.y - (r.top + r.height / 2);
      const dist = Math.hypot(rx, ry);
      const k = Math.min(1, dist / half);
      const dx = dist ? rx / dist * k : 0,
        dy = dist ? ry / dist * k : 0;
      let angle = Math.atan2(rx, -ry) * 180 / Math.PI;
      angle += Math.round((lastAngle.current - angle) / 360) * 360;
      lastAngle.current = angle;
      const near = Math.max(0, 1 - dist / (Math.max(window.innerWidth, window.innerHeight) * 0.6));
      el.style.setProperty("--ry", (clamp(dx) * 5).toFixed(1) + "deg");
      el.style.setProperty("--rx", (-clamp(dy) * 5).toFixed(1) + "deg");
      el.style.setProperty("--gx", (50 + clamp(dx) * 28).toFixed(0) + "%");
      el.style.setProperty("--gy", (50 + clamp(dy) * 28).toFixed(0) + "%");
      el.style.setProperty("--ha", angle.toFixed(1) + "deg");
      el.style.setProperty("--hov", (0.35 + near * 0.65).toFixed(3));
    }
    function move(e) {
      if (calm() || e.pointerType === "touch") return;
      last = {
        x: e.clientX,
        y: e.clientY
      };
      if (!frame) frame = requestAnimationFrame(apply);
    }
    function out() {
      last = null;
      const el = ref.current;
      if (!el) return;
      el.style.setProperty("--rx", "0deg");
      el.style.setProperty("--ry", "0deg");
      el.style.setProperty("--hov", "0");
    }
    const surface = ref.current;
    surface?.addEventListener("pointermove", move, {
      passive: true
    });
    surface?.addEventListener("pointerleave", out);
    return () => {
      cancelAnimationFrame(frame);
      surface?.removeEventListener("pointermove", move);
      surface?.removeEventListener("pointerleave", out);
    };
  }, []);
  function pulse() {
    const el = ref.current;
    if (!el) return;
    el.classList.remove("is-pulse");
    void el.offsetWidth;
    el.classList.add("is-pulse");
  }
  const interactive = typeof onActivate === "function";
  return <div ref={ref} className={(live ? "voice-dial is-live " : "voice-dial ") + className} {...interactive ? {
    role: "button",
    tabIndex: 0,
    "aria-label": label || tr("Hear a greeting")
  } : {
    "aria-hidden": "true"
  }} style={{
    "--swell": 1 + strength * 0.105,
    "--arc": 360 * strength + "deg",
    "--lv": strength
  }} onClick={() => {
    pulse();
    if (interactive) onActivate();
  }} onKeyDown={e => {
    if (interactive && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      pulse();
      onActivate();
    }
  }} onAnimationEnd={e => {
    if (e.animationName === "dial-ripple") e.currentTarget.classList.remove("is-pulse");
  }}>
      <span className="dial-ticks" />
      <span className="dial-hover" />
      <span className="dial-signal" />
      <span className="dial-ripple" />
      <i className="dial-pin" />
      <img src="/voice-orb.webp" width="720" height="720" alt="" />
      <span className="dial-sheen" />
    </div>;
}
export function PhrasePreview({
  pack,
  t,
  language,
  onHear,
  disabled = false
}) {
  const [i, setI] = useState(0);
  const list = (pack || []).slice(0, 5);
  if (!list.length) return null;
  const p = list[i % list.length];
  return <div className="phrase-preview" lang={language}>
      <div className="phrase-preview-head">
        <MessageCircle size={20} />
        <span>{t.everyday}</span>
      </div>
      <p key={p.text} className="phrase-preview-text">{p.text}</p>
      {p.roman && <p className="roman">{p.roman}</p>}
      <div className="phrase-preview-actions">
        <button type="button" className="chip-button" onClick={() => onHear(p.text)} disabled={disabled}>
          <Volume2 size={24} />
          {t.listen}
        </button>
        <button type="button" className="chip-button ghost" onClick={() => setI((i + 1) % list.length)}>
          {t.next}
          <ChevronRight size={24} />
        </button>
      </div>
      <div className="phrase-dots" role="group" aria-label={t.fivePhrases}>
        {list.map((_, k) => <button key={k} type="button" aria-label={`${t.phrase} ${k + 1}`} aria-current={k === i ? "true" : undefined} onClick={() => setI(k)} />)}
      </div>
    </div>;
}
export function Week({
  days = [],
  language = "hi-IN",
  simulated = false
}) {
  const now = new Date();
  const week = Array.from({
    length: 7
  }, (_, i) => {
    const d = new Date(now);
    d.setDate(d.getDate() - 6 + i);
    const key = d.toLocaleDateString("en-CA");
    return {
      key,
      label: d.toLocaleDateString(language, {
        weekday: "short"
      }),
      date: d.getDate(),
      done: days.includes(key)
    };
  });
  return <div className="week">
      <div className="card-title">
        <div>
          
          <h3>
            {locales[language].week}
          </h3>
        </div>
        <CalendarDays size={21} />
      </div>
      <div className="week-days">
        {week.map((d, i) => <div key={d.key} className={`week-day ${d.done ? "done" : ""} ${i === 6 ? "today" : ""}`}>
            <span>{d.label}</span>
            <div aria-label={`${d.key}: ${d.done ? tr("practised") : tr("no practice recorded")}`}>
              {d.done ? <Check size={18} /> : d.date}
            </div>
            <small>
              {i === 6 ? locales[language].today : " "}
            </small>
          </div>)}
      </div>
      <p>
        <span className="soft-dot" />
        {week.filter(d => d.done).length} / 7{" "}
        {locales[language].days}
        {simulated && <span className="mini-badge">{locales[language].demoBanner}</span>}
      </p>
    </div>;
}
export function SessionRail({
  kind,
  index,
  active,
  t,
  done = false
}) {
  const selected = done ? 3 : !active ? -1 : kind === "baseline" ? 0 : kind === "loudness" ? 1 : 2;
  return <div className="session-rail">
      {[{
      icon: Sun,
      title: t.prepare,
      sub: t.initial
    }, {
      icon: Activity,
      title: t.steady,
      sub: t.voiceExercise
    }, {
      icon: MessageCircle,
      title: t.everyday,
      sub: t.fivePhrases
    }].map((s, i) => <div className={`rail-step ${selected === i ? "current" : ""} ${selected > i ? "complete" : ""}`} key={i}>
          <span>
            {selected > i ? <Check size={19} /> : <s.icon size={20} />}
          </span>
          <div>
            <small>{s.sub}</small>
            <strong>{s.title}</strong>
            {selected === i && <motion.div className="step-track">
                <motion.i initial={{
            width: 0
          }} animate={{
            width: i === 2 ? `${(index + 1) / 5 * 100}%` : "45%"
          }} />
              </motion.div>}
          </div>
        </div>)}
    </div>;
}
export function Skeleton() {
  return <div className="skeleton-grid" aria-label={tr("Loading patient details")} role="status">
      <div />
      <div />
      <div />
      <div className="wide" />
      <div className="wide" />
    </div>;
}
export function Status({
  type = "info",
  children
}) {
  return <div className={`notice ${type}`} role={type === "error" ? "alert" : "status"}>
      <span>
        {type === "success" ? <Check size={19} /> : <Activity size={19} />}
      </span>
      <div>{children}</div>
    </div>;
}
