// The MCON pixel font and shapes, taken from the aim trainer (MCON-AIM-TESTER).
let PX_GLOW = null, uiCtx = null;
export const setUi = c => { uiCtx = c; };
export const setGlow = c => { const o = PX_GLOW; PX_GLOW = c; return o; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const PXG = {
  'A': '01110 10001 10001 11111 10001 10001 10001', 'B': '11110 10001 10001 11110 10001 10001 11110',
  'C': '01110 10001 10000 10000 10000 10001 01110', 'D': '11110 10001 10001 10001 10001 10001 11110',
  'E': '11111 10000 10000 11110 10000 10000 11111', 'F': '11111 10000 10000 11110 10000 10000 10000',
  'G': '01110 10001 10000 10111 10001 10001 01111', 'H': '10001 10001 10001 11111 10001 10001 10001',
  'I': '111 010 010 010 010 010 111', 'J': '00111 00010 00010 00010 00010 10010 01100',
  'K': '10001 10010 10100 11000 10100 10010 10001', 'L': '10000 10000 10000 10000 10000 10000 11111',
  'M': '10001 11011 10101 10101 10001 10001 10001', 'N': '10001 10001 11001 10101 10011 10001 10001',
  'O': '01110 10001 10001 10001 10001 10001 01110', 'P': '11110 10001 10001 11110 10000 10000 10000',
  'Q': '01110 10001 10001 10001 10101 10010 01101', 'R': '11110 10001 10001 11110 10100 10010 10001',
  'S': '01111 10000 10000 01110 00001 00001 11110', 'T': '11111 00100 00100 00100 00100 00100 00100',
  'U': '10001 10001 10001 10001 10001 10001 01110', 'V': '10001 10001 10001 10001 10001 01010 00100',
  'W': '10001 10001 10001 10101 10101 10101 01010', 'X': '10001 10001 01010 00100 01010 10001 10001',
  'Y': '10001 10001 01010 00100 00100 00100 00100', 'Z': '11111 00001 00010 00100 01000 10000 11111',
  '0': '01110 10001 10011 10101 11001 10001 01110', '1': '00100 01100 00100 00100 00100 00100 01110',
  '2': '01110 10001 00001 00010 00100 01000 11111', '3': '11111 00010 00100 00010 00001 10001 01110',
  '4': '00010 00110 01010 10010 11111 00010 00010', '5': '11111 10000 11110 00001 00001 10001 01110',
  '6': '00110 01000 10000 11110 10001 10001 01110', '7': '11111 00001 00010 00100 01000 01000 01000',
  '8': '01110 10001 10001 01110 10001 10001 01110', '9': '01110 10001 10001 01111 00001 00010 01100',
  ' ': '000 000 000 000 000 000 000', '.': '0 0 0 0 0 0 1', ',': '00 00 00 00 00 01 10', ':': '0 0 1 0 0 1 0',
  ';': '00 00 01 00 00 01 10', '!': '1 1 1 1 1 0 1', '?': '01110 10001 00001 00010 00100 00000 00100',
  "'": '1 1 0 0 0 0 0', '"': '101 101 000 000 000 000 000', '-': '0000 0000 0000 1111 0000 0000 0000',
  '+': '00000 00100 00100 11111 00100 00100 00000', '/': '00001 00001 00010 00100 01000 10000 10000',
  '(': '001 010 100 100 100 010 001', ')': '100 010 001 001 001 010 100',
  '[': '11 10 10 10 10 10 11', ']': '11 01 01 01 01 01 11', '_': '00000 00000 00000 00000 00000 00000 11111',
  '%': '11001 11010 00010 00100 01000 01011 10011', '#': '01010 01010 11111 01010 11111 01010 01010',
  '&': '01100 10010 10100 01000 10101 10010 01101', '=': '00000 00000 11111 00000 11111 00000 00000',
  '*': '00000 10101 01110 11111 01110 10101 00000', '|': '1 1 1 1 1 1 1', '<': '000 001 010 100 010 001 000',
  '>': '000 100 010 001 010 100 000', '‹': '000 001 010 100 010 001 000', '›': '000 100 010 001 010 100 000',
  '·': '0 0 0 1 0 0 0', '…': '00000 00000 00000 00000 00000 00000 10101', '✓': '00000 00001 00001 00010 10100 01000 00000',
  '→': '00000 00100 00010 11111 00010 00100 00000', '◀': '0001 0011 0111 1111 0111 0011 0001', '▶': '1000 1100 1110 1111 1110 1100 1000',
  'a': '00000 00000 01110 00001 01111 10001 01111', 'b': '10000 10000 11110 10001 10001 10001 11110',
  'c': '00000 00000 01110 10000 10000 10001 01110', 'd': '00001 00001 01111 10001 10001 10001 01111',
  'e': '00000 00000 01110 10001 11111 10000 01110', 'f': '0011 0100 1110 0100 0100 0100 0100',
  'g': '00000 00000 01111 10001 10001 01111 00001 10001 01110', 'h': '10000 10000 10110 11001 10001 10001 10001',
  'i': '010 000 110 010 010 010 111', 'j': '001 000 011 001 001 001 001 101 010',
  'k': '10000 10000 10010 10100 11000 10100 10010', 'l': '110 010 010 010 010 010 111',
  'm': '00000 00000 11010 10101 10101 10101 10101', 'n': '00000 00000 10110 11001 10001 10001 10001',
  'o': '00000 00000 01110 10001 10001 10001 01110', 'p': '00000 00000 11110 10001 10001 10001 11110 10000 10000',
  'q': '00000 00000 01111 10001 10001 10001 01111 00001 00001', 'r': '00000 00000 10110 11001 10000 10000 10000',
  's': '00000 00000 01111 10000 01110 00001 11110', 't': '0100 0100 1110 0100 0100 0100 0011',
  'u': '00000 00000 10001 10001 10001 10011 01101', 'v': '00000 00000 10001 10001 10001 01010 00100',
  'w': '00000 00000 10001 10001 10101 10101 01010', 'x': '00000 00000 10001 01010 00100 01010 10001',
  'y': '00000 00000 10001 10001 10001 01111 00001 10001 01110', 'z': '00000 00000 11111 00010 00100 01000 11111',
  '−': '0000 0000 0000 1111 0000 0000 0000', '@': '01110 10001 10111 10101 10111 10000 01111', '$': '00100 01111 10100 01110 00101 11110 00100'
};
const PXC = {};   // per style: char -> { w, rows: [[start, len], ...] for each of the 7 rows }
function pxGlyph(ch, style) {
  const cache = PXC[style] || (PXC[style] = {});
  if (cache[ch]) return cache[ch];
  let src = PXG[ch] || PXG[ch.toUpperCase()] || PXG[ch.toLowerCase()] || '11111 10001 10001 10001 10001 10001 11111';
  let rows = src.split(' ').map(r => r.split('').map(Number));
  while (rows.length < 9) rows.push(rows[0].map(() => 0));
  if (style === 'bold') rows = rows.map(r => r.concat([0]).map((v, i, a) => v || (i > 0 && a[i - 1]) ? 1 : 0));
  if (style === 'wide') rows = rows.map(r => r.flatMap(v => [v, v]));
  const w = rows[0].length, runs = rows.map(r => { const out = []; let s = -1; r.concat([0]).forEach((v, i) => { if (v && s < 0) s = i; if (!v && s >= 0) { out.push([s, i - s]); s = -1; } }); return out; });
  return (cache[ch] = { w, runs });
}
const pxGap = style => style === 'wide' ? 2 : 1;
function pxMeasure(str, style) { let w = 0; for (const ch of str) w += pxGlyph(ch, style).w + pxGap(style); return Math.max(0, w - pxGap(style)); }
// largest whole pixel size b that fits the box
const pxCap = style => 7;   // cap height in font pixels
function pxFitB(str, style, maxW, maxH, bMax) { const m = Math.max(1, pxMeasure(str, style)); return Math.max(1, Math.min(bMax || 99, Math.floor(maxW / m), Math.floor(maxH / pxCap(style)))); }
function pxTrunc(str, style, maxW, b) {
  if (pxMeasure(str, style) * b <= maxW) return str;
  while (str.length > 1 && (pxMeasure(str + '…', style) * b) > maxW) str = str.slice(0, -1);
  return str.trimEnd() + '…';
}
// draw text with square pixels of size b. y is the vertical centre.
function pxText(c, str, x, y, b, style, color, align) {
  if (c === uiCtx && PX_GLOW) { const g = PX_GLOW; PX_GLOW = null; pxText(g, str, x, y, b, style, color, align); PX_GLOW = g; }
  str = String(str).toUpperCase(); b = Math.max(1, Math.round(b)); style = style || 'mono';
  const w = pxMeasure(str, style) * b;
  let cx = Math.round(align === 'center' ? x - w / 2 : align === 'right' ? x - w : x);
  const top = Math.round(y - pxCap(style) / 2 * b);
  c.fillStyle = color;
  for (const ch of str) {
    const g = pxGlyph(ch, style);
    for (let r = 0; r < g.runs.length; r++) for (const [s0, n] of g.runs[r]) c.fillRect(cx + s0 * b, top + r * b, n * b, b);
    cx += (g.w + pxGap(style)) * b;
  }
  return w;
}
// text with a hard pixel outline (and an optional drop shadow), for pop-ups and the countdown
function pxTextOutlined(c, str, x, y, b, style, color, outline, shadow) {
  const g = PX_GLOW; PX_GLOW = null;
  if (shadow) { for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) pxText(c, str, x + b + dx * b, y + b + dy * b, b, style, outline, 'center'); pxText(c, str, x + b, y + b, b, style, shadow, 'center'); }
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) pxText(c, str, x + dx * b, y + dy * b, b, style, outline, 'center');
  PX_GLOW = g;
  return pxText(c, str, x, y, b, style, color, 'center');
}
function pxTextOutlinedOld(c, str, x, y, b, style, color, outline, shadow) {
  if (shadow) { for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) pxText(c, str, x + b + dx * b, y + b + dy * b, b, style, outline, 'center'); pxText(c, str, x + b, y + b, b, style, shadow, 'center'); }
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) pxText(c, str, x + dx * b, y + dy * b, b, style, outline, 'center');
  return pxText(c, str, x, y, b, style, color, 'center');
}
// a rounded rectangle with stair-stepped pixel corners. b = pixel size, everything snaps to the grid.
function pxRR(c, x, y, w, h, r, color, b) {
  b = b || 1; x = Math.round(x); y = Math.round(y);
  const gw = Math.round(w / b), gh = Math.round(h / b), gr = Math.min(Math.round(r / b), Math.floor(gw / 2), Math.floor(gh / 2));
  c.fillStyle = color;
  for (let i = 0; i < gh; i++) {
    const dy = i < gr ? gr - i - 0.5 : i >= gh - gr ? i - (gh - gr) + 0.5 : 0;
    const inset = dy ? Math.round(gr - Math.sqrt(Math.max(0, gr * gr - dy * dy))) : 0;
    c.fillRect(x + inset * b, y + i * b, (gw - 2 * inset) * b, b);
  }
}
// a 1-pixel ring around a pixel rounded rectangle
function pxRing(c, x, y, w, h, r, color, bg, b) { b = b || 1; pxRR(c, x, y, w, h, r, color, b); pxRR(c, x + b, y + b, w - 2 * b, h - 2 * b, Math.max(0, r - b), bg, b); }
// MCON type for anything drawn on a canvas: Archivo (wide, heavy) for display, JetBrains Mono for labels
const DISPLAY = "'MCON Display', Archivo, 'Arial Black', sans-serif", MONO = "'MCON Mono', 'JetBrains Mono', ui-monospace, Menlo, monospace";
function setFont(c, weight, size, display, spacing) {
  c.font = `${weight} ${size}px ${display ? DISPLAY : MONO}`;
  try { c.letterSpacing = (spacing || 0) + 'px'; } catch (_) {}
}
// text textures skip the PS1 downscale so the MCON type stays crisp
function sharpTex(cv, mips) {
  const t = new THREE.CanvasTexture(cv);
  t.src = null; t.f = 1; t.image = cv;
  t.magFilter = THREE.NearestFilter; t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.generateMipmaps = !!mips;
  t.needsUpdate = true;
  return t;
}
function rrect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
const MC = { cyan: '#33C3FF', cyanInk: '#0A7FB0', pink: '#E8357F', pinkInk: '#C8246A', lime: '#A6FF3A', limeInk: '#4E8F0E', ink: '#1C1C1E', faint: '#6E6E73' };
// white paper notes pinned to the sign. They render with the world (same 256-line pixel grid), so the
// lettering pixelates exactly like everything else around it.
const SIGN_G = 4;
function paperBg(c, W, H, seed, tint) {
  const r = seeded(seed), G = SIGN_G;
  c.fillStyle = tint || '#f6f4ee'; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 70; i++) { c.fillStyle = `rgba(110,110,120,${0.03 + r() * 0.05})`; c.fillRect(Math.floor(r() * W / G) * G, Math.floor(r() * H / G) * G, G * (1 + Math.floor(r() * 6)), G); }
  c.fillStyle = 'rgba(80,80,90,.12)'; c.fillRect(0, H - G * 2, W, G * 2);
}
export { pxGlyph, pxMeasure, pxFitB, pxTrunc, pxText, pxTextOutlined, pxTextOutlinedOld, pxRR, pxRing };
