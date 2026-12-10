import {
  icon, appIcon, esc, createStore, shortPath, CATEGORY_ICONS, CATEGORY_ORDER, LAUNCH_LABEL, SOURCE_LABEL, DRAG_PREFIX,
  fmtTime, fmtDate, mskNow, backgroundApps, tzLabel, ACCENTS, weatherInfo, deg, t, currentLocale, LANGUAGES,
} from '../shared/ui.js';

import { mountChess, chessConfigChanged, openOnlineGame, onlineUpdate } from './chess.js';
import { initCloud, renderProfile, renderModeration, renderMessages, cloudState } from './profile.js';
import { mountPoker } from './poker.js';

const P = window.purple;
const store = await createStore();
const $ = (id) => document.getElementById(id);
const view = $('view');
const layer = $('layer');

const ui = { view: 'home', category: 'All', query: '' };

// ------------------------------------------------------------ chrome
const NAV = [
  ['profile', 'Profile', 'user'],
  ['home', 'Home', 'home'],
  ['library', 'Library', 'grid'],
  ['games', 'Games', 'gamepad'],
  ['chess', 'Chess', 'chess'],
  ['poker', 'Poker', 'cards'],
  ['running', 'Running', 'activity'],
  ['settings', 'Settings', 'settings'],
];

function renderRail() {
  const apps = visibleApps();
  const counts = { library: apps.length, games: steamGames().length, running: store.running.windows.length };
  const cs = cloudState();
  const me = cs.user && cs.profile;
  if (cs.isModerator && modCount != null) counts.moderation = modCount;
  if (cs.user && msgCount) counts.messages = msgCount;
  const discord = discordApp();
  $('rail').innerHTML = `
    <div class="brand"><img src="../../../assets/icon.png" alt=""><b>Purple<span>OS</span></b></div>
    ${navItems().map(([k, label, ic]) => `<button class="nav ${ui.view === k ? 'on' : ''} ${k === 'moderation' ? 'mod-nav' : ''}" data-nav="${k}">
      ${k === 'profile' && me && me.avatar ? `<img class="nav-ico round" src="${esc(me.avatar)}" alt="">` : icon(ic)}
      <span class="lbl">${k === 'profile' && me ? esc(me.nickname) : label}</span>${counts[k] != null ? `<span class="count ${(k === 'moderation' || k === 'messages') && counts[k] ? 'hot' : ''}">${counts[k]}</span>` : ''}</button>`).join('')}
    <div class="grow"></div>
    <div class="sysbox"><div>CPU <b>${store.system?.cpu ?? 0}%</b> · RAM <b>${store.system?.mem ?? 0}%</b></div><div>Windows 10 · build ${esc(store.env.build)}</div></div>
    <button class="nav exit" id="exitBtn" title="Exit PurpleOS safely">${icon('power')}<span class="lbl">Exit PurpleOS</span></button>`;
  moveGlider();
}

// Moderation appears in the menu only for moderators and the owner
let modCount = null;
let msgCount = 0;
function navItems() {
  const items = [...NAV];
  if (cloudState().user) items.splice(1, 0, ['messages', 'Messages', 'chat']);
  if (cloudState().isModerator) items.splice(items.findIndex(([k]) => k === 'settings'), 0, ['moderation', 'Moderation', 'shield']);
  return items;
}

function moveGlider() {
  const g = $('glider');
  const on = $('rail').querySelector('.nav.on');
  if (!on) { g.style.opacity = '0'; return; }
  const y = on.offsetTop; // relative to .rail-inner, which starts at the rail padding (16px)
  g.style.height = `${on.offsetHeight}px`;
  g.style.transform = `translateY(${y}px)`;
  g.style.opacity = '1';
}
window.addEventListener('resize', moveGlider);

$('rail').addEventListener('click', (e) => {
  const n = e.target.closest('[data-nav]');
  if (n) go(n.dataset.nav);
  if (e.target.closest('#exitBtn')) confirmExit();
});

function go(v) {
  ui.view = v;
  if (v !== 'library') { ui.query = ''; $('search').value = ''; }
  view.classList.remove('no-anim');
  view.scrollTop = 0;
  renderRail();
  renderView();
}

// macOS-style window animations
function playOpen() {
  document.body.classList.remove('win-close', 'win-open');
  void document.body.offsetWidth;
  document.body.classList.add('win-open');
  setTimeout(() => document.body.classList.remove('win-open'), 600);
}
P.on('hub:open', playOpen);
playOpen();

document.querySelectorAll('.wc').forEach((b) => {
  b.innerHTML = icon({ minimize: 'minus', toggleMax: 'max', hide: 'x' }[b.dataset.op], 'sm');
  b.addEventListener('click', async () => {
    if (b.dataset.op === 'hide' || b.dataset.op === 'minimize') {
      // shrink into the taskbar first, then let Windows hide/minimize the window
      document.body.classList.remove('win-open');
      document.body.classList.add('win-close');
      await new Promise((r) => setTimeout(r, 210));
      await P.hubWindow(b.dataset.op);
      setTimeout(() => document.body.classList.remove('win-close'), 60);
      return;
    }
    const max = await P.hubWindow(b.dataset.op);
    if (b.dataset.op === 'toggleMax') b.innerHTML = icon(max ? 'restore' : 'max', 'sm');
  });
});
P.on('hub:maximized', (m) => { document.querySelector('[data-op="toggleMax"]').innerHTML = icon(m ? 'restore' : 'max', 'sm'); });
P.on('hub:view', (v) => go(v));

const rescanBtn = $('rescan');
function renderRescan() {
  rescanBtn.innerHTML = icon('refresh');
  rescanBtn.classList.toggle('spin', !!store.library.scanning);
}
rescanBtn.addEventListener('click', () => P.rescan());

const search = $('search');
search.addEventListener('input', () => {
  ui.query = search.value.trim();
  if (ui.view !== 'library') { ui.view = 'library'; renderRail(); }
  renderView();
});
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey && e.key.toLowerCase() === 'k') || (e.key === '/' && document.activeElement !== search)) { e.preventDefault(); search.focus(); search.select(); }
  if (e.key === 'Escape') { closeLayer(); if (document.activeElement === search && search.value) { search.value = ''; ui.query = ''; renderView(); } }
});

function tickGreeting() {
  const h = mskNow().getHours();
  const part = h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  $('hello').textContent = `${part}, ${store.env.user}`;
  const l = store.library;
  $('sub').textContent = l.scanning ? 'Scanning installed applications…'
    : `${visibleApps().length} verified apps · ${store.running.windows.length} open windows`;
  const t = document.getElementById('bigTime');
  if (t) t.textContent = fmtTime();
}
setInterval(tickGreeting, 10000);
// The big Home clock follows the seconds setting
setInterval(() => { const t = document.getElementById('bigTime'); if (t) t.textContent = fmtTime(); }, 1000);

// ---- Floating circles on Home. Moved from code 12 times a second (they drift a few pixels a second, so it looks smooth): as a CSS animation they were
// redrawn at the monitor's full refresh rate (e.g. 200 Hz), which cost about a CPU core.
// They stop, like the other endless animations, while the PurpleOS window isn't active.
const BUBBLES = [[17, 0], [13, -4], [21, -8], [11, -2], [15, -6], [9, -1], [19, -10], [12, -5], [10, -3]]; // [seconds, delay]
const BUB_KEYS = [[0, 0, 1], [26, -18, 1.08], [-18, 14, 0.94]];
let bubTimer = null;
function bubbleFrame() {
  const els = view.querySelectorAll('.bubbles i');
  if (!els.length) { clearInterval(bubTimer); bubTimer = null; return; }
  const now = performance.now() / 1000;
  els.forEach((el, i) => {
    const [dur, delay] = BUBBLES[i % BUBBLES.length];
    let x = ((now - delay) / dur) % 2;
    if (x < 0) x += 2;
    const p = 0.5 - 0.5 * Math.cos(Math.PI * (x <= 1 ? x : 2 - x)); // ease-in-out, back and forth
    const [a, b, k] = p < 0.5 ? [BUB_KEYS[0], BUB_KEYS[1], p * 2] : [BUB_KEYS[1], BUB_KEYS[2], p * 2 - 1];
    el.style.transform = `translate(${(a[0] + (b[0] - a[0]) * k).toFixed(1)}px, ${(a[1] + (b[1] - a[1]) * k).toFixed(1)}px) scale(${(a[2] + (b[2] - a[2]) * k).toFixed(3)})`;
  });
}
function syncAnimations() {
  const active = !document.hidden && document.hasFocus();
  document.documentElement.classList.toggle('idle', !active);
  const want = active && !!view.querySelector('.bubbles');
  if (want && !bubTimer) { bubbleFrame(); bubTimer = setInterval(bubbleFrame, 83); }
  if (!want && bubTimer) { clearInterval(bubTimer); bubTimer = null; }
}
window.addEventListener('focus', syncAnimations);
window.addEventListener('blur', syncAnimations);
document.addEventListener('visibilitychange', syncAnimations);

// ------------------------------------------------------------ data helpers
const visibleApps = () => store.library.apps.filter((a) => !a.hidden);
const discordApp = () => store.library.apps.find((a) => a.known === 'discord');
const steamGames = () => store.library.apps.filter((a) => a.isGame && a.steam && !a.hidden);

function appState(a) {
  const wins = store.windowsOf(a.id);
  return { running: store.isRunning(a.id), wins, fg: wins.find((w) => w.hwnd === store.running.foreground && !w.minimized) };
}

function highlight(name) {
  if (!ui.query) return esc(name);
  const i = name.toLowerCase().indexOf(ui.query.toLowerCase());
  if (i < 0) return esc(name);
  return `${esc(name.slice(0, i))}<mark>${esc(name.slice(i, i + ui.query.length))}</mark>${esc(name.slice(i + ui.query.length))}`;
}

function card(a, { compact = false } = {}) {
  const st = appState(a);
  const where = a.installPath || a.exePath || a.launchTarget || '';
  return `<div class="card ${compact ? 'compact' : ''}" data-id="${a.id}" draggable="true" title="${esc(a.name)}">
    <button class="fav ${a.favorite ? 'on' : ''}" data-fav="${a.id}" title="${a.favorite ? 'Remove from Favorites' : 'Add to Favorites'}">${icon('star')}</button>
    <span class="state">${st.running ? '<span class="run-dot" title="Running"></span>' : ''}</span>
    <div class="ico-wrap">${appIcon(a, compact ? 44 : 52)}</div>
    <div class="nm">${highlight(a.name)}</div>
    ${compact ? '' : `<div class="pth" title="${esc(where)}">${esc(shortPath(where, 40)) || '&nbsp;'}</div>`}
    <div class="acts">
      <button class="btn primary" data-launch="${a.id}">${st.wins.length ? `${icon('window', 'sm')}Switch` : `${icon('play', 'sm')}Open`}</button>
      <button class="btn icon-only" data-menu="${a.id}" title="More">${icon('more', 'sm')}</button>
    </div>
  </div>`;
}

// ------------------------------------------------------------ views
function renderView() {
  queueMicrotask(syncAnimations);
  tickGreeting();
  view.dataset.view = ui.view;
  ({
    chess: () => mountChess(view, { P, store, icon, esc, toast, t, confirmDialog }),
    profile: () => renderProfile(view),
    moderation: () => renderModeration(view),
    messages: () => renderMessages(view),
    poker: () => mountPoker(view, { P, store, icon, esc, toast, t }),
    home: () => { renderHome(); renderHeroWeather(); }, library: renderLibrary, games: renderGames, running: renderRunning, discord: renderDiscord, settings: renderSettings })[ui.view]();
}

function renderHome() {
  const apps = visibleApps();
  const favs = apps.filter((a) => a.favorite);
  const now = new Date();
  const featured = store.library.featured;
  const installed = featured.filter((f) => f.installed).length;
  view.innerHTML = `
    <div class="hero">
      <div class="glass hero-clock">
        <div class="bubbles" aria-hidden="true">${'<i></i>'.repeat(9)}</div>
        <div class="hero-side">
          <button class="hero-wx" id="heroWx" title="Weather"></button>
          <button class="hero-news" id="heroNews">${icon('globe', 'sm')}<span>City news</span></button>
        </div>
        <div class="big-time" id="bigTime">${fmtTime(now)}</div>
        <div class="big-date">${esc(fmtDate(now, { weekday: 'long', day: 'numeric', month: 'long' }, currentLocale()))} · ${esc(tzLabel())}</div>
        <div class="chips">
          <span class="pill ok"><span class="dot"></span>${apps.length} apps verified</span>
          <span class="pill" id="runPill">${icon('activity', 'sm')}${store.running.running.length} running</span>
          <span class="pill">${icon('shield', 'sm')}Read-only detection</span>
        </div>
      </div>
      <div class="stat-grid">
        <div class="glass stat-card" data-nav="library"><div class="n">${apps.length}</div><div class="l">${icon('grid', 'sm')}Apps in library</div></div>
        <div class="glass stat-card" data-nav="running"><div class="n">${store.running.windows.length}</div><div class="l">${icon('window', 'sm')}Open windows</div></div>
        <div class="glass stat-card" data-nav="library"><div class="n">${favs.length}</div><div class="l">${icon('star', 'sm')}Favorites</div></div>
        <div class="glass stat-card" data-nav="discord">${discordStatCard()}</div>
      </div>
    </div>
    <div class="h2">${icon('star')}Favorites<span class="meta">${favs.length ? 'Right-click any app for more options' : ''}</span></div>
    ${favs.length ? `<div class="cards">${favs.map((a) => card(a, { compact: true })).join('')}</div>`
      : `<div class="glass empty">${icon('star')}<div>No favorites yet — click the ☆ on any app in the Library.</div><button class="btn" data-nav="library">Open Library</button></div>`}
    <div class="h2">${icon('sparkles')}Featured apps<span class="meta">${installed} of ${featured.length} installed on this PC</span></div>
    <div class="cards">${featured.map((f) => {
      const a = f.appId && store.app(f.appId);
      if (a && !a.hidden) return card(a, { compact: true });
      return `<div class="card compact unavailable" title="${esc(f.name)} was not found on this PC">
        <div class="ico-wrap">${appIcon({ name: f.name }, 44)}</div><div class="nm">${esc(f.name)}</div>
        <span class="pill off">${a && a.hidden ? 'Removed from library' : 'Not installed'}</span></div>`;
    }).join('')}</div>`;
}

// Weather beside the big clock on Home (same data as the taskbar)
function renderHeroWeather() {
  const el = document.getElementById('heroWx');
  if (!el) return;
  const w = store.weather;
  const cfg = store.config.weather || {};
  const r = w && w.regions && (w.regions.find((x) => x.id === cfg.primary) || w.regions[0]);
  if (!r || !r.current) { el.innerHTML = `<span class="hw-ico">${icon('cloud')}</span><span class="hw-t">--</span>`; return; }
  const inf = weatherInfo(r.current.code, r.current.day);
  const d0 = (r.daily || [])[0];
  el.innerHTML = `<span class="hw-ico sky-${inf.sky}">${icon(inf.icon)}</span>
    <span class="hw-main"><b class="hw-t">${deg(r.current.temp)}</b><span class="hw-c">${esc(inf.label)}</span></span>
    <span class="hw-sub"><b>${esc(r.name)}</b>${d0 ? `<span>H:${deg(d0.max)} L:${deg(d0.min)}</span>` : ''}</span>`;
}

function discordStatCard() {
  const d = discordApp();
  if (!d) return `<div class="n" style="font-size:20px">—</div><div class="l">${icon('chat', 'sm')}Discord not installed</div>`;
  const r = store.isRunning(d.id);
  return `<div style="display:flex;align-items:center;gap:10px">${appIcon(d, 34)}<span class="pill ${r ? 'ok' : 'off'}"><span class="dot ${r ? 'pulse' : ''}"></span>${r ? 'Running' : 'Not running'}</span></div><div class="l">Discord status</div>`;
}

function renderLibrary() {
  const apps = visibleApps();
  const q = ui.query.toLowerCase();
  const matches = q ? apps.filter((a) => a.name.toLowerCase().includes(q) || a.category.toLowerCase().includes(q) || (a.exePath || '').toLowerCase().includes(q)) : apps;
  const counts = {};
  for (const a of matches) counts[a.category] = (counts[a.category] || 0) + 1;
  const cats = CATEGORY_ORDER.filter((c) => counts[c]);
  if (ui.category !== 'All' && ui.category !== 'Favorites' && !counts[ui.category]) ui.category = 'All';
  const favN = matches.filter((a) => a.favorite).length;
  let list = matches;
  if (ui.category === 'Favorites') list = matches.filter((a) => a.favorite);
  else if (ui.category !== 'All') list = matches.filter((a) => a.category === ui.category);

  const chips = [`<button class="chip ${ui.category === 'All' ? 'on' : ''}" data-cat="All">All <span class="c">${matches.length}</span></button>`,
    `<button class="chip ${ui.category === 'Favorites' ? 'on' : ''}" data-cat="Favorites">${icon('star', 'sm')}Favorites <span class="c">${favN}</span></button>`,
    ...cats.map((c) => `<button class="chip ${ui.category === c ? 'on' : ''}" data-cat="${esc(c)}">${icon(CATEGORY_ICONS[c], 'sm')}${esc(c)} <span class="c">${counts[c]}</span></button>`)];

  let body;
  if (!list.length) {
    body = `<div class="glass empty">${icon('search')}<div>${q ? `No installed app matches “${esc(ui.query)}”.` : 'Nothing here yet.'}</div>
      <button class="btn" id="addAppBtn">${icon('plus', 'sm')}Add an app manually</button></div>`;
  } else if (ui.category === 'All' && !q) {
    body = cats.map((c) => `<div class="h2">${icon(CATEGORY_ICONS[c])}${esc(c)}<span class="meta">${counts[c]}</span></div>
      <div class="cards">${list.filter((a) => a.category === c).map((a) => card(a)).join('')}</div>`).join('');
  } else {
    body = `<div class="cards" style="margin-top:10px">${list.map((a) => card(a)).join('')}</div>`;
  }
  view.innerHTML = `<div class="chipbar">${chips.join('')}<span style="flex:1"></span>
    <button class="chip" id="addFolderBtn">${icon('folder', 'sm')}Add folder</button>
    <button class="chip" id="addAppBtn2">${icon('plus', 'sm')}Add app</button></div>${body}`;
}

// ------------------------------------------------------------ Games (installed Steam games)
const cssUrl = (u) => `url("${String(u).replace(/["\\]/g, '\\$&')}")`;

function gameCard(a) {
  const st = appState(a);
  const g = a.steam || {};
  const banner = g.heroBlur || g.hero || g.header || g.capsule;
  const preBlurred = !!g.heroBlur;
  const ico = a.icon || g.icon;
  return `<div class="game ${st.running ? 'running' : ''}" data-game="${a.id}" title="${esc(a.name)}">
    <div class="g-tilt">
      <div class="g-bg ${preBlurred ? 'pre' : ''}" ${banner ? `style="background-image:${esc(cssUrl(banner))}"` : ''}></div>
      <div class="g-shade"></div>
      <div class="g-glare"></div>
      <div class="g-body">
        <div class="g-icon">${ico ? `<img src="${esc(ico)}" alt="" draggable="false">` : appIcon(a, 64)}</div>
        <div class="g-name">${esc(a.name)}</div>
        <div class="g-meta"><span class="g-state">${st.running ? '<span class="pill ok"><span class="dot pulse"></span>Playing</span>' : '<span class="pill">Steam</span>'}</span></div>
        ${a.playtime ? `<div class="g-time">${icon('clock', 'sm')}<span>${esc(playtimeText(a.playtime))}</span></div>` : ''}
        <button class="btn primary g-play" data-launch="${a.id}">${st.running ? `${icon('window', 'sm')}Switch` : `${icon('play', 'sm')}Play`}</button>
      </div>
    </div>
  </div>`;
}

/** "85 h 15 min" style playtime (Steam counts minutes). */
function playtimeText(min) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h} h${m ? ` ${m} min` : ''} played` : `${m} min played`;
}

function missingCard(g) {
  const banner = g.art.heroBlur || g.art.hero || g.art.header || g.art.capsule;
  const ico = g.art.icon;
  return `<div class="game missing" data-missing="${esc(g.appId)}" title="${esc(g.name)}">
    <div class="g-tilt">
      <div class="g-bg ${g.art.heroBlur ? 'pre' : ''}" ${banner ? `style="background-image:${esc(cssUrl(banner))}"` : ''}></div>
      <div class="g-shade"></div>
      <div class="g-glare"></div>
      <div class="g-body">
        <div class="g-icon">${ico ? `<img src="${esc(ico)}" alt="" draggable="false">` : appIcon({ name: g.name }, 64)}</div>
        <div class="g-name">${esc(g.name)}</div>
        <div class="g-meta"><span class="pill">${icon('cloud', 'sm')}Not installed</span></div>
        ${g.playtime ? `<div class="g-time">${icon('clock', 'sm')}<span>${esc(playtimeText(g.playtime))}</span></div>` : ''}
        <button class="btn primary g-play" data-steam-install="${esc(g.appId)}">${icon('download', 'sm')}Install</button>
      </div>
    </div>
  </div>`;
}

function renderGames() {
  const games = steamGames().sort((x, y) => x.name.localeCompare(y.name));
  const missing = store.library.steamMissing || [];
  const playing = games.filter((a) => store.isRunning(a.id)).length;
  view.innerHTML = `
    <div class="h2">${icon('gamepad')}Steam games<span class="meta">${games.length} installed${playing ? ` · ${playing} playing` : ''} · artwork from your local Steam library</span></div>
    ${games.length ? `<div class="games">${games.map(gameCard).join('')}</div>`
      : `<div class="glass empty">${icon('gamepad')}<div>No installed Steam games were found.</div>
         <div style="font-size:12.5px;color:var(--dim)">PurpleOS reads Steam's library folders and installed-game manifests. Install a game in Steam and press rescan.</div>
         <button class="btn" id="setRescan">${icon('refresh', 'sm')}Scan again</button></div>`}
    ${missing.length ? `<div class="h2 missing-h">${icon('cloud')}Not installed<span class="meta">${missing.length} more in your Steam library · hover a game to install it</span></div>
      <div class="games">${missing.map(missingCard).join('')}</div>` : ''}`;
}

// 3D tilt: cards lean away from the mouse, with a glare that follows it.
// Games tilt strongly; app cards, stats and the weather tile on Home/Library tilt gently.
const TILT = '.game, .card:not(.unavailable), .stat-card, .hero-wx';
let tiltEl = null;
let tiltRaf = 0;
let tiltPos = null;
const tiltTarget = (el) => (el.classList.contains('game') ? el.firstElementChild : el);
function applyTilt() {
  tiltRaf = 0;
  if (!tiltEl || !tiltPos) return;
  const r = tiltEl.getBoundingClientRect();
  const px = Math.max(0, Math.min(1, (tiltPos.x - r.left) / r.width)) - 0.5;
  const py = Math.max(0, Math.min(1, (tiltPos.y - r.top) / r.height)) - 0.5;
  const game = tiltEl.classList.contains('game');
  const deg = game ? 36 : 16;
  const t = tiltTarget(tiltEl);
  // the half under the cursor is pushed back (rotates away from the mouse)
  t.style.transform = `perspective(${game ? 700 : 600}px) rotateY(${(px * deg).toFixed(2)}deg) rotateX(${(-py * deg).toFixed(2)}deg) scale(${game ? 1.07 : 1.04})`;
  t.style.setProperty('--gx', `${((px + 0.5) * 100).toFixed(1)}%`);
  t.style.setProperty('--gy', `${((py + 0.5) * 100).toFixed(1)}%`);
}
function untilt() {
  if (!tiltEl) return;
  tiltEl.classList.remove('tilting');
  tiltTarget(tiltEl).style.transform = '';
  tiltEl = null;
}
view.addEventListener('pointermove', (e) => {
  const g = e.target.closest(TILT);
  if (g !== tiltEl) {
    untilt();
    tiltEl = g;
    if (g) g.classList.add('tilting');
  }
  if (!g) return;
  tiltPos = { x: e.clientX, y: e.clientY };
  if (!tiltRaf) tiltRaf = requestAnimationFrame(applyTilt);
});
view.addEventListener('pointerleave', untilt);


function renderRunning() {
  const wins = store.running.windows;
  const fg = store.running.foreground;
  const background = backgroundApps(store);
  view.innerHTML = `
    <div class="h2">${icon('window')}Open windows<span class="meta">Updates automatically · click to switch</span></div>
    ${wins.length ? `<div class="run-list">${wins.map((w) => {
      const a = w.appId && store.app(w.appId);
      const name = a ? a.name : (w.exe || 'Window').replace(/\.exe$/i, '');
      const isFg = w.hwnd === fg && !w.minimized;
      return `<div class="run-row ${isFg ? 'fg' : ''}" data-hwnd="${w.hwnd}">
        ${appIcon(a || { name, icon: w.icon }, 36)}
        <div class="info"><div class="t1">${esc(name)}
          <span class="pill ${w.minimized ? 'off' : 'ok'}"><span class="dot"></span>${isFg ? 'Active' : w.minimized ? 'Minimized' : 'Running'}</span></div>
          <div class="t2" title="${esc(w.title)}">${esc(w.title)}</div></div>
        <div class="btns">
          <button class="btn" data-win="focus" title="Switch to this window">${icon('window', 'sm')}Switch</button>
          ${w.minimized ? `<button class="btn icon-only" data-win="restore" title="Restore">${icon('restore', 'sm')}</button>`
            : `<button class="btn icon-only" data-win="minimize" title="Minimize">${icon('minus', 'sm')}</button>`}
          <button class="btn icon-only danger" data-win="closeWindow" title="Close window (the app may ask to save)">${icon('x', 'sm')}</button>
        </div></div>`;
    }).join('')}</div>` : `<div class="glass empty">${icon('window')}<div>No application windows are open.</div></div>`}
    <div class="h2">${icon('activity')}Running in the background<span class="meta">Library apps with no visible window (e.g. in the system tray)</span></div>
    ${background.length ? `<div class="run-list">${background.map((a) => `<div class="run-row">${appIcon(a, 36)}
        <div class="info"><div class="t1">${esc(a.name)}<span class="pill ok"><span class="dot"></span>Running</span></div>
        <div class="t2">${esc(a.exePath || a.installPath || '')}</div></div>
        <div class="btns"><button class="btn" data-launch="${a.id}" title="Ask the app to show its window">${icon('window', 'sm')}Show</button></div></div>`).join('')}</div>`
      : `<div class="glass empty" style="padding:24px">${icon('activity')}<div>No background apps from your library.</div></div>`}`;
}

function renderDiscord() {
  const d = discordApp();
  const n = store.config.notifications;
  if (!d || d.hidden) {
    view.innerHTML = `<div class="glass dc-hero"><div class="dc-logo">${appIcon({ name: 'Discord' }, 64)}</div>
      <div class="dc-info"><h1>Discord</h1><span class="pill off">${d ? 'Removed from library' : 'Not installed'}</span>
      <div class="pth">${d ? 'Restore it in Settings → Removed apps.' : 'PurpleOS checked the Start menu registration, shortcuts and the standard install folder (%LocalAppData%\\Discord) and did not find Discord.'}</div>
      <div class="dc-actions"><button class="btn" id="dcRescan">${icon('refresh', 'sm')}Scan again</button></div></div></div>`;
    return;
  }
  const st = appState(d);
  view.innerHTML = `
    <div class="glass dc-hero">
      <div class="dc-logo ${st.running ? 'running' : ''}">${appIcon(d, 72)}</div>
      <div class="dc-info">
        <h1>Discord</h1>
        <span class="pill ${st.running ? 'ok' : 'off'}" style="height:28px;font-size:13px"><span class="dot ${st.running ? 'pulse' : ''}"></span>${st.running ? (st.wins.length ? 'Running' : 'Running in the background') : 'Not running'}</span>
        <span class="pill" style="height:28px;margin-left:6px">${icon('check', 'sm')}Installed</span>
        <div class="pth">${esc(d.exePath || d.installPath || '')}<br>Launch method: ${esc(LAUNCH_LABEL[d.launchType] || d.launchType)}</div>
        <div class="dc-actions">
          ${st.running
            ? `<button class="btn primary" data-dc="activate">${icon('window', 'sm')}Bring to front</button>
               ${st.wins.length ? `<button class="btn" data-dc="minimizeAll">${icon('minus', 'sm')}Minimize</button>` : ''}`
            : `<button class="btn primary" data-dc="launch">${icon('play', 'sm')}Launch Discord</button>`}
          <button class="btn" data-dc="${d.pinned ? 'unpin' : 'pin'}">${icon('pin', 'sm')}${d.pinned ? 'Unpin from taskbar' : 'Pin to taskbar'}</button>
          <button class="btn ghost" data-dc="location">${icon('folder', 'sm')}Open file location</button>
        </div>
      </div>
    </div>
    <div class="opts">
      <div class="glass opt">${icon('bell', 'lg')}<div class="txt"><b>Discord status notifications</b><span>A Windows notification when Discord starts or closes.${n.permission !== 'granted' ? ' Requires your permission.' : ''}</span></div>
        <label class="switch"><input type="checkbox" id="dcNotify" ${n.permission === 'granted' && n.discord ? 'checked' : ''}><span></span></label></div>
      <div class="glass opt">${icon('pin', 'lg')}<div class="txt"><b>Taskbar</b><span>${d.pinned ? 'Pinned to the PurpleOS taskbar. Drag it to reorder.' : 'Pin Discord for one-click access.'}</span></div>
        <label class="switch"><input type="checkbox" id="dcPin" ${d.pinned ? 'checked' : ''}><span></span></label></div>
    </div>
    <div class="glass note-box">${icon('shield')}<div>PurpleOS only checks whether Discord's process is running and controls its window like the Windows taskbar does.
      It never reads messages, tokens, passwords or account data, never injects code and never modifies Discord's installation.</div></div>`;
}

const BOARDS = [
  { name: 'Green', light: '#ebecd0', dark: '#739552' }, { name: 'Wood', light: '#f0d9b5', dark: '#b58863' },
  { name: 'Blue', light: '#dee3e6', dark: '#8ca2ad' }, { name: 'Purple', light: '#e9d5ff', dark: '#7c3aed' },
  { name: 'Night', light: '#9ca3af', dark: '#374151' }, { name: 'Coral', light: '#fde2e4', dark: '#e07a8b' },
];
const TZ_POPULAR = ['system', 'Europe/Moscow', 'Europe/Kaliningrad', 'Europe/Samara', 'Asia/Yekaterinburg', 'Asia/Omsk', 'Asia/Novosibirsk',
  'Asia/Krasnoyarsk', 'Asia/Irkutsk', 'Asia/Yakutsk', 'Asia/Vladivostok', 'Asia/Magadan', 'Asia/Kamchatka', 'Europe/Minsk', 'Europe/Kyiv',
  'Asia/Almaty', 'Asia/Tashkent', 'Europe/London', 'Europe/Berlin', 'Europe/Istanbul', 'Asia/Dubai', 'Asia/Tokyo', 'America/New_York', 'America/Los_Angeles', 'UTC'];
function tzName(z) {
  if (z === 'system') return `System (${Intl.DateTimeFormat().resolvedOptions().timeZone})`;
  let off = '';
  try { off = new Intl.DateTimeFormat('en-US', { timeZone: z, timeZoneName: 'shortOffset' }).formatToParts(new Date()).find((p) => p.type === 'timeZoneName').value.replace('GMT', 'UTC'); } catch { /* */ }
  return `${z.replace(/_/g, ' ')} (${off === 'UTC' ? 'UTC+0' : off})`;
}
function tzOptions(sel) {
  let all = [];
  try { all = Intl.supportedValuesOf('timeZone'); } catch { /* old engine */ }
  const opt = (z) => `<option value="${esc(z)}" ${z === sel ? 'selected' : ''}>${esc(tzName(z))}</option>`;
  return `<optgroup label="Popular">${TZ_POPULAR.map(opt).join('')}</optgroup>
    <optgroup label="All time zones">${all.filter((z) => !TZ_POPULAR.includes(z)).map(opt).join('')}</optgroup>`;
}

function renderSettings() {
  const c = store.config;
  const s = store.library.stats || {};
  const hidden = store.library.apps.filter((a) => a.hidden);
  const perm = c.notifications.permission;
  view.innerHTML = `
    <div class="set-grid">
      <div class="glass set-card">
        <h3>${icon('search')}Application detection</h3>
        <dl class="kv">
          <dt>Registered Start apps</dt><dd>${s.startApps ?? '—'}</dd>
          <dt>Start Menu & Desktop shortcuts</dt><dd>${s.shortcuts ?? '—'}</dd>
          <dt>Installed packages (Appx)</dt><dd>${s.packages ?? '—'}</dd>
          <dt>Installed programs info</dt><dd>${s.installedPrograms ?? '—'}</dd>
          <dt>App Paths / execution aliases</dt><dd>${s.appPaths ?? '—'} / ${s.aliases ?? '—'}</dd>
          <dt>Installed Steam games</dt><dd>${s.steamGames ?? '—'}</dd>
          <dt>Verified apps</dt><dd>${store.library.apps.length}</dd>
          <dt>Last scan</dt><dd>${store.library.scannedAt ? `${new Date(store.library.scannedAt).toLocaleString()} (${(store.library.scanMs / 1000).toFixed(1)} s)` : '—'}</dd>
        </dl>
        <div class="set-row"><button class="btn primary" id="setRescan">${icon('refresh', 'sm')}Rescan now</button><button class="btn" id="addAppBtn3">${icon('plus', 'sm')}Add app (.exe / .lnk)</button></div>
      </div>
      <div class="glass set-card">
        <h3>${icon('folder')}Your app folders</h3>
        <div style="font-size:12.5px;color:var(--muted)">PurpleOS also looks for apps and shortcuts in folders you choose (2 levels deep). Nothing else on your drives is scanned.</div>
        ${c.userFolders.length ? c.userFolders.map((f) => `<div class="folder">${icon('folder', 'sm')}<span title="${esc(f)}">${esc(f)}</span><button class="btn ghost icon-only" data-rmfolder="${esc(f)}" title="Remove folder">${icon('x', 'sm')}</button></div>`).join('') : ''}
        <div><button class="btn" id="addFolderBtn2">${icon('plus', 'sm')}Add folder</button></div>
      </div>
      <div class="glass set-card">
        <h3>${icon('layers')}Taskbar & appearance</h3>
        <div class="set-row"><div class="txt">PurpleOS taskbar<span>Off = the normal Windows taskbar is used. You can also right-click the PurpleOS taskbar to turn it off.</span></div>
          <label class="switch"><input type="checkbox" data-setting="taskbarEnabled" ${c.taskbarEnabled !== false ? 'checked' : ''}><span></span></label></div>
        <div class="set-row"><div class="txt">Center taskbar icons<span>Start and apps in the middle of the taskbar, dock style.</span></div>
          <label class="switch"><input type="checkbox" data-setting="taskbarCentered" ${c.taskbarCentered !== false ? 'checked' : ''}><span></span></label></div>
        <div class="set-row"><div class="txt">Cover the Windows taskbar<span>The PurpleOS taskbar sits exactly on top of the Windows taskbar. Windows' own taskbar is left untouched underneath; turn this off to see it again.</span></div>
          <label class="switch"><input type="checkbox" data-setting="coverWindowsTaskbar" ${c.coverWindowsTaskbar ? 'checked' : ''}><span></span></label></div>
        <div class="set-row"><div class="txt">Reserve screen space<span>When not covering: maximized windows stop above the PurpleOS taskbar (standard Windows AppBar).</span></div>
          <label class="switch"><input type="checkbox" data-setting="reserveSpace" ${c.reserveSpace ? 'checked' : ''}><span></span></label></div>
        <div class="set-row"><div class="txt">Glass blur behind taskbar<span>Windows 10 blur-behind effect. Applies on next start.</span></div>
          <label class="switch"><input type="checkbox" data-setting="blur" ${c.blur ? 'checked' : ''}><span></span></label></div>
        <div class="set-row"><div class="txt">Start PurpleOS with Windows<span>Opens PurpleOS automatically when you sign in to your PC (Task Manager → Startup shows it too).</span></div>
          <label class="switch"><input type="checkbox" id="autoStart" ${store.env.autoStart ? 'checked' : ''}><span></span></label></div>
        <div class="set-row"><div class="txt">Open the Hub when PurpleOS starts</div>
          <label class="switch"><input type="checkbox" data-setting="hubOnStart" ${c.hubOnStart ? 'checked' : ''}><span></span></label></div>
      </div>
      <div class="glass set-card">
        <h3>${icon('globe')}Language</h3>
        <div class="set-row"><div class="txt">Interface language</div>
          <select class="sel" id="langSel">${LANGUAGES.map(([code, name]) => `<option value="${code}" ${(c.language || 'en') === code ? 'selected' : ''}>${esc(name)}</option>`).join('')}</select></div>
      </div>
      <div class="glass set-card">
        <h3>${icon('palette2')}Colour</h3>
        <div style="font-size:12.5px;color:var(--muted)">Re-tints the whole PurpleOS interface: Hub, taskbar, menus, widgets.</div>
        <div class="swatches">${ACCENTS.map(([n, hex]) => `<button class="swatch ${(c.accent || '#a855f7').toLowerCase() === hex ? 'on' : ''}" data-accent="${hex}" title="${n}" style="--sw:${hex}"></button>`).join('')}
          ${(c.savedAccents || []).map((hex) => `<button class="swatch saved ${(c.accent || '').toLowerCase() === hex ? 'on' : ''}" data-accent="${esc(hex)}" title="Your colour ${esc(hex)} (right-click to delete)" style="--sw:${esc(hex)}"></button>`).join('')}
          <label class="swatch custom" title="Pick and save your own colour" style="--sw:${esc(c.accent || '#a855f7')}">
            <input type="color" id="accentPick" value="${esc(c.accent || '#a855f7')}">${icon('plus', 'sm')}</label></div>
        <div style="font-size:11.5px;color:var(--dim)">Colours you pick with + are saved here. Right-click a saved colour to delete it.</div>
      </div>
      <div class="glass set-card">
        <h3>${icon('chess')}Chess board</h3>
        <div class="boards">${[...BOARDS, ...(c.savedBoards || []).map((b, i) => ({ ...b, name: `Saved ${i + 1}`, saved: i }))].map((b) => {
          const on = (c.chessBoard || {}).light === b.light && (c.chessBoard || {}).dark === b.dark;
          return `<button class="board-sw ${on ? 'on' : ''} ${b.saved != null ? 'saved' : ''}" data-board="${esc(b.light)}|${esc(b.dark)}" ${b.saved != null ? `data-saved-board="${b.saved}"` : ''} title="${esc(b.name)}${b.saved != null ? ' (right-click to delete)' : ''}"
            style="--bl:${esc(b.light)};--bd:${esc(b.dark)}"><i></i><i></i><i></i><i></i><span>${esc(b.name)}</span></button>`;
        }).join('')}</div>
        <div class="set-row"><div class="txt">Your own colours<span>Light and dark squares. "Save" keeps them in the list above.</span></div>
          <input type="color" class="cpick" id="boardLight" value="${esc((c.chessBoard || {}).light || '#ebecd0')}" title="Light squares">
          <input type="color" class="cpick" id="boardDark" value="${esc((c.chessBoard || {}).dark || '#739552')}" title="Dark squares">
          <button class="btn" id="saveBoard">${icon('plus', 'sm')}Save</button></div>
      </div>
      <div class="glass set-card">
        <h3>${icon('clock')}Clock</h3>
        <div class="set-row"><div class="txt">Time zone<span>Used by the taskbar clock, calendar and Hub. Now: ${esc(tzLabel())}</span></div>
          <select class="sel" id="tzSel">${tzOptions(c.clockTz || 'system')}</select></div>
        <div class="set-row"><div class="txt">Time format</div>
          <div class="seg">${[['windows', 'As in Windows'], ['24', '24-hour'], ['12', '12-hour']].map(([v, l]) => `<button data-clockfmt="${v}" class="${(c.clockFormat || 'windows') === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>
        <div class="set-row"><div class="txt">Show seconds on the taskbar</div>
          <label class="switch"><input type="checkbox" data-setting="clockSeconds" ${c.clockSeconds ? 'checked' : ''}><span></span></label></div>
        <div class="set-row"><div class="txt">Preview</div><b class="clock-prev">${esc(fmtTime())} · ${esc(fmtDate())}</b></div>
      </div>
      <div class="glass set-card">
        <h3>${icon('sparkles')}Effects & widgets</h3>
        <div class="set-row"><div class="txt">Show FPS counter<span>Top-left corner. Measures how smoothly Windows is drawing the screen right now (frames per second, with your monitor's ${esc(String(store.env.refreshHz || '?'))} Hz refresh rate). A game's own FPS needs admin-level tracing or hooks into the game, which PurpleOS doesn't do.</span></div>
          <label class="switch"><input type="checkbox" data-setting="showFps" ${c.showFps ? 'checked' : ''}><span></span></label></div>
        <div class="set-row"><div class="txt">Win key opens PurpleOS search<span>Tap Win for PurpleOS search. Hold Win for 3 seconds to open the normal Windows Start menu. Win+D, Win+E and other shortcuts keep working.</span></div>
          <label class="switch"><input type="checkbox" data-setting="winKeySearch" ${c.winKeySearch !== false ? 'checked' : ''}><span></span></label></div>
        <div class="set-row"><div class="txt">Game sounds<span>Moves, captures and checks in Chess; cards and chips in Poker.</span></div>
          <label class="switch"><input type="checkbox" data-setting="gameSounds" ${c.gameSounds !== false ? 'checked' : ''}><span></span></label></div>
        <div class="set-row"><div class="txt">macOS-style minimize animation<span>Windows fly into their taskbar icon when minimized and back out when restored.</span></div>
          <label class="switch"><input type="checkbox" data-setting="genie" ${c.genie !== false ? 'checked' : ''}><span></span></label></div>
        <div class="set-row"><div class="txt">Music player widget<span>Appears bottom-right while Spotify or Yandex Music is open.</span></div>
          <label class="switch"><input type="checkbox" data-setting="mediaWidget" ${c.mediaWidget !== false ? 'checked' : ''}><span></span></label></div>
      </div>
      <div class="glass set-card">
        <h3>${icon('folder')}PurpleOS folders</h3>
        <div class="set-row"><div class="txt">Program folder<span>Where PurpleOS itself is installed.</span></div>
          <button class="btn" data-openfolder="app">${icon('folder', 'sm')}Open</button></div>
        <div class="set-row"><div class="txt">Settings & cache folder<span>Your PurpleOS settings, app list and icon cache.</span></div>
          <button class="btn" data-openfolder="data">${icon('folder', 'sm')}Open</button></div>
      </div>
      <div class="glass set-card">
        <h3>${icon('bell')}Notifications</h3>
        <div class="set-row"><div class="txt">Windows notifications<span>${perm === 'granted' ? 'Allowed. PurpleOS added a PurpleOS shortcut to your Start menu so Windows 10 can show its notifications.' : 'Not allowed. Notifications stay inside PurpleOS.'}</span></div>
          ${perm === 'granted' ? '<button class="btn" id="revoke">Turn off</button>' : '<button class="btn primary" id="grant">Allow…</button>'}</div>
        <div class="set-row"><div class="txt">Discord started / closed</div>
          <label class="switch"><input type="checkbox" data-notify="discord" ${c.notifications.discord ? 'checked' : ''}><span></span></label></div>
        <div class="set-row"><div class="txt">Pinned apps started / closed</div>
          <label class="switch"><input type="checkbox" data-notify="appEvents" ${c.notifications.appEvents ? 'checked' : ''}><span></span></label></div>
        <div class="set-row"><div class="txt">Message sound<span>A short sound when a friend or player sends you a private message.</span></div>
          <label class="switch"><input type="checkbox" data-setting="msgSound" ${c.msgSound !== false ? 'checked' : ''}><span></span></label></div>
      </div>
      <div class="glass set-card">
        <h3>${icon('remove')}Removed from library</h3>
        <div style="font-size:12.5px;color:var(--muted)">These apps are still installed on Windows; they're only hidden in PurpleOS.</div>
        ${hidden.length ? hidden.map((a) => `<div class="hidden-app">${appIcon(a, 26)}<span>${esc(a.name)}</span><button class="btn" data-unhide="${a.id}">Restore</button></div>`).join('') : '<div style="color:var(--dim);font-size:13px">Nothing removed.</div>'}
      </div>
      <div class="glass set-card">
        <h3>${icon('info')}About PurpleOS</h3>
        <dl class="kv">
          <dt>Version</dt><dd>${esc(store.env.version)}</dd>
          <dt>System</dt><dd>${esc(store.env.os)} (Windows 10 build ${esc(store.env.build)})</dd>
          <dt>Shortcuts</dt><dd>${store.env.startHotkey ? `${esc(store.env.startHotkey)} — Start · ` : ''}Ctrl+K — search</dd>
        </dl>
        <div style="font-size:12.5px;color:var(--muted)">PurpleOS runs alongside Windows Explorer and never replaces it, edits system files, or changes installed apps.</div>
        <div style="display:flex;gap:10px;flex-wrap:wrap"><button class="btn primary" id="creditsBtn">${icon('heart', 'sm')}Credits</button>
          <button class="btn danger" id="exitBtn2">${icon('power', 'sm')}Exit PurpleOS</button></div>
      </div>
    </div>`;
}

// ------------------------------------------------------------ interactions
view.addEventListener('click', async (e) => {
  const t = e.target;
  const nav = t.closest('[data-nav]');
  if (nav) { go(nav.dataset.nav); return; }
  const cat = t.closest('[data-cat]');
  if (cat) { ui.category = cat.dataset.cat; renderView(); return; }
  const fav = t.closest('[data-fav]');
  if (fav) { e.stopPropagation(); const a = store.app(fav.dataset.fav); P.action(a.favorite ? 'unfavorite' : 'favorite', { id: a.id }); return; }
  const menu = t.closest('[data-menu]');
  if (menu) { e.stopPropagation(); const r = menu.getBoundingClientRect(); openMenu(menu.dataset.menu, r.right - 230, r.bottom + 6); return; }
  const l = t.closest('[data-launch]');
  if (l) { e.stopPropagation(); return openApp(l.dataset.launch); }
  const win = t.closest('[data-win]');
  if (win) { const hwnd = Number(win.closest('[data-hwnd]').dataset.hwnd); return P.action(win.dataset.win, { hwnd }); }
  const row = t.closest('.run-row[data-hwnd]');
  if (row) return P.action('focus', { hwnd: Number(row.dataset.hwnd) });
  const dc = t.closest('[data-dc]');
  if (dc) { const d = discordApp(); return runAction(dc.dataset.dc, d.id); }
  const c = t.closest('.card[data-id]');
  if (c) return openApp(c.dataset.id);
  const si = t.closest('[data-steam-install]');
  if (si) { e.stopPropagation(); P.action('steamInstall', { appId: si.dataset.steamInstall }); toast('Steam is opening the install window…'); return; }
  const gm = t.closest('.game[data-game]');
  if (gm) return openApp(gm.dataset.game);

  if (t.closest('#addFolderBtn, #addFolderBtn2')) return P.addFolder();
  if (t.closest('#addAppBtn, #addAppBtn2, #addAppBtn3')) return P.addApp();
  if (t.closest('#setRescan, #dcRescan')) return P.rescan();
  if (t.closest('#grant')) return askNotificationPermission();
  if (t.closest('#revoke')) return P.revokeNotifications();
  if (t.closest('#exitBtn2')) return confirmExit();
  if (t.closest('#creditsBtn')) return showCredits();
  if (t.closest('#heroWx')) return P.flyout('weather', { align: 'right' });
  if (t.closest('#heroNews')) return showNews();
  const nl = t.closest('[data-link]');
  if (nl) return P.openLink(nl.dataset.link);
  const bd = t.closest('[data-board]');
  if (bd) { const [light, dark] = bd.dataset.board.split('|'); return P.setSetting('chessBoard', { light, dark }); }
  if (t.closest('#saveBoard')) {
    const b = store.config.chessBoard || {};
    const list = (store.config.savedBoards || []).filter((x) => !(x.light === b.light && x.dark === b.dark));
    return P.setSetting('savedBoards', [...list, { light: b.light, dark: b.dark }].slice(-8));
  }
  const of = t.closest('[data-openfolder]');
  if (of) return P.openFolder(of.dataset.openfolder);
  const sw = t.closest('[data-accent]');
  if (sw) return P.setSetting('accent', sw.dataset.accent);
  const h12 = t.closest('[data-hour12]');
  if (h12) return P.setSetting('clockHour12', h12.dataset.hour12 === '1');
  const cf = t.closest('[data-clockfmt]');
  if (cf) return P.setSetting('clockFormat', cf.dataset.clockfmt);
  const rf = t.closest('[data-rmfolder]');
  if (rf) return P.removeFolder(rf.dataset.rmfolder);
  const uh = t.closest('[data-unhide]');
  if (uh) return P.action('unhide', { id: uh.dataset.unhide });
});

view.addEventListener('change', async (e) => {
  const t = e.target;
  if (t.dataset.setting) P.setSetting(t.dataset.setting, t.checked);
  if (t.id === 'accentPick') {
    const hex = t.value.toLowerCase();
    const saved = (store.config.savedAccents || []).filter((x) => x !== hex);
    if (!ACCENTS.some(([, h]) => h === hex)) await P.setSetting('savedAccents', [...saved, hex].slice(-12));
    P.setSetting('accent', hex);
  }
  if (t.id === 'tzSel') P.setSetting('clockTz', t.value);
  if (t.id === 'langSel') P.setSetting('language', t.value);
  if (t.id === 'autoStart') { await P.setSetting('autoStart', t.checked); store.env.autoStart = await P.autoStart(); t.checked = store.env.autoStart; }
  if (t.id === 'boardLight' || t.id === 'boardDark') {
    P.setSetting('chessBoard', { ...(store.config.chessBoard || {}), [t.id === 'boardLight' ? 'light' : 'dark']: t.value.toLowerCase() });
  }
  if (t.dataset.notify) P.setNotifyPref(t.dataset.notify, t.checked);
  if (t.id === 'dcPin') P.action(t.checked ? 'pin' : 'unpin', { id: discordApp().id });
  if (t.id === 'dcNotify') {
    if (!t.checked) { P.setNotifyPref('discord', false); return; }
    if (store.config.notifications.permission !== 'granted') {
      t.checked = false;
      const ok = await askNotificationPermission();
      if (!ok) return;
    }
    P.setNotifyPref('discord', true);
  }
});

view.addEventListener('contextmenu', (e) => {
  const sb = e.target.closest('[data-saved-board]');
  if (sb) { e.preventDefault(); P.setSetting('savedBoards', (store.config.savedBoards || []).filter((_, i) => i !== Number(sb.dataset.savedBoard))); return; }
  const sv = e.target.closest('.swatch.saved');
  if (sv) { e.preventDefault(); P.setSetting('savedAccents', (store.config.savedAccents || []).filter((x) => x !== sv.dataset.accent)); return; }
  const c = e.target.closest('.card[data-id], .game[data-game]');
  if (!c) return;
  e.preventDefault();
  openMenu(c.dataset.id || c.dataset.game, e.clientX, e.clientY);
});

// Drag a card onto the PurpleOS taskbar to pin it.
view.addEventListener('dragstart', (e) => {
  const c = e.target.closest('.card[data-id]');
  if (!c) return;
  e.dataTransfer.setData('text/plain', DRAG_PREFIX + c.dataset.id);
  e.dataTransfer.effectAllowed = 'copy';
});
// Drop .exe / .lnk files from Explorer to add them.
document.addEventListener('dragover', (e) => { if ([...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
document.addEventListener('drop', async (e) => {
  if (!e.dataTransfer.files.length) return;
  e.preventDefault();
  await P.addFiles(e.dataTransfer.files, false);
});

async function openApp(id) {
  const a = store.app(id);
  const st = appState(a);
  const r = await P.action(st.wins.length ? 'activate' : 'launch', { id });
  if (r && r.ok === false) toast(r.error, { error: true, detail: r.detail });
  else if (!st.wins.length) toast(`Opening ${a.name}…`);
}

async function runAction(action, id) {
  const r = await P.action(action, { id });
  if (r && r.ok === false) toast(r.error, { error: true, detail: r.detail });
}

function openMenu(id, x, y) {
  const a = store.app(id);
  if (!a) return;
  const st = appState(a);
  const items = [
    st.wins.length ? ['activate', 'window', `Switch to ${a.name}`] : ['launch', 'play', `Open ${a.name}`],
    ...(st.wins.length ? [['launch', 'plus', 'Open new instance'], ['minimizeAll', 'minus', 'Minimize windows']] : []),
    null,
    [a.favorite ? 'unfavorite' : 'favorite', 'star', a.favorite ? 'Remove from Favorites' : 'Add to Favorites'],
    [a.pinned ? 'unpin' : 'pin', 'pin', a.pinned ? 'Unpin from taskbar' : 'Pin to taskbar'],
    ['location', 'folder', 'Open file location'],
    ['details', 'info', 'Details'],
    null,
    ['hide', 'remove', 'Remove from PurpleOS library', true],
    ...(a.uninstall ? [['uninstall', 'x', a.uninstall === 'steam' ? 'Uninstall (Steam)…' : a.uninstall === 'settings' ? 'Uninstall in Windows Settings…' : 'Uninstall…', true]] : []),
  ];
  closeLayer();
  const m = document.createElement('div');
  m.className = 'menu';
  m.innerHTML = items.map((it) => (it ? `<button class="menu-item ${it[3] ? 'danger' : ''}" data-act="${it[0]}">${icon(it[1], 'sm')}<span class="label">${esc(it[2])}</span></button>` : '<div class="menu-sep"></div>')).join('');
  layer.appendChild(m);
  const r = m.getBoundingClientRect();
  m.style.left = `${Math.max(8, Math.min(x, innerWidth - r.width - 8))}px`;
  m.style.top = `${Math.max(8, Math.min(y, innerHeight - r.height - 8))}px`;
  m.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    closeLayer();
    if (b.dataset.act === 'details') return showDetails(a);
    if (b.dataset.act === 'uninstall') {
      const how = a.uninstall === 'steam' ? 'Steam will ask you to confirm and then remove the game files.'
        : a.uninstall === 'settings' ? 'Windows Settings opens on Apps & features, where you can uninstall it.'
          : `The app's own uninstaller starts. It may ask for confirmation or administrator rights.`;
      if (!await confirmDialog(`Uninstall ${a.name}?`, `This removes ${a.name} from your PC (not just from PurpleOS). ${how}`, 'Uninstall')) return;
    }
    if (b.dataset.act === 'hide') {
      if (!await confirmDialog(`Remove ${a.name} from PurpleOS?`, `${a.name} stays installed on Windows. It is only hidden from your PurpleOS library, and you can restore it in Settings.`, 'Remove from library')) return;
    }
    runAction(b.dataset.act, a.id);
  });
}

function closeLayer() { layer.innerHTML = ''; }
document.addEventListener('mousedown', (e) => { if (!e.target.closest('#layer .menu, #layer .modal')) { if (layer.querySelector('.menu')) closeLayer(); } });
window.addEventListener('blur', () => { if (layer.querySelector('.menu')) closeLayer(); });

function modal(html) {
  closeLayer();
  const s = document.createElement('div');
  s.className = 'scrim';
  s.innerHTML = `<div class="modal">${html}</div>`;
  layer.appendChild(s);
  return s;
}

function confirmDialog(title, text, okLabel = 'OK') {
  return new Promise((resolve) => {
    const s = modal(`<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="foot"><button class="btn" data-r="0">Cancel</button><button class="btn primary" data-r="1">${esc(okLabel)}</button></div>`);
    s.addEventListener('click', (e) => {
      const b = e.target.closest('[data-r]');
      if (b || e.target === s) { closeLayer(); resolve(b ? b.dataset.r === '1' : false); }
    });
  });
}

async function askNotificationPermission() {
  const ok = await confirmDialog('Allow Windows notifications?',
    'PurpleOS will show standard Windows 10 notifications for app status changes (for example when Discord starts or closes). To do that, it adds a "PurpleOS" shortcut to your Start menu. You can turn this off at any time in Settings, which removes the shortcut.',
    'Allow notifications');
  if (ok) await P.grantNotifications();
  return ok;
}

async function confirmExit() {
  if (await confirmDialog('Exit PurpleOS?', 'The PurpleOS taskbar and Hub will close and the reserved screen space is released. Your apps keep running and Windows stays exactly as it was.', 'Exit PurpleOS')) P.exit();
}

// City news (Bing News for the city shown on the taskbar), opened from Home
async function showNews() {
  const s = modal(`<h2>${icon('globe')}<span>City news</span></h2><div class="news-list"><div class="news-load"><span class="spinner"></span>Loading…</div></div>
    <div class="foot"><span class="news-src">Bing News</span><button class="btn" data-x>Close</button></div>`);
  s.querySelector('.modal').classList.add('news-modal');
  s.addEventListener('click', (e) => {
    if (e.target === s || e.target.closest('[data-x]')) { closeLayer(); return; }
    const a = e.target.closest('[data-link]');
    if (a) P.openLink(a.dataset.link);
  });
  const r = await P.news();
  const list = s.querySelector('.news-list');
  if (!list) return;
  if (r.city) s.querySelector('h2 span').textContent = `News: ${r.city}`;
  if (r.error || !r.items || !r.items.length) {
    list.innerHTML = `<div class="news-load">${esc(r.error ? `Couldn't load news (${r.error}).` : 'No news found for this city right now.')}</div>`;
    return;
  }
  const ago = (d) => { if (!d) return ''; const m = Math.round((Date.now() - d) / 60000); return m < 60 ? `${m} min` : m < 1440 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} d`; };
  list.innerHTML = r.items.map((n) => `<button class="news-item" data-link="${esc(n.link)}" title="${esc(n.link)}">
    <b>${esc(n.title)}</b>${n.summary ? `<span class="sum">${esc(n.summary)}</span>` : ''}
    <span class="meta">${esc(n.source)}${n.date ? ` · ${ago(n.date)}` : ''} ${icon('external', 'sm')}</span></button>`).join('');
}

function showCredits() {
  const s = modal(`
    <div class="credits">
      <img src="../../../assets/icon.png" alt="" width="72" height="72">
      <h2>Credits</h2>
      <p class="credits-line">Made by pdv0(purpleedev) and Claude (only in github!)</p>
      <div class="foot" style="justify-content:center"><button class="btn primary" data-x>Close</button></div>
    </div>`);
  s.addEventListener('click', (e) => { if (e.target === s || e.target.closest('[data-x]')) closeLayer(); });
}

function showDetails(a) {
  const st = appState(a);
  const s = modal(`
    <h2>${appIcon(a, 48)}<span>${esc(a.name)}</span></h2>
    <div style="margin:6px 0 16px;display:flex;gap:6px;flex-wrap:wrap"><span class="pill">${icon(CATEGORY_ICONS[a.category] || 'box', 'sm')}${esc(a.category)}</span>
      <span class="pill ${st.running ? 'ok' : 'off'}"><span class="dot"></span>${st.running ? 'Running' : 'Not running'}</span>
      ${a.known ? `<span class="pill">${icon('check', 'sm')}Verified featured app</span>` : ''}</div>
    <dl class="kv">
      <dt>Install path</dt><dd>${esc(a.installPath || '—')}</dd>
      <dt>Executable</dt><dd>${esc(a.exePath || '— (managed by Windows)')}</dd>
      <dt>Launch method</dt><dd>${esc(LAUNCH_LABEL[a.launchType] || a.launchType)}</dd>
      <dt>Launch target</dt><dd>${esc(a.launchTarget || '—')}</dd>
      <dt>Detected via</dt><dd>${esc((a.sources || []).map((x) => SOURCE_LABEL[x] || x).join(', '))}</dd>
      <dt>Open windows</dt><dd>${st.wins.length}</dd>
    </dl>
    <div class="foot"><button class="btn" data-x>Close</button><button class="btn primary" data-open>${icon('play', 'sm')}${st.wins.length ? 'Switch to' : 'Open'}</button></div>`);
  s.addEventListener('click', (e) => {
    if (e.target === s || e.target.closest('[data-x]')) closeLayer();
    if (e.target.closest('[data-open]')) { closeLayer(); openApp(a.id); }
  });
}

function toast(msg, { error = false, detail = '' } = {}) {
  const t = document.createElement('div');
  t.className = `toast ${error ? 'err' : ''}`;
  t.innerHTML = `${icon(error ? 'alert' : 'check')}<div><b>${esc(msg)}</b>${detail ? `<div class="d">${esc(detail)}</div>` : ''}</div>`;
  $('toasts').appendChild(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 320); }, error ? 6500 : 2600);
}

// ------------------------------------------------------------ live updates
function patchGames() {
  for (const el of view.querySelectorAll('.game[data-game]')) {
    const a = store.app(el.dataset.game);
    if (!a) continue;
    const r = store.isRunning(a.id);
    if (el.classList.contains('running') === r) continue;
    el.classList.toggle('running', r);
    el.querySelector('.g-state').innerHTML = r ? '<span class="pill ok"><span class="dot pulse"></span>Playing</span>' : '<span class="pill">Steam</span>';
    el.querySelector('.g-play').innerHTML = r ? `${icon('window', 'sm')}Switch` : `${icon('play', 'sm')}Play`;
  }
}

function patchRunningInPlace() {
  // Library/home: update status dots and Open/Switch labels without re-rendering.
  const pill = document.getElementById('runPill');
  if (pill) pill.innerHTML = `${icon('activity', 'sm')}${store.running.running.length} running`;
  for (const c of view.querySelectorAll('.card[data-id]')) {
    const a = store.app(c.dataset.id);
    if (!a) continue;
    const st = appState(a);
    const s = c.querySelector('.state');
    const want = st.running ? '<span class="run-dot" title="Running"></span>' : '';
    if (s.innerHTML !== want) s.innerHTML = want;
    const b = c.querySelector('[data-launch]');
    const label = st.wins.length ? `${icon('window', 'sm')}Switch` : `${icon('play', 'sm')}Open`;
    if (b && b.innerHTML !== label) b.innerHTML = label;
  }
}

store.subscribe((kind) => {
  if (kind === 'running') {
    renderRail();
    tickGreeting();
    if (ui.view === 'games') { patchGames(); return; }
    if (ui.view === 'library' || ui.view === 'home') {
      patchRunningInPlace();
      if (ui.view === 'home') { const d = view.querySelector('[data-nav="discord"].stat-card'); if (d) d.innerHTML = discordStatCard(); }
    } else if (!['settings', 'chess', 'poker', 'profile', 'moderation', 'messages'].includes(ui.view)) { // games/online keep their own state
      view.classList.add('no-anim');
      if (!layer.querySelector('.modal')) renderView();
    }
    return;
  }
  if (kind === 'weather') { renderHeroWeather(); return; }
  if (kind === 'library') { renderRescan(); renderRail(); if (!['chess', 'poker', 'profile', 'moderation', 'messages'].includes(ui.view)) { view.classList.add('no-anim'); renderView(); } }
  if (kind === 'config' && (ui.view === 'settings' || ui.view === 'discord')) { view.classList.add('no-anim'); renderView(); }
  if (kind === 'config' && ui.view === 'chess') chessConfigChanged();
  if (kind === 'system') renderRail();
});

const style = document.createElement('style');
style.textContent = '.view.no-anim > * { animation: none !important; }';
document.head.appendChild(style);

// ---- PurpleOS online (profiles, moderation, chess with friends) ----
await initCloud({
  root: view, P, icon, esc, toast, t, confirmDialog, modal, closeLayer, go,
  locale: () => currentLocale(), getConfig: () => store.config,
  onUnread: (n) => { if (n !== msgCount) { msgCount = n; renderRail(); } },
  onState: async (cs) => {
    if (cs.isModerator) { try { const q = await P.cloud('modQueue'); modCount = q && q.items ? q.items.length : null; } catch { /* offline */ } }
    renderRail();
    if (ui.view === 'moderation' && !cs.isModerator) go('home');
    if (ui.view === 'messages' && !cs.user) go('profile');
  },
  onChess: (ev) => { if (ev && ev.game) onlineUpdate(ev.game); },
  openOnlineGame: (game, meId) => { openOnlineGame(game, meId); go('chess'); },
});
{ const cs = cloudState(); if (cs.isModerator) { try { const q = await P.cloud('modQueue'); modCount = q && q.items ? q.items.length : null; } catch { /* offline */ } } }

renderRail();
renderRescan();
renderView();
