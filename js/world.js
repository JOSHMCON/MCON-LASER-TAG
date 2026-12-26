// The real world around you: a rough 3D map from the camera, so shots land on real walls, floors and furniture and stay there.
// How it works:
//  - depth.js guesses how near everything in the picture is. The guess has no real units, so it is scaled with the floor
//    (gravity says which way is down, and the phone is held about 1.45 m up), people's height, and the map so far.
//  - each look is kept with the direction the phone was pointing. Together they cover the room as you turn.
//  - everything that hits hangs on an anchor: a direction and a distance. The gyro moves anchors as you turn, and a small
//    picture patch around each one is followed in the video, which keeps it in place while you walk.
import { ps1, sfxMech, sfx } from './guns.js';
const THREE = window.THREE, V3 = THREE.Vector3, clamp = (a, lo, hi) => Math.max(lo, Math.min(hi, a)), Y = new V3(0, 1, 0), HELD = 1.45, rnd = (a, b) => a + Math.random() * (b - a);
const GW = 56, GH = 33, MAX_SPIKES = 90, MAX_ANCHORS = 26;
// length, thickness and colour of each gun's spike
const SPIKE = { pistol: [0.7, 1, 0xffc83d], rifle: [0.8, 0.9, 0xff8a2b], shotgun: [0.5, 0.8, 0xe8357f], sniper: [1.7, 1.25, 0xa6ff3a], pulse: [1, 1, 0x33c3ff] };

export class World {
  constructor() {
    this.scene = new THREE.Scene(); this.root = new THREE.Group(); this.scene.add(this.root); this.scene.add(new THREE.AmbientLight(0xffffff, 0.7)); const l = new THREE.DirectionalLight(0xffffff, 0.6); l.position.set(1, 2, 2); this.scene.add(l);
    this.maps = []; this.anchors = []; this.spikes = []; this.flying = []; this.bits = []; this.blasts = []; this.ready = false; this.rate = 70; this.fail = ''; this.busy = false; this.last = 0; this.show = false; this.slow = 1; this.next = 0; this.stats = { ms: 0, n: 0, floor: 0, lock: 0 };
    this.dc = document.createElement('canvas'); this.dx = this.dc.getContext('2d', { willReadFrequently: true }); this.tc = document.createElement('canvas'); this.tx = this.tc.getContext('2d', { willReadFrequently: true }); this.pic = null; this.lastPic = 0;
    this.geo = new THREE.CylinderGeometry(0.004, 0.022, 0.48, 5); this.geo.translate(0, -0.24, 0); { const p = this.geo.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) c.fill(p.getY(i) < -0.3 ? 1 : 0.6, i * 3, i * 3 + 3); this.geo.setAttribute('color', new THREE.BufferAttribute(c, 3)); }   // the aim trainer's spike: tip at the origin
    this.cube = new THREE.BoxGeometry(1, 1, 1); this.ball = new THREE.IcosahedronGeometry(1, 1); this.mats = {}; this.fire = {};
    for (const k in SPIKE) this.mats[k] = new THREE.MeshBasicMaterial({ color: SPIKE[k][2], vertexColors: true });
    this.scorch = this.makeScorch(); this.makeMesh();
  }
  start() {
    if (this.w || this.fail) return; this.w = new Worker(new URL('./depth.js', import.meta.url), { type: 'module' });
    this.w.onmessage = ev => { const m = ev.data; if (m.type === 'ready') this.ready = true; else if (m.type === 'fail') { this.fail = m.msg; console.warn('depth', m.msg); } else { this.busy = false; if (m.type === 'depth' && this.shot) this.learn(m, this.shot); else if (m.type === 'error') { console.warn('depth', m.msg); this.last = performance.now() + 3000; } } };
    this.w.onerror = e => { this.fail = String(e.message || 'worker'); this.ready = false; this.busy = false; }; this.w.postMessage({ type: 'init' });
  }
  stop() { if (this.w) this.w.terminate(); this.w = null; this.ready = this.busy = false; this.shot = null; this.maps = []; this.mesh.visible = this.wave.visible = false; }
  clear() { this.maps = []; for (const a of [...this.anchors]) this.drop(a); for (const f of this.flying) this.root.remove(f.m); this.flying.length = 0; }

  // ---------- the map ----------
  look(video, view, people, now) {
    if (!this.ready || this.busy || now < this.next || now < this.last) return;
    // only look again when you've turned to somewhere new, or what we know here is getting old
    const near = this.maps.find(m => m.q.angleTo(view.q) < 0.3 && now - m.at < 9000 * this.slow); if (near && near.n > 1) return;
    const wide = view.sw >= view.sh, w = wide ? 280 : 154, h = wide ? 154 : 280, c = this.dc;
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } this.dx.drawImage(video, view.sx, view.sy, view.sw, view.sh, 0, 0, w, h); const img = this.dx.getImageData(0, 0, w, h);
    this.busy = true; this.last = now; this.shot = { q: view.q.clone(), fx: view.f * w / view.sw, fy: view.f * h / view.sh, people: people.map(b => ({ x: b.x, y: b.y, w: b.w, h: b.h, dist: b.dist })), at: now }; this.w.postMessage({ type: 'depth', img }, [img.data.buffer]);
  }
  learn(m, s) {
    const { w, h, d } = m, inv = s.q.clone().invert(), up = Y.clone().applyQuaternion(inv), P = [], floor = [], v = new V3(), old = this.maps.slice(-6); this.stats.ms = m.ms; this.stats.n++; this.next = performance.now() + clamp(m.ms * 2.5, 1200, 5000) * this.slow;
    for (let y = 4; y < h; y += 6) for (let x = 4; x < w; x += 6) {
      const D = d[y * w + x]; v.set((x - w / 2) / s.fx, (h / 2 - y) / s.fy, -1); const e = -v.dot(up); if (e > 0.12) floor.push([D, e / HELD]);
      if (old.length && (x + y) % 4 === 0) { const q = this.sample(v.clone().applyQuaternion(s.q), old); if (q) P.push([D, 1 / q.z, 0.5]); }
    }
    let best = null, bs = 0; const N = floor.length;   // the floor: the one straight line many low points agree on, with little below it
    if (N > 50) for (let i = 0; i < 70; i++) { const p = floor[Math.random() * N | 0], q = floor[Math.random() * N | 0]; if (Math.abs(p[1] - q[1]) < 0.08 || Math.abs(p[0] - q[0]) < 1e-3) continue; const a = (p[1] - q[1]) / (p[0] - q[0]), b = p[1] - a * p[0]; if (a <= 0) continue; let n = 0; for (const o of floor) { const g = a * o[0] + b - o[1]; if (Math.abs(g) < 0.05 * o[1] + 0.008) n++; else if (g < -0.15 * o[1]) n--; } if (n > bs) { bs = n; best = [a, b]; } }
    this.stats.floor = N ? bs / N : 0;
    if (best && bs > Math.max(40, N * 0.22)) { for (const o of floor) if (Math.abs(best[0] * o[0] + best[1] - o[1]) < 0.05 * o[1] + 0.008) P.push([o[0], o[1], 1]); } else best = null;
    for (const b of s.people) { const x = clamp((b.x + b.w / 2) * w | 0, 2, w - 3), y = clamp((b.y + b.h * 0.35) * h | 0, 2, h - 3); for (let i = 0; i < 12; i++) P.push([d[y * w + x], 1 / b.dist, best ? 0.4 : 2]); }
    let a, b; const so = Float32Array.from(d.filter((_, i) => i % 37 === 0)).sort(), lo = so[so.length * 0.05 | 0], hi = so[so.length * 0.97 | 0];
    const guess = () => { a = (1 / 1.2 - 1 / 6) / Math.max(1e-3, hi - lo); b = 1 / 6 - a * lo; };
    if (best) [a, b] = best; else guess();
    if (P.length > 10) { for (let k = 0; k < 8; k++) { let S = 0, X = 0, Q = 0, XX = 0, XQ = 0; for (const [D, q, w0] of P) { const r = Math.abs(a * D + b - q) / q, t = w0 / (q * q) * (k && r > 0.12 ? 0.12 / r : 1); S += t; X += t * D; Q += t * q; XX += t * D * D; XQ += t * D * q; } const den = S * XX - X * X; if (Math.abs(den) < 1e-9 * S * XX) break; const na = (S * XQ - X * Q) / den; if (na <= 0) { if (best) [a, b] = best; else guess(); break; } a = na; b = (Q - a * X) / S; } }
    const z = new Float32Array(w * h); for (let i = 0; i < z.length; i++) z[i] = 1 / clamp(a * d[i] + b, 1 / 40, 1 / 0.25);
    const seen = this.maps.find(o => o.q.angleTo(s.q) < 0.12);
    this.maps = this.maps.filter(o => s.at - o.at < 45000 && o.q.angleTo(s.q) > 0.12); this.maps.push({ q: s.q, inv, fx: s.fx, fy: s.fy, w, h, z, at: s.at, n: seen && s.at - seen.at < 6000 ? seen.n + 1 : 1 }); if (this.maps.length > 14) this.maps.shift();
    this.shape(this.maps[this.maps.length - 1]); this.settle();
  }
  // what is in that direction? The newest look that saw it answers
  sample(dir, maps) {
    const v = new V3(); maps = maps || this.maps;
    for (let i = maps.length - 1; i >= 0; i--) { const m = maps[i]; v.copy(dir).applyQuaternion(m.inv); if (v.z > -0.05) continue; const x = Math.round(m.w / 2 + v.x / -v.z * m.fx), y = Math.round(m.h / 2 - v.y / -v.z * m.fy); if (x < 4 || y < 4 || x > m.w - 5 || y > m.h - 5) continue; return { m, x, y, z: m.z[y * m.w + x], k: m.z[y * m.w + x] / -v.z }; }
    return null;
  }
  at(m, x, y) { const z = m.z[y * m.w + x]; return new V3((x - m.w / 2) / m.fx * z, (m.h / 2 - y) / m.fy * z, -z).applyQuaternion(m.q); }
  // where a shot in this direction lands, and which way that surface faces
  hit(dir) {
    dir = dir.clone().normalize(); const s = this.sample(dir), n = dir.clone().negate();
    if (!s) { const e = -dir.y, d = e > 0.12 ? Math.min(12, HELD / e) : 5; if (e > 0.12 && d < 12) n.copy(Y); return { p: dir.multiplyScalar(d), n, d, real: false }; }
    const c = this.at(s.m, s.x, s.y), g = 4, a = this.at(s.m, s.x + g, s.y).sub(this.at(s.m, s.x - g, s.y)), b = this.at(s.m, s.x, s.y - g).sub(this.at(s.m, s.x, s.y + g)), lim = s.z * 0.35;
    if (a.length() < lim && b.length() < lim) { const q = a.cross(b); if (q.lengthSq() > 1e-12) { q.normalize(); if (q.dot(dir) > 0) q.negate(); if (q.dot(dir) < -0.08) n.copy(q); } }
    return { p: dir.multiplyScalar(s.k), n, d: c.length(), real: true };
  }
  // a mesh of the newest look: hides effects behind real things, and lights up as a blast rolls over it
  makeMesh() {
    this.mg = new THREE.BufferGeometry(); this.mg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(GW * GH * 3), 3)); this.mg.setIndex(new THREE.BufferAttribute(new Uint16Array((GW - 1) * (GH - 1) * 6), 1));
    this.mesh = new THREE.Mesh(this.mg, new THREE.ShaderMaterial({ colorWrite: false, side: THREE.DoubleSide, vertexShader: 'void main(){ vec3 p = position * (1.1 + 0.12 / max(0.3, length(position))); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }', fragmentShader: 'void main(){ gl_FragColor = vec4(0.0); }' }));
    this.wave = new THREE.Mesh(this.mg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, extensions: { derivatives: true },
      uniforms: { uC: { value: new V3() }, uR: { value: 0 }, uA: { value: 0 }, uShow: { value: 0 } }, vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 uC; uniform float uR, uA, uShow; varying vec3 vP; void main(){ vec3 q = vP / 0.25, g = abs(fract(q) - 0.5) / max(fwidth(q), vec3(1e-4)), n = abs(normalize(cross(dFdx(vP), dFdy(vP)))); vec3 u = g + step(0.8, n) * 1e3; float line = 1.0 - smoothstep(0.0, 1.1, min(u.x, min(u.y, u.z))); float d = length(vP - uC), w = smoothstep(0.7, 0.0, abs(d - uR)) * uA; float a = max(line * w, max(w * 0.22, line * uShow)); vec3 c = mix(vec3(0.2, 0.765, 1.0), vec3(1.0, 0.45, 0.2), clamp(w * 2.0, 0.0, 1.0)); gl_FragColor = vec4(c * a, a); }' }));
    for (const o of [this.mesh, this.wave]) { o.frustumCulled = false; o.visible = false; this.root.add(o); } this.mesh.renderOrder = -10; this.wave.renderOrder = 5;
  }
  shape(m) {
    const P = this.mg.attributes.position, I = this.mg.index; let n = 0; const Z = new Float32Array(GW * GH);
    for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) { const x = Math.round(i / (GW - 1) * (m.w - 1)), y = Math.round(j / (GH - 1) * (m.h - 1)), p = this.at(m, x, y); P.setXYZ(j * GW + i, p.x, p.y, p.z); Z[j * GW + i] = m.z[y * m.w + x]; }
    const tri = (a, b, c) => { const lo = Math.min(Z[a], Z[b], Z[c]), hi = Math.max(Z[a], Z[b], Z[c]); if (hi < lo * 1.35) { I.array[n++] = a; I.array[n++] = b; I.array[n++] = c; } };
    for (let j = 0; j < GH - 1; j++) for (let i = 0; i < GW - 1; i++) { const a = j * GW + i; tri(a, a + GW, a + 1); tri(a + 1, a + GW, a + GW + 1); }
    this.mg.setDrawRange(0, n); P.needsUpdate = I.needsUpdate = true; this.meshAt = performance.now();
  }
  // walked closer or further? Slide what is stuck in the world to its new distance
  settle() { for (const a of this.anchors) { if (a.track) continue; const L = a.g.position.length(), s = this.sample(a.g.position); if (!s || performance.now() - a.born < 700) continue; const r = s.k / L; if (r > 0.75 && r < 1.35) a.want = s.k; } }

  // ---------- anchors ----------
  anchor(p, track, view) {
    if (track) { let a = this.anchors.find(o => o.track === track); if (!a) a = this.newAnchor(p, track); return a; }
    let best = null, bd = 0.3 * Math.max(1, p.length() / 4); for (const a of this.anchors) if (!a.track) { const d = a.g.position.distanceTo(p); if (d < bd) { bd = d; best = a; } } if (best) return best;
    const a = this.newAnchor(p, null); this.patch(a, view); return a;
  }
  newAnchor(p, track) { while (this.anchors.length >= MAX_ANCHORS) this.drop(this.anchors[0]); const a = { g: new THREE.Group(), track, born: performance.now(), want: 0, tpl: null }; a.g.position.copy(p); this.root.add(a.g); this.anchors.push(a); return a; }
  drop(a) { this.root.remove(a.g); a.g.traverse(o => { if (o.userData.own) o.material.dispose(); }); a.gone = true; this.anchors = this.anchors.filter(o => o !== a); this.spikes = this.spikes.filter(o => o.a !== a); }
  grab(video, view, now) {
    const w = view.sw >= view.sh ? 256 : Math.round(256 * view.sw / view.sh), h = view.sw >= view.sh ? Math.round(256 * view.sh / view.sw) : 256, c = this.tc; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    this.tx.drawImage(video, view.sx, view.sy, view.sw, view.sh, 0, 0, w, h); const d = this.tx.getImageData(0, 0, w, h).data, g = new Uint8Array(w * h); for (let i = 0; i < g.length; i++) g[i] = (d[i * 4] * 77 + d[i * 4 + 1] * 151 + d[i * 4 + 2] * 28) >> 8;
    this.pic = { w, h, d, g, f: view.f * w / view.sw, q: view.q.clone(), inv: view.q.clone().invert(), at: now }; this.lastPic = now;
  }
  spot(p, pic) { const v = p.clone().applyQuaternion(pic.inv); return v.z > -0.05 ? null : [pic.w / 2 + v.x / -v.z * pic.f, pic.h / 2 - v.y / -v.z * pic.f, -v.z]; }
  read(pic, x, y, st, out) { const R = 7; let k = 0, s = 0; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const X = Math.round(x + i * st), Yy = Math.round(y + j * st), v = X < 0 || Yy < 0 || X >= pic.w || Yy >= pic.h ? 0 : pic.g[Yy * pic.w + X]; out[k++] = v; s += v; } s /= k; let e = 0; for (let i = 0; i < k; i++) { out[i] -= s; e += out[i] * out[i]; } return Math.sqrt(e); }
  patch(a, view) { const c = this.pic; if (!c) return; const s = this.spot(a.g.position, c); if (!s || s[0] < 12 || s[1] < 12 || s[0] > c.w - 13 || s[1] > c.h - 13) return; const t = new Float32Array(225), e = this.read(c, s[0], s[1], 1, t); a.tpl = e > 60 ? { t, e, k: c.f / s[2] } : null; a.tried = true; }
  // follow the picture around every anchor on screen
  follow(video, view, people, now) {
    if (now - this.lastPic < this.rate || !(this.flying.length || this.anchors.some(a => a.on !== false || now - a.born < 500 || now - (a.look || 0) > 400))) return; this.grab(video, view, now); const c = this.pic, buf = new Float32Array(225), moves = [], lost = [];
    for (const a of this.anchors) {
      if (a.track) continue; const s = this.spot(a.g.position, c); a.look = now; a.hide = false; a.on = !!s && s[0] > 10 && s[1] > 10 && s[0] < c.w - 11 && s[1] < c.h - 11; if (!a.on) continue;
      if (people.some(b => s[0] / c.w > b.x && s[0] / c.w < b.x + b.w && s[1] / c.h > b.y && s[1] / c.h < b.y + b.h && b.dist < a.g.position.length() * 1.15)) { a.hide = true; continue; }   // somebody is standing in front of it
      if (!a.tpl) { if (!a.tried) this.patch(a, view); lost.push([a, s]); continue; } const st = clamp(c.f / s[2] / a.tpl.k, 0.3, 3.2); let bx = 0, by = 0, bs = -1;
      const test = (dx, dy) => { const e = this.read(c, s[0] + dx, s[1] + dy, st, buf); if (e < 20) return; let q = 0; for (let i = 0; i < 225; i++) q += buf[i] * a.tpl.t[i]; q = q / (e * a.tpl.e) - Math.hypot(dx, dy) * 0.004; if (q > bs) { bs = q; bx = dx; by = dy; } };
      for (let j = -9; j <= 9; j += 3) for (let i = -9; i <= 9; i += 3) test(i, j); const cx = bx, cy = by; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (i || j) test(cx + i, cy + j);
      a.lock = bs; if (bs < 0.62) { lost.push([a, s]); if (bs < 0.4 && (a.bad = (a.bad || 0) + 1) > 25) { a.bad = 0; this.patch(a, view); } continue; } a.bad = 0;
      moves.push([bx, by]); this.shift(a, s, bx * 0.8, by * 0.8, c); if (st > 1.3 || st < 0.77) { if (bs > 0.7) this.patch(a, view); }
    }
  if (moves.length) {   // smoke, debris and shots in the air stay with the room as well
      const mid = i => moves.map(m => m[i]).sort((p, q) => p - q)[moves.length >> 1], turn = new THREE.Quaternion().setFromUnitVectors(new V3(0, 0, -1), new V3(mid(0) * 0.8 / c.f, -mid(1) * 0.8 / c.f, -1).normalize()); turn.premultiply(c.q).multiply(c.inv);
      for (const b of this.bits) b.m.position.applyQuaternion(turn); for (const f of this.flying) f.from.applyQuaternion(turn); for (const b of this.blasts) b.p.applyQuaternion(turn); }
    if (moves.length && lost.length) { const med = i => moves.map(m => m[i]).sort((p, q) => p - q)[moves.length >> 1], mx = med(0), my = med(1); for (const [a, s] of lost) this.shift(a, s, mx * 0.8, my * 0.8, c); }   // plain surfaces move with their neighbours
    this.stats.lock = moves.length;
  }
  shift(a, s, dx, dy, c) { a.g.position.copy(new V3((s[0] + dx - c.w / 2) / c.f, (c.h / 2 - s[1] - dy) / c.f, -1).multiplyScalar(s[2]).applyQuaternion(c.q)); }
  colour(p) { const c = this.pic, s = c && this.spot(p, c); if (!s) return 0x9a9a9a; const x = clamp(Math.round(s[0]), 0, c.w - 1), y = clamp(Math.round(s[1]), 0, c.h - 1), i = (y * c.w + x) * 4; return (c.d[i] << 16) | (c.d[i + 1] << 8) | c.d[i + 2]; }

  // ---------- shots ----------
  spike(gun, from, p, n, track) {
    const [len, wid] = SPIKE[gun] || SPIKE.pulse, m = new THREE.Mesh(this.geo, this.mats[gun] || this.mats.pulse), k = Math.max(0.5, p.length() / 4); m.scale.set(wid * k * 1.35, len * k * 1.1, wid * k * 1.35);
    const d = p.clone().sub(from), dist = d.length(); d.multiplyScalar(1 / Math.max(dist, 1e-4)); m.quaternion.setFromUnitVectors(Y, d); m.position.copy(from); this.root.add(m); this.launch({ m, from, p, n, d, dist, t: 0, v: 60, track, k });
  }
  // from here on it belongs to the room, not to you: it flies to the real spot it was aimed at, which is followed in the picture
  launch(f) { if (!f.track) { f.a = this.anchor(f.p, null); f.off = f.p.clone().sub(f.a.g.position); } this.flying.push(f); }
  shell(gun, from, p, n, secs, done, track) {
    const g = new THREE.Group(), pink = ps1(0xe8357f), grey = ps1(0xd8d8dc);
    if (gun === 'bazooka') { const c = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.16, 12), pink); c.position.y = 0.1; g.add(c); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.16, 12), grey); b.position.y = -0.05; g.add(b); }
    else { g.add(new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), ps1(0x4f5e3c))); g.add(new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 6, 14), pink)); }
    const d = p.clone().sub(from), dist = d.length(); d.normalize(); g.quaternion.setFromUnitVectors(Y, d); g.position.copy(from); g.scale.setScalar(1.5); this.root.add(g); this.launch({ m: g, from, p, n, d, dist, t: 0, v: dist / secs, shell: true, track, arc: gun === 'launcher' ? Math.min(0.9, dist * 0.12) : 0, done, puff: 0 });
  }
  // muzzle smoke: let go into the room, so it stays behind when you turn
  smoke(gun, from) { const big = gun === 'bazooka', n = big ? 7 : gun === 'shotgun' || gun === 'sniper' ? 3 : 1; for (let i = 0; i < n; i++) this.bit(from.clone().add(new V3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(big ? 0.09 : 0.03)), new V3(rnd(-0.1, 0.1), rnd(0.05, 0.25), rnd(-0.1, 0.1)), big ? 0.08 : 0.025, new THREE.MeshBasicMaterial({ color: 0xd6d6da, transparent: true, opacity: 0.45 }), big ? 1.1 : 0.6, { ball: true, grow: 1.8, fade: true, own: true }); }
  bit(p, v, size, mat, life, o) { const m = new THREE.Mesh(o && o.ball ? this.ball : this.cube, mat); m.position.copy(p); m.scale.setScalar(size); m.rotation.set(Math.random() * 3, Math.random() * 3, 0); this.root.add(m); this.bits.push({ m, v, life, max: life, size, ...o }); if (this.bits.length > 170) { const b = this.bits.shift(); this.root.remove(b.m); } }
  chips(p, n, count, speed, size, col) { const mat = ps1(col), dark = ps1(new THREE.Color(col).multiplyScalar(0.55).getHex()); for (let i = 0; i < count; i++) this.bit(p.clone().addScaledVector(n, 0.02), n.clone().multiplyScalar(rnd(0.4, 1) * speed).add(new V3(rnd(-1, 1), rnd(-0.4, 1), rnd(-1, 1)).multiplyScalar(speed * 0.55)), size * rnd(0.5, 1.3), i % 2 ? mat : dark, rnd(0.6, 1.3), { g: 6, spin: rnd(-12, 12) }); }
  land(f, view) {
    const a = this.anchor(f.p, f.track, view), side = new V3(rnd(-1, 1), rnd(-0.7, 1), rnd(-1, 1)); side.addScaledVector(f.d, -side.dot(f.d));
    // tip buried along the shot, leaning a little so you see its length and not just its end
    const d = f.d.clone().addScaledVector(f.n, -0.35).addScaledVector(side.normalize(), rnd(0.35, 0.8)).normalize(); f.m.quaternion.setFromUnitVectors(Y, d); this.root.remove(f.m); f.m.position.copy(f.p).sub(a.g.position).addScaledVector(d, 0.1 * f.k * Math.min(1, f.m.scale.y)); if (f.track) f.m.position.multiplyScalar(1); a.g.add(f.m);
    this.spikes.push({ m: f.m, a, age: 0, s: f.m.scale.clone() }); while (this.spikes.length > MAX_SPIKES) { const o = this.spikes.shift(); o.a.g.remove(o.m); }
    if (!f.track) this.chips(f.p, f.n, 3, 1.3, 0.022 * f.k, this.colour(f.p)); if (f.p.length() < 20) { sfxMech(0, 1100, 0.018); sfxMech(0.012, 2600, 0.008); }
  }
  explode(p, n, big, view, onBody) {
    const col = this.colour(p), L = p.length(), z = clamp(L / 4, 0.3, 1.5) * big, w = (v, k) => n.clone().multiplyScalar(v).add(new V3(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(v * k)); sfx.boom(); this.blasts.push({ p: p.clone(), t: 0 });
    for (const [c, s, v, cnt] of [[0xfff3c8, 0.17, 0.5, 5], [0xffc83d, 0.15, 1.5, 9], [0xff8a2b, 0.13, 2.4, 12], [0xe8357f, 0.09, 3.4, 12]]) { const mat = this.fire[c] || (this.fire[c] = new THREE.MeshBasicMaterial({ color: c })); for (let i = 0; i < cnt; i++) this.bit(p.clone().addScaledVector(n, 0.08 * z), w(v * z, 1.1), s * z * rnd(0.6, 1.2), mat, rnd(0.3, 0.65), { ball: i % 3 > 0, grow: 0.9, pop: true }); }
    for (let i = 0; i < 12; i++) this.bit(p.clone().addScaledVector(n, 0.12 * z), w(rnd(0.3, 0.9) * z, 0.8).add(new V3(0, 0.45 * z, 0)), rnd(0.07, 0.15) * z, new THREE.MeshBasicMaterial({ color: i % 2 ? 0x5c585c : 0x8f8b8c, transparent: true }), rnd(1, 2.3), { ball: true, grow: 1.3, fade: true, own: true, max2: 0.7 });
    this.chips(p, n, onBody ? 8 : 34, 3.6 * Math.sqrt(z), 0.05 * z, col); if (onBody) return;
    const a = this.anchor(p, null, view), k = new THREE.Mesh(new THREE.PlaneGeometry(1.3 * z, 1.3 * z), new THREE.MeshBasicMaterial({ map: this.scorch, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide })); k.userData.own = true;
    k.quaternion.setFromUnitVectors(new V3(0, 0, 1), n); k.rotateZ(Math.random() * 6.28); k.position.copy(p).sub(a.g.position).addScaledVector(n, 0.03); k.renderOrder = -5; a.g.add(k);
  }
  makeScorch() {   // a burnt crater with cracks
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d'); for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const a = Math.atan2(y - 32, x - 32), r = Math.hypot(x - 32, y - 32) / (24 + 5 * Math.sin(a * 5) + 3 * Math.sin(a * 11 + 1)), k = 1 - r; if (k > 0 && Math.random() < k * 3) { c.fillStyle = r < 0.3 ? 'rgba(8,6,10,.95)' : r < 0.42 && Math.random() < 0.3 ? 'rgba(255,120,40,.9)' : `rgba(16,12,18,${Math.min(0.9, k * 1.6)})`; c.fillRect(x, y, 1, 1); } }
    c.fillStyle = 'rgba(5,4,8,.95)'; for (let i = 0; i < 9; i++) { let a = i / 9 * 6.28 + Math.random() * 0.5, x = 32, y = 32; for (let k = 0; k < rnd(20, 31); k++) { a += rnd(-0.35, 0.35); x += Math.cos(a); y += Math.sin(a); c.fillRect(x | 0, y | 0, k < 14 ? 2 : 1, 1); } } const t = new THREE.CanvasTexture(cv); t.magFilter = THREE.NearestFilter; return t;
  }

  // ---------- every frame ----------
  tick(dt, view, place) {
    this.root.quaternion.copy(view.q).invert();
    for (let i = this.flying.length - 1; i >= 0; i--) { const f = this.flying[i]; f.t += dt * f.v; if (f.a && !f.a.gone) f.p.copy(f.a.g.position).add(f.off); else if (f.track) { const q = place(f.track); if (q) f.p.copy(q); }
      if (f.t < f.dist) { f.m.position.lerpVectors(f.from, f.p, f.t / f.dist); if (f.arc) { f.m.position.y += Math.sin(f.t / f.dist * Math.PI) * f.arc; f.m.rotation.x += dt * 8; } if (f.shell && (f.puff -= dt) <= 0) { f.puff = 0.025; this.bit(f.m.position, new V3(0, 0.1, 0), 0.05, new THREE.MeshBasicMaterial({ color: 0xd6d6da, transparent: true, opacity: 0.6 }), 0.6, { ball: true, grow: 1.5, fade: true, own: true }); } continue; }
      this.flying.splice(i, 1); if (f.shell) { this.root.remove(f.m); f.done(f.p); } else this.land(f, view); }
    for (const a of [...this.anchors]) { if (!a.track) a.g.visible = !a.hide; if (a.track) { const p = place(a.track); if (p === undefined) { this.drop(a); continue; } a.g.visible = !!p; if (p) a.g.position.copy(p); } else if (a.want) { const L = a.g.position.length(), n = L + (a.want - L) * Math.min(1, dt * 3); a.g.position.multiplyScalar(n / L); if (Math.abs(n - a.want) < 0.02) a.want = 0; } }
    for (let i = this.spikes.length - 1; i >= 0; i--) { const s = this.spikes[i]; s.age += dt; const max = s.a.track ? 6 : 90; if (s.age > max) { s.a.g.remove(s.m); this.spikes.splice(i, 1); } else if (s.age > max - 1) s.m.scale.copy(s.s).multiplyScalar(max - s.age); }
    for (const a of [...this.anchors]) if (performance.now() - a.born > 95000 && !this.spikes.some(s => s.a === a)) this.drop(a);
    for (let i = this.bits.length - 1; i >= 0; i--) { const b = this.bits[i]; b.life -= dt; if (b.life <= 0) { this.root.remove(b.m); if (b.own) b.m.material.dispose(); this.bits.splice(i, 1); continue; } if (b.g) { b.v.y -= b.g * dt; if (b.m.position.y < -HELD && b.v.y < 0) { b.v.y *= -0.3; b.v.x *= 0.6; b.v.z *= 0.6; } b.m.rotation.x += b.spin * dt; } else b.v.multiplyScalar(Math.exp(-dt * 3)); b.m.position.addScaledVector(b.v, dt); const k = b.life / b.max; if (b.pop) b.m.scale.setScalar(b.size * (1 + (1 - k) * b.grow) * Math.min(1, k * 2.2)); else if (b.grow) b.m.scale.setScalar(b.size * (1 + (1 - k) * b.grow)); else b.m.scale.setScalar(b.size * Math.min(1, k * 3)); if (b.fade) b.m.material.opacity = Math.min(1, k * 1.6) * 0.9; }
    for (const b of this.blasts) b.t += dt; this.blasts = this.blasts.filter(b => b.t < 0.9); const b = this.blasts[this.blasts.length - 1], U = this.wave.material.uniforms, fresh = this.meshAt && performance.now() - this.meshAt < 2500;
    this.mesh.visible = !!fresh; this.wave.visible = !!fresh && (!!b || this.show); U.uShow.value = this.show ? 0.55 : 0; U.uA.value = b ? 1 - b.t / 0.9 : 0; if (b) { U.uC.value.copy(b.p); U.uR.value = b.t * 6; }
  }
}
