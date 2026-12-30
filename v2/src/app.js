{
'use strict';
/* ---------------------------------------------------------------- helpers */
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const ic = (n, c = '') => `<span class="ic ${c}" aria-hidden="true">${window.IC[n]}</span>`;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const fmt = n => Math.round(n).toLocaleString('en-US');
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const el = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };
const TICK = '<svg viewBox="0 0 20 20" width="20" height="20"><path d="M5.5 10L8.74 13.24L14.5 6.76"/></svg>';

/* ---------------------------------------------------------------- stage */
const stage = $('#stage'), view = $('#view');
let SC = 1, VW = 1440, VH = 900, OX = 0, OY = 0;
function fit() {
  const r = view.getBoundingClientRect();
  SC = Math.min(1, r.width / 1440, r.height / 900);
  stage.style.setProperty('--s', SC);
  VW = r.width / SC; VH = r.height / SC;
  OX = r.left + r.width / 2 - 720 * SC; OY = r.top + r.height / 2 - 450 * SC;
  const L = (1440 - VW) / 2, T = (900 - VH) / 2;
  Object.assign($('#back').style, { left: L + 'px', top: T + 'px', width: VW + 'px', height: VH + 'px' });
  Object.assign($('#top').style, { left: L + 'px', width: VW + 'px' });
  const f = $('.full'); if (f) placeFull(f);
}
const placeFull = f => Object.assign(f.style, { left: (1440 - VW) / 2 + 'px', top: (900 - VH) / 2 + 'px', width: VW + 'px', height: VH + 'px' });
addEventListener('resize', fit);
const toStage = e => ({ x: (e.clientX - OX) / SC, y: (e.clientY - OY) / SC });

/* ---------------------------------------------------------------- people
   One scene for the whole flow. A screen only gives each person a target:
   place, size, turn, blur, opacity. Order is clockwise and never changes. */
const D2R = Math.PI / 180;
const P = [ // base: largest size used anywhere, so photos are only scaled down
  { id: 'omar',   base: 164, s: 88,  rot: -8,  rho: .868, phi: -151, side: [104, 290, 88, -8, 4.35],   ring: 68,  out: [-106, 214] },
  { id: 'mei',    base: 112, s: 64,  rot: 6,   rho: .775, phi: -107, side: [246, 180, 64, 6, 3.3],     ring: 112, out: [660, -116] },
  { id: 'naomi',  base: 100, s: 100, rot: 8,   rho: .942, phi: -32,  side: [1296, 216, 100, 8, 5.8],   ring: 52,  out: [1542, 150] },
  { id: 'claire', base: 92,  s: 92,  rot: -10, rho: .908, phi: -4,   side: [1190, 386, 84, -10, .3],   ring: 92,  out: [1534, 800] },
  { id: 'jason',  base: 164, s: 104, rot: -6,  rho: .777, phi: 33,   side: [1318, 546, 104, -6, 3.3],  ring: 60,  out: [1080, 1040] },
  { id: 'laura',  base: 104, s: 84,  rot: 7,   rho: .72,  phi: 81,   side: [1204, 732, 84, 7, 3.8],    ring: 104, out: [720, 1010] },
  { id: 'rachel', base: 208, s: 80,  rot: -7,  rho: .776, phi: 134,  side: [110, 640, 80, -7, 5.5],    ring: 48,  out: [300, 1036] },
  { id: 'marcus', base: 96,  s: 96,  rot: 10,  rho: .904, phi: 177,  side: [222, 452, 96, 10, .5],     ring: 84,  out: [-108, 770] }
];
const TRIO = { rachel: [720, 326, 208, -2, .12], omar: [562, 348, 164, -9, 0], jason: [878, 348, 164, 9, 0] };
const RC = { x: 720, y: 456, r: 290, w: .11 };             // search circle: about a minute per turn
const layer = $('#people');
P.forEach((c, i) => {
  const ph = `<div class="cd"><div class="im im-${c.id}"></div>${TRIO[c.id] ? `<div class="im im-${c.id} col"></div>` : ''}</div>`;
  c.el = el(`<div class="pc" style="width:${c.base}px;height:${c.base}px"><div class="ly sf"><div class="sb">${ph}</div></div><div class="ly sf md"><div class="sb">${ph}</div></div><div class="ly hd">${ph}</div></div>`);
  c.sb = $$('.sb', c.el); c.sb.forEach(b => { b.style.cssText = 'position:absolute;inset:0'; });
  layer.appendChild(c.el);
  Object.assign(c, { i, phi: c.phi * D2R, x: 720, y: 440, vx: 0, vy: 0, size: c.s, r: c.rot, blur: 0, op: 0, mode: 'off', k: 12, z: .92, lr: 3, wait: 0,
    hv: 0, spin: 0, px: 0, py: 0, back: 0, enter: false, pr: i * 1.7, f1: 2 * Math.PI / (8 + (i * 3) % 7), f2: 2 * Math.PI / (9 + (i * 5) % 6), amp: 2 + (i % 3) });
  c.el.addEventListener('pointerenter', () => { if (!drag) hover = c; });
  c.el.addEventListener('pointerleave', () => { if (hover === c && !drag) hover = null; });
  c.el.addEventListener('pointerdown', e => grab(c, e));
});
let hover = null, drag = null, T = 0, ringA = 0, step = 0, stepT = 0, scene = 'off', kT = 0;
const mouse = { x: 720, y: 450, in: false, sx: 0, sy: 0 };  // sx, sy: smoothed, -1 to 1 from the centre
const LIVE = { orbit: 1, side: 1, ring: 1 };

addEventListener('pointermove', e => {
  Object.assign(mouse, toStage(e), { in: e.clientY > 44 });
  if (drag) pull(drag);
});
/* A photo gives in a little and then resists: it never leaves its place by more than PULL px */
const PULL = 46;
function pull({ c, sx, sy }) {
  const dx = mouse.x - sx, dy = mouse.y - sy, d = Math.hypot(dx, dy) || 1, r = PULL * (1 - Math.exp(-d / (PULL * 2.4)));
  c.px = dx / d * r; c.py = dy / d * r;
}
document.documentElement.addEventListener('pointerleave', () => { mouse.in = false; });
function grab(c, e) {
  if (!LIVE[c.mode] || reduced) return;
  e.preventDefault();
  const p = toStage(e);
  drag = { c, sx: p.x, sy: p.y }; c.drag = true; c.wait = 0; hover = c; c.el.style.zIndex = 9;
  try { c.el.setPointerCapture(e.pointerId); } catch (_) {}
}
function drop() {
  if (!drag) return;
  const c = drag.c; drag = null; c.drag = false; c.px = c.py = 0; c.back = 1.4;
  setTimeout(() => { if (!c.drag && scene !== 'trio') c.el.style.zIndex = ''; }, 600);
}
addEventListener('pointerup', drop); addEventListener('pointercancel', drop);

const rhoOf = (x, y) => Math.hypot((x - 720) / (Math.max(1440, VW) / 2), (y - 450) / (Math.max(900, VH) / 2));
const edgeBlur = (x, y) => { const b = clamp(36 * (rhoOf(x, y) - .68), 0, 12); return b < 2 ? 0 : b / 2; }; // Figma radius / 2 = CSS px
function target(c) {
  if (c.mode === 'orbit') { // everyone keeps a place, floats a little and leans away from the pointer; bigger photos are closer, so they move more
    const f = reduced ? 0 : 1, d = f * (8 + c.s * .16);
    return [720 + Math.cos(c.phi) * c.rho * 720 + f * Math.sin(T * c.f1 + c.pr) * (c.amp + 3) - mouse.sx * d + c.px,
      450 + Math.sin(c.phi) * c.rho * 450 + f * Math.cos(T * c.f2 + c.pr) * (c.amp + 4) - mouse.sy * d + c.py];
  }
  if (c.mode === 'side') { // each question turns everyone about 14 px clockwise
    const [sx, sy] = c.side, dx = sx - 720, dy = sy - 450, a = stepT * 14 / Math.hypot(dx, dy), k = reduced ? 0 : c.amp + 1, d = reduced ? 0 : 5 + c.side[2] * .09;
    return [720 + dx * Math.cos(a) - dy * Math.sin(a) + Math.sin(T * c.f1 + c.pr) * k - mouse.sx * d + c.px, 450 + dx * Math.sin(a) + dy * Math.cos(a) + Math.cos(T * c.f2 + c.pr) * k - mouse.sy * d + c.py];
  }
  if (c.mode === 'ring') { const a = (-112.5 + 45 * c.i) * D2R + ringA; return [RC.x + Math.cos(a) * RC.r + c.px, RC.y + Math.sin(a) * RC.r + c.py]; }
  if (c.mode === 'trio') { const t = TRIO[c.id]; return [t[0], t[1] + (reduced ? 0 : Math.sin(T * .9 + c.pr) * 2.5)]; }
  return [c.tx0, c.ty0];
}
/* On the way out of the centre a photo is clear only where there is no text under it */
const TEXT = [[388, 212, 392], [318, 392, 678]]; // half width, top, bottom: the title, then the form
function clearOfText(c) {
  const h = c.size / 2, gap = Math.min(...TEXT.map(([w, t, b]) => Math.max(Math.abs(c.x - 720) - w, t - c.y, c.y - b))) - h;
  const u = clamp((gap + h * .7) / (h * .7 + 34), 0, 1);
  return u * u * (3 - 2 * u);
}
const set = (c, s, r, b, o, k, z, lr) => { c.tS = s; c.tR = r; c.tB = b; c.tO = o; c.k = k; c.z = z; c.lr = lr; };

function setScene(to, o = {}) {
  const from = scene; scene = to; clearTimeout(kT); drag = null; P.forEach(c => { c.drag = c.enter = false; c.px = c.py = c.back = 0; });
  if (to !== 'gather') P.forEach(c => { c.g = null; });
  if (to === 'orbit' && from !== 'orbit') {
    P.map(c => c).sort((a, b) => a.phi - b.phi).forEach((c, n) => {
      if (from === 'off' || from === 'trio') { c.x = 720 + (Math.random() - .5) * 40; c.y = 440 + (Math.random() - .5) * 40; c.vx = c.vy = 0; c.size = c.s * .55; c.op = 0; c.blur = 7; c.r = c.rot - 8; c.wait = .35 + n * .05; c.enter = true; }
      else c.wait = n * .03;
      c.mode = 'orbit'; set(c, c.s, c.rot, 0, 1, 7, 1, 2.6);
    });
    kT = setTimeout(() => P.forEach(c => { if (c.mode === 'orbit') c.k = 12; }), 2800);
  }
  if (to === 'out') P.forEach(c => { // fly on from the place on the orbit, straight over the edge
    if (c.mode === 'off') return;
    const dx = c.x - 720, dy = c.y - 450, n = Math.hypot(dx, dy) || 1, w = Math.max(1440, VW) / 2 + 140, h = Math.max(900, VH) / 2 + 140;
    const m = n < 80 ? null : Math.min(w / Math.abs(dx / n || .001), h / Math.abs(dy / n || .001));
    [c.tx0, c.ty0] = m ? [720 + dx / n * m, 450 + dy / n * m] : c.out;
    c.mode = 'out'; c.wait = c.i * .02; set(c, c.s * .85, c.rot, 3, m && c.y < 600 ? 1 : 0, 16, 1, 4); // the lower ones fade, there is a button on their way
  });
  if (to === 'side') {
    step = o.step || 0;
    const fresh = from !== 'side';
    if (fresh) stepT = step;
    P.forEach(c => {
      const s = c.side; c.mode = 'side';
      set(c, s[2], s[3] + 3 * step, s[4], 1, fresh ? 13 : 20, fresh ? .84 : 1, 3.2);
      if (fresh && from !== 'ring') { // come out from under the lower part of the card
        const R = s[0] > 720 ? 1 : -1;
        c.x = 720 + R * (120 + (c.i * 53) % 110); c.y = lerp(s[1], 520, .72); c.vx = c.vy = 0; c.size = s[2] * .45; c.op = 0; c.r = s[3] - 14 * R; c.blur = 0; c.wait = o.now ? 0 : .42 + [1, 0, 0, 1, 2, 3, 3, 2][c.i] * .07; 
      }
    });
  }
  if (to === 'ring') {
    if (from !== 'ring') {
      ringA = -.55;
      [...P].sort((a, b) => Math.hypot(a.x - 720, a.y - 450) - Math.hypot(b.x - 720, b.y - 450)).forEach((c, n) => {
        if (from === 'off' || from === 'gather' || from === 'out' || from === 'trio') { c.x = pill.x; c.y = pill.y; c.vx = c.vy = 0; c.size = 24; c.op = 0; c.r = c.rot; c.blur = 0; c.wait = (o.now ? 0 : .3) + n * .045; } else c.wait = n * .045;
        c.mode = 'ring'; set(c, c.ring, c.rot, 0, 1, 17, .8, 3.4);
      });
      kT = setTimeout(() => P.forEach(c => { if (c.mode === 'ring') { c.k = 30; c.z = 1; } }), 1700);
    }
  }
  if (to === 'gather') { // everyone slides under the pill, clockwise and faster and faster
    const list = [...P].sort((a, b) => a.ring - b.ring);
    list.forEach((c, n) => {
      const dx = c.x - pill.x, dy = c.y - pill.y;
      c.mode = 'gather'; c.wait = 0;
      c.g = { t: -n * .05, d: .68, r: Math.hypot(dx, dy), a: Math.atan2(dy, dx), s: c.size, last: n === list.length - 1 };
    });
  }
  if (to === 'trio') P.forEach(c => {
    const t = TRIO[c.id];
    if (!t) { c.mode = 'off'; return; }
    c.x = pill.x; c.y = pill.y; c.vx = c.vy = 0; c.size = 30; c.op = 0; c.r = 0; c.blur = 0; c.wait = (o.now ? 0 : .1) + t[4]; c.mode = 'trio';
    set(c, t[2], t[3], 0, 1, 34, .72, 4.6);
  });
  if (to === 'off') P.forEach(c => { c.mode = 'off'; });
  if (reduced && to !== 'gather') P.forEach(c => { if (c.mode === 'off') return; c.wait = 0; [c.x, c.y] = target(c); c.vx = c.vy = 0; c.size = c.tS; c.r = c.tR; c.op = c.mode === 'out' ? 0 : 1; c.blur = c.tB; });
  P.forEach(c => { c.el.style.zIndex = to === 'trio' && c.id === 'rachel' ? 3 : ''; c.el.classList.toggle('color', to === 'trio'); });
  $('#rings').classList.toggle('on', to === 'ring');
}
let onGather = null;
function physics(dt) {
  const ms = 1 - Math.exp(-dt * 3.2), on = mouse.in ? 1 : 0;
  mouse.sx += (on * clamp((mouse.x - 720) / 720, -1, 1) - mouse.sx) * ms; mouse.sy += (on * clamp((mouse.y - 450) / 450, -1, 1) - mouse.sy) * ms;
  for (const c of P) {
    if (c.mode === 'off') continue;
    if (c.g) {
      const g = c.g; g.t += dt; if (g.t < 0) continue;
      const u = clamp(g.t / g.d, 0, 1), e = Math.pow(u, 2.5), r = g.r * (1 - e), a = g.a + 1.15 * e;
      c.x = pill.x + Math.cos(a) * r; c.y = pill.y + Math.sin(a) * r; c.size = lerp(g.s, 24, e); c.op = clamp((1 - u) * 8, 0, 1); c.blur = 0; c.vx = c.vy = 0;
      if (u >= 1) { c.g = null; c.mode = 'off'; pill.vb += .85 + g.s / 110; if (g.last && onGather) { const f = onGather; onGather = null; f(); } }
      continue;
    }
    const [tx, ty] = target(c); c.tx = tx; c.ty = ty;
    if (c.wait > 0) { c.wait -= dt; continue; }
    const a = 1 - Math.exp(-dt * c.lr);
    if (c.mode === 'orbit') c.tB = edgeBlur(c.x, c.y);
    c.size += (c.tS - c.size) * a; c.r += (c.tR - c.r) * a; c.blur += (c.tB - c.blur) * a; c.op += (c.tO - c.op) * (1 - Math.exp(-dt * c.lr * 2));
    if (c.enter) { c.op = clearOfText(c); if (c.op > .99) c.enter = false; }
    c.hv += ((hover === c && LIVE[c.mode] ? 1 : 0) - c.hv) * (1 - Math.exp(-dt * 8));
    const lean = LIVE[c.mode] && !reduced ? mouse.sx * 2.5 + (c.x - tx + c.px) * .06 : 0; c.spin += (lean - c.spin) * (1 - Math.exp(-dt * 5));
    if (c.back > 0) c.back -= dt;
    const k = c.drag ? 130 : c.back > 0 ? 46 : c.k, z = c.drag ? 1 : c.back > 0 ? .5 : c.z, cd = 2 * Math.sqrt(k) * z;
    const ax = k * (tx - c.x) - cd * c.vx, ay = k * (ty - c.y) - cd * c.vy;
    c.vx += ax * dt; c.vy += ay * dt; c.x += c.vx * dt; c.y += c.vy * dt;
  }
  for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) {
    const a = P[i], b = P[j];
    if (a.mode !== 'ring' || b.mode !== 'ring' || a.wait > 0 || b.wait > 0 || a.op < .05 || b.op < .05) continue;
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || .01, nx = dx / d, ny = dy / d;
    const min = (a.size + b.size) * .56 + 14;
    if (d < min) { const f = (min - d) * 70 * dt; a.vx -= nx * f; a.vy -= ny * f; b.vx += nx * f; b.vy += ny * f; }
  }
}
function paint() {
  for (const c of P) {
    const vis = c.mode !== 'off' && c.op > .01;
    if (vis !== c._v) { c.el.style.visibility = vis ? 'visible' : 'hidden'; c._v = vis; }
    if (!vis) continue;
    const sc = c.size / c.base * (1 + .07 * c.hv), rot = c.r + c.spin;
    c.el.style.transform = `translate3d(${(c.x - c.base / 2).toFixed(2)}px,${(c.y - c.base / 2).toFixed(2)}px,0) rotate(${rot.toFixed(2)}deg) scale(${sc.toFixed(4)})`;
    const o = Math.min(1, c.op).toFixed(2); if (o !== c._o) { c.el.style.opacity = o; c._o = o; }
    const bw = (Math.round((c.mode === 'trio' ? 4 : 3) / sc * 4) / 4) + 'px'; if (bw !== c._w) { c.el.style.setProperty('--bw', bw); c._w = bw; }
    const b = Math.round(c.blur * (1 - c.hv) * 2) / 2, on = b >= .5; // steps of 0.5 px, not every frame
    const bs = on ? Math.round(b * 1.12 / sc * 2) / 2 : 0;
    if (bs !== c._b) { c.el.classList.toggle('bl', on); c.sb.forEach((l, n) => { l.style.filter = on ? `blur(${n ? bs * .36 : bs}px)` : ''; }); c._b = bs; }
    if (on) { const an = Math.round((Math.atan2(c.x - 720, -(c.y - 450)) / D2R - rot) / 4) * 4; if (an !== c._a) { c.el.style.setProperty('--an', an + 'deg'); c._a = an; } }
  }
}

/* ---------------------------------------------------------------- dotted circles */
$('#rings').innerHTML = [[290, 1, 90], [372, .5, 130], [456, .3, 180], [544, .16, 230]].map(([r, o, t], i) => {
  const n = Math.round(2 * Math.PI * r / 12.9), g = 2 * Math.PI * r / n;
  return `<div class="o" style="--o:${o};--i:${i}"><div class="r" style="--t:${t}s"><svg width="1" height="1"><circle r="${r}" stroke-dasharray="0 ${g.toFixed(4)}"/></svg></div></div>`;
}).join('');

/* ---------------------------------------------------------------- search pill */
const pillEl = $('#pill'), bx = $('.bx', pillEl), pLb = $('.lb', pillEl), pMt = $('.mt', pillEl), pSi = $('.si', pillEl);
const BIG = { x: 720, y: 421 }, SMALL = { x: 720, y: 829.5 };
const pill = { x: 720, y: 421, m: 0, vm: 0, tm: 0, b: 1, vb: 0, op: 0, tO: 0, ps: 1, vps: 0, tps: 1, run: 0, mw: 0, key: '' };
function pillShow(big, now) {
  const was = pill.tO; pill.tO = 1; pill.tm = big ? 0 : 1; pill.tps = 1;
  if (!was) { pill.m = pill.tm; pill.vm = 0; pill.ps = .8; pill.vps = 0; pill.op = 0; }
  if (now || reduced) { pill.m = pill.tm; pill.vm = 0; pill.op = 1; pill.ps = 1; }
}
function pillHide(burst) { pill.tO = 0; pill.tps = burst ? .72 : .9; if (burst) pill.vb += 2.4; }
function pillText(lb, meta, found) { // meta: string or {btn}
  const key = lb + '|' + (meta && meta.btn ? 'b' : meta && /^[\d,]+ of/.test(meta) ? 'n' : meta || '');
  const html = !meta ? '' : meta.btn ? `<button class="lnk" data-a="viewfound">${meta.btn}</button>` : esc(meta);
  if (key !== pill.key) {
    pill.key = key; pillEl.classList.toggle('found', !!found);
    const w0 = bx.offsetWidth;
    if (pLb.dataset.t !== lb) { pLb.dataset.t = lb; pLb.innerHTML = `<span class="roll2">${lb}</span>`; }
    pMt.innerHTML = html && `<span class="roll2">${html}</span>`;
    pMt.style.width = 'auto'; pill.mw = pMt.offsetWidth; layoutPill();
    const w1 = bx.offsetWidth;
    if (pill.op > .5 && Math.abs(w1 - w0) > 2 && !reduced) bx.animate([{ width: w0 + 'px' }, { width: w1 + 'px' }], { duration: 480, easing: 'cubic-bezier(.2,.8,.2,1)' });
  } else if (html && !meta.btn) { const s = pMt.firstChild; if (s && s.textContent !== meta) { s.textContent = meta; const w = s.offsetWidth; if (w > pill.mw || w < pill.mw - 3) { pill.mw = w; } } }
}
function layoutPill() {
  const m = clamp(pill.m, 0, 1), e = clamp(pill.m, -.12, 1.12), q = (a, b) => lerp(a, b, m).toFixed(2) + 'px';
  bx.style.height = lerp(72, 45, e).toFixed(2) + 'px'; bx.style.padding = `0 ${q(32, 20)} 0 ${q(26, 16)}`;
  pSi.style.width = pSi.style.height = q(28, 20); pSi.style.marginRight = q(14, 12);
  pLb.style.fontSize = q(32, 14); pLb.style.letterSpacing = lerp(-.03, 0, m).toFixed(3) + 'em';
  const w = clamp((m - .45) / .55, 0, 1); pMt.style.width = (pill.mw * w).toFixed(1) + 'px'; pMt.style.marginLeft = (pill.mw ? 12 * w : 0) + 'px'; pMt.style.opacity = w ** 2;
  bx.style.setProperty('--ln', (1 - m).toFixed(2));
}
function pillTick(dt) {
  pill.vm += (70 * (pill.tm - pill.m) - 2 * Math.sqrt(70) * .82 * pill.vm) * dt; pill.m += pill.vm * dt;
  pill.vb += (190 * (1 - pill.b) - 13 * pill.vb) * dt; pill.b += pill.vb * dt;
  pill.vps += (120 * (pill.tps - pill.ps) - 17 * pill.vps) * dt; pill.ps += pill.vps * dt;
  pill.op += (pill.tO - pill.op) * (1 - Math.exp(-dt * (pill.tO ? 9 : 13)));
  pill.x = lerp(BIG.x, SMALL.x, pill.m); pill.y = lerp(BIG.y, SMALL.y, pill.m);
}
function pillPaint(dt) {
  const vis = pill.op > .02; if (vis !== pill._v) { pillEl.style.visibility = vis ? 'visible' : 'hidden'; pill._v = vis; }
  if (!vis) return;
  if (Math.abs(pill.m - pill._m) > .0005 || pill._m === undefined || pill._mw !== pill.mw) { layoutPill(); pill._m = pill.m; pill._mw = pill.mw; }
  const w = bx.offsetWidth, h = bx.offsetHeight, s = pill.b * pill.ps, sq = clamp((pill.b - 1) * .35, -.05, .05);
  pillEl.style.opacity = pill.op.toFixed(3);
  pillEl.style.transform = `translate(${(pill.x - w / 2).toFixed(2)}px,${(pill.y - h / 2).toFixed(2)}px) scale(${(s * (1 - sq)).toFixed(4)},${(s * (1 + sq)).toFixed(4)})`;
  pillEl.style.transformOrigin = `${w / 2}px ${h / 2}px`;
  if (pill.m < .98) { // the violet line runs along the border at an even speed
    const L = w - h, A = Math.PI * h / 2, per = 2 * L + 2 * A; pill.run = (pill.run + dt * per / 2.6) % per;
    let d = pill.run, x, y; const R = h / 2;
    if (d < L) { x = -L / 2 + d; y = -R; } else if (d < L + A) { const t = (d - L) / R; x = L / 2 + Math.sin(t) * R; y = -Math.cos(t) * R; }
    else if (d < 2 * L + A) { x = L / 2 - (d - L - A); y = R; } else { const t = (d - 2 * L - A) / R; x = -L / 2 - Math.sin(t) * R; y = Math.cos(t) * R; }
    bx.style.setProperty('--hd', (Math.atan2(x, -y) / D2R + 3.6).toFixed(1) + 'deg');
  }
}

/* ---------------------------------------------------------------- state */
const GOALS = { 'Find a job': ['A job', 'Leaders hiring', 'hiring leaders'], 'Raise capital': ['Capital', 'Investors', 'investors'], 'Find talent': ['Talent', 'People to hire', 'candidates'], 'Find sales leads': ['Sales leads', 'Buyers', 'buyers'], 'Find a partner': ['A partner', 'Partners', 'partners'], 'Get advice': ['Advice', 'Experts', 'experts'], 'Find a co-founder': ['A co-founder', 'Co-founders', 'co-founders'], 'Find a mentor': ['A mentor', 'Mentors', 'mentors'], 'Meet other founders': ['Other founders', 'Founders', 'founders'] };
const QS = [
  { k: 'stage', row: 'Stage', icon: 'bars', t: 'Which company stages interest you?', d: 'Pick all that fit. Changes which teams we prioritize.', o: ['Seed to Series A', 'Series B to C', 'Late stage', 'Public company'] },
  { k: 'loc', row: 'Location', icon: 'pin', t: 'Where do you want to work?', d: 'Pick all that fit. We’ll favor leaders hiring there.', o: ['San Francisco Bay Area', 'New York', 'Austin', 'Remote (US)', 'Chicago'] },
  { k: 'who', row: 'Reach first', icon: 'star', t: 'Who would you like to reach first?', d: 'Pick all that fit. Changes whose profiles rank first.', o: ['Engineering managers', 'Directors / Heads of Infra', 'VPs of Engineering', 'CTOs'] }
];
const FULL = { goal: 'Find a job', stage: ['Series B to C', 'Late stage'], loc: ['New York', 'Austin', 'Chicago'], who: ['Engineering managers', 'Directors / Heads of Infra'] };
const YOU = [['emily', 'Infrastructure Engineer at Stackline, New York', 'emily-carter'], ['e2', 'Product Designer at Brightwave, Austin', 'emilycarter-design'], ['rachel im-rachel col', 'Marketing Manager at Northline, Seattle', 'emily-carter-mkt'], ['e4', 'Data Analyst at Fernway, Chicago', 'emily-carter-data'], ['e5', 'Recruiter at Oakline, Denver', 'emily-carter-hr'], ['e6', 'Architect at Studio Maple, Miami', 'emily-carter-arch']];
const fresh = () => ({ email: 'emily@stackline.com', known: true, liErr: false, two: false, goal: '', goalOwn: '', stage: [], loc: [], who: [], own: { stage: '', loc: '', who: '' }, tab: 'li', link: '', name: '', comp: '', bad: '', cv: 'empty', people: 3, prof: '', srcCv: false, note: '', back: '', nolive: false, count: 0, rate: 0, found: false, searching: false });
let S = fresh(), cur = '', timers = [];
const later = (f, ms) => { const t = setTimeout(f, ms); timers.push(t); return t; };
const clearAll = () => { timers.forEach(t => { clearTimeout(t); clearInterval(t); }); timers = []; onGather = null; };
const answer = k => [...S[k], ...(S.own[k].trim() ? [S.own[k].trim()] : [])];
const join = (k, l = answer(k)) => k === 'stage' ? l.map((s, i) => i && /^(Late|Public)/.test(s) ? s[0].toLowerCase() + s.slice(1) : s).join(', ') : l.join(', ');
const goalText = () => S.goalOwn.trim() || (GOALS[S.goal] || [''])[0];
const noun = i => S.goalOwn.trim() || !GOALS[S.goal] ? ['', 'People who fit', 'people'][i] : GOALS[S.goal][i];
const findText = () => { const l = answer('loc'); return noun(1) + (l.length ? ' in ' + (l.length > 1 ? l.slice(0, -1).join(', ') + ' or ' : '') + l[l.length - 1] : ' near you'); };

/* ---------------------------------------------------------------- header */
const steps = $('.steps'), sBtns = $$('.steps button'), thumb = $('.steps .th');
function header(kind, n = 0) {
  $$('#hr>*').forEach(e => e.classList.toggle('on', e.dataset.h === kind));
  $('#top').style.opacity = kind === 'hide' ? 0 : 1; $('#top').style.visibility = kind === 'hide' ? 'hidden' : '';
  if (kind !== 'steps') return;
  sBtns[2].style.display = S.two ? 'none' : '';
  sBtns.forEach((b, i) => { b.classList.toggle('on', i === n); b.classList.toggle('done', i < n); b.toggleAttribute('aria-current', i === n); b.disabled = S.searching || i > n && !(n === 0 && i === 1 && goalText()); });
  thumb.style.width = sBtns[n].offsetWidth + 'px'; thumb.style.transform = `translateX(${sBtns[n].offsetLeft}px)`;
}

/* ---------------------------------------------------------------- shared markup */
const pri = (t, a, o = '') => `<button class="btn pri" data-a="${a}" ${o}><span>${t}</span><span class="tl">${window.IC.arrow}${window.IC.arrow}</span></button>`;
const sec = (t, a, i = '') => `<button class="btn sec${i === 'back' ? ' bk' : ''}" data-a="${a}">${i ? ic(i) : ''}${t}</button>`;
const ui = $('#ui');
let scr = null, cs = null;
const leave = e => { if (!e) return; e.classList.add('leave'); setTimeout(() => e.remove(), 260); };
function free(html, cls = '') { leave(scr); if (cs) { leave(cs.el); cs = null; } scr = el(`<div class="scr ${cls}">${html}</div>`); ui.appendChild(scr); return scr; }

/* one card for goal, questions, profile and reading. It changes size, the content swaps inside */
const PERF = '<div class="tick"><svg viewBox="0 0 742 2"><path d="M0 1H742"/></svg></div>';
function card({ title, sub, badge, w = 772, top, body, foot, below = '' }) {
  leave(scr); scr = null;
  const first = !cs;
  if (first) { cs = { el: el('<div class="scr"><div class="head"></div><div class="cw enter"><div class="card"></div></div><div class="bl"></div></div>'), title: '', sub: '' }; ui.appendChild(cs.el); cs.cw = $('.cw', cs.el); cs.card = $('.card', cs.el); }
  const hk = title + (badge ? '#' : sub);
  if (hk !== cs.hk) {
    const head = $('.head', cs.el), keep = !first && cs.title === title && !badge;
    if (keep) { const s = $('.new .sub', head); s.textContent = sub; s.animate([{ opacity: 0, transform: 'translateY(6px)' }, {}], { duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)' }); }
    else {
      $$('.new', head).forEach(o => { o.className = 'old'; setTimeout(() => o.remove(), 240); });
      head.appendChild(el(`<div class="new ${badge ? 'badge' : ''}"><h1 class="h2">${title}</h1>${badge || `<p class="sub">${esc(sub)}</p>`}</div>`));
    }
    cs.hk = hk; cs.title = title;
  }
  const old = $('.inner:not(.old)', cs.card), keys = old ? $$('.rw', old).map(r => r.dataset.k + r.textContent) : [];
  const inner = el(`<div class="inner" style="width:${w - 2}px"><div class="cbody">${body}</div>${foot ? PERF + `<div class="foot">${foot}</div>` : ''}</div>`);
  if (!foot) $('.cbody', inner).style.padding = 0;
  $$('.rw', inner).forEach(r => { if (!first && !keys.includes(r.dataset.k + r.textContent)) r.classList.add('nw'); });
  if (!first) $$('.swap', inner).forEach((e, i) => e.style.setProperty('--d', i * .045)); else $$('.swap', inner).forEach(e => e.classList.remove('swap'));
  const cw = cs.cw, h0 = cw.offsetHeight, w0 = cw.offsetWidth;
  if (old) { old.classList.add('old'); old.style.height = h0 - 2 + 'px'; setTimeout(() => old.remove(), 190); }
  cs.card.appendChild(inner);
  clearTimeout(cs.t); cw.classList.remove('mv'); cw.style.height = 'auto'; inner.style.height = 'auto';
  const h1 = inner.offsetHeight + 2; inner.style.height = '';
  if (first) { cw.style.width = w + 'px'; cw.style.top = top + 'px'; }
  else {
    cw.classList.remove('enter'); cw.style.height = h0 + 'px'; cw.style.width = w0 + 'px'; void cw.offsetHeight;
    cw.classList.add('mv'); cw.style.height = h1 + 'px'; cw.style.width = w + 'px'; cw.style.top = top + 'px';
    cs.t = setTimeout(() => { cw.classList.remove('mv'); cw.style.height = 'auto'; }, 540);
  }
  const bl = $('.bl', cs.el); bl.innerHTML = below ? `<div class="e" style="--d:.5;position:absolute;left:0;right:0;top:${top + h1 + 36}px;display:flex;justify-content:center">${below}</div>` : '';
  return inner;
}

/* ---------------------------------------------------------------- 1 sign up */
function signup() {
  header('none'); setScene('orbit');
  const s = free(`<div class="su col"><h1 class="h1 e">Find the people who can<br>move your work forward</h1><p class="sub e" style="--d:.06;margin-top:24px">Sign up in seconds. Your first search is free.</p>
    <form class="form e" style="--d:.12"><div class="soc"><button type="button" class="btn sec" data-a="linkedin">${ic('linkedin')}Continue with LinkedIn</button><button type="button" class="btn sec" data-a="google"><span class="im-google"></span>Continue with Google</button></div>
    ${S.liErr ? '<p class="errt" role="alert">LinkedIn sign-in didn’t finish. Try again or choose another way.</p>' : ''}
    <div class="or">or</div>
    <div class="mail"><input id="email" type="email" aria-label="Work email" placeholder="Work email" autocomplete="off" value="${esc(S.email)}">${pri('Continue with email', 'email', 'type="submit"')}</div>
    <p class="s14">By continuing, you agree to our <u>Terms</u> and <u>Privacy Policy</u>.</p></form></div>`);
  const i = $('#email', s), b = $('.mail .btn', s), ok = () => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(i.value.trim());
  const up = () => { S.email = i.value; b.disabled = !ok(); }; up(); i.addEventListener('input', up);
  $('form', s).addEventListener('submit', e => { e.preventDefault(); if (ok()) go(flow.id === 'email' ? 'inbox' : 'overview'); });
}
function inbox() {
  header('none'); setScene('orbit');
  const s = free(`<div class="inbox col"><h1 class="h1 e">Check your inbox</h1><p class="sub e" style="--d:.06;margin-top:24px">We sent a sign-in link to <b>${esc(S.email)}</b>. Open it to continue.</p>
    ${S.known ? `<div class="e" style="--d:.12;margin-top:28px">${pri('Open Gmail', 'mail')}</div>` : ''}
    <p class="s14 e" style="--d:.18;margin-top:${S.known ? 24 : 40}px">Didn’t get it? <span id="rs"></span></p><button class="lnk e" data-a="diff" style="--d:.22;margin-top:23px">Use a different email</button></div>`);
  let n = 30; const d = () => { $('#rs', s).innerHTML = n > 0 ? `Resend the link in ${n} s` : '<button class="lnk" data-a="resend">Resend the link</button>'; };
  d(); timers.push(setInterval(() => { if (n > 0) { n--; d(); } }, 1000));
}
function permission() {
  if (cur0 !== 'signup' || !scr) signup();
  scr.appendChild(el(`<div class="modal"><div class="ov"></div><div class="win" role="dialog" aria-label="LinkedIn asks for permission"><p class="s14">linkedin.com</p><span style="width:32px;height:32px" class="big">${window.IC.linkedin.replace('width="16" height="16"', 'width="32" height="32"')}</span>
    <p class="b16">Articuler wants to use your LinkedIn account</p><div class="acc"><span class="ph ph-emily" style="width:40px;height:40px;border-radius:50%"></span><div><p class="b16">Emily Carter</p><p class="s14">linkedin.com/in/emily-carter</p></div></div>
    <div style="display:flex;flex-direction:column;gap:12px"><p class="b16">Articuler will get:</p>${['Your name and photo', 'Your email', 'Link to your profile'].map(t => `<p class="acs"><span class="ck">${TICK}</span>${t}</p>`).join('')}</div>
    <div style="display:flex;gap:12px;justify-content:flex-end">${sec('Cancel', 'licancel')}<button class="btn pri flat" data-a="allow">Allow</button></div></div></div>`));
}
function found() {
  S.two = true; S.prof = 'li'; header('none'); setScene('out');
  readCard('Great, we found you!', 'Your profile comes from LinkedIn. Nothing to fill in.', pri('Continue', 'overview'));
  phase(0, true); later(() => phase(1), 550); later(() => phase(2), 950); later(() => phase(3), 1350); later(() => phase(4), 1750);
  if (reduced) phase(4);
}

/* ---------------------------------------------------------------- 2 overview */
const score = (v, d) => `<div class="score" style="--v:${v};--d:${d}" data-n="${v}"><svg viewBox="0 0 44 44"><circle class="tk" cx="22" cy="22" r="20.5"/><circle class="pg2" cx="22" cy="22" r="20.5" pathLength="100"/><g class="dt"><circle cx="22" cy="1.5" r="2.5"/></g></svg><span>0</span><i class="okk"><svg viewBox="1 1 18 18"><path d="M6.64 10.24L8.88 12.48L13.36 7.52"/></svg></i></div>`;
const person = (ph, n, r, sc = '') => `<div class="ps"><span class="ph ph-${ph}"></span><div class="tx"><p class="b16">${n}</p><p class="s14">${r}</p></div>${sc}</div>`;
const reason = (i, b, t) => `<div class="rs"><span class="tile t32">${ic(i)}</span><div><b>${b}</b><span>${t}</span></div></div>`;
const wire = (d, x1, y1, x2, y2, t, hi) => `<path class="b ${hi ? 'hi' : ''}" pathLength="1" d="${d}" style="--d:${t}"/><path class="t" d="M${x1} ${y1}h7" style="--d:${t}"/><path class="t" d="M${x2 - 7} ${y2}h7" style="--d:${t + .4}"/><path class="p" pathLength="1" d="${d}" style="--d:${t}"/>`;
const curve = (x1, y1, x2, y2) => { const m = (x1 + x2) / 2; return y1 === y2 ? `M${x1} ${y1}H${x2}` : `M${x1} ${y1}C${m} ${y1} ${m} ${y2} ${x2} ${y2}`; };
const W = (x1, y1, x2, y2, t, hi) => wire(curve(x1, y1, x2, y2), x1, y1, x2, y2, t, hi);
const svgl = h => `<svg class="ln" viewBox="0 0 1048 348" aria-hidden="true">${h}</svg>`;
const at = (x, y, d, c, h, st = '') => `<div class="x ${c}" style="left:${x}px;top:${y}px;--d:${d};${st}">${h}</div>`;
const cnd = (a, b, x) => `<div class="cnd">${x ? '' : '<i class="cb"></i>'}<i class="c sk"></i><div class="bars"><i class="sk" style="width:${a}px"></i><i class="sk" style="width:${b}px;opacity:.6"></i></div></div>`;
const SCENES = [
  ['Find sales leads', 'Buyers who need you', () => at(80, 76, .1, 'pm bxs', ic('spark') + 'Who just hired a head of support?', '--fx:-18px;--fy:0') + at(95, 150, .2, 'pm bxs', ic('spark') + 'Which teams grew this quarter?', '--fx:-18px;--fy:0') + at(86, 224, .3, 'pm bxs', ic('spark') + 'Who has a new budget for tools?', '--fx:-18px;--fy:0')
    + svgl(W(400, 101, 480, 162, .6) + W(400, 174, 480, 174, .7) + W(400, 249, 480, 186, .8) + W(552, 174, 614, 174, 1.25))
    + at(488, 146, .45, 'blk brand', '<span class="im-logo"></span>', 'width:56px;height:56px;--fy:0')
    + at(622, 62, 1.45, 'mc bxs', person('smei', 'Mei Tanaka', 'Head of Support, Harbor', score(96, 1.45)) + '<div class="dv"></div>' + reason('spark16', 'Why now', 'Her team needs new tools'), 'width:340px;--fx:18px;--fy:0') + at(622, 212, 1.6, 'mc bxs', person('somar', 'Omar Haddad', 'Head of Operations, Tally', score(92, 1.6)), 'width:340px;--fx:18px;--fy:0')],
  ['Raise capital', 'Investors who fit', () => at(106, 105, .1, 'sbx bxs', `<div class="sfl"><span class="typ">Investors for my AI startup</span><i class="car"></i><span class="tile">${ic('up')}</span></div><div class="tg">${['Seed stage', 'AI tools', 'New York'].map((t, i) => `<span style="--d:${1.4 + i * .1}">${t}${ic('x10')}</span>`).join('')}</div>`, 'width:404px')
    + svgl(W(518, 174, 604, 174, 1.95))
    + at(612, 72, 2.2, 'mc bxs', person('slaura', 'Laura Bennett', 'Partner, Northstar', score(96, 2.2)) + '<div class="dv"></div>' + reason('bars', 'Right stage', 'Leads seed rounds') + '<div class="dv"></div>' + reason('spark', 'Right focus', 'Backed four AI tools'), 'width:330px;--fx:18px;--fy:0')],
  ['Find talent', 'People to hire', () => at(314, 35, .1, 'mc bxs', `<p class="b16" style="padding:13px 19px 10px">Shortlist</p>${[[128, 88], [100, 120], [140, 76], [112, 96]].map(a => '<div class="dv"></div>' + cnd(...a)).join('')}`, 'width:420px;overflow:hidden')
    + at(274, 133, .75, 'mc bxs bf', `<div class="ps" style="padding:13px 19px"><span class="ck">${TICK}</span><span class="ph ph-sclaire"></span><div class="tx"><p class="b16">Claire Nolan</p><p class="s14">Product Designer, 6 years in SaaS</p></div>${score(94, 1)}</div>`, 'width:500px;--fy:0;--fx:0')
    + `<div class="flt" style="position:absolute;left:700px;top:24px;--d:1.5"><div><div class="blk" style="width:48px;height:48px;border-radius:13px;rotate:8deg">${ic('cv')}</div></div></div>`],
  ['Find a partner', 'People to build with', () => at(196, 65, .1, 'mc bxs', person('syou', 'You', 'Your company') + '<div class="dv"></div>' + reason('users', 'You bring', 'Retail customers'), 'width:308px;--fx:-60px;--fy:0') + at(544, 65, .2, 'mc bxs', person('stheo', 'Theo Lang', 'Founder, Parcel') + '<div class="dv"></div>' + reason('globe', 'Theo brings', 'A delivery network'), 'width:308px;--fx:60px;--fy:0')
    + `<div style="position:absolute;left:496px;top:107px;animation:pop .6s .85s both"><span class="tile" style="width:56px;height:56px;border-radius:16px;box-shadow:inset 0 1px 0 rgba(255,255,255,.25),0 8px 24px var(--sh-l)">${ic('link')}</span></div>`
    + at(396, 233, 1.25, 'bxs', `<span class="tile t32">${ic('tick')}</span>Your products fit together`, 'display:flex;align-items:center;gap:10px;padding:7px 15px 7px 7px;border-radius:14px;white-space:nowrap;--fy:-16px')],
  ['Find a job', 'People who hire you', () => svgl(W(204, 162, 338, 72, .45, 1) + W(204, 174, 355, 174, .55) + W(204, 186, 344, 276, .65) + W(563, 72, 704, 162, 1.15, 1) + W(545, 174, 704, 174, 1.25) + W(557, 276, 704, 186, 1.35))
    + at(92, 126, .1, 'ph ph-syou you', '', '--fy:0') + at(115, 234, .25, 'tagb', 'You')
    + [[346, 40.5, .75, 'cap', 'Michigan alumni', 'Class of 2018', 'hi'], [363, 142.5, .85, 'brief', 'Ex-Shopify', 'Platform team'], [352, 244.5, .95, 'users', 'Shared mentor', 'David Lin']].map(a => at(a[0], a[1], a[2], 'pth bxs ' + (a[6] || ''), `<span class="tile">${ic(a[3])}</span><div><p class="b16">${a[4]}</p><p class="s14">${a[5]}</p></div>`, '--fy:0;--fx:-14px')).join('')
    + at(712, 48, 1.5, 'mc bxs', `<div style="padding:17px;display:flex;flex-direction:column;gap:14px"><div style="display:flex;justify-content:space-between;align-items:center;font-size:14px"><span style="display:flex;gap:8px;align-items:center;color:var(--t2)"><b style="width:24px;height:24px;border-radius:7px;background:var(--btn);color:var(--btn-t);display:grid;place-items:center;font-weight:500">D</b>Dray</span><span class="dotp" style="padding:3px 10px 3px 8px;border-radius:99px;background:var(--stat);color:var(--stat-t)">Hiring now</span></div><span class="ph ph-sjason" style="width:64px;height:64px;border-radius:50%"></span><div><p class="b16">Jason Miller</p><p class="s14">Engineering Manager</p></div><p class="s14 dotp" style="padding:8px 12px;border-radius:10px;background:var(--chip);color:var(--t-accent)">3 warm paths found</p></div>`, 'width:248px;--fx:18px;--fy:0')],
  ['Get advice', 'Experts to ask', () => `<svg class="ln" viewBox="0 0 1048 348">${[210, 300].map((r, i) => `<circle cx="524" cy="174" r="${r}" fill="none" stroke="var(--t1)" stroke-opacity=".14" stroke-width="2" stroke-linecap="round" stroke-dasharray="0 11" style="transform-origin:524px 174px;animation:spin ${i ? 200 : 140}s linear infinite ${i ? 'reverse' : ''}"/>`).join('')}</svg>`
    + at(336, 24, .1, 'bxs', `<span class="blk" style="width:36px;height:36px;border-radius:50%">${ic('spark')}</span>Experts who grew a team to 40<span class="b14" style="padding:5px 12px 6px;border-radius:99px;color:#fff;line-height:21px;background:linear-gradient(var(--accent-top),var(--accent))">Advice</span>`, 'display:flex;align-items:center;gap:12px;padding:5px 7px 5px 5px;border-radius:99px;white-space:nowrap')
    + at(254, 86, .35, 'mc bxs', [['syou', 'You', 'to Rachel Brooks', 'Mon 10:24', 'How did you grow your team from 5 to 40?', .7], ['srachel', 'Rachel Brooks', 'VP of Sales, Cedar', 'Mon 12:31', 'Two leads first, then one team at a time. Free Thursday?', 2.1]].map((m, i) => `${i ? '<div class="dv"></div>' : ''}<div style="position:relative;padding:15px 19px;display:flex;flex-direction:column;gap:10px"><div style="display:flex;align-items:center;gap:12px"><span class="ph ph-${m[0]}" style="width:36px;height:36px;border-radius:50%;animation:pop .4s ${i ? 1.1 : .55}s both"></span><span style="flex:1;display:flex;gap:8px;align-items:center;animation:fade .4s ${m[5]}s both"><b class="b16">${m[1]}</b><span class="s14">${m[2]}</span></span><span class="s14" style="animation:fade .4s ${m[5]}s both">${m[3]}</span></div>${i ? '<div class="typing" style="top:29px"><i></i><i></i><i></i></div>' : ''}<p style="animation:fx .5s ${m[5] + .08}s var(--ease) both">${m[4]}</p>${i ? `<p class="s14" style="display:flex;gap:8px;align-items:center;animation:fx .5s 2.4s var(--ease) both"><span class="ck" style="width:16px;height:16px;border-radius:50%;background:linear-gradient(var(--accent-top),var(--accent))"><svg viewBox="0 0 20 20" width="14" height="14"><path d="M5.5 10L8.74 13.24L14.5 6.76"/></svg></span>Replied 2h later</p>` : ''}</div>`).join(''), 'width:540px')
    + `<div class="flt" style="position:absolute;left:773px;top:258px;--d:2.4"><div><div class="blk" style="width:48px;height:48px;border-radius:13px;rotate:-8deg">${ic('bulb')}</div></div></div>`]
];
const OV = 6000; let ov = null;
function overview(i = 0, hold) {
  header('steps', 0); setScene('out');
  const s = free(`<div class="ovh col"><h1 class="h2 e">We find people for any goal</h1><p class="sub e" style="--d:.05">Pick a goal, answer up to three questions, and meet your first matches.</p></div>
    <div class="scn e" style="--d:.1"><div class="canvas"></div></div>
    <div class="goals e" style="--d:.16">${SCENES.map((g, n) => `<button data-a="scene" data-i="${n}"><i></i><b>${g[0]}</b><span>${g[1]}</span></button>`).join('')}</div>
    <div class="go e" style="--d:.22">${pri('Choose your goal', 'goal')}</div>`);
  ov = { i: -1, t: 0, run: !hold && !reduced, s, over: false };
  const g = $('.goals', s); g.addEventListener('pointermove', () => { ov.over = true; }); g.addEventListener('pointerleave', () => { ov.over = false; });
  later(() => playScene(i, hold), 260);
}
function playScene(i, full) {
  if (!ov) return;
  ov.i = i; ov.t = full ? OV : 0;
  const cv = $('.canvas', ov.s); $$('.scene', cv).forEach(o => { o.classList.add('off'); setTimeout(() => o.remove(), 300); });
  const n = el(`<div class="scene">${SCENES[i][2]()}</div>`); if (ov.go) n.style.animation = 'fade .01s .16s both'; ov.go = 1; cv.appendChild(n);
  $$('.score', n).forEach(s => { const to = +s.dataset.n, t0 = performance.now() + (parseFloat(getComputedStyle(s).getPropertyValue('--d')) + .35) * 1000, o = $('span', s); if (reduced) { o.textContent = to; return; } const f = t => { const u = clamp((t - t0) / 1000, 0, 1); o.textContent = Math.round(to * (1 - (1 - u) ** 3)); if (u < 1 && o.isConnected) requestAnimationFrame(f); }; requestAnimationFrame(f); });
  $$('.goals button', ov.s).forEach((b, k) => { b.classList.toggle('on', k === i); b.setAttribute('aria-pressed', k === i); });
}
function ovTick(dt) {
  if (!ov || cur !== 'overview' || ov.i < 0) return;
  if (ov.run && !ov.over) { ov.t += dt * 1000; if (ov.t >= OV) playScene((ov.i + 1) % SCENES.length); }
  const b = $('.goals .on i', ov.s); if (b) b.style.transform = `scaleX(${clamp(ov.t / OV, 0, 1).toFixed(4)})`;
}

/* ---------------------------------------------------------------- 3-6 goal and questions */
const chip = (t, on, a) => a === 'pickgoal' ? `<button class="chip one ${on ? 'on' : ''}" data-a="${a}" data-v="${esc(t)}" aria-pressed="${on}">${t}</button>` // one answer: no tick
  : `<button class="chip ${on ? 'on' : ''}" data-a="${a}" data-v="${esc(t)}" aria-pressed="${on}"><i><svg width="12" height="18" viewBox="0 0 12 18"><path d="M.5 9L4.46 12.96L11.5 5.04"/></svg></i>${t}</button>`;
const own = (v, id) => `<label class="own swap">${ic('spark')}<input id="${id}" aria-label="Your own answer" placeholder="Or type your own answer" autocomplete="off" value="${esc(v)}"><button class="ic" type="button" data-a="mic" aria-label="Answer by voice">${window.IC.mic}</button></label>`;
/* Answer by voice. A prototype can't reach the microphone, so the words are samples; the states are the real ones. */
const SAID = { 'own-goal': 'Meet founders building AI tools for online stores', 'own-stage': 'Small teams, up to 50 people', 'own-loc': 'Denver or remote in the US', 'own-who': 'Recruiters who hire platform engineers' };
let vc = null;
const BLOCKED = 'Your microphone is blocked. Allow it in the browser, or type your answer.';
function micBlocked(f) {
  const o = f.nextElementSibling; if (o && o.classList.contains('errt')) o.remove();
  f.after(el(`<p class="errt swap" role="alert">${BLOCKED}</p>`));
}
function listen(f, hold) { // hold: 'listen' or 'words' keeps a state still for the preview
  stopListen(); const i = $('input', f), e = f.nextElementSibling; if (e && e.classList.contains('errt')) e.remove();
  const v = vc = { f, i, before: i.value.trim(), words: SAID[i.id].split(' '), n: 0, t: hold === 'words' ? 4 : 0, talk: false, ph: i.placeholder, tm: [] };
  v.box = el(`<span class="vc"><span class="wave" aria-hidden="true">${'<b></b>'.repeat(12)}</span><span class="tm">0:0${v.t}</span><button type="button" class="stop" data-a="micstop" aria-label="Stop"><u></u></button></span>`);
  f.classList.add('rec'); f.append(v.box); i.readOnly = true; i.placeholder = 'Listening…';
  const say = () => { v.n++; i.value = [v.before, ...v.words.slice(0, v.n)].filter(Boolean).join(' '); i.dispatchEvent(new Event('input')); i.scrollLeft = i.scrollWidth; };
  const bars = $$('b', v.box);
  v.tm.push(setInterval(() => bars.forEach((b, k) => { b.style.height = (v.talk && !reduced ? 5 + Math.random() * (k % 3 ? 17 : 11) : 4 + (Math.random() > .8 ? 2 : 0)) + 'px'; }), 110));
  v.tm.push(setInterval(() => { v.t++; $('.tm', v.box).textContent = `${v.t / 60 | 0}:${String(v.t % 60).padStart(2, '0')}`; }, 1000));
  if (hold === 'listen') return;
  if (hold === 'words') { v.talk = true; while (v.n < 5) say(); return; }
  const next = () => { v.talk = true; say(); v.tm.push(setTimeout(v.n < v.words.length ? next : () => { v.talk = false; v.tm.push(setTimeout(() => stopListen(true), 1300)); }, 190 + v.words[v.n - 1].length * 32)); };
  v.tm.push(setTimeout(next, 1300));
}
function stopListen(focus) {
  if (!vc) return; const v = vc; vc = null; v.tm.forEach(t => { clearTimeout(t); clearInterval(t); });
  v.box.remove(); v.f.classList.remove('rec'); v.i.readOnly = false; v.i.placeholder = v.ph;
  if (focus && v.i.isConnected) { v.i.focus({ preventScroll: true }); v.i.setSelectionRange(v.i.value.length, v.i.value.length); }
}
const row = (icn, k, v, a) => `<button class="rw" data-a="${a}" data-k="${k}">${ic(icn)}<span class="k">${k}</span><span class="v">${esc(v)}</span>${ic('edit')}</button>`;
function rows(n) { let h = row('person', 'Looking for', goalText(), 'goal'); for (let i = 0; i < n; i++) { const v = join(QS[i].k); if (v) h += row(QS[i].icon, QS[i].row, v, 'q' + (i + 1)); } return `<div class="rows">${h}</div>`; }
function goal() {
  S.searching = false; header('steps', 0); setScene('side', { step: 0, now: jumped });
  const c = card({ title: 'Choose your goal', sub: 'Then up to three quick questions to make the search precise.', top: 239,
    body: `<div class="q swap"><div class="qt">${ic('person')}What are you looking for?</div><p class="s14 d">Pick one goal.</p></div><div class="chips swap" style="max-width:640px">${Object.keys(GOALS).map(g => chip(g, !S.goalOwn && S.goal === g, 'pickgoal')).join('')}</div>${own(S.goalOwn, 'own-goal')}`,
    foot: sec('Back', 'overview', 'back') + `<div class="r">${pri('Next', 'q1', goalText() ? '' : 'disabled')}</div>` });
  $('#own-goal', c).addEventListener('input', e => { S.goalOwn = e.target.value; if (S.goalOwn) { S.goal = ''; $$('.chip', c).forEach(b => { b.classList.remove('on'); b.setAttribute('aria-pressed', false); }); } goalFoot(); noErr(e.target); });
  const f = $('.own', c); if (S.voice === 'blocked') micBlocked(f); else if (S.voice) listen(f, S.voice);
}
const noErr = i => { const e = i.closest('.own').nextElementSibling; if (e && e.classList.contains('errt')) e.remove(); };
const goalFoot = () => { const b = $('.inner:not(.old) .foot .pri'); if (b) b.disabled = !goalText(); header('steps', 0); };
const qFoot = n => { const any = answer(QS[n].k).length; return n === 2 ? pri('Find my matches', 'find') : sec('Find my matches', 'find') + (any ? pri('Next question', 'q' + (n + 2)) : sec('Skip this question', 'q' + (n + 2))); };
function question(n) {
  const q = QS[n]; S.searching = false; header('steps', 1); setScene('side', { step: n + 1, now: jumped });
  const c = card({ title: 'Refine your matches', sub: S.back === 'q' ? 'Welcome back. Your answers are still here.' : 'The more you answer, the more accurate your matches.', top: 239,
    body: `${rows(n)}<div class="q swap"><div class="qt">${ic(q.icon)}${q.t}<span class="s14">Question ${n + 1} of 3</span></div><p class="s14 d">${q.d}</p></div><div class="chips swap">${q.o.map(o => chip(o, S[q.k].includes(o), 'pick')).join('')}</div>${own(S.own[q.k], 'own-' + q.k)}`,
    foot: sec('Back', n ? 'q' + n : 'goal', 'back') + `<div class="r" data-any="${+!!answer(q.k).length}">${qFoot(n)}</div>` });
  $('#own-' + q.k, c).addEventListener('input', e => { S.own[q.k] = e.target.value; qUp(n); noErr(e.target); });
}
function qUp(n) { const r = $('.inner:not(.old) .foot .r'), any = +!!answer(QS[n].k).length; if (!r || +r.dataset.any === any) return; r.dataset.any = any; if (n < 2) { r.innerHTML = qFoot(n); r.lastElementChild.classList.add('nw'); } }

/* ---------------------------------------------------------------- 7 search */
function find() {
  const alone = S.two || S.prof === 'none', now = jumped;
  S.searching = true; if (!S.count) S.count = 180; S.rate = alone ? 760 : 330; if (S.note === 'slow') S.rate = 20;
  header('none'); pillText('Finding your matches', liveText()); pillShow(true, now); setScene('ring', { now });
  free(`<div class="find col"><p class="e" style="--d:.25">${esc(findText())}</p><p class="s14 e" style="--d:.32">${S.note === 'slow' ? 'This is taking longer than usual. We’re still looking.' : S.back === 'run' ? 'Welcome back. Your search is still running.' : alone ? 'It takes about a minute.' : 'It takes about a minute. You can add your profile while we search.'}</p></div>`);
  if (S.note === 'slow') return;
  later(() => {
    leave(scr); scr = null; $('#rings').classList.remove('on');
    if (alone) { S.found = true; pillText('6 matches found', '', true); }
    later(() => { setScene('gather'); onGather = () => { if (alone) later(() => go('ready'), 420); else { S.count = Math.max(S.count, 1240); later(() => go('profile'), 170); } }; if (reduced) { P.forEach(c => { c.mode = 'off'; }); onGather = null; later(() => go(alone ? 'ready' : 'profile'), 200); } }, alone ? 650 : 0);
  }, alone ? 3600 : 2600);
}
function failed() {
  S.searching = false; header('steps', 1); setScene('side', { step: 3, now: jumped }); pillHide();
  card({ title: 'Your search didn’t finish', sub: 'Your answers are saved. Trying again is free.', top: 239, body: rows(3), foot: sec('Change answers', 'q3', 'back') + `<div class="r">${pri('Try again', 'find')}</div>` });
}
const liveText = () => S.nolive ? 'Usually takes about a minute' : `${fmt(S.count)} of 4,800 checked`;
function searchTick(dt) {
  if (!S.searching || S.found) return;
  S.count = Math.min(4800, S.count + S.rate * dt * (.5 + Math.abs(Math.sin(T * 2.3)) * .8));
  if (S.count >= 4800 && (cur === 'profile' || cur === 'isyou' || cur === 'nobody' || cur === 'lierr' || cur === 'read')) { S.found = true; pillState(); return; }
  if (pill.tO && !pillEl.classList.contains('found')) pillText('Finding your matches', liveText());
}
function pillState() { // what the small pill says
  if (!S.found) return pillText('Finding your matches', liveText());
  pillText('6 matches found', cur === 'read' ? (S.phase >= 4 ? 'Opening them now' : 'We’ll open them when your profile is ready') : { btn: 'View matches' }, true); pill.vb += .9;
}

/* ---------------------------------------------------------------- 8 profile */
const ROLL = [['lead2', 'see who fits you'], ['person', 'know who to look for'], ['spark16', 'improve your matches']]; // "We need your profile to" stays still, the icon and the end change
function rolling() {
  const r = $('.roll'); if (!r) return; const sets = ['.ri', '.re'].map(q => $$(q + ' .l', r)), end = $('.re', r); let n = 0;
  const show = k => { sets.forEach(l => l.forEach((s, i) => { s.classList.toggle('up', i === (k + 2) % 3 && n > 0); s.classList.toggle('on', i === k); })); end.style.width = sets[1][k].offsetWidth + 'px'; };
  show(0); if (reduced) return;
  const t = setInterval(() => { if (!r.isConnected || ++n > 6 || r.dataset.stop) return clearInterval(t); show(n % 3); }, 2200); timers.push(t);
}
const fld = (id, l, ph, v, bad) => `<label class="fld ${bad ? 'bad' : ''}">${l}<span class="in"><input id="${id}" placeholder="${ph}" autocomplete="off" value="${esc(v)}"></span></label>`;
const TILE = `<span class="tile"><span style="display:grid;place-items:center;transform:scale(.91)">${ic('cv')}</span></span>`;
function tabBody() {
  if (S.tab === 'li') return `${fld('li-link', 'LinkedIn link', 'linkedin.com/in/your-name', S.link, S.bad === 'all')}<div class="or">or</div><div class="two">${fld('li-name', 'First and last name', 'e.g. Emily Carter', S.name)}${fld('li-comp', 'Current or last company', 'e.g. Stackline', S.comp, S.bad === 'comp')}</div>${S.bad ? `<p class="errt" role="alert">${S.bad === 'all' ? 'Paste your LinkedIn link, or add your name and company.' : `Add your current or last company, so we find the right ${esc((S.name || 'Emily').split(' ')[0])}.`}</p>` : ''}`;
  if (S.cv === 'up' || S.cv === 'ok') return `<div class="file ${S.cv === 'up' ? 'up' : ''}">${TILE}<div class="tx"><p class="b16">Emily_Carter_Resume.pdf</p><p class="s14" id="upt">${S.cv === 'up' ? 'Uploading, 0 of 240 KB' : 'PDF, 240 KB'}</p><div class="pg"><div><i></i></div></div></div><button data-a="rmcv" aria-label="Remove file">${window.IC.close}</button></div>`;
  return `<div class="drop ${S.cv === 'over' ? 'over' : ''}" role="button" tabindex="0" data-a="upload"><svg class="bd"><rect x=".75" y=".75" width="calc(100% - 1.5px)" height="calc(100% - 1.5px)" rx="12"/></svg>${TILE}<p class="b14">${S.cv === 'over' ? '<span style="color:var(--t-accent)">Drop your resume here</span>' : '<span style="color:var(--t-accent)">Upload your resume</span> or drag it here'}</p><p class="s14">PDF file, up to 15 MB</p></div>${S.cv === 'big' ? '<p class="errt" role="alert">This file is over 15 MB. Add a smaller PDF.</p>' : ''}`;
}
const pFoot = () => `<p class="s14">You can edit your profile anytime.</p><div class="r">${sec('Skip for now', 'skip')}${S.tab === 'li' ? pri('Find my profile', 'findme') : S.cv === 'ok' ? pri('Read my resume', 'readcv') : ''}</div>`;
function profile() {
  S.searching = true; S.rate = S.fast ? 2600 : 62; if (S.count < 1240) S.count = 1240;
  header('steps', 2); setScene('off'); pillShow(false, jumped); if (S.found) pillState(); else pillText('Finding your matches', liveText());
  const c = card({ title: 'Add your profile for better matches', badge: `<div class="roll" role="img" aria-label="We need your profile to see who fits you, know who to look for and improve your matches"><span class="ri">${ROLL.map(r => `<span class="l">${ic(r[0])}</span>`).join('')}</span>We need your profile to<span class="re">${ROLL.map(r => `<span class="l">${r[1]}</span>`).join('')}</span></div>`, top: 250,
    body: `<div class="src"><div class="tabs ${S.tab === 'cv' ? 'cv' : ''}" role="tablist"><span class="th"></span><button role="tab" class="${S.tab === 'li' ? 'on' : ''}" data-a="tab" data-v="li">${ic('linkedin')}LinkedIn</button><button role="tab" class="${S.tab === 'cv' ? 'on' : ''}" data-a="tab" data-v="cv">${ic('file', 'f')}Resume</button></div><div class="pb">${tabBody()}</div></div>`, foot: pFoot() });
  rolling(); bindProfile(c);
}
function bindProfile(c) {
  [['li-link', 'link'], ['li-name', 'name'], ['li-comp', 'comp']].forEach(([i, k]) => { const f = $('#' + i, c); if (!f) return; f.addEventListener('input', () => { const r = $('.roll'); if (r) r.dataset.stop = 1; S[k] = f.value; if (S.bad) { S.bad = ''; $$('.fld', c).forEach(x => x.classList.remove('bad')); $$('.errt', c).forEach(x => x.remove()); } }); f.addEventListener('keydown', e => { if (e.key === 'Enter') ACT.findme(); }); });
  if (S.tab === 'li' && !S.link && !S.name && !S.bad) later(() => { const f = $('#li-link', c); if (f && f.isConnected) f.focus({ preventScroll: true }); }, 900);
  const d = $('.drop', c); if (d) { ['dragenter', 'dragover'].forEach(n => d.addEventListener(n, e => { e.preventDefault(); d.classList.add('over'); })); d.addEventListener('dragleave', () => d.classList.remove('over')); d.addEventListener('drop', e => { e.preventDefault(); const f = e.dataTransfer.files[0]; f && f.size > 15 * 1048576 ? (S.cv = 'big', upProfile()) : upload(); }); d.addEventListener('keydown', e => { if (e.key === 'Enter') ACT.upload(); }); }
}
function upProfile() { // change only the lower part of the form, the card follows with its height
  const c = $('.inner:not(.old)', cs.card), pb = $('.pb', c), cw = cs.cw; clearTimeout(cs.t);
  const h0 = cw.offsetHeight, p0 = pb.offsetHeight;
  $('.tabs', c).classList.toggle('cv', S.tab === 'cv'); $$('.tabs button', c).forEach(b => b.classList.toggle('on', b.dataset.v === S.tab));
  pb.innerHTML = tabBody(); $('.foot', c).innerHTML = pFoot(); [...pb.children].forEach((e, i) => { e.classList.add('swap'); e.style.setProperty('--d', i * .05 - .06); });
  cw.classList.remove('mv'); cw.style.height = 'auto'; const h1 = cw.offsetHeight, p1 = pb.offsetHeight;
  if (Math.abs(h1 - h0) > 1) { cw.style.height = h0 + 'px'; void cw.offsetHeight; cw.classList.add('mv'); cw.style.height = h1 + 'px'; const s = $('.src', c); s.animate([{ height: s.offsetHeight - p1 + p0 + 'px' }, { height: s.offsetHeight + 'px' }], { duration: 500, easing: 'cubic-bezier(.2,.8,.2,1)' }); cs.t = setTimeout(() => { cw.classList.remove('mv'); cw.style.height = 'auto'; }, 540); }
  bindProfile(c);
}
function upload(stop) {
  S.tab = 'cv'; S.cv = 'up'; upProfile(); let k = 0; const t0 = performance.now() + 250;
  const f = () => { if (cur !== 'profile' || S.cv !== 'up') return; k = clamp((performance.now() - t0) / 1500, 0, stop ? .64 : 1); const i = $('.pg i'); if (i) { i.style.width = k * 100 + '%'; $('#upt').textContent = `Uploading, ${Math.round(k * 240)} of 240 KB`; } if (k < 1) return requestAnimationFrame(f); later(() => { S.cv = 'ok'; $('.file').classList.remove('up'); $('#upt').textContent = 'PDF, 240 KB'; const c = $('.inner:not(.old)'); $('.foot', c).innerHTML = pFoot(); $('.foot .pri', c).classList.add('nw'); }, 250); };
  requestAnimationFrame(f);
}
function overDemo() { // state "a file is held over the field"
  S.tab = 'cv'; S.cv = 'over'; profile();
  later(() => { const g = el(`<div class="ghost" style="left:880px;top:492px;rotate:-3deg">${TILE.replace('class="tile"', 'class="tile" style="width:36px;height:36px;border-radius:9px"')}Emily_Carter_Resume.pdf<svg class="cur" width="18" height="20" viewBox="0 0 18 20"><path d="M2 1l14 8-6.2 1.6L6.6 17z" fill="#0f0f0f" stroke="#fff" stroke-width="1.4"/></svg></div>`); cs.el.appendChild(g); if (!reduced) g.animate([{ transform: 'translate(220px,150px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 900, easing: 'cubic-bezier(.2,.8,.2,1)' }); }, jumped ? 100 : 500);
}
function isyou() {
  S.searching = true; S.rate = 62; header('steps', 2); setScene('off'); pillShow(false, jumped); pillState();
  card({ title: 'Is this you?', sub: `We found ${S.people} people named ${S.name || 'Emily Carter'}.`, top: 241,
    body: `<div class="plist ${S.people > 3 ? 'sc' : ''}">${YOU.slice(0, S.people).map(p => `<div class="pr swap"><span class="ph ph-${p[0]}"></span><div class="tx"><p class="b16">${esc(S.name || 'Emily Carter')}</p><p class="s14">${p[1]}</p><p class="s14">linkedin.com/in/${p[2]}</p></div>${sec('That’s me', 'me')}</div>`).join('')}</div>`,
    foot: sec('None of these is me', 'nobody') + `<div class="r">${sec('Skip for now', 'skip')}</div>` });
}
function nobody() {
  S.searching = true; S.rate = 62; header('steps', 2); setScene('off'); pillShow(false, jumped); pillState();
  card({ title: 'We didn’t find you', sub: `No LinkedIn profile for ${S.name || 'Emily Carter'} at ${S.comp || 'Stackline'}.`, top: 241, body: `<div class="emp swap"><span class="tile">${ic('person')}</span><p class="s14">Check the spelling, or paste your LinkedIn link.</p></div>`, foot: sec('Use my resume', 'usecv') + `<div class="r">${sec('Skip for now', 'skip')}${pri('Try again', 'retryli')}</div>` });
}
function lierr() {
  S.searching = true; S.rate = 62; header('steps', 2); setScene('off'); pillShow(false, jumped); pillState();
  card({ title: 'We couldn’t read your LinkedIn', sub: 'The page may be private. Your search is still running.', top: 241, body: `<div class="emp swap"><span class="tile">${ic('person')}</span><p class="s14">Try again, add your resume, or skip this step.</p></div>`, foot: sec('Use my resume', 'usecv') + `<div class="r">${sec('Skip for now', 'skip')}${pri('Try again', 'retryli')}</div>` });
}

/* ---------------------------------------------------------------- 9 reading the profile */
const STEPS = [['Experience', 'Stackline, Shopify', 106], ['Education', 'University of Michigan', 319], ['About', 'Cloud platform lead', 532]];
function readCard(title, sub, below) {
  return card({ title, sub, w: 640, top: 250, below, body: `<div class="rd swap"><div class="av">${ic('person')}${S.srcCv ? '' : '<span class="ph ph-emily"></span>'}</div><div class="bg ${S.srcCv ? 'f' : ''}">${S.srcCv ? ic('cv') : ic('ligl')}</div><i class="sk s1"></i><i class="sk s2"></i>
    <div class="nm"><div><p class="b16">Emily Carter</p><p class="s14">Infrastructure Engineer</p></div></div><div class="tr"></div><div class="fl"></div>
    ${STEPS.map(s => `<div class="st" style="left:${s[2]}px"><i></i><b>${s[0]}</b><span class="sk"></span><p class="w">Reading</p><p class="vl">${s[1]}</p></div>`).join('')}</div>` });
}
function phase(n, connect) { // 0 connecting, 1..3 the step being read, 4 done
  S.phase = n; const r = $('.inner:not(.old) .rd'); if (!r) return;
  r.classList.toggle('got', n > 0);
  $('.fl', r).style.width = [connect ? 52 : 0, 106, 319, 532, 638][n] + 'px';
  $$('.st', r).forEach((s, i) => { const a = i === n - 1; if (!a) { s.classList.remove('a'); s.classList.toggle('ok', i < n - 1); } else setTimeout(() => { if (S.phase === n) s.classList.add('a'); }, n > 1 && !reduced ? 480 : 80); });
}
function read() {
  const li = !S.srcCv; S.searching = true; header('steps', 2); setScene('off'); pillShow(false, jumped);
  const src = li ? 'linkedin.com/in/emily-carter' : 'Emily_Carter_Resume.pdf';
  S.phase = 0; pillState();
  const title = t => { cs.title = ''; const h = $('.head', cs.el); $$('.new', h).forEach(o => { o.className = 'old'; setTimeout(() => o.remove(), 240); }); h.appendChild(el(`<div class="new"><h1 class="h2">${t[0]}</h1><p class="sub">${t[1]}</p></div>`)); cs.hk = t.join(''); };
  const c0 = li ? 1750 : 500, st = 1150; if (!S.found) { if (S.count < 2100) S.rate = 420; else S.rate = 130; }
  readCard(li ? 'Connecting to LinkedIn' : 'Reading your profile', src);
  requestAnimationFrame(() => requestAnimationFrame(() => phase(0, true)));
  later(() => { if (li) title(['Reading your profile', src]); phase(1); if (!S.found) S.rate = Math.max(60, (4650 - S.count) / 4.2); }, c0);
  later(() => phase(2), c0 + st); later(() => phase(3), c0 + 2 * st);
  later(() => { phase(4); title(['Your profile is ready', li ? 'Added from your LinkedIn.' : 'Added from your resume.']); S.prof = li ? 'li' : 'cv'; }, c0 + 3 * st);
  later(() => { if (!S.found) S.count = 4800; S.found = true; pillState(); }, c0 + 3 * st + 650);
  later(() => go('ready'), c0 + 3 * st + 2500);
}

/* ---------------------------------------------------------------- 12, 13 matches */
function ready() {
  S.found = true; S.searching = true; if (!S.prof) S.prof = 'li';
  const hs = $('.saved[data-h=saved] .av'); hs.className = 'av ' + (S.prof === 'cv' ? 'no' : 'ph ph-emily'); hs.innerHTML = S.prof === 'cv' ? ic('person') : '';
  header(S.prof === 'none' ? 'nopro' : 'saved');
  if (jumped) { pill.m = pill.tm = 1; pill.x = SMALL.x; pill.y = SMALL.y; pill.tO = pill.op = 0; }
  setScene('trio'); pillHide(true);
  free(`<div class="res col"><h1 class="h2 e" style="--d:.38">Your matches are ${S.back === 'ready' ? 'waiting' : 'ready'}</h1><p class="sub e" style="--d:.45">6 ${esc(noun(2))} fit your search. See why each one fits.</p><div class="e" style="--d:.52">${pri('View matches', 'first')}</div></div>`);
}
const M = [['fomar', 'Omar Haddad', 'Head of Infrastructure, Tally', 'Leads a platform team of 12 at Tally, a Series B payments company in New York. Before that he built infrastructure at two startups.', [['Hiring now', 'Opened 2 infrastructure roles on his team last week.'], ['Makes the call', 'Runs the interviews for his team and makes the offer.'], ['Common ground', 'Studied at the University of Michigan, like you.']]],
  ['fjason', 'Jason Miller', 'Engineering Manager, Dray', 'Manages 9 infrastructure engineers at Dray, a Series C logistics company in Austin. He joined as its third engineer.', [['Hiring now', 'Posted a senior infrastructure role 3 days ago.'], ['Makes the call', 'Reads every application for his team himself.'], ['Right stage', 'Series C, a stage you picked.']]]];
function first() {
  header('hide'); setScene('off'); pillHide(); const no = S.prof === 'none', q = 'Engineering leaders hiring for infrastructure';
  if (!S.goal && !S.goalOwn) Object.assign(S, JSON.parse(JSON.stringify(FULL)));
  const s = free(`<div class="full"><aside class="side"><div class="logo"><span class="im-logo"></span>articuler.ai</div><nav>${[['fhome', 'Home'], ['fglobe', 'Global Search'], ['fdir', 'Directory'], ['fcal', 'Event'], ['fusers', 'Contact'], ['fbell', 'Request'], ['fact', 'Tracking'], ['fterm', 'CLI']].map((n, i) => `<button class="${i === 1 ? 'on' : ''}">${ic(n[0])}${n[1]}</button>`).join('')}</nav>
    <div class="cr"><div class="h">${ic('fspark')}Credits<b>50</b></div><div><span>Monthly</span><span>50</span></div><div><span>Add-on</span><span>0</span></div><button>Get More</button><p>Wallet</p></div>
    <div class="us">${no ? `<span class="ph" style="background:#2b2b2d;display:grid;place-items:center">${ic('person')}</span>` : '<span class="ph ph-femily"></span>'}<div><b>${no ? 'Your account' : 'Emily Carter'}</b>Explorer plan</div>${ic('fchev')}</div></aside>
    <main><div class="bn"><b>${no ? 'You have no profile yet' : 'Your profile: 4 of 5 sections'}</b>${no ? 'Add it to get closer matches next time.' : 'Add a short intro and what you can offer to get closer matches next time.'}<button class="ob">${no ? 'Add profile' : 'Finish profile'}</button></div>
    <div class="cols"><section class="lft"><h2>Global Match</h2><div class="pnl">Search for anyone next<div class="ask"><label>${ic('fspk')}<input id="next-search" placeholder="Describe who you want to meet" autocomplete="off"></label><div><button aria-label="Voice">${window.IC.fmic}</button><button aria-label="Search">${window.IC.fup}</button></div></div></div>
    <div class="pnl" style="flex:1"><span style="display:flex;gap:12px;align-items:center">${ic('fhist')}History</span><p class="his">${q}</p><p style="text-align:center;font-size:12px;color:#a1a1aa">No more history</p></div></section>
    <section class="rt"><h3>${q}</h3><div class="scl">Match Scale:${[['Excellent', '#3ecf8e'], ['Good', '#4aa3f5'], ['Fair', '#f5c04a'], ['Low', '#8a8a92']].map(x => `<span style="--c:${x[1]}">${x[0]}</span>`).join('')}</div>
    <div class="lst">${M.map((m, i) => `<article class="mt2" style="--d:${.1 + i * .1}"><span class="ph ph-${m[0]}"></span><div class="bd"><div class="hh"><div><b>${m[1]}${ic('fli')}</b>${m[2]}</div><span class="lv dotp">Excellent</span></div><div><h4>Career Summary</h4><p>${m[3]}</p></div><div class="rrs">${m[4].map((r, k) => no && !i && k === 2 ? ['Right stage', 'Series B, a stage you picked.'] : r).map(r => `<div class="rr">${ic('fcheck')}<div><b>${r[0]}</b>${r[1]}</div></div>`).join('')}</div><div class="ac"><button class="sv" data-a="save">+ Save To Contact</button><button class="ob">${ic('fdec')}Decode</button><button class="ob">${ic('fmail')}Send Cold Email</button></div></div></article>`).join('')}</div>
    <div class="ft"><button>Batch Save Contacts</button><button>Expand this search</button></div></section></div></main></div>`);
  placeFull($('.full', s));
}

/* ---------------------------------------------------------------- routing */
const SCR = { signup, inbox, permission, found, overview: () => overview(S.ov || 0, S.ov), goal, q1: () => question(0), q2: () => question(1), q3: () => question(2), find, failed, profile, over: overDemo, uploading: () => { S.tab = 'cv'; S.cv = 'empty'; profile(); upload(true); }, isyou, nobody, lierr, read, ready, first };
let jumped = false, cur0 = '';
const SEARCHING = { find: 1, profile: 1, over: 1, uploading: 1, isyou: 1, nobody: 1, lierr: 1, read: 1 };
function go(name) {
  clearAll(); stopListen(); cur0 = cur; cur = { over: 'profile', uploading: 'profile' }[name] || name; if (name !== 'overview') ov = null;
  if (!SEARCHING[name] && name !== 'ready' && pill.tO) pillHide();
  if (!SEARCHING[name] && name !== 'ready' && name !== 'first') { S.count = 0; S.found = false; S.searching = false; }
  hover = null; SCR[name](); syncBar(name);
}
const ACT = {
  linkedin() { S.liErr = false; if (flow.id !== 'linkedin' && flow.id !== 'errors') setFlow('linkedin', false); go('permission'); },
  google() { go('overview'); }, email() {}, mail() { go('overview'); }, resend() { go('inbox'); },
  diff() { go('signup'); later(() => { const e = $('#email'); if (e) { e.focus(); e.select(); } }, 500); },
  licancel() { S.liErr = true; const m = $('.modal'); m.classList.add('leave'); later(() => go('signup'), 200); },
  allow() { const m = $('.modal'); m.classList.add('leave'); later(() => go('found'), 180); },
  overview() { S.ov = 0; go('overview'); }, scene(b) { ov.run = false; playScene(+b.dataset.i, true); }, goal() { go('goal'); },
  pickgoal(b) { S.goalOwn = ''; const i = $('#own-goal'); if (i) i.value = ''; S.goal = S.goal === b.dataset.v ? '' : b.dataset.v; $$('.inner:not(.old) .chip').forEach(c => { const on = c.dataset.v === S.goal; c.classList.toggle('on', on); c.setAttribute('aria-pressed', on); }); goalFoot(); },
  pick(b) { const n = +cur[1] - 1, l = S[QS[n].k], v = b.dataset.v, on = !l.includes(v); on ? l.push(v) : l.splice(l.indexOf(v), 1); l.sort((x, y) => QS[n].o.indexOf(x) - QS[n].o.indexOf(y)); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); qUp(n); },
  mic(b) { const f = b.closest('.own'); if (S.voice === 'blocked') micBlocked(f); else listen(f); }, micstop() { stopListen(true); },
  q1() { S.back = ''; go('q1'); }, q2() { S.back = ''; go('q2'); }, q3() { S.back = ''; go('q3'); },
  find() { S.back = S.note = ''; go('find'); },
  tab(b) { if (S.tab === b.dataset.v) return; S.tab = b.dataset.v; S.bad = ''; if (S.cv === 'big' || S.cv === 'over') S.cv = 'empty'; upProfile(); },
  upload() { upload(); }, rmcv() { S.cv = 'empty'; upProfile(); }, usecv() { S.tab = 'cv'; S.cv = 'empty'; go('profile'); }, retryli() { S.tab = 'li'; go('profile'); },
  skip() { S.prof = S.prof || 'none'; if (S.found) go('ready'); else { S.count = Math.max(S.count, 1240); go('find'); } },
  findme() {
    if (S.link.trim()) { S.srcCv = false; return go('read'); }
    if (S.name.trim() && S.comp.trim()) return go('isyou');
    if (S.name.trim() || S.comp.trim() || flow.id === 'errors') { S.bad = S.name.trim() ? 'comp' : 'all'; return upProfile(); }
    const f = $('#li-link'), t = 'linkedin.com/in/emily-carter'; let n = 0; f.focus(); // the prototype types the sample link itself
    const k = setInterval(() => { f.value = S.link = t.slice(0, n += 2); if (n >= t.length) { clearInterval(k); later(() => go('read'), 350); } }, 38); timers.push(k);
  },
  me() { S.srcCv = false; go('read'); }, nobody() { go('nobody'); }, readcv() { S.srcCv = true; go('read'); },
  viewfound() { if (!S.prof) S.prof = 'none'; go('ready'); }, first() { go('first'); },
  save(b) { b.classList.add('ok'); b.textContent = 'Saved'; },
  change() { S.link = ''; S.found = true; go('profile'); }
};
document.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b && !b.disabled && ACT[b.dataset.a]) { if (b.dataset.a !== 'micstop') stopListen(); ACT[b.dataset.a](b); } });

/* ---------------------------------------------------------------- flows for the preview bar */
const F = JSON.parse(JSON.stringify(FULL)), G = n => ({ goal: F.goal, ...(n > 0 && { stage: F.stage }), ...(n > 1 && { loc: F.loc }), ...(n > 2 && { who: F.who }) });
const FLOWS = [
  { id: 'main', name: 'Main flow', s: [['Sign up', 'signup'], ['Overview', 'overview'], ['Goal', 'goal'], ['Question 1', 'q1', G(0)], ['Question 2', 'q2', G(1)], ['Question 3', 'q3', G(2)], ['Finding your matches', 'find', G(3)], ['Profile', 'profile', G(3)], ['Reading LinkedIn', 'read', { ...G(3), count: 2100 }], ['Matches ready', 'ready', G(3)], ['First matches', 'first', G(3)]] },
  { id: 'email', name: 'Sign up with email', s: [['Email is empty', 'signup', { email: '' }], ['Email is typed', 'signup'], ['Check your inbox', 'inbox'], ['Mail app is unknown', 'inbox', { known: false }]] },
  { id: 'linkedin', name: 'Sign up with LinkedIn', s: [['Sign up', 'signup'], ['Permission window', 'permission'], ['We found you', 'found'], ['Overview', 'overview', { two: true, prof: 'li' }], ['Goal', 'goal', { two: true, prof: 'li' }], ['Question 1', 'q1', { two: true, prof: 'li', ...G(0) }], ['Question 2', 'q2', { two: true, prof: 'li', ...G(1) }], ['Question 3', 'q3', { two: true, prof: 'li', ...G(2) }], ['Finding your matches', 'find', { two: true, prof: 'li', ...G(3) }], ['Matches ready', 'ready', { two: true, prof: 'li', ...G(3) }], ['First matches', 'first', { two: true, prof: 'li', ...G(3) }]] },
  { id: 'overview', name: 'Overview scenes', s: SCENES.map((x, i) => [x[0], 'overview', { ov: i }]) },
  { id: 'own', name: 'Goal in own words', s: [['Own words are typed', 'goal', { goalOwn: 'Meet founders building AI tools for online stores' }], ['Question 1', 'q1', { goalOwn: 'Meet founders building AI tools for online stores' }]] },
  { id: 'voice', name: 'Answer by voice', s: [['Field is empty', 'goal'], ['Listening', 'goal', { voice: 'listen' }], ['Words appear', 'goal', { voice: 'words' }], ['Words in the field', 'goal', { goalOwn: 'Meet founders building AI tools for online stores' }], ['Microphone is blocked', 'goal', { voice: 'blocked' }]] },
  { id: 'name', name: 'Find my profile by name', s: [['Name and company', 'profile', { ...G(3), name: 'Emily Carter', comp: 'Stackline', count: 1860 }], ['Three people', 'isyou', { ...G(3), name: 'Emily Carter', comp: 'Stackline', count: 2480 }], ['Six people', 'isyou', { ...G(3), name: 'Emily Carter', comp: 'Stackline', people: 6, count: 2480 }], ['Link is pasted', 'profile', { ...G(3), name: 'Emily Carter', comp: 'Stackline', link: 'linkedin.com/in/emily-carter', count: 2640 }], ['Nobody is found', 'nobody', { ...G(3), name: 'Emily Carter', comp: 'Stackline', count: 2480 }]] },
  { id: 'resume', name: 'Add a resume', s: [['Add a file', 'profile', { ...G(3), tab: 'cv', count: 1580 }], ['File over the field', 'over', { ...G(3), count: 1580 }], ['File is uploading', 'uploading', { ...G(3), tab: 'cv', count: 1860 }], ['File is added', 'profile', { ...G(3), tab: 'cv', cv: 'ok', count: 2160 }], ['Resume is being read', 'read', { ...G(3), srcCv: true, count: 2600 }]] },
  { id: 'early', name: 'Search finishes first', s: [['Matches are found', 'profile', { ...G(3), count: 4100, fast: true }], ['Reading LinkedIn', 'read', { ...G(3), found: true, count: 4800 }]] },
  { id: 'skip', name: 'Skip the profile', s: [['Profile form', 'profile', G(3)], ['Search', 'find', { ...G(3), prof: 'none', count: 1240 }], ['Matches ready', 'ready', { ...G(3), prof: 'none' }], ['First matches', 'first', { ...G(3), prof: 'none' }]] },
  { id: 'errors', name: 'Errors', s: [['LinkedIn window was closed', 'signup', { liErr: true, email: '' }], ['Nothing is filled in', 'profile', { ...G(3), bad: 'all' }], ['Company is missing', 'profile', { ...G(3), name: 'Emily Carter', bad: 'comp' }], ['File is too big', 'profile', { ...G(3), tab: 'cv', cv: 'big', count: 1580 }], ['LinkedIn can’t be read', 'lierr', { ...G(3), count: 2480 }], ['Search takes longer', 'find', { ...G(3), note: 'slow' }], ['Search failed', 'failed', G(3)]] },
  { id: 'edge', name: 'Edge cases', s: [['Long answers', 'q3', { ...G(2), loc: [...QS[1].o], own: { stage: '', loc: 'Boston, Denver, Seattle, Los Angeles, Miami, Portland', who: '' }, who: F.who }], ['No live numbers', 'profile', { ...G(3), nolive: true }]] },
  { id: 'back', name: 'Come back later', s: [['Back to the questions', 'q2', { ...G(2), back: 'q' }], ['Search still runs', 'find', { ...G(3), back: 'run', prof: 'li', two: true, count: 2400 }], ['Matches are waiting', 'ready', { ...G(3), back: 'ready' }]] }
];
let flow = FLOWS[0], fi = 0;
const lbl = { f: $('#fl-n'), s: $('#sc-n') };
function jump(i) {
  fi = clamp(i, 0, flow.s.length - 1); const [, n, p] = flow.s[fi];
  if (cs) { cs.el.remove(); cs = null; } $$('#ui>.scr').forEach(e => e.remove()); scr = null;
  S = Object.assign(fresh(), JSON.parse(JSON.stringify(p || {})));
  $('#rings').classList.remove('on'); pill.tO = pill.op = 0; pill.key = ''; pill.b = 1; pill.vb = 0; const c = S.count, f = S.found; scene = scene === 'orbit' && (n === 'signup' || n === 'inbox') ? 'orbit' : 'off'; if (scene === 'off') P.forEach(x => { x.mode = 'off'; x.op = 0; });
  jumped = true; go(n); S.count = Math.max(S.count, c); if (f) S.found = f; jumped = false; bar();
}
function setFlow(id, j = true) { flow = FLOWS.find(f => f.id === id); if (j) jump(0); else { fi = 0; bar(); } }
function syncBar(n) { if (jumped) return; const k = flow.s.map((s, i) => [s[1], i]).filter(s => s[0] === n); if (k.length) { const nx = k.find(s => s[1] >= fi) || k[0]; fi = nx[1]; } bar(); }
function bar() {
  lbl.f.textContent = flow.name; lbl.s.textContent = flow.s[fi][0];
  $('#fl-m').innerHTML = FLOWS.map(f => `<button role="menuitem" class="${f === flow ? 'on' : ''}" data-f="${f.id}">${f.name}</button>`).join('');
  $('#sc-m').innerHTML = flow.s.map((s, i) => `<button role="menuitem" class="${i === fi ? 'on' : ''}" data-s="${i}">${s[0]}</button>`).join('');
}
$('#bar').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const m = b.closest('.menu');
  $$('.menu').forEach(x => { const on = x === m && b.classList.contains('pick') && !x.classList.contains('open'); x.classList.toggle('open', on); $('.pick', x).setAttribute('aria-expanded', on); });
  if (b.dataset.f) setFlow(b.dataset.f); if (b.dataset.s) jump(+b.dataset.s);
  if (b.id === 'prev') jump(fi - 1); if (b.id === 'next') jump(fi + 1); if (b.id === 'again') jump(fi);
  if (b.dataset.t) theme(b.dataset.t);
});
document.addEventListener('pointerdown', e => { if (!e.target.closest('.menu')) $$('.menu.open').forEach(m => { m.classList.remove('open'); $('.pick', m).setAttribute('aria-expanded', false); }); });
addEventListener('keydown', e => { if (e.key === 'Escape') $$('.menu.open').forEach(m => m.classList.remove('open')); });
function theme(t, save = true) { document.documentElement.classList.toggle('dark', t === 'dark'); $$('[data-t]').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === t)); if (save) try { localStorage.setItem('articuler-theme', t); } catch (_) {} }
let saved = 'light'; try { saved = localStorage.getItem('articuler-theme') || 'light'; } catch (_) {}

/* ---------------------------------------------------------------- loop */
let last = performance.now();
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  T += dt; if (scene === 'ring' && !reduced) ringA += RC.w * dt; stepT += (step - stepT) * (1 - Math.exp(-dt * 3.6));
  for (let i = 0; i < 2; i++) { pillTick(dt / 2); physics(dt / 2); }
  searchTick(dt); paint(); pillPaint(dt); ovTick(dt);
  requestAnimationFrame(frame);
}
fit(); theme(saved, false); window.__a = { jump, setFlow, FLOWS, go, P, pill, get S() { return S; } };
const start = d => { if (d && FLOWS[d.f]) { flow = FLOWS[d.f]; jump(d.i); } else jump(0); requestAnimationFrame(frame); };
const hot = window.claude && window.claude.hot; if (hot && hot.snapshot) hot.snapshot(() => ({ f: FLOWS.indexOf(flow), i: fi }));
const boot = () => hot && hot.ready ? hot.ready(start) : start(hot && hot.data);
document.fonts && document.fonts.load ? Promise.race([document.fonts.load('500 72px Inter'), new Promise(r => setTimeout(r, 800))]).then(boot, boot) : boot();
}
