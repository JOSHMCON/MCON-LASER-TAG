// Who is where: follows people through the camera and works out which player each one is,
// from their face (scanned with the front camera when they joined) and the colours they're wearing.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---- clothes: a small colour histogram (12 hues x 2 strengths, plus 6 greys)
const HN = 30;
export function colourSig(d) {
  const h = new Float32Array(HN); let n = 0;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), c = mx - mn, sat = mx ? c / mx : 0;
    if (sat < 0.2 || mx < 0.14) { const v = clamp(mx * 6, 0, 5.99), k = Math.floor(v); h[24 + k] += 1; }
    else {
      let u = mx === r ? ((g - b) / c + 6) % 6 : mx === g ? (b - r) / c + 2 : (r - g) / c + 4; u = u * 2;
      const k = Math.floor(u) % 12, f = u - Math.floor(u), s = sat > 0.52 ? 12 : 0; h[s + k] += 1 - f; h[s + (k + 1) % 12] += f;
    }
    n++;
  }
  if (n) for (let i = 0; i < HN; i++) h[i] /= n;
  return h;
}
export const colourSim = (a, b) => { let s = 0; for (let i = 0; i < HN; i++) s += Math.sqrt(a[i] * b[i]); return s; };
export const faceDist = (a, b) => { let s = 0; for (let i = 0; i < 128; i++) { const d = a[i] - b[i]; s += d * d; } return Math.sqrt(s); };
const b64 = u => btoa(String.fromCharCode(...u)), un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
export const packFace = d => b64(new Uint8Array(Int8Array.from(d, v => clamp(Math.round(v * 250), -127, 127)).buffer));
export const unpackFace = s => { const u = new Int8Array(un64(s).buffer); if (u.length !== 128) throw 0; return Float32Array.from(u, v => v / 250); };
export const packCol = h => b64(Uint8Array.from(h, v => clamp(Math.round(Math.sqrt(v) * 255), 0, 255)));
export const unpackCol = s => { const u = un64(s); if (u.length !== HN) throw 0; return Float32Array.from(u, v => (v / 255) ** 2); };

export class Vision {
  constructor() {
    this.ready = { people: false, faces: false }; this.fail = {}; this.busy = false; this.faceBusy = false; this.handBusy = false; this.tracks = []; this.nextId = 1; this.pass = 0; this.stats = { ms: 0, faceMs: 0, handMs: 0, n: 0 };
    this.cv = document.createElement('canvas'); this.cx = this.cv.getContext('2d', { willReadFrequently: true });
    this.fc = document.createElement('canvas'); this.fx = this.fc.getContext('2d', { willReadFrequently: true });
    this.slow = 1; this.next = 0; this.wait = new Map(); this.tag = 0; this.onReady = () => {};
  }
  start() {
    if (this.w) return;
    this.w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    this.w.onmessage = ev => { const m = ev.data;
      if (m.type === 'ready') { this.ready[m.part] = true; if (m.backend) this.backend = m.backend; this.onReady(m.part); }
      else if (m.type === 'fail') { this.fail[m.part] = m.msg; console.error('vision', m.part, m.msg); this.onReady(m.part); }
      else { if (m.type === 'error') console.warn('vision', m.of, m.msg); const f = this.wait.get(m.tag); this.wait.delete(m.tag); if (f) f(m); } };
    this.w.onerror = e => { this.fail.people = this.fail.people || String(e.message || 'worker'); this.fail.faces = this.fail.faces || this.fail.people; this.onReady('error'); };
    this.w.postMessage({ type: 'init' });
  }
  ask(m, buf) { return new Promise(res => { m.tag = ++this.tag; this.wait.set(m.tag, res); this.w.postMessage(m, buf ? [buf] : []); }); }
  grab(c, x, src, sx, sy, sw, sh, w, h) { if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } x.drawImage(src, sx, sy, sw, sh, 0, 0, w, h); return x.getImageData(0, 0, w, h); }

  // ---- joining: one look at the front camera. Returns { desc, box, turn, px, col } or null
  async selfie(video) {
    const vw = video.videoWidth, vh = video.videoHeight; if (!vw || !this.ready.faces || this.faceBusy) return null;
    this.faceBusy = true;
    try {
      const k = 320 / Math.max(vw, vh), w = Math.round(vw * k), h = Math.round(vh * k), img = this.grab(this.fc, this.fx, video, 0, 0, vw, vh, w, h);
      const m = await this.ask({ type: 'face', img, size: 224 }); if (!m.r) return null;
      const [bx, by, bw, bh] = m.r.box, cx = bx + bw / 2, y0 = by + bh * 1.45, y1 = Math.min(1, by + bh * 2.6); let col = null;
      if (y1 - y0 > 0.05) { const x0 = clamp(cx - bw * 0.8, 0, 1), x1 = clamp(cx + bw * 0.8, 0, 1); col = colourSig(this.grab(this.fc, this.fx, video, x0 * vw, y0 * vh, (x1 - x0) * vw, (y1 - y0) * vh, 40, 24).data); }
      return { ...m.r, col };
    } finally { this.faceBusy = false; }
  }

  // ---- in the game. view = { vw, vh, sx, sy, sw, sh (the part of the video on screen), f (video px per radian), yaw, pitch }
  // Everything is stored as angles around you, so boxes stay put on people while you turn or zoom.
  async look(video, view, players, now) {
    if (this.busy || now < this.next || !this.ready.people || !view.vw) return;
    this.busy = true;
    try {
      // the detector sees a small square picture, so take turns: a square in the middle (where you aim), a tighter one
      // for people far away, the whole view, and each side
      const kind = ['mid', 'full', 'tight', 'mid', 'left', 'mid', 'full', 'tight', 'mid', 'right'][this.pass++ % 10], S = Math.min(view.sw, view.sh);
      let rx = view.sx, ry = view.sy, rw = view.sw, rh = view.sh;
      if (kind === 'tight') { rw = rh = S * 0.5; rx += (view.sw - rw) / 2; ry += (view.sh - rh) / 2; }
      else if (kind !== 'full') { rw = rh = S; const u = kind === 'left' ? 0 : kind === 'right' ? 1 : 0.5; rx += (view.sw - S) * u; ry += (view.sh - S) * u; }
      const k = (kind === 'full' ? 384 : 320) / Math.max(rw, rh), img = this.grab(this.cv, this.cx, video, rx, ry, rw, rh, Math.max(32, Math.round(rw * k)), Math.max(32, Math.round(rh * k)));
      const m = await this.ask({ type: 'people', img }); if (!m.boxes) return;
      this.stats.ms += (m.ms - this.stats.ms) * 0.2; this.stats.n++;
      const cxv = view.vw / 2, cyv = view.vh / 2, toA = (x, y) => [view.yaw + Math.atan((x - cxv) / view.f), view.pitch - Math.atan((y - cyv) / view.f)];
      const dets = [];
      for (const [x, y, w, h, sc] of m.boxes) {
        const X = rx + x * rw, Y = ry + y * rh, W = w * rw, H = h * rh, m2 = 0.012, cut = (x < m2 && rx > view.sx + 2) || (x + w > 1 - m2 && rx + rw < view.sx + view.sw - 2) || (y < m2 && ry > view.sy + 2) || (y + h > 1 - m2 && ry + rh < view.sy + view.sh - 2);
        if (cut) continue;   // sliced off by this square: another look gets all of them
        if (H < W * 0.5) continue;
        const a = toA(X, Y), b = toA(X + W, Y + H); dets.push({ l: a[0], t: a[1], r: b[0], b: b[1], sc, v: [X, Y, W, H] });
      }
      // overlapping duplicates
      dets.sort((a, b) => b.sc - a.sc); const keep = []; for (const d of dets) if (!keep.some(o => iou(o, d) > 0.55)) keep.push(d);
      const half = [Math.atan(view.sw / 2 / view.f), Math.atan(view.sh / 2 / view.f)];
      this.match(keep, view, half, now); this.identify(players, now); this.lookCloser(video, view, now); this.findHands(video, view, now);
    } finally { this.busy = false; this.next = performance.now() + (players.length ? clamp(this.stats.ms * 1.1, 45, 220) * this.slow : 700); }   // rest between looks: a phone has two fast cores and the game needs one
  }
  match(dets, view, half, now) {
    const pairs = [];
    for (const t of this.tracks) { const dt = Math.min(0.6, (now - t.seen) / 1000), px = t.x + t.vx * dt, py = t.y + t.vy * dt;
      for (const d of dets) { const dx = (d.l + d.r) / 2 - px, dy = (d.t + d.b) / 2 - py, w = d.r - d.l, h = d.t - d.b, c = Math.hypot(dx / Math.max(w, t.w), dy / Math.max(h, t.h)) + Math.abs(Math.log(h / t.h)) * 0.5; if (c < 1.15) pairs.push([c, t, d]); } }
    pairs.sort((a, b) => a[0] - b[0]); const T = new Set(), D = new Set();
    for (const [, t, d] of pairs) { if (T.has(t) || D.has(d)) continue; T.add(t); D.add(d); this.feed(t, d, now); }
    for (const d of dets) if (!D.has(d) && d.sc > 0.38) { const t = { id: this.nextId++, x: (d.l + d.r) / 2, y: (d.t + d.b) / 2, w: d.r - d.l, h: d.t - d.b, vx: 0, vy: 0, seen: now, born: now, hits: 1, face: {}, col: null, colT: 0, faceT: 0, who: null, conf: 0, v: d.v }; this.tracks.push(t); }
    this.tracks = this.tracks.filter(t => { if (T.has(t)) return true; const inView = Math.abs(t.x - view.yaw) < half[0] * 0.9 && Math.abs(t.y - view.pitch) < half[1]; if (inView) t.miss = (t.miss || 0) + 1; const age = now - t.seen; return t.hits < 2 ? age < 500 : inView ? age < 900 : age < 5000; });
  }
  feed(t, d, now) {
    const dt = Math.max(0.03, (now - t.seen) / 1000), nx = (d.l + d.r) / 2, ny = (d.t + d.b) / 2, k = 0.65, ox = t.x, oy = t.y;
    t.x += (nx - t.x) * k; t.y += (ny - t.y) * k; t.w += (d.r - d.l - t.w) * 0.5; t.h += (d.t - d.b - t.h) * 0.5;
    if (dt < 1) { t.vx += ((nx - ox) / dt - t.vx) * 0.3; t.vy += ((ny - oy) / dt - t.vy) * 0.3; const lim = 1.2; t.vx = clamp(t.vx, -lim, lim); t.vy = clamp(t.vy, -lim, lim); } else t.vx = t.vy = 0;
    t.seen = now; t.hits++; t.miss = 0; t.v = d.v;
  }
  // colours for every fresh track, and a face check for whoever needs it most
  lookCloser(video, view, now) {
    for (const t of this.tracks) if (t.seen === now && now - t.colT > 350) {
      const [x, y, w, h] = t.v; if (w < 14) continue; t.colT = now;
      const c = colourSig(this.grab(this.fc, this.fx, video, x + w * 0.27, y + h * 0.22, w * 0.46, h * 0.28, 24, 24).data);
      if (!t.col) t.col = c; else for (let i = 0; i < HN; i++) t.col[i] += (c[i] - t.col[i]) * 0.25;
    }
    if (this.faceBusy || !this.ready.faces) return;
    let best = null, bs = 0;
    for (const t of this.tracks) if (t.seen === now && t.hits > 1 && t.v[2] > 60) { const wait = now - t.faceT, need = (t.faceSeen ? 1800 : 350); if (wait < need) continue; const s = wait * (t.who ? 1 : 3) + t.v[3]; if (s > bs) { bs = s; best = t; } }
    if (!best) return;
    best.faceT = now; this.faceBusy = true;
    const [x, y, w, h] = best.v, side = Math.max(w * 0.8, Math.min(h * 0.4, w * 1.1)), sx = clamp(x + w / 2 - side / 2, 0, Math.max(0, view.vw - side)), sy = clamp(y - side * 0.12, 0, Math.max(0, view.vh - side));
    const s2 = Math.min(side, view.vw, view.vh), img = this.grab(this.fc, this.fx, video, sx, sy, s2, s2, 256, 256);
    this.ask({ type: 'face', img, size: 224 }).then(m => { this.faceBusy = false; if (m.ms) this.stats.faceMs += (m.ms - this.stats.faceMs) * 0.3; if (m.r) { best.desc = m.r.desc; best.descT = performance.now(); best.newFace = m.r.px * s2 / 256 >= 20; best.faceSeen = true; } });
  }
  // what thing is at this spot on the screen (x, y from 0 to 1)? Its name, or null for a wall, floor or person
  async thing(video, view, x, y, size) {
    if (!this.ready.people) return null; const s = clamp(size, 90, Math.min(view.vw, view.vh)), px = clamp(view.sx + x * view.sw - s / 2, 0, view.vw - s), py = clamp(view.sy + y * view.sh - s / 2, 0, view.vh - s);
    const m = await this.ask({ type: 'thing', img: this.grab(this.fc, this.fx, video, px, py, s, s, 320, 320), at: [(view.sx + x * view.sw - px) / s, (view.sy + y * view.sh - py) / s] }); return m.r || null;
  }
  // wrists of the people we know, one person at a time. Stored relative to their body box, so they move with it.
  findHands(video, view, now) {
    if (this.handBusy || !this.ready.hands) return;
    const t = this.tracks.filter(o => o.who && o.seen === now && o.v[3] > 70 && now - (o.handT || 0) > 280 * this.slow).sort((a, b) => (a.handT || 0) - (b.handT || 0))[0]; if (!t) return;
    t.handT = now; this.handBusy = true; const [x, y, w, h] = t.v;
    // every other turn: a close-up around their hands, looking for the phone itself
    if (t.hand && (t.turn = !t.turn)) {
      const s = Math.min(h * 0.5, view.vh), at = now - (t.phoneSeen || -9e9) < 1200 ? t.phone : t.hand, px = clamp(x + w * (0.5 + at[0]) - s / 2, 0, Math.max(0, view.vw - s)), py = clamp(y + h * (0.5 + at[1]) - s / 2, 0, Math.max(0, view.vh - s));
      this.ask({ type: 'phone', img: this.grab(this.fc, this.fx, video, px, py, s, s, 320, 320) }).then(m => {
        this.handBusy = false; if (!m.r) return; const u = (px + m.r[0] * s - (x + w / 2)) / w, v = (py + m.r[1] * s - (y + h / 2)) / h, o = performance.now() - (t.phoneSeen || -9e9) < 1200 ? t.phone : null;
        t.phone = o ? [o[0] + (u - o[0]) * 0.65, o[1] + (v - o[1]) * 0.65] : [u, v]; t.phoneSeen = performance.now(); this.stats.phones = (this.stats.phones || 0) + 1; });
      return;
    }
    const side = Math.min(Math.max(w * 1.3, h * 1.08), view.vh * 1.0), sx = clamp(x + w / 2 - side / 2, 0, Math.max(0, view.vw - side)), sy = clamp(y - h * 0.04, 0, Math.max(0, view.vh - side));
    this.ask({ type: 'hands', img: this.grab(this.fc, this.fx, video, sx, sy, side, side, 256, 256) }).then(m => {
      this.handBusy = false; if (m.ms) this.stats.handMs += (m.ms - this.stats.handMs) * 0.3; if (!m.r) return;
      const see = [m.r.l, m.r.r].filter(q => q[2] > 0.35 && q[0] > 0 && q[0] < 1 && q[1] > 0 && q[1] < 1); let n = 0, hx = 0, hy = 0; for (const q of see) { hx += q[0]; hy += q[1]; n++; }
      if (n) { hx = (sx + hx / n * side - (x + w / 2)) / w; hy = (sy + hy / n * side - (y + h / 2)) / h; const o = t.hand; t.hand = o ? [o[0] + (hx - o[0]) * 0.6, o[1] + (hy - o[1]) * 0.6] : [hx, hy]; t.handSeen = performance.now(); }
      const [fx, fz] = m.r.face, len = Math.hypot(fx, fz); if (len > 0.08) { const k = t.facing ? 0.4 : 1, f = t.facing || [0, 1]; t.facing = [f[0] + (fz / len - f[0]) * k, f[1] + (fx / len - f[1]) * k]; }   // [to the viewer's right, toward the viewer]
    });
  }
  // evidence for each player, then give every player at most one body
  identify(players, now) {
    const list = [];
    for (const t of this.tracks) {
      if (t.newFace) { t.newFace = false;
        for (const p of players) if (p.face && p.face.length) { let d = 9; for (const f of p.face) d = Math.min(d, faceDist(f, t.desc)); t.lastD = d;
          const e = d < 0.42 ? 3.5 : d < 0.5 ? 2.2 : d < 0.56 ? 0.9 : d < 0.64 ? -0.4 : -1.6; t.face[p.id] = clamp((t.face[p.id] || 0) * 0.75 + e, -4, 7);
          if (d < 0.46 && t.col) p.seenCol = p.seenCol ? p.seenCol.map((v, i) => v + (t.col[i] - v) * 0.3) : Float32Array.from(t.col); }
      }
      t.score = {};
      for (const p of players) {
        let s = t.face[p.id] || 0;
        if (t.col) { let c = -1; if (p.seenCol) c = colourSim(p.seenCol, t.col); if (p.col) c = Math.max(c, colourSim(p.col, t.col) - (p.seenCol ? 0.08 : 0)); if (c >= 0) s += clamp((c - 0.74) * 9, -1.6, 1.7); }
        // they were standing right here a moment ago
        if (t.who !== p.id && p.lastSeen && now - p.lastSeen < 2500 && Math.abs(p.lastX - t.x) < 0.18) s += 0.8;
        if (t.who === p.id) s += 0.5;
        // just the two of you: the other person is almost surely your opponent, unless their face says otherwise
        if (players.length === 1 && this.duel && (t.face[p.id] || 0) > -1.5) s += 1.6;
        t.score[p.id] = s; list.push([s, t, p]);
      }
    }
    list.sort((a, b) => b[0] - a[0]); const T = new Set(), P = new Set(), res = new Map();
    for (const [s, t, p] of list) { if (T.has(t) || P.has(p) || s < 0.9) continue;
      let rival = -9; for (const o of players) if (o !== p) rival = Math.max(rival, t.score[o.id]);
      if (s - rival < 0.35 && t.who !== p.id) continue;   // too close to call
      T.add(t); P.add(p); res.set(t, p); t.conf = s; }
    for (const t of this.tracks) { const p = res.get(t); t.who = p ? p.id : null; if (p && t.seen === now) { p.lastSeen = now; p.lastX = t.x; } }
  }
  // boxes for this frame, in angles, carried forward a little by how each person is moving
  boxes(now) { return this.tracks.filter(t => t.hits > 1 && now - t.seen < 900).map(t => { const dt = Math.min(0.25, (now - t.seen) / 1000); return { t, x: t.x + t.vx * dt, y: t.y + t.vy * dt, w: t.w, h: t.h }; }); }
  reset() { this.tracks = []; }
}
function iou(a, b) { const w = Math.min(a.r, b.r) - Math.max(a.l, b.l), h = Math.min(a.t, b.t) - Math.max(a.b, b.b); if (w <= 0 || h <= 0) return 0; const i = w * h; return i / ((a.r - a.l) * (a.t - a.b) + (b.r - b.l) * (b.t - b.b) - i); }
