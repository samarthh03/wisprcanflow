"use client";

import { tr } from "./i18n";
import React, { useState, useEffect, useRef } from "react";
import { MotionConfig, AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Mic, Volume2, Check, Pause, RotateCcw, ShieldCheck, Heart, Activity, WifiOff, CheckCircle2, Plus, MessageCircle, Sun, Clock, Star, Trash2, CalendarDays, HelpCircle, BarChart3, Sparkles } from "lucide-react";
import locales from "./locales.json";
import { api, queue, formFor, syncQueue, dictateAudio } from "./api";
import { openMic, capture, speak, Recognition } from "./audio";
import { Reveal, VoiceOrb, PhrasePreview, Status } from "./ui";
import { post, langName, shortDisplayName } from "./shared";
import PatientTabs from "./PatientTabs";
export default function Patient({
  me,
  config,
  refresh
}) {
  const t = locales[me.language] || locales["en-IN"],
    defaultPack = me.pack?.length ? me.pack : t.phrases;
  const [activePack, setActivePack] = useState(defaultPack),
    [mode, setMode] = useState("pack"),
    // "pack" | "conversation" | "single"
    [stage, setStage] = useState("ready"),
    [message, setMessage] = useState(t.ready),
    [current, setCurrent] = useState({
      kind: "baseline",
      index: 0
    }),
    [level, setLevel] = useState(-70),
    [result, setResult] = useState(null),
    [error, setError] = useState(""),
    [voice, setVoice] = useState(!!Recognition),
    [pending, setPending] = useState(0),
    [uploadState, setUploadState] = useState(""),
    // "" | "saved" | "waiting" | "sent" | "failed"
    [total, setTotal] = useState(0),
    [online, setOnline] = useState(navigator.onLine),
    [canConfirm, setCanConfirm] = useState(false),
    [switchingCond, setSwitchingCond] = useState(false),
    [historyAttempts, setHistoryAttempts] = useState([]),
    [personalPhrases, setPersonalPhrases] = useState(me.personal_phrases || []),
    [newPhrase, setNewPhrase] = useState(""),
    [newShare, setNewShare] = useState(false),
    [dictating, setDictating] = useState(false),
    [dictateNote, setDictateNote] = useState(""),
    [tab, setTab] = useState("today"),
    [fatiguePrompt, setFatiguePrompt] = useState(false),
    [typedFallback, setTypedFallback] = useState(""),
    [srAnnouncement, setSrAnnouncement] = useState(""),
    // "today" | "talk" | "progress" | "help"
    [setupStep, setSetupStep] = useState(() => {
      if (me.id?.startsWith("demo-") || me.demo_history) return -1;
      return localStorage.getItem("setup-done-" + me.id) ? -1 : 0;
    });
  useEffect(() => {
    setActivePack(me.pack?.length ? me.pack : t.phrases);
    setPersonalPhrases(me.personal_phrases || []);
  }, [me.id, me.condition, me.language, me.pack, me.personal_phrases]);
  const isDemo = Boolean(me.id?.startsWith("demo-"));
  const isApraxia = (me.condition || "parkinsons") === "apraxia";
  const DEMO_CONDITIONS = [{
    id: "parkinsons",
    label: tr("Parkinson's")
  }, {
    id: "stuttering",
    label: tr("Stuttering")
  }, {
    id: "apraxia",
    label: tr("Childhood apraxia")
  }, {
    id: "aphasia",
    label: tr("Aphasia")
  }];
  async function switchDemoCondition(condId) {
    if (active || switchingCond || condId === (me.condition || "parkinsons")) return;
    setSwitchingCond(true);
    setError("");
    try {
      await post(`/api/demo?language=${encodeURIComponent(me.language)}&condition=${encodeURIComponent(condId)}`);
      await refresh();
    } catch (e) {
      setError(e.message);
    } finally {
      setSwitchingCond(false);
    }
  }
  const stream = useRef(null),
    controller = useRef(null),
    sid = useRef(null),
    baseline = useRef(me.baseline),
    ctx = useRef({
      kind: "baseline",
      index: 0
    }),
    packRef = useRef(activePack),
    modeRef = useRef(mode),
    retries = useRef({}),
    running = useRef(false),
    recognizer = useRef(null),
    handler = useRef(null),
    speaking = useRef(false),
    accepting = useRef(false),
    stepVersion = useRef(0),
    heardText = useRef(""),
    consecutiveFails = useRef(0),
    myAudioRef = useRef(null);
  packRef.current = activePack;
  modeRef.current = mode;
  async function count() {
    const items = (await queue("getAll")).filter(x => x.uid === me.id);
    setPending(items.length);
  }
  async function loadHistory() {
    try {
      const rows = await api("/api/my-attempts");
      setHistoryAttempts(rows || []);
    } catch {}
  }
  useEffect(() => {
    count().catch(() => setError(tr("Device storage is unavailable. Offline recordings cannot be saved.")));
    loadHistory();
    const sync = async () => {
      setOnline(navigator.onLine);
      try {
        await syncQueue(me.id);
        await count();
      } catch {}
    };
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
      running.current = false;
      controller.current?.abort();
      recognizer.current?.abort();
      stream.current?.getTracks().forEach(x => x.stop());
      window.speechSynthesis?.cancel();
    };
  }, [me.id]);
  async function say(text, signal) {
    setMessage(text);
    speaking.current = true;
    try {
      await speak(text, me.language, signal);
    } finally {
      speaking.current = false;
    }
  }
  function commandListener() {
    if (!Recognition) return;
    recognizer.current?.abort();
    const r = new Recognition();
    r.lang = me.language;
    r.continuous = true;
    r.interimResults = false;
    recognizer.current = r;
    r.onresult = e => {
      if (speaking.current) return;
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const rawT = e.results[i][0].transcript.trim();
        heardText.current = rawT;
        const s = rawT.toLowerCase().replace(/[।.!?]/g, "");
        const words = {
          stop: ["रुको", "रुकें", "रुक", "stop", "ruko", "थांबा", "থামুন", "ఆపు"],
          retry: ["दोबारा", "dobara", "फिर से", "again", "पुन्हा", "আবার", "మళ్ళీ"],
          next: ["आगे", "aage", "next", "पुढे", "পরেরটি", "తరువాత"],
          yes: ["हाँ", "हां", "haan", "han", "yes", "हो", "হ্যাঁ", "అవును"],
          no: ["नहीं", "नही", "nahi", "no", "না", "కాదు"]
        };
        for (const [command, variants] of Object.entries(words)) if ([...variants, t[command]].filter(Boolean).some(v => (" " + s + " ").includes(" " + v + " "))) {
          handler.current?.(command);
          break;
        }
      }
    };
    r.onerror = e => {
      if (["not-allowed", "service-not-allowed", "audio-capture"].includes(e.error)) {
        setVoice(false);
        r.onend = null;
      }
    };
    r.onend = () => {
      if (running.current && recognizer.current === r) {
        try {
          r.start();
        } catch {}
      }
    };
    try {
      r.start();
    } catch {
      setVoice(false);
    }
  }
  async function start(customPack = null, customMode = "pack") {
    if (running.current) return;
    const chosenPack = Array.isArray(customPack) && customPack.length ? customPack : defaultPack;
    setActivePack(chosenPack);
    setMode(customMode);
    packRef.current = chosenPack;
    modeRef.current = customMode;
    running.current = true;
    setStage("starting");
    setError("");
    setResult(null);
    setUploadState("");
    setTotal(0);
    retries.current = {};
    try {
      stream.current = await openMic();
      if (!running.current) {
        stream.current.getTracks().forEach(x => x.stop());
        return;
      }
      setStage("speaking");
      commandListener();
      try {
        sid.current = (await post("/api/sessions")).id;
      } catch (e) {
        if (!navigator.onLine) sid.current = "offline:" + crypto.randomUUID();else throw e;
      }
      if (!running.current) return;
      controller.current = new AbortController();
      await say(t.greeting, controller.current.signal);
      if (!running.current) return;
      if (customMode === "conversation" || customMode === "single") {
        runStep({
          kind: "sentence",
          index: 0
        });
      } else {
        const due = !me.baseline_at || Date.now() - Date.parse(me.baseline_at) > 7 * 864e5;
        runStep({
          kind: due ? "baseline" : "loudness",
          index: 0
        });
      }
    } catch (e) {
      running.current = false;
      stream.current?.getTracks().forEach(x => x.stop());
      const needRecovery = e.name === "NotAllowedError" || e.name === "NotFoundError" || e.code === "https";
      setStage(needRecovery ? "permission" : "ready");
      setError(e.name === "NotAllowedError" ? t.permission : e.message);
      recognizer.current?.abort();
      if (needRecovery) await say(t.permission);
    }
  }
  async function sendCapture(record, c) {
    const targetObj = packRef.current[c.index] || {};
    const item = {
      id: crypto.randomUUID(),
      created: Date.now(),
      uid: me.id,
      blob: record.blob,
      fields: {
        language: me.language,
        target_phrase: c.kind === "sentence" ? targetObj.text || "" : "",
        session_id: sid.current,
        kind: c.kind,
        metrics: record.metrics,
        request_id: crypto.randomUUID(),
        client_transcript: heardText.current || ""
      }
    };
    setUploadState("saved");
    try {
      if (!navigator.onLine || sid.current?.startsWith("offline:")) throw Error(tr("Offline"));
      setUploadState("waiting");
      const res = await api("/score", {
        method: "POST",
        body: formFor(item)
      });
      setUploadState(["silence", "noise"].includes(res.status) ? "" : res.status === "review" ? "failed" : "sent");
      return res;
    } catch (e) {
      if (navigator.onLine && !/fetch|network|offline/i.test(e.message)) {
        setUploadState("failed");
        throw e;
      }
      item.fields.deferred = "true";
      await queue("put", item);
      await count();
      setUploadState("waiting");
      return {
        status: "queued",
        kind: c.kind
      };
    }
  }
  async function runStep(c) {
    controller.current?.abort();
    const ac = new AbortController();
    controller.current = ac;
    const ver = ++stepVersion.current;
    ctx.current = c;
    setCurrent(c);
    setResult(null);
    setError("");
    setUploadState("");
    setStage("speaking");
    accepting.current = false;
    setCanConfirm(false);
    heardText.current = "";
    const curItem = packRef.current[c.index] || {};
    try {
      const promptToSpeak = c.kind === "baseline" ? t.baseline : c.kind === "loudness" ? t.loudness : modeRef.current === "conversation" && curItem.cue ? curItem.cue : curItem.text;
      await say(promptToSpeak, ac.signal);
      if (ac.signal.aborted) return;
      await say(t.quiet, ac.signal);
      if (ac.signal.aborted) return;
      setStage("noise");
      const ambient = await capture(stream.current, {
        maxSeconds: 1,
        autoStop: false,
        calibrate: true,
        signal: ac.signal
      });
      await say(t.speak, ac.signal);
      if (ac.signal.aborted) return;
      setStage("recording");
      const recording = await capture(stream.current, {
        maxSeconds: c.kind === "baseline" ? 3 : c.kind === "loudness" ? 5 : 10,
        autoStop: c.kind === "sentence",
        noise: ambient.metrics.db,
        onLevel: setLevel,
        signal: ac.signal
      });
      if (ac.signal.aborted) return;
      setStage("scoring");
      setMessage("…");
      const res = await sendCapture(recording, c);
      if (ac.signal.aborted || ver !== stepVersion.current) return;
      setResult(res);
      if (res.status === "silence" || res.status === "noise") {
        consecutiveFails.current += 1;
        if (consecutiveFails.current >= 2) setFatiguePrompt(true);
        setStage("retry");
        setSrAnnouncement(t[res.status]);
        await say(t[res.status], ac.signal);
        return;
      }
      consecutiveFails.current = 0;
      setFatiguePrompt(false);
      if (res.status === "queued") {
        const quiet = recording.metrics.voiced < 0.25 || recording.metrics.db < -65;
        if (quiet || recording.metrics.db - recording.metrics.noise < 10) {
          setStage("retry");
          await say(quiet ? t.silence : t.noise, ac.signal);
          return;
        }
        if (c.kind === "baseline") baseline.current = recording.metrics.db;
        setStage("feedback");
        await say(t.offline, ac.signal);
        if (!ac.signal.aborted) await next();
        return;
      }
      if (c.kind === "baseline") {
        baseline.current = res.baseline;
        setStage("feedback");
        await say(t.saved, ac.signal);
        if (!ac.signal.aborted) next();
        return;
      }
      if (c.kind === "loudness") {
        setStage("feedback");
        await say(res.color === "green" ? t.green : t.amber, ac.signal);
        setTotal(x => x + 1);
        if (!ac.signal.aborted) next();
        return;
      }
      if (res.status === "review") {
        setStage("retry");
        await say(t.review, ac.signal);
        return;
      }
      setStage("confirm");
      await say([res.simulated && t.demo, t.heard, res.transcript, t.confirm].filter(Boolean).join(". "), ac.signal);
      if (ac.signal.aborted) return;
      accepting.current = true;
      setCanConfirm(true);
    } catch (e) {
      if (e.name === "AbortError") return;
      setError(e.message);
      setStage("retry");
      await say(t.review, ac.signal);
    }
  }
  function feedbackSuggestion(res) {
    if (!res) return "";
    if (res.hint === "louder") return t.louderHint;
    if (me.condition === "stuttering" && res.color === "amber" && res.pace && res.pace > (me.pace_max || 130)) return t.slowerHint;
    const condFb = me.feedback?.[res.color];
    return condFb || t[res.color] || t.review;
  }
  async function confirm(accepted) {
    if (!result?.id || !accepting.current) return;
    accepting.current = false;
    setCanConfirm(false);
    const version = stepVersion.current;
    try {
      const r = await post(`/api/attempts/${result.id}/confirm`, {
        accepted
      });
      if (!running.current || version !== stepVersion.current) return;
      if (!accepted) {
        // Kind recovery: discard score (status rejected) and restart the same phrase.
        await say(t.noTryAgainKind, controller.current?.signal);
        if (running.current && version === stepVersion.current) {
          runStep({
            ...ctx.current
          });
        }
        return;
      }
      setTotal(x => x + 1);
      setStage("feedback");
      const ac = controller.current;
      const msg = r.status === "review" ? t.review : result.simulated ? t.demo : feedbackSuggestion(result);
      setSrAnnouncement(`Result: ${result.color || "review"}, ${msg}`);
      await say(msg, ac.signal);
      if (!ac.signal.aborted) {
        if (!result.simulated && (result.color !== "green" || r.status === "review")) setStage("retry");else next();
      }
    } catch (e) {
      if (version === stepVersion.current) {
        setError(e.message);
        accepting.current = true;
        setCanConfirm(true);
      }
    }
  }
  async function retry() {
    if (!running.current) return;
    controller.current?.abort();
    const c = ctx.current,
      key = c.kind + ":" + c.index;
    retries.current[key] = (retries.current[key] || 0) + 1;
    if (c.kind === "sentence" && retries.current[key] > 2) {
      await say(t.skip);
      next();
      return;
    }
    runStep({
      ...c
    });
  }
  async function next() {
    if (!running.current) return;
    controller.current?.abort();
    const c = ctx.current;
    if (c.kind === "baseline" && baseline.current == null) {
      setStage("retry");
      await say(t.silence);
      return;
    }
    if (c.kind === "baseline") runStep({
      kind: "loudness",
      index: 0
    });else if (c.kind === "loudness") runStep({
      kind: "sentence",
      index: 0
    });else if (c.index + 1 < Math.min(packRef.current.length, 5)) runStep({
      kind: "sentence",
      index: c.index + 1
    });else finish();
  }
  async function finish(stopped = false) {
    running.current = false;
    controller.current?.abort();
    stepVersion.current++;
    accepting.current = false;
    recognizer.current?.abort();
    stream.current?.getTracks().forEach(x => x.stop());
    setStage(stopped ? "stopped" : "done");
    setResult(null);
    if (sid.current && !sid.current.startsWith("offline:")) try {
      await post(`/api/sessions/${sid.current}/end`);
    } catch {}
    await say(stopped ? t.stopped : `${t.completed}: ${total}. ${t.end}`);
    refresh();
    loadHistory();
    try {
      await syncQueue(me.id);
      await count();
    } catch {}
  }
  handler.current = command => {
    if (command === "stop") finish(true);else if (command === "retry") retry();else if (command === "next") next();else if (command === "yes") confirm(true);else if (command === "no") confirm(false);
  };
  async function addPersonalPhrase(e) {
    e.preventDefault();
    if (!newPhrase.trim()) return;
    try {
      const created = await post("/api/my-phrases", {
        text: newPhrase.trim(),
        roman: "",
        shared: newShare
      });
      setPersonalPhrases(prev => [created, ...prev]);
      setNewPhrase("");
    } catch (err) {
      setError(err.message);
    }
  }
  async function toggleSharePersonal(item) {
    try {
      const updated = await api("/api/my-phrases/" + item.id, {
        method: "PATCH",
        body: JSON.stringify({
          shared: !item.shared
        })
      });
      setPersonalPhrases(prev => prev.map(x => x.id === item.id ? updated : x));
    } catch (err) {
      setError(err.message);
    }
  }
  async function deletePersonal(item) {
    try {
      await api("/api/my-phrases/" + item.id, {
        method: "DELETE"
      });
      setPersonalPhrases(prev => prev.filter(x => x.id !== item.id));
    } catch (err) {
      setError(err.message);
    }
  }
  async function dictatePersonal() {
    if (dictating) return;
    setDictating(true);
    setDictateNote("");
    let browserText = "";
    if (Recognition) {
      try {
        const r = new Recognition();
        r.lang = me.language;
        r.interimResults = false;
        r.onresult = ev => { browserText = ev.results[0]?.[0]?.transcript?.trim() || ""; };
        r.start();
        setTimeout(() => { try { r.stop(); } catch {} }, 4500);
      } catch {}
    }
    try {
      const s = await openMic();
      try {
        const { blob } = await capture(s, { maxSeconds: 5, autoStop: true, noise: -60 });
        const res = await dictateAudio(blob, me.language, browserText);
        if (res.transcript) {
          setNewPhrase(res.transcript);
          setDictateNote(res.source);
        } else if (res.reason === "key_not_set") {
          setDictateNote("key_not_set");
        }
      } finally {
        s.getTracks().forEach(x => x.stop());
      }
    } catch {
      if (browserText) {
        setNewPhrase(browserText);
        setDictateNote("device");
      } else {
        setDictateNote("key_not_set");
      }
    } finally {
      setDictating(false);
    }
  }
  function todayPlanPack() {
    const unclearTargets = new Set(
      historyAttempts
        .filter(a => !a.mock && ["amber", "red", "review"].includes(a.payload?.color))
        .map(a => a.target)
    );
    const prioritized = defaultPack.filter(p => unclearTargets.has(p.text));
    const rest = defaultPack.filter(p => !unclearTargets.has(p.text));
    return [...prioritized, ...rest].slice(0, 3);
  }
  function downloadReminderIcs() {
    const dt = new Date();
    dt.setDate(dt.getDate() + 1);
    const ymd = dt.toISOString().slice(0, 10).replace(/-/g, "");
    const ics = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//OurSolution//SpeechPractice//EN",
      "BEGIN:VEVENT",
      `DTSTART:${ymd}T090000`,
      `DTEND:${ymd}T091000`,
      "RRULE:FREQ=DAILY",
      `SUMMARY:${tr("Today's plan")} - ${tr("About 5 minutes")}`,
      `DESCRIPTION:${t.homePractice || "Daily speech practice"}`,
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");
    const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "daily-speech-practice.ics";
    a.click();
    URL.revokeObjectURL(url);
  }
  function notePracticeTarget() {
    const noteText = (me.notes?.[0]?.text || "").toLowerCase();
    const match = defaultPack.find(p => p.text && noteText.includes(p.text.toLowerCase()));
    return match ? [match] : [defaultPack[0]];
  }

  // Earlier vs Today comparison pair (same target phrase, real non-mock recordings)
  const todayKey = new Date().toISOString().slice(0, 10);
  const realAudioAttempts = historyAttempts.filter(a => !a.mock && a.audio && a.target);
  const todayAttempt = realAudioAttempts.find(a => a.created.startsWith(todayKey));
  const earlierAttempt = todayAttempt ? realAudioAttempts.find(a => a.target === todayAttempt.target && !a.created.startsWith(todayKey)) : realAudioAttempts[1];
  const active = !["ready", "done", "stopped", "permission"].includes(stage),
    number = current.kind === "sentence" ? current.index + 1 : 0,
    totalPhrases = Math.min(activePack.length, 5);
  const welcomeName = me.name.split(" ")[0];
  const calmNow = () => document.documentElement.dataset.motion === "reduced" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const startBtnRef = useRef(null);
  useEffect(() => {
    let frame = 0,
      last = null;
    function apply() {
      frame = 0;
      const btn = startBtnRef.current;
      if (!btn || !last) return;
      const r = btn.getBoundingClientRect();
      const cx = r.left + r.width / 2,
        cy = r.top + r.height / 2;
      const dx = last.x - cx,
        dy = last.y - cy;
      const dist = Math.hypot(dx, dy),
        near = Math.max(0, 1 - dist / 420);
      btn.style.setProperty("--bmx", (dx * 0.08 * near).toFixed(1) + "px");
      btn.style.setProperty("--bmy", (dy * 0.1 * near).toFixed(1) + "px");
      btn.style.setProperty("--bgx", last.x - r.left + "px");
      btn.style.setProperty("--bgy", last.y - r.top + "px");
      btn.style.setProperty("--bnear", near.toFixed(3));
    }
    function move(e) {
      if (calmNow() || e.pointerType === "touch") return;
      last = {
        x: e.clientX,
        y: e.clientY
      };
      if (!frame) frame = requestAnimationFrame(apply);
    }
    function out() {
      last = null;
      const btn = startBtnRef.current;
      if (btn) {
        btn.style.setProperty("--bmx", "0px");
        btn.style.setProperty("--bmy", "0px");
        btn.style.setProperty("--bnear", "0");
      }
    }
    window.addEventListener("pointermove", move, {
      passive: true
    });
    document.addEventListener("pointerleave", out);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", move);
      document.removeEventListener("pointerleave", out);
    };
  }, []);
  function completeSetup() {
    localStorage.setItem("setup-done-" + me.id, "1");
    setSetupStep(-1);
  }
  const orbState = stage === "recording" ? "listening" : stage === "speaking" || stage === "starting" ? "speaking" : stage === "scoring" ? "processing" : stage === "done" ? "finished" : "idle";
  return <main className={`patient-layout ${active ? "in-session" : ""} ${isApraxia ? "apraxia-child" : ""}`} lang={me.language}>
      {!active && <Reveal className="patient-heading">
          <div>
            <div className="eyebrow">
              <Sun size={17} />
              {new Date().toLocaleDateString(me.language, {
            weekday: "long",
            day: "numeric",
            month: "long"
          })}
            </div>
            <h1>
              {me.language === "hi-IN" ? `नमस्ते, ${welcomeName} जी` : me.language === "en-IN" ? `Hello, ${welcomeName}` : `${welcomeName}, ${t.home}`}
            </h1>
            <p>{t.subtitle}</p>
          </div>
          <span className="language-pill">
            <span>अ</span>
            {langName(me.language)}
          </span>
        </Reveal>}

      <div className="patient-main">
        {!active && config?.scorer === "mock" && <p className="demo-banner">
            <Activity size={16} />
            {t.demoBanner}
          </p>}

        {!active && setupStep >= 0 && <Reveal className="p-card setup-card">
            <div className="card-title">
              <h3>{setupStep === 0 ? langName(me.language) : setupStep === 1 ? t.listen : setupStep === 2 ? t.voiceExercise : t.phrase}</h3>
              <button type="button" className="text-button" onClick={completeSetup}>{t.setupSkip}</button>
            </div>
            {setupStep === 0 && <p>{langName(me.language)} — {tr(me.condition_info?.name || "Practice")}</p>}
            {setupStep === 1 && <button type="button" className="chip-button" onClick={() => say(t.greeting)}>
                <Volume2 size={20} /> {t.listen}
              </button>}
            {setupStep === 2 && <p>{t.quiet}</p>}
            {setupStep === 3 && <p>{defaultPack[0]?.text}</p>}
            <div className="button-row" style={{
          marginTop: 12
        }}>
              {setupStep < 3 ? <button type="button" className="primary" onClick={() => setSetupStep(s => s + 1)}>
                  {t.setupNext}
                </button> : <button type="button" className="primary" onClick={() => {
            completeSetup();
            start([defaultPack[0]], "single");
          }}>
                  {t.start}
                </button>}
            </div>
          </Reveal>}

        {/* 1. Today's practice */}
        <Reveal className="practice-card" key="practice">
          <div className="practice-top">
            <span className="eyebrow">
              <Mic size={16} />
              {t.homePractice}
            </span>
            <div className="practice-top-pills">
              {me.condition_info?.name && (!isDemo || active) && <span className="condition-pill">{tr(me.condition_info.name)}</span>}
              <span className="duration">
                <Clock size={16} />
                {t.minutes}
              </span>
            </div>
          </div>

          {isDemo && !active && <div className="demo-condition-bar" role="group" aria-label={tr("Switch practice focus")}>
              <span className="demo-condition-label">{tr("Practice focus:")}</span>
              <div className="demo-condition-pills">
                {DEMO_CONDITIONS.map(c => {
              const selected = (me.condition || "parkinsons") === c.id;
              return <button key={c.id} type="button" className={`demo-cond-pill ${selected ? "on" : ""}`} aria-pressed={selected} disabled={switchingCond} onClick={() => switchDemoCondition(c.id)}>
                      {c.label}
                    </button>;
            })}
              </div>
              {me.condition_info?.focus && <span className="demo-condition-focus">{tr(me.condition_info.focus)}</span>}
            </div>}

          {!active ? <div className="practice-home">
              <div className="practice-intro">
                <span className="soft-label">{stage === "done" ? t.progress : t.calm}</span>
                <h2>
                  {stage === "done" ? t.end : stage === "stopped" ? t.stopped : me.language === "hi-IN" ? <>आज अपनी आवाज़ को<br /><span>थोड़ा समय दें।</span></> : t.ready}
                </h2>
                <p className="roman">
                  {stage === "ready" && me.language === "hi-IN" ? "Aaj apni aawaaz ko thoda samay dein." : t.subtitle}
                </p>
                <div className="practice-cta-row">
                  <button ref={startBtnRef} className="start-button" onClick={() => start(defaultPack, "pack")} disabled={!me.consent}>
                    <Mic size={26} />
                    {stage === "ready" ? t.start : t.retry}
                    <span className="button-shine" />
                  </button>
                  {me.scenarios?.length > 0 && <button type="button" className="chip-button ghost" disabled={!me.consent} onClick={() => start(me.scenarios, "conversation")}>
                      <MessageCircle size={20} />
                      {t.conversationMode}
                    </button>}
                </div>
                {stage === "done" && <div className="completion-summary">
                    <CheckCircle2 size={24} />
                    <strong>You practised {total} phrases today</strong>
                    <span>{t.completed} — {t.end}</span>
                  </div>}
                {!me.consent && <Status type="error">
                    <a href="#settings">{t.consentLink}</a>
                  </Status>}
                {stage === "ready" && !isApraxia && <PhrasePreview pack={defaultPack} t={t} language={me.language} onHear={text => say(text)} disabled={active} />}
              </div>
              <VoiceOrb onActivate={() => say(t.greeting)} label={t.greeting} />
            </div> : (/* Focused practice screen: one prompt, voice orb, progress-dots, large Stop button */
        <div className="exercise-area" data-orb-state={orbState}>
              <div className="exercise-progress">
                <span>
                  {current.kind === "baseline" ? t.initial : current.kind === "loudness" ? t.voiceExercise : `${t.phrase} ${number} / ${totalPhrases}`}
                </span>
                <div className="session-dots" aria-label={t.fivePhrases}>
                  {Array.from({
                length: totalPhrases
              }, (_, k) => <span key={k} className={k < number - 1 ? "done" : k === number - 1 ? "now" : ""} />)}
                </div>
                <span className={"phase-pill " + stage}>
                  {stage === "recording" ? t.listening : stage === "scoring" ? "…" : t.listen}
                </span>
              </div>

              <AnimatePresence mode="wait">
                <motion.div key={current.kind + current.index} className="exercise-prompt" initial={{
              opacity: 0,
              y: 8
            }} animate={{
              opacity: 1,
              y: 0
            }} exit={{
              opacity: 0,
              y: -6
            }}>
                  <VoiceOrb compact live={stage === "recording"} level={level} />
                  {mode === "conversation" && activePack[current.index]?.cue && <p className="roman">{activePack[current.index].cue}</p>}
                  <h2>
                    {current.kind === "sentence" ? activePack[current.index]?.text : me.language === "hi-IN" ? "आआआ" : "aaaah"}
                  </h2>
                  {current.kind === "sentence" && activePack[current.index]?.roman && <p className="roman">{activePack[current.index].roman}</p>}
                  {stage === "recording" && (() => {
                    const condId = me.condition || "parkinsons";
                    const pct = Math.max(4, Math.min(100, Math.round(((level + 65) / 55) * 100)));
                    const targetDb = (baseline.current ?? -42) + (me.target ?? 6);
                    const targetPct = Math.max(15, Math.min(92, Math.round(((targetDb + 65) / 55) * 100)));
                    const hitTarget = pct >= targetPct;
                    if (condId === "parkinsons") {
                      return <div className="live-meter-box" aria-label={tr("Live loudness")}>
                        <div className="live-meter-head">
                          <span>{tr("Live loudness")}</span>
                          <strong className={hitTarget ? "ok" : ""}>{Math.round(level)} dBFS {hitTarget ? "✓" : ""}</strong>
                        </div>
                        <div className="live-meter-track">
                          <div className={`live-meter-fill ${hitTarget ? "ok" : ""}`} style={{ width: pct + "%" }} />
                          <div className="live-meter-target" style={{ left: targetPct + "%" }} title="Target" />
                        </div>
                      </div>;
                    }
                    if (condId === "stuttering") {
                      const pmin = me.pace_min ?? 70, pmax = me.pace_max ?? 130;
                      const zone = pct > 75 ? tr("Too fast") : pct < 22 ? tr("Too slow") : tr("Steady pace");
                      return <div className="live-meter-box" aria-label={tr("Speaking pace")}>
                        <div className="live-meter-head">
                          <span>{tr("Speaking pace")} ({pmin}–{pmax} wpm)</span>
                          <strong className={pct >= 22 && pct <= 75 ? "ok" : ""}>{zone}</strong>
                        </div>
                        <div className="live-meter-track">
                          <div className="live-pace-zone" style={{ left: "22%", width: "53%" }} />
                          <div className="live-pace-needle" style={{ left: pct + "%" }} />
                        </div>
                      </div>;
                    }
                    return <div className="live-wave-box" aria-label="Voice waveform">
                      {Array.from({ length: 15 }, (_, k) => {
                        const dist = Math.abs(k - 7) / 7;
                        const h = Math.max(16, Math.min(100, Math.round(pct * (1 - dist * 0.55))));
                        return <span key={k} style={{ height: h + "%" }} />;
                      })}
                    </div>;
                  })()}
                </motion.div>
              </AnimatePresence>

              <AnimatePresence mode="wait">
                <motion.div key={message} className={"voice-message " + (stage === "feedback" && !isApraxia ? result?.color || "" : "")} initial={{
              opacity: 0,
              y: 4
            }} animate={{
              opacity: 1,
              y: 0
            }} exit={{
              opacity: 0
            }} aria-live="polite">
                  {stage === "scoring" ? <span className="thinking-dots"><i /><i /><i /></span> : <>
                      {isApraxia && stage === "feedback" && result?.color && <span className="apraxia-stars" aria-label="Stars">
                          {result.color === "green" ? "★★★" : result.color === "amber" ? "★★☆" : "★☆☆"}
                        </span>}
                      {stage === "feedback" && result ? feedbackSuggestion(result) : message}
                    </>}
                </motion.div>
              </AnimatePresence>

              {uploadState && <div className="upload-pill" role="status">
                  <span>
                    {uploadState === "saved" ? t.savedOnPhone : uploadState === "waiting" ? t.waitingUpload : uploadState === "sent" ? t.sentToTherapist : error}
                  </span>
                  {uploadState === "failed" && <button type="button" className="text-button" onClick={async () => {
              await syncQueue(me.id);
              await count();
            }}>
                      {t.retry}
                    </button>}
                </div>}

              {stage === "confirm" && <Reveal className="confirm-box">
                  <span className="eyebrow">{t.heard}</span>
                  <p>{result?.transcript}</p>
                  <h3>{t.confirm}</h3>
                  <div className="button-row">
                    <button className="primary" disabled={!canConfirm} onClick={() => confirm(true)}>
                      <Check /> {t.yes}
                    </button>
                    <button className="secondary" disabled={!canConfirm} onClick={() => confirm(false)}>
                      <RotateCcw /> {t.no}
                    </button>
                  </div>
                </Reveal>}

              {result?.matched_words?.length > 0 && ["feedback", "retry"].includes(stage) && <div className="matched-words">
                  {result.matched_words.map((w, i) => <span key={i} className={w.matched ? "matched" : "missed"}>{w.word}</span>)}
                </div>}

              <div className="practice-controls">
                {result?.id && ["feedback", "retry", "confirm"].includes(stage) && <button type="button" className="secondary" onClick={() => {
              if (myAudioRef.current) myAudioRef.current.pause();
              myAudioRef.current = new Audio("/api/audio/" + result.id);
              myAudioRef.current.play().catch(() => {});
            }}>
                    <Volume2 /> {t.hearMyRecording}
                  </button>}
                {current.kind === "sentence" && <button className="listen-button" onClick={() => say(activePack[current.index].text, controller.current?.signal)} disabled={!["retry", "confirm", "feedback"].includes(stage)}>
                    <Volume2 /> {t.hearExample}
                  </button>}
                {["retry", "feedback", "confirm"].includes(stage) && <>
                    <button className="secondary" onClick={retry}>
                      <RotateCcw /> {t.retry}
                    </button>
                    <button className="secondary" onClick={next}>
                      {t.next}
                    </button>
                  </>}
                <button className="stop-button" onClick={() => finish(true)}>
                  <Pause /> {t.stop}
                </button>
              </div>
              {fatiguePrompt && <div className="fatigue-banner" role="status">
                  <span>Need a breather? Take a short rest anytime.</span>
                  <button type="button" className="secondary" onClick={() => { setFatiguePrompt(false); finish(true); }}>
                    Take a rest
                  </button>
                </div>}
              <span className="sr-only" aria-live="polite">{srAnnouncement}</span>
            </div>)}

          {stage === "permission" && <div className="permission-card" role="alert">
              <h3>{t.micRecoveryTitle}</h3>
              <p>{t.micRecoverySteps}</p>
              <div className="button-row" style={{ marginTop: 10, justifyContent: "flex-start" }}>
                <button type="button" className="chip-button" onClick={() => start(defaultPack, "pack")}>
                  <RotateCcw size={20} /> {t.retry}
                </button>
                <button type="button" className="chip-button ghost" onClick={() => { setStage("ready"); setTab("talk"); }}>
                  {tr("Everyday voice board")}
                </button>
              </div>
              <form className="my-phrases-form" style={{ marginTop: 12 }} onSubmit={e => { e.preventDefault(); if (typedFallback.trim()) { say(typedFallback.trim()); setTypedFallback(""); } }}>
                <input value={typedFallback} placeholder="Type a phrase to speak aloud instead..." onChange={e => setTypedFallback(e.target.value)} />
                <button type="submit" className="chip-button ghost"><Volume2 size={18} /> {t.listen}</button>
              </form>
            </div>}
          {error && <Status type="error">{error}</Status>}
          {!active && <div className="practice-footnote">
              <ShieldCheck size={18} />
              <p>{t.hint}{t.recognitionNote ? ` ${t.recognitionNote}` : ""}</p>
            </div>}
        </Reveal>

        {!active && <PatientTabs
          tab={tab} setTab={setTab} me={me} t={t}
          todayPlanPack={todayPlanPack} notePracticeTarget={notePracticeTarget}
          start={start} say={say} downloadReminderIcs={downloadReminderIcs}
          personalPhrases={personalPhrases} newPhrase={newPhrase} setNewPhrase={setNewPhrase}
          newShare={newShare} setNewShare={setNewShare}
          dictating={dictating} dictateNote={dictateNote} dictatePersonal={dictatePersonal}
          addPersonalPhrase={addPersonalPhrase} toggleSharePersonal={toggleSharePersonal} deletePersonal={deletePersonal}
          todayAttempt={todayAttempt} earlierAttempt={earlierAttempt} defaultPack={defaultPack}
        />}

        <div className="session-notices">
          {!online && <Status>
              <WifiOff size={17} /> {t.offline}
            </Status>}
          {pending > 0 && <Status>
              {pending} {t.pending} ({t.waitingUpload})
              <button className="text-button" onClick={async () => {
            try {
              await syncQueue(me.id);
              await count();
            } catch (e) {
              setError(e.message);
            }
          }}>
                {t.upload}
              </button>
            </Status>}
        </div>
      </div>

      {!active && <aside className="patient-side">
          <Reveal className="p-card">
            <p className="privacy-note">
              <ShieldCheck size={20} />
              {t.privacy}
            </p>
            {me.caregiver === 1 && <a className="family-card" href="#caregiver" style={{ marginTop: 12 }}>
                <strong>{t.family}</strong>
              </a>}
          </Reveal>
        </aside>}

          </main>;
}
