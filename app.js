{
'use strict';
/* ================= helpers ================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const ic = (n, c = '') => (window.ICONS[n] || '').replace('<svg ', `<svg class="i ${c}" `);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fmt = n => Math.round(n).toLocaleString('en-US');
const W = 1440, H = 900;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ================= stage scale ================= */
const stage = $('#stage');
let S = 1, OX = 0, OY = 0;
function fit() {
  S = Math.min(innerWidth / W, innerHeight / H);
  stage.style.setProperty('--s', S);
  const r = stage.getBoundingClientRect();
  OX = r.left; OY = r.top;
  VW = Math.max(W, innerWidth / S);
  const cw = $('#carw'), cr = $('#car');
  if (cw) {
    cw.style.width = VW + 'px'; cw.style.left = (W - VW) / 2 + 'px';
    cr.style.perspective = (620 * VW / W).toFixed(0) + 'px'; cr.style.perspectiveOrigin = `${VW / 2}px 200px`;
    cr.style.setProperty('--cx', (VW / 2 - 75) + 'px');
  }
  // round blur mask: covers the window, centred on the composition
  VH = Math.max(H, innerHeight / S); const vg = $('#vig');
  if (vg) {
    Object.assign(vg.style, { left: (W - VW) / 2 + 'px', top: (H - VH) / 2 + 'px', width: VW + 'px', height: VH + 'px' });
    vg.style.setProperty('--dk', 'radial-gradient(ellipse 980px 640px at 50% 50%,transparent 78%,rgba(11,11,12,.7) 100%)');
  }
}
let VW = W, VH = H;
addEventListener('resize', () => { fit(); placeLight(); });
const toStage = (cx, cy) => ({ x: (cx - OX) / S, y: (cy - OY) / S });

/* ================= sound ================= */
const snd = {
  on: true, ctx: null,
  init() {
    if (!this.ctx) { try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { this.ctx = null; } }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  },
  tone(f1, f2, dur, g = .05, type = 'sine', delay = 0) {
    const c = this.ctx; if (!this.on || !c) return;
    const t = c.currentTime + delay, o = c.createOscillator(), v = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + .008); v.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(v).connect(c.destination); o.start(t); o.stop(t + dur + .03);
  },
  noise(dur, g, f1, f2) {
    const c = this.ctx; if (!this.on || !c) return;
    const len = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const s = c.createBufferSource(), bp = c.createBiquadFilter(), v = c.createGain(), t = c.currentTime;
    s.buffer = buf; bp.type = 'bandpass'; bp.Q.value = 1.2;
    bp.frequency.setValueAtTime(f1, t); bp.frequency.exponentialRampToValueAtTime(f2, t + dur);
    v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(.0001, t + dur);
    s.connect(bp).connect(v).connect(c.destination); s.start(t);
  },
  tap() { this.tone(1150, 760, .07, .04); },
  pick() { this.tone(660, 660, .06, .035); this.tone(990, 990, .1, .035, 'sine', .05); },
  whoosh(p) { this.noise(.3, .07 * clamp(p, .2, 1), 450, 2400); },
  knock(p) { this.tone(240, 130, .07, .045 * clamp(p, .15, 1), 'triangle'); },
  micOn() { this.tone(520, 880, .13, .05); },
  micOff() { this.tone(880, 520, .13, .045); },
  chime() { [659, 880, 1319].forEach((f, i) => this.tone(f, f * 1.001, .6, .03, 'sine', i * .09)); },
  ok() { this.tone(523, 523, .12, .04); this.tone(784, 784, .22, .04, 'sine', .08); }
};
addEventListener('pointerdown', () => snd.init(), true);

/* ================= data ================= */
const DEF_QUERY = 'Founders building AI support tools for online stores';
const EXAMPLES = ['Meet other founders', 'Learn from product leaders', 'Get go-to-market help', 'Raise seed funding', 'Find partners', 'Find a co-founder', 'Meet potential customers', 'Hire your first engineer', 'Find a mentor'];
const QS = [
  { k: 'Stage', icon: 'stage', q: 'What stage should their company be at?', chips: ['Pre-seed', 'Seed', 'Series A', 'Any stage'], voice: 'Seed or Series A' },
  { k: 'Based in', icon: 'location', q: 'Where should they be based?', chips: ['United States', 'Europe', 'Remote is fine', 'Anywhere'], voice: 'New York or Toronto' },
  { k: 'Show first', icon: 'sort', q: 'Who should we show first?', chips: ['Repeat founders', 'First-time founders', 'Technical founders', 'No preference'], voice: 'Founders who sold a company before' }
];
const MATCHES = [
  { n: 'Daniel Park', r: 'Founder, Replyly', w: 'Builds an AI agent that resolves order questions for Shopify stores', t: ['Seed', 'AI', 'Toronto'], img: 'p05' },
  { n: 'Lena Fischer', r: 'Co-founder, Cartwise', w: 'Launched AI support for 300 online stores this year', t: ['Series A', 'E-commerce', 'Berlin'], img: 'p02' },
  { n: 'Omar Haddad', r: 'Founder, Helpdock', w: 'Hiring a product lead for his support agent team', t: ['Pre-seed', 'AI', 'London'], img: 'p06' },
  { n: 'Mina Cho', r: 'Founder, Tidy Returns', w: 'Automates returns and refunds for mid-size online stores', t: ['Seed', 'Returns', 'Seoul'], img: 'p04' },
  { n: 'Kenji Watanabe', r: 'Co-founder, Shelfwise', w: 'Sold his first support startup and is building again', t: ['Seed', 'Repeat founder', 'Tokyo'], img: 'p09' },
  { n: 'Sara Lin', r: 'Founder, Orderbot', w: 'Runs a chat agent used by 1,200 Shopify merchants', t: ['Series A', 'AI', 'Singapore'], img: 'p08' }
];
const DEF_PROFILE = () => ({ name: 'Anna Kovalenko', url: 'linkedin.com/in/anna-kovalenko', img: 'p03', role: 'Head of Product at Stackline', before: 'Product Manager, Shopify', edu: 'University of Michigan, Computer Science', about: 'Builds AI support agents for online stores' });
const MATCH_MS = 22000;

const st = {};
function resetState() {
  Object.assign(st, {
    screen: null, email: '', query: '', answers: [null, null, null], editing: -1, qEdit: false, flash: null,
    prof: { tab: 'li', li: 'empty', liText: '', more: false, cands: [], cv: 'empty', file: null, cvErr: '', reading: -1, done: false, skipped: false, src: 'li', data: DEF_PROFILE() },
    match: { t0: 0, ready: false, count: 0 }, saved: new Set(), all: false
  });
}
resetState();

/* ================= portrait cards ================= */
const low = $('#low'), topL = $('#top');
// [id, inset top,right,bottom,left (%) , rotation, blur, opacity, radius]
const PD = [
  ['p01', [20.54, 67.97, 70.32, 26.32], 8, .5, .66, 16],
  ['p02', [1.55, 39.72, 87.77, 53.61], -11, 4.6, .55, 12],
  ['p03', [8.21, 13.95, 75.32, 75.75], 10, 6.5, .66, 19],
  ['p04', [38.01, 16.46, 52.45, 77.58], -8, .35, .78, 11],
  ['p05', [42.25, -4.64, 36.69, 91.48], 13, 19.75, .51, 24],
  ['p06', [68.89, 15.3, 14.58, 74.38], -9, .95, .71, 20],
  ['p07', [91.01, 33.06, -1.66, 60.28], 7, 16.55, .57, 13],
  ['p08', [82.01, 60.07, 5.12, 31.88], -10, 3.1, .61, 15],
  ['p09', [67.44, 81.06, 19.59, 10.83], 9, .35, .78, 15],
  ['p10', [29.8, 91.13, 50.69, -3.32], -12, 23, .52, 22],
  ['p11', [8.67, 81.86, 76.53, 8.89], -8, 1.15, .7, 18]
];
// cluster slots in cluster coordinates (cluster box sits at 368,40): x, y, size, rot, blur, opacity
const CX = 368, CY = 40, CC = { x: 352, y: 99.2 };
const SLOT = {
  p10: [75, 124.9, 60.8, 14, 4.4, .37], p02: [150, 31.8, 40.8, -10, 2.8, .42], p07: [577.9, 164.8, 49.6, 8, 3.4, .39],
  p05: [659.6, 45.2, 60.8, -13, 5, .35], p09: [188, 144.8, 38.4, 10, 1.52, .4], p01: [316, 22.4, 35.2, -7, 1.36, .38],
  p08: [308, 177.6, 40, -10, 1.28, .42], p04: [526.4, 95.2, 33.6, -9, 2.2, .28], p11: [260.8, 73.6, 54.4, 9, .4, .82],
  p06: [444, 146.4, 56, -8, .3, .86], p03: [404.8, 40.8, 49.6, 7, .52, .8]
};
// the three that stay when the profile is saved: they are the top matches
const TRIO = { p02: [290.4, 104, 68.8, 7, 0, .94], p05: [352, 94.4, 80, 0, 0, 1], p06: [413.6, 104, 68.8, -7, 0, .94] };

const cards = PD.map(([id, [t, r, b, l], rot, blur, op, rad], i) => {
  const bw = (100 - l - r) / 100 * W, bh = (100 - t - b) / 100 * H;
  const cx = l / 100 * W + bw / 2, cy = t / 100 * H + bh / 2, a = Math.abs(rot) * Math.PI / 180;
  const base = bw / (Math.cos(a) + Math.sin(a));
  const u = (cx - 720) / 720, v = (cy - 450) / 450;
  const el = document.createElement('div');
  el.className = 'pc';
  el.style.width = el.style.height = base.toFixed(1) + 'px';
  el.style.borderRadius = rad + 'px';
  el.innerHTML = `<img src="img/${id}.jpg" alt="" draggable="false">`;
  low.appendChild(el);
  const c = {
    id, el, base, fig: { rot, blur, op }, i,
    rho: Math.max(Math.hypot(u, v), .82), phi: Math.atan2(v, u),
    w: (.016 + ((i * 7) % 11) / 11 * .024) * (reduced ? .2 : 1),
    depth: blur > 10 ? 1 : blur > 3 ? .55 : .3,
    x: cx, y: cy, vx: 0, vy: 0, size: base, rot, blur, op: 0,
    tSize: base, tRot: rot, tBlur: blur, tOp: 0,
    mode: 'off', k: 12, lr: 3, wait: 0, dist: false, top: false, hv: 0, spin: 0, spinV: 0,
    f1: .5 + (i % 4) * .13, f2: .45 + (i % 3) * .17, p1: i * 1.7, p2: i * 2.3, amp: 2.5 + (i % 3) * 1.2,
    _op: -1, _b: -1, _v: null
  };
  el.addEventListener('pointerenter', () => { if (!drag) hover = c; });
  el.addEventListener('pointerleave', () => { if (hover === c && !drag) hover = null; });
  el.addEventListener('pointerdown', e => startDrag(c, e));
  return c;
});

let hover = null, drag = null, tO = 0, T = 0, ready = false, scene = 'none';
const mouse = { x: 720, y: 450, in: false };
addEventListener('pointermove', e => {
  const p = toStage(e.clientX, e.clientY);
  mouse.x = p.x; mouse.y = p.y; mouse.in = true;
  if (drag) moveDrag(e);
});
document.addEventListener('pointerleave', () => { mouse.in = false; });

function startDrag(c, e) {
  if (scene !== 'orbit' && scene !== 'cluster') return;
  e.preventDefault();
  const p = toStage(e.clientX, e.clientY);
  drag = { c, ox: c.x - p.x, oy: c.y - p.y, hist: [{ x: p.x, y: p.y, t: performance.now() }], moved: 0, sx: p.x, sy: p.y };
  c.dragging = true; c.dist = true; c.wait = 0;
  hover = c;
  c.el.style.zIndex = 60;
  try { c.el.setPointerCapture(e.pointerId); } catch (_) {}
}
function moveDrag(e) {
  const p = toStage(e.clientX, e.clientY), c = drag.c, now = performance.now();
  let nx = p.x + drag.ox, ny = p.y + drag.oy;
  if (c.mode === 'cluster') [nx, ny] = soft(nx, ny);
  const h = drag.hist[drag.hist.length - 1], dt = Math.max(1, now - h.t) / 1000;
  c.vx = (nx - c.x) / dt * .5 + c.vx * .5; c.vy = (ny - c.y) / dt * .5 + c.vy * .5;
  c.x = nx; c.y = ny;
  drag.moved = Math.max(drag.moved, Math.hypot(p.x - drag.sx, p.y - drag.sy));
  drag.hist.push({ x: p.x, y: p.y, t: now });
  while (drag.hist.length > 2 && now - drag.hist[0].t > 90) drag.hist.shift();
}
function endDrag() {
  if (!drag) return;
  const c = drag.c, h = drag.hist, a = h[0], b = h[h.length - 1], dt = Math.max(16, b.t - a.t) / 1000;
  let vx = (b.x - a.x) / dt, vy = (b.y - a.y) / dt;
  const sp = Math.hypot(vx, vy), cap = c.mode === 'cluster' ? 900 : 2800;
  if (sp > cap) { vx *= cap / sp; vy *= cap / sp; }
  if (performance.now() - b.t > 120) { vx *= .1; vy *= .1; }
  c.vx = vx; c.vy = vy; c.spinV = vx * .06;
  if (drag.moved < 4) { // a click: little bounce
    c.spinV = (Math.random() > .5 ? 1 : -1) * 260; c.vy = -160;
  }
  c.dragging = false; c.dist = true;
  c.el.style.zIndex = 40;
  setTimeout(() => { if (!c.dragging) c.el.style.zIndex = zFor(c); }, 2500);
  drag = null;
}
addEventListener('pointerup', endDrag);
addEventListener('pointercancel', endDrag);

function zFor(c) { return c.mode === 'cluster' ? (TRIO[c.id] && ready ? (c.id === 'p05' ? 32 : 30) : Math.round(c.tOp * 20)) : (c.fig.blur > 10 ? 6 : 3); }

// cluster boundary: an ellipse around the rings; past it movement slows down like a rubber band
const BX = 720, BY = 139, BRX = 330, BRY = 140;
const qOf = (x, y) => Math.hypot((x - BX) / BRX, (y - BY) / BRY);
function soft(x, y) {
  const q = qOf(x, y);
  if (q <= .82) return [x, y];
  const e = q - .82, q2 = .82 + .22 * (1 - 1 / (1 + e * 2.2));
  return [BX + (x - BX) * q2 / q, BY + (y - BY) * q2 / q];
}
let panelRect = null;
function readPanel() {
  const p = cur && $('.panel', cur);
  if (!p) { panelRect = null; return; }
  const r = p.getBoundingClientRect();
  panelRect = { l: (r.left - OX) / S, t: (r.top - OY) / S, r: (r.right - OX) / S, b: (r.bottom - OY) / S };
}

function target(c) {
  if (c.mode === 'orbit') {
    const a = c.phi + c.w * tO;
    let tx = 720 + Math.cos(a) * c.rho * 720, ty = 450 + Math.sin(a) * c.rho * 450;
    if (mouse.in) { tx -= (mouse.x - 720) * .035 * c.depth; ty -= (mouse.y - 450) * .035 * c.depth; }
    return [tx, ty];
  }
  const s = SLOT[c.id], t = TRIO[c.id];
  let x = s[0], y = s[1];
  if (ready) {
    if (t) { x = t[0]; y = t[1]; } else { x = s[0] + (CC.x - s[0]) * .42; y = s[1] + (CC.y - s[1]) * .42; }
  }
  const amp = ready && t ? 1.2 : c.amp;
  return [CX + x + Math.sin(T * c.f1 + c.p1) * amp, CY + y + Math.cos(T * c.f2 + c.p2) * amp];
}

function physics(dt) {
  for (const c of cards) {
    if (c.mode === 'off') continue;
    const [tx, ty] = target(c);
    c.tx = tx; c.ty = ty;
    if (c.wait > 0) { c.wait -= dt; continue; }
    const a = 1 - Math.exp(-dt * c.lr);
    c.size += (c.tSize - c.size) * a; c.op += (c.tOp - c.op) * a; c.blur += (c.tBlur - c.blur) * a; c.rot += (c.tRot - c.rot) * a;
    c.hv += ((hover === c ? 1 : 0) - c.hv) * (1 - Math.exp(-dt * 8));
    // spin spring
    c.spinV += (-60 * c.spin - 9 * c.spinV) * dt; c.spin += c.spinV * dt;
    if (c.mode === 'orbit' && c.tOp > 0) {
      // blur only right at the screen edges: ramps in as the card centre nears an edge
      const dx = VW / 2 - Math.abs(c.x - 720), dy = VH / 2 - Math.abs(c.y - 450), t = Math.min(dx, dy);
      const e = clamp((170 - t) / 190, 0, 1), sm = e * e * (3 - 2 * e);
      c.tBlur = 12 * sm; c.tOp = .92 - .24 * sm;
    }
    if (c.dragging) continue;
    const k = c.dist ? 5 : c.k, cd = c.dist ? 2.3 : 2 * Math.sqrt(k) * .92;
    let ax = k * (tx - c.x) - cd * c.vx, ay = k * (ty - c.y) - cd * c.vy;
    if (mouse.in && hover !== c && !drag && c.op > .05) {
      const dx = c.x - mouse.x, dy = c.y - mouse.y, d = Math.hypot(dx, dy);
      const R = c.mode === 'cluster' ? 120 : 170, f = c.mode === 'cluster' ? 760 : 330;
      if (d < R && d > .1) { const s = f * (1 - d / R) ** 2; ax += dx / d * s; ay += dy / d * s; }
    }
    c.vx += ax * dt; c.vy += ay * dt;
    if (c.mode === 'cluster') {
      const q = qOf(c.x, c.y);
      if (q > .7) { const f = Math.exp(-dt * 14 * (q - .7) / .3); c.vx *= f; c.vy *= f; }
    }
    c.x += c.vx * dt; c.y += c.vy * dt;
    if (c.mode === 'cluster' && qOf(c.x, c.y) > .82) [c.x, c.y] = soft(c.x, c.y);
  }
  // orbit cards keep their distance and flow around each other
  for (let i = 0; i < cards.length; i++) for (let j = i + 1; j < cards.length; j++) {
    const a = cards[i], b = cards[j];
    if (a.mode !== 'orbit' || b.mode !== 'orbit' || a.wait > 0 || b.wait > 0 || a.op < .05 || b.op < .05) continue;
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || .01, min = (a.size + b.size) * .56 + 14;
    if (d >= min) continue;
    const push = (min - d) * 70 * dt, nx = dx / d, ny = dy / d;
    if (!a.dragging) { a.vx -= nx * push; a.vy -= ny * push; }
    if (!b.dragging) { b.vx += nx * push; b.vy += ny * push; }
  }
  // collisions between moving cards
  for (let i = 0; i < cards.length; i++) for (let j = i + 1; j < cards.length; j++) {
    const a = cards[i], b = cards[j];
    if (a.mode === 'off' || b.mode === 'off' || a.op < .05 || b.op < .05) continue;
    if (!(a.dist || b.dist)) continue;
    const ra = a.size * .46, rb = b.size * .46, dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), min = ra + rb;
    if (d >= min || d < .01) continue;
    const nx = dx / d, ny = dy / d, ov = min - d;
    const ma = a.dragging ? Infinity : a.size * a.size, mb = b.dragging ? Infinity : b.size * b.size;
    if (a.dragging) { b.x += nx * ov; b.y += ny * ov; }
    else if (b.dragging) { a.x -= nx * ov; a.y -= ny * ov; }
    else { const wa = mb / (ma + mb); a.x -= nx * ov * wa; a.y -= ny * ov * wa; b.x += nx * ov * (1 - wa); b.y += ny * ov * (1 - wa); }
    const rv = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    if (rv < 0) {
      const e = .78;
      if (a.dragging) { const jj = -(1 + e) * rv; b.vx += jj * nx; b.vy += jj * ny; }
      else if (b.dragging) { const jj = -(1 + e) * rv; a.vx -= jj * nx; a.vy -= jj * ny; }
      else { const jj = -(1 + e) * rv / (1 / ma + 1 / mb); a.vx -= jj * nx / ma; a.vy -= jj * ny / ma; b.vx += jj * nx / mb; b.vy += jj * ny / mb; }
      const tang = (b.vx - a.vx) * -ny + (b.vy - a.vy) * nx;
      a.spinV -= tang * .08; b.spinV += tang * .08;
      a.dist = b.dist = true;
    }
  }
  // walls, panel, calm check
  for (const c of cards) {
    if (c.mode === 'off' || c.dragging || !c.dist) continue;
    const m = c.size * .25;
    if (c.mode === 'cluster') { if (Math.hypot(c.x - c.tx, c.y - c.ty) < 5 && Math.hypot(c.vx, c.vy) < 30) c.dist = false; continue; }
    if (c.x < -m) { c.x = -m; c.vx = Math.abs(c.vx) * .55; }
    if (c.x > W + m) { c.x = W + m; c.vx = -Math.abs(c.vx) * .55; }
    if (c.y < -m) { c.y = -m; c.vy = Math.abs(c.vy) * .55; }
    if (c.y > H + m) { c.y = H + m; c.vy = -Math.abs(c.vy) * .55; }
    if (Math.hypot(c.x - c.tx, c.y - c.ty) < 5 && Math.hypot(c.vx, c.vy) < 30) c.dist = false;
  }
}

function renderCards() {
  for (const c of cards) {
    if (c.mode === 'off') { if (c._v !== false) { c.el.style.visibility = 'hidden'; c._v = false; } continue; }
    const sc = Math.max(.01, c.size / c.base * (1 + .07 * c.hv));
    const op = Math.min(1, c.op + .3 * c.hv * (c.op > .05 ? 1 : 0));
    const blur = Math.max(0, c.blur * (1 - c.hv)) / sc;
    c.el.style.transform = `translate3d(${(c.x - c.base / 2).toFixed(2)}px,${(c.y - c.base / 2).toFixed(2)}px,0) rotate(${(c.rot + c.spin).toFixed(2)}deg) scale(${sc.toFixed(4)})`;
    if (Math.abs(op - c._op) > .004) { c.el.style.opacity = op.toFixed(3); c._op = op; }
    const bq = Math.round(blur * 2) / 2;
    if (bq !== c._b) { c.el.style.filter = bq > .1 ? `blur(${bq}px)` : 'none'; c._b = bq; }
    const vis = op > .006;
    if (vis !== c._v) { c.el.style.visibility = vis ? 'visible' : 'hidden'; c._v = vis; }
    c.el.style.pointerEvents = op > .1 ? 'auto' : 'none';
  }
}

/* ---- scene changes ---- */
let kTimer = 0;
function orbitEnter() {
  const order = [...cards].sort((a, b) => a.phi - b.phi);
  cards.forEach(c => {
    c.mode = 'orbit'; c.x = 720 + (Math.random() - .5) * 40; c.y = 440 + (Math.random() - .5) * 40; c.vx = c.vy = 0;
    c.size = c.base * .3; c.op = 0; c.blur = c.fig.blur + 6; c.spin = 0; c.spinV = 0;
    c.tSize = c.base; c.tOp = .88; c.tBlur = 0; c.tRot = c.fig.rot; c.rot = c.fig.rot;
    c.k = 6; c.lr = 2.6; c.wait = .4 + order.indexOf(c) * .055; c.dist = false;
    c.el.style.zIndex = zFor(c);
  });
  clearTimeout(kTimer);
  kTimer = setTimeout(() => cards.forEach(c => { if (c.mode === 'orbit') c.k = 12; }), 2800);
}
function cardsFade() { cards.forEach(c => { c.tOp = 0; c.lr = 5; c.wait = 0; c.tSize = c.size * .92; }); }
function cardsOff() { cards.forEach(c => { c.mode = 'off'; c.op = 0; c.tOp = 0; }); }
function clusterEnter(fromOrbit) {
  const sorted = [...cards].sort((a, b) => Math.hypot(a.x - 720, a.y - 140) - Math.hypot(b.x - 720, b.y - 140));
  sorted.forEach((c, i) => {
    const s = SLOT[c.id];
    if (!fromOrbit || c.mode !== 'orbit' || c.op < .05) {
      c.x = CX + s[0]; c.y = CY + s[1] + 24; c.vx = c.vy = 0; c.size = s[2] * .6; c.op = 0; c.blur = s[4] + 4; c.rot = s[3];
    }
    c.mode = 'cluster'; c.wait = fromOrbit ? i * .045 : .2 + i * .04;
    c.tSize = s[2]; c.tRot = s[3]; c.tBlur = s[4]; c.tOp = s[5];
    c.k = 8.5; c.lr = 2.3; c.dist = false;
    c.el.style.zIndex = zFor(c);
  });
  clearTimeout(kTimer);
  kTimer = setTimeout(() => cards.forEach(c => { if (c.mode === 'cluster') c.k = 26; }), 2400);
  clOn(true, fromOrbit ? 650 : 200);
}
function setReady(v, instant) {
  if (ready === v && !instant) return;
  ready = v;
  let n = 0;
  cards.forEach(c => {
    if (c.mode !== 'cluster') return;
    const s = SLOT[c.id], t = TRIO[c.id];
    if (v && t) { c.tSize = t[2]; c.tRot = t[3]; c.tBlur = 0; c.tOp = t[5]; c.wait = instant ? 0 : .3 + (c.id === 'p05' ? .12 : 0); }
    else if (v) { c.tSize = 20; c.tBlur = 5; c.tOp = 0; c.tRot = s[3] * .5; c.wait = instant ? 0 : (n++) * .035; }
    else { c.tSize = s[2]; c.tRot = s[3]; c.tBlur = s[4]; c.tOp = s[5]; c.wait = 0; }
    c.k = 10; c.lr = v ? 2.4 : 2.8;
    if (instant) { c.size = c.tSize; c.op = c.tOp; c.blur = c.tBlur; c.rot = c.tRot; const [x, y] = target(c); c.x = x; c.y = y; }
    c.el.style.zIndex = zFor(c);
  });
  clearTimeout(kTimer);
  kTimer = setTimeout(() => cards.forEach(c => { if (c.mode === 'cluster') c.k = 26; }), 1800);
  $('#cl').classList.toggle('ready', v);
}

/* ---- rings + glow ---- */
const RS = [80.8, 123.2, 166.4, 214.4, 267.2, 324.8], RR = [75.2, 111.2, 156, 205.6, 261.6, 324], RA = [.26, .21, .16, .12, .09, .07];
$('#rings').innerHTML = RS.map((r, i) => `<g style="--sp:${90 + i * 28}s;animation-direction:${i % 2 ? 'reverse' : 'normal'}"><circle r="${r}" stroke-opacity="${RA[i]}" stroke-width="${i < 2 ? 1 : .9}" style="--d:${(i * .09).toFixed(2)}s;--rs:${(RR[i] / r).toFixed(4)}"/></g>`).join('');
let clT = 0;
function clOn(on, delay = 0) {
  clearTimeout(clT);
  const el = $('#cl');
  if (!on) { el.classList.remove('on', 'ready'); return; }
  clT = setTimeout(() => el.classList.add('on'), delay);
}

/* ================= carousel (a drum: photos sit on a cylinder, equal gaps along the arc) ================= */
const car = { el: $('#car'), wrap: $('#carw'), items: [], off: 0, on: false };
const CW = 150, GAP = 12, PITCH = CW + GAP, N = 28, LOOP = PITCH * N;
for (let k = 0; k < N; k++) {
  const d = document.createElement('div');
  d.className = 'ph';
  d.innerHTML = `<img src="img/ev${k % 8 + 1}.jpg" alt="" draggable="false"><b></b>`;
  car.el.appendChild(d);
  car.items.push({ el: d, sh: d.lastChild });
}
function carousel(dt) {
  if (!car.on && !car.wrap.classList.contains('on')) return;
  car.off += 26 * dt;
  const RAD = 640 * VW / W;
  car.items.forEach((it, i) => {
    const u = (((i * PITCH + car.off) % LOOP) + LOOP) % LOOP - LOOP / 2;
    const th = u / RAD, a = Math.abs(th);
    if (a > 1.05) { if (it.v !== false) { it.el.style.opacity = '0'; it.v = false; } return; }
    if (it.v !== true) { it.el.style.opacity = '1'; it.v = true; }
    it.el.style.transform = `translateZ(${RAD}px) rotateY(${(-th).toFixed(4)}rad) translateZ(${-RAD}px)`;
    it.sh.style.opacity = clamp((a - .4) * 1.6, 0, .88).toFixed(3);
    const e = clamp((a - .5) / .5, 0, 1), bl = Math.round(e ** 1.4 * 14);
    if (bl !== it.bl) { it.el.style.filter = bl ? `blur(${bl}px)` : 'none'; it.bl = bl; }
    it.el.style.zIndex = Math.round(a * 100);
  });
}

fit();

/* ================= lighting ================= */
function placeLight() {
  if (!cur) return;
  const t = $('.panel,.ovw', cur);
  const L = $('#light');
  if (!t) { L.classList.add('off'); return; }
  L.classList.remove('off');
  const r = t.getBoundingClientRect();
  L.style.setProperty('--ly', ((r.top + r.height / 2 - OY) / S + 10).toFixed(1) + 'px');
  L.classList.toggle('dim', st.screen === 'overview');
}

/* ================= loop ================= */
let last = performance.now(), fr = 0;
function loop(now) {
  let dt = Math.min(.05, (now - last) / 1000); last = now;
  T += dt; tO += dt;
  if (++fr % 6 === 0) readPanel();
  const sub = 2;
  for (let i = 0; i < sub; i++) physics(dt / sub);
  renderCards();
  carousel(dt);
  matchTick(now);
  requestAnimationFrame(loop);
}

/* ================= stepper ================= */
const stp = $('#stp'), steps = $$('.step', stp), thumb = $('.th', stp);
function setStepper(n) {
  stp.classList.toggle('hide', n < 0);
  if (n < 0) return;
  steps.forEach((s, i) => {
    s.classList.toggle('on', i === n); s.classList.toggle('done', i < n);
    $('.mk', s).innerHTML = i < n ? ic('check-s') : String(i + 1);
  });
  const s = steps[n];
  thumb.style.width = s.offsetWidth + 'px';
  thumb.style.transform = `translateX(${s.offsetLeft}px)`;
}

/* ================= overlay: toasts + mail ================= */
const ov = $('#ov');
function stackOverlay() { let y = 20; $$('.toast,.mail', ov).forEach(t => { t.style.top = y + 'px'; y += t.offsetHeight + 10; }); }
function toast(msg) {
  const t = document.createElement('div');
  t.className = 'toast';
  t.innerHTML = `<span class="tk">${ic('check-w')}</span>${esc(msg)}`;
  ov.appendChild(t); stackOverlay();
  requestAnimationFrame(() => requestAnimationFrame(() => t.classList.add('in')));
  setTimeout(() => { t.classList.remove('in'); setTimeout(() => { t.remove(); stackOverlay(); }, 450); }, 2600);
}
let mailT = 0;
function showMail(delay = 0) {
  clearTimeout(mailT);
  mailT = setTimeout(() => {
    if (st.screen !== 'inbox' || $('.mail', ov)) return;
    const m = document.createElement('div');
    m.className = 'mail';
    m.innerHTML = `<img src="img/logo.svg" alt=""><div class="mt"><small>New email · now</small><b>Your Articuler sign-in link</b><span>Sent to ${esc(st.email || 'anna@stackline.com')}</span></div><button class="btn pri sm" data-a="openlink">Open link</button>`;
    ov.appendChild(m); stackOverlay();
    snd.tone(880, 880, .12, .03); snd.tone(1175, 1175, .18, .03, 'sine', .1);
    requestAnimationFrame(() => requestAnimationFrame(() => m.classList.add('in')));
  }, delay);
}
function hideMail() { $$('.mail', ov).forEach(m => { m.classList.remove('in'); setTimeout(() => m.remove(), 400); }); }

/* ================= voice (simulated) ================= */
let rec = null;
function micToggle(box, input, text) {
  if (rec && rec.box === box) { stopRec(); return; }
  if (rec) stopRec();
  rec = { box, input, timers: [] };
  box.classList.add('rec');
  $('.mic', box).classList.add('on');
  input.value = ''; input.dispatchEvent(new Event('input', { bubbles: true }));
  const words = text.split(' ');
  words.forEach((w, i) => rec.timers.push(setTimeout(() => {
    input.value += (i ? ' ' : '') + w;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, 1100 + i * 190)));
  rec.timers.push(setTimeout(stopRec, 1100 + words.length * 190 + 650));
}
function stopRec() {
  if (!rec) return;
  rec.timers.forEach(clearTimeout);
  rec.box.classList.remove('rec');
  const m = $('.mic', rec.box); if (m) m.classList.remove('on');
  const inp = rec.input; rec = null;
  inp.focus();
}
const waveHTML = n => `<span class="wave">${Array.from({ length: n }, (_, i) => `<i style="--d:${(-(i * 137 % 90) / 100).toFixed(2)}s;--h:${(.35 + ((i * 53) % 65) / 100).toFixed(2)}"></i>`).join('')}</span>`;
const cmpHTML = (ph, id, val = '') => `<div class="cmp" data-cmp="${id}">${ic('sparkle')}<input id="${id}" placeholder="${esc(ph)}" value="${esc(val)}" autocomplete="off"><span class="listen">${waveHTML(14)}Listening</span><button class="ib mic" data-a="mic" data-q="1" type="button" aria-label="Voice input">${ic('mic')}</button><button class="ib send" data-a="csend" type="button" aria-label="Send" ${val ? '' : 'disabled'}>${ic('send')}</button></div>`;

/* ================= screens ================= */
const ui = $('#ui');
let cur = null;
const SCENE = { signup: 'orbit', inbox: 'orbit', overview: 'car', prompt: 'orbit', refine: 'orbit', profile: 'cluster', saved: 'cluster', matches: 'none' };
const STEP = { signup: -1, inbox: -1, overview: -1, prompt: 0, refine: 1, profile: 2, saved: -1, matches: -1 };
const MORPH = new Set(['signup>inbox', 'inbox>signup', 'prompt>refine', 'refine>prompt', 'profile>saved', 'saved>profile']);
const backBtn = a => `<button class="back" data-a="${a}" type="button" aria-label="Back">${ic('back')}</button>`;

const SCR = {
  signup: {
    cls: 'center',
    html: () => `<div class="panel">
      <div class="hd"><h1>Find the people who can <em>move your work forward</em></h1><p>Sign up in seconds. Your first search is free.</p></div>
      <div class="col"><button class="btn sec w" data-a="social" type="button"><img src="img/i/linkedin.svg" alt=""><span>Continue with LinkedIn</span></button>
      <button class="btn sec w" data-a="social" type="button"><img src="img/i/google.svg" alt=""><span>Continue with Google</span></button></div>
      <div class="divider"><span></span>or<span></span></div>
      <div class="col g16"><label class="fld"><span class="lbl">Work email</span><span class="inp" id="emailBox"><input id="email" type="email" placeholder="anna@stackline.com" autocomplete="email" value="${esc(st.email)}"></span></label>
      <p class="err" id="emailErr" hidden>Enter a valid work email, like anna@stackline.com</p>
      <button class="btn pri w" data-a="email" type="button"><span>Continue with email</span>${ic('arrow')}</button></div>
      <p class="legal">By continuing, you agree to our <a>Terms</a> and <a>Privacy Policy</a>.</p></div>`
  },
  inbox: {
    cls: 'center',
    html: () => `<div class="panel">
      <div class="hd"><h1>Check your inbox</h1><p>We sent a sign-in link to <b class="acc">${esc(st.email || 'anna@stackline.com')}</b>. Open it to continue.</p></div>
      <button class="btn sec w" data-a="openmail" type="button">Check your inbox</button>
      <div class="fine"><p>Didn't get it? <span id="rs"></span></p><button class="u" data-a="diff" type="button">Use a different email</button></div></div>`,
    after: () => { startResend(); showMail(1800); }
  },
  overview: {
    cls: 'top', pt: 476,
    html: () => `<div class="ovw">
      <div class="hd"><h1>Find the <em>right matches</em></h1><p>Here's who you can meet. Next, tell us who you need.</p></div>
      <div class="goals">
        ${[['g-capital', 'Raise capital', 'Angels and funds who back your stage and space.'], ['g-partner', 'Find a partner', 'Builders who want to start something with you.'], ['g-job', 'Find a job', 'People who can guide you or grow with you.']]
          .map(([i, t, d]) => `<div class="goal"><span class="tile">${ic(i)}</span><b>${t}</b><p>${d}</p></div>`).join('')}
      </div>
      <button class="btn pri" data-a="start" type="button"><span>Search your first match</span>${ic('arrow')}</button></div>`
  },
  prompt: {
    cls: 'top', pt: 116,
    html: () => `<div class="stack">${backBtn('toOverview')}<div class="panel">
      <div class="hd"><h1>Who are you <em>looking for?</em></h1><p>Describe them in your own words.</p></div>
      ${promptBox()}</div></div>`,
    after: root => { const t = $('#q', root); if (t) { autoGrow(t); setTimeout(() => t.focus({ preventScroll: true }), 450); } }
  },
  refine: {
    cls: 'top', pt: 116,
    html: () => `<div class="stack">${backBtn('toPrompt')}<div class="panel">
      <div class="hd"><h1>Refine your <em>matches</em></h1><p>Three quick questions. Skip any you like.</p></div>
      <div class="pb col g16" id="rb">${refineBody()}</div>
      <div class="foot"><button class="btn pri" data-a="find" type="button"><span>Find my matches</span>${ic('arrow')}</button></div></div></div>`
  },
  profile: {
    cls: 'top', pt: 252,
    html: () => `<div class="stack"><div class="panel g24">
      <div class="hd pb25"><h1>Add your <em>profile</em></h1><p>So your matches fit you better.</p></div>
      <div class="col g16" id="pb">${profBody()}</div></div>${bannerHTML()}</div>`,
    after: root => { const i = $('#li', root); if (i && st.prof.li === 'empty') setTimeout(() => i.focus({ preventScroll: true }), 700); }
  },
  saved: {
    cls: 'top', pt: 252,
    html: () => `<div class="stack"><div class="panel">${savedBody()}</div>${bannerHTML()}</div>`,
    after: () => {}
  },
  matches: { cls: 'full', html: () => matchesHTML() }
};

function promptBox() {
  const has = st.query.trim().length > 0;
  return `<div class="pbox"><div class="ta" data-cmp="q"><textarea id="q" rows="2" placeholder="e.g. “Founders building AI tools for online stores in Europe”">${esc(st.query)}</textarea>
    <span class="listen">${waveHTML(18)}Listening</span>
    <div class="acts"><button class="ib mic" data-a="mic" data-q="1" type="button" aria-label="Voice input">${ic('mic')}</button><button class="ib send" data-a="qsend" type="button" aria-label="Send" ${has ? '' : 'disabled'}>${ic('send')}</button></div></div>
    <div class="col ex" id="ex" ${has ? 'hidden' : ''}><p class="over">OR START FROM AN EXAMPLE</p><div class="chips">${EXAMPLES.map(e => `<button class="chip" data-a="ex" type="button">${e}</button>`).join('')}</div></div></div>`;
}

function refineBody() {
  let h = '<div class="rows">';
  h += st.qEdit
    ? `<div class="row qy ed"><span class="k">Looking for</span><input id="qe" value="${esc(st.query)}" autocomplete="off"><button class="btn pri sm" data-a="qsave" type="button">Save</button></div>`
    : `<div class="row qy"><span class="k">Looking for</span><span class="v">${esc(st.query)}</span><button class="ib" data-a="qedit" type="button" aria-label="Edit">${ic('pencil')}</button></div>`;
  QS.forEach((q, i) => {
    const a = st.answers[i], f = st.flash === 'r' + i ? ' fadein' : '';
    if (st.editing === i) h += qCard(i, true);
    else if (a && a.skipped) h += `<div class="row sk${f}">${ic(q.icon)}<span class="k">${q.k}</span><span class="v">Skipped</span><button class="ib" data-a="edit" data-i="${i}" type="button" aria-label="Edit">${ic('pencil')}</button></div>`;
    else if (a) h += `<div class="row${f}">${ic(q.icon)}<span class="k">${q.k}</span><span class="v">${esc(a.v)}</span><button class="ib" data-a="edit" data-i="${i}" type="button" aria-label="Edit">${ic('pencil')}</button></div>`;
  });
  h += '</div>';
  if (st.editing < 0) {
    const next = st.answers.findIndex(a => !a);
    h += next >= 0 ? qCard(next, false) : `<div class="q done fadein"><div class="qrow">${ic('check')}<b>You're all set</b></div><p>Change any answer with its pencil.</p></div>`;
  }
  return h;
}
function qCard(i, edit) {
  const q = QS[i], a = st.answers[i];
  return `<div class="q fadein" data-qi="${i}"><div class="qrow">${ic(q.icon)}<b>${q.q}</b><button class="lnk" data-a="skip" data-i="${i}" type="button">${edit ? 'Skip' : 'Skip'}</button></div>
    <div class="chips">${q.chips.map(c => `<button class="chip${a && a.v === c ? ' sel' : ''}" data-a="ans" data-i="${i}" data-v="${esc(c)}" type="button">${c}</button>`).join('')}</div>
    ${cmpHTML('Or type your own answer', 'c' + i, a && !a.skipped && !q.chips.includes(a.v) ? a.v : '')}</div>`;
}

function profBody() {
  const p = st.prof;
  const showSkip = (p.tab === 'li' && (p.li === 'empty')) || (p.tab === 'cv' && p.cv === 'empty');
  let h = showSkip ? `<div class="nav"><button class="lnk" data-a="skipprof" type="button">Skip for now</button></div>` : '';
  const lock = p.li === 'reading' || p.cv === 'reading' || p.li === 'searching';
  h += `<div class="tabs${p.tab === 'cv' ? ' cv' : ''}${lock ? ' lock' : ''}"><span class="th"></span>
    <button class="tab${p.tab === 'li' ? ' on' : ''}" data-a="tab" data-t="li" type="button"><img src="img/i/linkedin.svg" alt="">LinkedIn</button>
    <button class="tab${p.tab === 'cv' ? ' on' : ''}" data-a="tab" data-t="cv" type="button">${ic('file')}CV</button></div>`;
  h += `<div class="pbody">${p.tab === 'li' ? liBody() : cvBody()}</div>`;
  return h;
}
const CHECK = ['Name, role and company', 'Work experience', 'Education', 'About you'];
const checklist = () => `<div class="check fadein">${CHECK.map((c, i) => `<div class="ci${i < st.prof.reading ? ' done' : i === st.prof.reading ? ' load' : ''}"><span class="st">${ic('check-w')}</span>${c}</div>`).join('')}</div>`;
function liBody() {
  const p = st.prof;
  if (p.li === 'reading') return checklist();
  const inp = `<span class="inp${p.liText ? ' has' : ''}" id="liBox"><input id="li" placeholder="Paste your LinkedIn link, or type your name and company" value="${esc(p.liText)}" autocomplete="off" ${p.li === 'searching' ? 'readonly' : ''}><button class="go" data-a="lifind" type="button" aria-label="Find me">${ic('arrow')}</button></span>`;
  if (p.li === 'searching') return inp + `<div class="hint fadein">${ic('spinner-s', 'spin')}Looking for you on LinkedIn</div>`;
  if (p.li === 'cands') {
    const list = p.cands.slice(0, p.more ? 3 : 2);
    return inp + list.map((c, i) => `<div class="cand fadein" style="animation-delay:${i * .07}s"><img class="av" src="img/${c.img}.jpg" alt=""><div class="inf"><b>${esc(c.name)}</b><span>${esc(c.role)}</span><a>${esc(c.url)}${ic('external')}</a></div><button class="btn sec sm" data-a="me" data-i="${i}" type="button">That's me</button></div>`).join('')
      + `<div class="more">${p.more ? '<span></span>' : `<button class="lnk" data-a="more" type="button">Show 1 more</button>`}<button class="lnk a" data-a="notme" type="button">None of these is me</button></div>`;
  }
  if (p.li === 'none') return inp + `<div class="hint note fadein">We couldn't find you. Paste your LinkedIn link, or&nbsp;<button class="lnk a" data-a="tab" data-t="cv" type="button" style="height:auto">upload your CV</button></div>`;
  return inp;
}
function cvBody() {
  const p = st.prof;
  if (p.cv === 'reading') return checklist();
  if (p.cv === 'sel') return `<div class="file fadein"><span class="tile">${ic('file')}</span><div class="inf"><b>${esc(p.file.name)}</b><span>PDF, ${esc(p.file.size)}</span></div><button class="ib" data-a="rmfile" type="button" aria-label="Remove">${ic('close')}</button></div>
    <div class="right"><button class="btn pri" data-a="readcv" type="button"><span>Read my CV</span>${ic('arrow')}</button></div>`;
  return `<div class="drop" data-a="pick" id="drop"><span class="tile">${ic('upload')}</span><p><b>Upload your CV</b> or drag it here</p><small>PDF file, max size 15MB</small></div>${p.cvErr ? `<p class="err fadein" style="margin:0">${esc(p.cvErr)}</p>` : ''}`;
}

function savedBody() {
  const p = st.prof, d = p.data;
  if (p.skipped && !p.done) return `<div class="hd"><h1>You can add it <em>later</em></h1><p>Your matches are almost ready.</p></div>
    <div class="later fadein"><p>Add your LinkedIn or CV any time to get sharper matches.</p><button class="btn sec sm" data-a="addprof" type="button">Add profile</button></div>`;
  const rows = [['role', 'Role'], ['before', 'Before'], ['edu', 'Education'], ['about', 'About']];
  return `<div class="hd"><h1>Your profile is <em>saved</em></h1><p>We'll use it to sharpen your matches.</p></div>
    <div class="ticket fadein"><div class="tk-top"><img class="av" src="img/${d.img}.jpg" alt=""><div class="nm"><b>${esc(d.name)}</b><span>${esc(p.src === 'cv' ? 'From ' + (p.file ? p.file.name : 'your CV') : d.url)}</span></div><button class="lnk" data-a="change" type="button">Change</button></div>
    <span class="perf"></span><span class="notch l"></span><span class="notch r"></span>
    <div class="tk-info">${rows.map(([k, l]) => `<div class="dr" data-k="${k}"><span>${l}</span><b>${esc(d[k])}</b><button class="ib" data-a="edrow" data-k="${k}" type="button" aria-label="Edit ${l}">${ic('pencil')}</button></div>`).join('')}</div></div>`;
}

function bannerInner() {
  const m = st.match;
  return m.ready
    ? `<span class="avs">${MATCHES.slice(0, 3).map((x, i) => `<img src="img/${x.img}.jpg" alt="" style="animation-delay:${i * .08}s">`).join('')}<span style="animation-delay:.24s">+3</span></span><span class="bt"><b>Your matches are ready</b><span>6 founders fit your search</span></span><button class="btn inv" data-a="view" type="button"><span>View matches</span>${ic('arrow')}</button>`
    : `<span class="stile">${ic('spinner', 'spin')}</span><span class="bt"><b>Finding your matches</b><span id="bnc">${fmt(m.count)} of 4,800 profiles checked</span></span><button class="btn inv" disabled type="button"><span>View matches</span>${ic('arrow')}</button>`;
}
const bannerHTML = () => `<div class="banner${st.match.ready ? ' ready' : ''}" id="banner">${bannerInner()}</div>`;

function matchesHTML() {
  const p = st.prof, list = MATCHES.slice(0, st.all ? 6 : 3);
  const nav = [['n-home', 'Home'], ['n-global', 'Global'], ['n-directory', 'Directory'], ['n-event', 'Event'], ['n-contact', 'Contact'], ['n-request', 'Request'], ['n-tracking', 'Tracking'], ['n-cli', 'CLI']];
  const prog = p.done ? ['Your profile: 3 of 5 sections', 'Add your goal and a short intro to get sharper matches next time.'] : ['Your profile: 0 of 5 sections', 'Add your LinkedIn or CV to get sharper matches next time.'];
  return `<aside class="side"><div class="logo"><img src="img/logo.svg" alt=""><span>articuler.ai</span></div>
    <nav class="navl">${nav.map(([i, n]) => `<button class="ni${n === 'Global' ? ' on' : ''}" data-a="nav" type="button">${ic(i)}${n}</button>`).join('')}</nav>
    <div class="cred"><div class="r1"><span>${ic('sparkle')}Credits</span><b>50</b></div><p>Enough for 2 searches</p><button class="lnk a" data-a="nav" type="button">Wallet</button></div>
    <div class="user"><img src="img/${p.data.img}.jpg" alt=""><div><b>${esc(p.data.name)}</b><span>Explorer plan</span></div>${ic('chevrons')}</div></aside>
    <section class="main"><div class="deco"><div class="dots2"></div><img src="img/i/rings.svg" alt=""><div class="soft"></div></div>
    <div class="intro"><span class="pill">${ic('check-pill')}Your first search is complete</span><h1><em>6 founders</em> worth contacting</h1>
    <div class="sum"><span>${esc(st.query || DEF_QUERY)}</span><button class="lnk a" data-a="chs" type="button">Change search</button></div></div>
    <div class="glass prog"><div><b>${prog[0]}</b><span>${prog[1]}</span></div><button class="btn sec sm" data-a="finish" type="button">Finish profile</button></div>
    <div class="mgrid" id="mg">${list.map((m, i) => matchCard(m, i)).join('')}</div>
    <button class="lnk a" data-a="all" type="button" style="align-self:flex-start">${st.all ? 'Show fewer' : 'See all 6 matches'}</button>
    <div class="next"><b>Search for anyone next</b>${cmpHTML('Describe who you want to meet', 'nx')}</div></section>`;
}
function matchCard(m, i) {
  const s = st.saved.has(m.n);
  return `<article class="glass mc" style="--d:${(i % 3) * .06}s"><div class="who"><img class="av" src="img/${m.img}.jpg" alt=""><div><b>${m.n}</b><span>${m.r}</span></div></div>
    <div class="why"><small>WHY YOU SHOULD MEET</small><p>${m.w}</p></div><div class="tags">${m.t.map(t => `<span>${t}</span>`).join('')}</div>
    <div><button class="btn sec sm${s ? ' saved' : ''}" data-a="save" data-i="${MATCHES.indexOf(m)}" type="button">${s ? ic('check-pill') + 'Saved' : 'Save contact'}</button></div></article>`;
}

/* ---- navigation ---- */
function animH(el, mutate, dur = 460) {
  const h0 = el.offsetHeight;
  el.style.transition = ''; el.style.height = '';
  mutate();
  const h1 = el.offsetHeight;
  if (Math.abs(h1 - h0) < 1) return;
  el.style.height = h0 + 'px'; el.style.overflow = 'hidden';
  void el.offsetHeight;
  el.style.transition = `height ${dur}ms cubic-bezier(.2,.8,.2,1)`;
  el.style.height = h1 + 'px';
  clearTimeout(el._t);
  el._t = setTimeout(() => { el.style.height = ''; el.style.overflow = ''; el.style.transition = ''; placeLight(); }, dur + 40);
}

function go(name, { instant = false } = {}) {
  if (rec) stopRec();
  const prev = st.screen;
  if (prev === name) return;
  st.screen = name;
  hideMail(); clearInterval(rsT);
  setStepper(STEP[name]);
  $('#hdr').style.display = name === 'matches' ? 'none' : '';
  const def = SCR[name];
  if (cur && !instant && MORPH.has(prev + '>' + name)) {
    const tmp = document.createElement('div');
    tmp.innerHTML = def.html();
    const np = $('.panel', tmp), pnl = $('.panel', cur);
    animH(pnl, () => {
      pnl.className = np.className;
      pnl.innerHTML = np.innerHTML;
      [...pnl.children].forEach(e => e.classList.add('fadein'));
    });
    cur.dataset.s = name;
    if (def.after) def.after(cur);
  } else {
    const el = document.createElement('div');
    el.className = 'scr ' + def.cls;
    el.dataset.s = name;
    if (def.pt) el.style.setProperty('--pt', def.pt + 'px');
    el.innerHTML = def.html();
    ui.appendChild(el);
    if (cur) { const old = cur; old.classList.add('leave'); setTimeout(() => old.remove(), instant ? 0 : 340); }
    if (!instant) { el.classList.add('enter'); requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove('enter'))); }
    cur = el;
    if (def.after) def.after(el);
  }
  setScene(SCENE[name], instant);
  requestAnimationFrame(() => { placeLight(); readPanel(); });
  setTimeout(placeLight, 520);
  renderMenu();
}

function setScene(to, instant) {
  const from = scene;
  scene = to;
  car.on = to === 'car';
  car.wrap.classList.toggle('on', car.on);
  $('#vig').classList.toggle('on', to === 'orbit');
  if (to === 'none') { cardsOff(); clOn(false); ready = false; $('#light').classList.add('off'); return; }
  if (from === to) return;
  if (to === 'orbit') { clOn(false); ready = false; $('#cl').classList.remove('ready'); orbitEnter(); }
  if (to === 'car') { clOn(false); ready = false; if (from === 'orbit' || from === 'cluster') cardsFade(); else cardsOff(); }
  if (to === 'cluster') {
    ready = false; $('#cl').classList.remove('ready'); clusterEnter(from === 'orbit' && !instant);
    if (st.match.ready) setTimeout(() => { if (scene === 'cluster') setReady(true); }, 1400);
  }
}

/* ---- resend countdown ---- */
let rsT = 0;
function startResend() {
  let n = 30;
  const draw = () => { const s = $('#rs'); if (!s) return; s.innerHTML = n > 0 ? `Resend link in ${n} s` : `<button class="lnk a" data-a="resend" type="button" style="height:auto">Resend link</button>`; };
  clearInterval(rsT); draw();
  rsT = setInterval(() => { n--; draw(); if (n <= 0) clearInterval(rsT); }, 1000);
}

/* ---- matching progress ---- */
let bnT = 0;
function startMatching() { if (!st.match.t0) { st.match.t0 = performance.now(); st.match.ready = false; } }
function matchTick(now) {
  const m = st.match;
  if (!m.t0 || m.ready) return;
  const p = clamp((now - m.t0) / MATCH_MS, 0, 1);
  m.count = 312 + (4800 - 312) * (1 - Math.pow(1 - p, 1.5));
  if (now - bnT > 120) { bnT = now; const b = $('#bnc'); if (b) b.textContent = `${fmt(m.count)} of 4,800 profiles checked`; }
  if (p >= 1) matchesReady();
}
function matchesReady() {
  const m = st.match;
  m.ready = true; m.count = 4800;
  const b = $('#banner');
  if (b) {
    b.classList.add('ready', 'flash');
    b.innerHTML = bannerInner();
    [...b.children].forEach(e => e.classList.add('fadein'));
    setTimeout(() => b.classList.remove('flash'), 1200);
    snd.chime();
  }
  if (scene === 'cluster') setReady(true);
}

/* ---- refine updates ---- */
function updRefine(flash) {
  st.flash = flash || null;
  const rb = $('#rb'), pnl = rb && rb.closest('.panel');
  if (!rb) return;
  animH(pnl, () => { rb.innerHTML = refineBody(); });
  st.flash = null;
}
function answer(i, v) {
  st.answers[i] = { v };
  const wasEdit = st.editing === i;
  st.editing = -1;
  updRefine(wasEdit ? 'r' + i : 'r' + i);
}

/* ---- profile updates ---- */
function updProf(focus) {
  const pb = $('#pb'); if (!pb) return;
  animH(pb.closest('.panel'), () => { pb.innerHTML = profBody(); });
  if (focus) { const i = $('#li'); if (i) { i.focus({ preventScroll: true }); const v = i.value; i.value = ''; i.value = v; } }
}
function parseLi(t) {
  const [n, co] = t.split(',').map(s => s.trim());
  const name = n ? n.replace(/\b\w/g, c => c.toUpperCase()) : 'Anna Kovalenko';
  const slug = name.toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '');
  const company = co || 'Stackline';
  return [
    { name, role: `Head of Product at ${company}, San Francisco`, url: `linkedin.com/in/${slug}`, img: 'p03', co: company, title: 'Head of Product' },
    { name, role: 'Product Designer at Brightwave, London', url: `linkedin.com/in/${slug}-design`, img: 'p04', co: 'Brightwave', title: 'Product Designer' },
    { name, role: 'Marketing Lead at Fernway, Kyiv', url: `linkedin.com/in/${slug}-mkt`, img: 'p08', co: 'Fernway', title: 'Marketing Lead' }
  ];
}
let readT = [];
function readProfile(src, cand) {
  const p = st.prof;
  p.src = src;
  const d = DEF_PROFILE();
  if (cand) { d.name = cand.name; d.url = cand.url; d.img = cand.img; d.role = `${cand.title} at ${cand.co}`; }
  p.data = d;
  p.reading = 0;
  if (src === 'li') p.li = 'reading'; else p.cv = 'reading';
  updProf();
  readT.forEach(clearTimeout);
  readT = [1, 2, 3, 4].map(k => setTimeout(() => {
    p.reading = k;
    const items = $$('.ci');
    items.forEach((el, i) => { el.className = 'ci' + (i < k ? ' done' : i === k ? ' load' : ''); });
  }, 650 * k + 300));
  readT.push(setTimeout(() => { p.done = true; p.skipped = false; snd.ok(); go('saved'); }, 650 * 4 + 900));
}
function onFile(f) {
  const p = st.prof;
  if (!f) return;
  const isPdf = /\.pdf$/i.test(f.name) || f.type === 'application/pdf';
  if (!isPdf) { p.cvErr = 'This file is not a PDF. Upload your CV as a PDF.'; p.cv = 'empty'; updProf(); return; }
  if (f.size > 15 * 1024 * 1024) { p.cvErr = 'This file is over 15MB. Try a smaller PDF.'; p.cv = 'empty'; updProf(); return; }
  const kb = f.size / 1024;
  p.file = { name: f.name, size: kb > 1024 ? (kb / 1024).toFixed(1) + ' MB' : Math.max(1, Math.round(kb)) + ' KB' };
  p.cvErr = ''; p.cv = 'sel';
  updProf();
}

/* ---- defaults when jumping from the prototype menu ---- */
function fillTo(name) {
  const order = ['signup', 'inbox', 'overview', 'prompt', 'refine', 'profile', 'saved', 'matches'], k = order.indexOf(name);
  if (k >= 4 && !st.query) st.query = DEF_QUERY;
  if (k >= 5 && st.answers.every(a => !a)) st.answers = [{ v: 'Seed' }, { skipped: true }, { v: 'Repeat founders' }];
  if (k >= 5 && !st.match.t0) startMatching();
  if (k >= 6 && !st.prof.done && !st.prof.skipped) { st.prof.done = true; st.prof.data = DEF_PROFILE(); }
  if (k >= 6 && !st.match.ready) { st.match.t0 = performance.now() - MATCH_MS + 2500; }
  if (k >= 7 && !st.match.ready) { st.match.ready = true; st.match.count = 4800; }
}

/* ================= actions ================= */
const ACT = {
  social(b) { b.classList.add('busy'); setTimeout(() => go('overview'), 750); },
  email() {
    const v = $('#email').value.trim();
    const ok = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
    $('#emailBox').classList.toggle('bad', !ok);
    const err = $('#emailErr');
    if (!ok) { err.hidden = false; err.classList.add('fadein'); $('#email').focus(); return; }
    st.email = v; go('inbox');
  },
  openmail() { if ($('.mail', ov)) { const m = $('.mail', ov); m.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(4px)' }, { transform: 'translateX(0)' }], 320); } else showMail(0); },
  openlink() { hideMail(); go('overview'); },
  resend() { toast('We sent a new link'); startResend(); hideMail(); showMail(1500); },
  diff() { go('signup'); setTimeout(() => { const e = $('#email'); if (e) { e.focus(); e.select(); } }, 500); },
  start() { go('prompt'); },
  toOverview() { st.query = ($('#q') || {}).value ?? st.query; go('overview'); },
  ex(b) {
    const t = $('#q'), txt = b.textContent;
    let i = 0; t.value = '';
    $('#ex').hidden = true;
    const typ = setInterval(() => { t.value = txt.slice(0, ++i); t.dispatchEvent(new Event('input', { bubbles: true })); if (i >= txt.length) { clearInterval(typ); t.focus(); } }, 22);
  },
  qsend() { const v = $('#q').value.trim(); if (!v) return; st.query = v; go('refine'); },
  toPrompt() { go('prompt'); },
  mic(b) {
    const box = b.closest('[data-cmp]'), id = box.dataset.cmp, input = $('input,textarea', box);
    const text = id === 'q' ? DEF_QUERY : id === 'nx' ? 'Seed investors who back AI support tools' : QS[+id.slice(1)].voice;
    micToggle(box, input, text);
  },
  csend(b) {
    const box = b.closest('[data-cmp]'), id = box.dataset.cmp, input = $('input', box), v = input.value.trim();
    if (!v) return;
    if (rec) stopRec();
    if (id === 'nx') { toast(`New search started: ${v.length > 34 ? v.slice(0, 34) + '…' : v}`); input.value = ''; input.dispatchEvent(new Event('input', { bubbles: true })); return; }
    answer(+id.slice(1), v);
  },
  ans(b) {
    b.classList.add('sel');
    const i = +b.dataset.i, v = b.dataset.v;
    setTimeout(() => answer(i, v), 220);
  },
  skip(b) { const i = +b.dataset.i; st.answers[i] = { skipped: true }; st.editing = -1; updRefine('r' + i); },
  edit(b) { st.editing = +b.dataset.i; st.qEdit = false; updRefine(); setTimeout(() => { const c = $(`#c${st.editing}`); if (c && c.value) c.focus(); }, 60); },
  qedit() { st.qEdit = true; st.editing = -1; updRefine(); const e = $('#qe'); if (e) { e.focus(); e.select(); } },
  qsave() { const v = ($('#qe').value || '').trim(); if (v) st.query = v; st.qEdit = false; updRefine(); },
  find(b) {
    if (rec) stopRec();
    if (st.qEdit) ACT.qsave();
    st.answers = st.answers.map(a => a || { skipped: true });
    st.editing = -1;
    b.classList.add('busy');
    startMatching();
    setTimeout(() => go('profile'), 380);
  },
  tab(b) {
    const p = st.prof, t = b.dataset.t;
    if (p.tab === t) return;
    p.tab = t;
    if (t === 'li' && p.li === 'none') p.li = 'empty';
    updProf(t === 'li');
  },
  lifind() {
    const p = st.prof, v = ($('#li').value || '').trim();
    if (!v) { $('#li').focus(); return; }
    p.liText = v;
    if (/linkedin\.com\//i.test(v)) {
      const slug = (v.split('linkedin.com/in/')[1] || 'anna-kovalenko').replace(/\/.*$/, '');
      readProfile('li', { name: 'Anna Kovalenko', url: 'linkedin.com/in/' + slug, img: 'p03', co: 'Stackline', title: 'Head of Product' });
      return;
    }
    p.li = 'searching'; p.more = false; updProf();
    setTimeout(() => { if (p.li !== 'searching') return; p.cands = parseLi(v); p.li = 'cands'; updProf(); }, 1300);
  },
  me(b) { readProfile('li', st.prof.cands[+b.dataset.i]); },
  more() { st.prof.more = true; updProf(); },
  notme() { st.prof.li = 'none'; st.prof.liText = ''; updProf(true); },
  pick() { $('#fileIn').value = ''; $('#fileIn').click(); },
  rmfile() { st.prof.file = null; st.prof.cv = 'empty'; updProf(); },
  readcv() { readProfile('cv'); },
  skipprof() { st.prof.skipped = true; go('saved'); },
  addprof() { st.prof.skipped = false; Object.assign(st.prof, { li: 'empty', liText: '', cv: 'empty', file: null, tab: 'li' }); go('profile'); },
  change() { Object.assign(st.prof, { done: false, li: 'empty', liText: '', cv: 'empty', file: null, tab: 'li', reading: -1 }); go('profile'); },
  edrow(b) {
    const k = b.dataset.k, row = b.closest('.dr'), val = st.prof.data[k];
    const inp = document.createElement('input');
    inp.value = val; inp.setAttribute('aria-label', k);
    const bEl = $('b', row); bEl.replaceWith(inp); b.style.display = 'none';
    inp.focus(); inp.select();
    let done = false;
    const fin = save => {
      if (done) return; done = true;
      const nv = inp.value.trim();
      if (save && nv && nv !== val) { st.prof.data[k] = nv; toast('Profile updated'); }
      const nb = document.createElement('b'); nb.textContent = st.prof.data[k]; inp.replaceWith(nb); b.style.display = '';
    };
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') fin(true); if (e.key === 'Escape') fin(false); });
    inp.addEventListener('blur', () => fin(true));
  },
  view() { if (st.match.ready) go('matches', { instant: true }); },
  nav(b) { if (!b.classList.contains('on')) toast('This page is not part of the prototype'); },
  save(b) {
    const m = MATCHES[+b.dataset.i];
    if (st.saved.has(m.n)) st.saved.delete(m.n); else { st.saved.add(m.n); toast(`${m.n} saved to contacts`); }
    b.outerHTML = matchCard(m, 0).match(/<button class="btn sec sm[\s\S]*?<\/button>/)[0];
  },
  all() { st.all = !st.all; const g = $('#mg'); g.innerHTML = MATCHES.slice(0, st.all ? 6 : 3).map((m, i) => matchCard(m, i)).join(''); if (!st.all) $$('.mc', g).forEach(e => e.style.animation = 'none'); else $$('.mc', g).slice(0, 3).forEach(e => e.style.animation = 'none'); $('[data-a="all"]').textContent = st.all ? 'Show fewer' : 'See all 6 matches'; },
  finish() { toast('Profile editing is not part of the prototype'); },
  chs() { const i = $('#nx'); if (i) { i.focus(); i.closest('.cmp').animate([{ boxShadow: '0 0 0 0 rgba(108,60,243,.5)' }, { boxShadow: '0 0 0 8px rgba(108,60,243,0)' }], 700); } }
};
document.addEventListener('click', e => {
  const a = e.target.closest('[data-a]');
  if (!a || a.disabled) return;
  const f = ACT[a.dataset.a];
  if (f) { e.preventDefault(); f(a, e); }
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'q') {
    autoGrow(t);
    const has = t.value.trim().length > 0;
    const s = $('[data-a="qsend"]'); if (s) s.disabled = !has;
    const ex = $('#ex');
    if (ex && ex.hidden === has) { const pnl = t.closest('.panel'); animH(pnl, () => { ex.hidden = has; if (!has) ex.classList.add('fadein'); }); }
  }
  const box = t.closest('[data-cmp]');
  if (box && t.tagName === 'INPUT') { const s = $('.send', box); if (s) s.disabled = !t.value.trim(); }
  if (t.id === 'li') { $('#liBox').classList.toggle('has', !!t.value.trim()); st.prof.liText = t.value; }
  if (t.id === 'email') { $('#emailBox').classList.remove('bad'); const er = $('#emailErr'); if (er) er.hidden = true; }
});
document.addEventListener('keydown', e => {
  const t = e.target;
  if (e.key === 'Enter' && !e.shiftKey) {
    if (t.id === 'email') { e.preventDefault(); ACT.email(); }
    else if (t.id === 'q') { e.preventDefault(); ACT.qsend(); }
    else if (t.id === 'li') { e.preventDefault(); ACT.lifind(); }
    else if (t.id === 'qe') { e.preventDefault(); ACT.qsave(); }
    else if (t.closest && t.closest('[data-cmp]') && t.tagName === 'INPUT') { e.preventDefault(); const s = $('.send', t.closest('[data-cmp]')); if (s && !s.disabled) ACT.csend(s); }
  }
  if (e.key === 'Escape') {
    if (t.id === 'qe') { st.qEdit = false; updRefine(); }
    else if (st.editing >= 0) { st.editing = -1; updRefine(); }
  }
});
function autoGrow(t) { t.style.height = 'auto'; t.style.height = Math.max(46, t.scrollHeight) + 'px'; }

/* file input + drag and drop */
$('#fileIn').addEventListener('change', e => onFile(e.target.files[0]));
stage.addEventListener('dragover', e => { const d = $('#drop'); if (d) { e.preventDefault(); d.classList.add('over'); } });
stage.addEventListener('dragleave', e => { const d = $('#drop'); if (d && !d.contains(e.relatedTarget)) d.classList.remove('over'); });
stage.addEventListener('drop', e => { const d = $('#drop'); if (!d) return; e.preventDefault(); d.classList.remove('over'); onFile(e.dataTransfer.files[0]); });

/* ================= prototype menu ================= */
const MENU = [['signup', 'Sign up'], ['inbox', 'Check your inbox'], ['overview', 'Who you can meet'], ['prompt', 'Who are you looking for'], ['refine', 'Refine your matches'], ['profile', 'Add your profile'], ['saved', 'Profile saved'], ['matches', 'First matches']];
const pm = $('#pm');
$('#pmb').addEventListener('click', () => pm.classList.toggle('open'));
document.addEventListener('pointerdown', e => { if (!pm.contains(e.target)) pm.classList.remove('open'); });
function renderMenu() {
  $('#pmm').innerHTML = MENU.map(([k, l], i) => `<button type="button" data-m="${k}" class="${st.screen === k ? 'cur' : ''}">${l}<small>${i + 1}</small></button>`).join('')
    + `<hr><button type="button" data-m="sound">Sound<small>${snd.on ? 'On' : 'Off'}</small></button><button type="button" data-m="restart">Restart</button>`;
}
$('#pmm').addEventListener('click', e => {
  const b = e.target.closest('[data-m]'); if (!b) return;
  const m = b.dataset.m;
  if (m === 'sound') { snd.on = !snd.on; renderMenu(); return; }
  pm.classList.remove('open');
  if (m === 'restart') { restart(); return; }
  if (st.screen === m) return;
  fillTo(m);
  if (m === 'profile') Object.assign(st.prof, { done: false, skipped: false, li: 'empty', liText: '', cv: 'empty', file: null, tab: 'li' });
  go(m, { instant: m === 'matches' });
});
function restart() {
  readT.forEach(clearTimeout);
  const old = cur; cur = null; if (old) old.remove();
  resetState(); scene = 'none'; ready = false; cardsOff(); clOn(false);
  go('signup');
}

/* ================= boot ================= */
renderMenu();
go('signup');
requestAnimationFrame(loop);
}
