// MCON Laser Tag: menus, lobby, face scan, HUD and combat.
import { setUi, setGlow, pxText, pxTextOutlined, pxRR, pxMeasure, pxTrunc } from './pixel.js';
import * as G from './guns.js';
import { Net, newRoom, cleanRoom } from './net.js';
import { Vision, packFace, unpackFace, packCol, unpackCol } from './vision.js';
import { World } from './world.js';
import { cam, lookAt, setVideo, open as openCam, stop as stopCam, setZoom, gyro, gyroAt, askMotion } from './cam.js';

const VERSION = 'v005', MAX_PLAYERS = 10, FULL_HP = 100, DEBUG = /[?&]debug/.test(location.search);
const $ = id => document.getElementById(id), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), T = () => performance.now();
const video = $('feed'), uiCv = $('ui'), vis = uiCv.getContext('2d'), sfx = G.sfx;
const C = { cyan: '#33C3FF', pink: '#E8357F', pinkD: '#8E1D4C', lime: '#A6FF3A', panel: '#1C1C1E', chip: '#0E2633', faint: '#B4B4BA', amber: '#FFC83D' };
const COLORS = [['PINK', '#E8357F'], ['CYAN', '#33C3FF'], ['LIME', '#A6FF3A'], ['ORANGE', '#FF8A2B'], ['PURPLE', '#A66BFF'], ['YELLOW', '#FFE14A'], ['RED', '#FF4538'], ['BLUE', '#4B74FF'], ['WHITE', '#F2F2F5'], ['TEAL', '#1FD6B0']];
// damage per bullet (a shotgun shell is 9 pellets), and how far the left trigger zooms with each gun
const GUN = { pistol: { dmg: 20 }, rifle: { dmg: 9 }, shotgun: { dmg: 8 }, sniper: { dmg: 70 }, bazooka: { dmg: 85 }, launcher: { dmg: 60 }, pulse: { dmg: 8 } };
const SNIPER = [3, 5, 8, 10], LENS = [0.5, 1, 2, 3], ZOOMS = [0, 0.5, 1, 2, 3, 5, 8];   // 0 = whatever suits the gun

// ======================= Saved things =======================
const load = (st, k, d) => { try { return Object.assign(d, JSON.parse(st.getItem(k) || '{}')); } catch (_) { return d; } }, save = (st, k, v) => { try { st.setItem(k, JSON.stringify(v)); } catch (_) {} };
const set = load(localStorage, 'mcon-lt', { name: '', color: -1, gyro: 50, vol: 100, ltdz: 0, rtdz: 0, duel: 1, sniper: 1, boxes: 1, view: 0, zoom: 0, map: 1, gfx: 0, stay: 1 });
if (!set.name) set.name = 'PLAYER ' + Math.floor(10 + Math.random() * 90); if (!COLORS[set.color]) set.color = Math.floor(Math.random() * COLORS.length);
const keep = () => save(localStorage, 'mcon-lt', set);
const ses = load(sessionStorage, 'mcon-lt', { id: '', room: '', face: null, col: null, m: null });   // this tab only: gone when it's closed
if (!ses.id) ses.id = Array.from(crypto.getRandomValues(new Uint8Array(8)), b => (b % 36).toString(36)).join('');
const keepSes = () => { ses.m = M.rid ? { rid: M.rid, cfg: M.cfg, n: M.n, hp: me.hp, lv: me.lv, k: me.k, d: me.d } : null; save(sessionStorage, 'mcon-lt', ses); };

// ======================= State =======================
let page = 'title', menuOpen = true, sel = 0, win = 0, unlocked = false, tapFor = null, toast = { t: '', until: 0, c: '#fff' }, big = { t: '', until: 0, c: C.pink };
let cfg = { lives: 3, resp: 5, dmg: 1, ts: 0 };
const me = { id: ses.id, hp: FULL_HP, lv: 3, k: 0, d: 0, r: '', alive: true, j: Date.now(), pv: 1, shield: 0, respawnAt: 0, by: '', hurt: 0, sh: false, up: 0, knock: -9e9 };
const KNOCK = 3000, shieldFill = now => clamp((now - me.knock) / KNOCK, 0, 1);   // a knocked shield needs 3 seconds
const M = { rid: '', phase: 'lobby', cfg: null, startAt: 0, n: 0, winner: null, lonely: 0 };   // the match. phase: lobby, count, play, over
const players = new Map(), feed = [], marks = [];
const X = new World(), V = new Vision(); V.duel = !!set.duel;
const others = () => [...players.values()], inMatch = () => M.rid && (M.phase === 'play' || M.phase === 'count');
const foes = () => others().filter(p => p.r === M.rid && M.rid && T() - p.last < 20000), hex = p => COLORS[p.c] ? COLORS[p.c][1] : '#fff';
const say = (t, c, ms) => { toast = { t, c: c || '#fff', until: T() + (ms || 2200) }; }, shout = (t, c, ms) => { big = { t, c: c || C.pink, until: T() + (ms || 1200) }; };
const log = (t, c) => { feed.push({ t, c, until: T() + 5000 }); if (feed.length > 4) feed.shift(); };

// ======================= The room =======================
let room = cleanRoom(location.hash.slice(1)), lastProfile = 0, linkUp = 0, linkSince = 0;
const net = new Net(me.id, onMsg, n => { if (n && !linkUp) sendState(); linkUp = n; if (!n) linkSince = T(); });
const link = () => location.origin + location.pathname + '#' + room;
function enterRoom() {
  if (!room) { room = newRoom(); me.host = true; }
  if (ses.room !== room) { ses.room = room; ses.m = null; me.j = Date.now(); players.clear(); }
  history.replaceState(null, '', '#' + room); keepSes(); linkSince = T(); net.join(room);
}
addEventListener('hashchange', () => { const r = cleanRoom(location.hash.slice(1)); if (r && r !== room) location.reload(); });
function sendState() { if (!net.key) return; const live = inMatch(); net.send({ t: 's', n: set.name, c: set.color, j: me.j, pv: me.pv, hp: me.hp, lv: me.lv, k: me.k, d: me.d, r: M.rid, al: me.alive ? 1 : 0, sh: me.sh ? 1 : 0, g: G.current(), ph: M.phase, mc: live ? M.cfg : null, cf: cfg, rd: page === 'game' ? 1 : 0 }); }
function sendProfile() { if (T() - lastProfile < 700) return; lastProfile = T(); net.send({ t: 'p', pv: me.pv, face: ses.face, col: ses.col }); }
setInterval(() => { if (page !== 'title') sendState(); }, 1000);
function cleanCfg(c) { if (!c || typeof c !== 'object') return null; const o = { lives: +c.lives, resp: +c.resp, dmg: +c.dmg, ts: +c.ts || 0 }; return [1, 2, 3, 5, 10].includes(o.lives) && [3, 5, 10].includes(o.resp) && [0.5, 1, 2].includes(o.dmg) ? o : null; }

function onMsg(m) {
  if (page === 'title') return;
  let p = players.get(m.f);
  if (m.t === 'bye') { if (p) { players.delete(m.f); log(p.n + ' LEFT', C.faint); } return; }
  if (!p) { if (m.t !== 's') return; p = { id: m.f, n: '?', c: 0, hp: FULL_HP, lv: 0, k: 0, d: 0, r: '', alive: true, last: T(), fresh: true, asked: 0 }; players.set(m.f, p); }
  p.last = T();
  if (m.t === 's') {
    p.n = String(m.n || '?').toUpperCase().replace(/[^A-Z0-9 .!?-]/g, '').slice(0, 10) || '?'; p.c = clamp(m.c | 0, 0, COLORS.length - 1); p.j = +m.j || 0;
    p.hp = clamp(+m.hp || 0, 0, FULL_HP); p.lv = clamp(m.lv | 0, 0, 99); p.k = m.k | 0; p.d = m.d | 0; p.r = String(m.r || ''); p.alive = !!m.al; p.sh = !!m.sh; p.g = GUN[m.g] ? m.g : 'pistol'; p.ph = m.ph; p.rd = !!m.rd;
    p.mc = cleanCfg(m.mc);
    if (p.fresh) { p.fresh = false; log(p.n + ' JOINED', hex(p)); sfx.tick(); sendState(); }
    if (p.pv !== m.pv && T() - p.asked > 1500) { p.asked = T(); net.send({ t: 'q', to: p.id }); }
    const cf = cleanCfg(m.cf); if (cf && cf.ts > cfg.ts) cfg = cf;
    // two people with one colour: whoever came second moves on to a free one
    if (p.c === set.color && (p.j < me.j || (p.j === me.j && p.id < me.id))) { const used = new Set(others().map(o => o.c)); const f = COLORS.findIndex((_, i) => !used.has(i)); if (f >= 0) { set.color = f; accent(); sendState(); } }
    if (others().filter(o => o.j < me.j || (o.j === me.j && o.id < me.id)).length >= MAX_PLAYERS) { leave(); say('THIS GAME IS FULL (10 PLAYERS)', C.pink, 5000); }
  } else if (m.t === 'q') { if (m.to === me.id) sendProfile(); }
  else if (m.t === 'p') {
    try { p.face = (Array.isArray(m.face) ? m.face : []).slice(0, 4).map(unpackFace); p.col = m.col ? unpackCol(m.col) : null; p.pv = m.pv; p.seenCol = null; } catch (_) {}
  } else if (m.t === 'go') { const c = cleanCfg(m.cfg); if (c && page === 'game' && typeof m.rid === 'string') begin(m.rid.slice(0, 20), c, m.n | 0, clamp(+m.ms || 3000, 0, 6000)); }
  else if (m.t === 'f') { p.shot = T(); }
  else if (m.t === 'b') { p.sh = false; p.knock = T(); if (m.by === me.id) { sfx.clang(); marks.push({ x: W / 2 + ret.x, y: H / 2 + ret.y, t: 'BLOCKED', c: C.cyan, life: 1 }); } }
  else if (m.t === 'h') { if (m.to === me.id) takeHit(p, m); }
  else if (m.t === 'x') {
    if (m.r !== M.rid) return; const by = m.by === me.id ? { n: set.name, c: set.color } : players.get(m.by); p.alive = false; p.hp = 0; p.lv = clamp(m.lv | 0, 0, 99);
    log((by ? by.n : '?') + ' TAGGED ' + p.n, by ? COLORS[by.c][1] : '#fff');
    if (m.by === me.id) { me.k++; sfx.kill(); shout(p.lv > 0 ? 'TAGGED ' + p.n : p.n + ' IS OUT', C.lime, 1500); sendState(); keepSes(); }
  } else if (m.t === 'over') { if (m.r === M.rid && M.phase === 'play') finish(m.w); }
}

// ======================= The match =======================
function startMatch() {
  const n = others().filter(p => p.rd).length + 1; if (n < 2) { say('NOBODY ELSE IS READY YET. SEND THEM THE LINK', C.amber, 3000); return; }
  const rid = Math.random().toString(36).slice(2, 10); net.send({ t: 'go', rid, cfg, n, ms: 4000 }); begin(rid, { ...cfg }, n, 4000);
}
function begin(rid, c, n, ms) {
  if (M.rid === rid) return;
  Object.assign(M, { rid, phase: 'count', cfg: c, n, startAt: T() + ms, winner: null, lonely: 0, lastN: 9 }); Object.assign(me, { hp: FULL_HP, lv: c.lives, k: 0, d: 0, alive: true, respawnAt: 0 });
  for (const p of players.values()) Object.assign(p, { hp: FULL_HP, lv: c.lives, k: 0, d: 0, alive: true, r: rid });
  closeMenu(); sendState(); keepSes();
}
function joinLate() { const p = others().find(o => o.ph === 'play' && o.r && o.mc); if (!p) return; begin(p.r, p.mc, 2, 3000); }
function toLobby() { Object.assign(M, { rid: '', phase: 'lobby', winner: null }); me.alive = true; me.hp = FULL_HP; keepSes(); sendState(); openMenu(); }
function takeHit(p, m) {
  if (M.phase !== 'play' || m.r !== M.rid || !me.alive || T() < me.shield) return;
  const d = clamp(+m.d || 0, 0, 200); if (!d) return;
  if (me.sh) {   // the shield eats the whole hit, then it's gone for 3 seconds
    me.sh = false; me.up = 0; me.knock = T(); sfx.clang(); padRumble(1, 220); say('SHIELD KNOCKED AWAY BY ' + p.n, C.cyan, 1300); net.send({ t: 'b', by: p.id, r: M.rid }); sendState(); return;
  }
  me.hp = Math.max(0, Math.round(me.hp - d)); me.hurt = 1; me.by = p.n; me.byC = hex(p); padRumble(0.9, 160);
  if (me.hp > 0) { sfx.hurt(); say((m.hd ? 'HEADSHOT FROM ' : 'HIT BY ') + p.n, C.pink, 1100); }
  else {
    me.alive = false; me.lv--; me.d++; me.respawnAt = me.lv > 0 ? T() + M.cfg.resp * 1000 : 0; sfx.die(); padRumble(1, 500);
    net.send({ t: 'x', by: p.id, r: M.rid, lv: me.lv, g: m.g }); log(p.n + ' TAGGED YOU', hex(p));
  }
  sendState(); keepSes();
}
function respawn() { me.knock = -9e9; me.alive = true; me.hp = FULL_HP; me.shield = T() + 2500; me.respawnAt = 0; sfx.spawn(); sendState(); keepSes(); }
function finish(w) { M.phase = 'over'; M.winner = w || ''; if (w === me.id) sfx.win(); else sfx.die(); sendState(); keepSes(); setTimeout(() => { if (M.phase === 'over') openMenu(); }, 1200); }
function matchTick(now) {
  if (M.phase === 'count') { const n = Math.ceil((M.startAt - now) / 1000); if (n !== M.lastN && n > 0) { M.lastN = n; sfx.tick(); } if (now >= M.startAt) { M.phase = 'play'; me.shield = 0; sfx.go(); shout('GO', C.lime, 900); sendState(); } }
  if (M.phase !== 'play') return;
  if (!me.alive && me.respawnAt && now >= me.respawnAt) respawn();
  if (now - M.startAt > 3000) {   // last one standing
    const f = foes().filter(p => p.lv > 0), left = f.length + (me.lv > 0 ? 1 : 0);
    if (left <= 1) { M.lonely = M.lonely || now; if (now - M.lonely > 1500) { const w = me.lv > 0 ? me.id : f[0] ? f[0].id : ''; net.send({ t: 'over', r: M.rid, w }); finish(w); } } else M.lonely = 0;
  }
  for (const p of others()) if (now - p.last > 45000) players.delete(p.id);
}

// ======================= Aiming and shooting =======================
const ret = { x: 0, y: 0, kick: 0, t: 0 }; let W = 1, H = 1, frameDt = 0, view = null, boxes = [], ads = 0, trigHeld = false, wantFire = false, wantAim = 0;
// how the picture sits on the screen, and which way it is looking
function makeView(at) {
  const vw = video.videoWidth, vh = video.videoHeight; if (!vw || cam.kind !== 'back') return null;
  const k = Math.max(W / vw, H / vh) * cam.dz, sw = W / k, sh = H / k, g = gyro.on && set.gyro > 0 ? gyroAt(at - 70) : [0, 0];
  X.T.lens(cam.hw && Math.abs(cam.zoom) < 0.75 ? 'wide' : 'n'); const gq = lookAt(at - 70), ps = X.T.pose(gq, frameDt, at);
  return { vw, vh, sw, sh, sx: (vw - sw) / 2, sy: (vh - sh) / 2, k, f: X.T.fk * 0.72 * Math.max(vw, vh) * (cam.hw ? Math.abs(cam.zoom) : 1), yaw: g[0], pitch: g[1], gq, q: ps.q, c: ps.c };
}
const toScreen = (v, x, y) => [W / 2 + Math.tan(clamp(x - v.yaw, -1.4, 1.4)) * v.f * v.k, H / 2 - Math.tan(clamp(y - v.pitch, -1.4, 1.4)) * v.f * v.k];
function screenBoxes(now) {
  if (!view) return [];
  return V.boxes(now).map(b => { const a = toScreen(view, b.x - b.w / 2, b.y + b.h / 2), z = toScreen(view, b.x + b.w / 2, b.y - b.h / 2); return { t: b.t, p: b.t.who ? players.get(b.t.who) : null, x: a[0], y: a[1], w: z[0] - a[0], h: z[1] - a[1], dist: clamp(1.7 / Math.max(0.02, b.h), 1, 60) }; }).filter(b => b.x < W && b.x + b.w > 0);
}
// the nearest person under a point on the screen
function under(x, y) {
  let best = null;
  for (const b of boxes) { const pad = Math.max(4, 16 - b.w * 0.2), dx = Math.abs(x - (b.x + b.w / 2)); if (dx < b.w * 0.42 + pad && y > b.y - pad && y < b.y + b.h + pad && (!best || b.h > best.b.h)) best = { b, head: y < b.y + b.h * 0.17 && b.h > 60 && dx < b.w * 0.3 + pad }; }
  return best;
}
const canHurt = p => M.phase === 'play' && me.alive && p.r === M.rid && p.alive && p.lv > 0;
function strike(p, dmg, gun, head, x, y) {
  if (!canHurt(p)) { if (M.phase === 'lobby') { marks.push({ x, y, t: p.n, c: hex(p), life: 0.9 }); sfx.hit(); } return; }
  const d = Math.max(1, Math.round(dmg * M.cfg.dmg)), sh = p.sh; net.send({ t: 'h', to: p.id, d, g: gun, hd: head ? 1 : 0, r: M.rid });
  if (sh) { ret.hit = 0.14; return; }   // their phone answers with the block
  p.hp = Math.max(0, p.hp - d); p.flash = 1;   // shown right away; their phone has the final say
  marks.push({ x, y, t: (head ? 'HEAD ' : '') + d, c: head ? C.pink : '#fff', life: 0.8 }); ret.hit = 0.14; head ? sfx.head() : sfx.hit(); padRumble(0.4, 60);
}
function fire() {
  if (!view || (inMatch() && (M.phase !== 'play' || !me.alive)) || M.phase === 'over') return;
  if (me.up > 0.05 || !G.shoot()) return;   // both hands are on the shield
  if (T() - lastShot > 180) { lastShot = T(); net.send({ t: 'f' }); }
  me.shield = 0; const gun = G.current(), Wp = G.WEAPONS[gun], ax = W / 2 + ret.x, ay = H / 2 + ret.y, fpx = view.f * view.k; padRumble(gun === 'rifle' || gun === 'pulse' ? 0.3 : 0.7, 70); if (!X.pic || T() - X.pic.at > 250) X.T.grab(video, view, T());
  X.smoke(gun, muzzle());
  if (Wp.kind !== 'hitscan') {
    const near = under(ax, ay), h = X.hit(aimDir(ax, ay), view.c), body = near && near.b, p = body ? aimPt(ax, ay, body.dist) : h.p, n = body ? aimDir(ax, ay).negate() : h.n, far = p.distanceTo(view.c);
    X.shell(gun, muzzle(), p, n, clamp(far / (gun === 'bazooka' ? 14 : 10), 0.22, 1.3), q => blast(gun, q, n, !!body), body ? (body.t.stuck = body.t.stuck || [(ax - body.x) / body.w, (ay - body.y) / body.h], body.t) : null); return;
  }
  const deg = (Wp.scope ? Wp.spread * (1 - ads) : Wp.spread * (1 - 0.7 * ads)) * 0.7, got = new Map(); let blank = null;
  for (let i = 0; i < Wp.pellets; i++) {
    const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * deg * Math.PI / 180 * fpx, sx = ax + Math.cos(a) * r, sy = ay + Math.sin(a) * r, h = under(sx, sy); stick(gun, sx, sy, h && h.b); if (!h) continue;
    if (!h.b.p) { blank = h; continue; } const o = got.get(h.b.p) || { d: 0, head: false }; o.d += GUN[gun].dmg * (h.head ? 1.5 : 1); o.head = o.head || h.head; got.set(h.b.p, o);
  }
  for (const [p, o] of got) strike(p, o.d, gun, o.head && Wp.pellets === 1, ax, ay);
  if (!got.size && blank && T() - (ret.askT || 0) > 1200) { ret.askT = T(); say(V.ready.faces || V.fail.faces ? 'WHO IS THAT? LET THE CAMERA SEE THEIR FACE' : 'STILL LOADING FACE ID', C.amber, 1300); }
}
// guns and shields of the other players, placed on the phone they're holding (or their hands when it's hidden)
function carried(now) {
  const out = []; if (!view) return out;
  for (const b of boxes) { const p = b.p; if (!p || (M.rid && (p.r !== M.rid || !p.alive))) continue;
    const h = b.t.phone && now - b.t.phoneSeen < 1200 ? b.t.phone : b.t.hand && now - b.t.handSeen < 2500 ? b.t.hand : [0, -0.18], f = b.t.facing || [0, 1], X = b.x + b.w * (0.5 + h[0]), Y = b.y + b.h * (0.5 + h[1]), F = view.f * view.k, d = clamp(b.dist, 0.8, 40);
    out.push({ id: p.id, gun: p.g || 'pistol', color: hex(p), shield: p.sh, knock: p.knock && now - p.knock < 1000 ? (now - p.knock) / 1000 : null, flash: now - (p.shot || -9e9) < 70, yaw: Math.atan2(-f[0], -f[1]), pos: [(X - W / 2) / F * d, -(Y - H / 2) / F * d, -d] }); }
  return out;
}
// ---- shots land in the real world (world.js). Directions and points are in the map's own frame, with you at its middle
const aimDir = (x, y) => new THREE.Vector3((x - W / 2) / (view.f * view.k), (H / 2 - y) / (view.f * view.k), -1).normalize().applyQuaternion(view.q), aimPt = (x, y, d) => aimDir(x, y).multiplyScalar(d).add(view.c), muzzle = () => G.muzzleFrom(H / 2 / (view.f * view.k)).applyQuaternion(view.q).add(view.c);
function stick(gun, x, y, body) {
  if (body) { const p = aimPt(x, y, body.dist), t = body.t; if (!t.stuck) t.stuck = [(x - body.x) / body.w, (y - body.y) / body.h]; X.spike(gun, muzzle(), p, aimDir(x, y).negate(), t); return; }
  const h = X.hit(aimDir(x, y), view.c); X.spike(gun, muzzle(), h.p, h.n, null, h); const a = X.flying[X.flying.length - 1].a; if (a && !a.asked && X.keep === 1) X.judge(a, h, video, view, V, T());
}
// spikes in a person ride along with them. undefined = that person is gone
function onBody(t) { if (!V.tracks.includes(t)) return undefined; const b = boxes.find(o => o.t === t); return b && t.stuck ? aimPt(b.x + b.w * t.stuck[0], b.y + b.h * t.stuck[1], b.dist) : null; }
function blast(gun, p, n, body) {
  if (!view) return; const R = gun === 'bazooka' ? 2.6 : 2.1; X.explode(p, n, gun === 'bazooka' ? 1.2 : 0.9, view, body); padRumble(1, 200); const v = p.clone().sub(view.c).applyQuaternion(view.q.clone().invert()), z = -v.z; if (z < 0.05) return; const F = view.f * view.k, x = W / 2 + v.x / z * F, y = H / 2 - v.y / z * F;
  for (const b of boxes) if (b.p) { const m = b.dist / F, dx = Math.max(0, Math.abs(x - (b.x + b.w / 2)) - b.w * 0.35) * m, dy = Math.max(0, b.y - y, y - b.y - b.h) * m, dz = Math.max(0, Math.abs(b.dist - z) - b.dist * 0.25), d = Math.hypot(dx, dy, dz); if (d < R) strike(b.p, GUN[gun].dmg * (1 - 0.7 * d / R), gun, false, b.x + b.w / 2, b.y + b.h * 0.3); }
}
const share01 = () => boxes.map(b => ({ x: b.x / W, y: b.y / H, w: b.w / W, h: b.h / H, dist: b.dist }));   // people as parts of the screen
// the map needs memory. If the page died while it was starting up, leave it off next time
const guard = { t: 0, set(v) { try { v ? localStorage.setItem('mcon-lt-map', v) : localStorage.removeItem('mcon-lt-map'); } catch (_) {} }, get() { try { return localStorage.getItem('mcon-lt-map'); } catch (_) { return null; } } };
if (guard.get()) { guard.set(''); set.map = 0; keep(); setTimeout(() => say('WORLD MAP TURNED OFF: IT WAS TOO MUCH FOR THIS PHONE', C.amber, 5000), 800); }
function mapTick(now) {
  X.keep = set.stay; X.show = set.map === 2; if (!set.map) { if (X.w) { X.stop(); guard.set(''); guard.t = 0; } return; }
  if (!X.w && !X.fail && page === 'game' && V.ready.people && (V.ready.faces || V.fail.faces) && (V.ready.hands || V.fail.hands)) { guard.set('1'); X.start(); }
  if (X.ready && !guard.t && X.stats.n > 0) guard.t = now; if (guard.t > 0 && now - guard.t > 8000) { guard.set(''); guard.t = -1; } if (X.fail && guard.t >= 0) { guard.set(''); guard.t = -1; }
}
const lensText = v => v + 'X' + (cam.kind === 'back' && v < (cam.hw ? cam.min : 1) - 0.01 ? ' N/A' : ''), setLens = d => { set.view = clamp(set.view + d, 0, LENS.length - 1); keep(); lensName = T() + 1300; sfx.tick(); };
function swapGun(d) { G.cycle(d); sfxName = T() + 1300; sendState(); }
let sfxName = 0, lensName = 0, lastShot = 0, wantShield = false;
const accent = () => G.setAccent(COLORS[set.color][1]);

// ======================= Controller =======================
let noB = false, pad = null, prev = [], navDir = '', navHold = 0; const trig = {};
function getPad() { let l = []; try { l = (navigator.getGamepads && navigator.getGamepads()) || []; } catch (_) {} for (const p of l) if (p && p.connected !== false) return p; return null; }
// real analog value; each trigger learns where it rests (same as the aim trainer)
function trigger(p, i) {
  const b = p.buttons[i]; if (!b) return 0; const st = trig[i] || (trig[i] = { analog: false, rest: 1 }); let v = typeof b.value === 'number' ? b.value : 0;
  if (v > 0.001 && v < 0.999) st.analog = true; if (!st.analog && b.pressed) v = 1; if (v < st.rest) st.rest = v; const r = Math.min(st.rest, 0.5), n = clamp((v - r) / (1 - r), 0, 1), dz = 0.06 + (i === 6 ? set.ltdz : set.rtdz) / 100; return n <= dz ? 0 : (n - dz) / (1 - dz);
}
function padRumble(k, ms) { try { const v = pad && pad.vibrationActuator; if (v && v.playEffect) v.playEffect('dual-rumble', { duration: ms, strongMagnitude: k, weakMagnitude: k }).catch(() => {}); } catch (_) {} }
function padTick(dt) {
  const had = pad; pad = getPad(); if (pad && !had) { touch.fire = touch.aim = touch.shield = false; held.clear(); prev = Array(20).fill(true); if (page !== 'title') say('CONTROLLER CONNECTED', C.lime, 1500); }
  let rt = touch.fire ? 1 : 0, lt = touch.aim ? 1 : 0, sh = touch.shield;
  if (pad) {
    const b = pad.buttons.map(x => !!(x && (x.pressed || x.value > 0.5))), edge = i => b[i] && !prev[i]; rt = Math.max(rt, trigger(pad, 7)); lt = Math.max(lt, trigger(pad, 6));
    const ax = pad.axes[0] || 0, ay = pad.axes[1] || 0;
    if (menuOpen) {
      const dir = b[12] || ay < -0.6 ? 'up' : b[13] || ay > 0.6 ? 'down' : b[14] || ax < -0.6 ? 'left' : b[15] || ax > 0.6 ? 'right' : '';
      if (!dir) { navDir = ''; navHold = 0; } else if (dir !== navDir) { navDir = dir; navHold = 0.38; nav(dir); } else if ((navHold -= dt) <= 0) { navHold = 0.09; nav(dir); }
      if (edge(0)) pick(); else if (edge(1)) back(); else if (edge(2) && page === 'name') typeKey('DEL'); else if (edge(9)) start();
    } else {
      if (edge(9)) start(); if (edge(4)) swapGun(-1); if (edge(5)) swapGun(1); if (edge(2)) G.reload();
      if (page === 'scan' && edge(1)) scanSkip(); else if (page === 'game' && b[1] && !noB) sh = true;
      if (G.current() === 'sniper' && (edge(12) || edge(13))) { set.sniper = clamp(set.sniper + (edge(12) ? 1 : -1), 0, SNIPER.length - 1); keep(); sfx.tick(); }
      if (page === 'game' && (edge(14) || edge(15))) setLens(edge(15) ? 1 : -1);
    }
    if (!b[1]) noB = false; else if (menuOpen || page !== 'game') noB = true;   // the B that closed a menu must be let go first
    prev = b;
  }
  wantShield = sh;
  trigHeld = trigHeld ? rt > 0.12 : rt >= 0.25; wantFire = trigHeld; wantAim = clamp(lt * 1.15, 0, 1);
}
function start() { if (page === 'name') { nameDone(); return; } if (page !== 'game') { if (menuOpen) pick(); return; } menuOpen ? back() : openMenu(); }

// ======================= Menus (the aim trainer's pixel menu) =======================
const step = (o, k, d, a, b, n) => { o[k] = clamp(o[k] + d * n, a, b); }, cyc = (list, v, d) => list[(list.indexOf(v) + d + list.length) % list.length];
const setCfg = (k, list) => d => { cfg = { ...cfg, [k]: cyc(list, cfg[k], d), ts: Date.now() }; sendState(); };
let sub = '';   // '', settings, invite, help
const btn = (label, act, primary) => ({ type: 'button', label, act, primary }), choice = (label, get, st) => ({ type: 'choice', label, get, step: st }), slider = (label, k, min, max, stp, fin) => ({ type: 'slider', label, min, max, stp, get: () => set[k], fmt: v => v + '%', set: v => { set[k] = v; keep(); if (fin) fin(); } });
function menu() {
  if (sub === 'settings') return { title: 'SETTINGS', items: [
    slider('GYRO AIM', 'gyro', 0, 100, 5), slider('VOLUME', 'vol', 0, 100, 5, () => G.setVolume(set.vol / 100)),
    choice('SNIPER ZOOM', () => SNIPER[set.sniper] + 'X', d => { set.sniper = (set.sniper + d + SNIPER.length) % SNIPER.length; keep(); }),
    choice('NORMAL LENS', () => lensText(LENS[set.view]), d => { set.view = (set.view + d + LENS.length) % LENS.length; keep(); }), choice('ZOOM LENS', () => set.zoom ? lensText(ZOOMS[set.zoom]) : 'AUTO', d => { set.zoom = (set.zoom + d + ZOOMS.length) % ZOOMS.length; keep(); }),
    choice('WORLD MAP', () => X.fail ? 'FAILED' : ['OFF', 'ON', 'SHOW IT'][set.map], d => { set.map = (set.map + d + 3) % 3; keep(); }),
    choice('BULLETS STAY', () => ['NEVER', 'ON THINGS', 'ALWAYS'][set.stay], d => { set.stay = (set.stay + d + 3) % 3; keep(); }),
    choice('GRAPHICS', () => ['AUTO', 'FAST', 'BEST'][set.gfx], d => { set.gfx = (set.gfx + d + 3) % 3; keep(); quality(true); }),
    slider('LT DEAD ZONE', 'ltdz', 0, 40, 5), slider('RT DEAD ZONE', 'rtdz', 0, 40, 5),
    choice('1V1 ASSIST', () => set.duel ? 'ON' : 'OFF', () => { set.duel = set.duel ? 0 : 1; V.duel = !!set.duel; keep(); }),
    choice('PLAYER BOXES', () => set.boxes ? 'ON' : 'OFF', () => { set.boxes = set.boxes ? 0 : 1; keep(); }),
    btn('BACK', back)] };
  if (sub === 'help') return { title: 'HOW TO PLAY', items: [btn('GOT IT', back, true)], text: !pad ? ['FIRE BUTTON     SHOOT', 'ZOOM BUTTON     HOLD TO ZOOM', 'SHIELD BUTTON   HOLD TO BLOCK', '< AND >         CHANGE GUN', 'TURN THE PHONE  AIM', '', 'CONNECT AN MCON AND THE BUTTONS', 'ON THE SCREEN GO AWAY.', '', 'EVERYONE SCANS THEIR FACE TO', 'JOIN, SO IT KNOWS WHO IS WHO.'] : ['RIGHT TRIGGER   SHOOT', 'LEFT TRIGGER    ZOOM', 'L1 / R1         CHANGE GUN', 'HOLD B          RIOT SHIELD', 'X               RELOAD', 'D-PAD UP/DOWN   SNIPER ZOOM',
    'D-PAD SIDES     CHANGE LENS', 'MENU BUTTON     THIS MENU', '', 'EVERYONE SCANS THEIR FACE TO', 'JOIN, SO THE CAMERA KNOWS WHO', 'YOU ARE SHOOTING AT.'] };
  if (sub === 'invite') return { title: 'INVITE FRIENDS', qr: true, items: [btn('SEND THE LINK', share, true), btn('COPY LINK', copy), btn('BACK', back)] };
  if (page === 'title') return { title: 'MCON LASER TAG', desc: room ? 'YOU ARE INVITED TO A GAME' : 'LIVE LASER TAG · 2 TO 10 PLAYERS', items: [
    btn(room ? 'JOIN THE GAME' : 'NEW GAME', () => withTap(goScan), true), choice('NAME', () => set.name, () => editName()), choice('COLOR', () => COLORS[set.color][0], d => { set.color = (set.color + d + COLORS.length) % COLORS.length; keep(); accent(); }),
    btn('SETTINGS', () => go('settings')), btn('HOW TO PLAY', () => go('help'))].concat(room ? [btn('START A DIFFERENT GAME', () => { room = ''; history.replaceState(null, '', location.pathname); sel = 0; })] : []) };
  if (M.phase === 'over') return { title: M.winner === me.id ? 'YOU WIN!' : M.winner && players.get(M.winner) ? players.get(M.winner).n + ' WINS' : 'DRAW', items: [btn('REMATCH', startMatch, true), btn('BACK TO LOBBY', toLobby), btn('INVITE FRIENDS', () => go('invite')), btn('LEAVE GAME', leave)], roster: true };
  if (inMatch()) return { title: 'PAUSED', desc: 'YOU CAN STILL BE HIT!', items: [btn('RESUME', closeMenu, true), btn('INVITE FRIENDS', () => go('invite')), btn('SETTINGS', () => go('settings')), btn('QUIT TO LOBBY', () => { me.lv = 0; sendState(); toLobby(); }), btn('LEAVE GAME', leave)], roster: true };
  const run = others().some(p => p.ph === 'play' && p.r && p.mc);
  return { title: 'LOBBY', desc: linkUp ? (players.size ? '' : 'SEND THE LINK TO YOUR FRIENDS') : 'CONNECTING...', items: [run ? btn('JOIN THE MATCH', joinLate, true) : btn('START MATCH', startMatch, true), btn('INVITE FRIENDS', () => go('invite')),
    choice('LIVES', () => cfg.lives, setCfg('lives', [1, 2, 3, 5, 10])), choice('RESPAWN', () => cfg.resp + ' SEC', setCfg('resp', [3, 5, 10])), choice('DAMAGE', () => cfg.dmg === 1 ? 'NORMAL' : cfg.dmg < 1 ? 'LOW' : 'HIGH', setCfg('dmg', [0.5, 1, 2])),
    btn('TEST YOUR AIM', closeMenu), btn('SCAN MY FACE AGAIN', () => withTap(goScan)), btn('SETTINGS', () => go('settings')), btn('HOW TO PLAY', () => go('help')), btn('LEAVE GAME', leave)], roster: true };
}
function go(s) { sub = s; sel = 0; win = 0; }
function openMenu() { menuOpen = true; sub = ''; sel = 0; win = 0; trigHeld = false; }
function closeMenu() { menuOpen = false; sub = ''; }
function back() { sfx.tick(); if (page === 'name') { nameDone(); return; } if (tapFor) { tapFor = null; return; } if (sub) { go(''); return; } if (page === 'game' && M.phase !== 'over') closeMenu(); }
function nav(d) {
  if (tapFor) return; if (page === 'name') { const n = KEYS.length, i = sel; sel = d === 'left' ? (i + n - 1) % n : d === 'right' ? (i + 1) % n : d === 'up' ? (i - KCOL + n) % n : (i + KCOL) % n; sfx.tick(); return; }
  const it = menu().items; if (d === 'up') sel = (sel + it.length - 1) % it.length; else if (d === 'down') sel = (sel + 1) % it.length;
  else { const q = it[sel], k = d === 'right' ? 1 : -1; if (q.type === 'choice') q.step(k); else if (q.type === 'slider') q.set(clamp(q.get() + k * q.stp, q.min, q.max)); else return; } sfx.tick();
}
function pick() { if (tapFor) return; if (page === 'name') { typeKey(KEYS[sel]); return; } const q = menu().items[sel]; if (!q) return; sfx.tick(); if (q.type === 'button') q.act(); else if (q.type === 'choice') q.step(1); }
function leave() { if (page !== 'title') net.send({ t: 'bye' }); setTimeout(() => { if (page === 'title') net.leave(); }, 400); stopCam(); players.clear(); Object.assign(M, { rid: '', phase: 'lobby' }); room = ''; ses.room = ''; keepSes(); history.replaceState(null, '', location.pathname); page = 'title'; openMenu(); }

// name entry that works with a controller or a finger
const KEYS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789', '-', 'SPC', 'DEL', 'OK'], KCOL = 10; let nameBuf = '';
function editName() { page = 'name'; nameBuf = /^PLAYER \d\d$/.test(set.name) ? '' : set.name; sel = 0; }
function typeKey(k) { sfx.tick(); if (k === 'OK') nameDone(); else if (k === 'DEL') nameBuf = nameBuf.slice(0, -1); else if (nameBuf.length < 10) nameBuf += k === 'SPC' ? ' ' : k; }
function nameDone() { const n = nameBuf.trim(); if (n) { set.name = n; keep(); } page = 'title'; sel = 1; }

// ---- things a phone only allows from a finger on the screen (camera, motion, sharing)
function withTap(fn) { if (unlocked) fn(); else if (inTap) unlock().then(fn); else tapFor = { t: ['TAP THE SCREEN ONCE', 'TO TURN ON THE CAMERA AND GYRO'], fn: () => unlock().then(fn) }; }
let inTap = false;
async function unlock() { G.audio(); G.setVolume(set.vol / 100); const ok = await askMotion(); unlocked = true; if (!ok) say('GYRO IS OFF. RELOAD TO ALLOW MOTION', C.amber, 4000); lock(); }
let wl = null; async function lock() { try { if (navigator.wakeLock && document.visibilityState === 'visible') wl = await navigator.wakeLock.request('screen'); } catch (_) {} }
document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') { try { G.actx && G.actx.suspend(); } catch (_) {} return; } if (unlocked) { G.audio(); lock(); } net.wake(); if (page === 'game' && (!cam.track || cam.track.readyState === 'ended' || cam.track.muted)) backCam(); else if (cam.track) video.play().catch(() => {}); });
async function share() {
  if (!inTap) { tapFor = { t: ['TAP THE SCREEN', 'TO SEND THE LINK'], fn: share }; return; }
  if (!navigator.share) return copy();
  try { await navigator.share({ title: 'MCON Laser Tag', text: 'Play laser tag with me!', url: link() }); } catch (e) { if (e && e.name !== 'AbortError') copy(); }
}
async function copy() { if (!inTap) { tapFor = { t: ['TAP THE SCREEN', 'TO COPY THE LINK'], fn: copy }; return; } try { await navigator.clipboard.writeText(link()); say('LINK COPIED', C.lime); } catch (_) { say('COULD NOT COPY. USE THE QR CODE', C.amber); } }

// ======================= Face scan (front camera) =======================
const scan = { on: false, front: [], sides: [], col: null, t0: 0, step: 0, stepT: 0, box: null, msg: '', last: 0, err: '' };
async function goScan() {
  page = 'scan'; menuOpen = false; V.start(); if (!net.key) enterRoom();
  Object.assign(scan, { on: true, front: [], sides: [], col: null, step: 0, box: null, err: '' });
  if (ses.face && ses.quick) { ses.quick = false; return toGame(); }
  try { await openCam('front'); scan.stepT = T(); } catch (e) { scan.err = e && e.name === 'NotAllowedError' ? 'THE CAMERA IS BLOCKED. ALLOW IT IN SETTINGS, THEN RELOAD' : 'NO CAMERA FOUND'; }
}
function scanSkip() { if (scan.err) { leave(); return; } if (!scan.front.length) { ses.face = null; ses.col = null; } scanDone(); }
async function scanTick(now) {
  if (!scan.on || scan.busy || cam.kind !== 'front' || now - scan.last < 30) return;
  if (V.fail.faces) { say('FACE ID IS NOT AVAILABLE ON THIS PHONE', C.amber, 4000); scanSkip(); return; }
  if (!V.ready.faces) { scan.stepT = now; return; }
  scan.busy = true; scan.last = now; let r = null; try { r = await V.selfie(video); } catch (_) {} scan.busy = false; if (!scan.on) return;
  scan.box = r ? r.box : null;
  // one quick look: three good frames in a row and you're in. The shirt is a bonus if it happens to be in the picture
  if (r && r.px > 34 && Math.abs(r.turn) < (now - scan.stepT > 1500 ? 0.6 : 0.4)) { if (r.col) scan.col = scan.col ? scan.col.map((v, i) => v + (r.col[i] - v) * 0.4) : r.col; scan.front.push(r.desc); sfx.tick(); if (scan.front.length >= 3) scanDone(); }
}
function scanDone() {
  scan.on = false; scan.side = 0;
  if (scan.front.length) { const avg = new Float32Array(128); for (const d of scan.front) for (let i = 0; i < 128; i++) avg[i] += d[i] / scan.front.length; ses.face = [avg, ...scan.sides].map(packFace); ses.col = scan.col ? packCol(scan.col) : null; }
  me.pv = Date.now() % 1e9; toGame();
}
async function toGame() { page = 'game'; keepSes(); sendState(); sendProfile(); sfx.spawn(); if (M.rid && M.phase === 'play') closeMenu(); else openMenu(); await backCam(); }
async function backCam() { V.reset(); X.clear(); try { if (await openCam('back', LENS[set.view])) lensName = T() + 2500; } catch (_) { say('THE BACK CAMERA DID NOT START. RELOAD TO TRY AGAIN', C.pink, 6000); } }

// ======================= Drawing (one pixel canvas, same grid and glow as the aim trainer) =======================
const off = document.createElement('canvas'), c = off.getContext('2d'), lightCv = document.createElement('canvas'), L = lightCv.getContext('2d');
const gs = [2, 4, 8].map(d => { const cv = document.createElement('canvas'); return { d, cv, c: cv.getContext('2d') }; }), UI = { W: 0, H: 0, k: 1, rows: [], zones: [] };
setUi(c);
const glow = (col, x, y, w, h) => { c.fillStyle = col; c.fillRect(x, y, w, h); L.fillStyle = col; L.fillRect(x, y, w, h); };
const noGlow = fn => { const g = setGlow(null); fn(); setGlow(g); };
function fit() {
  const w = innerWidth, h = innerHeight, dpr = Math.max(1, devicePixelRatio || 1), P = Math.max(1, Math.round(Math.min(w, h) * dpr / 200)), uw = Math.ceil(w * dpr / P), uh = Math.ceil(h * dpr / P);
  if (w !== W || h !== H) { W = w; H = h; G.sizeGuns(w, h); }
  if (UI.W !== uw || UI.H !== uh) { uiCv.width = off.width = lightCv.width = uw; uiCv.height = off.height = lightCv.height = uh; for (const g of gs) { g.cv.width = Math.ceil(uw / g.d); g.cv.height = Math.ceil(uh / g.d); } uiCv.style.width = uw * P / dpr + 'px'; uiCv.style.height = uh * P / dpr + 'px'; }
  UI.W = uw; UI.H = uh; UI.k = dpr / P;
}
function pill(t, cx, cy, style, ring) { t = pxTrunc(String(t).toUpperCase(), style, UI.W - 24, 1); const w = pxMeasure(t, style) + 14, x = Math.round(cx - w / 2), y = Math.round(cy - 7.5); pxRR(c, x - 1, y - 1, w + 2, 17, 8, ring); pxRR(c, x, y, w, 15, 7, 'rgba(0,0,0,.88)'); pxText(c, t, Math.round(cx), y + 7.5, 1, style, '#fff', 'center'); }
function hearts(x, y, n, max, col, right) { for (let i = 0; i < Math.min(max, 10); i++) { const q = right ? x - (i + 1) * 5 : x + i * 5; c.fillStyle = i < n ? col : 'rgba(255,255,255,.22)'; c.fillRect(q, y, 4, 4); } }
function bar(x, y, w, h, v, back) { pxRR(c, x - 1, y - 1, w + 2, h + 2, 2, 'rgba(0,0,0,.85)'); c.fillStyle = back || '#3A3A3D'; c.fillRect(x, y, w, h); glow(v > 0.5 ? C.lime : v > 0.25 ? C.amber : C.pink, x, y, Math.round(w * clamp(v, 0, 1)), h); }

function drawPanel(m) {
  const items = m.items, wide = UI.W > 330; sel = Math.min(sel, items.length - 1);
  const RW = m.roster ? 150 : 0, avail = UI.W - 8, side = m.roster && wide, PW = Math.min(avail - (side ? RW + 6 : 0), 250), pd = 8;
  let rowH = 15, gap = 3, more = 0, n = items.length; const extra = (m.text ? m.text.length * 10 + 4 : 0) + (m.qr && !wide ? 150 : 0), room4 = UI.H - 4 - (m.roster && !wide ? Math.min(120, 24 + (players.size + 1) * 11) : 0);
  const need = () => pd + 10 + (m.desc ? 11 : 0) + 5 + extra + n * (rowH + gap) + more + 12 + pd;
  if (need() > room4) { rowH = 13; gap = 2; } if (need() > room4) { rowH = 12; gap = 1; }
  if (need() > room4) { more = 18; n = 0; n = Math.max(3, Math.floor((room4 - need()) / (rowH + gap))); }
  if (win > sel) win = sel; if (sel >= win + n) win = sel - n + 1; win = clamp(win, 0, Math.max(0, items.length - n));
  const PH = Math.max(need(), m.qr && wide ? 150 : 0), tot = PW + (side ? RW + 6 : 0), qrSide = m.qr && wide ? 140 : 0, px = Math.round((UI.W - tot - qrSide) / 2), py = Math.max(2, Math.round((room4 + 4 - PH) / 2));
  pxRR(c, px + 2, py + 3, PW, PH, 10, 'rgba(0,0,0,.6)'); pxRR(c, px, py, PW, PH, 10, C.panel);
  let y = py + pd + 4; pxText(c, pxTrunc(m.title, 'wide', PW - 18, 1), px + pd + 1, y, 1, 'wide', '#fff');
  if (m.desc) { y += 11; pxText(c, pxTrunc(m.desc, 'mono', PW - pd * 2 - 2, 1), px + pd + 1, y, 1, 'mono', C.faint); } y += 9;
  if (m.text) { for (const t of m.text) { pxText(c, t, px + pd + 1, y + 4, 1, 'mono', C.faint); y += 10; } y += 4; }
  if (m.qr) { if (wide) drawQR(px + PW + 6, Math.round((UI.H - 134) / 2), 134); else { drawQR(px + (PW - 144) / 2, y, 144); y += 150; } }
  const moreT = (t, yy) => pxText(c, t, px + PW / 2, yy, 1, 'mono', C.faint, 'center');
  if (more) { if (win > 0) moreT('- ' + win + ' MORE ABOVE -', y + 3); y += 9; }
  items.forEach((it, i) => {
    if (i < win || i >= win + n) return; const rx = px + pd, rw = PW - pd * 2, ry = Math.round(y), f = i === sel, prim = it.primary;
    if (f) { pxRR(c, rx - 1, ry - 1, rw + 2, rowH + 2, 6, '#fff'); pxRR(L, rx - 1, ry - 1, rw + 2, rowH + 2, 6, prim ? C.pink : '#fff'); pxRR(L, rx + 1, ry + 1, rw - 2, rowH - 2, 4, '#000'); } else if (prim) pxRR(c, rx + 1, ry + 1, rw, rowH, 5, C.pinkD);
    pxRR(c, rx, ry, rw, rowH, 5, prim ? C.pink : '#000'); const cy = ry + rowH / 2, row = { x: rx, y: ry, w: rw, h: rowH, i, it };
    if (it.type === 'button') { const dr = () => pxText(c, it.label, rx + rw / 2, cy, 1, 'bold', '#fff', 'center'); prim ? noGlow(dr) : dr(); }
    else if (it.type === 'choice') {
      const b2 = rx + rw - 14, b1 = rx + rw - 90; pxText(c, pxTrunc(it.label, 'mono', rw - 104, 1), rx + 7, cy, 1, 'mono', '#fff');
      for (const [bx, d] of [[b1, -1], [b2, 1]]) { pxRR(c, bx, ry + 2, 11, rowH - 4, 3, '#fff'); const ax = bx + 5, ay = Math.round(cy) - 1; c.fillStyle = '#000'; for (let k = -2; k <= 2; k++) c.fillRect(ax + d * (2 - Math.abs(k)) - (d > 0 ? 1 : 0), ay + k, 2, 1); }
      pxText(c, pxTrunc(String(it.get()), 'mono', b2 - b1 - 14, 1), Math.round((b1 + 11 + b2) / 2), cy, 1, 'mono', it.label === 'COLOR' ? COLORS[set.color][1] : '#fff', 'center'); row.split = b1 + 14;
    } else {
      pxText(c, it.label, rx + 7, cy, 1, 'mono', '#fff'); const v = it.get(), a = rx + 88, z = rx + rw - 44, t = (v - it.min) / (it.max - it.min), ty = Math.round(cy), th = Math.round(a + (z - a) * t);
      c.fillStyle = '#4a4a4f'; c.fillRect(a, ty - 1, z - a, 2); glow('#fff', a, ty - 1, Math.round((z - a) * t), 2); c.fillStyle = '#000'; c.fillRect(th - 3, ty - 5, 7, 10); glow('#fff', th - 2, ty - 4, 5, 8);
      pxRR(c, rx + rw - 39, ry + 2, 36, rowH - 4, 3, C.chip); pxText(c, it.fmt(v), rx + rw - 21, cy, 1, 'mono', '#fff', 'center'); row.track = [a, z];
    }
    UI.rows.push(row); y += rowH + gap;
  });
  if (more && win + n < items.length) moreT('- ' + (items.length - win - n) + ' MORE BELOW -', y + 3);
  pxText(c, pad ? 'A SELECT  B BACK  ◀ ▶ CHANGE' : 'TAP TO CHOOSE', px + PW / 2, py + PH - pd - 3, 1, 'mono', C.faint, 'center');
  if (m.roster) side ? drawRoster(px + PW + 6, py, RW, PH) : drawRoster(px, py + PH + 4, PW, UI.H - py - PH - 8);
}
function drawRoster(x, y, w, h) {
  const list = [{ n: set.name, c: set.color, k: me.k, d: me.d, lv: me.lv, r: M.rid, rd: true, me: true, id: me.id }, ...others()], game = !!M.rid; if (game) list.sort((a, b) => (b.id === M.winner) - (a.id === M.winner) || b.lv - a.lv || b.k - a.k);
  pxRR(c, x + 2, y + 3, w, h, 10, 'rgba(0,0,0,.6)'); pxRR(c, x, y, w, h, 10, C.panel); pxText(c, 'PLAYERS ' + list.length + '/' + MAX_PLAYERS, x + 9, y + 12, 1, 'bold', '#fff'); if (game) pxText(c, 'TAGS', x + w - 8, y + 12, 1, 'mono', C.faint, 'right');
  const rh = Math.min(14, Math.floor((h - 26) / list.length)); list.forEach((p, i) => { const cy = y + 26 + i * rh; if (cy > y + h - 4) return; glow(COLORS[p.c][1], x + 9, Math.round(cy) - 3, 5, 5); pxText(c, pxTrunc(p.n + (p.me ? ' (YOU)' : ''), 'mono', w - 62, 1), x + 19, cy, 1, 'mono', '#fff'); const st = game ? (p.r === M.rid ? String(p.k) : '-') : p.me ? (linkUp ? 'READY' : '...') : T() - p.last > 6000 ? 'AWAY' : p.rd ? 'READY' : 'SCAN'; pxText(c, st, x + w - 8, cy, 1, 'mono', st === 'READY' ? C.lime : C.faint, 'right'); });
}
let qr = null, qrFor = '';
function drawQR(x, y, s) {
  const u = link(); if (qrFor !== u) { qr = window.qrcode(0, 'M'); qr.addData(u); qr.make(); qrFor = u; } const n = qr.getModuleCount(), b = Math.floor(s / (n + 6)), w = b * n; x = Math.round(x + (s - w) / 2); y = Math.round(y + (s - w) / 2);
  c.fillStyle = '#fff'; c.fillRect(x - b * 3, y - b * 3, w + b * 6, w + b * 6); c.fillStyle = '#000'; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (qr.isDark(i, j)) c.fillRect(x + j * b, y + i * b, b, b);
}
function drawKeys() {
  const cw = Math.min(22, Math.floor((UI.W - 28) / KCOL)), w = cw * KCOL + 16, h = 128, x = Math.round((UI.W - w) / 2), y = Math.round((UI.H - h) / 2); pxRR(c, x + 2, y + 3, w, h, 10, 'rgba(0,0,0,.6)'); pxRR(c, x, y, w, h, 10, C.panel);
  pxText(c, 'YOUR NAME', x + 9, y + 12, 1, 'wide', '#fff'); pxRR(c, x + 8, y + 22, w - 16, 17, 5, '#000'); pxText(c, nameBuf + (T() % 900 < 450 ? '_' : ' '), x + 15, y + 30.5, 1, 'bold', COLORS[set.color][1]);
  KEYS.forEach((k, i) => { const kx = x + 8 + (i % KCOL) * cw, ky = y + 45 + Math.floor(i / KCOL) * 17, f = i === sel; if (f) { pxRR(c, kx, ky, cw - 1, 16, 4, '#fff'); pxRR(L, kx, ky, cw - 1, 16, 4, '#fff'); } pxRR(c, kx + 1, ky + 1, cw - 3, 14, 3, k === 'OK' ? C.pink : '#000'); pxText(c, k, kx + (cw - 1) / 2, ky + 8, 1, 'mono', '#fff', 'center'); UI.rows.push({ x: kx, y: ky, w: cw, h: 17, i, key: k }); });
  pxText(c, pad ? 'A TYPE  X DELETE  B DONE' : 'TAP THE LETTERS, THEN OK', x + w / 2, y + h - 8, 1, 'mono', C.faint, 'center');
}
function drawScan() {
  const cx = UI.W / 2, cy = Math.round(UI.H * 0.525), R = Math.round(Math.min(UI.W, UI.H) * 0.255), done = scan.front.length / 3;
  for (let i = 0; i < 60; i++) { const a = -Math.PI / 2 + i / 60 * Math.PI * 2, x = Math.round(cx + Math.cos(a) * R), y = Math.round(cy + Math.sin(a) * R * 1.12), on = i / 60 < done; if (on) glow(C.lime, x - 1, y - 1, 3, 3); else { c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(x - 1, y - 1, 2, 2); } }
  const loading = !V.ready.faces && !V.fail.faces; let a = 'LOOK AT THE CAMERA', b = scan.box ? 'HOLD STILL' : 'PUT YOUR FACE IN THE RING';
  if (scan.err) { a = 'CAMERA PROBLEM'; b = scan.err; } else if (loading) { a = 'LOADING FACE ID' + '.'.repeat(1 + Math.floor(T() / 400) % 3); b = 'THE FIRST TIME TAKES A LITTLE LONGER'; }
  pill(a, cx, 14, 'bold', '#fff'); if (b) pill(b, cx, 33, 'mono', C.cyan);
  pxText(c, 'YOUR FACE BECOMES A CODE. ONLY PLAYERS IN THIS GAME GET IT', cx, UI.H - 30, 1, 'mono', '#fff', 'center'); zone('skip', cx - 45, UI.H - 22, 90, 17, () => scanSkip()); pill((pad ? 'B  ' : '') + (scan.err ? 'GO BACK' : 'SKIP SCAN'), cx, UI.H - 13, 'mono', C.faint);
}
const zone = (id, x, y, w, h, tap, hold) => UI.zones.push({ id, x, y, w, h, tap, hold });

function drawWorld(now, dt) {
  const k = UI.k;
  if (set.boxes || M.phase !== 'lobby') for (const b of boxes) {
    const p = b.p, x = Math.round(b.x * k), y = Math.round(b.y * k), w = Math.round(b.w * k), h = Math.round(b.h * k), col = p ? hex(p) : 'rgba(255,255,255,.45)', dead = p && M.rid && (p.r !== M.rid || !p.alive);
    if (set.boxes) { const l = clamp(Math.round(w * 0.18), 3, 10); c.globalAlpha = dead ? 0.35 : 0.85; c.fillStyle = col; for (const [ax, ay, sx, sy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]]) { c.fillRect(sx > 0 ? ax : ax - l, ay, l, 1); c.fillRect(ax - (sx < 0 ? 1 : 0), sy > 0 ? ay : ay - l, 1, l); } c.globalAlpha = 1; }
    const cx = Math.round(clamp(x + w / 2, 34, UI.W - 34)), ty = clamp(y - 14, 12, UI.H - 30);
    if (!p) { pxTextOutlined(c, '?', cx, ty + 6, 1, 'bold', '#fff', '#000'); continue; }
    const bw = clamp(Math.round(w * 0.9), 34, 64); p.flash = Math.max(0, (p.flash || 0) - dt * 4);
    pxTextOutlined(c, p.n, cx, ty - 4, 1, 'bold', dead ? C.faint : p.flash > 0.4 ? '#fff' : col, '#000');
    if (dead) pxTextOutlined(c, p.r !== M.rid ? 'NOT PLAYING' : p.lv > 0 ? 'DOWN' : 'OUT', cx, ty + 6, 1, 'mono', C.pink, '#000');
    else { bar(cx - (bw >> 1), ty + 2, bw, 5, p.hp / FULL_HP); if (M.rid) { const n = Math.min(M.cfg.lives, 10); hearts(Math.round(cx - n * 2.5), ty + 9, p.lv, n, col); } }
  }
  for (let i = marks.length - 1; i >= 0; i--) { const m = marks[i]; m.life -= dt; if (m.life <= 0) { marks.splice(i, 1); continue; } c.globalAlpha = Math.min(1, m.life / 0.35); pxTextOutlined(c, m.t, Math.round(m.x * k + 16), Math.round(m.y * k - 14 - (1 - m.life) * 18), 1, 'wide', m.c, '#000', 'rgba(0,0,0,.5)'); c.globalAlpha = 1; }
}
function drawCross() {
  const x = Math.round((W / 2 + ret.x) * UI.k), y = Math.round((H / 2 + ret.y) * UI.k), scoped = G.WEAPONS[G.current()].scope && ads > 0.85, hit = ret.hit > 0;
  if (scoped) {
    const R = Math.round(Math.min(UI.W, UI.H) * 0.46), cx = UI.W >> 1, cy = UI.H >> 1; c.fillStyle = 'rgba(0,0,0,.95)'; for (let j = 0; j < UI.H; j++) { const d = j - cy, q = Math.abs(d) < R ? Math.round(Math.sqrt(R * R - d * d)) : 0; c.fillRect(0, j, cx - q, 1); c.fillRect(cx + q, j, UI.W - cx - q, 1); }
    c.fillStyle = 'rgba(0,0,0,.85)'; c.fillRect(cx - R, y, x - 5 - cx + R, 1); c.fillRect(x + 6, y, cx + R - x - 6, 1); c.fillRect(x, cy - R, 1, y - 5 - cy + R); c.fillRect(x, y + 6, 1, cy + R - y - 6); for (let i = 1; i < 5; i++) { c.fillRect(x - 2, y + 6 + i * 9, 5, 1); }
    glow(hit ? '#fff' : C.pink, x - 1, y - 1, 3, 3); const z = cam.zoom * cam.dz; pxText(c, Math.abs(z).toFixed(1) + 'X' + (cam.hw && cam.dz < 1.01 ? ' LENS' : ' DIGITAL'), cx, cy + R - 14, 1, 'mono', '#fff', 'center'); return;
  }
  const col = hit ? C.pink : '#fff'; if (ads > 0.7) glow(C.pink, x - 1, y - 1, 2, 2);
  const g = Math.round(3 * (1 - ads * 0.4) + ret.kick * 0.12); glow(col, x - g - 3, y, 4, 1); glow(col, x + g, y, 4, 1); glow(col, x, y - g - 3, 1, 4); glow(col, x, y + g, 1, 4); if (ads <= 0.7) glow(col, x, y, 1, 1);
}
function drawHud(now) {
  const ix = Math.round(UI.W * 0.035) + 4, iy = Math.round(UI.H * 0.025) + 3, bw = 84, y = UI.H - iy - 26; UI.menuBtn = [ix, iy];
  pxRR(c, ix, iy, 17, 17, 5, 'rgba(0,0,0,.72)'); for (let i = -1; i <= 1; i++) glow('#fff', ix + 5, iy + 8 + i * 3, 7, 1); zone('menu', 0, 0, ix + 28, iy + 28, () => openMenu());
  if (M.rid) {
    pxRR(c, ix, y, bw + 38, 26, 5, 'rgba(0,0,0,.78)'); pxText(c, String(me.hp), ix + 6, y + 13, 2, 'bold', me.hp > 50 ? '#fff' : me.hp > 25 ? C.amber : C.pink); bar(ix + 50, y + 6, bw - 18, 7, me.hp / FULL_HP); hearts(ix + 50, y + 17, me.lv, Math.min(10, M.cfg.lives), COLORS[set.color][1]);
    const fill = shieldFill(now); pxRR(c, ix, y - 14, bw + 38, 12, 4, 'rgba(0,0,0,.78)'); pxText(c, 'SHIELD', ix + 6, y - 8, 1, 'mono', fill >= 1 ? C.cyan : C.faint); c.fillStyle = '#3A3A3D'; c.fillRect(ix + 50, y - 10, bw - 18, 4); glow(fill >= 1 ? C.cyan : C.pink, ix + 50, y - 10, Math.round((bw - 18) * fill), 4);
    const f = foes().filter(p => p.lv > 0).length; const st = f + ' LEFT  ' + me.k + (me.k === 1 ? ' TAG' : ' TAGS'); pxRR(c, ix + 21, iy + 1, pxMeasure(st, 'mono') + 12, 15, 5, 'rgba(0,0,0,.72)'); pxText(c, st, ix + 27, iy + 9, 1, 'mono', '#fff');
  } else pill('PRACTICE  ·  ' + (pad ? 'MENU BUTTON' : 'TAP THE MENU') + ' FOR LOBBY', UI.W / 2, iy + 8, 'mono', C.cyan);
  feed.filter(f => now < f.until).forEach((f, i) => pxTextOutlined(c, f.t, UI.W - ix - Math.round(pxMeasure(f.t, 'mono') / 2) - 2, iy + 8 + i * 11, 1, 'mono', f.c, '#000'));
  if (now < lensName) pill(lensText(LENS[set.view]) + ' LENS', UI.W / 2, UI.H * 0.84, 'wide', '#fff'); else if (now < sfxName) pill(G.WEAPONS[G.current()].name, UI.W / 2, UI.H * 0.84, 'wide', '#fff');
  if (cam.kind === 'back' && !V.ready.people) pill(V.fail.people ? 'PLAYER TRACKING FAILED. RELOAD THE PAGE' : 'LOADING PLAYER TRACKING...', UI.W / 2, iy + 28, 'mono', C.amber);
  if (page !== 'title' && !linkUp && now - linkSince > 4000) pill('NO CONNECTION. TRYING AGAIN...', UI.W / 2, iy + 46, 'mono', C.pink);
  if (!pad) {   // finger controls: only here while no controller is connected
    const tb = (id, label, x, yy, w, h, tap) => { pxRR(c, x - 1, yy - 1, w + 2, h + 2, 11, touch[id] ? '#fff' : 'rgba(255,255,255,.55)'); pxRR(c, x, yy, w, h, 10, touch[id] ? C.pink : 'rgba(0,0,0,.72)'); pxText(c, label, x + w / 2, yy + h / 2, 1, 'bold', '#fff', 'center'); zone(id, x - 4, yy - 4, w + 8, h + 8, tap, !tap); };
    const R = UI.W - ix, B = UI.H - iy, up = M.rid ? 48 : 0, scope = G.current() === 'sniper';
    tb('fire', 'FIRE', R - 46, B - 46, 46, 46); tb('aim', 'ZOOM', ix, B - up - 42, 42, 42); tb('shield', 'SHIELD', R - 96, B - 34, 44, 34);
    tb('gunL', '<', R - 46, B - 78, 21, 24, () => swapGun(-1)); tb('gunR', '>', R - 21, B - 78, 21, 24, () => swapGun(1));
    tb('wide', LENS[set.view] + 'X', ix, B - up - 72, 42, 24, () => { set.view = (set.view + 1) % LENS.length; setLens(0); });
    if (scope) tb('lens', SNIPER[set.sniper] + 'X', ix + 50, B - up - 24, 30, 24, () => { set.sniper = (set.sniper + 1) % SNIPER.length; keep(); });
    if (G.current() === 'pulse') tb('load', 'RELOAD', R - 96, B - 64, 44, 24, () => G.reload());
  }
  if (M.phase === 'count') { const n = Math.ceil((M.startAt - now) / 1000), b = Math.max(3, Math.round(UI.H * 0.03)); pxText(c, n, UI.W / 2 + b, UI.H / 2 + b, b, 'wide', C.pink, 'center'); pxText(c, n, UI.W / 2, UI.H / 2, b, 'wide', '#fff', 'center'); }
  if (!me.alive && M.phase === 'play') {
    pxText(c, 'TAGGED BY ' + me.by, UI.W / 2 + 1, UI.H * 0.36 + 1, 1, 'wide', '#000', 'center'); pxText(c, 'TAGGED BY ' + me.by, UI.W / 2, UI.H * 0.36, 1, 'wide', me.byC || '#fff', 'center');
    if (me.respawnAt) { pxText(c, Math.ceil((me.respawnAt - now) / 1000), UI.W / 2, UI.H * 0.52, 4, 'wide', '#fff', 'center'); pill('BACK IN', UI.W / 2, UI.H * 0.68, 'mono', '#fff'); } else pill('YOU ARE OUT. WATCH THE REST', UI.W / 2, UI.H * 0.52, 'mono', C.pink);
  } else if (now < me.shield) pill('SPAWN PROTECTION', UI.W / 2, UI.H * 0.68, 'mono', C.cyan);
}
function draw(now, dt) {
  c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, UI.W, UI.H); L.clearRect(0, 0, UI.W, UI.H); setGlow(L); UI.rows = []; UI.zones = []; me.hurt = Math.max(0, me.hurt - dt * 1.8);
  if (page === 'game') { if (!menuOpen) drawWorld(now, dt); if (!menuOpen && me.alive && M.phase !== 'over') drawCross(); if (!menuOpen) drawHud(now); }
  if (page === 'scan') drawScan();
  if (!menuOpen && now < big.until) { pxTextOutlined(c, big.t, UI.W / 2, Math.round(UI.H * 0.27), UI.W > 330 ? 2 : 1, 'wide', big.c, '#000', 'rgba(0,0,0,.5)'); }
  if (page === 'name') drawKeys(); else if (menuOpen) drawPanel(menu());
  if (page === 'title') pxText(c, VERSION, UI.W - 8, UI.H - 7, 1, 'mono', 'rgba(255,255,255,.45)', 'right');
  if (now < toast.until) pill(toast.t, UI.W / 2, Math.round(UI.H * (menuOpen ? 0.95 : 0.74)) - (menuOpen ? 3 : 0), 'mono', toast.c);
  if (tapFor) { UI.rows = []; c.fillStyle = 'rgba(0,0,0,.9)'; c.fillRect(0, 0, UI.W, UI.H); L.clearRect(0, 0, UI.W, UI.H); if (now % 1000 < 720) pxText(c, tapFor.t[0], UI.W / 2, UI.H / 2 - 9, 1, 'wide', '#fff', 'center'); pxText(c, tapFor.t[1], UI.W / 2, UI.H / 2 + 8, 1, 'mono', C.cyan, 'center'); }
  if (DEBUG) { const s = V.stats, z = `${Math.round(fps)}FPS L${level} PPL ${s.ms.toFixed(0)}MS FACE ${s.faceMs.toFixed(0)}MS HANDS ${s.handMs.toFixed(0)}MS ${V.backend || ''} MAP ${X.fail ? 'FAIL' : X.stats.ms.toFixed(0) + 'MS'} MARKS ${X.T.stats.on}/${X.T.stats.seen}/${X.T.marks.length} BACK ${X.T.stats.back} ${X.T.stats.ms.toFixed(1)}MS FLOOR ${(X.stats.floor * 100).toFixed(0)}% Z${cam.zoom.toFixed(1)}/${cam.max.toFixed(0)} ${cam.label}`; pxText(c, z, 6, UI.H - 5, 1, 'mono', C.lime); }
  setGlow(null); let src = lightCv; for (const g of gs) { g.c.clearRect(0, 0, g.cv.width, g.cv.height); g.c.drawImage(src, 0, 0, g.cv.width, g.cv.height); src = g.cv; }
  const v = vis; v.globalCompositeOperation = 'source-over'; v.globalAlpha = 1; v.clearRect(0, 0, UI.W, UI.H); const dim = page === 'title' || page === 'name' ? 0 : menuOpen ? 0.35 : 0;
  if (dim) { v.fillStyle = `rgba(0,0,0,${dim})`; v.fillRect(0, 0, UI.W, UI.H); }
  const red = page !== 'game' ? 0 : !me.alive && M.phase === 'play' ? 0.42 : me.hurt * 0.5; if (red > 0.01) { const g = v.createRadialGradient(UI.W / 2, UI.H / 2, UI.H * 0.15, UI.W / 2, UI.H / 2, UI.W * 0.6); g.addColorStop(0, `rgba(232,20,70,${red * 0.25})`); g.addColorStop(1, `rgba(232,20,70,${red})`); v.fillStyle = g; v.fillRect(0, 0, UI.W, UI.H); }
  v.imageSmoothingEnabled = false; v.drawImage(off, 0, 0); v.imageSmoothingEnabled = true; v.globalCompositeOperation = 'lighter'; (level ? [0.7, 0.5] : [0.6, 0.45, 0.3]).forEach((a, i) => { v.globalAlpha = a; v.drawImage(gs[i].cv, 0, 0, UI.W, UI.H); }); v.globalAlpha = 1; v.globalCompositeOperation = 'source-over';
}

// ======================= Touch =======================
const touch = { fire: false, aim: false, shield: false }, held = new Map(); let drag = null;
const point = ev => ({ x: ev.clientX * UI.k, y: ev.clientY * UI.k }), inside = (r, p) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y - 1 && p.y <= r.y + r.h + 1;
const slide = (r, x) => { const q = r.it, t = clamp((x - r.track[0]) / (r.track[1] - r.track[0]), 0, 1); q.set(clamp(Math.round((q.min + t * (q.max - q.min)) / q.stp) * q.stp, q.min, q.max)); };
uiCv.addEventListener('pointerdown', ev => { const p = point(ev), z = UI.zones.find(o => o.hold && inside(o, p)); if (z && !menuOpen) { touch[z.id] = true; held.set(ev.pointerId, z.id); return; } const r = UI.rows.find(o => o.track && inside(o, p)); if (r) { sel = r.i; drag = r; slide(r, p.x); } });
uiCv.addEventListener('pointermove', ev => { if (drag) slide(drag, point(ev).x); });
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, ev => { drag = null; const id = held.get(ev.pointerId); if (id) { touch[id] = false; held.delete(ev.pointerId); } });
uiCv.addEventListener('click', ev => {   // a real tap: the only moment a phone lets us ask for the camera, motion or the share sheet
  inTap = true; try {
    if (unlocked) G.audio(); if (tapFor) { const f = tapFor.fn; tapFor = null; f(); return; }
    const p = point(ev); if (!menuOpen) { const z = UI.zones.find(o => o.tap && inside(o, p)); if (z) { sfx.tick(); z.tap(); } return; }
    const r = UI.rows.find(o => inside(o, p)); if (!r) return; sel = r.i; if (r.key) { typeKey(r.key); return; } if (r.track) return; sfx.tick(); if (r.it.type === 'button') r.it.act(); else r.it.step(p.x < r.split ? -1 : 1);
  } finally { inTap = false; }
});
for (const t of ['touchmove', 'gesturestart', 'dblclick', 'contextmenu']) document.addEventListener(t, ev => ev.preventDefault(), { passive: false });
addEventListener('keydown', ev => { const k = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }[ev.key]; if (menuOpen) { if (k) nav(k); else if (ev.key === 'Enter') { inTap = true; try { tapFor ? (() => { const f = tapFor.fn; tapFor = null; f(); })() : pick(); } finally { inTap = false; } } else if (ev.key === 'Escape') back(); } else if (ev.key === 'Escape') page === 'scan' ? scanSkip() : openMenu(); else if (ev.key === ' ') touch.fire = true; else if (ev.key === 'Shift') touch.aim = true; else if (ev.key === 'b') touch.shield = true; else if (ev.key === 'q') swapGun(-1); else if (ev.key === 'e') swapGun(1); });
addEventListener('keyup', ev => { if (ev.key === ' ') touch.fire = false; if (ev.key === 'Shift') touch.aim = false; if (ev.key === 'b') touch.shield = false; });
addEventListener('pagehide', () => { keepSes(); });

// ======================= Every frame =======================
let last = T(), fps = 60, wasFire = false, lastLook = 0, level = 0, lowSince = 0, odd = false;
// keeps the game smooth: when the phone can't keep up, tracking rests longer, the picture gets a little simpler, and last the map pauses
function quality(now) {
  const want = set.gfx === 1 ? 1 : set.gfx === 2 ? 0 : null, t = T(); let l = level;
  if (want !== null) l = want; else if (now === true) l = 0; else if (page === 'game' && !menuOpen) { const bad = fps < (level ? 27 : 47); if (!bad || level > 1) lowSince = t; else if (t - lowSince > 2500) { l = level + 1; lowSince = t; } }
  if (l === level) return; level = l; V.slow = X.slow = [1, 1.7, 2.5][l]; X.T.rate = [66, 100, 150][l]; G.setSharp(l ? 1 : 2); if (W > 1) G.sizeGuns(W, H);
}
function frame() {
  requestAnimationFrame(frame); const now = T(), dt = Math.min(0.05, (now - last) / 1000); fps += (1000 / Math.max(1, now - last) - fps) * 0.05; last = now;
  fit(); padTick(dt); matchTick(now);
  const play = page === 'game' && !menuOpen, up = me.alive && M.phase !== 'over', gun = G.WEAPONS[G.current()];
  // the shield: raises while you hold B, and only blocks once it is really up
  const can = play && up && wantShield && now - me.knock > KNOCK && M.phase !== 'count'; if (can && me.up < 0.02) sfx.raise(); me.up = clamp(me.up + (can ? dt * 7 : -dt * 8), 0, 1); const sh = me.up > 0.6 && can; if (sh !== me.sh) { me.sh = sh; sendState(); }
  ads += ((play && up && me.up < 0.05 ? wantAim : 0) - ads) * Math.min(1, dt * 14); if (ads < 0.002) ads = 0;
  const base = LENS[set.view]; if (cam.kind === 'back') setZoom(base + ((gun.scope ? SNIPER[set.sniper] : ZOOMS[set.zoom] || Math.max(1.4, gun.zoom, base * 1.4)) - base) * (gun.scope ? (ads > 0.5 ? (ads - 0.5) * 2 : 0) : ads));
  frameDt = dt; view = page === 'game' ? makeView(now) : null; frameDt = 0; boxes = screenBoxes(now);
  // the gyro pushes the reticle ahead of your turn, then it settles back to the middle; kick throws it upward
  const f = view ? view.f * view.k : W, g = set.gyro / 50, lim = Math.min(W, H) * 0.2, soft = 1 - 0.55 * ads, e = Math.min(1, dt * 10); ret.t += dt; ret.kick = Math.max(0, ret.kick - ret.kick * dt * 9);
  const breathe = ads * Math.min(W, H) * 0.006 * (gun.scope ? 1.6 : 0.6), tx = clamp(gyro.ry * f * 0.09 * g * soft, -lim, lim) + Math.sin(ret.t * 1.3) * breathe, ty = clamp(-gyro.rp * f * 0.09 * g * soft, -lim, lim) + Math.sin(ret.t * 2.1) * breathe - ret.kick;
  ret.x += (tx - ret.x) * e; ret.y += (ty - ret.y) * e; ret.hit = Math.max(0, (ret.hit || 0) - dt); if (!gyro.on) gyro.ry = gyro.rp = 0;
  if (play && wantFire && (gun.auto || !wasFire)) fire(); wasFire = play && wantFire; 
  quality(); mapTick(now); if (view && !menuOpen && video.readyState >= 2 && now - cam.changed > 60) { const ppl = share01(); X.follow(video, view, ppl, now, { gyro: gyro.on, spin: Math.hypot(gyro.ry, gyro.rp), zoomed: ads > 0.05 }); if (ads < 0.05 && level < 2) X.look(video, view, ppl, now); } if (view) X.tick(dt, view, onBody, Math.max(H, 1) / Math.min(256 * Math.max(1, H / W), 9999) / (view.f * view.k));
  Object.assign(G.s, { yaw: -gyro.yaw, pitch: gyro.pitch, ads });
  G.updateGuns(dt, { hide: page === 'scan' || page === 'name' || (menuOpen && page === 'game') || (gun.scope && ads > 0.85), lower: up ? me.up * 0.35 : 1, shield: me.up, knock: now - me.knock < 1000 ? (now - me.knock) / 1000 : null, ghosts: play ? carried(now) : [], world: view && !menuOpen ? X.scene : null, fov: view ? Math.atan(H / 2 / (view.f * view.k)) * 360 / Math.PI : 0 });
  if (page === 'scan') scanTick(now);
  if (page === 'game' && video.readyState >= 2 && !V.busy && now - lastLook > 45 && now - cam.changed > 60) { lastLook = now; const vw = makeView(now); if (vw) { const list = others().filter(p => p.rd && (!M.rid || p.r === M.rid)); V.look(video, vw, list, now); } }
  odd = !odd; if (!level || odd || menuOpen) draw(now, dt);
}
if (ses.room && ses.room === room && ses.face) ses.quick = true;   // the page reloaded mid-game: skip the scan and drop back in
if (ses.quick && ses.m) { Object.assign(M, { rid: ses.m.rid, cfg: ses.m.cfg, n: ses.m.n, phase: 'play', startAt: T() }); Object.assign(me, { hp: ses.m.hp, lv: ses.m.lv, k: ses.m.k, d: ses.m.d, alive: ses.m.hp > 0, respawnAt: ses.m.hp > 0 || ses.m.lv < 1 ? 0 : T() + 3000 }); }
// the link never changes: if a newer build is out, fetch its files fresh and reload once
(async () => {
  try {
    const v = (await (await fetch('version.txt', { cache: 'no-store' })).text()).trim(); if (!/^v\d+$/.test(v) || v === VERSION || sessionStorage.getItem('mcon-lt-up') === v || page !== 'title') return;
    sessionStorage.setItem('mcon-lt-up', v); await Promise.all(['./', 'fonts.css', ...['main', 'cam', 'world', 'track', 'depth', 'guns', 'net', 'pixel', 'vision', 'worker'].map(f => 'js/' + f + '.js')].map(f => fetch(f, { cache: 'reload' }))); if (page === 'title') location.reload();
  } catch (_) {}
})();
setVideo(video); V.start();   // start loading right away, so face ID is ready by the time you've tapped
G.initGuns($('gun'), k => { ret.kick += k * Math.min(W, H) * 1.6; }); accent(); window.__up = true; frame();
if (DEBUG) window.__LT = { V, X, view: () => view, aimDir, M, me, players, set, ses, net, cam, gyro, G, ret, begin, startMatch, closeMenu, openMenu, state: () => ({ page, menuOpen, linkUp, boxes: boxes.map(b => ({ who: b.p && b.p.n, x: b.x, y: b.y, w: b.w, h: b.h, s: b.t.score, d: b.t.lastD })), ads, room }) };
