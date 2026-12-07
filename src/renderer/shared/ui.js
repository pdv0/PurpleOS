import { PALETTE } from './palette.js';
import { setLanguage, t, currentLocale, LANGUAGES } from './i18n.js';

export { t, currentLocale, LANGUAGES };
// PurpleOS shared UI helpers + icon set (stroke icons, 24px grid).
const P = {
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  home: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/>',
  activity: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
  sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M2 14h4M10 8h4M18 16h4"/>',
  star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
  pin: '<path d="M12 17v5"/><path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24Z"/>',
  folder: '<path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.93a2 2 0 0 1-1.66-.9l-.82-1.2A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z"/>',
  remove: '<circle cx="12" cy="12" r="10"/><path d="M8 12h8"/>',
  more: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  minus: '<path d="M5 12h14"/>',
  max: '<rect width="14" height="14" x="5" y="5" rx="2"/>',
  restore: '<rect width="12" height="12" x="8" y="8" rx="2"/><path d="M4 16V6a2 2 0 0 1 2-2h10"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  wifi: '<path d="M5 13a10 10 0 0 1 14 0"/><path d="M8.5 16.5a5 5 0 0 1 7 0"/><path d="M2 8.82a15 15 0 0 1 20 0"/><path d="M12 20h.01"/>',
  wifiOff: '<path d="m2 2 20 20"/><path d="M8.5 16.5a5 5 0 0 1 7 0"/><path d="M5 13a10 10 0 0 1 5.17-2.69"/><path d="M19 13a10 10 0 0 0-2-1.5"/><path d="M2 8.82a15 15 0 0 1 4.18-2.64"/><path d="M22 8.82a15 15 0 0 0-11.29-3.76"/><path d="M12 20h.01"/>',
  cpu: '<rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M15 2v2M15 20v2M2 15h2M2 9h2M20 15h2M20 9h2M9 2v2M9 20v2"/>',
  layers: '<path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>',
  power: '<path d="M12 2v10"/><path d="M18.4 6.6a9 9 0 1 1-12.77.04"/>',
  refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  left: '<path d="m15 18-6-6 6-6"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
  up: '<path d="m18 15-6-6-6 6"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M3 3l18 18"/><path d="M10.6 5.1A10.5 10.5 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6C3.9 8.3 2 12 2 12s3.6 7 10 7a10 10 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  send: '<path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4 20-7z"/>',
  trash: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/>',
  mute: '<path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="m22 9-6 6M16 9l6 6"/>',
  download: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>',
  chess: '<path d="M8 21h8M7 18h10l-1.2-3.5c1.5-1.2 2.2-2.8 2.2-4.5 0-1.5-.6-2.6-1.4-3.4L13.5 4 11 6l-4 3.5 1.6 1.4 2.4-1.4c-1.5 2.4-3 4.2-3.2 7"/>',
  cards: '<rect x="3" y="5" width="11" height="15" rx="2"/><path d="M14 7.5 19 9a2 2 0 0 1 1.3 2.4L17.5 21"/><path d="M8.5 10.5c-.9-1.2-2.6-.4-2 1 .4.9 2 2.3 2 2.3s1.6-1.4 2-2.3c.6-1.4-1.1-2.2-2 -1Z"/>',
  pause: '<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>',
  prev: '<path d="M19 19 9 12l10-7v14Z"/><path d="M5 5v14"/>',
  next: '<path d="m5 5 10 7-10 7V5Z"/><path d="M19 5v14"/>',
  sun: '<circle cx="12" cy="12" r="4.2"/><path d="M12 2v2.2M12 19.8V22M4.9 4.9l1.6 1.6M17.5 17.5l1.6 1.6M2 12h2.2M19.8 12H22M4.9 19.1l1.6-1.6M17.5 6.5l1.6-1.6"/>',
  moon: '<path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5a8.5 8.5 0 1 0 11 11Z"/>',
  cloud: '<path d="M7 18h10.5a4 4 0 0 0 .4-8 6 6 0 0 0-11.5 1.6A3.3 3.3 0 0 0 7 18Z"/>',
  cloudSun: '<path d="M9.5 4.5v1.3M4.6 6.4l.9.9M3 11h1.3M13.9 7.3l.9-.9"/><path d="M6.2 11.6a3.6 3.6 0 0 1 6.5-2.9"/><path d="M8.5 19h9a3.5 3.5 0 0 0 .3-7 5 5 0 0 0-9.6 1.4A2.8 2.8 0 0 0 8.5 19Z"/>',
  cloudMoon: '<path d="M13 4.2a4.3 4.3 0 0 0 4.7 5.6 4.5 4.5 0 0 1-5.2-1.4"/><path d="M7.5 19h9a3.5 3.5 0 0 0 .3-7 5 5 0 0 0-9.6 1.4A2.8 2.8 0 0 0 7.5 19Z"/>',
  rain: '<path d="M7 15h10.5a4 4 0 0 0 .4-8 6 6 0 0 0-11.5 1.6A3.3 3.3 0 0 0 7 15Z"/><path d="m8 18-1 3M12 18l-1 3M16 18l-1 3"/>',
  drizzle: '<path d="M7 15h10.5a4 4 0 0 0 .4-8 6 6 0 0 0-11.5 1.6A3.3 3.3 0 0 0 7 15Z"/><path d="M8.5 18.5v.5M12.5 18.5v.5M16.5 18.5v.5M10.5 21v.5M14.5 21v.5"/>',
  snow: '<path d="M7 15h10.5a4 4 0 0 0 .4-8 6 6 0 0 0-11.5 1.6A3.3 3.3 0 0 0 7 15Z"/><path d="M8 19h.01M12 18h.01M16 19h.01M10 21.5h.01M14 21.5h.01"/>',
  storm: '<path d="M7 15h10.5a4 4 0 0 0 .4-8 6 6 0 0 0-11.5 1.6A3.3 3.3 0 0 0 7 15Z"/><path d="m12.5 15-2.5 4h3l-2 3"/>',
  fog: '<path d="M4 9h16M3 13h18M5 17h14"/>',
  drop: '<path d="M12 3s6 6.4 6 10.5a6 6 0 0 1-12 0C6 9.4 12 3 12 3Z"/>',
  wind: '<path d="M3 9h11a3 3 0 1 0-3-3M3 15h15a3 3 0 1 1-3 3"/>',
  palette2: '<circle cx="12" cy="12" r="9"/><circle cx="8" cy="10" r="1.3"/><circle cx="12" cy="7.5" r="1.3"/><circle cx="16" cy="10" r="1.3"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  gauge: '<path d="M12 14 16 9"/><path d="M3.5 17a9 9 0 1 1 17 0"/>',
  heart: '<path d="M19 14c1.5-1.5 3-3.2 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.8 0-3 .5-4.5 2-1.5-1.5-2.7-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4 3 5.5l7 7Z"/>',
  taskbar: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 16h18M7 18h2"/>',
  center: '<path d="M4 6h16M7 12h10M4 18h16"/>',
  external: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  play: '<polygon points="7 4 20 12 7 20 7 4"/>',
  window: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M2 9h20"/><path d="M6 6.5h.01M9 6.5h.01"/>',
  battery: '<rect width="16" height="10" x="2" y="7" rx="2"/><path d="M22 11v2"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  alert: '<circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  sparkles: '<path d="M9.94 15.5A2 2 0 0 0 8.5 14.06l-6.14-1.58a.5.5 0 0 1 0-.96L8.5 9.94A2 2 0 0 0 9.94 8.5l1.58-6.14a.5.5 0 0 1 .96 0L14.06 8.5A2 2 0 0 0 15.5 9.94l6.14 1.58a.5.5 0 0 1 0 .96L15.5 14.06a2 2 0 0 0-1.44 1.44l-1.58 6.14a.5.5 0 0 1-.96 0z"/>',
  chat: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
  gamepad: '<path d="M6 12h4M8 10v4M15 13h.01M18 11h.01"/><rect width="20" height="12" x="2" y="6" rx="2"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>',
  music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  code: '<polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/>',
  palette: '<circle cx="13.5" cy="6.5" r="1"/><circle cx="17.5" cy="10.5" r="1"/><circle cx="8.5" cy="7.5" r="1"/><circle cx="6.5" cy="12.5" r="1"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.93 0 1.65-.75 1.65-1.69 0-.44-.18-.84-.44-1.13-.29-.29-.44-.65-.44-1.13a1.64 1.64 0 0 1 1.67-1.67h2c3.05 0 5.55-2.5 5.55-5.55C21.97 6.01 17.46 2 12 2z"/>',
  wrench: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
  briefcase: '<path d="M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/><rect width="20" height="14" x="2" y="6" rx="2"/>',
  box: '<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><path d="M21 12H9"/>',
  shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>',
  calendar: '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  copy: '<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  settings: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  volume: '<path d="M11 4.7a.7.7 0 0 0-1.2-.5L6.4 7.6A1.4 1.4 0 0 1 5.4 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.4a1.4 1.4 0 0 1 1 .4l3.4 3.4a.7.7 0 0 0 1.2-.5z"/><path d="M16 9a5 5 0 0 1 0 6"/><path d="M19.4 18.4a9 9 0 0 0 0-12.7"/>',
};

export function icon(name, cls = '') {
  return `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[name] || ''}</svg>`;
}

export const CATEGORY_ICONS = {
  Games: 'gamepad', Communication: 'chat', Browsers: 'globe', 'Music & Media': 'music', Creative: 'palette',
  Development: 'code', Productivity: 'briefcase', 'System & Tools': 'wrench', Other: 'box',
};
export const CATEGORY_ORDER = ['Games', 'Communication', 'Browsers', 'Music & Media', 'Creative', 'Development', 'Productivity', 'System & Tools', 'Other'];

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ---- Clock: time zone + 12/24 h from Settings (default Moscow, 24-hour) --------
export const clock = { tz: 'Europe/Moscow', hour12: false, seconds: false };
const tzOpt = () => (clock.tz && clock.tz !== 'system' ? { timeZone: clock.tz } : {});
let winClock = { hour12: false };
export function setClock(cfg, env) {
  if (env && env.winClock) winClock = env.winClock;
  if (!cfg) return;
  clock.tz = cfg.clockTz || 'system';
  const fmt = cfg.clockFormat || 'windows';
  clock.hour12 = fmt === 'windows' ? !!winClock.hour12 : fmt === '12';
  clock.seconds = !!cfg.clockSeconds;
}
export function fmtTime(d = new Date(), seconds = clock.seconds) {
  return d.toLocaleTimeString(clock.hour12 ? 'en-US' : 'ru-RU', {
    ...tzOpt(), hourCycle: clock.hour12 ? 'h12' : 'h23', hour: clock.hour12 ? 'numeric' : '2-digit', minute: '2-digit', ...(seconds ? { second: '2-digit' } : {}),
  });
}
export function fmtDate(d = new Date(), opts = { day: '2-digit', month: '2-digit', year: 'numeric' }, locale = 'ru-RU') {
  return d.toLocaleDateString(locale, { ...tzOpt(), ...opts });
}
/** "Moscow · UTC+3" style label of the clock's zone. */
export function tzLabel() {
  const name = clock.tz === 'system' ? Intl.DateTimeFormat().resolvedOptions().timeZone : clock.tz;
  let off = '';
  try { off = new Intl.DateTimeFormat('en-US', { ...tzOpt(), timeZoneName: 'shortOffset' }).formatToParts(new Date()).find((p) => p.type === 'timeZoneName').value.replace('GMT', 'UTC'); } catch { /* old ICU */ }
  return `${(name || '').split('/').pop().replace(/_/g, ' ')}${off ? ` · ${off === 'UTC' ? 'UTC+0' : off}` : ''}`;
}
/** A Date whose local getters (getHours, getDate…) read the clock zone's wall-clock time. */
export function zoneNow() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    ...tzOpt(), hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
  }).formatToParts(new Date()).map((x) => [x.type, +x.value]));
  return new Date(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
}
export const mskNow = zoneNow;

/**
 * Library apps that are running but show no window (tray apps, services, launchers).
 * An app sharing its exe with a windowed app (e.g. a Chrome profile shortcut) is not
 * "in the background" - its process is the one with the window.
 */
export function backgroundApps(store) {
  const wins = store.running.windows;
  const withWin = new Set(wins.map((w) => w.appId).filter(Boolean));
  const winExes = new Set(wins.map((w) => (w.path || '').toLowerCase()).filter(Boolean));
  return store.running.running.map((id) => store.app(id))
    .filter((a) => a && !a.hidden && !withWin.has(a.id) && !(a.exePath && winExes.has(a.exePath.toLowerCase())))
    .sort((x, y) => x.name.localeCompare(y.name));
}

// ---- Theme colour (Settings -> Colour) ---------------------------------------
// Every purple in the CSS is a --t-RRGGBB variable. A new accent rotates all their hues
// by the same amount (and scales saturation), so light/dark relationships stay intact.
const BASE_ACCENT = '#a855f7';
const FIXED = new Set(['5865f2', 'a0aaff']); // Discord brand colours stay Discord blue
export const ACCENTS = [
  ['Purple', '#a855f7'], ['Violet', '#7c5cff'], ['Blue', '#3b82f6'], ['Cyan', '#06b6d4'], ['Green', '#22c55e'],
  ['Lime', '#84cc16'], ['Gold', '#f59e0b'], ['Orange', '#f97316'], ['Red', '#ef4444'], ['Pink', '#ec4899'],
];
function hexToHsl(hex) {
  const n = parseInt(hex.replace('#', ''), 16);
  const r = ((n >> 16) & 255) / 255; const g = ((n >> 8) & 255) / 255; const b = (n & 255) / 255;
  const mx = Math.max(r, g, b); const mn = Math.min(r, g, b); const l = (mx + mn) / 2; const d = mx - mn;
  let h = 0; let s = 0;
  if (d) {
    s = d / (1 - Math.abs(2 * l - 1));
    h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60; if (h < 0) h += 360;
  }
  return [h, s, l];
}
function hslToRgb(h, s, l) {
  const c = (1 - Math.abs(2 * l - 1)) * s; const x = c * (1 - Math.abs(((h / 60) % 2) - 1)); const m = l - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [r, g, b].map((v) => Math.round((v + m) * 255));
}
let themeKey = null;
export function applyTheme(cfg) {
  const accent = (cfg && cfg.accent) || BASE_ACCENT;
  if (accent === themeKey) return;
  themeKey = accent;
  const [h0, s0] = hexToHsl(BASE_ACCENT);
  const [h1, s1] = hexToHsl(accent);
  const dh = h1 - h0;
  const sk = Math.max(0.15, Math.min(1.6, s1 / s0));
  const root = document.documentElement.style;
  root.setProperty('--logo-hue', `${Math.round(dh)}deg`); // the logo image follows the colour too
  for (const k of PALETTE) {
    if (FIXED.has(k)) continue;
    if (accent.toLowerCase() === BASE_ACCENT) { root.removeProperty(`--t-${k}`); continue; }
    const [h, s, l] = hexToHsl(k);
    root.setProperty(`--t-${k}`, hslToRgb((h + dh + 360) % 360, Math.min(1, s * sk), l).join(' '));
  }
}

// ---- Weather helpers (WMO weather codes from Open-Meteo) -----------------------
export function weatherInfo(code, day = true) {
  const c = Number(code);
  if (c === 0) return { label: day ? 'Clear' : 'Clear night', icon: day ? 'sun' : 'moon', sky: day ? 'clear' : 'night' };
  if (c <= 2) return { label: 'Partly cloudy', icon: day ? 'cloudSun' : 'cloudMoon', sky: day ? 'partly' : 'night' };
  if (c === 3) return { label: 'Cloudy', icon: 'cloud', sky: 'cloudy' };
  if (c === 45 || c === 48) return { label: 'Fog', icon: 'fog', sky: 'cloudy' };
  if (c >= 51 && c <= 57) return { label: 'Drizzle', icon: 'drizzle', sky: 'rain' };
  if ((c >= 61 && c <= 67) || (c >= 80 && c <= 82)) return { label: c >= 80 ? 'Showers' : 'Rain', icon: 'rain', sky: 'rain' };
  if ((c >= 71 && c <= 77) || c === 85 || c === 86) return { label: 'Snow', icon: 'snow', sky: 'snow' };
  if (c >= 95) return { label: 'Thunderstorm', icon: 'storm', sky: 'storm' };
  return { label: 'Weather', icon: 'cloud', sky: 'cloudy' };
}
export const deg = (v) => (v == null || Number.isNaN(v) ? '--' : `${Math.round(v)}°`);

export function appIcon(app, size = 40) {
  if (app && app.icon) return `<img class="app-icon" src="${esc(app.icon)}" data-name="${esc(app.name || "")}" width="${size}" height="${size}" alt="" loading="lazy" draggable="false">`;
  const letter = esc(((app && app.name) || '?').trim().charAt(0).toUpperCase());
  return `<div class="app-icon letter" style="width:${size}px;height:${size}px;font-size:${Math.round(size * 0.45)}px">${letter}</div>`;
}

export function h(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

export function timeAgo(t) {
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 45) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return new Date(t).toLocaleDateString();
}

export function shortPath(p, max = 54) {
  if (!p) return '';
  if (p.length <= max) return p;
  const parts = p.split('\\');
  return `${parts.slice(0, 2).join('\\')}\\…\\${parts.slice(-2).join('\\')}`;
}

export function debounce(fn, ms) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

export const LAUNCH_LABEL = {
  shortcut: 'Start Menu shortcut', exe: 'Executable', appsfolder: 'Registered app (AppUserModelID)', protocol: 'Registered URL protocol',
};
export const SOURCE_LABEL = {
  registration: 'Windows app registration', shortcut: 'Start Menu', 'desktop-shortcut': 'Desktop shortcut', packages: 'Installed packages',
  'user-folder': 'Your folder', 'user-added': 'Added by you', 'known-location': 'Known install location',
};

/** Shared store: keeps the latest state pushed by the main process. */
export async function createStore() {
  const listeners = new Set();
  const s = await window.purple.snapshot();
  const store = {
    ...s,
    running: s.running,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    emit(kind) { for (const fn of listeners) fn(kind); },
    app(id) { return store.library.apps.find((a) => a.id === id); },
    isRunning(id) { return store.running.running.includes(id); },
    windowsOf(id) { return store.running.windows.filter((w) => w.appId === id); },
  };
  window.purple.on('library', (l) => { store.library = l; store.emit('library'); });
  window.purple.on('running', (r) => { store.running = r; store.emit('running'); });
  setClock(s.config, s.env);
  applyTheme(s.config);
  setLanguage(s.config.language);
  window.purple.on('config', (c) => { store.config = c; setClock(c); applyTheme(c); setLanguage(c.language); store.emit('config'); });
  window.purple.on('notifications', (n) => { store.notifications = n; store.emit('notifications'); });
  window.purple.on('system', (x) => { store.system = x; store.emit('system'); });
  window.purple.on('weather', (w) => { store.weather = w; store.emit('weather'); });
  window.purple.on('media', (m) => { store.media = m; store.emit('media'); });
  return store;
}

/** Drag payload so library cards can be dropped on the taskbar to pin them. */
export const DRAG_PREFIX = 'purpleos-app:';

// Any app icon that fails to load is replaced by the app's first letter (never a broken image).
document.addEventListener('error', (e) => {
  const img = e.target;
  if (!(img instanceof HTMLImageElement) || !img.classList.contains('app-icon')) return;
  const size = img.width || 40;
  const name = img.getAttribute('data-name') || img.closest('[title]')?.getAttribute('title') || '?';
  const d = document.createElement('div');
  d.className = 'app-icon letter';
  d.style.cssText = `width:${size}px;height:${size}px;font-size:${Math.round(size * 0.45)}px`;
  d.textContent = name.trim().charAt(0).toUpperCase();
  img.replaceWith(d);
}, true);
