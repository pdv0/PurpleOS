// Spotify / Yandex Music mini player. Buttons talk to the Windows media session of the app.
import { icon, esc, createStore } from '../shared/ui.js';

const P = window.purple;
const store = await createStore();
const el = document.getElementById('player');
let lastKey = '';

const fmt = (s) => (s > 0 ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '0:00');
const PLAYER_ICON = {
  Spotify: '<svg viewBox="0 0 24 24" class="icon sm fill"><circle cx="12" cy="12" r="10" fill="#1DB954" stroke="none"/><path d="M7 9.5c3.5-1 7-.7 10 1M7.6 12.4c2.9-.8 5.8-.5 8.3.9M8.2 15.1c2.3-.6 4.6-.4 6.6.7" stroke="#06150b" stroke-width="1.6" fill="none" stroke-linecap="round"/></svg>',
  'Yandex Music': '<svg viewBox="0 0 24 24" class="icon sm"><circle cx="12" cy="12" r="10" fill="#FFCC00" stroke="none"/><path d="M10.5 16.5v-9h2a2.5 2.5 0 0 1 0 5h-2m2 0 2.2 4" stroke="#111" stroke-width="1.7" fill="none"/></svg>',
};

function render() {
  const m = store.media && store.media.current;
  const collapsed = !!store.config.mediaCollapsed;
  document.body.classList.toggle('collapsed', collapsed);
  if (!m) { el.innerHTML = ''; lastKey = ''; return; }
  const key = `${collapsed}|${m.app}|${m.title}|${m.artist}|${m.art}|${m.playing}|${m.canNext}|${m.canPrev}`;
  if (key !== lastKey) {
    const wasCollapsed = lastKey.startsWith('true');
    lastKey = key;
    const art = m.art ? `<img src="${esc(m.art)}" alt="" draggable="false">` : `<div class="art-ph">${icon('music', 'lg')}</div>`;
    if (collapsed) {
      el.innerHTML = `<button class="mini" id="expand" title="${esc(`${m.title} — ${m.artist}`)} (click to expand)">${art}
        <span class="mini-state">${icon(m.playing ? 'pause' : 'play', 'sm')}</span></button>`;
    } else {
      el.innerHTML = `
        <div class="art">${art}</div>
        <div class="meta">
          <div class="src">${PLAYER_ICON[m.player] || icon('music', 'sm')}<span>${esc(m.player)}</span></div>
          <div class="t" title="${esc(m.title)}">${esc(m.title || 'Nothing playing')}</div>
          <div class="a" title="${esc(m.artist)}">${esc(m.fallback ? `Paused · press ▶ to open ${m.player}` : m.artist)}</div>
          <div class="ctl">
            <button data-cmd="prev" title="Previous" ${m.canPrev ? '' : 'disabled'}>${icon('prev')}</button>
            <button data-cmd="toggle" class="pp" title="${m.fallback ? `Open ${esc(m.player)}` : m.playing ? 'Pause' : 'Play'}">${icon(m.playing ? 'pause' : 'play')}</button>
            <button data-cmd="next" title="Next" ${m.canNext ? '' : 'disabled'}>${icon('next')}</button>
            <span class="time" id="time"></span>
          </div>
        </div>
        <button class="collapse" id="collapse" title="Collapse">${icon('minus', 'sm')}</button>
        <div class="prog"><i id="prog"></i></div>`;
    }
    el.classList.remove('pop');
    void el.offsetWidth;
    if (wasCollapsed !== collapsed) el.classList.add('pop');
  }
  const pr = document.getElementById('prog');
  if (pr) pr.style.width = `${m.duration ? Math.min(100, (100 * m.position) / m.duration) : 0}%`;
  const t = document.getElementById('time');
  if (t) t.textContent = m.duration ? `${fmt(m.position)} / ${fmt(m.duration)}` : '';
}

el.addEventListener('click', (e) => {
  const b = e.target.closest('[data-cmd]');
  if (b) { P.media(b.dataset.cmd, store.media.current.app || undefined); b.classList.add('hit'); setTimeout(() => b.classList.remove('hit'), 250); return; }
  if (e.target.closest('#collapse')) P.mediaCollapse(true);
  if (e.target.closest('#expand')) P.mediaCollapse(false);
});

store.subscribe((k) => { if (k === 'media' || k === 'config') render(); });
render();
