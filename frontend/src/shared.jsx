"use client";

import { tr } from "./i18n";
import React, { useState, useEffect, useRef } from "react";
import { MotionConfig, AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Flower2, Mic, Volume2, Check, Pause, RotateCcw, ShieldCheck, Heart, CalendarDays, Activity, Users, Headphones, LogOut, Play, Plus, WifiOff, CheckCircle2, AlertCircle, ChevronRight, Download, MessageCircle, Settings, Leaf, Sun, Sparkles, Clock, Search, SlidersHorizontal, ArrowLeft, BookOpen, LayoutDashboard, BarChart3, X, Accessibility, RefreshCw } from "lucide-react";
import locales from "./locales.json";
import { api, queue, formFor, syncQueue } from "./api";
import { openMic, capture, speak, Recognition } from "./audio";
import { Reveal, VoiceOrb, PhrasePreview, Week, SessionRail, Skeleton, Status } from "./ui";
const post = (path, body) => api(path, {
  method: "POST",
  body: body === undefined ? undefined : JSON.stringify(body)
});
const langName = c => locales[c]?.name || c;
const initials = (name = "") => {
  const parts = String(name).replace(/[()]/g, " ").trim().split(/\s+/).filter(w => w && !/^(dr|mr|ms|mrs)\.?$/i.test(w));
  return (parts.slice(0, 2).map(w => w[0]).join("") || "SL").toUpperCase();
};
const shortDisplayName = (name = "") => {
  const s = String(name).trim();
  if (/^(dr|mr|ms|mrs)\.?\s+/i.test(s)) return s;
  return s.split(/\s+/)[0] || s;
};
function Brand() {
  return <a className="brand" href="#patient" aria-label={tr("SpeechLoop home")}>
      <span className="brand-symbol">
        <i />
        <i />
        <i />
        <i />
      </span>
      <span>
        SpeechLoop
      </span>
    </a>;
}
export { post, langName, Brand, initials, shortDisplayName };
export function Trend({
  attempts,
  metric,
  label,
  unit,
  color,
  daysCount = 14
}) {
  const [hover, setHover] = useState(null);
  const reduced = useReducedMotion();
  const days = Array.from({
    length: daysCount
  }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (daysCount - 1) + i);
    const key = d.toISOString().slice(0, 10);
    const rows = attempts.filter(a => a.created.slice(0, 10) === key && a.status === "accepted" && a.confirmed && a.payload[metric] != null);
    return {
      key,
      value: rows.length ? rows.reduce((s, a) => s + a.payload[metric], 0) / rows.length : null
    };
  });
  const finite = days.filter(x => x.value !== null),
    min = metric === "delta" ? Math.min(0, ...finite.map(d => d.value)) : 0,
    max = metric === "delta" ? Math.max(8, ...finite.map(d => d.value)) : 100;
  const x = i => 24 + i * 416 / (daysCount - 1),
    y = v => 155 - (v - min) / (max - min) * 120;
  const paths = [];
  let part = "";
  days.forEach((d, i) => {
    if (d.value === null) {
      if (part) paths.push(part);
      part = "";
    } else part += (part ? " L" : "M") + x(i) + "," + y(d.value);
  });
  if (part) paths.push(part);
  const show = hover !== null ? days[hover] : finite.at(-1),
    gradient = "chart-" + metric;
  return <Reveal className="chart-card">
      <div className="chart-heading">
        <div>
          <h3>{label}</h3>
        </div>
        <span className="chart-icon" style={{
        color
      }}>
          {metric === "delta" ? <Activity size={20} /> : <MessageCircle size={20} />}
        </span>
      </div>
      <div className="chart-value">
        {show?.value != null ? show.value.toFixed(metric === "delta" ? 1 : 0) : "—"}
        <small>{tr(unit)}</small>
        <span>{hover !== null ? days[hover].key : tr("Latest recorded day")}</span>
      </div>
      <div className="chart-canvas">
        <svg viewBox="0 0 490 195" role="img" aria-label={`${label}, last ${daysCount} days. ${finite.length} days with accepted data.`}>
          <defs>
            <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity=".13" />
              <stop offset="100%" stopColor={color} stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0, 0.5, 1].map(f => <g key={f}>
              <line x1="24" x2="440" y1={155 - f * 120} y2={155 - f * 120} stroke="#ecebf3" strokeDasharray="4 5" />
              <text x="454" y={160 - f * 120} fontSize="14" fill="#516780">
                {Math.round(min + f * (max - min))}
              </text>
            </g>)}
          {paths.map((d, i) => <motion.path key={i} d={d} fill="none" stroke={color} strokeWidth="3" strokeLinecap="round" initial={reduced ? false : {
          pathLength: 0
        }} animate={{
          pathLength: 1
        }} transition={{
          duration: 1.1,
          ease: "easeOut"
        }} />)}
          {hover !== null && days[hover].value !== null && <line x1={x(hover)} x2={x(hover)} y1="23" y2="155" stroke={color} opacity=".2" />}
          {days.map((d, i) => d.value !== null && <g key={i}>
                  <circle cx={x(i)} cy={y(d.value)} r={hover === i ? 6 : 3.5} fill={color} stroke="white" strokeWidth="2" />
                  <circle cx={x(i)} cy={y(d.value)} r="12" fill="transparent" tabIndex="0" role="button" aria-label={`${d.key}: ${d.value.toFixed(1)} ${tr(unit)}`} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} />
                </g>)}
          <text x="24" y="187" fontSize="14" fill="#516780">
            {days[0].key.slice(5)}
          </text>
          <text x="392" y="187" fontSize="14" fill="#516780">{tr("Today")}</text>
        </svg>
        {!finite.length && <div className="chart-empty">{tr("No accepted data in this period.")}</div>}
      </div>
      <details>
        <summary>{tr("Explore daily values")}</summary>
        <table>
          <thead>
            <tr>
              <th>{tr("Date")}</th>
              <th>{tr(unit)}</th>
            </tr>
          </thead>
          <tbody>
            {days.map(d => <tr key={d.key}>
                <td>{d.key}</td>
                <td>{d.value === null ? tr("No data") : d.value.toFixed(1)}</td>
              </tr>)}
          </tbody>
        </table>
      </details>
    </Reveal>;
}
