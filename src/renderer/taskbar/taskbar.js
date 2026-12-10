import { icon, appIcon, esc, createStore, DRAG_PREFIX, fmtTime, fmtDate, backgroundApps as bgApps, tzLabel, clock, weatherInfo, deg } from '../shared/ui.js';

const P = window.purple;
const store = await createStore();
const $ = (id) => document.getElementById(id);
const appsEl = $('apps');
let dragId = null;

const anchorX = (el) => {
  const r = el.getBoundingClientRect();
  return Math.round(window.screenX + r.left + r.width / 2);
};

// ------------------------------------------------------------ app buttons
function items() {
  const { apps, pinned } = store.library;
  const byId = new Map(apps.map((a) => [a.id, a]));
  const wins = store.running.windows;
  const list = [];
  for (const id of pinned) {
    const a = byId.get(id);
    if (!a || a.hidden) continue;
    list.push({ key: id, app: a, pinned: true, windows: wins.filter((w) => w.appId === id) });
  }
  const shown = new Set(list.map((x) => x.key));
  const extra = [];
  for (const w of wins) {
    if (w.appId && byId.get(w.appId)) {
      if (shown.has(w.appId)) continue;
      shown.add(w.appId);
      extra.push({ key: w.appId, app: byId.get(w.appId), pinned: false, windows: wins.filter((x) => x.appId === w.appId) });
    } else {
      const k = `exe:${(w.path || w.exe || w.hwnd).toString().toLowerCase()}`;
      let it = extra.find((x) => x.key === k);
      if (!it) {
        it = { key: k, app: { id: null, name: w.exe ? w.exe.replace(/\.exe$/i, '') : w.title, icon: w.icon }, pinned: false, windows: [] };
        extra.push(it);
      }
      it.windows.push(w);
    }
  }
  return { pinnedItems: list, runningItems: extra };
}

function renderApps() {
  if (dragId) return;
  const { pinnedItems, runningItems } = items();
  const fg = store.running.foreground;
  const html = [];
  const btn = (it, i) => {
    const running = it.windows.length > 0 || (it.app.id && store.isRunning(it.app.id));
    const active = it.windows.some((w) => w.hwnd === fg && !w.minimized);
    const title = it.windows.length === 1 ? `${it.app.name} — ${it.windows[0].title}` : it.app.name;
    return `<button class="tb-app ${running ? 'running' : ''} ${active ? 'active' : ''} ${it.windows.length > 1 ? 'multi' : ''}"
      data-key="${esc(it.key)}" data-i="${i}" ${it.pinned ? 'draggable="true"' : ''} title="${esc(title)}">
      ${appIcon(it.app, 28)}<span class="ind"></span></button>`;
  };
  pinnedItems.forEach((it, i) => html.push(btn(it, i)));
  if (runningItems.length) {
    if (pinnedItems.length) html.push('<span class="sep"></span>');
    runningItems.forEach((it, i) => html.push(btn(it, pinnedItems.length + i)));
  }
  const next = html.join('');
  appsEl._items = [...pinnedItems, ...runningItems];
  if (next === appsEl._html) { reportSlots(); return; }
  appsEl._html = next;
  // Keep the buttons that are already there (only their state changes when you switch windows);
  // only a new icon gets the pop-in animation. Rebuilding all of them replayed the animation on
  // every window switch, which made the whole taskbar redraw for a moment.
  const tpl = document.createElement('template');
  tpl.innerHTML = next;
  const old = new Map([...appsEl.querySelectorAll('.tb-app')].map((b) => [b.dataset.key, b]));
  const first = !appsEl.childElementCount;
  const nodes = [...tpl.content.children].map((n) => {
    if (!n.classList.contains('tb-app')) return n;
    const o = old.get(n.dataset.key);
    if (o && o.innerHTML === n.innerHTML) {
      o.className = n.className;
      o.title = n.title;
      o.dataset.i = n.dataset.i;
      if (n.hasAttribute('draggable')) o.setAttribute('draggable', 'true'); else o.removeAttribute('draggable');
      old.delete(n.dataset.key);
      return o;
    }
    if (!first) n.classList.add('new');
    return n;
  });
  appsEl.replaceChildren(...nodes);
  reportSlots();
}

// Where each app's button is on screen, so minimizing windows can fly into the right icon.
let lastSlots = '';
function reportSlots() {
  requestAnimationFrame(() => {
    const slots = [...appsEl.querySelectorAll('.tb-app')].map((b) => {
      const it = itemFor(b);
      return it ? { appId: it.app.id || null, hwnds: it.windows.map((w) => w.hwnd), x: anchorX(b) } : null;
    }).filter(Boolean);
    const j = JSON.stringify(slots);
    if (j !== lastSlots) { lastSlots = j; P.reportSlots(slots); }
  });
}

function itemFor(el) {
  return appsEl._items[Number(el.dataset.i)];
}

appsEl.addEventListener('click', async (e) => {
  const el = e.target.closest('.tb-app');
  if (!el) return;
  const it = itemFor(el);
  P.hideFlyout();
  if (it.app.id) {
    if (!it.windows.length) {
      el.classList.add('launching');
      setTimeout(() => el.classList.remove('launching'), 1800);
    }
    await P.action('activate', { id: it.app.id });
  } else {
    const w = it.windows[0];
    const fgw = it.windows.find((x) => x.hwnd === store.running.foreground && !x.minimized);
    if (fgw) P.action('minimize', { hwnd: fgw.hwnd });
    else P.action(w.minimized ? 'restore' : 'focus', { hwnd: w.hwnd });
  }
});

appsEl.addEventListener('contextmenu', (e) => {
  const el = e.target.closest('.tb-app');
  if (!el) return;
  e.preventDefault();
  const it = itemFor(el);
  const a = it.app;
  const menu = [];
  for (const w of it.windows.slice(0, 6)) {
    menu.push({ label: w.title, icon: w.minimized ? 'restore' : 'window', action: w.minimized ? 'restore' : 'focus', payload: { hwnd: w.hwnd } });
  }
  if (it.windows.length) menu.push({ sep: true });
  if (a.id) {
    menu.push({ label: it.windows.length ? `Open new ${a.name}` : `Open ${a.name}`, icon: 'play', action: 'launch', payload: { id: a.id } });
    menu.push(it.pinned
      ? { label: 'Unpin from taskbar', icon: 'pin', action: 'unpin', payload: { id: a.id } }
      : { label: 'Pin to taskbar', icon: 'pin', action: 'pin', payload: { id: a.id } });
  }
  if (it.windows.length) {
    menu.push({ label: 'Minimize all windows', icon: 'minus', actions: it.windows.map((w) => ({ action: 'minimize', payload: { hwnd: w.hwnd } })) });
    menu.push({
      label: it.windows.length > 1 ? 'Close all windows' : 'Close window', icon: 'x', danger: true,
      actions: it.windows.map((w) => ({ action: 'closeWindow', payload: { hwnd: w.hwnd } })),
    });
  }
  P.flyout('menu', { anchorX: anchorX(el), items: menu, header: { name: a.name, icon: a.icon, running: it.windows.length > 0 || (a.id && store.isRunning(a.id)) }, force: true });
});

// ------------------------------------------------------------ drag & drop pinning
appsEl.addEventListener('dragstart', (e) => {
  const el = e.target.closest('.tb-app');
  const it = el && itemFor(el);
  if (!it || !it.pinned) { e.preventDefault(); return; }
  dragId = it.app.id;
  e.dataTransfer.setData('text/plain', DRAG_PREFIX + dragId);
  e.dataTransfer.effectAllowed = 'move';
  setTimeout(() => el.classList.add('dragging'), 0);
});
appsEl.addEventListener('dragend', () => { dragId = null; clearCaret(); appsEl._html = null; renderApps(); });

let caret = null;
function clearCaret() { caret && caret.remove(); caret = null; document.getElementById('bar').classList.remove('drop-target'); }
function dropIndex(x) {
  const pins = [...appsEl.querySelectorAll('.tb-app[draggable="true"]')].filter((b) => !b.classList.contains('dragging'));
  let i = 0;
  for (const b of pins) {
    const r = b.getBoundingClientRect();
    if (x > r.left + r.width / 2) i++;
  }
  return { i, pins };
}

const bar = document.getElementById('bar');
bar.addEventListener('dragover', (e) => {
  const types = [...e.dataTransfer.types];
  if (!types.includes('text/plain') && !types.includes('Files')) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = dragId ? 'move' : 'copy';
  bar.classList.add('drop-target');
  const { i, pins } = dropIndex(e.clientX);
  if (!caret) caret = document.createElement('span');
  caret.className = 'drop-caret';
  const ref = pins[i];
  if (ref) appsEl.insertBefore(caret, ref);
  else if (pins.length) pins[pins.length - 1].after(caret);
  else appsEl.prepend(caret);
});
bar.addEventListener('dragleave', (e) => { if (!bar.contains(e.relatedTarget)) clearCaret(); });
bar.addEventListener('drop', async (e) => {
  e.preventDefault();
  const { i } = dropIndex(e.clientX);
  clearCaret();
  const text = e.dataTransfer.getData('text/plain');
  if (text && text.startsWith(DRAG_PREFIX)) {
    const id = text.slice(DRAG_PREFIX.length);
    dragId = null;
    await P.action('pin', { id, index: i });
  } else if (e.dataTransfer.files.length) {
    await P.addFiles(e.dataTransfer.files, true);
  }
});

// ------------------------------------------------------------ start / tray / clock / notifications
const startAlign = () => (store.config.taskbarCentered === false ? 'left' : 'center');
$('start').addEventListener('click', () => P.flyout('start', { align: startAlign() }));
$('search').addEventListener('click', () => P.flyout('start', { align: startAlign(), data: { focusSearch: true } }));

// ------------------------------------------------------------ background apps arrow (like the Windows "^")
const backgroundApps = () => bgApps(store);
function renderArrow() {
  const n = backgroundApps().length;
  $('bgArrow').innerHTML = `${icon('up', 'sm')}${n ? `<span class="n">${n}</span>` : ''}`;
  $('bgArrow').title = n ? `${n} app${n > 1 ? 's' : ''} running in the background` : 'No apps running in the background';
}
$('bgArrow').addEventListener('click', () => {
  const n = backgroundApps().length;
  P.flyout('background', { anchorX: anchorX($('bgArrow')), height: Math.min(520, 74 + Math.max(1, n) * 48 + 46) });
});

// ------------------------------------------------------------ right-click on the taskbar itself
bar.addEventListener('contextmenu', (e) => {
  if (e.target.closest('.tb-app')) return; // app buttons have their own menu
  e.preventDefault();
  const centered = store.config.taskbarCentered !== false;
  P.flyout('menu', {
    anchorX: Math.round(window.screenX + e.clientX),
    force: true,
    items: [
      { label: centered ? 'Align icons to the left' : 'Center taskbar icons', icon: 'center', action: 'taskbarCenter', payload: { on: !centered } },
      { label: 'Task Manager', icon: 'activity', action: 'taskManager' },
      { label: 'PurpleOS settings', icon: 'settings', action: 'hub', payload: { view: 'settings' } },
      { sep: true },
      { label: 'Turn off PurpleOS taskbar', icon: 'taskbar', action: 'taskbar', payload: { on: false }, danger: true },
      { label: 'Exit PurpleOS', icon: 'power', action: 'exit' },
    ],
  });
});

// Width the right-hand group really needs (its own buttons, not the 1fr column it sits in),
// so centered apps never run under the tray.
let lastRightW = 0;
function applyLayout() {
  document.body.classList.toggle('left-align', store.config.taskbarCentered === false);
  const kids = [...document.querySelector('.side.right').children];
  const w = kids.reduce((sum, k) => sum + k.offsetWidth + 6, 12);
  if (w !== lastRightW) { lastRightW = w; document.body.style.setProperty('--right-w', `${w}px`); }
}
window.addEventListener('resize', applyLayout);
$('hub').addEventListener('click', () => P.showHub());
$('clock').addEventListener('click', (e) => P.flyout('calendar', { align: 'right' }));
$('weather').addEventListener('click', () => P.flyout('weather', { anchorX: anchorX($('weather')) }));

function renderWeather() {
  const w = store.weather;
  const cfg = store.config.weather || {};
  const r = w && w.regions && (w.regions.find((x) => x.id === cfg.primary) || w.regions[0]);
  const b = $('weather');
  if (!r || !r.current) { b.innerHTML = `${icon('cloud', 'sm')}<span class="wt">--</span>`; b.title = w && w.error ? w.error : 'Weather'; return; }
  const inf = weatherInfo(r.current.code, r.current.day);
  b.innerHTML = `<span class="wi ${inf.sky}">${icon(inf.icon)}</span><span class="wt">${deg(r.current.temp)}</span>`;
  b.title = `${r.name}: ${inf.label}, ${deg(r.current.temp)} (feels ${deg(r.current.feels)})`;
}
$('bell').addEventListener('click', () => { P.flyout('notifications', { align: 'right' }); P.markNotificationsRead(); });
$('tray').addEventListener('click', (e) => P.flyout('tray', { anchorX: anchorX($('tray')) }));

let battery = null;
navigator.getBattery?.().then((b) => {
  // Desktop PCs report a permanent 100 % "charging" battery: hide it there.
  if (!(b.level === 1 && b.charging && b.chargingTime === 0)) battery = b;
  for (const ev of ['levelchange', 'chargingchange']) b.addEventListener(ev, renderTray);
  renderTray();
}).catch(() => {});

function renderTray() {
  const s = store.system || { cpu: 0, mem: 0, online: true };
  $('tray').innerHTML = `
    <span class="tray-btn" title="CPU usage">${icon('cpu', 'sm')}<span class="meter"><i style="width:${s.cpu}%"></i></span>${s.cpu}%</span>
    <span class="tray-btn" title="Memory usage">${icon('layers', 'sm')}<span class="meter"><i style="width:${s.mem}%"></i></span>${s.mem}%</span>
    ${battery ? `<span class="tray-btn" title="Battery">${icon('battery', 'sm')}${Math.round(battery.level * 100)}%</span>` : ''}
    <span class="tray-btn ${s.online ? '' : 'offline'}" title="${s.online ? 'Connected' : 'No network'}">${icon(s.online ? 'wifi' : 'wifiOff', 'sm')}</span>`;
}

function renderBell() {
  const unread = store.notifications.filter((n) => !n.read).length;
  $('bell').innerHTML = `${icon('bell')}${unread ? `<span class="badge">${unread > 9 ? '9+' : unread}</span>` : ''}`;
}

function tickClock() {
  const d = new Date();
  $('time').textContent = fmtTime(d);
  $('date').textContent = fmtDate(d);
  $('clock').title = `${tzLabel()} · ${fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}`;
}
tickClock();
// Tick on each minute boundary (each second when seconds are shown) so the clock never lags.
let clockTimer = 0;
function scheduleClock() {
  clearTimeout(clockTimer);
  const step = clock.seconds ? 1000 : 60000;
  clockTimer = setTimeout(() => { tickClock(); scheduleClock(); }, step - (Date.now() % step) + 30);
}
scheduleClock();

// Holding the Win key: a ring fills around Start; at 3 s Windows' own Start menu opens.
P.on('winhold', (on) => { $('start').classList.toggle('holding', !!on); });

P.on('launched', ({ id }) => {
  const el = [...appsEl.querySelectorAll('.tb-app')].find((b) => itemFor(b)?.app.id === id);
  if (el) { el.classList.add('launching'); setTimeout(() => el.classList.remove('launching'), 1800); }
});

store.subscribe((kind) => {
  if (kind === 'library' || kind === 'running') { renderApps(); renderArrow(); }
  if (kind === 'config') { applyLayout(); tickClock(); scheduleClock(); } // seconds on/off take effect at once
  if (kind === 'system') { renderTray(); applyLayout(); }
  if (kind === 'weather' || kind === 'config') { renderWeather(); applyLayout(); }
  if (kind === 'notifications') renderBell();
});
renderApps();
renderWeather();
renderArrow();
renderTray();
renderBell();
applyLayout();
