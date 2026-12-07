'use strict';
// Spotify / Yandex Music mini player backend.
// A small PowerShell helper (ps/media.ps1) reads the Windows media sessions and sends
// play/pause/next/previous - exactly what the Windows 10 volume flyout does. It only runs
// while Spotify or Yandex Music is running, so it costs nothing otherwise.
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

const PS_DIR = path.join(__dirname, 'ps').replace('app.asar', 'app.asar.unpacked');
const PLAYER_EXE = /\\(spotify\.exe|yandex ?music\.exe|яндекс ?музыка\.exe|yandexmusic\.exe)$/i;
const SESSION_MATCH = 'spotify|yandex|яндекс'; // Yandex Music registers as "Яндекс Музыка.exe"

class Media {
  constructor({ artDir, onUpdate, iconFor, mediaKey }) {
    this.artDir = artDir;
    this.onUpdate = onUpdate;
    this.iconFor = iconFor || (() => null);
    this.mediaKey = mediaKey || (() => {});
    this.player = null; // { name, exe } of the running player app
    this.proc = null;
    this.buf = '';
    this.sessions = [];
    fs.mkdirSync(artDir, { recursive: true });
  }

  /** Called with the current process list; starts/stops the helper as players open/close. */
  sync(procs) {
    const hit = procs.find((p) => p.path && PLAYER_EXE.test(p.path));
    const player = hit ? { name: /spotify/i.test(hit.path) ? 'Spotify' : 'Yandex Music', exe: hit.path } : null;
    const changed = (player && player.exe) !== (this.player && this.player.exe);
    this.player = player;
    if (player && !this.proc) this.startHelper();
    if (!player && this.proc) this.stopHelper();
    if (changed) this.onUpdate(this.state());
  }

  startHelper() {
    const p = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', path.join(PS_DIR, 'media.ps1'),
      '-ArtDir', this.artDir, '-Match', SESSION_MATCH], { windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
    this.proc = p;
    p.stdout.setEncoding('utf8');
    p.stdout.on('data', (d) => {
      this.buf += d;
      let i;
      while ((i = this.buf.indexOf('\n')) >= 0) {
        const line = this.buf.slice(0, i).trim();
        this.buf = this.buf.slice(i + 1);
        if (line) this.handle(line);
      }
    });
    p.on('exit', () => { if (this.proc === p) { this.proc = null; this.set([]); } });
    p.on('error', () => { this.proc = null; });
  }

  stopHelper() {
    const p = this.proc;
    this.proc = null;
    try { p.stdin.end(); } catch { /* ignore */ }
    setTimeout(() => { try { p.kill(); } catch { /* ignore */ } }, 1500);
    this.set([]);
  }

  handle(line) {
    let list;
    try { list = JSON.parse(line); } catch { return; }
    if (!Array.isArray(list)) list = list ? [list] : [];
    this.set(list.filter((s) => s && s.app).map((s) => ({
      app: s.app, title: s.title || '', artist: s.artist || '', album: s.album || '',
      status: s.status, playing: s.status === 'Playing',
      art: s.art ? pathToFileURL(s.art).href : null,
      canNext: !!s.canNext, canPrev: !!s.canPrev, position: s.position || 0, duration: s.duration || 0,
      player: /spotify/i.test(s.app) ? 'Spotify' : 'Yandex Music',
    })));
  }

  set(sessions) {
    this.sessions = sessions;
    this.onUpdate(this.state());
  }

  /**
   * The session to show: the one playing, else the first. When the player app is open but has
   * no media session yet (Yandex Music drops it after a while on pause), a basic player is shown
   * whose buttons press the keyboard's media keys.
   */
  state() {
    let cur = this.sessions.find((s) => s.playing) || this.sessions[0] || null;
    if (!cur && this.player) {
      cur = {
        app: null, fallback: true, player: this.player.name, title: this.player.name, artist: '', album: '',
        status: 'Stopped', playing: false, art: this.iconFor(this.player.exe), canNext: false, canPrev: false, position: 0, duration: 0,
      };
    }
    return { current: cur, sessions: this.sessions, at: Date.now() };
  }

  command(cmd, app) {
    if (!['toggle', 'next', 'prev', 'play', 'pause'].includes(cmd)) return false;
    const target = app || (this.state().current || {}).app;
    if (!this.proc || !target) {
      // No media session: media keys would go to whatever else is playing (e.g. a YouTube tab),
      // so bring the player's window forward instead; full controls return once it plays.
      if (!this.player) return false;
      this.mediaKey(this.player.exe);
      return true;
    }
    this.proc.stdin.write(`${cmd} ${target}\n`);
    return true;
  }

  stop() { if (this.proc) this.stopHelper(); }
}

module.exports = { Media };
