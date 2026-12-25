// Runs off the main thread so the game stays smooth: finds people (EfficientDet) and turns faces into
// 128-number descriptions (face-api). Pictures never leave the phone.
import { FilesetResolver, ObjectDetector } from '../vendor/vision_bundle.mjs';
let det = null, fa = null, faceOK = false;
const base = new URL('../vendor/', import.meta.url).href;

async function initPeople() {
  const files = await FilesetResolver.forVisionTasks(base + 'wasm', true);
  // CPU on purpose: the GPU version is reported to crash Safari on iOS 27 (WebKit bug 321693)
  det = await ObjectDetector.createFromOptions(files, { baseOptions: { modelAssetPath: base + 'models/efficientdet_lite0.tflite', delegate: 'CPU' }, runningMode: 'IMAGE', categoryAllowlist: ['person'], scoreThreshold: 0.32, maxResults: 14 });
}
async function initFaces() {
  // face-api looks for a browser window; a worker has none, so hand it what it needs
  self.window = self.window || self; self.document = self.document || { createElement: () => new OffscreenCanvas(1, 1) };
  for (const k of ['HTMLImageElement', 'HTMLVideoElement', 'HTMLCanvasElement', 'CanvasRenderingContext2D', 'Image']) if (!self[k]) self[k] = class {};
  fa = await import('../vendor/face-api.esm.js');
  try { fa.env.setEnv(fa.env.createBrowserEnv()); } catch (_) {}
  const tf = fa.tf; try { await tf.setBackend('webgl'); await tf.ready(); } catch (_) {}
  if (tf.getBackend() !== 'webgl') { await tf.setBackend('cpu'); await tf.ready(); }
  await fa.nets.tinyFaceDetector.loadFromUri(base + 'models/face'); await fa.nets.faceLandmark68Net.loadFromUri(base + 'models/face'); await fa.nets.faceRecognitionNet.loadFromUri(base + 'models/face');
  await face(new ImageData(160, 160), 160);   // warm up the shaders now, not in the first firefight
  faceOK = true; return tf.getBackend();
}
async function face(img, size) {
  const t = fa.tf.tidy(() => fa.tf.browser.fromPixels(img).toFloat());
  try {
    const all = await fa.detectAllFaces(t, new fa.TinyFaceDetectorOptions({ inputSize: size || 224, scoreThreshold: 0.4 })).withFaceLandmarks().withFaceDescriptors();
    const r = all.sort((p, q) => q.detection.box.width - p.detection.box.width)[0];   // the biggest face, not somebody behind
    if (!r) return null;
    const b = r.detection.box, p = r.landmarks.positions, eyeL = p[36], eyeR = p[45], nose = p[30];
    const turn = (nose.x - (eyeL.x + eyeR.x) / 2) / Math.max(1, Math.abs(eyeR.x - eyeL.x));
    return { desc: r.descriptor, box: [b.x / img.width, b.y / img.height, b.width / img.width, b.height / img.height], px: b.width, score: r.detection.score, turn };
  } finally { t.dispose(); }
}
let q = Promise.resolve();
self.onmessage = ev => { q = q.then(() => handle(ev.data)).catch(e => self.postMessage({ type: 'error', of: ev.data.type, tag: ev.data.tag, msg: String(e && e.message || e) })); };
async function handle(m) {
  if (m.type === 'init') {
    try { await initPeople(); self.postMessage({ type: 'ready', part: 'people' }); } catch (e) { self.postMessage({ type: 'fail', part: 'people', msg: String(e && e.message || e) }); }
    try { const b = await initFaces(); self.postMessage({ type: 'ready', part: 'faces', backend: b }); } catch (e) { self.postMessage({ type: 'fail', part: 'faces', msg: String(e && e.stack || e) }); }
  } else if (m.type === 'people') {
    const t0 = performance.now(), r = det ? det.detect(m.img).detections : [];
    self.postMessage({ type: 'people', tag: m.tag, ms: performance.now() - t0, boxes: r.map(d => [d.boundingBox.originX / m.img.width, d.boundingBox.originY / m.img.height, d.boundingBox.width / m.img.width, d.boundingBox.height / m.img.height, d.categories[0].score]) });
  } else if (m.type === 'face') {
    const t0 = performance.now(), r = faceOK ? await face(m.img, m.size) : null;
    self.postMessage({ type: 'face', tag: m.tag, ms: performance.now() - t0, r });
  }
}
