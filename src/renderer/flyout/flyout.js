import { icon, appIcon, esc, createStore, timeAgo, fmtTime, mskNow, backgroundApps, tzLabel, weatherInfo, deg, currentLocale } from '../shared/ui.js';

const P = window.purple;
const store = await createStore();
const panel = document.getElementById('panel');
let current = { kind: null, data: null };
let calMonth = null;
let clockTimer = null;

P.on('flyout:show', ({ kind, data, originX }) => {
  current = { kind, data };
  calMonth = null;
  // macOS-style: the panel grows out of the taskbar button that opened it
  panel.style.setProperty('--ox', `${originX ?? panel.clientWidth / 2}px`);
  panel.classList.remove('show', 'hide');
  render();
  void panel.offsetWidth;
  panel.classList.add('show');
});
P.on('flyout:hide', () => {
  clearInterval(clockTimer);
  current = { kind: null, data: null };
  panel.classList.remove('show');
  panel.classList.add('hide');
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') P.hideFlyout(); });

store.subscribe((kind) => {
  if (!current.kind) return;
  if (current.kind === 'start' && (kind === 'library' || kind === 'running')) refreshStartLists();
  if (current.kind === 'notifications' && (kind === 'notifications' || kind === 'config')) render();
  if (current.kind === 'tray' && kind === 'system') render();
  if (current.kind === 'background' && (kind === 'running' || kind === 'library')) { renderBackground(); }
  if (current.kind === 'weather' && kind === 'weather' && wx.mode === 'main') renderWeatherPanel();
});

function render() {
  clearInterval(clockTimer);
  const showing = panel.classList.contains('show'); // live re-render keeps the panel visible
  panel.className = `panel ${showing ? 'show' : ''} ${current.kind === 'menu' ? 'menu-kind' : ''}`;
  ({ start: renderStart, calendar: renderCalendar, notifications: renderNotifications, menu: renderMenu, tray: renderTray, background: renderBackground, weather: renderWeatherPanel })[current.kind]?.();
}

const visibleApps = () => store.library.apps.filter((a) => !a.hidden);
const runDot = (a) => (store.isRunning(a.id) ? '<span class="run" title="Running"></span>' : '');

async function launch(id) {
  P.hideFlyout();
  await P.action('activate', { id });
}

// ------------------------------------------------------------ Start
function renderStart() {
  const user = store.env.user || 'User';
  panel.innerHTML = `
    <div class="st-head">
      <label class="st-search">${icon('search')}<input id="q" placeholder="Search ${visibleApps().length} apps…" autocomplete="off" spellcheck="false"></label>
    </div>
    <div class="st-body" id="stBody">
      <div class="scroll" style="min-height:0;padding-right:8px">
        <div class="st-section-title">Pinned & favorites <button data-hub="library">All apps in library ›</button></div>
        <div class="st-tiles" id="tiles"></div>
      </div>
      <div class="scroll st-list" id="list"></div>
    </div>
    <div class="st-results scroll" id="results" hidden></div>
    <div class="st-foot">
      <div class="st-user"><span class="avatar">${esc(user[0].toUpperCase())}</span>${esc(user)}</div>
      <button class="btn ghost icon-only" title="PurpleOS Hub" data-hub="home">${icon('home')}</button>
      <button class="btn ghost icon-only" title="PurpleOS settings" data-hub="settings">${icon('settings')}</button>
      <button class="btn ghost icon-only" title="Exit PurpleOS" id="exit">${icon('power')}</button>
    </div>`;
  refreshStartLists();
  const q = panel.querySelector('#q');
  setTimeout(() => q.focus(), 30);
  q.addEventListener('input', () => searchStart(q.value));
  q.addEventListener('keydown', (e) => {
    const rows = [...panel.querySelectorAll('#results .row')];
    const i = rows.findIndex((r) => r.classList.contains('sel'));
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const n = Math.max(0, Math.min(rows.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)));
      rows.forEach((r, k) => r.classList.toggle('sel', k === n));
      rows[n]?.scrollIntoView({ block: 'nearest' });
    }
    if (e.key === 'Enter') {
      const r = rows[i >= 0 ? i : 0];
      if (r) launch(r.dataset.id);
    }
  });
  panel.addEventListener('click', onStartClick);
  panel.querySelector('#exit').addEventListener('click', () => P.exit());
  if (current.data && current.data.focusSearch) q.focus();
}

function onStartClick(e) {
  const hub = e.target.closest('[data-hub]');
  if (hub) { P.showHub(hub.dataset.hub); return; }
  const a = e.target.closest('[data-id]');
  if (a) launch(a.dataset.id);
}

function refreshStartLists() {
  const tiles = panel.querySelector('#tiles');
  const list = panel.querySelector('#list');
  if (!tiles || !list) return;
  const apps = visibleApps();
  const { pinned } = store.library;
  const ids = [...pinned, ...apps.filter((a) => a.favorite).map((a) => a.id)];
  const top = [...new Set(ids)].map((id) => apps.find((a) => a.id === id)).filter(Boolean).slice(0, 16);
  tiles.innerHTML = top.length
    ? top.map((a) => `<button class="tile" data-id="${a.id}" title="${esc(a.name)}">${runDot(a)}${appIcon(a, 38)}<span class="nm">${esc(a.name)}</span></button>`).join('')
    : '<div class="st-empty" style="grid-column:1/-1">Pin apps or add favorites in the library.</div>';
  let letter = '';
  const rows = [];
  for (const a of [...apps].sort((x, y) => x.name.localeCompare(y.name))) {
    const L = /[\p{L}]/u.test(a.name[0]) ? a.name[0].toUpperCase() : '#';
    if (L !== letter) { letter = L; rows.push(`<div class="st-letter">${esc(L)}</div>`); }
    rows.push(`<button class="row" data-id="${a.id}" title="${esc(a.name)}">${appIcon(a, 24)}<span class="nm">${esc(a.name)}</span>${runDot(a)}</button>`);
  }
  list.innerHTML = rows.join('');
}

function searchStart(q) {
  const body = panel.querySelector('#stBody');
  const res = panel.querySelector('#results');
  q = q.trim().toLowerCase();
  body.hidden = !!q;
  res.hidden = !q;
  if (!q) return;
  const apps = visibleApps()
    .map((a) => {
      const n = a.name.toLowerCase();
      const score = n === q ? 0 : n.startsWith(q) ? 1 : n.split(/\s+/).some((w) => w.startsWith(q)) ? 2 : n.includes(q) ? 3 : a.category.toLowerCase().includes(q) ? 4 : 9;
      return { a, score };
    })
    .filter((x) => x.score < 9)
    .sort((x, y) => x.score - y.score || x.a.name.localeCompare(y.a.name))
    .slice(0, 40);
  res.innerHTML = apps.length
    ? apps.map(({ a }, i) => `<button class="row ${i === 0 ? 'sel' : ''}" data-id="${a.id}">${appIcon(a, 28)}<span class="nm">${esc(a.name)}</span>${runDot(a)}<span class="cat">${esc(a.category)}</span></button>`).join('')
    : `<div class="st-empty">No installed app matches “${esc(q)}”.</div>`;
}

// ------------------------------------------------------------ Calendar
function renderCalendar() {
  const now = mskNow(); // calendar "today" follows the clock's time zone
  if (!calMonth) calMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const first = new Date(calMonth);
  const startDow = (first.getDay() + 6) % 7; // Monday first
  const start = new Date(first);
  start.setDate(1 - startDow);
  const wd = [...Array(7)].map((_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(currentLocale(), { weekday: 'short' }));
  const days = [...Array(42)].map((_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const today = d.toDateString() === now.toDateString();
    return `<div class="d ${d.getMonth() !== first.getMonth() ? 'out' : ''} ${today ? 'today' : ''}">${d.getDate()}</div>`;
  });
  panel.innerHTML = `
    <div class="cal">
      <div class="cal-time" id="ct"></div>
      <div class="cal-tz">${esc(tzLabel())}</div>
      <div class="cal-date">${esc(now.toLocaleDateString(currentLocale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}</div>
      <div class="cal-head">
        <button class="btn ghost icon-only" id="prev">${icon('left')}</button>
        <span class="m">${esc(first.toLocaleDateString(currentLocale(), { month: 'long', year: 'numeric' }))}</span>
        <button class="btn ghost icon-only" id="next">${icon('right')}</button>
      </div>
      <div class="cal-grid">${wd.map((w) => `<div class="wd">${esc(w)}</div>`).join('')}${days.join('')}</div>
    </div>`;
  const ct = panel.querySelector('#ct');
  const tick = () => { ct.textContent = fmtTime(new Date(), true); };
  tick();
  clockTimer = setInterval(tick, 1000);
  panel.querySelector('#prev').onclick = () => { calMonth = new Date(first.getFullYear(), first.getMonth() - 1, 1); renderCalendar(); };
  panel.querySelector('#next').onclick = () => { calMonth = new Date(first.getFullYear(), first.getMonth() + 1, 1); renderCalendar(); };
}

// ------------------------------------------------------------ Notifications
function renderNotifications() {
  const ns = store.notifications;
  const granted = store.config.notifications.permission === 'granted';
  panel.innerHTML = `
    <div class="nc-head"><h3>Notifications</h3>${ns.length ? '<button class="btn ghost" id="clear">Clear all</button>' : ''}</div>
    <div class="nc-list scroll">
      ${ns.length ? ns.map((n) => {
        const a = n.appId && store.app(n.appId);
        return `<div class="note ${n.level === 'error' ? 'error' : ''}">
          <div class="ic">${a ? appIcon(a, 22) : icon(n.level === 'error' ? 'alert' : 'sparkles', 'sm')}</div>
          <div style="min-width:0;flex:1"><div class="t">${esc(n.title)}</div>${n.body ? `<div class="b">${esc(n.body)}</div>` : ''}<div class="w">${timeAgo(n.time)}</div></div>
          <button class="x" data-dismiss="${n.id}" title="Dismiss">${icon('x', 'sm')}</button></div>`;
      }).join('') : `<div class="nc-empty">${icon('bell')}<div>You're all caught up</div></div>`}
    </div>
    <div class="quick">
      <button class="q" id="rescan">${icon('refresh')}Rescan apps</button>
      <button class="q ${granted ? 'on' : ''}" id="toasts">${icon('bell')}${granted ? 'Win toasts on' : 'Win toasts off'}</button>
      <button class="q" id="hub">${icon('home')}PurpleOS Hub</button>
      <button class="q" id="exit">${icon('power')}Exit</button>
    </div>`;
  panel.querySelector('#clear')?.addEventListener('click', () => P.clearNotifications());
  panel.querySelectorAll('[data-dismiss]').forEach((b) => b.addEventListener('click', () => P.dismissNotification(b.dataset.dismiss)));
  panel.querySelector('#rescan').onclick = () => P.rescan();
  panel.querySelector('#toasts').onclick = () => P.showHub('settings');
  panel.querySelector('#hub').onclick = () => P.showHub('home');
  panel.querySelector('#exit').onclick = () => P.exit();
}

// ------------------------------------------------------------ Context menu (taskbar)
function renderMenu() {
  const { items = [], header } = current.data || {};
  panel.innerHTML = `
    ${header ? `<div class="mh">${appIcon(header, 26)}<span class="nm">${esc(header.name)}</span>${header.running ? '<span class="pill ok"><span class="dot"></span>Running</span>' : ''}</div>` : ''}
    ${items.map((it, i) => (it.sep ? '<div class="menu-sep"></div>'
      : `<button class="menu-item ${it.danger ? 'danger' : ''}" data-i="${i}">${icon(it.icon || 'play', 'sm')}<span class="label">${esc(it.label)}</span></button>`)).join('')}`;
  panel.querySelectorAll('.menu-item').forEach((b) => b.addEventListener('click', async () => {
    const it = items[Number(b.dataset.i)];
    P.hideFlyout();
    for (const a of it.actions || [{ action: it.action, payload: it.payload }]) await P.action(a.action, a.payload);
  }));
}

// ------------------------------------------------------------ Tray details
function renderTray() {
  const s = store.system || {};
  panel.innerHTML = `
    <div class="tr">
      <h3>System</h3>
      <div class="stat"><div class="top"><span>Processor</span><span>${s.cpu ?? 0}%</span></div><div class="bar2"><i style="width:${s.cpu ?? 0}%"></i></div></div>
      <div class="stat"><div class="top"><span>Memory</span><span>${s.mem ?? 0}% of ${s.memTotalGb ?? '?'} GB</span></div><div class="bar2"><i style="width:${s.mem ?? 0}%"></i></div></div>
      <div class="stat"><div class="top"><span>Network</span><span class="pill ${s.online ? 'ok' : 'err'}"><span class="dot"></span>${s.online ? 'Connected' : 'Offline'}</span></div></div>
      <div class="links">
        <button class="q" data-uri="ms-settings:network">${icon('wifi')}Network</button>
        <button class="q" data-uri="ms-settings:sound">${icon('volume')}Sound</button>
        <button class="q" data-uri="ms-settings:display">${icon('window')}Display</button>
      </div>
    </div>`;
  panel.querySelectorAll('[data-uri]').forEach((b) => b.addEventListener('click', () => { P.hideFlyout(); P.openSettingsUri(b.dataset.uri); }));
}

// ------------------------------------------------------------ Background apps (the "^" arrow)
function renderBackground() {
  const apps = backgroundApps(store);
  panel.innerHTML = `
    <div class="bgh"><h3>Running in the background</h3><span>${apps.length}</span></div>
    <div class="bg-list scroll">
      ${apps.length ? apps.map((a) => `<button class="bg-row" data-id="${a.id}" title="Show ${esc(a.name)}">
        ${appIcon(a, 28)}<span class="nm">${esc(a.name)}<small>${esc(a.category)}</small></span><span class="run"></span></button>`).join('')
        : '<div class="st-empty">No library apps are running without a window.</div>'}
    </div>
    <div class="bg-foot"><button class="btn ghost" id="allRunning">${icon('activity', 'sm')}All running apps</button></div>`;
  panel.querySelectorAll('.bg-row').forEach((b) => b.addEventListener('click', () => launch(b.dataset.id)));
  panel.querySelectorAll('.bg-row').forEach((b) => b.addEventListener('contextmenu', (e) => { e.preventDefault(); bgMenu(b.dataset.id, e.clientX, e.clientY); }));
  panel.querySelector('#allRunning').onclick = () => P.showHub('running');
}

// ------------------------------------------------------------ Weather (iPhone-style)
const wx = { mode: 'main', results: [], q: '', searching: false };
const DAY = (iso, i) => (i === 0 ? 'Today' : new Date(`${iso}T12:00:00`).toLocaleDateString(currentLocale(), { weekday: 'short' }));
const localTime = (offsetSec) => {
  const d = new Date(Date.now() + (offsetSec || 0) * 1000);
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
};

function renderWeatherPanel() {
  if (current.data && current.data.reset) { wx.mode = 'main'; current.data.reset = false; }
  if (wx.mode === 'search') return renderWeatherSearch();
  const w = store.weather || { regions: [] };
  const cfg = store.config.weather || {};
  const regions = w.regions || [];
  const r = regions.find((x) => x.id === cfg.primary) || regions[0];
  if (!r) {
    panel.innerHTML = `<div class="wx-empty">${icon('cloud')}<div>No cities yet</div><button class="btn primary" id="wxAdd">${icon('plus', 'sm')}Add a city</button></div>`;
    panel.querySelector('#wxAdd').onclick = () => { wx.mode = 'search'; renderWeatherPanel(); };
    return;
  }
  const c = r.current;
  const inf = c ? weatherInfo(c.code, c.day) : { label: w.error || 'Loading…', icon: 'cloud', sky: 'cloudy' };
  const today = (r.daily || [])[0];
  const lo = Math.min(...(r.daily || []).map((d) => d.min));
  const hi = Math.max(...(r.daily || []).map((d) => d.max));
  const span = Math.max(1, hi - lo);
  panel.innerHTML = `
    <div class="wx scroll">
      <div class="wx-hero sky-${inf.sky}">
        <div class="wx-city">${esc(r.name)}</div>
        <div class="wx-temp">${c ? deg(c.temp) : '--'}</div>
        <div class="wx-cond">${esc(inf.label)}</div>
        ${today ? `<div class="wx-hl">H:${deg(today.max)}  L:${deg(today.min)}</div>` : ''}
        ${c ? `<div class="wx-chips"><span>${icon('sparkles', 'sm')}Feels ${deg(c.feels)}</span><span>${icon('drop', 'sm')}${Math.round(c.humidity)}%</span><span>${icon('wind', 'sm')}${Math.round(c.wind)} km/h</span></div>` : ''}
      </div>
      ${r.hourly && r.hourly.length ? `<div class="wx-card"><div class="wx-h">${icon('clock', 'sm')}Hourly forecast</div>
        <div class="wx-hours">${r.hourly.slice(0, 24).map((h, i) => {
          const hi2 = weatherInfo(h.code, h.day);
          return `<div class="wx-hour"><span>${i === 0 ? 'Now' : h.time.slice(11, 13)}</span><i class="sky-ico ${hi2.sky}">${icon(hi2.icon)}</i><b>${deg(h.temp)}</b></div>`;
        }).join('')}</div></div>` : ''}
      ${r.daily && r.daily.length ? `<div class="wx-card"><div class="wx-h">${icon('calendar', 'sm')}7-day forecast</div>
        ${r.daily.map((d, i) => {
          const di = weatherInfo(d.code, true);
          const left = ((d.min - lo) / span) * 100;
          const width = Math.max(4, ((d.max - d.min) / span) * 100);
          return `<div class="wx-day"><span class="dn">${DAY(d.date, i)}</span><i class="sky-ico ${di.sky}">${icon(di.icon)}</i>
            <span class="rain">${d.rain >= 30 ? `${d.rain}%` : ''}</span><span class="mn">${deg(d.min)}</span>
            <span class="rng"><i style="left:${left}%;width:${width}%"></i></span><span class="mx">${deg(d.max)}</span></div>`;
        }).join('')}</div>` : ''}
      <div class="wx-h wx-loc-h">${icon('globe', 'sm')}Locations<button class="btn ghost" id="wxAdd">${icon('plus', 'sm')}Add</button></div>
      <div class="wx-locs">${regions.map((x) => {
        const xi = x.current ? weatherInfo(x.current.code, x.current.day) : { label: '—', sky: 'cloudy' };
        const t0 = (x.daily || [])[0];
        return `<div class="wx-loc sky-${xi.sky} ${x.id === r.id ? 'on' : ''}" data-region="${esc(x.id)}" role="button" title="Show ${esc(x.name)}">
          <div class="l"><b>${esc(x.name)}</b><span>${x.id === r.id ? `${icon('pin', 'sm')}Shown on taskbar` : `${localTime(x.utcOffset)}`}</span><em>${esc(xi.label)}</em></div>
          <div class="r"><b>${x.current ? deg(x.current.temp) : '--'}</b>${t0 ? `<span>H:${deg(t0.max)} L:${deg(t0.min)}</span>` : ''}</div>
          ${regions.length > 1 ? `<button class="x" data-remove="${esc(x.id)}" title="Remove ${esc(x.name)}">${icon('x', 'sm')}</button>` : ''}
        </div>`;
      }).join('')}</div>
      <div class="wx-foot"><div class="unit"><button data-unit="C" class="${w.unit !== 'F' ? 'on' : ''}">°C</button><button data-unit="F" class="${w.unit === 'F' ? 'on' : ''}">°F</button></div>
        <span>${w.error ? esc(w.error) : w.updatedAt ? `Updated ${timeAgo(w.updatedAt)}` : ''} · Open-Meteo</span>
        <button class="btn ghost icon-only" id="wxRefresh" title="Refresh">${icon('refresh', 'sm')}</button></div>
    </div>`;
  const hours = panel.querySelector('.wx-hours');
  if (hours) hours.addEventListener('wheel', (e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); hours.scrollLeft += e.deltaY; } }, { passive: false });
  panel.querySelector('#wxAdd').onclick = () => { wx.mode = 'search'; wx.q = ''; wx.results = []; renderWeatherPanel(); };
  panel.querySelector('#wxRefresh').onclick = () => P.weather('refresh');
  panel.querySelectorAll('[data-unit]').forEach((b) => { b.onclick = () => P.weather('unit', { unit: b.dataset.unit }); });
  panel.querySelectorAll('[data-remove]').forEach((b) => { b.onclick = (e) => { e.stopPropagation(); P.weather('remove', { id: b.dataset.remove }); }; });
  panel.querySelectorAll('[data-region]').forEach((b) => { b.onclick = () => { P.weather('primary', { id: b.dataset.region }); panel.querySelector('.wx').scrollTop = 0; }; });
}

let searchTimer = null;
function renderWeatherSearch() {
  panel.innerHTML = `
    <div class="wx-search">
      <div class="wx-sh"><button class="btn ghost icon-only" id="wxBack" title="Back">${icon('left')}</button><h3>Add a city</h3></div>
      <label class="st-search">${icon('search')}<input id="wxq" placeholder="City or town…" autocomplete="off" spellcheck="false" value="${esc(wx.q)}"></label>
      <div class="wx-results scroll" id="wxr"></div>
    </div>`;
  const q = panel.querySelector('#wxq');
  const list = panel.querySelector('#wxr');
  const paint = () => {
    const have = new Set(((store.config.weather || {}).regions || []).map((r) => r.id));
    list.innerHTML = wx.searching ? '<div class="st-empty">Searching…</div>'
      : wx.results.error ? `<div class="st-empty">Search failed: ${esc(wx.results.error)}</div>`
        : !wx.q ? '<div class="st-empty">Type a city name, e.g. Kazan, London, Tokyo</div>'
          : !wx.results.length ? `<div class="st-empty">No places named “${esc(wx.q)}”.</div>`
            : wx.results.map((p, i) => `<button class="row wx-res" data-i="${i}" ${have.has(p.id) ? 'disabled' : ''}>${icon('globe', 'sm')}
              <span class="nm">${esc(p.name)}<small>${esc([p.admin, p.country].filter(Boolean).join(', '))}</small></span>${have.has(p.id) ? '<span class="cat">Added</span>' : icon('plus', 'sm')}</button>`).join('');
    list.querySelectorAll('[data-i]').forEach((b) => {
      b.onclick = async () => {
        const place = wx.results[Number(b.dataset.i)];
        b.disabled = true;
        wx.mode = 'main';
        await P.weather('add', { place, primary: true });
        renderWeatherPanel();
      };
    });
  };
  q.addEventListener('input', () => {
    wx.q = q.value.trim();
    clearTimeout(searchTimer);
    if (wx.q.length < 2) { wx.results = []; wx.searching = false; paint(); return; }
    wx.searching = true; paint();
    searchTimer = setTimeout(async () => {
      const lang = /[а-яё]/i.test(wx.q) ? 'ru' : 'en';
      const res = await P.weather('search', { q: wx.q, lang });
      wx.searching = false;
      wx.results = Array.isArray(res) ? res : { error: (res && res.error) || 'offline' };
      paint();
    }, 320);
  });
  panel.querySelector('#wxBack').onclick = () => { wx.mode = 'main'; renderWeatherPanel(); };
  setTimeout(() => q.focus(), 40);
  paint();
}

// Right-click a background app: Open / Close (polite, then optional force) / file location
function bgMenu(id, x, y) {
  panel.querySelector('.bg-menu')?.remove();
  const a = store.app(id);
  if (!a) return;
  const m = document.createElement('div');
  m.className = 'bg-menu';
  m.innerHTML = `<div class="mh">${appIcon(a, 22)}<span class="nm">${esc(a.name)}</span></div>
    <button class="menu-item" data-op="open">${icon('window', 'sm')}<span class="label">Open</span></button>
    <button class="menu-item" data-op="location">${icon('folder', 'sm')}<span class="label">Open file location</span></button>
    <div class="menu-sep"></div>
    <button class="menu-item danger" data-op="close">${icon('x', 'sm')}<span class="label">Close app</span></button>`;
  panel.appendChild(m);
  const r = panel.getBoundingClientRect();
  m.style.left = `${Math.min(x, r.width - 230)}px`;
  m.style.top = `${Math.min(y, r.height - m.offsetHeight - 8)}px`;
  const status = (html) => { m.innerHTML = `<div class="mh">${appIcon(a, 22)}<span class="nm">${esc(a.name)}</span></div><div class="bg-status">${html}</div>`; };
  m.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-op]');
    if (!b) return;
    const op = b.dataset.op;
    if (op === 'open') { m.remove(); launch(id); return; }
    if (op === 'location') { m.remove(); P.action('location', { id }); return; }
    if (op === 'close' || op === 'force') {
      status(`<span class="spinner"></span>${op === 'force' ? 'Force closing…' : 'Closing…'}`);
      const res = await P.action('closeApp', { id, force: op === 'force' });
      if (res && res.needsForce) {
        status(`<span>${esc(a.name)} didn't close. Force close it? Unsaved changes may be lost.</span>
          <div class="bg-btns"><button class="btn" data-op="cancel">Cancel</button><button class="btn danger" data-op="force">Force close</button></div>`);
      } else { m.remove(); }
      return;
    }
    if (op === 'cancel') m.remove();
  });
  setTimeout(() => document.addEventListener('mousedown', function off(ev) { if (!m.contains(ev.target)) { m.remove(); document.removeEventListener('mousedown', off); } }), 0);
}
