/* Therapist workspace preview. Opens from the landing page as a full window that grows out of
   the preview card. Sample data follows the same seed formulas the server uses for its demo
   patients, so the numbers match what the live demo shows. Nothing here is saved; the
   "Sign in to the live demo" button opens the real dashboard. */
(() => {
'use strict';
const translate = (text) => window.Interface.t(text);
const $ = (id) => document.getElementById(id);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const S = () => window.OurSolution || { speak: () => false, calm: () => false };
const DATA = JSON.parse($('landing-data').textContent || '{}');
const COND = Object.fromEntries((DATA.conditions || []).map((c) => [c.id, c]));

/* Sample patients. Ramesh matches the server's demo-patient formulas (day d, patient n). */
const P = [
  { id: 'p0', name: 'Ramesh Mehta', lang: 'hi-IN', cond: 'parkinsons', target: 6, c1: '#5fd0ff', c2: '#2a7bff', n: 0 },
  { id: 'p1', name: 'Meena Rao', lang: 'hi-IN', cond: 'parkinsons', target: 6, c1: '#a3f7bf', c2: '#14b8a6', n: 1 },
  { id: 'p2', name: 'Suresh Nair', lang: 'hi-IN', cond: 'stuttering', target: 6, c1: '#ffd28a', c2: '#ff8a5c', n: 2 },
];
const FLAG_DAYS = [10, 12];
const rec = (d, n) => Math.min(96, 57 + d * 2 + n * 3);
const del = (d, n) => +(2 + d * 0.25 + n * 0.2).toFixed(1);
const pace = (d, n) => Math.round(150 - d * 3.4 - n * 4 + Math.sin(d * 1.7 + n) * 6);
const when = (d) => { const x = new Date(); x.setDate(x.getDate() - (13 - d)); return x.toLocaleDateString(window.Interface.language, { day: 'numeric', month: 'short' }); };
const initials = (n) => n.split(' ').map((x) => x[0]).slice(0, 2).join('');
const METRICS = {
  rec: { label: 'Clarity', unit: '%', lo: 40, hi: 100, val: rec, sub: 'Share of target words heard clearly', color: '#386f88' },
  delta: { label: 'Loudness', unit: ' dB', lo: 0, hi: 10, val: del, sub: 'Average level above the patient\'s own baseline', color: '#356f70', target: true },
  pace: { label: 'Pace', unit: ' wpm', lo: 60, hi: 170, val: pace, sub: 'Words per minute while reading. Calm range 70 to 130.', color: '#88632b', band: [70, 130] },
};
const METRICS_FOR = { parkinsons: ['rec', 'delta'], stuttering: ['pace', 'rec'], apraxia: ['rec'], aphasia: ['rec'] };

const state = { pi: 0, tab: 'overview', metric: 'rec', reviewed: new Set(), notes: {}, packs: {} };
const cur = () => P[state.pi];
const packOf = (p) => state.packs[p.id] || (DATA.languages?.[p.lang]?.packs?.[p.cond] || []).slice(0, 5).map((x) => x.text);
const flagsOf = (p) => FLAG_DAYS.filter((d) => !state.reviewed.has(p.id + d));

/* ---------- Landing preview card: live mini chart + tilt toward the cursor ---------- */
function peekRender(i = 0) {
  const p = P[i], pts = $('peekPts');
  pts.replaceChildren(...P.map((x, k) => { const s = document.createElement('span'); s.className = k === i ? 'on' : ''; s.innerHTML = `<em></em><b></b>`; s.querySelector('em').textContent = initials(x.name); s.querySelector('b').textContent = x.name.split(' ')[0]; s.querySelector('b').style.fontWeight = 500; return s; }));
  const W = 320, H = 120, xs = (d) => 6 + d * (W - 12) / 13, ys = (v) => H - 8 - ((v - 40) / 60) * (H - 16);
  const path = $('peekPath');
  path.setAttribute('d', 'M' + [...Array(14).keys()].map((d) => xs(d).toFixed(1) + ',' + ys(rec(d, p.n)).toFixed(1)).join(' L'));
  path.classList.remove('drawn'); void path.getBoundingClientRect(); path.classList.add('drawn');
  $('pk1').textContent = rec(13, p.n) + '%'; $('pk2').textContent = '+' + del(13, p.n) + ' dB'; $('pk3').textContent = flagsOf(p).length;
}
let peekI = 0, peekTimer = null;
window.addEventListener("motionchange", cyclePeek);
function cyclePeek() { clearInterval(peekTimer); if (S().calm()) return; peekTimer = setInterval(() => { peekI = (peekI + 1) % P.length; peekRender(peekI); }, 3200); }
peekRender(0);
const peek = $('peek'), card = $('peekCard');
if ('IntersectionObserver' in window) new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) cyclePeek(); else clearInterval(peekTimer); }), { threshold: 0.3 }).observe(peek);
peek.addEventListener('pointermove', (e) => {
  if (S().calm() || e.pointerType === 'touch') return;
  const r = peek.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
  card.style.setProperty('--ry', ((x - 0.5) * 10).toFixed(2) + 'deg'); card.style.setProperty('--rx', ((0.5 - y) * 8).toFixed(2) + 'deg');
  card.style.setProperty('--gx', (x * 100).toFixed(1) + '%'); card.style.setProperty('--gy', (y * 100).toFixed(1) + '%');
});
peek.addEventListener('pointerleave', () => { card.style.setProperty('--rx', '0deg'); card.style.setProperty('--ry', '0deg'); });

/* ---------- Open and close: the window scales out of the element that opened it ---------- */
const ws = $('ws'), win = $('wsWin');
let opener = null, lastFocus = null;
function open(from) {
  opener = from; lastFocus = document.activeElement;
  const r = (from || peek).getBoundingClientRect(), vw = innerWidth, vh = innerHeight;
  win.style.setProperty('--ox', ((r.left + r.width / 2) / vw * 100).toFixed(1) + '%');
  win.style.setProperty('--oy', ((r.top + r.height / 2) / vh * 100).toFixed(1) + '%');
  ws.hidden = false; ws.classList.add('open');
  document.documentElement.style.overflow = 'hidden';
  requestAnimationFrame(() => requestAnimationFrame(() => ws.classList.add('show')));
  state.pi = peekI; renderAll();
  setTimeout(() => $$('.ws-pt')[state.pi]?.focus(), S().calm() ? 0 : 350);
}
function close() {
  ws.classList.remove('show'); stopPlay();
  const done = () => { ws.classList.remove('open'); ws.hidden = true; document.documentElement.style.overflow = ''; (lastFocus || peek).focus?.(); };
  S().calm() ? done() : setTimeout(done, 420);
}
peek.addEventListener('click', () => open(peek));
peek.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(peek); } });
$('openWs').addEventListener('click', (e) => open(e.currentTarget));
$$('[data-ws-close]', ws).forEach((b) => b.addEventListener('click', close));
ws.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { e.preventDefault(); close(); return; }
  if (e.key !== 'Tab') return;
  const f = $$('button,input,select,textarea,[tabindex]:not([tabindex="-1"])', win).filter((x) => !x.disabled && x.offsetParent !== null);
  if (!f.length) return;
  if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
  else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
});

/* ---------- Patients ---------- */
function renderPatients() {
  $('wsPts').replaceChildren(...P.map((p, i) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'ws-pt'; b.setAttribute('role', 'option');
    b.setAttribute('aria-current', String(i === state.pi)); b.setAttribute('aria-selected', String(i === state.pi));
    b.style.setProperty('--c1', p.c1); b.style.setProperty('--c2', p.c2);
    const em = document.createElement('em'), d = document.createElement('div'), s = document.createElement('strong'), sm = document.createElement('small');
    em.textContent = initials(p.name); s.textContent = p.name; sm.textContent = `${translate(COND[p.cond]?.name || p.cond)} · ${DATA.languages?.[p.lang]?.name || p.lang}`;
    d.append(s, sm); b.append(em, d);
    const n = flagsOf(p).length; if (n) { const f = document.createElement('span'); f.className = 'flag'; f.textContent = n; f.setAttribute('aria-label', n + ' to review'); b.append(f); }
    b.addEventListener('click', () => { state.pi = i; stopPlay(); renderAll(); });
    return b;
  }));
}
function renderHead() {
  const p = cur(), c = COND[p.cond];
  $('wsName').textContent = p.name;
  $('wsMeta').replaceChildren(Object.assign(document.createElement('span'), { className: 'ws-cond', textContent: c?.name || p.cond }), ` ${translate(c?.focus || '')} · ${DATA.languages?.[p.lang]?.name || ''} · ${translate('Last practice today')}`);
}

/* ---------- Tabs with a sliding indicator ---------- */
const tabs = $$('[role=tab]', $('wsTabs')), slide = $('wsTabs').querySelector('.slide');
function moveSlide() { const t = tabs.find((x) => x.dataset.tab === state.tab); if (!t) return; slide.style.setProperty('--tx', t.offsetLeft + 'px'); slide.style.setProperty('--tw', t.offsetWidth + 'px'); }
function setTab(name, focus) {
  state.tab = name;
  tabs.forEach((t) => { const on = t.dataset.tab === name; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; if (on && focus) t.focus(); });
  $$('.ws-panel', ws).forEach((p) => { const on = p.id === 'p-' + name; p.classList.toggle('on', on); p.hidden = !on; });
  moveSlide(); if (name !== 'review') stopPlay();
  if (name === 'overview') renderChart();
}
tabs.forEach((t, i) => {
  t.addEventListener('click', () => setTab(t.dataset.tab));
  t.addEventListener('keydown', (e) => { const k = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (k) { e.preventDefault(); setTab(tabs[(i + k + tabs.length) % tabs.length].dataset.tab, true); } });
});
addEventListener('resize', () => { if (ws.classList.contains('open')) moveSlide(); });

/* ---------- Overview: KPIs with count-up and an interactive chart ---------- */
function countUp(el, to, unit, dec = 0) {
  if (S().calm()) { el.textContent = to.toFixed(dec) + unit; return; }
  const t0 = performance.now(), dur = 700;
  const step = (t) => { const k = Math.max(0, Math.min(1, (t - t0) / dur)), e = 1 - Math.pow(1 - k, 3); el.textContent = (to * e).toFixed(dec) + unit; if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
function renderKpis() {
  const p = cur(), n = p.n, prac = 14, f = flagsOf(p).length;
  const items = p.cond === 'stuttering'
    ? [['Pace today', pace(13, n), ' wpm', 0, (pace(13, n) - pace(6, n)) + ' ' + translate('wpm')], ['Clarity today', rec(13, n), '%', 0, '+' + (rec(13, n) - rec(6, n)) + ' · ' + translate('This week')], ['Days practised', prac, ' / 14', 0, 'Practice logged'], ['To review', f, '', 0, f ? 'Awaiting review' : 'All clear']]
    : [['Clarity today', rec(13, n), '%', 0, '+' + (rec(13, n) - rec(6, n)) + ' · ' + translate('This week')], ['Above baseline', del(13, n), ' dB', 1, translate('Target') + ' ' + p.target + ' dB'], ['Days practised', prac, ' / 14', 0, 'Practice logged'], ['To review', f, '', 0, f ? 'Awaiting review' : 'All clear']];
  $('wsKpis').replaceChildren(...items.map(([label, v, unit, dec, note], i) => {
    const d = document.createElement('div'), s = document.createElement('small'), st = document.createElement('strong'), sp = document.createElement('span');
    d.className = 'ws-kpi'; s.textContent = label; sp.textContent = note; if (i === 3 && f) sp.className = 'warn';
    if (label === 'Above baseline' && v < p.target) sp.className = 'warn';
    d.append(s, st, sp); countUp(st, v, unit, dec); return d;
  }));
}
function renderMetricButtons() {
  const list = METRICS_FOR[cur().cond] || ['rec'];
  if (!list.includes(state.metric)) state.metric = list[0];
  $('wsMetric').replaceChildren(...list.map((m) => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = METRICS[m].label; b.setAttribute('aria-pressed', String(m === state.metric));
    b.addEventListener('click', () => { state.metric = m; renderMetricButtons(); renderChart(); }); return b;
  }));
}
const W = 640, H = 220, L = 40, R = 12, T = 14, B = 28;
function renderChart() {
  const p = cur(), M = METRICS[state.metric], v = (d) => M.val(d, p.n);
  const X = (d) => L + d * (W - L - R) / 13, Y = (x) => T + (1 - (x - M.lo) / (M.hi - M.lo)) * (H - T - B);
  $('wsChartTitle').textContent = translate('14-day trend') + ' · ' + translate(M.label); $('wsChartSub').textContent = M.sub;
  let s = `<defs><linearGradient id="wsFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${M.color}" stop-opacity=".35"/><stop offset="1" stop-color="${M.color}" stop-opacity="0"/></linearGradient></defs>`;
  [M.lo, (M.lo + M.hi) / 2, M.hi].forEach((t) => { s += `<line x1="${L}" x2="${W - R}" y1="${Y(t)}" y2="${Y(t)}" stroke="#d4dfe5"/><text x="${L - 8}" y="${Y(t) + 4}" text-anchor="end">${Math.round(t)}</text>`; });
  if (M.target) s += `<line x1="${L}" x2="${W - R}" y1="${Y(p.target)}" y2="${Y(p.target)}" stroke="#a06622" stroke-dasharray="5 5"/><text x="${W - R}" y="${Y(p.target) - 6}" text-anchor="end" style="fill:#a06622">Target ${p.target} dB</text>`;
  if (M.band) s += `<rect x="${L}" width="${W - L - R}" y="${Y(M.band[1])}" height="${Y(M.band[0]) - Y(M.band[1])}" fill="#4ade80" fill-opacity=".08"/><text x="${W - R}" y="${Y(M.band[1]) - 6}" text-anchor="end" style="fill:#4ade80">Calm range</text>`;
  const pts = [...Array(14).keys()].map((d) => X(d).toFixed(1) + ',' + Y(v(d)).toFixed(1));
  s += `<path class="area" d="M${X(0)},${H - B} L${pts.join(' L')} L${X(13)},${H - B}Z" fill="url(#wsFill)"/>`;
  s += `<polyline pathLength="1" class="ln" points="${pts.join(' ')}" stroke="${M.color}"/>`;
  [0, 4, 9, 13].forEach((d) => { s += `<text x="${X(d)}" y="${H - 8}" text-anchor="middle">${when(d)}</text>`; });
  for (let d = 0; d < 14; d++) {
    const f = FLAG_DAYS.includes(d) && !state.reviewed.has(p.id + d);
    s += `<circle class="pt" data-d="${d}" tabindex="0" role="img" cx="${X(d)}" cy="${Y(v(d))}" r="${f ? 6 : 4}" fill="${f ? '#a06622' : '#ffffff'}" stroke="${f ? '#061533' : M.color}" stroke-width="2.5" aria-label="${when(d)}: ${v(d)}${M.unit}${f ? ', flagged for review' : ''}"/>`;
  }
  const svg = $('wsSvg'); svg.innerHTML = s; svg.setAttribute('aria-label', `14-day ${M.label.toLowerCase()} for ${p.name}`);
  $$('.pt', svg).forEach((point) => {
    const day = Number(point.dataset.d);
    point.addEventListener('focus', () => tip(day));
    point.addEventListener('blur', hideTip);
    if (!FLAG_DAYS.includes(day) || state.reviewed.has(p.id + day)) return;
    point.setAttribute('role', 'button');
    const review = () => setTab('review', true);
    point.addEventListener('click', review);
    point.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        review();
      }
    });
  });
}
function tip(d) {
  const p = cur(), M = METRICS[state.metric];
  const box = $('wsChart').getBoundingClientRect();
  const point = $('wsSvg').querySelector('[data-d="' + d + '"]').getBoundingClientRect();
  const X = point.left + point.width / 2 - box.left, y = point.top + point.height / 2 - box.top;
  const t = $('wsTip'); t.textContent = `${when(d)} · ${M.val(d, p.n)}${M.unit}${FLAG_DAYS.includes(d) && !state.reviewed.has(p.id + d) ? ' · flagged' : ''}`;
  t.style.left = Math.max(t.offsetWidth/2, Math.min(box.width-t.offsetWidth/2, X)) + 'px'; t.style.top = y + 'px'; t.classList.add('on');
  const c = $('wsCross'); c.style.left = X + 'px'; c.classList.add('on');
}
function hideTip() { $('wsTip').classList.remove('on'); $('wsCross').classList.remove('on'); }
$('wsChart').addEventListener('pointermove', (e) => {
  const svg = $('wsSvg'), matrix = svg.getScreenCTM();
  if (!matrix) return;
  const x = new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse()).x;
  tip(Math.max(0, Math.min(13, Math.round((x - L) / ((W - L - R) / 13)))));
});
$('wsChart').addEventListener('pointerleave', hideTip);

/* ---------- Review queue: play (spoken preview of the target phrase), then mark reviewed ---------- */
let playing = null;
function stopPlay() { if (playing) { playing.classList.remove('playing'); playing.querySelector('.ws-play').innerHTML = PLAY; playing = null; } window.speechSynthesis?.cancel(); }
const PLAY = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 5v14l12-7z"/></svg>', STOP = '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>';
function renderQueue() {
  const p = cur(), pk = packOf(p), box = $('wsQueue'); box.replaceChildren();
  FLAG_DAYS.forEach((d, k) => {
    const done = state.reviewed.has(p.id + d), it = document.createElement('div'); it.className = 'ws-item' + (done ? ' done' : '');
    const play = document.createElement('button'); play.type = 'button'; play.className = 'ws-play'; play.innerHTML = PLAY; play.setAttribute('aria-label', 'Play the attempt from ' + when(d));
    const mid = document.createElement('div'), t = document.createElement('p'), sm = document.createElement('small'), bars = document.createElement('div');
    t.textContent = pk[k % Math.max(1, pk.length)] || ''; t.lang = p.lang;
    sm.textContent = `${when(d)} · ${rec(d, p.n)}% · ${translate('Flagged for review')}`;
    bars.className = 'ws-bars'; bars.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 28; i++) { const b = document.createElement('i'); b.style.setProperty('--h', (5 + Math.abs(Math.sin(i * 1.3 + d)) * 17).toFixed(0) + 'px'); b.style.setProperty('--k', i); bars.append(b); }
    mid.append(t, sm, bars);
    const mk = document.createElement('button'); mk.type = 'button'; mk.className = 'ws-mini' + (done ? ' ok' : ''); mk.textContent = done ? 'Reviewed ✓' : 'Mark reviewed';
    mk.setAttribute('aria-pressed', String(done));
    play.addEventListener('click', () => {
      if (playing === it) return stopPlay();
      stopPlay(); playing = it; it.classList.add('playing'); play.innerHTML = STOP;
      const end = () => { if (playing === it) stopPlay(); };
      if (window.speechSynthesis) { const u = new SpeechSynthesisUtterance(t.textContent); u.lang = p.lang; u.rate = 0.8; u.onend = u.onerror = end; window.speechSynthesis.speak(u); }
      setTimeout(end, 4200);
    });
    mk.addEventListener('click', () => {
      const key = p.id + d; state.reviewed.has(key) ? state.reviewed.delete(key) : state.reviewed.add(key);
      toast(state.reviewed.has(key) ? 'Marked as reviewed' : 'Moved back to the queue');
      renderQueue(); renderPatients(); renderKpis(); peekRender(state.pi);
    });
    it.append(play, mid, mk); box.append(it);
  });
  if (!flagsOf(p).length) { const e = document.createElement('p'); e.className = 'muted'; e.style.marginTop = '12px'; e.textContent = 'Nothing is waiting for review.'; box.append(e); }
}

/* ---------- Plan: condition, target and phrase pack ---------- */
function renderPlan() {
  const p = cur(), sel = $('wsCond');
  sel.replaceChildren(...(DATA.conditions || []).map((c) => Object.assign(document.createElement('option'), { value: c.id, textContent: `${translate(c.name)} · ${translate(c.focus)}`, selected: c.id === p.cond })));
  const loud = p.cond === 'parkinsons';
  $('wsTarget').value = p.target; $('wsTargetVal').textContent = p.target + ' dB';
  $('wsTarget').disabled = !loud; $('wsTargetLabel').textContent = loud ? 'Loudness target above baseline' : 'Loudness target (used only in Parkinson\'s plans)';
  $('wsPackSub').textContent = `${translate(COND[p.cond]?.name || '')} · ${DATA.languages?.[p.lang]?.name || p.lang}. ${translate('Five everyday phrases')}`;
  $('wsPhr').replaceChildren(...packOf(p).map((txt, i) => {
    const l = document.createElement('label'), b = document.createElement('b'), inp = document.createElement('input');
    b.textContent = i + 1; inp.value = txt; inp.lang = p.lang; inp.maxLength = 300; inp.setAttribute('aria-label', 'Phrase ' + (i + 1));
    l.append(b, inp); return l;
  }));
}
$('wsCond').addEventListener('change', (e) => { const p = cur(); p.cond = e.target.value; delete state.packs[p.id]; renderAll(); toast('Plan switched to ' + COND[p.cond].name); });
$('wsTarget').addEventListener('input', (e) => { cur().target = +e.target.value; $('wsTargetVal').textContent = e.target.value + ' dB'; });
$('wsSave').addEventListener('click', () => {
  const ins = $$('#wsPhr input'), empty = ins.find((i) => !i.value.trim());
  if (empty) { toast('Each phrase needs some text'); empty.focus(); return; }
  state.packs[cur().id] = ins.map((i) => i.value.trim()); renderKpis(); renderQueue(); toast(translate('Plan saved') + ' · ' + cur().name.split(' ')[0]);
});

/* ---------- Notes ---------- */
function renderNotes() { $('wsSent').replaceChildren(...(state.notes[cur().id] || []).map((t) => Object.assign(document.createElement('p'), { textContent: t }))); }
$('wsSend').addEventListener('click', () => {
  const v = $('wsNote').value.trim(); if (!v) { toast('Write a short note first'); $('wsNote').focus(); return; }
  (state.notes[cur().id] ||= []).unshift(v); $('wsNote').value = ''; renderNotes(); toast(translate('Note sent') + ' · ' + cur().name.split(' ')[0]);
});
$('wsHear').addEventListener('click', () => { const v = $('wsNote').value.trim(); if (!v) return toast('Write a short note first'); if (!S().speak(v, window.Interface.language)) toast('No voice for this language is installed on this device.'); });
$('wsInvite').addEventListener('click', () => {
  const code = Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[b % 32]).join('');
  toast(translate('Sample invite') + ' ' + code + ' · ' + translate('Preview only'));
});

function renderOverviewExtra() {
  const p = cur(), c = COND[p.cond] || {}, f = flagsOf(p).length;
  const pr = $('wsPlanRule'), ns = $('wsNextSummary');
  if (pr) pr.textContent = `${translate(c.name || p.cond)} (${translate(c.focus || '')}). ${translate('The plan sets the drills and how feedback is scored. It is not a diagnosis.')}`;
  if (ns) ns.textContent = `${f} · ${translate('To review')} · 14/14 · ${translate('Days practised')}`;
}
$('wsGoPlan')?.addEventListener('click', () => setTab('plan', true));
$('wsGoReview')?.addEventListener('click', () => setTab('review', true));
$('wsGoNotes')?.addEventListener('click', () => setTab('notes', true));

/* ---------- Toast and full render ---------- */
let tt = 0;
function toast(msg) { const t = $('wsToast'); t.textContent = msg; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 2400); }
function renderAll() { renderPatients(); renderHead(); renderKpis(); renderMetricButtons(); renderOverviewExtra(); renderQueue(); renderPlan(); renderNotes(); setTab(state.tab); }
ws.addEventListener('pointermove', (e) => {
  if (S().calm() || e.pointerType === 'touch') return;
  const c = e.target.closest?.('.ws-card, .ws-kpi, .btn, .ws-mini, .ws-play, .ws-x, .ws-pt, .ws-seg button, .ws-tabs button');
  if (!c) return;
  const r = c.getBoundingClientRect();
  c.style.setProperty('--wgx', (e.clientX - r.left) + 'px');
  c.style.setProperty('--wgy', (e.clientY - r.top) + 'px');
});
})();