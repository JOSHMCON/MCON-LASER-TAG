// Cameras and motion. The back camera asks for the phone's multi-lens camera, so zooming moves onto the real
// telephoto lens by itself. Phones without that get a digital zoom.
export const cam = { kind: '', stream: null, track: null, zoom: 1, dz: 1, hw: false, min: 1, max: 1, busy: false, label: '', changed: 0 };
let video, gen = 0;
export const setVideo = v => { video = v; };
const get = c => navigator.mediaDevices.getUserMedia({ audio: false, video: c });
const size = { width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } };
const zoomOf = t => { try { const c = t.getCapabilities && t.getCapabilities(); return c && c.zoom && c.zoom.max > 1 ? c.zoom : null; } catch (_) { return null; } };

export function stop() { gen++; if (cam.stream) cam.stream.getTracks().forEach(t => t.stop()); cam.stream = cam.track = null; cam.kind = ''; video.classList.remove('on'); }
export async function open(kind) {
  stop(); const my = gen;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('nocam');
  let st;
  if (kind === 'front') st = await get({ facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } });
  else {
    st = await get({ facingMode: { ideal: 'environment' }, ...size });
    let t = st.getVideoTracks()[0], z = zoomOf(t);
    if (!(z && z.min < 1)) {   // not the multi-lens camera yet: look for it by name
      const list = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput');
      const best = [/triple/i, /dual wide/i, /back dual/i].map(r => list.find(d => r.test(d.label))).find(Boolean);
      if (best && best.label !== t.label) {
        t.stop();
        try { st = await get({ deviceId: { exact: best.deviceId }, ...size }); } catch (_) { st = await get({ facingMode: { ideal: 'environment' }, ...size }); }
      }
    }
  }
  if (my !== gen) { st.getTracks().forEach(t => t.stop()); return false; }
  const t = st.getVideoTracks()[0], z = zoomOf(t);
  Object.assign(cam, { kind, stream: st, track: t, label: t.label, zoom: 1, dz: 1, busy: false, hw: kind === 'back' && !!z, min: z ? z.min : 1, max: z ? z.max : 1 });
  video.style.transform = kind === 'front' ? 'scaleX(-1)' : '';
  video.srcObject = st; try { await video.play(); } catch (_) {}
  if (cam.hw) { cam.zoom = -1; setZoom(1); }
  video.classList.add('on'); return true;
}
// ask for a zoom level; called every frame, sends the camera one change at a time
export function setZoom(want) {
  if (cam.kind !== 'back' || !cam.track) return;
  const hwWant = cam.hw ? Math.max(cam.min, Math.min(cam.max, want)) : 1, dz = Math.max(1, want / hwWant);
  if (Math.abs(dz - cam.dz) > 0.001) { cam.dz = dz; cam.changed = performance.now(); video.style.transform = dz > 1.001 ? `scale(${dz.toFixed(3)})` : ''; }
  if (!cam.hw || cam.busy || Math.abs(hwWant - cam.zoom) < 0.03) return;
  cam.busy = true; const t = cam.track, fin = ok => { if (t !== cam.track) return; cam.busy = false; if (ok) { cam.zoom = hwWant; cam.changed = performance.now(); } else { cam.hw = false; cam.zoom = 1; } };
  t.applyConstraints({ advanced: [{ zoom: hwWant }] }).then(() => fin(true), () => fin(false));
}

// ---- gyro: how far the camera has turned (radians; yaw right +, pitch up +)
const Q = window.THREE.Quaternion, V3 = window.THREE.Vector3, UP = new V3(0, 1, 0), Zax = new V3(0, 0, 1);
export const gyro = { q: new Q(), sign: 0, on: false, yaw: 0, pitch: 0, ry: 0, rp: 0, hist: [] };
let lastT = 0;
export function motion(ev) {
  const r = ev.rotationRate; if (!r || r.alpha == null) return;
  const now = performance.now(), dt = lastT ? Math.min(0.05, (now - lastT) / 1000) : 0.016; lastT = now;
  const D = Math.PI / 180, x = r.alpha * D, y = r.beta * D;   // around the phone's own right (x) and up (y) edges
  let a = typeof window.orientation === 'number' ? window.orientation : (screen.orientation ? screen.orientation.angle : 0); if (a > 180) a -= 360;
  const up = a === 90 ? x : a === -90 ? -x : a === 180 || a === -180 ? -y : y, rt = a === 90 ? -y : a === -90 ? y : a === 180 || a === -180 ? -x : x;
  gyro.on = true; gyro.ry = -up; gyro.rp = rt; gyro.yaw += gyro.ry * dt; gyro.pitch += gyro.rp * dt;
  // the same as a full 3D direction, kept level by gravity (iPhone and Android report gravity with opposite signs: whichever way is up on screen is up)
  const z = (r.gamma || 0) * D, w = Math.hypot(x, y, z); if (w > 1e-5) gyro.q.multiply(new Q().setFromAxisAngle(new V3(x / w, y / w, z / w), w * dt));
  const s = new Q().setFromAxisAngle(Zax, -a * D), G = ev.accelerationIncludingGravity;
  if (G && G.x != null) { const u = new V3(G.x, G.y, G.z), sy = u.clone().applyQuaternion(s.clone().invert()).y, L = u.length(), first = !gyro.sign; if (Math.abs(sy) > 5) gyro.sign = Math.sign(sy);
    if (gyro.sign && L > 7 && L < 12.5) { u.multiplyScalar(gyro.sign / L).applyQuaternion(gyro.q); const c = new Q().setFromUnitVectors(u, UP); gyro.q.premultiply(first ? c : new Q().slerp(c, 0.02)); } }
  gyro.q.normalize(); gyro.hist.push([now, gyro.yaw, gyro.pitch, gyro.q.clone().multiply(s)]); if (gyro.hist.length > 40) gyro.hist.shift();
}
// where the camera pointed at an earlier moment (the picture on screen is always a little old)
export function gyroAt(t) { const h = gyro.hist; for (let i = h.length - 1; i >= 0; i--) if (h[i][0] <= t) return [h[i][1], h[i][2]]; return h.length ? [h[0][1], h[0][2]] : [0, 0]; }
export function lookAt(t) { const h = gyro.hist; for (let i = h.length - 1; i >= 0; i--) if (h[i][0] <= t) return h[i][3]; return h.length ? h[0][3] : new Q(); }
export async function askMotion() {
  try { if (window.DeviceMotionEvent && DeviceMotionEvent.requestPermission) { if (await DeviceMotionEvent.requestPermission() !== 'granted') return false; } } catch (_) { return false; }
  removeEventListener('devicemotion', motion); addEventListener('devicemotion', motion); return true;
}
