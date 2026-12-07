'use strict';
// Live application status. One cheap poll (~20 ms) every 2 seconds in the main
// process - no extra background processes. Only changes are sent to the UI.
const path = require('path');
const win32 = require('./win32');

class Monitor {
  constructor({ getApps, onChange, iconCache, intervalMs = 2000 }) {
    this.getApps = getApps;
    this.onChange = onChange;
    this.iconCache = iconCache;
    this.intervalMs = intervalMs;
    this.state = { running: [], windows: [], foreground: 0 };
    this.lastJson = '';
    this.timer = null;
    this.tick = 0;
    this.procs = [];
    this.matchCache = new Map(); // process path -> [app ids]
    this.appsKey = '';
  }

  /** App ids whose rules match this exe path (memoised: paths x apps is the hot loop). */
  appsFor(apps, procPath) {
    let ids = this.matchCache.get(procPath);
    if (!ids) {
      ids = apps.filter((a) => Monitor.matches(a, procPath)).map((a) => a.id);
      this.matchCache.set(procPath, ids);
    }
    return ids;
  }

  start() {
    if (this.timer) return;
    this.poll();
    this.timer = setInterval(() => this.poll(), this.intervalMs);
  }

  stop() {
    clearInterval(this.timer);
    this.timer = null;
  }

  static matches(app, procPath) {
    if (!procPath || !app.match || !app.match.length) return false;
    const p = procPath.toLowerCase();
    const base = path.basename(p);
    return app.match.some((r) => r.dir && p.startsWith(r.dir.endsWith('\\') ? r.dir : `${r.dir}\\`) && (!r.base || r.base === base));
  }

  async poll() {
    try {
      const apps = this.getApps();
      const key = `${apps.length}:${apps.length ? apps[0].id + apps[apps.length - 1].id : ''}`;
      if (key !== this.appsKey) { this.appsKey = key; this.matchCache.clear(); }
      // Processes every other tick (they change less often than window states)
      if (this.tick++ % 2 === 0) this.procs = win32.listProcesses();
      const windows = win32.listAppWindows(process.pid);

      const running = new Set();
      for (const pr of this.procs) {
        if (!pr.path) continue;
        for (const id of this.appsFor(apps, pr.path)) running.add(id);
      }
      if (this.matchCache.size > 4000) this.matchCache.clear();
      // Prefer featured/known apps when several entries share an exe (e.g. Chrome profiles)
      const ordered = [...apps].sort((x, y) => (y.known ? 1 : 0) - (x.known ? 1 : 0));
      const wins = [];
      for (const w of windows) {
        const a = ordered.find((x) => Monitor.matches(x, w.path));
        if (a) running.add(a.id);
        wins.push({
          hwnd: w.hwnd, pid: w.pid, title: w.title, minimized: w.minimized, foreground: w.foreground,
          path: w.path, exe: w.path ? path.basename(w.path) : '', appId: a ? a.id : null,
          icon: a && a.icon ? a.icon : await this.iconCache.forExe(w.path),
        });
      }
      const next = { running: [...running].sort(), windows: wins, foreground: win32.foregroundWindow() };
      const json = JSON.stringify(next);
      if (json !== this.lastJson) {
        const prev = this.state;
        this.lastJson = json;
        this.state = next;
        this.onChange(next, prev);
      }
    } catch (e) {
      console.warn('[monitor]', e.message);
    }
  }
}

module.exports = { Monitor };
