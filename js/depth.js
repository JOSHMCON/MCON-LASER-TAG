// Runs off the main thread: turns a camera picture into a rough "how near is everything" picture (Depth Anything V2 Small).
// Safari does not give web pages the LiDAR, so distance is worked out from the picture itself. Nothing leaves the phone.
import * as ort from '../vendor/ort/ort.wasm.min.mjs';
const base = new URL('../vendor/', import.meta.url).href; let s = null;
ort.env.wasm.wasmPaths = base + 'ort/'; ort.env.wasm.numThreads = 1;
self.onmessage = async ev => {
  const m = ev.data;
  try {
    if (m.type === 'init') { s = await ort.InferenceSession.create(base + 'models/depth_small_q4f16.onnx', { executionProviders: ['wasm'] }); self.postMessage({ type: 'ready' }); return; }
    const t0 = performance.now(), { width: w, height: h, data: d } = m.img, n = w * h, a = new Float32Array(3 * n), mean = [0.485, 0.456, 0.406], sd = [0.229, 0.224, 0.225];
    for (let z = 0; z < 3; z++) for (let p = 0; p < n; p++) a[z * n + p] = (d[p * 4 + z] / 255 - mean[z]) / sd[z];
    const o = (await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', a, [1, 3, h, w]) }))[s.outputNames[0]], out = Float32Array.from(o.data);
    self.postMessage({ type: 'depth', w, h, d: out, ms: performance.now() - t0 }, [out.buffer]);
  } catch (e) { self.postMessage({ type: m.type === 'init' ? 'fail' : 'error', msg: String(e && e.message || e) }); }
};
