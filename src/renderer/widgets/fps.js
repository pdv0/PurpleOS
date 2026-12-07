// FPS counter: frames this always-on-top overlay actually gets from Windows per second.
// It shows how smoothly the desktop is being drawn right now (drops when the PC stutters).
// Note: a game's own FPS can't be read without admin-level tracing or hooking into the game.
import { createStore } from '../shared/ui.js';

const store = await createStore();
const out = document.getElementById('fps');
const hz = document.getElementById('hz');
const spark = document.getElementById('spark');
if (store.env.refreshHz) hz.textContent = `${store.env.refreshHz} Hz`;
let frames = 0;
let t0 = performance.now();
let tick = 0;
function loop(now) {
  frames++;
  if (now - t0 >= 500) {
    const fps = Math.round((frames * 1000) / (now - t0));
    out.textContent = fps;
    const ref = store.env.refreshHz || 60;
    out.className = fps >= ref * 0.9 ? 'good' : fps >= ref * 0.5 ? 'mid' : 'bad';
    spark.style.transform = `scaleX(${Math.min(1, fps / ref).toFixed(3)})`;
    frames = 0;
    t0 = now;
    tick++;
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
