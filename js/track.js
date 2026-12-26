// Where is the phone, and where was it a moment ago? The gyro says how it turned. This works out how it MOVED, by following
// small patches of the picture (landmarks) whose place in the room is known from the depth map.
//  - every landmark has one fixed place in the room. Each frame we find it again near where it should be and solve for the
//    phone's position (plus a small correction to the gyro and to the lens) that explains all of them at once
//  - landmarks are remembered after they leave the picture. When you come back they are recognised, and anything the
//    position drifted by in the meantime is taken out again
const THREE = window.THREE, V3 = THREE.Vector3, Q = THREE.Quaternion, clamp = (a, lo, hi) => Math.max(lo, Math.min(hi, a));
const BUNDLE = !/nobundle/.test(location.search); const R = 5, N = (2 * R + 1) ** 2, WIDE = 400, MAX = 420, buf = new Float32Array(N);
function solve(A, b, n) {   // small symmetric system (Cholesky)
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) { let s = A[i * n + j]; for (let k = 0; k < j; k++) s -= A[i * n + k] * A[j * n + k]; if (i === j) { if (s <= 1e-12) return null; A[i * n + i] = Math.sqrt(s); } else A[i * n + j] = s / A[j * n + j]; }
  const x = new Float64Array(n); for (let i = 0; i < n; i++) { let s = b[i]; for (let k = 0; k < i; k++) s -= A[i * n + k] * x[k]; x[i] = s / A[i * n + i]; } for (let i = n - 1; i >= 0; i--) { let s = x[i]; for (let k = i + 1; k < n; k++) s -= A[k * n + i] * x[k]; x[i] = s / A[i * n + i]; } return x;
}
export class Tracker {
  constructor() { this.cv = document.createElement('canvas'); this.cx = this.cv.getContext('2d', { willReadFrequently: true }); this.fks = {}; try { this.fks = JSON.parse(localStorage.getItem('mlt_lens') || '{}'); } catch (_) {} this.fk = 1; this.lensKey = ''; this.rate = 66; this.clear(); }
  // every lens has its own true field of view, which is measured while you turn and remembered on this phone
  lens(key) { if (key === this.lensKey) return; if (this.lensKey) this.fks[this.lensKey] = this.fk; this.lensKey = key; const v = +this.fks[key]; this.fk = v > 0.8 && v < 1.25 ? v : 1; }
  clear() { this.c = new V3(); this.corr = new Q(); this.base = new Q(); this.vel = new V3(); this.showC = new V3(); this.showQ = new Q(); this.marks = []; this.keys = []; this.pic = null; this.at = 0; this.back = 0; this.stats = { on: 0, seen: 0, back: 0, ms: 0 }; }
  // the pose to draw with: glides between solutions so nothing jumps
  pose(gyroQ, dt, now) { const k = Math.min(1, dt * 16), lead = clamp((now - this.at) / 1000, 0, 0.1); this.showC.lerp(this.c.clone().addScaledVector(this.vel, lead), k); this.showQ.slerp(this.corr, k); return { q: this.showQ.clone().multiply(gyroQ), c: this.showC.clone() }; }
  grab(video, view, now) {
    const land = view.sw >= view.sh, w = land ? WIDE : Math.round(WIDE * view.sw / view.sh), h = land ? Math.round(WIDE * view.sh / view.sw) : WIDE, c = this.cv; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    this.cx.drawImage(video, view.sx, view.sy, view.sw, view.sh, 0, 0, w, h); const d = this.cx.getImageData(0, 0, w, h).data, g = new Uint8Array(w * h); for (let i = 0, k = 0; i < g.length; i++, k += 4) g[i] = (d[k] * 77 + d[k + 1] * 151 + d[k + 2] * 28) >> 8;
    return this.pic = { w, h, d, g, f: view.f * w / view.sw, gq: view.gq.clone(), q: this.corr.clone().multiply(view.gq), c: this.c.clone(), at: now };
  }
  // world point -> [x, y, depth] in the picture
  spot(p, pic, q, c) { const v = p.clone().sub(c || pic.c).applyQuaternion((q || pic.q).clone().invert()); return v.z > -0.08 ? null : [pic.w / 2 + v.x / -v.z * pic.f, pic.h / 2 - v.y / -v.z * pic.f, -v.z]; }
  ray(pic, x, y) { return new V3((x - pic.w / 2) / pic.f, (pic.h / 2 - y) / pic.f, -1).applyQuaternion(pic.q); }
  read(pic, x, y, st, out) { const { g, w, h } = pic; let k = 0, s = 0; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const X = Math.round(x + i * st), Y = Math.round(y + j * st), v = X < 0 || Y < 0 || X >= w || Y >= h ? 0 : g[Y * w + X]; out[k++] = v; s += v; } s /= N; let e = 0; for (let i = 0; i < N; i++) { out[i] -= s; e += out[i] * out[i]; } return Math.sqrt(e); }
  add(p, pic, x, y, z, own) { if (x < 8 || y < 8 || x > pic.w - 9 || y > pic.h - 9) return null; const t = new Float32Array(N), e = this.read(pic, x, y, 1, t); if (e < 70) return null; const m = { p: p.clone(), t, e, k: pic.f / z, seen: pic.at, born: pic.at, n: 0, bad: 0, own, vis: pic.at, away: false, par: 0, sl: 0.3, c0: pic.c.clone(), r0: p.clone().sub(pic.c).normalize(), d0: p.distanceTo(pic.c) }; this.marks.push(m); if (this.marks.length > MAX) { const i = this.marks.findIndex(o => !o.own && !o.keep); this.marks.splice(Math.max(0, i), 1); } return m; }
  find(m, pic, s, r) {
    const st = clamp(pic.f / s[2] / m.k, 0.25, 4), Z = (dx, dy) => { const e = this.read(pic, s[0] + dx, s[1] + dy, st, buf); if (e < 40) return -1; let q = 0; for (let i = 0; i < N; i++) q += buf[i] * m.t[i]; return q / (e * m.e); };
    let bx = 0, by = 0, bs = -1; for (let j = -r; j <= r; j += 2) for (let i = -r; i <= r; i += 2) { const q = Z(i, j) - Math.hypot(i, j) * 0.002; if (q > bs) { bs = q; bx = i; by = j; } } if (bs < 0.4) return null;
    const cx = bx, cy = by; bs = -1; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const q = Z(cx + i, cy + j); if (q > bs) { bs = q; bx = cx + i; by = cy + j; } } if (bs < 0.68) return null;
    const pk = (a, b, c) => { const d = a - 2 * b + c; return d < -1e-6 ? clamp((a - c) / (2 * d), -0.5, 0.5) : 0; };
    return { m, x: s[0] + bx + pk(Z(bx - 1, by), bs, Z(bx + 1, by)), y: s[1] + by + pk(Z(bx, by - 1), bs, Z(bx, by + 1)), s: bs };
  }
  // the same, but while its distance is still a guess, also look where it would be if it were nearer or further
  seek(m, pic, s, r, q, c) {
    const near = this.spot(m.p.clone().sub(m.c0).multiplyScalar(Math.exp(-m.sl * 1.5)).add(m.c0), pic, q, c), far = this.spot(m.p.clone().sub(m.c0).multiplyScalar(Math.exp(m.sl * 1.5)).add(m.c0), pic, q, c), tries = [s];
    for (const e of [near, far]) if (e) { const L = Math.hypot(e[0] - s[0], e[1] - s[1]), n = Math.min(4, Math.floor(L / (r * 1.4))); for (let i = 1; i <= n; i++) tries.push([s[0] + (e[0] - s[0]) * i / n, s[1] + (e[1] - s[1]) * i / n, s[2]]); }
    if (tries.length < 2) return this.find(m, pic, s, r); const got = []; for (const t of tries) { const f = this.find(m, pic, t, Math.min(r, 10)); if (f) got.push(f); }
    got.sort((a, b) => b.s - a.s); return got.length && !got.some(f => f.s > got[0].s - 0.06 && Math.hypot(f.x - got[0].x, f.y - got[0].y) > 5) ? got[0] : null;   // two places that look the same (tiles, books): better no answer than the wrong one
  }
  // position (3), turn correction (3) and lens (1) that best explain where the landmarks were found. How far away a landmark is
  // is only roughly known at first (sl), so it may miss along the line that distance slides it on, but not across it
  fit(obs, pic, q0, c0, o) {
    const q = q0.clone(), c = c0.clone(), n = 7, tilt = q0.clone().multiply(pic.gq.clone().invert()), off = tilt.clone().multiply(this.base.clone().invert()), off3 = [off.x, off.y, off.z].map(e => o.free ? 0 : 2 * e * Math.sign(off.w || 1)); let fs = 0; const P = [1 / o.move ** 2, 1 / o.turn ** 2, 1 / o.lens ** 2], G = 1 / 0.03 ** 2, done = new Float64Array(7); let good = 0, rms = 0;
    for (let it = 0; it < 7; it++) {
      const H = new Float64Array(49), g = new Float64Array(7), iq = q.clone().invert(), M = new THREE.Matrix4().makeRotationFromQuaternion(iq).elements, F = pic.f * (1 + fs); good = 0; rms = 0;
      for (const b of obs) {
        const d = b.m.p.clone().sub(c), v = d.clone().applyQuaternion(iq); if (v.z > -0.08) { b.r = 99; continue; } const iz = 1 / -v.z, u = F * v.x * iz, w = -F * v.y * iz, ru = b.x - pic.w / 2 - u, rw = b.y - pic.h / 2 - w;
        const J = [new Float64Array(7), new Float64Array(7)];
        for (let k = 0; k < 3; k++) {   // columns of the inverse rotation
          const cx = M[k * 4], cy = M[k * 4 + 1], cz = M[k * 4 + 2]; J[0][k] = -F * (cx * iz + v.x * cz * iz * iz); J[1][k] = F * (cy * iz + v.y * cz * iz * iz);
          const ax = k === 0 ? [0, d.z, -d.y] : k === 1 ? [-d.z, 0, d.x] : [d.y, -d.x, 0], rx = M[0] * ax[0] + M[4] * ax[1] + M[8] * ax[2], ry = M[1] * ax[0] + M[5] * ax[1] + M[9] * ax[2], rz = M[2] * ax[0] + M[6] * ax[1] + M[10] * ax[2]; J[0][3 + k] = F * (rx * iz + v.x * rz * iz * iz); J[1][3 + k] = -F * (ry * iz + v.y * rz * iz * iz);
        }
        J[0][6] = u; J[1][6] = w; const { r0, sl } = b.m, D = b.m.p.distanceTo(b.m.c0), j0 = -D * (J[0][0] * r0.x + J[0][1] * r0.y + J[0][2] * r0.z), j1 = -D * (J[1][0] * r0.x + J[1][1] * r0.y + J[1][2] * r0.z), S = sl * sl / (0.49 + sl * sl * (j0 * j0 + j1 * j1));
        const e = Math.sqrt(Math.max(0, ru * ru + rw * rw - S * (j0 * ru + j1 * rw) ** 2)); b.r = e; b.j = [j0, j1, ru, rw]; if (e < 2.5) { good++; rms += e * e; }
        const lim = it < 2 ? 4 : 1.4, wt = (e > lim ? lim / e : 1) * (e > 14 ? 0.05 : 1) * (b.w || 1) / 0.49, A = [1 - S * j0 * j0, -S * j0 * j1, 1 - S * j1 * j1], s0 = A[0] * ru + A[1] * rw, s1 = A[1] * ru + A[2] * rw;
        for (let i = 0; i < 7; i++) { const a0 = J[0][i], a1 = J[1][i], t0 = A[0] * a0 + A[1] * a1, t1 = A[1] * a0 + A[2] * a1; g[i] += wt * (a0 * s0 + a1 * s1); for (let j = 0; j <= i; j++) H[i * 7 + j] += wt * (t0 * J[0][j] + t1 * J[1][j]); }
      }
      for (let i = 0; i < 7; i++) { const p = P[i < 3 ? 0 : i < 6 ? 1 : 2]; H[i * 7 + i] += p; g[i] -= p * (done[i] + (i > 2 && i < 6 ? off3[i - 3] : 0)); }
      if (o.gyro) for (const [i, k] of [[3, 'x'], [5, 'z']]) { H[i * 7 + i] += G; g[i] -= G * (2 * tilt[k] * Math.sign(tilt.w || 1) + done[i]); }   // gravity already says which way is up
      const x = solve(H, g, n); if (!x) return null; for (let i = 0; i < 7; i++) done[i] += x[i]; c.x += x[0]; c.y += x[1]; c.z += x[2]; const a = Math.hypot(x[3], x[4], x[5]); if (a > 1e-9) q.premultiply(new Q().setFromAxisAngle(new V3(x[3] / a, x[4] / a, x[5] / a), a)).normalize(); fs += x[6];
    }
    return { q, c, fs, good, rms: Math.sqrt(rms / Math.max(1, good)) };
  }
  // the turn is known from the gyro, so any two landmarks say where the phone must be. Try many pairs and keep the place most of them agree on
  place(obs, pic, q, tol) {
    const L = obs.map(b => ({ b, p: b.m.p, r: new V3((b.x - pic.w / 2) / pic.f, (pic.h / 2 - b.y) / pic.f, -1).normalize().applyQuaternion(q) })), iq = q.clone().invert(), v = new V3(), w = new V3(); let best = [];
    for (let i = 0; i < 90; i++) {
      const A = L[Math.random() * L.length | 0], B = L[Math.random() * L.length | 0], k = A.r.dot(B.r); if (A === B || k > 0.998) continue; w.copy(A.p).sub(B.p); const d = w.dot(A.r), e = w.dot(B.r), n = 1 - k * k, s = (d - k * e) / n, t = (k * d - e) / n;   // where the two lines of sight meet
      if (s < 0.1 || t < 0.1) continue; const c = A.p.clone().addScaledVector(A.r, -s).add(B.p).addScaledVector(B.r, -t).multiplyScalar(0.5); if (c.distanceTo(this.c) > 5) continue;
      const g = L.filter(o => { v.copy(o.p).sub(c).applyQuaternion(iq); return v.z < -0.1 && Math.hypot(pic.w / 2 + v.x / -v.z * pic.f - o.b.x, pic.h / 2 - v.y / -v.z * pic.f - o.b.y) < tol; }); if (g.length > best.length) { best = g; best.c = c; }
    }
    return best.length ? { c: best.c, in: best.map(o => o.b) } : null;
  }
  // one look. people = parts of the screen that move on their own. depth(point, direction) = distance to the room that way, or 0
  step(video, view, people, now, o) {
    if (now - this.at < this.rate) return false; const t0 = performance.now(), dt = clamp((now - this.at) / 1000, 0.03, 0.4), pic = this.grab(video, view, now); this.at = now;
    const busy = (x, y) => people.some(b => { const X = x / pic.w, Y = y / pic.h; return X > b.x - 0.02 && X < b.x + b.w + 0.02 && Y > b.y - 0.02 && Y < b.y + b.h + 0.02; });
    const guess = this.c.clone().addScaledVector(this.vel, dt * 0.7), q0 = pic.q, inv = q0.clone().invert(), vis = [];
    for (const m of this.marks) { const v = m.p.clone().sub(guess).applyQuaternion(inv); if (v.z > -0.15) continue; const x = pic.w / 2 + v.x / -v.z * pic.f, y = pic.h / 2 - v.y / -v.z * pic.f; if (x < 9 || y < 9 || x > pic.w - 10 || y > pic.h - 10) continue; const st = pic.f / -v.z / m.k; if (st < 0.3 || st > 3.2 || busy(x, y)) continue; if (now - m.vis > 2500) m.away = true; m.vis = now; vis.push({ m, s: [x, y, -v.z], old: m.away }); }
    // spread the work over the picture: a few from each part, the most reliable first
    const cell = (x, y) => Math.floor(x / pic.w * 6) + 6 * Math.floor(y / pic.h * 4), pickFrom = (list, per, max) => { const n = {}, out = []; list.sort((a, b) => (b.m.own ? 40 : 0) + Math.min(30, b.m.n) - 5 * b.m.bad - ((a.m.own ? 40 : 0) + Math.min(30, a.m.n) - 5 * a.m.bad)); for (const e of list) { const k = cell(e.s[0], e.s[1]); if ((n[k] = (n[k] || 0) + 1) <= per || e.m.own) out.push(e); if (out.length >= max) break; } return out; };
    const r = this.lost > 3 ? 22 : this.stats.on < 6 ? 14 : 8, cur = pickFrom(vis.filter(e => !e.old), 2, 34), obs = []; for (const e of cur) { const f = this.seek(e.m, pic, e.s, r, q0, guess); if (f) obs.push(f); else if (!this.lost && ++e.m.bad > 12 && !e.m.own) e.m.dead = true; }
    const zoomed = o.zoomed, how = { move: zoomed ? 0.004 : this.lost > 3 ? 0.08 : 0.035, gyro: o.gyro, turn: o.gyro ? 0.006 + 0.05 * Math.min(1, Math.abs(o.spin || 0)) : 0.08, free: !o.gyro, lens: o.gyro && Math.abs(o.spin) > 0.2 ? 0.012 : 1e-4 }; let res = obs.length >= 5 ? this.fit(obs, pic, q0, guess, how) : null;
    if (o.gyro && !zoomed && obs.length >= 8 && !(res && res.good >= obs.length * 0.4)) { const g = this.place(obs, pic, q0, 5); if (g && g.in.length >= Math.max(7, obs.length * 0.4)) res = this.fit(obs, pic, q0, g.c, { ...how, move: 0.1 }); }
    let ok = false;
    if (res && res.good >= Math.max(5, obs.length * 0.4)) { ok = true; const v = res.c.clone().sub(this.c).multiplyScalar(1 / dt); if (v.length() > 6 && !this.lost) ok = false; else { this.vel.lerp(v.clampLength(0, 2.5), this.lost ? 0 : 0.5); this.c.copy(res.c); this.set(res.q, pic); if (Math.abs(o.spin || 0) < 0.25) this.base.slerp(this.corr, 0.06); this.fk = clamp(this.fk * (1 + res.fs), 0.82, 1.22); pic.f *= 1 + res.fs; } }
    if (ok) this.lost = 0; else { this.lost = (this.lost || 0) + 1; this.vel.multiplyScalar(0.5); } pic.c = this.c.clone(); this.stats.on = ok ? res.good : 0; this.stats.seen = vis.length;
    if (ok) for (const b of obs) { const m = b.m; m.away = false; if (b.r > 5) { if (++m.bad > 8 && !m.own) m.dead = true; continue; } m.bad = 0; m.n++; m.seen = now; this.learn(b, pic);
    }
    if (ok && !zoomed) { if (BUNDLE) this.key(pic, obs); if (now - (this.told || 0) > 1200) { this.told = now; this.fks[this.lensKey || 'n'] = +this.fk.toFixed(4); try { localStorage.setItem('mlt_lens', JSON.stringify(this.fks)); } catch (_) {} this.onFit && this.onFit(); } }
    if (now - this.back > 450) { this.back = now; const old = vis.filter(e => e.old || this.lost > 5);
      if (!this.comeBack(old, pic, pickFrom, ok, o) && o.gyro && !zoomed && (this.lost > 5 || old.length > 12) && this.keys.length) {   // not where we thought. Try the places this direction was seen from before, one per go
        const L = this.keys.filter(k => k.q.angleTo(pic.q) < 0.5 && now - k.at > 2500).sort((a, b) => a.c.distanceTo(this.c) - b.c.distanceTo(this.c)).filter((k, i, l) => !l.slice(0, i).some(e => e.c.distanceTo(k.c) < 0.25)); if (L.length) { const K = L[(this.turnNo = (this.turnNo || 0) + 1) % L.length]; this.comeBack(K.o.filter(e => !e[0].dead).map(e => ({ m: e[0], old: true, s: this.spot(e[0].p, pic, pic.q, K.c) })).filter(e => e.s && e.s[0] > 0 && e.s[1] > 0 && e.s[0] < pic.w && e.s[1] < pic.h), pic, pickFrom, ok, o, K.c); } }
    }
    this.marks = this.marks.filter(m => !m.dead); if (!zoomed && (ok || obs.length < 5 || this.lost > 15)) this.grow(pic, vis, cell, busy, o.depth); this.stats.ms += (performance.now() - t0 - this.stats.ms) * 0.1; return true;
  }
  // every look from a new side says a bit more about how far away a landmark really is
  learn(b, pic) {
    const m = b.m, [j0, j1, ru, rw] = b.j, D = m.p.distanceTo(m.c0), R2 = 2.2, v = m.sl * m.sl, S = R2 + v * (j0 * j0 + j1 * j1), k = clamp(v * (j0 * ru + j1 * rw) / S, -0.25, 0.25); m.sl = Math.max(0.012, Math.sqrt(v * R2 / S)); m.p.copy(m.c0).addScaledVector(m.r0, clamp(D * Math.exp(k), 0.2, 40)); m.par = Math.max(m.par, m.r0.angleTo(m.p.clone().sub(pic.c)));
    const s = this.spot(m.p, pic); if (s) { const t = this.ray(pic, b.x, b.y).multiplyScalar(s[2]).add(pic.c).sub(m.p).multiplyScalar(m.sl < 0.1 || m.par < 0.03 ? 0.04 : 0); m.p.add(t); m.c0.add(t); }
  }
  set(q, pic) { this.corr.copy(q).multiply(pic.gq.clone().invert()).normalize(); pic.q = q.clone(); }
  // Remember what was seen from here. Every few steps, all these views are compared at once (bundle adjustment): places of the
  // landmarks and of the phone are corrected together until they agree. The depth map only decides the overall size
  key(pic, obs) {
    const L = this.keys[this.keys.length - 1], good = obs.filter(b => b.r < 3.5 && !b.m.dead); if (good.length < 6) return; const mid = good.map(b => b.m.p.distanceTo(pic.c)).sort((a, b) => a - b)[good.length >> 1];
    if (L && pic.c.distanceTo(L.c) < mid * 0.045 && pic.q.angleTo(L.q) < 0.22) return;
    const K = { q: pic.q.clone(), c: pic.c.clone(), f: pic.f, w: pic.w, h: pic.h, at: pic.at, o: good.map(b => { b.m.keyed = true; return [b.m, b.x - pic.w / 2, b.y - pic.h / 2]; }) }; this.keys.push(K); if (this.keys.length > 70) this.keys.splice(1 + Math.floor(Math.random() * 40), 1);
    if (this.keys.length > 1) { const q0 = K.q.clone(), c0 = K.c.clone(); if (this.bundle(K)) { const dq = K.q.clone().multiply(q0.invert()); this.corr.premultiply(dq).normalize(); pic.q.premultiply(dq); this.vel.applyQuaternion(dq); this.c.sub(c0).applyQuaternion(dq).add(K.c); pic.c = this.c.clone(); this.onFit && this.onFit(); } }
  }
  bundle(K) {
    const mine = new Set(K.o.map(o => o[0])), rest = this.keys.filter(k => k !== K).map(k => [k.o.reduce((n, o) => n + (mine.has(o[0]) ? 1 : 0), 0), k]).filter(e => e[0] > 3), recent = rest.slice(-5), others = rest.slice(0, -5).sort((a, b) => b[0] - a[0]).slice(0, 7);
    const ks = [...others, ...recent].map(e => e[1]).sort((a, b) => a.at - b.at).concat(K); if (ks.length < 2) return false; const n = ks.length, hold = n > 7 ? 2 : 1, D = 6 * n, ids = new Map(), ms = [];
    for (const k of ks) for (const o of k.o) if (!o[0].dead) { let e = ids.get(o[0]); if (!e) { e = { m: o[0], p: o[0].p.clone(), o: [] }; ids.set(o[0], e); ms.push(e); } e.o.push([ks.indexOf(k), o[1], o[2]]); } const pts = ms.filter(e => e.o.length > 1); if (pts.length < 6) return false;
    let Qs = ks.map(k => k.q.clone()), Cs = ks.map(k => k.c.clone()), Ps = pts.map(e => e.p), lam = 1e-3, first = 0; const turn = ks.map(() => [0, 0, 0]);
    const cost = (Qs, Cs, Ps) => { let E = 0; const v = new V3(); const inv = Qs.map(q => q.clone().invert()); pts.forEach((e, i) => { for (const [k, x, y] of e.o) { v.copy(Ps[i]).sub(Cs[k]).applyQuaternion(inv[k]); if (v.z > -0.05) { E += 100; continue; } const f = ks[k].f / -v.z, r = Math.hypot(x - f * v.x, y + f * v.y) / 0.6; E += r < 2 ? r * r : 4 * r - 4; } const z = (v.copy(Ps[i]).sub(e.m.c0).dot(e.m.r0) - e.m.d0) / (0.3 * e.m.d0), a = Math.abs(z); E += a < 0.6 ? z * z : 1.2 * a - 0.36; }); return E; };
    let E = first = cost(Qs, Cs, Ps);
    for (let it = 0; it < 5; it++) {
      const U = new Float64Array(D * D), g = new Float64Array(D), back = [], M = Qs.map(q => new THREE.Matrix4().makeRotationFromQuaternion(q.clone().invert()).elements);
      pts.forEach((e, i) => {
        const V = new Float64Array(9), b = new Float64Array(3), W = [];
        for (const [k, x, y] of e.o) {
          const m = M[k], F = ks[k].f, dx = Ps[i].x - Cs[k].x, dy = Ps[i].y - Cs[k].y, dz = Ps[i].z - Cs[k].z, vx = m[0] * dx + m[4] * dy + m[8] * dz, vy = m[1] * dx + m[5] * dy + m[9] * dz, vz = m[2] * dx + m[6] * dy + m[10] * dz; if (vz > -0.05) continue;
          const iz = 1 / -vz, ru = x - F * vx * iz, rw = y + F * vy * iz, rr = Math.hypot(ru, rw) / 0.6, wt = (rr > 2 ? 2 / rr : 1) / 0.36, Jp = [[0, 0, 0], [0, 0, 0]], Jc = [new Float64Array(6), new Float64Array(6)];
          for (let a = 0; a < 3; a++) { const cx = m[a * 4], cy = m[a * 4 + 1], cz = m[a * 4 + 2]; Jp[0][a] = F * (cx * iz + vx * cz * iz * iz); Jp[1][a] = -F * (cy * iz + vy * cz * iz * iz); }
          for (let t = 0; t < 2; t++) { const [px, py, pz] = Jp[t]; Jc[t][0] = -px; Jc[t][1] = -py; Jc[t][2] = -pz; Jc[t][3] = py * dz - pz * dy; Jc[t][4] = pz * dx - px * dz; Jc[t][5] = px * dy - py * dx; }   // d(R'v)/dw = Jp . (d x w)
          const rs = [ru, rw], w = new Float64Array(18), free = k >= hold; for (let t = 0; t < 2; t++) { for (let a = 0; a < 3; a++) { b[a] += wt * Jp[t][a] * rs[t]; for (let c = 0; c < 3; c++) V[a * 3 + c] += wt * Jp[t][a] * Jp[t][c]; } if (free) for (let a = 0; a < 6; a++) { g[k * 6 + a] += wt * Jc[t][a] * rs[t]; for (let c = 0; c < 6; c++) U[(k * 6 + a) * D + k * 6 + c] += wt * Jc[t][a] * Jc[t][c]; for (let c = 0; c < 3; c++) w[a * 3 + c] += wt * Jc[t][a] * Jp[t][c]; } } if (free) W.push([k, w]);
        }
        const o = e.m, r0 = [o.r0.x, o.r0.y, o.r0.z], sg = 0.3 * o.d0, z = ((Ps[i].x - o.c0.x) * r0[0] + (Ps[i].y - o.c0.y) * r0[1] + (Ps[i].z - o.c0.z) * r0[2] - o.d0) / sg, wt = (Math.abs(z) > 0.6 ? 0.6 / Math.abs(z) : 1) / sg; for (let a = 0; a < 3; a++) { b[a] -= wt * z * r0[a]; for (let c = 0; c < 3; c++) V[a * 3 + c] += wt / sg * r0[a] * r0[c]; V[a * 4] += 1e-3; V[a * 4] *= 1 + lam; }
        const [A, B, C, , E1, F1, , , I] = V, x0 = E1 * I - F1 * F1, x1 = C * F1 - B * I, x2 = B * F1 - C * E1, det = A * x0 + B * x1 + C * x2; if (Math.abs(det) < 1e-18) { back.push(null); return; } const y1 = A * I - C * C, y2 = B * C - A * F1, z2 = A * E1 - B * B, iV = [x0, x1, x2, x1, y1, y2, x2, y2, z2].map(q => q / det); back.push({ iV, b, W });
        for (const [k, w] of W) { const T = new Float64Array(18); for (let a = 0; a < 6; a++) for (let c = 0; c < 3; c++) T[a * 3 + c] = w[a * 3] * iV[c] + w[a * 3 + 1] * iV[3 + c] + w[a * 3 + 2] * iV[6 + c]; for (let a = 0; a < 6; a++) g[k * 6 + a] -= T[a * 3] * b[0] + T[a * 3 + 1] * b[1] + T[a * 3 + 2] * b[2]; for (const [l, u] of W) for (let a = 0; a < 6; a++) for (let c = 0; c < 6; c++) U[(k * 6 + a) * D + l * 6 + c] -= T[a * 3] * u[c * 3] + T[a * 3 + 1] * u[c * 3 + 1] + T[a * 3 + 2] * u[c * 3 + 2]; }
      });
      for (let k = 0; k < n; k++) for (let a = 0; a < 6; a++) { const i = k * 6 + a; if (k < hold) { U[i * D + i] = 1; g[i] = 0; } else { U[i * D + i] = U[i * D + i] * (1 + lam) + (a < 3 ? 0.5 : 1 / 0.02 ** 2); if (a > 2) g[i] -= turn[k][a - 3] / 0.02 ** 2; } }
      const x = solve(U, g, D); if (!x) break; const Q2 = Qs.map((q, k) => { const a = x[k * 6 + 3], b = x[k * 6 + 4], c = x[k * 6 + 5], t = Math.hypot(a, b, c); return t > 1e-10 ? q.clone().premultiply(new Q().setFromAxisAngle(new V3(a / t, b / t, c / t), t)).normalize() : q.clone(); }), C2 = Cs.map((c, k) => new V3(c.x + x[k * 6], c.y + x[k * 6 + 1], c.z + x[k * 6 + 2]));
      const P2 = Ps.map((p, i) => { const e = back[i]; if (!e) return p.clone(); const h = [e.b[0], e.b[1], e.b[2]]; for (const [k, w] of e.W) for (let c = 0; c < 3; c++) for (let a = 0; a < 6; a++) h[c] -= w[a * 3 + c] * x[k * 6 + a]; const v = e.iV; return new V3(p.x + v[0] * h[0] + v[1] * h[1] + v[2] * h[2], p.y + v[3] * h[0] + v[4] * h[1] + v[5] * h[2], p.z + v[6] * h[0] + v[7] * h[1] + v[8] * h[2]); });
      const e2 = cost(Q2, C2, P2); if (e2 < E) { const small = E - e2 < E * 0.004; Qs = Q2; Cs = C2; Ps = P2; for (let k = 0; k < n; k++) for (let a = 0; a < 3; a++) turn[k][a] += x[k * 6 + 3 + a]; E = e2; lam = Math.max(1e-5, lam * 0.3); if (small) break; } else lam *= 12;
    }
    if (!(E < first)) return false; ks.forEach((k, i) => { k.q.copy(Qs[i]); k.c.copy(Cs[i]); });
    pts.forEach((e, i) => { const m = e.m; m.p.copy(Ps[i]); const a = Ps[i].clone().sub(Cs[e.o[0][0]]).normalize(); m.par = Math.max(...e.o.map(o => a.angleTo(Ps[i].clone().sub(Cs[o[0]])))); }); this.stats.fit = Math.sqrt(E / pts.length); return true;
  }
  // landmarks from before: if enough of them are where they were, take out the drift since
  comeBack(old, pic, pickFrom, ok, o, at) {
    at = at || this.c; if (old.length < 5) return; let f = []; for (const e of pickFrom(old, 3, 40)) { const s = this.spot(e.m.p, pic, pic.q, at); if (!s) continue; const b = this.find(e.m, pic, s, Math.round(clamp(14 + this.stats.lostFor, 14, 44))); if (b) { b.dx = b.x - s[0]; b.dy = b.y - s[1]; f.push(b); } }
    this.stats.lostFor = clamp((this.stats.lostFor || 0) + 4, 0, 30); if (f.length < 5) return; let best = [], tol = 7; for (const a of f) { const g = f.filter(b => Math.hypot(a.dx - b.dx, a.dy - b.dy) < tol); if (g.length > best.length) best = g; } const there = o.gyro && this.place(f, pic, pic.q, 6); let at0 = at; if (there && there.in.length > best.length) { best = there.in; at0 = there.c; } if (best.length < 5) return;
    let res = this.fit(best, pic, pic.q, at0, { move: 1.2, gyro: o.gyro, free: true, turn: 0.06, lens: 1e-4 }); if (!res || res.good < Math.max(5, best.length * 0.5)) return;
    for (let k = 0; k < 2; k++) {   // that gives a first idea of where you are. From there, look again for everything that should be in view
      const g = [], all = []; let n = 0; for (const e of old) { const s = this.spot(e.m.p, pic, res.q, res.c); if (s && s[0] > 9 && s[1] > 9 && s[0] < pic.w - 10 && s[1] < pic.h - 10) all.push({ m: e.m, s }); }
      for (const e of pickFrom(all, 3, 45)) { n++; const b = this.seek(e.m, pic, e.s, k ? 8 : 14, res.q, res.c); if (b) g.push(b); } if (g.length < 6) return;
      const t = this.fit(g, pic, res.q, res.c, { move: 0.6, gyro: o.gyro, free: true, turn: 0.03, lens: 1e-4 }); if (!t || t.good < Math.max(6, g.length * 0.5)) return; res = t; best = g.filter(b => b.r < 3); if (k && best.length < n * 0.25) return;
    }
    if (res.rms > 1.6) return;
    const dq = res.q.clone().multiply(pic.q.clone().invert()), from = this.c.clone(), now = pic.at, was = new Set(old.map(e => e.m)), age = Math.max(...best.map(b => now - b.m.seen));
    for (const m of this.marks) if (!was.has(m) && !m.own && now - m.born < age) { m.p.sub(from).applyQuaternion(dq).add(res.c); m.c0.sub(from).applyQuaternion(dq).add(res.c); m.r0.applyQuaternion(dq); }
    for (const k of this.keys) if (now - k.at < age) { k.c.sub(from).applyQuaternion(dq).add(res.c); k.q.premultiply(dq); }   // things learned since then move along
    this.onShift && this.onShift(from, dq, res.c, now - age); this.c.copy(res.c); this.vel.set(0, 0, 0); this.set(res.q, pic); this.base.premultiply(dq).normalize(); pic.c = this.c.clone(); for (const b of best) { b.m.seen = now; b.m.bad = 0; b.m.n++; } for (const e of old) e.m.away = false; this.stats.back++; this.lost = 0; this.stats.lostFor = 0; return true;
  }
  // new landmarks where the picture has corners and few are known
  grow(pic, vis, cell, busy, depth) {
    const have = {}; for (const e of vis) if (!e.m.dead) { const k = cell(e.s[0], e.s[1]); have[k] = (have[k] || 0) + 1; } const { g, w, h } = pic, ds = vis.map(e => e.s[2]).sort((a, b) => a - b), mid = ds.length ? ds[ds.length >> 1] : 3; let made = 0;
    for (let tries = 0; tries < 9 && made < 5; tries++) { const k = Math.floor(Math.random() * 24); if ((have[k] || 0) >= 3) continue; const x0 = (k % 6) * w / 6, y0 = Math.floor(k / 6) * h / 4; let bx = 0, by = 0, bs = 0;
      for (let y = Math.max(9, y0 | 0); y < Math.min(h - 10, y0 + h / 4); y += 4) for (let x = Math.max(9, x0 | 0); x < Math.min(w - 10, x0 + w / 6); x += 4) { let a = 0, b = 0, c = 0; for (let j = -3; j <= 3; j += 2) for (let i = -3; i <= 3; i += 2) { const p = (y + j) * w + x + i, gx = g[p + 1] - g[p - 1], gy = g[p + w] - g[p - w]; a += gx * gx; b += gx * gy; c += gy * gy; } const s = (a + c) / 2 - Math.sqrt((a - c) ** 2 / 4 + b * b); if (s > bs) { bs = s; bx = x; by = y; } }
      if (bs < 1800 || busy(bx, by) || vis.some(e => Math.hypot(e.s[0] - bx, e.s[1] - by) < 8)) continue; const r = this.ray(pic, bx, by).normalize(), K = depth(pic.c, r); if (!K && depth(pic.c, r, true)) continue; const D = K || mid;   /* not mapped yet: a rough guess that is measured as you move */ const p = r.multiplyScalar(D).add(pic.c), s = this.spot(p, pic); const a = s && this.add(p, pic, bx, by, s[2]); if (a) { if (!K) a.sl = 0.6; made++; have[k] = (have[k] || 0) + 1; } }
  }
}
