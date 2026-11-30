/* SpeechLoop landing page. Plain JS, no build step.
   Microphone demos run only on this device; nothing is recorded or uploaded. */
(() => {
'use strict';
const $ = (id) => document.getElementById(id);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const DATA = JSON.parse($('landing-data').textContent || '{}');
const LANGS = DATA.languages || {};
document.addEventListener('visibilitychange', () => document.documentElement.toggleAttribute('data-page-hidden', document.hidden));
const ORDER = DATA.order || Object.keys(LANGS);
const PREVIEW = location.protocol === 'file:';
const store = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
const coarse = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
const calm = () => document.documentElement.hasAttribute('data-calm') || matchMedia('(prefers-reduced-motion: reduce)').matches;
let lang = ORDER.includes(store.get('practice-language')) ? store.get('practice-language') : (ORDER[0] || 'hi-IN');
let config = { demo: true };

/* ---------- Calm motion switch ---------- */
function setCalm(on) {
  document.documentElement.toggleAttribute('data-calm', on);
  $('calm').setAttribute('aria-pressed', String(on));
  store.set('reduced-motion', String(on));
  document.documentElement.dataset.motion = on ? 'reduced' : 'system';
  const label = $('calm');
  if (label) label.textContent = on ? 'Motion reduced' : 'Reduce motion';
  window.dispatchEvent(new Event('motionchange'));
}
setCalm(store.get('reduced-motion') === 'true');
$('calm').addEventListener('click', () => setCalm($('calm').getAttribute('aria-pressed') !== 'true'));

/* ---------- Speech output ---------- */
function speak(text, code = lang) {
  const synth = window.speechSynthesis;
  if (!synth || !text) return false;
  synth.cancel();
  const voice = synth.getVoices().find((v) => v.lang.toLowerCase().replace('_', '-').startsWith(code.slice(0, 2)));
  const u = new SpeechSynthesisUtterance(text);
  u.lang = code; u.rate = 0.85; if (voice) u.voice = voice;
  u.onstart = () => document.body.classList.add('speaking');
  u.onend = u.onerror = () => document.body.classList.remove('speaking');
  synth.speak(u);
  return !!voice;
}
window.speechSynthesis?.getVoices();

/* ---------- Header, sky and sheet: all driven by one scroll handler ---------- */
const top = $('top'), bar = $('progress'), sky = $('sky'), sheet = $('sheet'), hero = document.querySelector('.hero');
let ticking = false;
function onScroll() {
  ticking = false;
  const h = document.documentElement, max = h.scrollHeight - h.clientHeight, y = h.scrollTop, vh = innerHeight;
  bar.style.setProperty('--p', max > 0 ? (y / max).toFixed(4) : 0);
  // hp: 0 while the hero fills the screen, 1 once the white sheet covers it.
  const sheetTop = sheet.getBoundingClientRect().top;
  const hp = Math.max(0, Math.min(1, 1 - (sheetTop - 72) / (vh - 72)));
  hero.style.setProperty('--hp', hp.toFixed(3));
  sky.style.setProperty('--sky', (1 - Math.max(0, hp - 0.55) / 0.45).toFixed(3));
  const onSky = sheetTop > 72;
  top.classList.toggle('onsky', onSky);
  top.classList.toggle('scrolled', !onSky && y > 8);
}
addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
onScroll();
const navLinks = $$('.nav a');
if ('IntersectionObserver' in window) {
  const seen = new Map();
  const spy = new IntersectionObserver((es) => {
    es.forEach((e) => seen.set(e.target.id, e.isIntersecting));
    const cur = navLinks.map((a) => a.hash.slice(1)).find((id) => seen.get(id));
    navLinks.forEach((a) => a.setAttribute('aria-current', String(a.hash === '#' + cur)));
  }, { rootMargin: '-45% 0px -50% 0px' });
  navLinks.forEach((a) => { const s = document.querySelector(a.hash); if (s) spy.observe(s); });
}

/* ---------- Language chips (hero) and drifting words ---------- */
const POS = [['14%', '14%'], ['86%', '18%'], ['7%', '60%'], ['92%', '66%'], ['50%', '4%'], ['30%', '92%']];
const chipTrack = $('langChips'), pill = $('chipPill');
function placePill(animate = true) {
  const on = chipTrack.querySelector('input:checked + span'); if (!on) return;
  const t = chipTrack.getBoundingClientRect(), r = on.parentElement.getBoundingClientRect();
  if (!animate) pill.style.transition = 'none';
  pill.style.setProperty('--px', (r.left - t.left) + 'px'); pill.style.setProperty('--py', (r.top - t.top) + 'px');
  pill.style.setProperty('--pw', r.width + 'px'); pill.style.setProperty('--ph', r.height + 'px');
  pill.classList.add('ready');
  if (!animate) { void pill.offsetWidth; pill.style.transition = ''; }
}
function renderLangs() {
  $$('.chip', chipTrack).forEach((c) => c.remove());
  ORDER.forEach((code) => {
    const L = LANGS[code], label = document.createElement('label'), input = document.createElement('input'), span = document.createElement('span');
    label.className = 'chip'; input.type = 'radio'; input.name = 'heroLang'; input.value = code; input.checked = code === lang;
    span.textContent = L.name; span.lang = code; span.dataset.noTranslate = ''; label.title = L.english;
    input.addEventListener('change', () => chooseLang(code));
    label.append(input, span); chipTrack.append(label);
  });
  const words = $('words'); words.replaceChildren();
  ORDER.forEach((code, i) => {
    const w = document.createElement('button'), [x, y] = POS[i % POS.length];
    w.dataset.noTranslate = ''; w.type = 'button'; w.className = 'word' + (code === lang ? ' on' : ''); w.textContent = LANGS[code].name; w.lang = code;
    w.dataset.code = code; w.title = LANGS[code].english; w.setAttribute('aria-pressed', String(code === lang));
    w.setAttribute('aria-label', `Practise in ${LANGS[code].english}`);
    w.style.cssText = `--x:${x};--y:${y};--d:${10 + i * 4};--t:${5 + i * 0.9}s;--dl:${-i * 0.7}s`;
    w.append(document.createElement('i'));
    w.addEventListener('click', () => { chooseLang(code); w.classList.remove('pop'); void w.offsetWidth; w.classList.add('pop'); speak(LANGS[code].greeting, code); });
    words.append(w);
  });
  requestAnimationFrame(() => placePill(false));
}
function chooseLang(code) {
  lang = code; store.set('practice-language', code);
  window.Interface?.set(code);
  $$('#words .word').forEach((w) => { w.classList.toggle('on', w.dataset.code === code); w.setAttribute('aria-pressed', String(w.dataset.code === code)); });
  $$('input[name=heroLang]').forEach((i) => (i.checked = i.value === code));
  placePill();
  const j = document.querySelector(`input[name=jLang][value="${code}"]`); if (j) j.checked = true;
  renderDemos();
  renderFaq();
  show(step);
  requestAnimationFrame(() => placePill(false));
}
renderLangs();
addEventListener('resize', () => placePill(false));
document.fonts?.ready.then(() => placePill(false));

/* Magnetic chips: each chip leans toward the cursor; a soft light follows it inside the chip */
chipTrack.addEventListener('pointermove', (e) => {
  if (calm() || coarse() || e.pointerType === 'touch') return;
  $$('.chip span', chipTrack).forEach((s) => {
    const r = s.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const dx = e.clientX - cx, dy = e.clientY - cy, dist = Math.hypot(dx, dy), pull = Math.max(0, 1 - dist / 140);
    s.style.setProperty('--mx', (dx * 0.18 * pull).toFixed(1) + 'px');
    s.style.setProperty('--my', (dy * 0.25 * pull).toFixed(1) + 'px');
    s.style.setProperty('--s', (1 + pull * 0.06).toFixed(3));
    s.style.setProperty('--gx', (e.clientX - r.left) + 'px');
    s.style.setProperty('--gy', (e.clientY - r.top) + 'px');
  });
});
chipTrack.addEventListener('pointerleave', () => $$('.chip span', chipTrack).forEach((s) => { s.style.setProperty('--mx', '0px'); s.style.setProperty('--my', '0px'); s.style.setProperty('--s', 1); }));

/* ---------- Condition cards: magnetic tilt and cursor glow ---------- */
const condsEl = $('conds');
if (condsEl) {
  condsEl.addEventListener('pointermove', (e) => {
    if (calm() || coarse() || e.pointerType === 'touch') return;
    $$('.cond', condsEl).forEach((c) => {
      const r = c.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const dx = e.clientX - cx, dy = e.clientY - cy;
      const dist = Math.hypot(dx, dy), pull = Math.max(0, 1 - dist / 320);
      c.style.setProperty('--cry', (dx * 0.015 * pull).toFixed(2) + 'deg');
      c.style.setProperty('--crx', (-dy * 0.012 * pull).toFixed(2) + 'deg');
      c.style.setProperty('--cty', (-pull * 2.5).toFixed(1) + 'px');
      c.style.setProperty('--cgx', (e.clientX - r.left) + 'px');
      c.style.setProperty('--cgy', (e.clientY - r.top) + 'px');
    });
  });
  condsEl.addEventListener('pointerleave', () => {
    $$('.cond', condsEl).forEach((c) => {
      c.style.setProperty('--cry', '0deg');
      c.style.setProperty('--crx', '0deg');
      c.style.setProperty('--cty', '0px');
    });
  });
}

/* ---------- Join options (5 languages & conditions): magnetic pull and glow ---------- */
$$('.opts').forEach((box) => {
  box.addEventListener('pointermove', (e) => {
    if (calm() || coarse() || e.pointerType === 'touch') return;
    $$('.opt span', box).forEach((s) => {
      const r = s.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      const dist = Math.hypot(dx, dy), pull = Math.max(0, 1 - dist / 180);
      s.style.setProperty('--omx', (dx * 0.08 * pull).toFixed(1) + 'px');
      s.style.setProperty('--omy', (dy * 0.1 * pull).toFixed(1) + 'px');
      s.style.setProperty('--ogx', (e.clientX - r.left) + 'px');
      s.style.setProperty('--ogy', (e.clientY - r.top) + 'px');
    });
  });
  box.addEventListener('pointerleave', () => {
    $$('.opt span', box).forEach((s) => { s.style.setProperty('--omx', '0px'); s.style.setProperty('--omy', '0px'); });
  });
});

/* ---------- Orb, mic & spotlight follow the cursor anywhere on the page ---------- */
const stage = $('stage'), orb = $('orb');
let pointer = null, pFrame = 0;
function trackPointer() {
  pFrame = 0; if (!pointer) return;
  const r = stage.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const dx = pointer.x - cx, dy = pointer.y - cy, dist = Math.hypot(dx, dy);
  const reach = Math.max(innerWidth, innerHeight) * 0.6;
  const k = Math.min(1, dist / (r.width / 2)), clamp = (v) => Math.max(-1, Math.min(1, v));
  stage.style.setProperty('--tx', clamp((dx / Math.max(dist, 1)) * k).toFixed(3));
  stage.style.setProperty('--ty', clamp((dy / Math.max(dist, 1)) * k).toFixed(3));
  stage.style.setProperty('--ang', (Math.atan2(dx, -dy) * 180 / Math.PI).toFixed(1) + 'deg');
  stage.style.setProperty('--near', Math.max(0, 1 - dist / reach).toFixed(3));
  const contourGroup = document.querySelector('.hero-contours g');
  if (hero) {
    const hr = hero.getBoundingClientRect();
    if (pointer.y <= hr.bottom + 120) {
      const hx = ((pointer.x - hr.left) / (hr.width || 1)) * 100;
      const hy = ((pointer.y - hr.top) / (hr.height || 1)) * 100;
      hero.style.setProperty('--hmx', hx.toFixed(1) + '%');
      hero.style.setProperty('--hmy', hy.toFixed(1) + '%');
      hero.style.setProperty('--hmnear', '1');
      if (contourGroup) {
        const nx = (hx - 50) / 50, ny = (hy - 50) / 50;
        contourGroup.style.transform = `translate3d(${(nx * 10).toFixed(1)}px, ${(ny * 8).toFixed(1)}px, 0)`;
      }
    } else {
      hero.style.setProperty('--hmnear', '0');
    }
  }
  const mic = $('sayBtn');
  if (mic) {
    const mr = mic.getBoundingClientRect();
    const mcx = mr.left + mr.width / 2, mcy = mr.top + mr.height / 2;
    const mdx = pointer.x - mcx, mdy = pointer.y - mcy;
    const mdist = Math.hypot(mdx, mdy), mnear = Math.max(0, 1 - mdist / 420);
    mic.style.setProperty('--bmx', (mdx * 0.07 * mnear).toFixed(1) + 'px');
    mic.style.setProperty('--bmy', (mdy * 0.09 * mnear).toFixed(1) + 'px');
    mic.style.setProperty('--bnear', mnear.toFixed(3));
  }
}
addEventListener('pointermove', (e) => {
  if (calm() || coarse() || e.pointerType === 'touch') return;
  pointer = { x: e.clientX, y: e.clientY };
  if (!pFrame) pFrame = requestAnimationFrame(trackPointer);
}, { passive: true });
document.addEventListener('pointerleave', () => {
  pointer=null; cancelAnimationFrame(pFrame); pFrame=0;
  ['--tx','--ty','--near'].forEach(k=>stage.style.setProperty(k,'0'));
  if (hero) {
    hero.style.setProperty('--hmnear', '0');
  }
  const mic = $('sayBtn');
  if (mic) { mic.style.setProperty('--bmx', '0px'); mic.style.setProperty('--bmy', '0px'); mic.style.setProperty('--bnear', '0'); }
});
orb.addEventListener('click', () => {
  orb.classList.remove('pulse'); void orb.offsetWidth; orb.classList.add('pulse');
  const L = LANGS[lang];
  if (!speak(L.greeting)) $('heroMsg').textContent = L.greeting + ' ' + window.Interface.t('No voice for this language is installed on this device.');
  else $('heroMsg').textContent = '';
});

/* ---------- Shared microphone level meter (one at a time, never recorded) ---------- */
let micJob = null;
async function listenLevel(onLevel, seconds) {
  stopLevel();
  if (!navigator.mediaDevices?.getUserMedia || !window.AudioContext) throw new Error('unsupported');
  const job = { stopped: false };
  micJob = job;
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
  if (job.stopped) { stream.getTracks().forEach((t) => t.stop()); return job; }
  const ctx = new AudioContext(); await ctx.resume();
  const an = ctx.createAnalyser(); an.fftSize = 1024;
  ctx.createMediaStreamSource(stream).connect(an);
  const buf = new Float32Array(an.fftSize);
  let smooth = 0, frame;
  const draw = () => {
    if (job.stopped) return;
    an.getFloatTimeDomainData(buf);
    let e = 0; for (const s of buf) e += s * s;
    const db = 10 * Math.log10(Math.max(1e-12, e / buf.length));
    smooth = 0.75 * smooth + 0.25 * Math.max(0, Math.min(1, (db + 62) / 48));
    onLevel(smooth, db);
    frame = requestAnimationFrame(draw);
  };
  draw();
  job.stop = () => {
    job.stopped = true; cancelAnimationFrame(frame);
    stream.getTracks().forEach((t) => t.stop()); ctx.close().catch(() => {});
    job.onstop?.();
  };
  job.timer = setTimeout(() => job.stop(), seconds * 1000);
  return job;
}
function stopLevel() { if (micJob && !micJob.stopped) { clearTimeout(micJob.timer); micJob.stop?.(); } micJob = null; }
addEventListener('pagehide', stopLevel);
document.addEventListener('visibilitychange', () => { if (document.hidden) stopLevel(); });
const micError = (e) => e?.name === 'NotAllowedError' ? 'Allow microphone access in the browser to try this.' : e?.message === 'unsupported' ? 'Open the app over https or localhost to use the microphone.' : 'No microphone found. Connect one and try again.';

/* ---------- Hero: "Say something" live demo ---------- */
const Recog = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null, sayOn = false;
function showHeard(text) {
  const h = $('heard'); h.replaceChildren();
  text.split(/\s+/).filter(Boolean).slice(-10).forEach((w, i) => {
    const s = document.createElement('span'); s.className = 'w'; s.textContent = w + ' ';
    s.style.animationDelay = (i * 40) + 'ms'; h.append(s);
  });
}
function endSay(msg) {
  sayOn = false; stopLevel(); try { rec?.stop(); } catch {}
  rec = null; stage.classList.remove('live'); stage.style.setProperty('--lvl', 0); $('sayBtn').style.setProperty('--lvl', 0);
  $('sayBtn').setAttribute('aria-pressed', 'false'); $('sayLabel').textContent = 'Say something';
  if (msg !== undefined) $('sayInfo').textContent = msg;
}
$('sayBtn').addEventListener('click', async () => {
  if (sayOn) return endSay('Stopped. Nothing was recorded.');
  sayOn = true; $('sayBtn').setAttribute('aria-pressed', 'true'); $('sayLabel').textContent = 'Stop listening';
  $('sayInfo').textContent = window.Interface.t('Listening for 10 seconds.');
  $('heard').textContent = '';
  try {
    let lastWave = 0;
    const job = await listenLevel((v) => {
      stage.style.setProperty('--lvl', v.toFixed(3)); $('sayBtn').style.setProperty('--lvl', v.toFixed(3));
      // A ripple leaves the orb on each loud moment, at most every 280 ms.
      const now = performance.now();
      if (v > 0.45 && now - lastWave > 280 && !calm()) {
        lastWave = now; const w = document.createElement('span'); w.className = 'wave';
        w.style.borderColor = v > 0.7 ? '#ffffff' : '#8fe6ff'; $('waves').append(w);
        w.addEventListener('animationend', () => w.remove(), { once: true });
      }
    }, 10);
    if (!sayOn) return job.stop?.();
    stage.classList.add('live');
    job.onstop = () => { if (sayOn) endSay('Done. Nothing was recorded or sent.'); };
  } catch (e) { return endSay(micError(e)); }
  if (Recog) {
    try {
      rec = new Recog(); rec.lang = lang; rec.interimResults = true; rec.continuous = true;
      rec.onresult = (ev) => { let t = ''; for (const r of ev.results) t += r[0].transcript + ' '; showHeard(t.trim()); };
      rec.onerror = () => { if (!$('heard').textContent) $('heard').textContent = 'The orb hears you. Word display needs the browser speech service.'; };
      rec.start();
    } catch { rec = null; }
  } else {
    $('heard').textContent = 'The orb follows your voice. Word display is not available in this browser.';
  }
});

/* ---------- Condition cards: one open at a time, each with a mini demo ---------- */
const conds = $$('.cond');
conds.forEach((d) => d.addEventListener('toggle', () => {
  if (d.open) conds.forEach((o) => { if (o !== d) o.open = false; });
  else { stopTimers(); stopLevel(); }
}));
let timers = [];
const later = (fn, ms) => timers.push(setTimeout(fn, ms));
function stopTimers() { timers.forEach(clearTimeout); timers = []; }
const pack = (c) => LANGS[lang]?.packs?.[c] || [];
const fb = (c, k) => LANGS[lang]?.feedback?.[c]?.[k] || '';
function setFb(el, color, text) { el.className = 'fb ' + color; el.textContent = text; el.lang = lang; }

// Parkinson's: live loudness bar against a target line
const meterFill = $('pdMeter').querySelector('span');
const TARGET = 0.7;
function pdColor(v) {
  if (v >= TARGET) setFb($('pdFb'), 'green', fb('parkinsons', 'green'));
  else if (v >= TARGET - 0.15) setFb($('pdFb'), 'amber', fb('parkinsons', 'amber'));
  else setFb($('pdFb'), 'red', fb('parkinsons', 'amber'));
}
function pdIdle(text) { $('pdFb').className = 'fb idle'; $('pdFb').removeAttribute('lang'); $('pdFb').textContent = text; }
document.querySelector('[data-demo="pd-mic"]').addEventListener('click', async (e) => {
  stopTimers(); let peak = 0; const btn = e.currentTarget; btn.disabled = true;
  pdIdle('Listening for 5 seconds. Say a long, strong "aaah".');
  try {
    const job = await listenLevel((v) => { peak = Math.max(peak, v); meterFill.style.setProperty('--v', v.toFixed(3)); }, 5);
    job.onstop = () => {
      btn.disabled = false; meterFill.style.setProperty('--v', peak.toFixed(3));
      if (peak < 0.12) { pdIdle(LANGS[lang].silence); $('pdFb').lang = lang; } else pdColor(peak);
    };
  } catch (err) { btn.disabled = false; pdIdle(micError(err)); }
});
document.querySelector('[data-demo="pd-sim"]').addEventListener('click', () => {
  stopTimers(); stopLevel(); pdIdle('Example: a soft first try, then a stronger one.');
  const steps = [0.2, 0.35, 0.5, 0.58, 0.45, 0.62, 0.74, 0.8, 0.77];
  steps.forEach((v, i) => later(() => {
    meterFill.style.setProperty('--v', v);
    if (i === 3) pdColor(v);
    if (i === steps.length - 1) pdColor(v);
  }, i * 320));
});

// Stuttering: a guide highlights one word at a time at the chosen pace
const speed = $('paceSpeed');
speed.addEventListener('input', () => { $('paceVal').textContent = speed.value + ' wpm'; });
function paceRender() {
  const p = pack('stuttering')[0] || { text: '', roman: '' }, line = $('paceLine');
  line.replaceChildren(...p.text.split(/\s+/).map((w) => Object.assign(document.createElement('span'), { textContent: w })));
  line.lang = lang; $('paceRoman').textContent = p.roman || '';
}
function speakAt(text, wpm) {
  const synth = window.speechSynthesis; if (!synth || !text) return;
  const v = synth.getVoices().find((x) => x.lang.toLowerCase().replace('_', '-').startsWith(lang.slice(0, 2)));
  if (!v) return;
  synth.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = lang; u.voice = v; u.rate = Math.max(0.5, Math.min(1.2, wpm / 140));
  synth.speak(u);
}
document.querySelector('[data-demo="st-play"]').addEventListener('click', () => {
  stopTimers(); paceRender();
  const spans = $$('#paceLine span'), gap = 60000 / +speed.value;
  spans.forEach((s, i) => later(() => spans.forEach((x, j) => { x.className = j < i ? 'done' : j === i ? 'now' : ''; }), i * gap));
  later(() => spans.forEach((x) => (x.className = 'done')), spans.length * gap);
  speakAt(pack('stuttering')[0]?.text, +speed.value);
});

// Apraxia: the syllable chain grows one sound at a time
function sylRender() {
  const chain = (pack('apraxia')[2]?.text || 'pa ta ka').split(/\s+/);
  $('syl').replaceChildren(...chain.map((s) => Object.assign(document.createElement('b'), { textContent: s, lang })));
}
document.querySelector('[data-demo="ap-play"]').addEventListener('click', () => {
  stopTimers(); sylRender(); const bs = $$('#syl b'), step = 520, seq = [];
  for (let n = 1; n <= bs.length; n++) for (let i = 0; i < n; i++) seq.push(i);
  seq.forEach((i, k) => later(() => bs.forEach((b, j) => b.classList.toggle('on', j === i)), k * step));
  later(() => bs.forEach((b) => b.classList.remove('on')), seq.length * step + 1);
  speak(pack('apraxia')[2]?.text || '');
});

// Aphasia: a clue, then the first sound, then the word
let nameIdx = 0;
const nameItem = () => { const items = pack('aphasia'); return items[nameIdx % Math.max(1, items.length)] || {}; };
function nameRender() { const it = nameItem(); $('nameCue').textContent = it.cue || it.text || ''; $('nameCue').lang = lang; $('nameAns').textContent = ''; $('nameAns').lang = lang; }
$$('[data-demo^="ph-"]').forEach((b) => b.addEventListener('click', () => {
  const it = nameItem();
  if (b.dataset.demo === 'ph-hint') $('nameAns').textContent = it.hint || (it.text || '').slice(0, 2) + '…';
  if (b.dataset.demo === 'ph-reveal') { $('nameAns').textContent = it.text || ''; speak(it.text); }
  if (b.dataset.demo === 'ph-next') { nameIdx++; nameRender(); }
}));

function renderStory() {
  const L = LANGS[lang], pack = L.packs.parkinsons, phrase = pack[0];
  const texts = [L.greeting, L.baseline, L.loudness, phrase.text, L.end];
  $$('#steps .line').forEach((el,i) => { el.textContent = texts[i]; el.lang = lang; });
  const put = (selector,text) => { const el=document.querySelector(selector); if(el){el.textContent=text;el.lang=lang;} };
  put('.scr[data-s="0"] .giant', L.start);
  put('.scr[data-s="1"] .t', L.baseline); put('.scr[data-s="1"] .r', '');
  put('.scr[data-s="2"] .t', L.loudness);
  put('.scr[data-s="2"] .r', window.Interface.t('Target: baseline + 6 dB'));
  put('.scr[data-s="3"] .t', phrase.text); put('.scr[data-s="3"] .r', phrase.roman || '');
  put('.scr[data-s="3"] .giant', window.Interface.t('Your turn. Speak now.'));
  put('.scr[data-s="4"] .fbox', L.feedback.parkinsons.amber || L.baseline);
  put('.scr[data-s="4"] .t', phrase.text);
}
function renderDemos() {
  renderStory();
  stopTimers(); stopLevel(); paceRender(); sylRender(); nameRender();
  meterFill.style.setProperty('--v', 0); pdIdle('The bar rises with your voice. Reach the line to see green.');
  renderJoinLangs();
}

/* ---------- Statement words light up while scrolling ---------- */
/* ---------- Reveal headings once; the session story follows the scroll ---------- */
if ('IntersectionObserver' in window) {
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.15 });
  $$('.rv').forEach((el) => io.observe(el));
  const steps = $$('#steps li'), scrs = $$('.scr');
  const so = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    const s = e.target.dataset.s;
    steps.forEach((x) => x.classList.toggle('on', x.dataset.s === s));
    scrs.forEach((x) => x.classList.toggle('on', x.dataset.s === s));
  }), { rootMargin: '-45% 0px -45% 0px' });
  steps.forEach((s) => so.observe(s));
} else { $$('.rv').forEach((el) => el.classList.add('in')); }

/* ---------- Server calls ---------- */
async function post(url, body) {
  const r = await fetch(url, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
  let data = {}; try { data = await r.json(); } catch {}
  if (!r.ok) {
    const d = data.detail;
    const msg = typeof d === 'string' ? d : Array.isArray(d) ? d.map((x) => x.msg).join('. ') : 'Something went wrong. Please try again.';
    throw Object.assign(new Error(msg), { status: r.status });
  }
  return data;
}
const offline = (el) => { el.className = 'status bad'; el.textContent = 'This is the design preview. Start the app with start-windows.bat to use this.'; };
const goApp = () => location.replace('/?practice=' + Date.now() + '#patient');

/* ---------- Join: option lists ---------- */
const form = $('joinForm'), stepsEls = $$('.step', form), dots = $$('#stepper li');
const LABELS = ['Language', 'Practice plan', 'Your details', 'Consent', 'Family summary'];
let step = 0;
function optLabel(name, value, title, small, checked, langCode) {
  const l = document.createElement('label'), i = document.createElement('input'), s = document.createElement('span'), b = document.createElement('b'), m = document.createElement('small');
  l.className = 'opt'; i.type = 'radio'; i.name = name; i.value = value; i.checked = checked;
  b.textContent = title; if (langCode) b.lang = langCode; m.textContent = small; s.append(b, m); l.append(i, s); return l;
}
function renderJoinLangs() {
  const box = $('joinLangs');
  if (!box.children.length) box.replaceChildren(...ORDER.map((code) => optLabel('jLang', code, LANGS[code].name, LANGS[code].english, code === lang, code)));
  else $$('input[name=jLang]', box).forEach((i) => (i.checked = i.value === lang));
}
function renderJoinConds() {
  $('joinConds').replaceChildren(...(DATA.conditions || []).map((c, k) => optLabel('jCond', c.id, c.name, c.focus, k === 0)));
}

/* ---------- Join: checks and steps ---------- */
function setErr(name, msg) {
  const e = $('err-' + name); if (!e) return; e.textContent = msg || '';
  const f = e.closest('.field');
  if (f && f.querySelector('input')) { f.classList.remove('bad'); if (msg) { void f.offsetWidth; f.classList.add('bad'); } }
  const input = form.elements[name]; if (input?.setAttribute) msg ? input.setAttribute('aria-invalid', 'true') : input.removeAttribute?.('aria-invalid');
}
function needsGuardian() {
  return form.elements.jCond?.value === 'apraxia' || !!form.elements.under18?.checked;
}
function syncGuardianBox() {
  const box = $('jGuardianBox');
  if (box) box.hidden = !needsGuardian();
}
function check(n) {
  const v = (k) => (form.elements[k]?.value || '').trim(); let ok = true;
  const need = (name, pass, msg, focus) => { setErr(name, pass ? '' : msg); if (!pass && ok) { ok = false; (focus || form.elements[name])?.focus?.(); } };
  if (n === 0) need('language', !!form.elements.jLang?.value, 'Choose the language you want to practise in.', $('joinLangs').querySelector('input'));
  if (n === 1) need('condition', !!form.elements.jCond?.value, 'Choose a practice plan. Your therapist can change it later.', $('joinConds').querySelector('input'));
  if (n === 2) {
    need('name', v('name').length >= 1, 'Enter your name, as your therapist knows you.');
    need('code', v('code').length >= 1, 'Enter the invite code from your therapist.');
    need('login', /^\S{3,100}$/.test(v('login')), 'Use 3 or more characters, without spaces.');
    need('password', (form.elements.password.value || '').length >= 12, 'Use 12 or more characters. A short sentence works well.');
  }
  if (n === 3) {
    need('consent', form.elements.consent.checked, 'Please tick the box to agree. Without consent we cannot store practice recordings.');
    if (needsGuardian()) {
      need('guardian_name', v('guardian_name').length >= 1, 'Enter the parent or legal guardian name.');
      need('guardian_consent', form.elements.guardian_consent.checked, 'Parent or legal guardian consent is required.');
    }
  }
  return ok;
}
function review() {
  const c = (DATA.conditions || []).find((x) => x.id === form.elements.jCond.value), L = LANGS[form.elements.jLang.value];
  const rows = [['Language', L ? `${L.name} (${L.english})` : ''], ['Practice plan', c ? c.name : ''], ['Name', v2('name')], ['Invite code', v2('code')], ['Login', v2('login')]];
  $('review').replaceChildren(...rows.map(([k, val]) => { const d = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = k; dd.textContent = val; d.append(dt, dd); return d; }));
}
const v2 = (k) => (form.elements[k]?.value || '').trim();
function show(n, back = false) {
  step = n;
  stepsEls.forEach((s) => { const on = +s.dataset.step === n; s.classList.toggle('on', on); s.classList.toggle('back', on && back); });
  dots.forEach((d, i) => { d.className = i < n ? 'done' : i === n ? 'now' : ''; });
  $('stepLabel').textContent = n < 5 ? `${window.Interface.t('Step')} ${n + 1} / 5: ${window.Interface.t(LABELS[n])}` : 'Done';
  $('back').hidden = n === 0; $('navRow').hidden = n === 5;
  $('next').textContent = n === 4 ? 'Create my profile' : 'Continue';
  if (n === 3) syncGuardianBox();
  if (n === 4) review();
  $('joinMsg').textContent = ''; $('joinMsg').className = 'status';
}
$('back').addEventListener('click', () => { show(Math.max(0, step - 1), true); stepsEls[step].querySelector('input')?.focus(); });
form.addEventListener('change', (e) => {
  if (e.target.name === 'jLang') { chooseLang(e.target.value); setErr('language', ''); }
  if (e.target.name === 'jCond') { setErr('condition', ''); syncGuardianBox(); }
  if (e.target.name === 'consent') setErr('consent', '');
  if (e.target.name === 'under18') { syncGuardianBox(); setErr('guardian_name', ''); setErr('guardian_consent', ''); }
  if (e.target.name === 'guardian_consent') setErr('guardian_consent', '');
});
form.addEventListener('input', (e) => { if ($('err-' + e.target.name)?.textContent) setErr(e.target.name, ''); });
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!check(step)) return;
  if (step < 4) { show(step + 1); stepsEls[step].querySelector('input')?.focus({ preventScroll: true }); return; }
  if (PREVIEW) return offline($('joinMsg'));
  const body = { language: form.elements.jLang.value, condition: form.elements.jCond.value, name: v2('name'), code: v2('code'), login: v2('login'), password: form.elements.password.value, consent: form.elements.consent.checked, caregiver: form.elements.caregiver.checked, under_18: !!form.elements.under18?.checked, guardian_name: v2('guardian_name'), guardian_consent: !!form.elements.guardian_consent?.checked };
  $('next').disabled = true; $('joinMsg').className = 'status'; $('joinMsg').textContent = 'Creating your profile…';
  try { await post('/api/join', body); show(5); setTimeout(goApp, calm() ? 300 : 1400); }
  catch (err) {
    if (/invite/i.test(err.message)) { show(2, true); setErr('code', 'That invite code is not valid or was already used. Check it with your therapist.'); form.elements.code.focus(); }
    else if (err.status === 409) { show(2, true); setErr('login', 'That login is taken. Please choose another.'); form.elements.login.focus(); }
    else { $('joinMsg').className = 'status bad'; $('joinMsg').textContent = err.status === 422 ? 'Some details are not valid. Check each step and try again.' : err.message; }
  } finally { $('next').disabled = false; }
});
renderJoinLangs(); renderJoinConds(); show(0);

/* ---------- FAQ with search and highlighted matches ---------- */
const FAQ = [["Does the app diagnose anything?", "Scores support practice, not diagnosis. Recognition can mishear speech, and microphone levels are relative.", ""], ["Which conditions does it support?", "Four prototype plans: Parkinson’s, stuttering, childhood apraxia and aphasia. A therapist should review the plan and phrases before patient use.", ""], ["Which languages can I practise in?", "Choose Hindi, Bengali, Marathi, Telugu or English. Common mixed-English words are supported.", ""], ["Who can hear my recordings?", "You and your linked therapist, with your consent. Delete recordings and notes from your profile at any time.", ""], ["What if there is noise nearby, or I speak softly?", "The app checks background noise first. It asks for a quieter place or a closer microphone instead of scoring silence as zero.", ""], ["What if the app is not sure what it heard?", "Confirm the transcript before it is scored. Uncertain attempts are flagged for therapist review.", ""], ["Can I control it by voice?", "Use the retry, next and stop voice commands for your language when supported by your browser. Large buttons are always available.", ""], ["Can my family follow along?", "Enable the optional weekly family summary in your language from your consent settings.", ""], ["Does it work without internet?", "After setup, supported browsers can queue recordings on this device. Live transcription needs internet; queued attempts upload when reconnected.", ""], ["I am a therapist. How do I start?", "Open the therapist demo to explore sample patients, trends, recordings and phrase editing. Use the contact form for a clinic pilot.", ""]];
const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const mark = (text, q) => (q ? esc(text).replace(new RegExp('(' + reEsc(esc(q)) + ')', 'ig'), '<mark>$1</mark>') : esc(text));
function renderFaq() {
  const q = $('faqSearch').value.trim(), ql = q.toLowerCase();
  const hits = FAQ.filter(([a, b, t]) => !ql || (window.Interface.t(a) + ' ' + window.Interface.t(b) + ' ' + t).toLowerCase().includes(ql));
  const box = $('faqs'); box.replaceChildren();
  hits.forEach(([a, b]) => {
    const d = document.createElement('details'), s = document.createElement('summary'), p = document.createElement('p');
    s.innerHTML = mark(window.Interface.t(a), q); p.className = 'ans'; p.innerHTML = mark(window.Interface.t(b), q); d.append(s, p);
    if (q && hits.length <= 3) d.open = true; box.append(d);
  });
  if (!hits.length) { const e = document.createElement('p'); e.className = 'empty'; e.textContent = window.Interface.t('No matching answers. Use the contact form below.'); box.append(e); }
  $('faqCount').textContent = `${hits.length} / ${FAQ.length} ${window.Interface.t('answers')}`;
}
$('faqSearch').addEventListener('input', renderFaq);
renderFaq();

/* ---------- Contact form: saved on the server ---------- */
const cf = $('contactForm');
function cErr(name, msg) { const e = $('cerr-' + name); e.textContent = msg || ''; const f = e.closest('.field'); f.classList.remove('bad'); if (msg) { void f.offsetWidth; f.classList.add('bad'); } }
$('cMsg').addEventListener('input', () => { $('cCount').textContent = `${$('cMsg').value.length} / 3000`; });
cf.addEventListener('input', (e) => { if ($('cerr-' + e.target.name)?.textContent) cErr(e.target.name, ''); });
cf.addEventListener('submit', async (e) => {
  e.preventDefault();
  const name = cf.elements.name.value.trim(), email = cf.elements.email.value.trim(), message = cf.elements.message.value.trim();
  const errs = { name: name ? '' : 'Enter your name.', email: /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? '' : 'Enter an email address like name@example.com.', message: message.length >= 10 ? '' : 'Write at least 10 characters so we can help.' };
  Object.entries(errs).forEach(([k, m]) => cErr(k, m));
  const first = Object.keys(errs).find((k) => errs[k]); if (first) return cf.elements[first].focus();
  const st = $('cMsgStatus');
  if (PREVIEW) return offline(st);
  $('cSend').disabled = true; st.className = 'status'; st.textContent = 'Sending…';
  try {
    await post('/api/contact', { name, email, message, topic: cf.elements.topic.value, website: cf.elements.website.value });
    cf.reset(); $('cCount').textContent = '0 / 3000'; st.className = 'status good'; st.textContent = 'Thank you. Your message is saved and we will reply by email.';
  } catch (err) { st.className = 'status bad'; st.textContent = err.message; if (/email/i.test(err.message)) cErr('email', err.message); }
  finally { $('cSend').disabled = false; }
});

/* ---------- Demo buttons and sign in ---------- */
async function demo(url, btn, msgEl) {
  if (PREVIEW) { offline(msgEl); return false; }
  btn.disabled = true;
  try { await post(url); goApp(); return true; }
  catch (err) { msgEl.className = 'status bad'; msgEl.textContent = err.status === 404 ? 'Demo mode is off on this server. Sign in instead.' : err.message; return false; }
  finally { btn.disabled = false; }
}
const openCond = () => document.querySelector('.cond[open]')?.dataset.c || 'parkinsons';
const reveal = () => $('heroMsg').scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' });
function demoClick(id, url) {
  $(id).addEventListener('click', async (e) => {
    if (!config.demo) return $('signin').showModal();
    const ok = await demo(url(), e.currentTarget, $('heroMsg'));
    if (!ok && id !== 'demoPatient') reveal();
  });
}
demoClick('demoPatient', () => `/api/demo?language=${encodeURIComponent(lang)}`);
demoClick('demoPatientSession', () => `/api/demo?language=${encodeURIComponent(lang)}&condition=${openCond()}`);
demoClick('demoPatient2', () => `/api/demo?language=${encodeURIComponent(lang)}&condition=${openCond()}`);
demoClick('demoTherapist', () => '/api/demo/therapist');
$('demoTherapist2').addEventListener('click', (e) => {
  if (!config.demo) return $('signin').showModal();
  demo('/api/demo/therapist', e.currentTarget, $('therMsg'));
});
window.OurSolution = { speak, calm, preview: PREVIEW, offline };
window.addEventListener('motionchange', () => {
  document.dispatchEvent(new Event('pointerleave'));
});
$$('[data-open="signin"]').forEach((b) => b.addEventListener('click', () => { $('signinForm').reset(); $('sMsg').textContent = ''; $('signin').showModal(); }));
$('signinForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.currentTarget, login = f.elements.login.value.trim(), password = f.elements.password.value, st = $('sMsg');
  $('serr-login').textContent = login ? '' : 'Enter your login.';
  $('serr-password').textContent = password ? '' : 'Enter your password.';
  if (!login) return f.elements.login.focus();
  if (!password) return f.elements.password.focus();
  if (PREVIEW) return offline(st);
  $('sGo').disabled = true; st.className = 'status'; st.textContent = 'Signing in…';
  try { await post('/api/login', { login, password }); goApp(); }
  catch (err) { st.className = 'status bad'; st.textContent = err.status === 401 ? 'That login and password do not match. Please try again.' : err.message; }
  finally { $('sGo').disabled = false; }
});

/* ---------- Privacy and terms ---------- */
const LEGAL = {"privacy": ["Privacy summary", ["You and your linked therapist, with your consent. Delete recordings and notes from your profile at any time.", "Live transcription sends audio to Sarvam when configured. Without a key, scores are labelled as simulated.", "Browser voice commands may use the browser speech service.", "Recordings and contact messages are stored on the server running this app. Use fictional data in demo mode."]], "terms": ["Terms of use for this prototype", ["Scores support practice, not diagnosis. Recognition can mishear speech, and microphone levels are relative.", "Four prototype plans: Parkinson’s, stuttering, childhood apraxia and aphasia. A therapist should review the plan and phrases before patient use.", "Home speech practice between therapy sessions. Voice levels are relative, not medical measurements. Never diagnoses."]]};
$$('[data-legal]').forEach((b) => b.addEventListener('click', () => {
  const [t, items] = LEGAL[b.dataset.legal]; $('legalTitle').textContent = t;
  const ul = document.createElement('ul'); items.forEach((i) => { const li = document.createElement('li'); li.textContent = i; ul.append(li); });
  $('legalBody').replaceChildren(ul); $('legal').showModal();
}));
$$('dialog').forEach((d) => {
  d.querySelector('[data-close]')?.addEventListener('click', () => d.close());
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
});
if (location.hash === '#privacy' || location.hash === '#terms') document.querySelector(`[data-legal="${location.hash.slice(1)}"]`)?.click();

/* ---------- Server configuration ---------- */
if (!PREVIEW) {
  fetch('/api/config').then((r) => r.json()).then((c) => {
    config = c;
    if (!c.demo) { $('demoPatient').textContent = $('demoPatient2').textContent = 'Sign in to practise'; $('demoTherapist').hidden = true; }
  }).catch(() => { $('heroMsg').className = 'status bad'; $('heroMsg').textContent = 'Cannot reach the practice server. Check the connection and refresh.'; });
}
/* ---------- Wispr-inspired harmonic waveform: responds to cursor, mic, and scroll ---------- */
(function wisprWave() {
  const hosts = $$('.wispr-wave');
  if (!hosts.length) return;
  const N = 65;
  const waves = hosts.map((host, idx) => {
    const bars = Array.from({ length: N }, () => { const i = document.createElement('i'); host.append(i); return i; });
    const state = { host, bars, focusX: 0.5, targetFocus: 0.5, boost: 0, targetBoost: 0, phase: idx * 1.4 };
    host.addEventListener('pointermove', (e) => {
      if (calm() || e.pointerType === 'touch') return;
      const r = host.getBoundingClientRect();
      state.targetFocus = Math.max(0.08, Math.min(0.92, (e.clientX - r.left) / (r.width || 1)));
      state.targetBoost = 0.48;
    }, { passive: true });
    host.addEventListener('pointerleave', () => { state.targetFocus = 0.5; state.targetBoost = 0; });
    host.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' });
    });
    return state;
  });
  let raf = 0;
  function frame(now) {
    raf = 0;
    if (document.hidden || calm()) {
      waves.forEach((w) => w.bars.forEach((b, k) => {
        const d = (k / (N - 1)) - 0.5;
        b.style.setProperty('--wy', (0.12 + 0.55 * Math.exp(-d * d * 24)).toFixed(3));
      }));
      return;
    }
    const lvl = parseFloat(stage?.style.getPropertyValue('--lvl') || '0') || 0;
    const t = now * 0.0024;
    waves.forEach((w) => {
      const r = w.host.getBoundingClientRect();
      if (r.bottom < -60 || r.top > innerHeight + 60) return;
      w.focusX += (w.targetFocus - w.focusX) * 0.08;
      w.boost += (w.targetBoost - w.boost) * 0.08;
      for (let k = 0; k < N; k++) {
        const u = k / (N - 1);
        const dCenter = u - w.focusX;
        const env = Math.exp(-dCenter * dCenter * 22);
        const side = Math.exp(-Math.pow(u - 0.18, 2) * 38) * 0.25 + Math.exp(-Math.pow(u - 0.82, 2) * 38) * 0.25;
        const harmonic = 0.55 + 0.45 * Math.sin(u * 26 - (t + w.phase) * 2.2) * Math.cos(u * 11 + (t + w.phase) * 1.3);
        const amp = Math.min(1, 0.09 + (env * (0.48 + w.boost + lvl * 0.65) + side * (0.35 + lvl * 0.4)) * (0.65 + 0.35 * harmonic));
        w.bars[k].style.setProperty('--wy', amp.toFixed(3));
      }
    });
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  const resume = () => { if (!raf) raf = requestAnimationFrame(frame); };
  document.addEventListener('visibilitychange', resume);
  window.addEventListener('motionchange', resume);
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', resume);
})();


/* ---------- Hero contour stripes: smooth GPU harmonic wave (zero lag) ---------- */
(function contourWave() {
  const g = document.querySelector('.hero-contours g');
  const paths = $$('.hero-contours path');
  if (!g || !paths.length || !hero) return;
  // Group the 19 paths into 4 phase layers so animation uses only 4 GPU transforms per frame.
  const bands = [0, 1, 2, 3].map(() => {
    const sub = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    sub.style.willChange = 'transform';
    return sub;
  });
  paths.forEach((p, i) => bands[i % 4].appendChild(p));
  bands.forEach((b) => g.appendChild(b));

  let mx = 0.5, my = 0.5, tmx = 0.5, tmy = 0.5, hover = 0, targetHover = 0, raf = 0;
  hero.addEventListener('pointermove', (e) => {
    if (calm() || coarse() || e.pointerType === 'touch') return;
    const r = hero.getBoundingClientRect();
    tmx = Math.max(0, Math.min(1, (e.clientX - r.left) / (r.width || 1)));
    tmy = Math.max(0, Math.min(1, (e.clientY - r.top) / (r.height || 1)));
    targetHover = 1;
  }, { passive: true });
  hero.addEventListener('pointerleave', () => { tmx = 0.5; tmy = 0.5; targetHover = 0; });

  function step(now) {
    raf = 0;
    if (document.hidden || calm()) {
      bands.forEach((b) => { b.style.transform = ''; });
      return;
    }
    const r = hero.getBoundingClientRect();
    if (r.bottom < -40) { raf = requestAnimationFrame(step); return; }
    mx += (tmx - mx) * 0.08;
    my += (tmy - my) * 0.08;
    hover += (targetHover - hover) * 0.08;
    const lvl = parseFloat(stage?.style.getPropertyValue('--lvl') || '0') || 0;
    const t = now * 0.0018;
    for (let i = 0; i < 4; i++) {
      const phase = i * 1.15;
      const amp = 4.5 + hover * 5.5 + lvl * 12;
      const dy = Math.sin(t + phase) * amp + (my - 0.5) * hover * (5 + i * 2);
      const dx = Math.cos(t * 0.7 + phase) * (2 + hover * 3) + (mx - 0.5) * hover * (4 + i * 2);
      bands[i].style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
    }
    raf = requestAnimationFrame(step);
  }
  raf = requestAnimationFrame(step);
  const resume = () => { if (!raf) raf = requestAnimationFrame(step); };
  document.addEventListener('visibilitychange', resume);
  window.addEventListener('motionchange', resume);
  matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', resume);
})();

renderDemos();
window.Interface.set(lang);
requestAnimationFrame(() => placePill(false));
})();


/* ---------- Horizontal Conditions Showcase + Smooth Magnetic Button Motion ---------- */
(() => {
  const rail = document.getElementById('conds');
  const prev = document.getElementById('condPrev');
  const next = document.getElementById('condNext');
  const dots = [...document.querySelectorAll('#condDots .cond-dot')];
  if (rail) {
    const cards = [...rail.querySelectorAll('.cond')];
    const activate = (idx) => {
      cards.forEach((c, i) => c.classList.toggle('is-active', i === idx));
      dots.forEach((d, i) => d.classList.toggle('on', i === idx));
    };
    const scrollToCard = (idx) => {
      const clamped = Math.max(0, Math.min(cards.length - 1, idx));
      const card = cards[clamped];
      if (!card) return;
      rail.scrollTo({ left: card.offsetLeft - 8, behavior: document.documentElement.hasAttribute('data-calm') ? 'auto' : 'smooth' });
      activate(clamped);
    };
    let activeIdx = 0;
    dots.forEach((d, i) => d.addEventListener('click', () => { activeIdx = i; scrollToCard(i); }));
    prev?.addEventListener('click', () => { activeIdx = Math.max(0, activeIdx - 1); scrollToCard(activeIdx); });
    next?.addEventListener('click', () => { activeIdx = Math.min(cards.length - 1, activeIdx + 1); scrollToCard(activeIdx); });
    let scrollTick = 0;
    rail.addEventListener('scroll', () => {
      if (scrollTick) return;
      scrollTick = requestAnimationFrame(() => {
        scrollTick = 0;
        const center = rail.scrollLeft + rail.clientWidth / 2;
        let best = 0, bestDist = Infinity;
        cards.forEach((c, i) => {
          const d = Math.abs((c.offsetLeft + c.offsetWidth / 2) - center);
          if (d < bestDist) { bestDist = d; best = i; }
        });
        activeIdx = best;
        activate(best);
      });
    }, { passive: true });
    cards.forEach((c, i) => c.addEventListener('mouseenter', () => { activeIdx = i; activate(i); }));
  }

  // Smooth magnetic cursor follow for every button (GPU translate3d, zero layout thrash)
  const reduce = () => document.documentElement.hasAttribute('data-calm') || matchMedia('(prefers-reduced-motion: reduce)').matches || matchMedia('(pointer: coarse)').matches;
  document.querySelectorAll('.btn, .ghost, .cond-nav, .cond-dot').forEach((el) => {
    el.addEventListener('pointermove', (e) => {
      if (reduce() || e.pointerType === 'touch') return;
      const r = el.getBoundingClientRect();
      const dx = (e.clientX - (r.left + r.width / 2)) * 0.14;
      const dy = (e.clientY - (r.top + r.height / 2)) * 0.18;
      el.style.setProperty('--btx', dx.toFixed(1) + 'px');
      el.style.setProperty('--bty', dy.toFixed(1) + 'px');
    }, { passive: true });
    el.addEventListener('pointerleave', () => {
      el.style.setProperty('--btx', '0px');
      el.style.setProperty('--bty', '0px');
    });
  });
})();

(() => {
  const topEl = document.getElementById('top');
  const toggle = document.getElementById('navToggle');
  const nav = document.getElementById('topNav');
  if (topEl && toggle && nav) {
    toggle.addEventListener('click', () => {
      const open = topEl.classList.toggle('nav-open');
      toggle.setAttribute('aria-expanded', String(open));
    });
    nav.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => {
      topEl.classList.remove('nav-open');
      toggle.setAttribute('aria-expanded', 'false');
    }));
  }
})();
