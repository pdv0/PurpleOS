'use strict';
// PurpleOS settings, stored only in PurpleOS's own userData folder.
const fs = require('fs');
const path = require('path');

const DEFAULTS = {
  favorites: [],
  pinned: [],
  hidden: [],
  userFolders: [],
  manualApps: [],
  seededPins: false,
  taskbarEnabled: true, // false = PurpleOS taskbar off, the normal Windows taskbar is used
  taskbarCentered: true, // app icons centered (dock style)
  coverWindowsTaskbar: true, // sit exactly on top of the Windows taskbar (it is never hidden or changed)
  reserveSpace: true,// register the taskbar as a Windows AppBar so maximized windows don't cover it
  blur: true,
  notifications: { permission: 'unasked', discord: true, appEvents: false },
  hubOnStart: true,
  chessBoard: { light: '#ebecd0', dark: '#739552' }, // Settings -> Chess board colours
  savedBoards: [],
  chessEnginePath: null,
  chessLevel: 3,
  savedAccents: [], // the user's own colours (Settings -> Colour)
  accent: '#a855f7', // UI colour; every purple in the theme is re-tinted from this
  showFps: false, // small FPS counter (frames Windows' compositor shows per second)
  clockTz: 'system', // 'system' = the same time zone as Windows
  clockFormat: 'windows', // 'windows' = 12/24 h as set in Windows, or '24' / '12'
  clockHour12: false,
  clockSeconds: false,
  weather: { regions: [{ id: 'moscow', name: 'Moscow', admin: 'Moscow', country: 'Russia', lat: 55.7558, lon: 37.6173 }], primary: 'moscow', unit: 'C' },
  mediaWidget: true, mediaCollapsed: false,
  gameSounds: true, // chess & poker sounds
  msgSound: true, // sound when a private message arrives
  winKeySearch: true, // Win key opens PurpleOS search; hold it 3 s for the Windows Start menu
  language: 'en',
  genie: true, // macOS-style minimize animation
  restoreMinAnim: null, // Windows' minimize animation setting to put back on exit (session-only change)
};

class Config {
  constructor(dir, log = () => {}) {
    this.file = path.join(dir, 'purpleos-config.json');
    this.backup = path.join(dir, 'purpleos-config.backup.json');
    this.log = log;
    this.data = structuredClone(DEFAULTS);
    const saved = this.read(this.file) || this.read(this.backup);
    if (saved) {
      this.data = {
        ...this.data, ...saved,
        notifications: { ...DEFAULTS.notifications, ...(saved.notifications || {}) },
        weather: { ...DEFAULTS.weather, ...(saved.weather || {}) },
      };
    }
    this.timer = null;
  }

  /** Reads a settings file; retries briefly (at sign-in, antivirus/indexing can hold files). */
  read(file) {
    for (let i = 0; i < 5; i++) {
      try {
        const text = fs.readFileSync(file, 'utf8');
        if (!text.trim()) return null;
        return JSON.parse(text);
      } catch (e) {
        if (e.code === 'ENOENT') return null;
        this.log(`[config] read ${path.basename(file)} failed: ${e.code || e.message}`);
        const until = Date.now() + 120; while (Date.now() < until) { /* short wait */ }
      }
    }
    return null;
  }

  get(k) { return this.data[k]; }

  set(k, v) {
    this.data[k] = v;
    this.save();
  }

  // Saved right away (settings are tiny); a quick second write catches bursts of changes.
  save() {
    this.flush();
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), 400);
  }

  flush() {
    clearTimeout(this.timer);
    const text = JSON.stringify(this.data, null, 2);
    const tmp = `${this.file}.tmp`;
    try {
      fs.writeFileSync(tmp, text);
      fs.renameSync(tmp, this.file);
    } catch (e) {
      // e.g. the file is briefly locked: write it directly instead of failing silently
      this.log(`[config] save via rename failed: ${e.code || e.message}; writing directly`);
      try { fs.writeFileSync(this.file, text); } catch (e2) { this.log(`[config] save failed: ${e2.code || e2.message}`); return false; }
      try { fs.rmSync(tmp, { force: true }); } catch { /* ignore */ }
    }
    try { fs.writeFileSync(this.backup, text); } catch { /* backup is best effort */ }
    return true;
  }

  toggleIn(listKey, id, on) {
    const list = this.data[listKey].filter((x) => x !== id);
    if (on) list.push(id);
    this.set(listKey, list);
    return on;
  }
}

module.exports = { Config };
