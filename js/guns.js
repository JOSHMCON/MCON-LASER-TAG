// Gun models, recoil, reloads and sounds, taken from the aim trainer (MCON-AIM-TESTER) so they look and feel the same.
// Generated from that game's source, then wrapped in this module. THREE r128 is a global.
const THREE = window.THREE;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
const TEXT_LAYER = 1, FOREST = 0;
export let actx = null; let master = null;
export function audio() { try { if (!actx) { actx = new (window.AudioContext || window.webkitAudioContext)(); master = actx.createGain(); master.gain.value = 2.2; master.connect(actx.destination); } if (actx.state !== 'running') actx.resume(); } catch (_) {} }
export function setVolume(v) { if (master) master.gain.value = 2.2 * v; }
const OUT = () => master;
function beep(freq, dur, type, vol, slide) {
  if (!actx) return;
  try { beepRaw(freq, dur, type, vol, slide); } catch (_) {}
}
function beepRaw(freq, dur, type, vol, slide) {
  const t = actx.currentTime, o = actx.createOscillator(), g = actx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(OUT()); o.start(t); o.stop(t + dur + 0.02);
}
// shared white noise for wind, footsteps
let noiseBuf = null;
function noise() {
  if (!noiseBuf) { noiseBuf = actx.createBuffer(1, actx.sampleRate * 2, actx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const src = actx.createBufferSource(); src.buffer = noiseBuf; return src;
}
export const WEAPONS = {
  pistol:   { name: 'Pistol',           kind: 'hitscan', auto: false, rate: 6,   pellets: 1, spread: 0.4, impulse: 4,  recoil: 1,   zoom: 2,   hip: [0.2, -0.17, -0.5],  ads: [0, -0.0595, -0.66], muzzle: [0, 0.005, -0.35] },
  rifle:    { name: 'Assault rifle',    kind: 'hitscan', auto: true,  rate: 11,  pellets: 1, spread: 1.3, impulse: 3.5, recoil: 0.5, zoom: 1.8, hip: [0.19, -0.2, -0.36], ads: [0, -0.07, -0.32],    muzzle: [0, 0.01, -0.72] },
  shotgun:  { name: 'Shotgun',          kind: 'hitscan', auto: false, rate: 1.3, pellets: 9, spread: 4.5, impulse: 2.6, recoil: 1.6, zoom: 1.4, hip: [0.19, -0.2, -0.36], ads: [0, -0.055, -0.32],   muzzle: [0, 0.015, -0.66] },
  sniper:   { name: 'Sniper',           kind: 'hitscan', auto: false, rate: 0.9, pellets: 1, spread: 2.5, impulse: 16, recoil: 2,   zoom: 4.5, hip: [0.2, -0.21, -0.3],  ads: [0, -0.085, -0.26],   muzzle: [0, 0.01, -0.8], scope: true },
  bazooka:  { name: 'Bazooka',          kind: 'rocket',  auto: false, rate: 0.8, speed: 42, radius: 5, power: 14, recoil: 2.2, zoom: 1.5, hip: [0.36, -0.25, -1.2], ads: [0.2, -0.18, -1.15], muzzle: [0, 0, -0.7] },
  launcher: { name: 'Grenade launcher', kind: 'grenade', auto: false, rate: 1.6, speed: 22, radius: 4, power: 11, recoil: 1.4, zoom: 1.4, hip: [0.2, -0.18, -0.42], ads: [0, -0.08, -0.46],  muzzle: [0, 0.01, -0.52] },
  pulse:    { name: 'Pulse rifle',      kind: 'hitscan', auto: true,  rate: 12,  pellets: 1, spread: 1.5, impulse: 3.5, recoil: 0.45, zoom: 1.6, hip: [0.19, -0.175, -0.42], ads: [0, -0.118, -0.44], muzzle: [0, 0, -0.65], mag: 60 }
};
const MC_CYAN = 0x33c3ff, MC_PINK = 0xe8357f, MC_LIME = 0xa6ff3a;
// The MCON logo as vector paths, traced from the official mark (1904 x 1944 units):
// a rounded block M with a narrow V cut from the top and slanted cuts between the legs, and a thin wide CON.
function drawMconLogo(c, x, y, w, color) {
  const k = w / 1904;
  c.save(); c.translate(x, y); c.scale(k, k); c.fillStyle = color; c.strokeStyle = color;
  const R = 290;
  c.beginPath();
  c.moveTo(R, 0); c.lineTo(873, 0); c.lineTo(950, 900); c.lineTo(962, 900); c.lineTo(1040, 0);
  c.lineTo(1904 - R, 0); c.quadraticCurveTo(1904, 0, 1904, R);
  c.lineTo(1904, 1360 - R); c.quadraticCurveTo(1904, 1360, 1904 - R, 1360);
  c.lineTo(1411, 1360); c.lineTo(1411, 501); c.lineTo(1395, 501); c.lineTo(1252, 1360);
  c.lineTo(659, 1360); c.lineTo(516, 501); c.lineTo(501, 501); c.lineTo(501, 1360);
  c.lineTo(R, 1360); c.quadraticCurveTo(0, 1360, 0, 1360 - R);
  c.lineTo(0, R); c.quadraticCurveTo(0, 0, R, 0);
  c.closePath(); c.fill();
  // CON: thin, wide letters
  c.lineWidth = 70; c.lineCap = 'butt';
  // C and O are squarish superellipses; the C's opening is cut flat on the right like the real mark
  const squircle = (cx, cy, rx, ry) => { c.beginPath(); for (let i = 0; i <= 96; i++) { const a = i / 96 * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a); c.lineTo(cx + rx * Math.sign(ca) * Math.pow(Math.abs(ca), 0.84), cy + ry * Math.sign(sa) * Math.pow(Math.abs(sa), 0.84)); } c.closePath(); c.stroke(); };
  c.save(); c.beginPath(); c.rect(-50, 1400, 2100, 700); c.rect(282, 1667, 420, 114); c.clip('evenodd');
  squircle(282, 1725, 247, 184); c.restore();
  squircle(955, 1725, 256, 184);
  c.beginPath(); c.moveTo(1357, 1520); c.lineTo(1471, 1520); c.lineTo(1825, 1873); c.lineTo(1825, 1520); c.lineTo(1892, 1520);
  c.lineTo(1892, 1944); c.lineTo(1786, 1944); c.lineTo(1424, 1588); c.lineTo(1424, 1944); c.lineTo(1357, 1944); c.closePath(); c.fill();   // N
  c.restore();
}function pulseScreenDraw(scr, ammo, max, reload, yaw) {
  const c = scr.ctx, W = scr.cv.width, H = scr.cv.height;
  const cyan = '#33C3FF', dim = 'rgba(51,195,255,.18)', pink = '#E8357F';
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.fillStyle = '#010a10'; c.fillRect(0, 0, W, H);
  // faint grid and scanlines
  c.fillStyle = 'rgba(51,195,255,.06)';
  for (let x = 0; x < W; x += 12) c.fillRect(x, 0, 1, H);
  for (let y = 0; y < H; y += 12) c.fillRect(0, y, W, 1);
  c.fillStyle = 'rgba(0,0,0,.25)'; for (let y = 0; y < H; y += 3) c.fillRect(0, y, W, 1);
  c.shadowColor = cyan; c.shadowBlur = 10;
  // MCON logo (top left), traced from the real mark
  drawMconLogo(c, 12, 9, 34, cyan);
  c.textBaseline = 'middle';
  const empty = ammo <= 0 && reload <= 0, col = reload > 0 || ammo <= Math.ceil(max * 0.2) ? pink : cyan;
  // big ammo count
  c.fillStyle = col; c.shadowColor = col; c.shadowBlur = 16;
  c.font = "900 72px 'MCON Display', Archivo, sans-serif"; c.textAlign = 'center';
  try { c.letterSpacing = '0px'; } catch (_) {}
  c.fillText(reload > 0 ? '--' : String(ammo).padStart(2, '0'), W * 0.43, H * 0.46);
  // label under the count
  c.shadowBlur = 6; c.font = "800 12px 'MCON Mono', 'JetBrains Mono', monospace";
  try { c.letterSpacing = '3px'; } catch (_) {}
  c.fillText(reload > 0 ? 'RELOADING' : empty ? 'EMPTY' : 'ROUNDS', W * 0.43, H * 0.73);
  // compass ring (top right), north marker turns with you
  const cx = W - 46, cy = 44, r = 30;
  c.strokeStyle = cyan; c.shadowColor = cyan; c.lineWidth = 2; c.shadowBlur = 8;
  c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.stroke();
  c.lineWidth = 1; c.globalAlpha = 0.5; c.beginPath(); c.arc(cx, cy, r - 8, 0, Math.PI * 2); c.stroke(); c.globalAlpha = 1;
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2 + yaw, l = i % 4 === 0 ? 7 : 3; c.beginPath(); c.moveTo(cx + Math.sin(a) * r, cy - Math.cos(a) * r); c.lineTo(cx + Math.sin(a) * (r - l), cy - Math.cos(a) * (r - l)); c.stroke(); }
  const na = yaw;
  c.fillStyle = pink; c.shadowColor = pink;
  c.beginPath(); c.moveTo(cx + Math.sin(na) * (r - 4), cy - Math.cos(na) * (r - 4)); c.lineTo(cx + Math.sin(na + 2.6) * 7, cy - Math.cos(na + 2.6) * 7); c.lineTo(cx + Math.sin(na - 2.6) * 7, cy - Math.cos(na - 2.6) * 7); c.closePath(); c.fill();
  c.fillStyle = cyan; c.shadowColor = cyan; c.beginPath(); c.arc(cx, cy, 2.5, 0, Math.PI * 2); c.fill();
  // round counter: two rows of ticks across the bottom
  c.shadowBlur = 4;
  const per = Math.ceil(max / 2), tw = (W - 24) / per;
  for (let i = 0; i < max; i++) {
    const row = i < per ? 0 : 1, k = i % per, on = reload > 0 ? (i / max) < (1 - reload) : i < ammo;
    c.fillStyle = on ? col : dim; c.shadowColor = on ? col : 'transparent';
    c.fillRect(12 + k * tw, H - 30 + row * 10, Math.max(1, tw - 2), 7);
  }
  // status line and battery (right column)
  c.shadowBlur = 4; c.fillStyle = cyan; c.font = "700 10px 'MCON Mono', 'JetBrains Mono', monospace"; c.textAlign = 'right';
  try { c.letterSpacing = '2px'; } catch (_) {}
  c.fillText('LINK OK', W - 12, 96);
  c.strokeStyle = cyan; c.lineWidth = 1.5; c.strokeRect(W - 46, 106, 30, 12); c.fillRect(W - 16, 109, 3, 6);
  c.fillRect(W - 44, 108, 20, 8);
  c.shadowBlur = 0; c.textAlign = 'left';
  // glassy vignette
  const vg = c.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.75);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.55)'); c.fillStyle = vg; c.fillRect(0, 0, W, H);
  scr.tex.needsUpdate = true;
}function makeWeaponModel(kind, T, ink) {
  const g = new THREE.Group(), A = {};
  g.userData.anim = A;
  const part = (geo, mat, p, rot, parent) => { const m = new THREE.Mesh(geo, mat); m.position.set(...p); if (rot) m.rotation.set(...rot); (parent || g).add(m); return m; };
  const grp = (p, parent) => { const q = new THREE.Group(); q.position.set(...p); (parent || g).add(q); return q; };
  const B = (x, y, z) => new THREE.BoxGeometry(x, y, z), C = (r, l, n) => new THREE.CylinderGeometry(r, r, l, n || 12), Ct = (r1, r2, l, n) => new THREE.CylinderGeometry(r1, r2, l, n || 12);
  const X = [Math.PI / 2, 0, 0], Z = [0, 0, Math.PI / 2];
  const steel = T(0x30343c), dark = T(0x22252b), mid = T(0x4b515e), poly = T(0x1e2024), metal = T(0x7d838f), bright = T(0xa9afb8);
  const wood = T(0x9a6236), woodD = T(0x6e4123), rubber = T(0x17181b), brass = T(0xc9a447);
  const glow = c => new THREE.MeshBasicMaterial({ color: c });
  const both = (fn) => { fn(-1); fn(1); };
  if (kind === 'pistol') {
    const slide = grp([0, 0, 0]); A.slide = slide;
    part(B(0.07, 0.062, 0.34), mid, [0, 0, -0.05], null, slide);
    part(B(0.06, 0.012, 0.33), mid, [0, 0.035, -0.05], null, slide);
    for (let i = 0; i < 7; i++) part(B(0.073, 0.046, 0.005), steel, [0, -0.002, 0.05 + i * 0.012], null, slide);
    for (let i = 0; i < 4; i++) part(B(0.073, 0.036, 0.004), steel, [0, -0.004, -0.19 + i * 0.011], null, slide);
    part(B(0.004, 0.026, 0.06), dark, [0.0355, 0.012, -0.03], null, slide);                 // ejection port
    part(B(0.02, 0.018, 0.05), bright, [0.022, 0.016, -0.03], null, slide);                 // barrel hood
    part(B(0.03, 0.004, 0.05), T(MC_CYAN), [0, 0.0415, 0.0], null, slide);                    // the old yellow stripe, now cyan
    both(sx => part(B(0.008, 0.02, 0.012), dark, [sx * 0.014, 0.046, 0.1], null, slide));
    both(sx => part(B(0.004, 0.005, 0.003), glow(MC_CYAN), [sx * 0.014, 0.05, 0.1065], null, slide));
    part(B(0.004, 0.024, 0.01), dark, [0, 0.0475, -0.2], null, slide);
    part(B(0.0045, 0.005, 0.003), glow(MC_CYAN), [0, 0.054, -0.1945], null, slide);
    part(C(0.018, 0.12), dark, [0, 0.005, -0.27], X);
    part(C(0.009, 0.004, 10), rubber, [0, 0.005, -0.332], X);
    part(B(0.06, 0.05, 0.3), poly, [0, -0.055, -0.04]);                                     // frame
    part(B(0.05, 0.014, 0.12), poly, [0, -0.085, -0.13]);                                   // rail
    for (let i = 0; i < 3; i++) part(B(0.052, 0.004, 0.01), dark, [0, -0.093, -0.17 + i * 0.03]);
    part(B(0.016, 0.012, 0.08), poly, [0, -0.118, -0.03]);                                  // trigger guard
    part(B(0.016, 0.045, 0.012), poly, [0, -0.1, -0.07], [0.3, 0, 0]);
    A.trigger = part(B(0.01, 0.03, 0.012), metal, [0, -0.096, -0.01], [-0.25, 0, 0]);
    part(B(0.055, 0.16, 0.07), poly, [0, -0.13, 0.07], [0.22, 0, 0]);                        // grip
    both(sx => part(B(0.004, 0.11, 0.052), dark, [sx * 0.029, -0.135, 0.075], [0.22, 0, 0])); // stippled panels
    for (let i = 0; i < 5; i++) part(B(0.056, 0.004, 0.072), dark, [0, -0.1 - i * 0.022, 0.064 + i * 0.005], [0.22, 0, 0]);
    part(B(0.058, 0.014, 0.078), dark, [0, -0.212, 0.092], [0.22, 0, 0]);                     // mag base plate
    part(B(0.05, 0.02, 0.045), poly, [0, -0.045, 0.125], [0.45, 0, 0]);                      // beavertail
    part(B(0.012, 0.022, 0.016), dark, [0, 0.022, 0.128]);                                   // hammer
    part(B(0.004, 0.01, 0.03), metal, [-0.031, -0.036, -0.02]);                              // slide stop
    part(C(0.006, 0.004, 8), metal, [-0.031, -0.07, 0.03], Z);                               // mag release
    A.port = [0.04, 0.02, -0.03]; A.casing = 'small';
  } else if (kind === 'rifle') {
    // AK-pattern rifle: stamped receiver, wood furniture, curved steel mag
    part(B(0.058, 0.07, 0.3), steel, [0, 0, -0.07]);                                         // receiver
    part(B(0.05, 0.02, 0.26), mid, [0, 0.042, -0.07]);                                        // dust cover
    for (let i = 0; i < 4; i++) part(B(0.052, 0.004, 0.006), dark, [0, 0.053, 0.0 - i * 0.02]);
    part(B(0.004, 0.03, 0.08), dark, [0.0295, 0.012, -0.06]);                                  // ejection port
    A.bolt = part(B(0.006, 0.02, 0.05), bright, [0.03, 0.012, -0.06]);
    A.handle = part(B(0.03, 0.01, 0.012), metal, [0.045, 0.012, -0.11]);                     // charging handle
    part(B(0.006, 0.05, 0.18), dark, [0.031, -0.02, 0.0]);                                     // safety lever
    // handguard (two pieces of wood) and gas tube
    part(B(0.064, 0.05, 0.22), wood, [0, -0.012, -0.34]);
    for (let i = 0; i < 4; i++) part(B(0.066, 0.004, 0.012), woodD, [0, -0.012, -0.42 + i * 0.05]);
    part(B(0.046, 0.026, 0.2), wood, [0, 0.034, -0.34]);
    part(C(0.012, 0.1), steel, [0, 0.034, -0.5], X);                                           // gas tube
    part(C(0.013, 0.28), dark, [0, 0.01, -0.56], X);                                           // barrel
    part(B(0.028, 0.034, 0.03), dark, [0, 0.022, -0.555]);                                     // gas block
    part(B(0.018, 0.03, 0.022), dark, [0, 0.03, -0.6]);                                        // front sight tower
    both(sx => part(B(0.004, 0.032, 0.012), dark, [sx * 0.011, 0.05, -0.62]));
    part(B(0.006, 0.04, 0.008), dark, [0, 0.05, -0.62]);
    part(B(0.007, 0.006, 0.009), glow(MC_CYAN), [0, 0.0675, -0.618]);
    part(Ct(0.018, 0.016, 0.06, 8), dark, [0, 0.01, -0.69], X);                                // muzzle brake
    both(sx => part(B(0.004, 0.012, 0.03), rubber, [sx * 0.016, 0.01, -0.69]));
    part(B(0.012, 0.012, 0.06), dark, [0, 0.045, -0.02]);                                      // rear sight leaf
    both(sx => part(B(0.008, 0.022, 0.01), dark, [sx * 0.014, 0.05, -0.02]));
    part(B(0.004, 0.004, 0.004), glow(MC_CYAN), [0, 0.054, -0.012]);
    // curved magazine
    A.mag = grp([0, -0.06, -0.12]);
    part(B(0.042, 0.1, 0.06), steel, [0, -0.04, 0.0], [0.2, 0, 0], A.mag);
    part(B(0.042, 0.08, 0.062), steel, [0, -0.12, 0.03], [0.45, 0, 0], A.mag);
    for (let i = 0; i < 3; i++) both(sx => part(B(0.004, 0.012, 0.05), dark, [sx * 0.022, -0.03 - i * 0.04, 0.005 + i * 0.012], [0.2 + i * 0.12, 0, 0], A.mag));
    part(B(0.045, 0.012, 0.066), dark, [0, -0.162, 0.05], [0.45, 0, 0], A.mag);
    part(B(0.012, 0.008, 0.07), dark, [0, -0.06, 0.0]);                                       // trigger guard
    A.trigger = part(B(0.008, 0.025, 0.01), metal, [0, -0.048, 0.0], [-0.2, 0, 0]);
    part(B(0.045, 0.1, 0.05), wood, [0, -0.085, 0.045], [0.3, 0, 0]);                         // grip
    part(B(0.05, 0.09, 0.27), wood, [0, -0.025, 0.21], [0.12, 0, 0]);                         // stock
    part(B(0.052, 0.1, 0.02), rubber, [0, -0.04, 0.345], [0.12, 0, 0]);
    part(B(0.004, 0.012, 0.04), metal, [-0.026, -0.03, 0.27], [0.12, 0, 0]);                  // sling loop
    A.port = [0.035, 0.012, -0.06]; A.casing = 'rifle';
  } else if (kind === 'shotgun') {
    part(B(0.06, 0.07, 0.22), steel, [0, 0, 0]);                                              // receiver
    both(sx => part(B(0.002, 0.003, 0.18), metal, [sx * 0.031, 0.02, 0.0]));
    both(sx => part(B(0.002, 0.003, 0.18), metal, [sx * 0.031, -0.022, 0.0]));
    part(B(0.004, 0.03, 0.06), dark, [0.031, 0.005, -0.02]);                                  // ejection port
    part(C(0.02, 0.56), dark, [0, 0.015, -0.38], X);                                           // barrel
    part(B(0.008, 0.006, 0.5), dark, [0, 0.038, -0.37]);                                       // vent rib
    for (let i = 0; i < 10; i++) part(B(0.006, 0.006, 0.006), dark, [0, 0.032, -0.15 - i * 0.05]);
    part(C(0.016, 0.44), steel, [0, -0.025, -0.33], X);                                        // mag tube
    part(C(0.018, 0.03), metal, [0, -0.025, -0.565], X);
    part(B(0.03, 0.07, 0.016), dark, [0, -0.005, -0.55]);                                      // barrel band
    A.pump = grp([0, -0.028, -0.3]);
    part(B(0.064, 0.05, 0.16), wood, [0, 0, 0], null, A.pump);
    for (let i = 0; i < 6; i++) part(B(0.066, 0.004, 0.008), woodD, [0, 0, -0.06 + i * 0.024], null, A.pump);
    both(sx => part(B(0.004, 0.008, 0.14), dark, [sx * 0.022, 0.03, 0.06], null, A.pump));   // action bars
    part(new THREE.SphereGeometry(0.008, 8, 6), glow(MC_LIME), [0, 0.045, -0.64]);           // bead, was yellow
    part(B(0.012, 0.008, 0.07), dark, [0, -0.045, 0.06]);                                      // trigger guard
    A.trigger = part(B(0.008, 0.024, 0.01), metal, [0, -0.04, 0.05], [-0.2, 0, 0]);
    part(B(0.05, 0.09, 0.3), wood, [0, -0.035, 0.25], [0.1, 0, 0]);                            // stock
    for (let i = 0; i < 4; i++) both(sx => part(B(0.002, 0.04, 0.004), woodD, [sx * 0.026, -0.06, 0.13 + i * 0.006], [0.25, 0, 0]));
    part(B(0.052, 0.1, 0.022), rubber, [0, -0.05, 0.4], [0.1, 0, 0]);
    // side-saddle with four pink shells
    part(B(0.006, 0.05, 0.12), poly, [-0.033, 0.0, 0.0]);
    for (let i = 0; i < 4; i++) { part(C(0.011, 0.045, 10), T(MC_PINK), [-0.045, 0.006, -0.045 + i * 0.028]); part(C(0.0115, 0.01, 10), brass, [-0.045, -0.019, -0.045 + i * 0.028]); }
    A.port = [0.036, 0.005, -0.02]; A.casing = 'shell';
  } else if (kind === 'sniper') {
    const olive = T(0x4f5e3c), oliveD = T(0x3c4830);
    part(B(0.055, 0.06, 0.42), olive, [0, -0.01, -0.06]);                                       // fore-end
    part(B(0.05, 0.1, 0.3), olive, [0, -0.025, 0.28], [0.08, 0, 0]);                             // butt
    part(B(0.032, 0.026, 0.15), oliveD, [0, 0.032, 0.26], [0.08, 0, 0]);                         // cheek riser
    part(B(0.056, 0.11, 0.03), rubber, [0, -0.04, 0.44], [0.08, 0, 0]);
    part(B(0.045, 0.1, 0.05), olive, [0, -0.085, 0.08], [0.3, 0, 0]);                            // grip
    for (let i = 0; i < 4; i++) part(B(0.047, 0.004, 0.052), oliveD, [0, -0.06 - i * 0.022, 0.075 + i * 0.006], [0.3, 0, 0]);
    part(C(0.021, 0.22, 14), steel, [0, 0.03, 0.0], X);                                         // round action
    part(B(0.004, 0.022, 0.06), dark, [0.021, 0.035, 0.02]);                                    // ejection port
    part(Ct(0.012, 0.015, 0.52, 12), dark, [0, 0.01, -0.5], X);                                  // barrel
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2; part(B(0.003, 0.003, 0.3), steel, [Math.cos(a) * 0.0135, 0.01 + Math.sin(a) * 0.0135, -0.5]); }   // fluting
    part(B(0.038, 0.034, 0.08), dark, [0, 0.01, -0.78]);                                         // muzzle brake
    for (let i = 0; i < 3; i++) both(sx => part(B(0.004, 0.02, 0.01), rubber, [sx * 0.019, 0.01, -0.805 + i * 0.02]));
    // scope
    part(C(0.025, 0.3, 16), dark, [0, 0.085, -0.06], X);
    part(Ct(0.032, 0.026, 0.06, 16), dark, [0, 0.085, -0.22], X);
    part(Ct(0.026, 0.03, 0.04, 16), dark, [0, 0.085, 0.1], X);
    part(C(0.031, 0.012, 16), rubber, [0, 0.085, 0.125], X);
    part(C(0.026, 0.004), glow(MC_CYAN), [0, 0.085, -0.251], X);                                // lens, was blue
    part(C(0.012, 0.026, 12), dark, [0, 0.115, -0.06]);                                          // elevation turret
    part(C(0.0125, 0.004, 12), glow(MC_CYAN), [0, 0.129, -0.06]);
    part(C(0.012, 0.026, 12), dark, [0.035, 0.085, -0.06], Z);                                   // windage turret
    part(C(0.0125, 0.004, 12), glow(MC_CYAN), [0.049, 0.085, -0.06], Z);
    part(C(0.01, 0.02, 10), dark, [-0.033, 0.085, -0.04], Z);                                    // parallax knob
    for (const z of [-0.12, 0.03]) { part(C(0.029, 0.014, 14), steel, [0, 0.085, z], X); part(B(0.016, 0.034, 0.016), steel, [0, 0.055, z]); }
    // bolt
    A.bolt = grp([0.022, 0.04, 0.07]);
    part(C(0.005, 0.045, 8), metal, [0.022, 0, 0], Z, A.bolt);
    part(new THREE.SphereGeometry(0.012, 10, 8), dark, [0.046, 0, 0], null, A.bolt);
    part(B(0.028, 0.04, 0.07), dark, [0, -0.045, -0.02]);                                        // box mag
    part(B(0.012, 0.008, 0.07), dark, [0, -0.05, 0.05]);                                         // trigger guard
    A.trigger = part(B(0.008, 0.024, 0.01), metal, [0, -0.045, 0.045], [-0.2, 0, 0]);
    both(sx => part(C(0.006, 0.17, 8), metal, [sx * 0.016, -0.045, -0.3], X));                  // folded bipod
    part(B(0.045, 0.02, 0.03), dark, [0, -0.04, -0.22]);
    part(B(0.006, 0.012, 0.012), metal, [0, -0.06, -0.24]);                                      // sling stud
    A.port = [0.03, 0.035, 0.02]; A.casing = 'rifle';
  } else if (kind === 'bazooka') {
    const olive = T(0x6b7a3a), oliveD = T(0x55622e);
    part(C(0.075, 0.95, 18), olive, [0, 0, -0.2], X);
    for (const z of [-0.56, -0.2, 0.12]) part(C(0.079, 0.026, 18), oliveD, [0, 0, z], X);
    part(new THREE.TorusGeometry(0.078, 0.012, 8, 22), T(MC_PINK), [0, 0, -0.45]);            // band, was yellow
    part(Ct(0.095, 0.08, 0.1, 18), dark, [0, 0, -0.69], X);
    part(Ct(0.08, 0.1, 0.12, 18), dark, [0, 0, 0.3], X);
    part(C(0.068, 0.004, 18), rubber, [0, 0, 0.36], X);
    part(B(0.04, 0.13, 0.05), dark, [0, -0.12, -0.04], [0.2, 0, 0]);                             // rear grip
    part(B(0.04, 0.12, 0.05), dark, [0, -0.12, -0.32], [0.2, 0, 0]);                             // front grip
    part(B(0.012, 0.008, 0.07), dark, [0, -0.09, -0.08]);
    A.trigger = part(B(0.008, 0.024, 0.01), metal, [0, -0.085, -0.075], [-0.2, 0, 0]);
    part(B(0.05, 0.035, 0.18), rubber, [0, -0.082, 0.14]);                                       // shoulder pad
    part(B(0.04, 0.05, 0.08), dark, [0.075, -0.01, -0.05]);                                      // firing unit
    part(B(0.004, 0.008, 0.008), glow(MC_LIME), [0.096, 0.005, -0.03]);
    part(B(0.03, 0.07, 0.02), dark, [-0.05, 0.1, -0.28]);                                        // sight frame
    part(B(0.06, 0.012, 0.02), black(), [-0.05, 0.135, -0.28]);
    part(new THREE.TorusGeometry(0.009, 0.0025, 6, 12), glow(MC_CYAN), [-0.05, 0.145, -0.28]);
    part(B(0.02, 0.02, 0.06), dark, [-0.05, 0.075, -0.28]);
    A.rocket = grp([0, 0, -0.74]);
    part(new THREE.ConeGeometry(0.055, 0.16, 12), T(MC_PINK), [0, 0, -0.06], [-Math.PI / 2, 0, 0], A.rocket);
    part(C(0.058, 0.06, 12), T(0xd8d8dc), [0, 0, 0.04], X, A.rocket);
    A.casing = null;
  } else if (kind === 'launcher') {
    A.drum = grp([0, 0, -0.1]);
    part(C(0.07, 0.15, 14), metal, [0, 0, 0], X, A.drum);
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2 + Math.PI / 6;
      part(B(0.012, 0.016, 0.152), steel, [Math.cos(a) * 0.068, Math.sin(a) * 0.068, 0], [0, 0, a], A.drum);
      const b = i / 6 * Math.PI * 2;
      part(C(0.019, 0.004, 10), rubber, [Math.cos(b) * 0.042, Math.sin(b) * 0.042, -0.0765], X, A.drum);
      part(C(0.015, 0.006, 10), T(MC_PINK), [Math.cos(b) * 0.042, Math.sin(b) * 0.042, -0.074], X, A.drum);   // grenade caps
    }
    part(C(0.012, 0.16, 10), bright, [0, 0, -0.1], X);                                          // drum axle
    part(B(0.022, 0.018, 0.22), dark, [0, 0.078, -0.1]);                                         // top strap
    part(C(0.036, 0.32), dark, [0, 0.01, -0.34], X);
    part(new THREE.TorusGeometry(0.038, 0.01, 8, 16), T(MC_PINK), [0, 0.01, -0.5]);           // was orange
    part(B(0.05, 0.012, 0.22), poly, [0, 0.052, -0.34]);                                         // heat shield
    for (let i = 0; i < 6; i++) part(B(0.03, 0.004, 0.012), dark, [0, 0.059, -0.43 + i * 0.035]);
    part(B(0.06, 0.06, 0.2), dark, [0, -0.02, 0.05]);
    part(B(0.045, 0.11, 0.05), dark, [0, -0.1, 0.08], [0.3, 0, 0]);
    part(B(0.012, 0.008, 0.07), dark, [0, -0.06, 0.02]);
    A.trigger = part(B(0.008, 0.024, 0.01), metal, [0, -0.055, 0.015], [-0.2, 0, 0]);
    part(B(0.035, 0.09, 0.04), poly, [0, -0.08, -0.3], [-0.1, 0, 0]);                            // foregrip
    both(sx => part(C(0.006, 0.17, 8), steel, [sx * 0.02, -0.02, 0.22], X));                     // folding stock frame
    part(B(0.052, 0.09, 0.02), T(MC_PINK), [0, -0.03, 0.305]);                                   // butt pad, was orange
    part(B(0.006, 0.05, 0.008), dark, [0, 0.06, -0.42]);                                         // sight post
    part(B(0.007, 0.005, 0.009), glow(MC_CYAN), [0, 0.087, -0.42]);
    A.casing = null;
  } else if (kind === 'pulse') {
    // Sci-fi bullpup assault rifle with a live ammo screen (inspired by the classic shooter rifle)
    const body = T(0x4c5944), bodyD = T(0x343d31), gun2 = T(0x26292b);
    const prof = new THREE.Shape(), pts = [[-0.32, -0.07], [-0.32, 0.045], [-0.29, 0.06], [-0.1, 0.065], [0.06, 0.065], [0.1, 0.055], [0.46, 0.055], [0.53, 0.03], [0.53, -0.032], [0.46, -0.05], [0.2, -0.05], [0.12, -0.062], [-0.08, -0.062], [-0.26, -0.075]];
    prof.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) prof.lineTo(pts[i][0], pts[i][1]); prof.closePath();
    const geo = new THREE.ExtrudeGeometry(prof, { depth: 0.058, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.005, bevelSegments: 1, steps: 1 });
    geo.translate(0, 0, -0.029); geo.rotateY(Math.PI / 2);
    part(geo, body, [0, 0, 0]);
    // shroud vents and panel lines
    for (let i = 0; i < 6; i++) both(sx => part(B(0.004, 0.026, 0.022), gun2, [sx * 0.0345, 0.0, -0.27 - i * 0.034]));
    both(sx => part(B(0.002, 0.004, 0.36), bodyD, [sx * 0.0352, 0.03, -0.2]));
    both(sx => part(B(0.002, 0.004, 0.2), bodyD, [sx * 0.0352, -0.035, 0.14]));
    both(sx => part(B(0.0025, 0.004, 0.18), glow(MC_CYAN), [sx * 0.0352, 0.042, -0.32]));       // cyan light strip
    part(C(0.014, 0.12, 10), gun2, [0, 0.0, -0.58], X);                                          // barrel tip
    part(C(0.009, 0.004, 10), rubber, [0, 0.0, -0.641], X);
    part(B(0.03, 0.012, 0.24), gun2, [0, 0.067, -0.26]);                                         // top rail
    for (let i = 0; i < 9; i++) part(B(0.032, 0.005, 0.01), bodyD, [0, 0.075, -0.36 + i * 0.026]);
    part(C(0.016, 0.08, 10), gun2, [0, -0.07, -0.4], X);                                         // flashlight
    part(C(0.013, 0.004, 10), glow(0xdff4ff), [0, -0.07, -0.441], X);
    part(B(0.02, 0.02, 0.03), gun2, [0, -0.055, -0.38]);
    // grip and trigger in front, magazine behind (bullpup)
    part(B(0.04, 0.11, 0.05), gun2, [0, -0.11, -0.16], [0.25, 0, 0]);
    for (let i = 0; i < 4; i++) part(B(0.042, 0.004, 0.052), bodyD, [0, -0.085 - i * 0.022, -0.155 + i * 0.006], [0.25, 0, 0]);
    part(B(0.012, 0.008, 0.08), gun2, [0, -0.072, -0.21]);
    A.trigger = part(B(0.008, 0.024, 0.01), metal, [0, -0.07, -0.215], [-0.2, 0, 0]);
    A.mag = grp([0, -0.06, 0.02]);
    part(B(0.045, 0.11, 0.06), gun2, [0, -0.05, 0], [0.1, 0, 0], A.mag);
    part(B(0.047, 0.014, 0.064), bodyD, [0, -0.106, 0.006], [0.1, 0, 0], A.mag);
    both(sx => part(B(0.002, 0.07, 0.03), glow(MC_CYAN), [sx * 0.0236, -0.04, 0.0], [0.1, 0, 0], A.mag));   // round window
    part(B(0.004, 0.026, 0.07), gun2, [0.0355, 0.02, 0.02]);                                       // ejection port
    A.bolt = part(B(0.006, 0.016, 0.05), bright, [0.035, 0.02, 0.02]);
    part(B(0.058, 0.1, 0.02), rubber, [0, -0.012, 0.325]);                                          // butt pad
    // the screen: housing tilted toward you, display drawn sharp on top
    const sg = grp([0, 0.076, -0.01]); sg.rotation.x = -0.75;
    part(B(0.07, 0.046, 0.034), gun2, [0, 0, 0.008], null, sg);
    part(B(0.074, 0.006, 0.054), bodyD, [0, 0.026, 0], null, sg);                                 // hood
    both(sx => part(B(0.006, 0.05, 0.054), bodyD, [sx * 0.037, 0, 0], null, sg));
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 176;
    const tex = new THREE.CanvasTexture(cv);
    tex.src = null; tex.f = 1; tex.image = cv; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
    const scr = { cv, ctx: cv.getContext('2d'), tex, key: '' };
    const screen = part(new THREE.PlaneGeometry(0.062, 0.042), new THREE.MeshBasicMaterial({ map: tex }), [0, 0, 0.0256], null, sg);
    screen.layers.set(TEXT_LAYER);
    A.screen = scr; pulseScreenDraw(scr, 60, 60, 0, 0);
    A.port = [0.04, 0.02, 0.02]; A.casing = 'small';
  }
  function black() { return dark; }
  return g;
}

const fpModels = {}, puffs = [], hands = [];
const HIP = new THREE.Vector3(), ADS = new THREE.Vector3();
let weapon = 'pistol', cool = 0, swap = 0, gunScene, gunCam, gun, flashMesh, onKick = () => {};
export const s = { yaw: 0, pitch: 0, ads: 0, px: 0, pz: 0, sprint: 0, grounded: true, flash: 0 };
const GA = { kz: 0, kzv: 0, rx: 0, rxv: 0, ry: 0, ryv: 0, rz: 0, rzv: 0, cyc: 9, camAcc: 0, camRoll: 0, camRollV: 0, sx: 0, sy: 0, bob: 0, landV: 0, land: 0, landY: 0, py: 0, pp: 0, ppx: 0, ppz: 0, drum: 0, t: 0 };
const KICK = {   // gun kick (metres, radians-per-second), camera kick (radians)
  pistol: { z: 0.55, x: 2.4, cam: 0.012 }, rifle: { z: 0.25, x: 0.8, cam: 0.006 }, shotgun: { z: 0.8, x: 3.4, cam: 0.03 },
  sniper: { z: 0.95, x: 3.0, cam: 0.034 }, bazooka: { z: 0.65, x: 1.3, cam: 0.02 }, launcher: { z: 0.55, x: 2.2, cam: 0.02 }, pulse: { z: 0.22, x: 0.7, cam: 0.005 }
};
const ammo = { pulse: 60 };
let reloadT = 0, reloadKind = '';
const casings = [];
let casingGeo = null, shellGeo = null, casingMat = null, shellMat = null, shellBase = null;
let flashLight = null, flashTex = null;
function makeFlash() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d');
  const gr = c.createRadialGradient(32, 32, 0, 32, 32, 30); gr.addColorStop(0, 'rgba(255,255,240,1)'); gr.addColorStop(0.25, 'rgba(255,214,120,.95)'); gr.addColorStop(0.6, 'rgba(255,140,40,.45)'); gr.addColorStop(1, 'rgba(255,120,30,0)');
  c.fillStyle = gr;
  c.beginPath(); for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, r = i % 2 ? 11 : 31; c.lineTo(32 + Math.cos(a) * r, 32 + Math.sin(a) * r); } c.closePath(); c.fill();
  flashTex = new THREE.CanvasTexture(cv);
  const mat = new THREE.MeshBasicMaterial({ map: flashTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const grp2 = new THREE.Group();
  const front = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.16), mat); grp2.add(front);
  const side1 = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.22), mat); side1.rotation.set(Math.PI / 2, 0, 0); side1.position.z = -0.08; grp2.add(side1);
  const side2 = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.22), mat); side2.rotation.set(Math.PI / 2, Math.PI / 2, 0); side2.position.z = -0.08; grp2.add(side2);
  grp2.userData.front = front; grp2.userData.mat = mat;
  grp2.visible = false;
  return grp2;
}
function spawnCasing(kind, A) {
  if (!A || !A.port || !kind) return;
  if (!casingGeo) {
    casingGeo = new THREE.CylinderGeometry(0.0055, 0.0055, 0.022, 8); casingMat = new THREE.MeshLambertMaterial({ color: 0xc9a447 });
    shellGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.05, 10); shellMat = new THREE.MeshLambertMaterial({ color: MC_PINK }); shellBase = new THREE.MeshLambertMaterial({ color: 0xc9a447 });
  }
  let C = casings.find(c => c.life <= 0);
  if (!C) {
    if (casings.length > 24) return;
    const g = new THREE.Group(); gunScene.add(g);
    C = { g, small: new THREE.Mesh(casingGeo, casingMat), shell: new THREE.Group(), life: 0 };
    const h = new THREE.Mesh(shellGeo, shellMat), b = new THREE.Mesh(new THREE.CylinderGeometry(0.0115, 0.0115, 0.01, 10), shellBase); b.position.y = -0.022;
    C.shell.add(h, b); g.add(C.small, C.shell); casings.push(C);
  }
  const big = kind === 'shell';
  C.small.visible = !big; C.shell.visible = big; C.small.scale.setScalar(kind === 'rifle' ? 1.3 : 1);
  const p = new THREE.Vector3(...A.port); gun.updateMatrixWorld(true); gun.localToWorld(p);
  C.g.position.copy(p); C.g.rotation.set(Math.random() * 3, Math.random() * 3, Math.PI / 2); C.g.visible = true;
  C.v = new THREE.Vector3(1.1 + Math.random() * 0.7, 0.9 + Math.random() * 0.7, 0.2 + Math.random() * 0.3);
  C.spin = new THREE.Vector3(8 + Math.random() * 14, Math.random() * 10, 10 + Math.random() * 14);
  C.life = 0.7; C.tink = 0.32 + Math.random() * 0.15; C.big = big;
}
function updateCasings(dt) {
  for (const C of casings) {
    if (C.life <= 0) continue;
    C.life -= dt; C.v.y -= 9.8 * dt; C.g.position.addScaledVector(C.v, dt);
    C.g.rotation.x += C.spin.x * dt; C.g.rotation.y += C.spin.y * dt; C.g.rotation.z += C.spin.z * dt;
    if (C.tink > 0) { C.tink -= dt; if (C.tink <= 0) sfxTink(C.big); }
    if (C.life <= 0) C.g.visible = false;
  }
}
function startReload(kind) {
  if (reloadT > 0 || !WEAPONS[kind].mag) return;
  reloadT = 1; reloadKind = kind;
  sfxReload();
}
// called by fire(): every visual and audible part of a shot
function gunFired(kind) {
  const W = WEAPONS[kind], A = fpModels[kind] && fpModels[kind].userData.anim, K = KICK[kind];
  GA.cyc = 0;
  const adsK = 1 - 0.4 * s.ads;
  GA.kzv += K.z * adsK; GA.rxv += K.x * adsK;
  GA.ryv += (Math.random() - 0.5) * K.x * 0.5; GA.rzv += (Math.random() - 0.5) * K.x * 0.9;
  const ck = K.cam * (1 - 0.25 * s.ads); onKick(K.cam);
  
  GA.camRollV += (Math.random() - 0.5) * ck * 30;
  // muzzle flash: random spin and size, plus a quick light on the gun
  if (kind !== 'launcher') {
    flashMesh.visible = true; s.flash = kind === 'rifle' || kind === 'pulse' ? 0.035 : 0.05;
    flashMesh.userData.front.rotation.z = Math.random() * Math.PI;
    const sc = (kind === 'shotgun' ? 1.5 : kind === 'sniper' ? 1.4 : kind === 'bazooka' ? 2 : kind === 'pistol' ? 0.9 : 1) * (0.85 + Math.random() * 0.3);
    flashMesh.scale.setScalar(sc); flashMesh.userData.base = sc;
    flashMesh.userData.mat.color.setHex(kind === 'pulse' ? 0xbfe9ff : kind === 'bazooka' ? 0xffd9a0 : 0xffffff);
    if (flashLight) { flashLight.intensity = 2.2; flashLight.color.setHex(kind === 'pulse' ? 0x9fdcff : 0xffc070); flashLight.position.set(...W.muzzle); }
  }
  // smoke drifting from the muzzle out in the world
  try {
    const mw = muzzleLocal(), n = kind === 'shotgun' || kind === 'sniper' || kind === 'bazooka' ? 3 : 1;
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(kind === 'bazooka' ? 0.14 : 0.05, 6, 5), new THREE.MeshBasicMaterial({ color: 0xd6d6da, transparent: true, opacity: 0.45 }));
      m.position.copy(mw).add(new THREE.Vector3((Math.random() - 0.5) * 0.06, Math.random() * 0.05, (Math.random() - 0.5) * 0.06)); gunScene.add(m); puffs.push({ m, life: 0.7 });
    }
  } catch (_) {}
  if (kind === 'pistol' || kind === 'rifle' || kind === 'pulse') spawnCasing(A && A.casing, A);
  if (kind === 'bazooka' && A && A.rocket) A.rocket.visible = false;
  if (kind === 'launcher') GA.drum += Math.PI / 3;
  sfxShot(kind);
  if (kind === 'shotgun') { sfxMech(0.26, 1900, 0.04); sfxMech(0.42, 2400, 0.045); }
  if (kind === 'sniper') { sfxMech(0.34, 2800, 0.03); sfxMech(0.48, 1700, 0.04); sfxMech(0.64, 2100, 0.04); sfxMech(0.8, 3000, 0.03); }
  if (kind === 'launcher') sfxMech(0.2, 3200, 0.025);
  if (kind === 'bazooka') { sfxMech(0.55, 1200, 0.05); sfxMech(0.75, 2600, 0.03); }
}
const easeIO = t => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);
function poseGun(dt, moving) {
  GA.t += dt; GA.cyc += dt;
  // springs: the kick snaps the gun back and up, then it settles
  const spring = (x, v, k, c) => { v += (-k * x - c * v) * dt; return [x + v * dt, v]; };
  [GA.kz, GA.kzv] = spring(GA.kz, GA.kzv, 260, 22);
  [GA.rx, GA.rxv] = spring(GA.rx, GA.rxv, 200, 19);
  [GA.ry, GA.ryv] = spring(GA.ry, GA.ryv, 180, 18);
  [GA.rz, GA.rzv] = spring(GA.rz, GA.rzv, 160, 16);
  [GA.camRoll, GA.camRollV] = spring(GA.camRoll, GA.camRollV, 140, 14);
  // the view drifts most of the way back down after you stop firing
  if (cool <= 0.02 && GA.camAcc > 0) { const r = GA.camAcc * Math.min(1, dt * 7); s.pitch = clamp(s.pitch - r * 0.7, -1.45, 1.45); GA.camAcc -= r; }
  // sway: the gun lags behind where you look
  const dy = angDiff(s.yaw, GA.py) / Math.max(dt, 1e-3), dp = (s.pitch - GA.pp) / Math.max(dt, 1e-3);
  GA.py = s.yaw; GA.pp = s.pitch;
  const swayK = 1 - 0.75 * s.ads;
  GA.sx += (clamp(dy * 0.012, -0.035, 0.035) * swayK - GA.sx) * Math.min(1, dt * 9);
  GA.sy += (clamp(-dp * 0.01, -0.03, 0.03) * swayK - GA.sy) * Math.min(1, dt * 9);
  // walking bob and breathing
  const spd = Math.hypot(s.px - GA.ppx, s.pz - GA.ppz) / Math.max(dt, 1e-3); GA.ppx = s.px; GA.ppz = s.pz;
  const amp = (s.grounded ? Math.min(1, spd / 6) : 0) * (1 - 0.8 * s.ads) * (1 + 0.6 * s.sprint);
  GA.bob += dt * (7 + 4 * s.sprint) * (amp > 0.05 ? 1 : 0);
  // landing dip
  GA.land += (GA.landV - GA.land) * Math.min(1, dt * 20); GA.landV *= Math.exp(-dt * 6);
  gun.position.lerpVectors(HIP, ADS, s.ads);
  gun.rotation.set(0, 0, 0);
  const adsK = 1 - 0.45 * s.ads;
  gun.position.z += GA.kz * 0.065; gun.position.y += GA.rx * 0.01;
  gun.rotation.x += GA.rx * 0.075 * adsK; gun.rotation.y += GA.ry * 0.03 * adsK; gun.rotation.z += GA.rz * 0.04 * adsK;
  gun.position.x -= GA.sx * 0.6; gun.rotation.y -= GA.sx * 1.4; gun.position.y += GA.sy * 0.5; gun.rotation.x += GA.sy * 1.2;
  gun.position.y += Math.abs(Math.sin(GA.bob)) * 0.012 * amp - 0.006 * amp; gun.position.x += Math.sin(GA.bob) * 0.008 * amp; gun.rotation.z += Math.sin(GA.bob) * 0.02 * amp;
  gun.position.y += Math.sin(GA.t * 1.7) * 0.0018 * (1 - 0.6 * s.ads); gun.rotation.x += Math.sin(GA.t * 1.3) * 0.004 * (1 - 0.6 * s.ads);
  gun.position.y -= GA.land * 0.035; gun.rotation.x -= GA.land * 0.06;
  // sprint pose and weapon swap
  gun.rotation.x -= s.sprint * 0.25; gun.position.y -= s.sprint * 0.035; gun.rotation.z += s.sprint * 0.18;
  gun.position.y -= swap * swap * 0.3; gun.rotation.x -= swap * 0.7; gun.rotation.z -= swap * 0.3;
  // per-gun moving parts
  const A = fpModels[weapon] && fpModels[weapon].userData.anim, t = GA.cyc;
  if (A) {
    if (A.trigger) A.trigger.rotation.x = -0.25 + (t < 0.08 ? 0.35 : 0);
    if (weapon === 'pistol' && A.slide) {
      const k = t < 0.022 ? t / 0.022 : Math.max(0, 1 - (t - 0.022) / 0.055);
      A.slide.position.z = k * 0.032;
    }
    if ((weapon === 'rifle' || weapon === 'pulse') && A.bolt) {
      const k = t < 0.02 ? t / 0.02 : Math.max(0, 1 - (t - 0.02) / 0.04);
      A.bolt.position.z = (weapon === 'rifle' ? -0.06 : 0.02) + k * 0.035;
      if (A.handle) A.handle.position.z = -0.11 + k * 0.035;
    }
    if (weapon === 'shotgun' && A.pump) {
      const k = t < 0.24 ? 0 : t < 0.36 ? easeIO((t - 0.24) / 0.12) : t < 0.5 ? 1 - easeIO((t - 0.36) / 0.14) : 0;
      A.pump.position.z = -0.3 + k * 0.075;
      gun.rotation.z += k * 0.1; gun.position.y -= k * 0.01; gun.rotation.x += k * 0.05;
      if (t >= 0.33 && t - dt < 0.33) spawnCasing('shell', A);
    }
    if (weapon === 'sniper' && A.bolt) {
      const up = t < 0.32 ? 0 : t < 0.42 ? easeIO((t - 0.32) / 0.1) : t < 0.76 ? 1 : t < 0.86 ? 1 - easeIO((t - 0.76) / 0.1) : 0;
      const back = t < 0.44 ? 0 : t < 0.58 ? easeIO((t - 0.44) / 0.14) : t < 0.6 ? 1 : t < 0.74 ? 1 - easeIO((t - 0.6) / 0.14) : 0;
      A.bolt.rotation.z = up * 1.2; A.bolt.position.z = 0.07 + back * 0.065;
      const env = t > 0.28 && t < 0.92 ? Math.sin((t - 0.28) / 0.64 * Math.PI) : 0;
      gun.rotation.z += env * 0.22 * (1 - s.ads); gun.position.x -= env * 0.02 * (1 - s.ads); gun.rotation.y += env * 0.08 * (1 - s.ads);
      if (t >= 0.5 && t - dt < 0.5) spawnCasing('rifle', A);
    }
    if (weapon === 'launcher' && A.drum) {
      A.drum.rotation.z += (GA.drum - A.drum.rotation.z) * Math.min(1, dt * (GA.cyc > 0.15 ? 14 : 0));
    }
    if (weapon === 'bazooka' && A.rocket) {
      const env = t > 0.15 && t < 1.0 ? Math.sin((t - 0.15) / 0.85 * Math.PI) : 0;
      gun.position.y -= env * 0.12; gun.rotation.x -= env * 0.35; gun.rotation.z += env * 0.15;
      if (t > 0.55) A.rocket.visible = true;
    }
    if (weapon === 'pulse' && A.screen) {
      const a = ammo.pulse, key = `${a}|${reloadT > 0 ? Math.round(reloadT * 30) : 0}|${Math.round(s.yaw * 40)}`;
      if (key !== A.screen.key) { A.screen.key = key; pulseScreenDraw(A.screen, a, WEAPONS.pulse.mag, reloadT > 0 ? reloadT : 0, -s.yaw); }
    }
    // reload: tilt the gun, drop the mag out and slide a fresh one in
    if (reloadT > 0 && reloadKind === weapon) {
      const p = 1 - reloadT, env = Math.sin(Math.min(1, p) * Math.PI);
      gun.rotation.z += env * 0.45; gun.rotation.x += env * 0.18; gun.position.y -= env * 0.04; gun.position.x -= env * 0.03;
      if (A.mag) A.mag.position.y = -0.06 - (p > 0.12 && p < 0.55 ? Math.sin((p - 0.12) / 0.43 * Math.PI) * 0.14 : 0);
    } else if (A.mag) A.mag.position.y = -0.06;
  }
  // the flash fades fast; its light fades with it
  if (s.flash > 0) {
    s.flash = Math.max(0, s.flash - dt);
    const f = s.flash / 0.05;
    flashMesh.visible = s.flash > 0;
    flashMesh.userData.mat.opacity = Math.min(1, f * 1.4);
    flashMesh.scale.setScalar((flashMesh.userData.base || 1) * (0.7 + 0.5 * f));
  } else flashMesh.visible = false;
  if (flashLight) flashLight.intensity = Math.max(0, flashLight.intensity - dt * 40);
  updateCasings(dt);
}
function updateReload(dt) {
  if (reloadT > 0) {
    reloadT -= dt / 1.8;
    if (reloadT <= 0) { reloadT = 0; ammo[reloadKind] = WEAPONS[reloadKind].mag; beep(1600, 0.05, 'sine', 0.02); setTimeout(() => beep(2100, 0.06, 'sine', 0.02), 70); }
  } else if (WEAPONS[weapon].mag && ammo[weapon] <= 0 && cool <= 0) startReload(weapon);
}

// ======================= Gun sounds =======================
// A shot is a sharp crack, a filtered body, a low thump and a soft outdoor tail. Kept quiet.
const SHOT = {
  pistol:  { vol: 0.06, crack: 2200, lp: 2400, dur: 0.07, thump: 150, td: 0.09, tail: 0.45 },
  rifle:   { vol: 0.045, crack: 2400, lp: 2800, dur: 0.05, thump: 170, td: 0.06, tail: 0.32 },
  shotgun: { vol: 0.08, crack: 1500, lp: 1600, dur: 0.16, thump: 95, td: 0.18, tail: 0.9, echo: true },
  sniper:  { vol: 0.09, crack: 2600, lp: 2200, dur: 0.2, thump: 80, td: 0.22, tail: 1.3, echo: true },
  pulse:   { vol: 0.045, crack: 2800, lp: 3200, dur: 0.045, thump: 190, td: 0.05, tail: 0.26, zap: true }
};
function sfxShot(kind) {
  if (!actx) return;
  try {
    const t0 = actx.currentTime, out = OUT();
    const env = (node, peak, att, dec, start) => { const g = actx.createGain(); g.gain.setValueAtTime(0.0001, start); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), start + att); g.gain.exponentialRampToValueAtTime(0.0001, start + att + dec); node.connect(g); g.connect(out); };
    const nz = (filter, freq, q, peak, att, dec, start) => { const n = noise(), f = actx.createBiquadFilter(); f.type = filter; f.frequency.value = freq; if (q) f.Q.value = q; n.connect(f); env(f, peak, att, dec, start); n.start(start, Math.random() * 1.5); n.stop(start + att + dec + 0.05); };
    const tone = (type, f0, f1, peak, dec, start) => { const o = actx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, start); o.frequency.exponentialRampToValueAtTime(f1, start + dec); env(o, peak, 0.002, dec, start); o.start(start); o.stop(start + dec + 0.05); };
    if (kind === 'bazooka') {
      // launch: a thump, then a rising whoosh
      tone('sine', 110, 45, 0.09, 0.25, t0);
      const n = noise(), f = actx.createBiquadFilter(), g = actx.createGain();
      f.type = 'bandpass'; f.Q.value = 1.2; f.frequency.setValueAtTime(300, t0); f.frequency.exponentialRampToValueAtTime(1600, t0 + 0.6);
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.06, t0 + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.8);
      n.connect(f); f.connect(g); g.connect(out); n.start(t0, Math.random()); n.stop(t0 + 0.85);
      nz('lowpass', 500, 0, 0.025, 0.02, 0.9, t0 + 0.05);
      return;
    }
    if (kind === 'launcher') {
      // the hollow "thoonk"
      tone('sine', 170, 62, 0.12, 0.15, t0);
      nz('lowpass', 700, 0, 0.05, 0.002, 0.08, t0);
      nz('bandpass', 3200, 4, 0.02, 0.001, 0.02, t0);
      return;
    }
    const o = SHOT[kind];
    nz('highpass', o.crack, 0, o.vol, 0.001, 0.035, t0);
    nz('lowpass', o.lp, 0, o.vol * 1.3, 0.002, o.dur, t0);
    tone('sine', o.thump, o.thump * 0.35, o.vol * 1.4, o.td, t0);
    nz('lowpass', 600, 0, o.vol * 0.35, 0.02, o.tail, t0 + 0.01);
    if (o.echo && FOREST < 0.9) nz('lowpass', 450, 0, o.vol * 0.16 * (1 - FOREST), 0.03, o.tail * 0.8, t0 + 0.3);   // the valley's slap-back echo: gone in the forest
    if (o.zap) tone('square', 1700, 480, o.vol * 0.22, 0.06, t0);
    nz('bandpass', 3400, 5, o.vol * 0.3, 0.001, 0.015, t0);   // mechanism click
  } catch (_) {}
}
// a metallic clack (bolts, pumps, mags), delayed by d seconds
function sfxMech(d, f, vol) {
  if (!actx) return;
  try {
    const t0 = actx.currentTime + d;
    const n = noise(), bp = actx.createBiquadFilter(), g = actx.createGain();
    bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 4;
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.035);
    n.connect(bp); bp.connect(g); g.connect(OUT()); n.start(t0, Math.random()); n.stop(t0 + 0.05);
    const o = actx.createOscillator(), og = actx.createGain(); o.type = 'triangle'; o.frequency.value = f / 7;
    og.gain.setValueAtTime(0.0001, t0); og.gain.exponentialRampToValueAtTime(vol * 0.6, t0 + 0.002); og.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.03);
    o.connect(og); og.connect(OUT()); o.start(t0); o.stop(t0 + 0.04);
  } catch (_) {}
}
// casing hitting the ground: two little pings
function sfxTink(big) {
  if (!actx) return;
  try {
    [[0, 1], [0.11, 0.45], [0.18, 0.2]].forEach(([d, k]) => {
      const t0 = actx.currentTime + d;
      [[big ? 1400 : 4600, 1], [big ? 2100 : 6900, 0.6]].forEach(([f, m]) => {
        const o = actx.createOscillator(), g = actx.createGain(); o.type = 'sine'; o.frequency.value = f * (0.97 + Math.random() * 0.06);
        g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.006 * k * m * (big ? 1.4 : 1), t0 + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t0 + (big ? 0.05 : 0.08));
        o.connect(g); g.connect(OUT()); o.start(t0); o.stop(t0 + 0.1);
      });
    });
  } catch (_) {}
}
function sfxReload() { sfxMech(0.18, 1800, 0.04); sfxMech(0.85, 1300, 0.05); sfxMech(1.25, 2600, 0.045); sfxMech(1.33, 2100, 0.04); }
function sfxEquip() {
  if (!actx) return;
  try {
    const t0 = actx.currentTime, n = noise(), bp = actx.createBiquadFilter(), g = actx.createGain();
    bp.type = 'bandpass'; bp.frequency.value = 1100; bp.Q.value = 0.8;
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.018, t0 + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.18);
    n.connect(bp); bp.connect(g); g.connect(OUT()); n.start(t0, Math.random()); n.stop(t0 + 0.2);
  } catch (_) {}
  sfxMech(0.14, 2600, 0.035); sfxMech(0.2, 1900, 0.03);
}
function equip(kind, quiet) {
  if (!WEAPONS[kind]) return;
  weapon = kind;
  for (const k in fpModels) fpModels[k].visible = k === kind;
  const W = WEAPONS[kind];
  HIP.set(...W.hip); ADS.set(...W.ads);
  flashMesh.position.set(...W.muzzle); flashMesh.visible = false; s.flash = 0;
  if (reloadT > 0 && reloadKind !== kind) reloadT = 0;
  GA.kz = GA.kzv = GA.rx = GA.rxv = GA.ry = GA.ryv = GA.rz = GA.rzv = 0; GA.cyc = 9;
  const A = fpModels[kind] && fpModels[kind].userData.anim; if (A && A.rocket) A.rocket.visible = true;
  swap = 1; cool = 0.3;
  if (!quiet) sfxEquip();
}
// ======================= Everything below is new for laser tag =======================
const muzzleLocal = () => { const m = WEAPONS[weapon].muzzle; return new THREE.Vector3(m[0], m[1], m[2]).applyEuler(gun.rotation).add(gun.position); };
// where each gun sits here: a little higher and further out than in the trainer, so the hands are in view
const VIEW = { pistol: [0.16, -0.075, -0.62], rifle: [0.17, -0.15, -0.5], shotgun: [0.17, -0.15, -0.5], sniper: [0.17, -0.16, -0.48], bazooka: [0.3, -0.16, -1.15], launcher: [0.17, -0.13, -0.56], pulse: [0.17, -0.13, -0.4] };
for (const k in VIEW) WEAPONS[k].hip = VIEW[k];
export const ORDER = ['pistol', 'rifle', 'shotgun', 'sniper', 'bazooka', 'launcher', 'pulse'];
export const sfx = {
  tick: () => beep(660, 0.08, 'sine', 0.08), hit: () => beep(880, 0.09, 'sine', 0.12, 1320),
  head: () => { beep(1180, 0.07, 'sine', 0.12, 1760); setTimeout(() => beep(1760, 0.1, 'sine', 0.1), 60); },
  kill: () => [523, 784, 1047, 1568].forEach((f, i) => setTimeout(() => beep(f, 0.13, 'square', 0.05), i * 75)),
  hurt: () => { beep(190, 0.16, 'sawtooth', 0.12, 70); beep(90, 0.12, 'square', 0.06, 45); },
  die: () => { beep(420, 0.9, 'sawtooth', 0.12, 50); beep(210, 1.1, 'square', 0.06, 30); },
  spawn: () => [392, 523, 659].forEach((f, i) => setTimeout(() => beep(f, 0.12, 'sine', 0.1), i * 90)),
  clang: () => { sfxMech(0, 1500, 0.12); sfxMech(0.03, 2700, 0.09); beep(310, 0.35, 'triangle', 0.12, 180); beep(620, 0.25, 'sine', 0.06, 420); }, raise: () => sfxMech(0, 900, 0.06),
  boom: () => { beep(70, 0.55, 'sawtooth', 0.22, 28); beep(140, 0.35, 'square', 0.1, 40); beep(45, 0.8, 'sine', 0.25, 25); },
  go: () => beep(990, 0.4, 'square', 0.07), win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => setTimeout(() => beep(f, 0.18, 'square', 0.06), i * 120))
};

let shieldFP = null, arScene = null, arCam = null; const ghosts = new Map();
let renderer, gunRT, textRT, postScene, postCam, postMat, depthMat, accentMats = [];
const SNAP = { value: new THREE.Vector2(160, 120) }, LOW_H = 256;
// the aim trainer's PS1 material: per-vertex light and corners that snap to a coarse grid
function ps1(color) {
  const m = new THREE.MeshLambertMaterial({ color });
  m.onBeforeCompile = sh => {
    sh.uniforms.uSnap = SNAP;
    sh.vertexShader = 'uniform vec2 uSnap;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 sp = gl_Position; sp.xyz /= sp.w; sp.xy = floor(sp.xy * uSnap + 0.5) / uSnap; sp.xyz *= sp.w; gl_Position = sp; }');
  };
  return m;
}

// First-person hands: tactical gloves, with a sleeve in your player colour.
// grip = where the right hand holds; fore = where the left hand supports (part: follows a moving part such as the pump)
const HOLD = {
  pistol:   { grip: [0, -0.13, 0.07], tilt: 0.22, w: 0.055, trig: [0, -0.096, -0.01], fore: [-0.004, -0.15, 0.06], cup: true },
  rifle:    { grip: [0, -0.085, 0.045], tilt: 0.3, w: 0.045, trig: [0, -0.048, 0], fore: [0, -0.03, -0.36], fw: 0.066 },
  shotgun:  { grip: [0, -0.06, 0.13], tilt: 0.7, w: 0.05, trig: [0, -0.04, 0.05], fore: [0, -0.005, 0.0], fw: 0.066, part: 'pump' },
  sniper:   { grip: [0, -0.085, 0.08], tilt: 0.3, w: 0.045, trig: [0, -0.045, 0.045], fore: [0, -0.03, -0.17], fw: 0.057 },
  bazooka:  { grip: [0, -0.12, -0.04], tilt: 0.2, w: 0.04, trig: [0, -0.085, -0.075], fore: [0, -0.12, -0.32], fist: true },
  launcher: { grip: [0, -0.1, 0.08], tilt: 0.3, w: 0.045, trig: [0, -0.055, 0.015], fore: [0, -0.08, -0.3], fist: true },
  pulse:    { grip: [0, -0.11, -0.16], tilt: 0.25, w: 0.04, trig: [0, -0.07, -0.215], fore: [0, -0.04, -0.33], fw: 0.066 }
};
function makeHands(kind, model) {
  const H = HOLD[kind], glove = ps1(0xa98a66), gloveD = ps1(0x8c6f50), pad = ps1(0x3a3d45), sleeve = ps1(0xe8357f), cuff = ps1(0x22252b);
  accentMats.push(sleeve);
  const add = (p, w, h, d, m, x, y, z, rx, ry, rz) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.set(rx || 0, ry || 0, rz || 0); p.add(o); return o; };
  // forearm from the wrist to a point off screen
  const arm = (p, a, b) => {
    const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), len = D.length(), g = new THREE.Group();
    g.position.copy(A); g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.clone().normalize()); p.add(g);
    const cy = (r1, r2, l, y, m) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r2, r1, l, 8), m); o.position.y = y; g.add(o); };
    cy(0.03, 0.034, 0.07, 0.02, glove); cy(0.039, 0.039, 0.028, 0.062, cuff); cy(0.042, 0.062, len - 0.07, 0.07 + (len - 0.07) / 2, sleeve);
  };
  // a hand closed round an upright grip. side: 1 = right hand, -1 = left hand
  const fist = (pos, tilt, w, side, trig, armTo) => {
    const g = new THREE.Group(); g.position.set(...pos); g.rotation.x = tilt; model.add(g);
    const hw = w / 2;
    add(g, 0.026, 0.092, 0.078, glove, side * (hw + 0.013), 0.004, 0.012);              // palm
    add(g, w + 0.03, 0.086, 0.024, glove, side * 0.006, 0.002, 0.05);                   // heel of the hand
    add(g, 0.01, 0.05, 0.05, pad, side * (hw + 0.029), 0.012, 0.012);                   // knuckle guard
    for (let i = trig ? 1 : 0; i < 4; i++) {                                            // fingers round the front
      const y = 0.036 - i * 0.024;
      add(g, w + 0.044, 0.021, 0.024, i % 2 ? gloveD : glove, side * 0.004, y, -0.046);
      add(g, 0.02, 0.021, 0.05, i % 2 ? gloveD : glove, -side * (hw + 0.01), y, -0.02);
    }
    add(g, 0.021, 0.023, 0.078, glove, -side * (hw + 0.012), 0.05, 0.004, 0.12, side * 0.1, 0);   // thumb
    if (trig) add(model, 0.018, 0.019, 0.075, gloveD, side * (hw + 0.006), trig[1] + 0.004, trig[2] + 0.022, 0.06, side * 0.16, 0);   // trigger finger
    arm(model, [pos[0] + side * 0.018, pos[1] - 0.045, pos[2] + 0.07], armTo);
  };
  fist(H.grip, H.tilt, H.w, 1, H.trig, [0.1, -0.42, H.grip[2] + 0.5]);
  if (H.fist) fist(H.fore, 0.1, 0.04, -1, null, [-0.3, -0.42, H.fore[2] + 0.42]);
  else if (H.cup) {   // two-handed pistol hold: the left hand wraps the right
    const g = new THREE.Group(); g.position.set(...H.fore); g.rotation.x = 0.22; model.add(g);
    add(g, 0.028, 0.08, 0.078, gloveD, -0.055, 0, 0.0);
    for (let i = 0; i < 3; i++) add(g, 0.1, 0.021, 0.022, i % 2 ? glove : gloveD, -0.008, 0.014 - i * 0.024, -0.062);
    add(g, 0.021, 0.022, 0.08, glove, -0.053, 0.052, -0.012, 0.1, -0.12, 0);
    arm(model, [-0.055, H.fore[1] - 0.03, H.fore[2] + 0.04], [-0.3, -0.42, 0.42]);
  } else {   // palm under the fore-end, fingers up the far side, thumb up the near side
    const g = new THREE.Group(); g.position.set(...H.fore); (H.part ? model.userData.anim[H.part] : model).add(g);
    const hw = H.fw / 2;
    add(g, H.fw + 0.03, 0.024, 0.1, glove, 0, -0.036, 0.0);
    for (let i = 0; i < 4; i++) add(g, 0.02, 0.054, 0.022, i % 2 ? gloveD : glove, hw + 0.011, -0.01, -0.036 + i * 0.025);
    add(g, 0.021, 0.058, 0.026, glove, -hw - 0.011, -0.012, -0.012, -0.25);
    add(g, 0.023, 0.03, 0.07, gloveD, -hw - 0.01, -0.034, 0.024);
    const holder = { add: o => g.add(o) }; arm(holder, [-0.03, -0.05, 0.045], [-0.26, -0.36, 0.45]);
  }
}

// A clear, curved riot shield with a dark frame. Its front faces -z, like the guns.
function makeShield(w, h) {
  const g = new THREE.Group(), r = w * 1.15, arc = w / r, st = Math.PI - arc / 2, frame = ps1(0x22252b), trim = ps1(0xe8357f); accentMats.push(trim);
  const curve = (rad, hh, y, m) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, hh, 10, 1, true, st, arc), m); o.position.set(0, y, r); g.add(o); return o; };
  const clear = (c, a) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: a, side: THREE.DoubleSide, depthWrite: false });
  frame.side = trim.side = THREE.DoubleSide;
  curve(r, h, 0, clear(0xbfe6ff, 0.17)); const e = h * 0.035;
  curve(r + 0.002, e, h / 2, frame); curve(r + 0.002, e, -h / 2, frame); curve(r + 0.003, e * 0.6, h / 2 - e * 1.4, trim); curve(r + 0.003, h * 0.12, -h * 0.2, clear(0x101318, 0.28));
  for (const s of [-1, 1]) { const a = Math.PI + s * arc / 2, o = new THREE.Mesh(new THREE.BoxGeometry(e, h + e, e), frame); o.position.set(Math.sin(a) * r, 0, r + Math.cos(a) * r); g.add(o); }
  for (const [x, ww] of [[-0.2, 0.05], [-0.11, 0.02]]) { const o = new THREE.Mesh(new THREE.PlaneGeometry(w * ww, h * 0.8), clear(0xffffff, 0.2)); o.position.set(w * x, h * 0.05, 0.012); o.rotation.z = -0.35; g.add(o); }   // glare
  const cv = document.createElement('canvas'); cv.width = 128; cv.height = 128; drawMconLogo(cv.getContext('2d'), 8, 8, 110, '#ffffff'); const tx = new THREE.CanvasTexture(cv); tx.magFilter = THREE.NearestFilter;
  const logo = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.2, w * 0.2), new THREE.MeshBasicMaterial({ map: tx, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false })); logo.position.set(0, h * 0.3, -0.008); logo.rotation.y = Math.PI; g.add(logo); g.userData.logo = logo;
  return { g, trim };
}
const smooth = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
// up: 0 lowered, 1 raised. knock: seconds since it was smashed away (or null)
function poseShield(g, up, knock, base) {
  if (knock != null && knock < 0.7) { const k = knock / 0.7; g.visible = true; g.position.set(base[0] - k * 0.25 * base[3], base[1] + (0.5 * k - 1.9 * k * k) * base[3], base[2] + k * 0.12 * base[3]); g.rotation.set(-k * 1.6, 0, k * 2.4); return; }
  g.visible = up > 0.01; const q = 1 - smooth(up); g.position.set(base[0] - q * 0.2 * base[3], base[1] - q * 0.75 * base[3], base[2] + q * 0.1 * base[3]); g.rotation.set(q * 0.7, 0, q * 0.35);
}
// what other players hold, drawn in the camera picture at their hands
function drawGhosts(list, dt) {
  const seen = new Set();
  for (const o of list) {
    seen.add(o.id); let q = ghosts.get(o.id);
    if (!q) { const g = new THREE.Group(), s2 = makeShield(0.62, 0.92); accentMats.pop(); g.add(s2.g); const fl = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ map: flashTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); fl.visible = false; g.add(fl); arScene.add(g); ghosts.set(o.id, q = { g, sh: s2.g, trim: s2.trim, fl, guns: {}, up: 0, pos: null, yaw: Math.PI }); }
    if (!q.guns[o.gun] && WEAPONS[o.gun]) { const m = makeWeaponModel(o.gun, ps1); m.traverse(c => c.layers.set(0)); q.guns[o.gun] = m; q.g.add(m); }
    q.trim.color.set(o.color); q.up += ((o.shield ? 1 : 0) - q.up) * Math.min(1, dt * 14);
    let d = o.yaw - q.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); q.yaw += d * Math.min(1, dt * 8);
    q.g.visible = true; q.g.position.set(...o.pos); q.g.rotation.y = q.yaw;
    for (const k in q.guns) { const m = q.guns[k], on = k === o.gun; m.visible = on; if (on) { m.scale.setScalar(1.25); m.position.set(q.up * 0.12, -q.up * 0.1, o.flash ? 0.05 : 0); m.rotation.x = -q.up * 0.5; } }
    q.fl.visible = !!o.flash; if (o.flash) { q.fl.position.set(0, 0, WEAPONS[o.gun].muzzle[2] * 1.25 - 0.05); q.fl.rotation.z = Math.random() * 3; }
    poseShield(q.sh, q.up, o.knock, [0, 0.02, -0.3, 1.6]);
  }
  for (const [id, q] of ghosts) if (!seen.has(id)) { q.g.visible = false; q.up = 0; }
}

export function initGuns(canvas, kick) {
  onKick = kick || onKick;
  renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, premultipliedAlpha: true });
  renderer.setClearColor(0, 0);
  gunScene = new THREE.Scene(); gunCam = new THREE.PerspectiveCamera(50, 16 / 9, 0.01, 60);
  gunScene.add(new THREE.AmbientLight(0xffffff, 0.55));
  const gl = new THREE.DirectionalLight(0xffffff, 0.75); gl.position.set(1, 2, 1.5); gunScene.add(gl);
  gun = new THREE.Group(); gunScene.add(gun);
  arScene = new THREE.Scene(); arCam = new THREE.PerspectiveCamera(50, 1, 0.05, 100); arScene.add(new THREE.AmbientLight(0xffffff, 0.65)); const al = new THREE.DirectionalLight(0xffffff, 0.7); al.position.set(1, 2, 2); arScene.add(al);
  const sfp = makeShield(0.5, 0.42); shieldFP = sfp.g; shieldFP.userData.logo.rotation.y = 0; shieldFP.userData.logo.position.set(0.12, 0.115, 0.01); shieldFP.userData.logo.scale.set(0.6, 0.6, 1); gunScene.add(shieldFP);
  {   // your left arm, strapped to the back of it
    const glove = ps1(0xa98a66), dark = ps1(0x22252b), slv = ps1(0xe8357f); accentMats.push(slv);
    const bx = (w, h, d, m, x, y, z, rz) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.rotation.z = rz || 0; shieldFP.add(o); return o; };
    bx(0.02, 0.11, 0.02, dark, 0.02, -0.08, 0.05); bx(0.05, 0.085, 0.045, glove, 0.02, -0.08, 0.05); for (let i = 0; i < 4; i++) bx(0.056, 0.017, 0.03, i % 2 ? glove : ps1(0x8c6f50), 0.018, -0.05 - i * 0.02, 0.066);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.05, 0.3, 8), slv); arm.position.set(-0.13, -0.17, 0.08); arm.rotation.z = -1.05; shieldFP.add(arm); bx(0.03, 0.09, 0.09, dark, -0.012, -0.1, 0.055, -0.5);
  }
  for (const k of ORDER) { const m = makeWeaponModel(k, ps1); makeHands(k, m); m.visible = false; gun.add(m); fpModels[k] = m; }
  flashMesh = makeFlash(); gun.add(flashMesh); flashTex.magFilter = THREE.NearestFilter;
  flashLight = new THREE.PointLight(0xffc070, 0, 0.9, 2); gun.add(flashLight);
  const rt = { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true };
  gunRT = new THREE.WebGLRenderTarget(2, 2, rt); textRT = new THREE.WebGLRenderTarget(2, 2, rt);
  depthMat = new THREE.MeshBasicMaterial({ colorWrite: false });
  gunScene.traverse(o => { if (o.isLight) o.layers.enableAll(); });
  postScene = new THREE.Scene(); postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  postMat = new THREE.ShaderMaterial({ transparent: true, blending: THREE.NoBlending, depthTest: false, depthWrite: false,
    uniforms: { tGun: { value: gunRT.texture }, tText: { value: textRT.texture }, lowRes: { value: new THREE.Vector2(2, 2) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: [
      'uniform sampler2D tGun, tText; uniform vec2 lowRes; varying vec2 vUv;',
      'float b2(vec2 a){ a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }',
      'float bayer4(vec2 a){ return b2(0.5 * a) * 0.25 + b2(a); }',
      'vec3 ps1(vec3 c, vec2 px){ c += (bayer4(mod(px, 4.0)) - 0.5) / 31.0; return floor(clamp(c, 0.0, 1.0) * 31.0 + 0.5) / 31.0; }',
      'void main(){ vec2 px = floor(vUv * lowRes); vec4 g = texture2D(tGun, (px + 0.5) / lowRes); float a = clamp(g.a, 0.0, 1.0); vec3 c = ps1(g.rgb / max(a, 0.02), px);',
      '  vec4 t = texture2D(tText, vUv); c = mix(c, t.rgb, t.a); a = max(a, t.a);',
      '  c *= vec3(0.952, 1.008, 1.064); float L = dot(c, vec3(0.299, 0.587, 0.114)); c = mix(vec3(L), c, 1.22); c = (c - 0.5) * 1.1 + 0.5;',   // the trainer's colour grade
      '  c += mix(vec3(-0.02, 0.012, 0.045), vec3(0.035, 0.012, -0.03), smoothstep(0.15, 0.8, L));',
      '  gl_FragColor = vec4(clamp(c, 0.0, 1.0) * a, a); }'].join('\n') });
  postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), postMat));
  equip('pistol', true);
}
export function sizeGuns(w, h) {
  const dpr = Math.min(2, window.devicePixelRatio || 1); renderer.setPixelRatio(dpr); renderer.setSize(w, h, false);
  const k = LOW_H / Math.min(w, h), lw = Math.round(w * k), lh = Math.round(h * k);
  gunRT.setSize(lw, lh); textRT.setSize(Math.round(w * dpr), Math.round(h * dpr));
  postMat.uniforms.lowRes.value.set(lw, lh); SNAP.value.set(lw / 2, lh / 2);
  gunCam.aspect = w / h; gunCam.fov = w > h ? 50 : 72; gunCam.updateProjectionMatrix();
}
export const current = () => weapon;
export const ready = () => cool <= 0 && swap < 0.5;
export const ammoLeft = () => (WEAPONS[weapon].mag ? (reloadT > 0 ? -1 : ammo[weapon]) : null);
export const reload = () => { if (WEAPONS[weapon].mag && ammo[weapon] < WEAPONS[weapon].mag) startReload(weapon); };
export const setAccent = hex => accentMats.forEach(m => m.color.set(hex));
export function cycle(d) { const i = ORDER.indexOf(weapon); equip(ORDER[(i + d + ORDER.length) % ORDER.length]); return WEAPONS[weapon]; }
export { equip, sfxShot };
// one trigger pull: true when a shot really left the gun
export function shoot() {
  const W = WEAPONS[weapon];
  if (cool > 0 || swap > 0.5) return false;
  if (W.mag) { if (reloadT > 0) return false; if (ammo[weapon] <= 0) { cool = 0.25; sfxMech(0, 3000, 0.035); startReload(weapon); return false; } ammo[weapon]--; }
  cool = 1 / W.rate; gunFired(weapon); return true;
}
// rockets and grenades: a chunky projectile flying away from the muzzle
const shells = [];
export function projectile(kind, secs, dirX, dirY) {
  const g = new THREE.Group(), pink = ps1(0xe8357f), grey = ps1(0xd8d8dc);
  if (kind === 'bazooka') {
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.16, 12), pink); c.rotation.x = -Math.PI / 2; c.position.z = -0.1; g.add(c);
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.16, 12), grey); b.rotation.x = Math.PI / 2; b.position.z = 0.05; g.add(b);
  } else { const b = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), ps1(0x4f5e3c)); g.add(b); const r = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.012, 6, 14), pink); g.add(r); }
  g.position.copy(muzzleLocal()); gunScene.add(g);
  shells.push({ g, a: g.position.clone(), b: new THREE.Vector3(dirX, dirY, -1).multiplyScalar(14), t: 0, secs, arc: kind === 'launcher' ? 1.6 : 0, trail: 0 });
}
export function updateGuns(dt, o) {
  cool = Math.max(0, cool - dt); swap = Math.max(0, swap - dt * 4.5);
  updateReload(dt); poseGun(dt);
  const hk = 1 - s.ads; gun.rotation.y += 0.1 * hk; gun.rotation.x += 0.03 * hk;   // turned in slightly, toward the crosshair
  if (o.lower) { gun.position.y -= o.lower * 0.5; gun.rotation.x -= o.lower * 0.8; }
  gun.visible = !o.hide;
  for (let i = puffs.length - 1; i >= 0; i--) { const p = puffs[i]; p.life -= dt; p.m.position.y += dt * 0.08; p.m.scale.addScalar(dt * 3); p.m.material.opacity = Math.max(0, p.life * 0.6); if (p.life <= 0) { gunScene.remove(p.m); p.m.geometry.dispose(); p.m.material.dispose(); puffs.splice(i, 1); } }
  for (let i = shells.length - 1; i >= 0; i--) {
    const q = shells[i]; q.t += dt / q.secs; const k = Math.min(1, q.t);
    q.g.position.lerpVectors(q.a, q.b, k); q.g.position.y += Math.sin(k * Math.PI) * q.arc; q.g.rotation.z += dt * 9;
    if ((q.trail -= dt) <= 0) { q.trail = 0.03; const m = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 5), new THREE.MeshBasicMaterial({ color: 0xd6d6da, transparent: true, opacity: 0.5 })); m.position.copy(q.g.position); gunScene.add(m); puffs.push({ m, life: 0.6 }); }
    if (q.t >= 1) { gunScene.remove(q.g); shells.splice(i, 1); }
  }
  poseShield(shieldFP, o.shield || 0, o.knock, [-0.03, -0.02, -0.56, 0.5]); if (o.hide) shieldFP.visible = false;
  renderer.setRenderTarget(gunRT); renderer.clear(); renderer.autoClear = false;
  drawGhosts(o.ghosts || [], dt); if (o.fov && o.ghosts.length) { if (Math.abs(arCam.fov - o.fov) > 0.01 || arCam.aspect !== gunCam.aspect) { arCam.fov = o.fov; arCam.aspect = gunCam.aspect; arCam.updateProjectionMatrix(); } renderer.render(arScene, arCam); renderer.clearDepth(); }
  renderer.render(gunScene, gunCam); renderer.autoClear = true;
  renderer.setRenderTarget(textRT); renderer.clear();
  if (gun.visible && weapon === 'pulse') {
    gunScene.overrideMaterial = depthMat; renderer.render(gunScene, gunCam); gunScene.overrideMaterial = null;
    gunCam.layers.set(TEXT_LAYER); renderer.autoClear = false; renderer.render(gunScene, gunCam); renderer.autoClear = true; gunCam.layers.set(0);
  }
  renderer.setRenderTarget(null); renderer.render(postScene, postCam);
}
