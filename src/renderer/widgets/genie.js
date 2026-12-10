// macOS-style "genie": a glass ghost of the window is sucked into its taskbar icon
// (minimize) or poured back out of it (restore). Drawn in strips on a click-through overlay.
import { createStore } from '../shared/ui.js';

await createStore(); // applies the theme colours to this page
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
let dpr = 1;
function fit() {
  dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
  canvas.style.width = `${innerWidth}px`;
  canvas.style.height = `${innerHeight}px`;
}
fit();
addEventListener('resize', fit);

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const smooth = (t) => t * t * (3 - 2 * t);
const accent = () => (getComputedStyle(document.documentElement).getPropertyValue('--t-a855f7').trim() || '168 85 247').split(/\s+/).map(Number);

const images = new Map();
function loadImg(src) {
  if (!src) return Promise.resolve(null);
  if (src.startsWith('data:')) return new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
  if (!images.has(src)) {
    images.set(src, new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; }));
  }
  return images.get(src);
}

function rounded(x, X, Y, W, H, r) {
  x.beginPath();
  x.moveTo(X + r, Y); x.arcTo(X + W, Y, X + W, Y + H, r); x.arcTo(X + W, Y + H, X, Y + H, r);
  x.arcTo(X, Y + H, X, Y, r); x.arcTo(X, Y, X + W, Y, r); x.closePath();
}

/** Glass ghost of the window: accent gradient, title bar, the app's icon. */
async function ghost(w, h, iconSrc, title) {
  const k = Math.min(1, 720 / Math.max(w, h)); // a small texture is plenty and fast
  const W = Math.max(48, Math.round(w * k));
  const H = Math.max(36, Math.round(h * k));
  const g = new OffscreenCanvas(W, H);
  const x = g.getContext('2d');
  const [r, gr, b] = accent();
  rounded(x, 1, 1, W - 2, H - 2, Math.min(16, W / 8));
  const grad = x.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, `rgba(${r},${gr},${b},0.62)`);
  grad.addColorStop(1, 'rgba(14,8,30,0.9)');
  x.fillStyle = grad;
  x.fill();
  x.lineWidth = 2;
  x.strokeStyle = `rgba(${r},${gr},${b},0.95)`;
  x.stroke();
  x.save();
  x.clip();
  const bar = Math.max(14, Math.min(30, H * 0.1));
  x.fillStyle = 'rgba(255,255,255,0.1)';
  x.fillRect(0, 0, W, bar);
  x.fillStyle = 'rgba(255,255,255,0.9)';
  x.font = `600 ${Math.round(bar * 0.48)}px "Segoe UI", sans-serif`;
  x.textBaseline = 'middle';
  x.fillText((title || '').slice(0, 90), 12, bar / 2);
  x.restore();
  const im = await loadImg(iconSrc);
  if (im) {
    const s = Math.min(W, H) * 0.3;
    x.shadowColor = `rgba(${r},${gr},${b},0.8)`;
    x.shadowBlur = 24;
    x.drawImage(im, (W - s) / 2, (H - s) / 2 + bar / 2, s, s);
  }
  return g;
}

/**
 * macOS genie. t = 0: the window, t = 1: inside the taskbar icon.
 * Phase 1 pinches the bottom of the window toward the icon along a smooth S-curve,
 * phase 2 pours the whole picture down into it. Drawn as thin horizontal slices.
 */
function draw(img, from, to, t) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, innerWidth, innerHeight);
  if (t >= 1) return;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const N = Math.round(clamp(from.height / 3, 60, 260));
  const pinch = ease(clamp(t / 0.45)); // phase 1
  const slide = ease(clamp((t - 0.25) / 0.75)); // phase 2 (overlaps a little)
  const dropY = (yN) => {
    // vertical position of the slice that started at yN (0 = top)
    const y0 = from.y + yN * from.height;
    const travel = to.y - (from.y + from.height); // how far the bottom edge must go
    const shift = slide * (travel + from.height * (1 - yN)); // bottom arrives first, top last
    return Math.min(to.y, y0 + Math.max(0, shift) * 1.0 + slide * slide * (1 - yN) * 0);
  };
  ctx.globalAlpha = 1 - clamp((t - 0.86) / 0.14);
  const halfTarget = 7;
  for (let i = 0; i < N; i++) {
    const a = i / N;
    const b = (i + 1) / N;
    const ya = dropY(a);
    const yb = dropY(b);
    if (yb - ya <= 0.05 && ya >= to.y) continue;
    // how strongly this row is squeezed: depends on how far down the curve it is
    const rel = clamp((ya - from.y) / Math.max(1, to.y - from.y));
    const curve = smooth(clamp(rel * 1.15)) * (0.35 + 0.65 * pinch) + pinch * smooth(a) * 0.25;
    const q = clamp(curve);
    const left = lerp(from.x, to.x - halfTarget, q);
    const right = lerp(from.x + from.width, to.x + halfTarget, q);
    const sh = img.height / N;
    ctx.drawImage(img, 0, i * sh, img.width, sh, left, ya, Math.max(1, right - left), Math.max(0.5, yb - ya) + 0.6);
  }
  ctx.globalAlpha = 1;
}

let anim = 0;
let frames = 0;
let got = 0;
window.purple.on('genie', async ({ kind, from, to, icon, title, ms, image }) => {
  got = performance.now();
  frames = 0;
  cancelAnimationFrame(anim);
  const img = (image && await loadImg(image)) || await ghost(from.width, from.height, icon, title);
  const start = performance.now();
  let last = -1e9;
  const frame = (now) => {
    const p = clamp((now - start) / ms);
    // at most ~60 frames a second: on 144-240 Hz monitors every extra frame is a full-screen redraw
    if (p < 1 && now - last < 15.5) { anim = requestAnimationFrame(frame); return; }
    last = now;
    draw(img, from, to, kind === 'restore' ? 1 - p : p);
    frames++;
    if (p < 1) anim = requestAnimationFrame(frame);
    else {
      draw(img, from, to, 1); // leave the overlay empty
    }
  };
  anim = requestAnimationFrame(frame);
});
