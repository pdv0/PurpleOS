'use strict';
// PurpleOS main process. Runs alongside Windows Explorer (never replaces it).
const {
  app, BrowserWindow, ipcMain, screen, shell, dialog, Tray, Menu, Notification, globalShortcut, nativeImage,
} = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { fileURLToPath, pathToFileURL } = require('url');
const win32 = require('./win32');
const { Detector } = require('./detector');
const { Config } = require('./config');
const { IconCache } = require('./iconCache');
const { Monitor } = require('./monitor');
const { launch } = require('./launcher');
const { Weather } = require('./weather');
const { Media } = require('./media');
const { ChessEngine } = require('./chessEngine');
const { cityNews } = require('./news');
const { Cloud } = require('./cloud');

const AUMID = 'PurpleOS.Desktop';
const RENDERER = path.join(__dirname, '..', 'renderer');
const ASSETS = path.join(__dirname, '..', '..', 'assets');
const TASKBAR_H = 56;
const APPBAR_MSG = 0x8000 + 0x50; // WM_APP + 0x50
const ABN_POSCHANGED = 1;
const ABN_FULLSCREENAPP = 2;
const START_MENU_LNK = path.join(process.env.APPDATA || '', 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'PurpleOS.lnk');
const DEFAULT_PINS = ['discord', 'steam', 'spotify', 'telegram', 'chrome', 'vscode'];

app.setAppUserModelId(AUMID);
// Chromium's native occlusion check can think the Hub is hidden behind PurpleOS's own
// topmost taskbar/flyout windows and stop painting it (blank Hub). Disable that check.
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
if (!app.requestSingleInstanceLock()) {
  app.quit();
  return;
}

let hub = null;
let taskbar = null;
let flyout = null;
let tray = null;
let config;
let detector;
let icons;
let monitor;
let library = { apps: [], featured: [], stats: {}, scannedAt: null, scanning: false, scanMs: 0 };
let notifications = [];
let appBarHwnd = 0;
let startHotkey = null;
let quitting = false;
let flyoutState = { kind: null, hiddenAt: 0, lastKind: null };
let weather = null;
let media = null;
let mediaWin = null;
let fpsWin = null;
let genieWin = null;
let taskbarSlots = [];
let cloud = null;
// Stockfish: a path chosen in Settings, else the copy shipped with PurpleOS.
const chess = new ChessEngine({
  candidates: () => [
    config && config.get('chessEnginePath'),
    path.join(process.resourcesPath || '', 'engines', 'stockfish', 'stockfish.exe'),
    path.join(__dirname, '..', '..', 'engines', 'stockfish', 'stockfish.exe'),
  ],
});

// ---------------------------------------------------------------- helpers
const webPrefs = () => ({
  preload: path.join(__dirname, '..', 'preload.js'),
  contextIsolation: true,
  nodeIntegration: false,
  sandbox: false,
  spellcheck: false,
  backgroundThrottling: true,
});

// Surface renderer problems in the main log (run with --enable-logging or redirect stdout).
app.on('web-contents-created', (_e, wc) => {
  wc.on('console-message', (ev) => { if (ev.level === 'error' || ev.level === 'warning') console.log(`[renderer:${ev.level}] ${ev.message} (${ev.sourceId}:${ev.lineNumber})`); });
  wc.on('render-process-gone', (_ev, d) => console.log('[renderer gone]', d.reason));
});
app.on('child-process-gone', (_e, d) => console.log('[child gone]', d.type, d.reason));

// Error log in %APPDATA%\PurpleOS\logs\main.log (kept small), so problems can be diagnosed later.
function logLine(msg) {
  console.log(msg);
  try {
    const dir = path.join(app.getPath('userData'), 'logs');
    fs.mkdirSync(dir, { recursive: true });
    const f = path.join(dir, 'main.log');
    try { if (fs.statSync(f).size > 512 * 1024) fs.renameSync(f, `${f}.old`); } catch { /* new file */ }
    fs.appendFileSync(f, `${new Date().toISOString()} ${msg}
`);
  } catch { /* logging must never break PurpleOS */ }
}
process.on('unhandledRejection', (e) => logLine(`[unhandled rejection] ${e && e.stack ? e.stack : e}`));

function windows() {
  return [hub, taskbar, flyout, mediaWin, fpsWin, genieWin].filter((w) => w && !w.isDestroyed());
}

function broadcast(channel, payload) {
  for (const w of windows()) w.webContents.send(channel, payload);
}

function isSelf(a) {
  return a.appId === AUMID || (a.exePath && a.exePath.toLowerCase() === process.execPath.toLowerCase());
}

function publicApps() {
  const fav = new Set(config.get('favorites'));
  const pinned = config.get('pinned');
  const hidden = new Set(config.get('hidden'));
  return library.apps.filter((a) => !isSelf(a)).map((a) => ({
    id: a.id, name: a.name, category: a.category, kind: a.kind, known: a.known || null,
    icon: (a.steam && a.steam.icon && !a.iconSource ? pathToFileURL(a.steam.icon).href : a.icon) || null,
    exePath: a.exePath || null, installPath: a.installPath || null, launchType: a.launch.type,
    launchTarget: a.launch.path || a.launch.url || (a.launch.appId ? `shell:AppsFolder\\${a.launch.appId}` : null),
    sources: a.sources, favorite: fav.has(a.id), pinned: pinned.includes(a.id), hidden: hidden.has(a.id),
    isGame: !!a.isGame, steam: a.steam ? steamUrls(a.steam) : null,
    uninstall: a.uninstall ? a.uninstall.type : null, playtime: a.playtime || 0, lastPlayed: a.lastPlayed || 0,
  }));
}

function steamUrls(s) {
  const out = { appId: s.appId };
  for (const k of ['hero', 'heroBlur', 'header', 'capsule', 'logo', 'icon']) if (s[k]) out[k] = pathToFileURL(s[k]).href;
  return out;
}

function libraryPayload() {
  return {
    apps: publicApps(), featured: library.featured, stats: library.stats, scannedAt: library.scannedAt,
    scanning: library.scanning, scanMs: library.scanMs, pinned: config.get('pinned'),
    steamMissing: (library.steamMissing || []).map((g) => ({ ...g, art: steamUrls({ appId: g.appId, ...g.art }) })),
  };
}

function snapshot() {
  return {
    library: libraryPayload(), running: monitor ? monitor.state : { running: [], windows: [] },
    config: config.data, notifications, system: systemInfo(),
    weather: weather ? weather.state : null, media: media ? media.state() : null,
    env: { winClock, autoStart: autoStartState(), refreshHz: win32.refreshRate(), startHotkey: startHotkey ? startHotkey.replace('Control', 'Ctrl') : null, os: `${os.type()} ${os.release()}`, build: os.release().split('.').pop(), version: app.getVersion(), user: os.userInfo().username },
  };
}

// "Start PurpleOS with Windows": the per-user startup entry Windows shows in Task Manager.
// The portable exe registers its own path (not the temporary folder it unpacks to).
function autoStartTarget() {
  const exe = process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
  return { path: exe, args: app.isPackaged ? [] : [app.getAppPath()] };
}
function autoStartState() {
  try { return !!app.getLoginItemSettings(autoStartTarget()).openAtLogin; } catch { return false; }
}
function setAutoStart(on) {
  const t = autoStartTarget();
  app.setLoginItemSettings({ openAtLogin: !!on, path: t.path, args: t.args });
  return autoStartState();
}

// Windows' own clock format (Settings -> Time & language -> Region): "H:mm" = 24 h, "h:mm tt" = 12 h.
let winClock = { hour12: false, shortTime: 'H:mm' };
function readWindowsClock() {
  try {
    const out = require('child_process').execFileSync('reg', ['query', 'HKCU\\Control Panel\\International', '/v', 'sShortTime'], { encoding: 'utf8', windowsHide: true });
    const m = /sShortTime\s+REG_SZ\s+(.+)/.exec(out);
    if (m) { const f = m[1].trim(); winClock = { shortTime: f, hour12: /h/.test(f.replace(/H/g, '')) || /tt/i.test(f) }; }
  } catch { /* keep 24 h */ }
  return winClock;
}

function findApp(id) {
  return library.apps.find((a) => a.id === id);
}

// ---------------------------------------------------------------- notifications
function notify(title, body, { toast = false, appId = null, level = 'info', silent = false } = {}) {
  const n = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, title, body, time: Date.now(), appId, level, read: false };
  notifications = [n, ...notifications].slice(0, 60);
  broadcast('notifications', notifications);
  if (toast && config.data.notifications.permission === 'granted' && Notification.isSupported()) {
    const a = appId && findApp(appId);
    let icon;
    try {
      if (a && a.icon) icon = a.icon.startsWith('data:') ? nativeImage.createFromDataURL(a.icon) : nativeImage.createFromPath(fileURLToPath(a.icon));
    } catch { icon = undefined; }
    new Notification({ title, body, icon: icon && !icon.isEmpty() ? icon : path.join(ASSETS, 'icon.png'), silent }).show();
  }
  return n;
}

function grantNotifications() {
  // Unpackaged Win32 apps need a Start Menu shortcut carrying their AppUserModelID
  // for Windows 10 toasts. Created only after the user said yes; removed on revoke.
  try {
    shell.writeShortcutLink(START_MENU_LNK, fs.existsSync(START_MENU_LNK) ? 'replace' : 'create', {
      target: process.execPath,
      args: app.isPackaged ? '' : `"${app.getAppPath()}"`,
      appUserModelId: AUMID,
      icon: path.join(ASSETS, 'icon.ico'),
      iconIndex: 0,
      description: 'PurpleOS desktop environment',
    });
  } catch (e) {
    console.warn('[notify] shortcut', e.message);
  }
  config.set('notifications', { ...config.data.notifications, permission: 'granted' });
  broadcast('config', config.data);
  notify('Notifications enabled', 'PurpleOS will use Windows notifications for app status changes.', { toast: true });
}

function revokeNotifications() {
  try { fs.rmSync(START_MENU_LNK, { force: true }); } catch { /* ignore */ }
  config.set('notifications', { ...config.data.notifications, permission: 'denied' });
  broadcast('config', config.data);
}

// ---------------------------------------------------------------- library
function cacheFile() {
  return path.join(app.getPath('userData'), 'library-cache.json');
}

function loadCachedLibrary() {
  try {
    const c = JSON.parse(fs.readFileSync(cacheFile(), 'utf8'));
    library = { ...library, ...c, scanning: false };
  } catch { /* none yet */ }
}

function seedPins() {
  if (config.get('seededPins')) return;
  const ids = DEFAULT_PINS.map((k) => library.featured.find((f) => f.key === k && f.installed)).filter(Boolean).map((f) => f.appId);
  config.set('pinned', ids);
  config.set('seededPins', true);
}

async function rescan({ announce = false } = {}) {
  if (library.scanning) return libraryPayload();
  library.scanning = true;
  broadcast('library', libraryPayload());
  const before = new Set(library.apps.map((a) => a.id));
  try {
    const res = await detector.scan({ userFolders: config.get('userFolders'), manualApps: config.get('manualApps') });
    // Keep icons already known for unchanged apps
    // (only when the icon comes from the same place - otherwise extract the new one)
    const oldIcons = new Map(library.apps.map((a) => [`${a.id}|${a.iconSource}`, a.icon]));
    // Apps with an icon source get theirs from the icon cache (re-extracted when the format changes).
    for (const a of res.apps) if (!a.icon && !a.iconSource && oldIcons.get(`${a.id}|${a.iconSource}`)) a.icon = oldIcons.get(`${a.id}|${a.iconSource}`);
    library = { ...library, ...res, scanning: false };
    seedPins();
    const added = before.size ? res.apps.filter((a) => !before.has(a.id) && !isSelf(a)) : [];
    if (announce) {
      notify('Library updated', `${res.apps.length} apps verified in ${(res.scanMs / 1000).toFixed(1)} s${added.length ? ` · ${added.length} new` : ''}.`);
    } else if (added.length && before.size) {
      notify('New apps detected', added.slice(0, 4).map((a) => a.name).join(', ') + (added.length > 4 ? ` and ${added.length - 4} more` : ''));
    }
    icons.apply(library.apps, () => {
      broadcast('library', libraryPayload());
      saveLibraryCache();
    }).catch((e) => console.warn('[icons]', e.message));
    saveLibraryCache();
  } catch (e) {
    library.scanning = false;
    notify('App scan failed', `PurpleOS couldn't read the installed apps list (${e.message.slice(0, 160)}).`, { level: 'error' });
  }
  broadcast('library', libraryPayload());
  if (monitor) { monitor.matchCache.clear(); monitor.poll(); }
  return libraryPayload();
}

function saveLibraryCache() {
  try {
    const { apps, featured, stats, scannedAt, scanMs, steamMissing } = library;
    fs.writeFileSync(cacheFile(), JSON.stringify({ apps, featured, stats, scannedAt, scanMs, steamMissing }));
  } catch { /* ignore */ }
}

// ---------------------------------------------------------------- app actions
async function launchApp(id) {
  const a = findApp(id);
  try {
    await launch(a);
    broadcast('launched', { id, name: a.name });
    return { ok: true };
  } catch (e) {
    const msg = e.friendly || `Couldn't start ${a ? a.name : 'this app'}.`;
    notify('Couldn’t open app', msg, { appId: id, level: 'error' });
    return { ok: false, error: msg, detail: e.detail || e.message };
  }
}

function windowsOf(id) {
  return (monitor ? monitor.state.windows : []).filter((w) => w.appId === id);
}

/** Taskbar click semantics (like Windows 10): launch / focus / minimize. */
async function activateApp(id) {
  const ws = windowsOf(id);
  if (!ws.length) return launchApp(id);
  const fg = ws.find((w) => w.foreground && !w.minimized);
  if (fg) { win32.minimizeWindow(fg.hwnd); return { ok: true, action: 'minimized' }; }
  const target = ws[0];
  if (target.minimized) win32.restoreWindow(target.hwnd);
  else win32.focusWindow(target.hwnd);
  setTimeout(() => monitor.poll(), 150);
  return { ok: true, action: 'focused' };
}

function setPinned(id, on, index) {
  let list = config.get('pinned').filter((x) => x !== id);
  if (on) {
    if (typeof index === 'number' && index >= 0 && index <= list.length) list.splice(index, 0, id);
    else list.push(id);
  }
  config.set('pinned', list);
  broadcast('library', libraryPayload());
}

async function performAction(action, payload = {}) {
  const { id, hwnd } = payload;
  switch (action) {
    case 'launch': return launchApp(id);
    case 'activate': return activateApp(id);
    case 'focus': { const ok = win32.focusWindow(hwnd); setTimeout(() => monitor.poll(), 150); return { ok }; }
    case 'minimize': { const ok = win32.minimizeWindow(hwnd); setTimeout(() => monitor.poll(), 150); return { ok }; }
    case 'restore': { const ok = win32.restoreWindow(hwnd); setTimeout(() => monitor.poll(), 150); return { ok }; }
    case 'closeWindow': { const ok = win32.closeWindow(hwnd); setTimeout(() => monitor.poll(), 600); return { ok }; }
    case 'minimizeAll': { for (const w of windowsOf(id)) win32.minimizeWindow(w.hwnd); setTimeout(() => monitor.poll(), 150); return { ok: true }; }
    case 'pin': setPinned(id, true, payload.index); return { ok: true };
    case 'unpin': setPinned(id, false); return { ok: true };
    case 'reorderPins': config.set('pinned', payload.ids.filter((x) => findApp(x))); broadcast('library', libraryPayload()); return { ok: true };
    case 'favorite': config.toggleIn('favorites', id, true); broadcast('library', libraryPayload()); return { ok: true };
    case 'unfavorite': config.toggleIn('favorites', id, false); broadcast('library', libraryPayload()); return { ok: true };
    case 'hide': {
      // Remove from the PurpleOS library only - the app stays installed.
      config.toggleIn('hidden', id, true);
      config.toggleIn('favorites', id, false);
      config.set('pinned', config.get('pinned').filter((x) => x !== id));
      broadcast('library', libraryPayload());
      const a = findApp(id);
      notify('Removed from library', `${a ? a.name : 'App'} was removed from PurpleOS. It is still installed on Windows — restore it in Settings.`);
      return { ok: true };
    }
    case 'unhide': config.toggleIn('hidden', id, false); broadcast('library', libraryPayload()); return { ok: true };
    case 'location': {
      const a = findApp(id);
      const p = a && (a.exePath || (a.launch.type === 'shortcut' ? a.launch.path : null));
      if (p && fs.existsSync(p)) { shell.showItemInFolder(p); return { ok: true }; }
      if (a && a.installPath && fs.existsSync(a.installPath)) { shell.openPath(a.installPath); return { ok: true }; }
      return { ok: false, error: 'This app has no folder PurpleOS can open (Store apps are managed by Windows).' };
    }
    case 'hub': showHub(payload.view); return { ok: true };
    case 'uninstall': return uninstallApp(id);
    case 'closeApp': return closeApp(id, !!payload.force);
    case 'steamInstall': {
      // Steam shows its own install dialog (size, disk) - nothing is downloaded until you confirm there
      if (!/^\d+$/.test(String(payload.appId))) return { ok: false };
      await shell.openExternal(`steam://install/${payload.appId}`);
      return { ok: true };
    }
    case 'taskbar': setTaskbarEnabled(payload.on !== false); return { ok: true };
    case 'taskbarCenter': config.set('taskbarCentered', payload.on !== false); broadcast('config', config.data); return { ok: true };
    case 'taskManager': {
      const tm = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'Taskmgr.exe');
      if (fs.existsSync(tm)) await shell.openPath(tm);
      return { ok: true };
    }
    case 'exit': setTimeout(exitPurpleOS, 50); return { ok: true };
    default: return { ok: false, error: `Unknown action ${action}` };
  }
}

/**
 * Uninstall, only after the user confirmed in PurpleOS. Starts the app's own registered
 * uninstaller (the same command Windows' "Apps & features" runs; it asks again and shows a UAC
 * prompt if needed), Steam's uninstall for Steam games, or Windows Settings for Store apps.
 */
function splitCommand(cmd) {
  const c = String(cmd || '').trim();
  if (c.startsWith('"')) { const e = c.indexOf('"', 1); return [c.slice(1, e), c.slice(e + 1).trim()]; }
  const m = /^(.*?\.exe)(\s+.*)?$/i.exec(c);
  return m ? [m[1], (m[2] || '').trim()] : [c, ''];
}
/**
 * Close an app that runs without a window (tray / background). First a normal request to quit
 * (taskkill without /F = the app's windows get WM_CLOSE, like Task Manager); only if the user then
 * confirms "Force close" is the process ended (taskkill /F), which can lose unsaved work.
 */
function appPids(a) {
  return (monitor ? monitor.procs : []).filter((p) => p.path && p.pid !== process.pid && Monitor.matches(a, p.path)).map((p) => p.pid);
}
async function closeApp(id, force) {
  const a = findApp(id);
  if (!a) return { ok: false };
  const pids = appPids(a);
  if (!pids.length) return { ok: true, closed: true };
  const args = [...(force ? ['/F', '/T'] : []), ...pids.flatMap((p) => ['/PID', String(p)])];
  await new Promise((res) => require('child_process').execFile('taskkill.exe', args, { windowsHide: true }, () => res()));
  await new Promise((r) => setTimeout(r, force ? 600 : 2500));
  monitor.procs = win32.listProcesses();
  const left = appPids(a);
  monitor.poll();
  return { ok: true, closed: !left.length, needsForce: !force && left.length > 0 };
}

async function uninstallApp(id) {
  const a = findApp(id);
  if (!a || !a.uninstall) return { ok: false, error: "PurpleOS doesn't know how to uninstall this app." };
  const u = a.uninstall;
  if (u.type === 'steam') { await shell.openExternal(`steam://uninstall/${u.appId}`); return { ok: true, how: 'steam' }; }
  if (u.type === 'command' && u.command) {
    const [exe, args] = splitCommand(u.command);
    const q = (v) => `'${String(v).replace(/'/g, "''")}'`;
    // Start-Process uses ShellExecute, so uninstallers that need admin rights get the normal UAC prompt.
    const ps = `Start-Process -FilePath ${q(exe)}${args ? ` -ArgumentList ${q(args)}` : ''} -Wait`;
    const child = require('child_process').spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(ps, 'utf16le').toString('base64')], { windowsHide: true });
    child.on('exit', () => setTimeout(() => rescan({ announce: false }), 1500));
    notify('Uninstaller started', `${a.name}: follow the uninstaller's window. PurpleOS refreshes the app list when it finishes.`, { appId: id });
    return { ok: true, how: 'command' };
  }
  await shell.openExternal('ms-settings:appsfeatures');
  notify('Uninstall in Windows Settings', `Find ${a.name} in Apps & features and choose Uninstall.`, { appId: id });
  return { ok: true, how: 'settings' };
}

// ---------------------------------------------------------------- system info (cheap)
let lastCpu = os.cpus();
let cpuPct = 0;
function sampleCpu() {
  const now = os.cpus();
  let idle = 0;
  let total = 0;
  now.forEach((c, i) => {
    const p = lastCpu[i] ? lastCpu[i].times : { user: 0, nice: 0, sys: 0, idle: 0, irq: 0 };
    const t = c.times;
    const dt = (t.user - p.user) + (t.nice - p.nice) + (t.sys - p.sys) + (t.idle - p.idle) + (t.irq - p.irq);
    total += dt;
    idle += t.idle - p.idle;
  });
  lastCpu = now;
  cpuPct = total > 0 ? Math.round(100 * (1 - idle / total)) : 0;
}
function systemInfo() {
  const nets = Object.values(os.networkInterfaces()).flat().filter((n) => n && !n.internal && n.family === 'IPv4');
  return {
    cpu: cpuPct,
    mem: Math.round(100 * (1 - os.freemem() / os.totalmem())),
    memTotalGb: +(os.totalmem() / 1024 ** 3).toFixed(1),
    online: nets.length > 0,
  };
}

// ---------------------------------------------------------------- windows
/**
 * Turn the PurpleOS taskbar off (the normal Windows taskbar is used) or back on.
 * Turning it off only hides PurpleOS's own window; Windows' taskbar was never changed.
 */
function setTaskbarEnabled(on) {
  config.set('taskbarEnabled', on);
  broadcast('config', config.data);
  if (on) {
    placeTaskbar();
    if (!fullscreenApp) taskbar.showInactive();
  } else {
    hideFlyout();
    if (appBarHwnd) { win32.appBarRemove(appBarHwnd); appBarHwnd = 0; }
    coverMode = false;
    hideExplorerTaskbar(false);
    taskbar.hide();
    notify('PurpleOS taskbar turned off', 'The Windows taskbar is back. Turn the PurpleOS taskbar on again from the PurpleOS icon in the Windows tray or in PurpleOS Settings.');
  }
  refreshTrayMenu();
}

// Hide Explorer's taskbar under PurpleOS's (no flashing). A watchdog process puts it back if
// PurpleOS ever ends without cleaning up (crash, killed in Task Manager).
let watchdog = null;
function hideExplorerTaskbar(hide) {
  if (hide && !watchdog) {
    // VBScript watchdog (wscript.exe needs no console, so it can run fully detached from PurpleOS):
    // waits until PurpleOS's process is gone, then shows the Windows taskbar again.
    try {
      const dir = path.join(app.getPath('userData'), 'logs');
      fs.mkdirSync(dir, { recursive: true });
      const show = `Add-Type -Name T -Namespace P -MemberDefinition '[DllImport("user32.dll")] public static extern System.IntPtr FindWindow(string c, string t); [DllImport("user32.dll")] public static extern bool ShowWindow(System.IntPtr h, int n);'; [P.T]::ShowWindow([P.T]::FindWindow('Shell_TrayWnd', $null), 8) | Out-Null`;
      const vbs = path.join(dir, 'taskbar-watchdog.vbs');
      fs.writeFileSync(vbs, [
        "' PurpleOS watchdog: shows the Windows taskbar again when PurpleOS ends (even if it crashed).",
        'Set wmi = GetObject("winmgmts:")',
        'Do',
        `  Set procs = wmi.ExecQuery("SELECT ProcessId FROM Win32_Process WHERE ProcessId = ${process.pid}")`,
        '  If procs.Count = 0 Then Exit Do',
        '  WScript.Sleep 1000',
        'Loop',
        `CreateObject("WScript.Shell").Run "powershell.exe -NoProfile -NonInteractive -WindowStyle Hidden -EncodedCommand ${Buffer.from(show, 'utf16le').toString('base64')}", 0, True`,
        `Set f = CreateObject("Scripting.FileSystemObject").OpenTextFile("${path.join(dir, 'watchdog.log')}", 8, True)`,
        'f.WriteLine Now & " PurpleOS ended - Windows taskbar shown"',
        'f.Close',
      ].join('\r\n'));
      watchdog = require('child_process').spawn('wscript.exe', ['//B', '//NoLogo', vbs], { stdio: 'ignore', windowsHide: true, detached: true });
      watchdog.unref();
    } catch (e) { logLine(`[watchdog] ${e.message}`); }
  }
  win32.setExplorerTaskbarHidden(hide);
}

function placeTaskbar() {
  if (!taskbar || taskbar.isDestroyed()) return;
  if (config.get('taskbarEnabled') === false) return;
  const d = screen.getPrimaryDisplay();
  const hwnd = win32.hwndFromBuffer(taskbar.getNativeWindowHandle());
  let bounds;
  const cover = coverRect(d);
  if (coverMode !== !!cover || !coverClassSet) {
    coverClassSet = true;
    taskbar.webContents.executeJavaScript(`document.body.classList.toggle('cover', ${!!cover})`).catch(() => { coverClassSet = false; });
  }
  coverMode = !!cover;
  if (cover) {
    // Cover the Windows taskbar exactly. Windows already reserves this space,
    // so no AppBar of our own is needed.
    if (appBarHwnd) { win32.appBarRemove(appBarHwnd); appBarHwnd = 0; }
    const cur = taskbar.getBounds();
    if (cur.x !== cover.x || cur.y !== cover.y || cur.width !== cover.width || cur.height !== cover.height) taskbar.setBounds(cover);
    win32.raiseTopmost(hwnd);
    hideExplorerTaskbar(true);
    return;
  }
  hideExplorerTaskbar(false);
  if (config.get('reserveSpace')) {
    if (!appBarHwnd) appBarHwnd = win32.appBarRegister(hwnd, APPBAR_MSG) ? hwnd : 0;
  } else if (appBarHwnd) {
    win32.appBarRemove(appBarHwnd);
    appBarHwnd = 0;
  }
  if (appBarHwnd) {
    const phys = screen.dipToScreenRect(null, d.bounds);
    const rc = win32.appBarSetPos(hwnd, { left: phys.x, top: phys.y, right: phys.x + phys.width, bottom: phys.y + phys.height },
      Math.round(TASKBAR_H * d.scaleFactor));
    bounds = screen.screenToDipRect(null, { x: rc.left, y: rc.top, width: rc.right - rc.left, height: rc.bottom - rc.top });
  } else {
    const wa = d.workArea;
    bounds = { x: wa.x, y: wa.y + wa.height - TASKBAR_H, width: wa.width, height: TASKBAR_H };
  }
  bounds = { x: Math.round(bounds.x), y: Math.round(bounds.y), width: Math.round(bounds.width), height: TASKBAR_H };
  const cur = taskbar.getBounds();
  if (cur.x !== bounds.x || cur.y !== bounds.y || cur.width !== bounds.width || cur.height !== bounds.height) taskbar.setBounds(bounds);
}

// Where the Windows taskbar sits on the primary display (DIP), when we can cover it:
// enabled, visible, not auto-hide, docked along the bottom edge at full width.
let coverMode = false;
let coverClassSet = false;
function coverRect(d) {
  if (!config.get('coverWindowsTaskbar')) return null;
  const t = win32.windowsTaskbar();
  if (!t || t.autoHide) return null;
  const p = screen.dipToScreenRect(null, d.bounds);
  const { left, top, right, bottom } = t.rc;
  const atBottom = bottom >= p.y + p.height - 2 && top > p.y + p.height / 2 && left <= p.x + 2 && right >= p.x + p.width - 2;
  if (!atBottom || bottom - top < 20) return null;
  const r = screen.screenToDipRect(null, { x: p.x, y: top, width: p.width, height: (p.y + p.height) - top });
  return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) };
}

// Explorer raises its own taskbar when it is activated (Win key, tray flyouts).
// Put ours back on top whenever the foreground window changes. Cheap: one
// GetForegroundWindow call per tick, SetWindowPos only on change.
let lastFg = 0;
function keepCoverOnTop(force) {
  updateFullscreen(); // F11 / games: checked on every tick, not only when windows change
  if (!coverMode || fullscreenApp || !taskbar || taskbar.isDestroyed() || !taskbar.isVisible()) return;
  const fg = win32.foregroundWindow();
  if (fg === lastFg && !force) return;
  lastFg = fg;
  win32.raiseTopmost(win32.hwndFromBuffer(taskbar.getNativeWindowHandle()));
  if (flyout && flyout.isVisible()) win32.raiseTopmost(win32.hwndFromBuffer(flyout.getNativeWindowHandle()));
}

// Step out of the way of full-screen apps (games, F11 browsers, video). Windows
// only notifies AppBars when this *changes*, so we also check on every focus change.
let fullscreenApp = false;
function updateFullscreen(forced) {
  if (!taskbar || taskbar.isDestroyed()) return;
  const d = screen.getPrimaryDisplay();
  const p = screen.dipToScreenRect(null, d.bounds);
  const fs = typeof forced === 'boolean' ? forced
    : win32.foregroundIsFullscreen({ left: p.x, top: p.y, right: p.x + p.width, bottom: p.y + p.height }, process.pid);
  if (fs === fullscreenApp) return;
  fullscreenApp = fs;
  placeMediaWidget();
  if (config.get('taskbarEnabled') === false) return;
  taskbar.setAlwaysOnTop(!fs, 'pop-up-menu');
  if (fs) taskbar.hide(); else taskbar.showInactive();
}

function applyBlur(win, color) {
  if (!config.get('blur')) return;
  const hwnd = win32.hwndFromBuffer(win.getNativeWindowHandle());
  // AccentState 3 = blur-behind (stable on Win10 19045); colour is AABBGGRR
  win32.setBlur(hwnd, { state: 3, color });
}

function createTaskbar() {
  taskbar = new BrowserWindow({
    width: 1200, height: TASKBAR_H, frame: false, transparent: true, resizable: false, movable: false,
    minimizable: false, maximizable: false, fullscreenable: false, skipTaskbar: true, alwaysOnTop: true,
    show: false, hasShadow: false, backgroundColor: '#00000000', title: 'PurpleOS Taskbar', webPreferences: webPrefs(),
  });
  taskbar.setAlwaysOnTop(true, 'pop-up-menu');
  taskbar.loadFile(path.join(RENDERER, 'taskbar', 'index.html'));
  taskbar.hookWindowMessage(APPBAR_MSG, (wParam, lParam) => {
    const code = wParam.readUInt32LE(0);
    if (code === ABN_POSCHANGED) placeTaskbar();
    if (code === ABN_FULLSCREENAPP) {
      // A game or video went fullscreen: step out of its way.
      updateFullscreen(lParam.readUInt32LE(0) !== 0);
    }
  });
  taskbar.once('ready-to-show', () => {
    placeTaskbar();
    applyBlur(taskbar, 0x66200a1a);
    if (config.get('taskbarEnabled') !== false) taskbar.showInactive();
  });
  taskbar.on('close', (e) => { if (!quitting) e.preventDefault(); });
  // Windows is shutting down / restarting / signing out: save and exit cleanly
  taskbar.on('session-end', () => { logLine('[session-end] saving settings'); try { config.flush(); } catch { /* ignore */ } exitPurpleOS(); });
}

function createHub() {
  hub = new BrowserWindow({
    width: 1280, height: 800, minWidth: 960, minHeight: 620, frame: false, show: false, backgroundColor: '#0a0614',
    title: 'PurpleOS', icon: path.join(ASSETS, 'icon.png'), webPreferences: webPrefs(),
  });
  hub.loadFile(path.join(RENDERER, 'hub', 'index.html'));
  hub.once('ready-to-show', () => {
    if (config.get('hubOnStart')) { setHubFull(true); hub.show(); }
  });
  hub.on('close', (e) => {
    if (!quitting) { e.preventDefault(); hub.hide(); }
  });
  // Windows' own maximize lets frameless windows cover both taskbars;
  // PurpleOS "maximizes" to the work area (above its AppBar and the Windows taskbar).
  hub.on('maximize', () => { hub.unmaximize(); setHubFull(true); });
}

let hubFull = false;
let hubNormalBounds = null;
function setHubFull(on) {
  if (!hub || hub.isDestroyed()) return;
  const wa = screen.getDisplayMatching(hub.getBounds()).workArea;
  if (on) {
    if (!hubFull) hubNormalBounds = hub.getBounds();
    hub.setBounds(wa);
  } else {
    const b = hubNormalBounds && hubNormalBounds.width < wa.width ? hubNormalBounds
      : { width: 1280, height: 800, x: wa.x + Math.round((wa.width - 1280) / 2), y: wa.y + Math.round((wa.height - 800) / 2) };
    hub.setBounds(b);
  }
  console.log('[hub] full=%s workArea=%j bounds=%j', on, wa, hub.getBounds());
  hubFull = on;
  hub.webContents.send('hub:maximized', on);
}

function showHub(view) {
  if (!hub) return;
  const opening = !hub.isVisible() || hub.isMinimized();
  if (opening) hub.webContents.send('hub:open');
  if (!hub.isVisible()) { setHubFull(true); hub.show(); }
  if (hub.isMinimized()) hub.restore();
  hub.focus();
  // Windows won't let a background process take focus with focus() alone (e.g. when the
  // user is in Chrome and opens the Hub from the tray/command line): use the same
  // user-initiated switch as the taskbar does.
  win32.focusWindow(win32.hwndFromBuffer(hub.getNativeWindowHandle()));
  if (view) hub.webContents.send('hub:view', view);
}

const FLYOUT_SIZES = { start: [680, 640], calendar: [360, 440], notifications: [400, 580], menu: [260, 300], tray: [320, 300], background: [320, 360], weather: [400, 660] };
let flyoutHideTimer = null;

function createFlyout() {
  flyout = new BrowserWindow({
    width: 400, height: 500, frame: false, transparent: true, resizable: false, movable: false, minimizable: false,
    maximizable: false, fullscreenable: false, skipTaskbar: true, alwaysOnTop: true, show: false, hasShadow: false,
    backgroundColor: '#00000000', webPreferences: webPrefs(),
  });
  flyout.setAlwaysOnTop(true, 'pop-up-menu');
  flyout.loadFile(path.join(RENDERER, 'flyout', 'index.html'));
  flyout.on('blur', () => hideFlyout());
  flyout.on('close', (e) => { if (!quitting) e.preventDefault(); });
}

function showFlyout(kind, opts = {}) {
  if (!flyout || !taskbar) return;
  // Clicking the same taskbar button again closes it (blur already hid it).
  if (flyoutState.lastKind === kind && Date.now() - flyoutState.hiddenAt < 300 && !opts.force) return;
  if (flyout.isVisible() && flyoutState.kind === kind && !opts.force) { hideFlyout(); return; }
  const [w0, h0] = FLYOUT_SIZES[kind] || [360, 400];
  const w = opts.width || w0;
  const h = opts.height || h0;
  const tb = taskbar.getBounds();
  const disp = screen.getDisplayMatching(tb);
  const anchor = opts.align === 'left' ? tb.x + 30 : opts.align === 'right' ? tb.x + tb.width - 30
    : opts.align === 'center' ? tb.x + tb.width / 2 : (opts.anchorX ?? tb.x + tb.width / 2);
  let x = opts.align === 'left' ? tb.x + 8 : opts.align === 'right' ? tb.x + tb.width - w - 8 : Math.round(anchor - w / 2);
  x = Math.max(disp.workArea.x + 6, Math.min(x, disp.workArea.x + disp.workArea.width - w - 6));
  const y = tb.y - h - 8;
  clearTimeout(flyoutHideTimer);
  flyoutState.kind = kind;
  flyout.setBounds({ x, y, width: w, height: h });
  // originX: where the panel "grows" from (the clicked taskbar button), macOS style
  flyout.webContents.send('flyout:show', { kind, data: opts.data || null, originX: Math.round(Math.max(16, Math.min(w - 16, anchor - x))) });
  flyout.show();
  flyout.focus();
  applyBlur(flyout, 0x00000000);
}

function hideFlyout() {
  if (!flyout || !flyout.isVisible()) return;
  flyoutState = { kind: null, hiddenAt: Date.now(), lastKind: flyoutState.kind };
  flyout.webContents.send('flyout:hide'); // plays the shrink animation
  clearTimeout(flyoutHideTimer);
  flyoutHideTimer = setTimeout(() => { if (!flyoutState.kind) flyout.hide(); }, 150);
}

function refreshTrayMenu() {
  if (!tray) return;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Open PurpleOS', click: () => showHub() },
    { label: 'PurpleOS taskbar', type: 'checkbox', checked: config.get('taskbarEnabled') !== false, click: (mi) => setTaskbarEnabled(mi.checked) },
    { label: 'Rescan apps', click: () => rescan({ announce: true }) },
    { type: 'separator' },
    { label: 'Exit PurpleOS', click: () => exitPurpleOS() },
  ]));
}

// ---------------------------------------------------------------- widgets
function widgetWindow(file, extra = {}) {
  const w = new BrowserWindow({
    frame: false, transparent: true, resizable: false, movable: false, minimizable: false, maximizable: false,
    fullscreenable: false, skipTaskbar: true, alwaysOnTop: true, show: false, hasShadow: false, focusable: false,
    backgroundColor: '#00000000', webPreferences: { ...webPrefs(), ...(extra.web || {}) }, ...(extra.win || {}),
  });
  w.setAlwaysOnTop(true, extra.level || 'pop-up-menu');
  w.loadFile(path.join(RENDERER, 'widgets', file));
  w.on('close', (e) => { if (!quitting) e.preventDefault(); });
  return w;
}

// Mini player (Spotify / Yandex Music): bottom-right, above the taskbar. Never takes focus.
const MEDIA_SIZE = { open: [372, 116], collapsed: [64, 64] };
function placeMediaWidget() {
  if (!mediaWin || mediaWin.isDestroyed()) return;
  const st = media ? media.state() : {};
  if (!config.get('mediaWidget') || !st.current || fullscreenApp) { if (mediaWin.isVisible()) mediaWin.hide(); return; }
  const [w, h] = MEDIA_SIZE[config.get('mediaCollapsed') ? 'collapsed' : 'open'];
  const wa = screen.getPrimaryDisplay().workArea;
  const bottom = taskbar && taskbar.isVisible() ? Math.min(taskbar.getBounds().y, wa.y + wa.height) : wa.y + wa.height;
  const b = { x: wa.x + wa.width - w - 14, y: bottom - h - 14, width: w, height: h };
  const cur = mediaWin.getBounds();
  if (cur.x !== b.x || cur.y !== b.y || cur.width !== w || cur.height !== h) mediaWin.setBounds(b);
  if (!mediaWin.isVisible()) mediaWin.showInactive();
}

// FPS counter (Settings): top-left corner, click-through, only exists while enabled.
function updateFpsWidget() {
  const on = !!config.get('showFps');
  if (on && !fpsWin) {
    fpsWin = widgetWindow('fps.html', { level: 'screen-saver', web: { backgroundThrottling: false } });
    fpsWin.setIgnoreMouseEvents(true);
    fpsWin.once('ready-to-show', () => {
      const wa = screen.getPrimaryDisplay().workArea;
      fpsWin.setBounds({ x: wa.x + 12, y: wa.y + 12, width: 168, height: 46 });
      fpsWin.showInactive();
    });
  } else if (!on && fpsWin) {
    const w = fpsWin; fpsWin = null; w.destroy();
  }
}

// macOS-style genie when an app window minimizes into / restores from the taskbar.
let genieHide = null;
let lastGenie = new Map();
function createGenie() {
  genieWin = widgetWindow('genie.html', { level: 'screen-saver', web: { backgroundThrottling: false } });
  genieWin.setIgnoreMouseEvents(true);
}
// Explorer briefly raises its own taskbar while a window minimizes/restores: cover it again
// immediately and a few times right after.
function raiseCoverSoon() {
  for (const ms of [0, 60, 180, 400]) setTimeout(() => keepCoverOnTop(true), ms);
}

function onMinimizeEvent(kind, hwnd) {
  raiseCoverSoon();
  // Restores are left to Windows (the window is already on screen); just refresh its picture.
  if (kind === 'restore') { setTimeout(() => snapForeground(hwnd), 400); return; }
  if (!config.get('genie') || !genieWin || fullscreenApp) return;
  const now = Date.now();
  if (now - (lastGenie.get(hwnd) || 0) < 600) return; // de-duplicate
  lastGenie.set(hwnd, now);
  const w = (monitor ? monitor.state.windows : []).find((x) => x.hwnd === hwnd);
  if (!w) return; // only windows the taskbar shows
  const r = win32.windowRect(hwnd);
  if (!r) return;
  const d = screen.getPrimaryDisplay();
  const from = screen.screenToDipRect(null, { x: r.left, y: r.top, width: r.right - r.left, height: r.bottom - r.top });
  const slot = taskbarSlots.find((x) => x.hwnds.includes(hwnd)) || taskbarSlots.find((x) => w.appId && x.appId === w.appId);
  const tb = taskbar && taskbar.isVisible() ? taskbar.getBounds() : null;
  const to = { x: slot ? slot.x : (tb ? tb.x + tb.width / 2 : d.bounds.x + d.bounds.width / 2), y: tb ? tb.y + tb.height / 2 : d.workArea.y + d.workArea.height };
  const play = (image) => {
    const ms = 520;
    genieWin.setBounds(d.bounds);
    genieWin.webContents.send('genie', {
      kind, ms, icon: w.icon, title: w.title, image,
      from: { x: from.x - d.bounds.x, y: from.y - d.bounds.y, width: from.width, height: from.height },
      to: { x: to.x - d.bounds.x, y: to.y - d.bounds.y },
    });
    genieWin.showInactive();
    console.log(`[genie] ${kind} ${w.exe} snapshot=${!!image} -> x=${Math.round(to.x)}`);
    if (process.env.PURPLEOS_GENIE_SHOT) { // testing: save a mid-animation frame
      for (const t of [150, 300]) setTimeout(() => genieWin.webContents.capturePage().then((im) => fs.writeFileSync(path.join(app.getPath('temp'), `purpleos-genie-${t}.png`), im.toPNG())), t);
    }
    clearTimeout(genieHide);
    genieHide = setTimeout(() => { if (genieWin && !genieWin.isDestroyed()) genieWin.hide(); }, ms + 120);
  };
  // The real window picture (like macOS), taken just before it minimized; a glass ghost otherwise.
  const snap = windowSnaps.get(hwnd);
  play(snap && Date.now() - snap.at < 60000 ? snap.url : null);
}

// Windows clear a window's picture the moment it starts minimizing, so PurpleOS keeps a fresh
// small snapshot of the active app window (on focus change + every few seconds, worker thread).
const windowSnaps = new Map();
let snapBusy = false;
function snapForeground(hwnd) {
  if (snapBusy || !config.get('genie') || fullscreenApp || !monitor) return;
  const fg = typeof hwnd === 'number' ? hwnd : monitor.state.foreground;
  // (a just-restored window may still look minimized in the last 2 s poll: trust the caller)
  if (typeof hwnd !== 'number' && !monitor.state.windows.some((x) => x.hwnd === fg && !x.minimized)) return;
  const r = win32.windowRect(fg);
  if (!r || r.left <= -30000) return;
  snapBusy = true;
  win32.snapshotWindow(fg, r.right - r.left, r.bottom - r.top, 1000, (img) => {
    snapBusy = false;
    if (!img) return;
    try {
      const url = nativeImage.createFromBitmap(img.bgra, { width: img.width, height: img.height }).toJPEG(85).toString('base64');
      windowSnaps.set(fg, { url: `data:image/jpeg;base64,${url}`, at: Date.now() });
      if (windowSnaps.size > 16) windowSnaps.delete(windowSnaps.keys().next().value);
    } catch { /* ignore */ }
  });
}

// Windows' own minimize animation would play at the same time as the genie; switch it off
// for this session while the genie is on (never written to the registry) and restore on exit.
function applySystemMinAnimation() {
  const want = !!config.get('genie');
  if (want) {
    if (config.get('restoreMinAnim') == null) {
      const orig = win32.getMinMaxAnimation();
      if (orig == null) return;
      config.set('restoreMinAnim', orig);
      config.flush();
    }
    win32.setMinMaxAnimation(false);
  } else {
    restoreSystemMinAnimation();
  }
}
function restoreSystemMinAnimation() {
  const orig = config && config.get('restoreMinAnim');
  if (orig == null) return;
  win32.setMinMaxAnimation(!!orig);
  config.set('restoreMinAnim', null);
  config.flush();
}

/** PurpleOS Start / search (Win key tap, Ctrl+Alt+P, Start button). */
function toggleSearch(focusSearch) {
  if (flyout.isVisible() && flyoutState.kind === 'start') { hideFlyout(); return; }
  showFlyout('start', { align: config.get('taskbarCentered') === false ? 'left' : 'center', force: true, data: focusSearch ? { focusSearch: true } : null });
  // a keyboard hook doesn't make PurpleOS the foreground app: take focus like a taskbar click
  win32.focusWindow(win32.hwndFromBuffer(flyout.getNativeWindowHandle()));
}

// Win key: tap = PurpleOS search, hold 3 s = the normal Windows Start menu.
function applyWinKey() {
  if (config.get('winKeySearch') === false) { win32.unwatchWinKey(); return; }
  const hold = (on) => { if (taskbar && !taskbar.isDestroyed()) taskbar.webContents.send('winhold', on); };
  win32.watchWinKey({
    holdMs: 3000,
    onDown: () => hold(true),
    onUp: () => hold(false),
    onTap: () => { hold(false); toggleSearch(true); },
    onHold: () => { hold(false); hideFlyout(); },
  });
}

function createTray() {
  tray = new Tray(path.join(ASSETS, 'tray.png'));
  tray.setToolTip('PurpleOS');
  refreshTrayMenu();
  tray.on('click', () => showHub());
}

function cleanupShell() {
  if (appBarHwnd) { win32.appBarRemove(appBarHwnd); appBarHwnd = 0; }
  try { win32.setExplorerTaskbarHidden(false); } catch { /* ignore */ }
  try { win32.unwatchMinimize(); } catch { /* ignore */ }
  try { win32.unwatchWinKey(); } catch { /* ignore */ }
  try { win32.unwatchForeground(); } catch { /* ignore */ }
  try { restoreSystemMinAnimation(); } catch { /* ignore */ }
  if (media) media.stop();
  try { chess.stop(); } catch { /* ignore */ }
}

function exitPurpleOS() {
  if (quitting) return;
  quitting = true;
  monitor && monitor.stop();
  cleanupShell();
  globalShortcut.unregisterAll();
  config && config.flush();
  for (const w of windows()) w.destroy();
  if (tray) tray.destroy();
  app.quit();
}

// ---------------------------------------------------------------- IPC
function registerIpc() {
  ipcMain.handle('purple', async (e, cmd, arg = {}) => {
    switch (cmd) {
      case 'snapshot': return snapshot();
      case 'action': return performAction(arg.action, arg);
      case 'rescan': return rescan({ announce: true });
      case 'flyout': {
        if (arg.kind === 'menu') arg.width = 280;
        if (arg.kind === 'weather') arg.data = { reset: true };
        if (arg.kind === 'menu' && arg.items) arg.height = Math.min(520, 16 + arg.items.reduce((h, i) => h + (i.sep ? 9 : 36), 0) + (arg.header ? 52 : 0));
        if (arg.kind === 'menu') arg.data = { items: arg.items, header: arg.header, id: arg.id, hwnd: arg.hwnd };
        showFlyout(arg.kind, arg);
        return true;
      }
      case 'hideFlyout': hideFlyout(); return true;
      case 'showHub': hideFlyout(); showHub(arg.view); return true;
      case 'hubWindow': {
        if (arg.op === 'minimize') hub.minimize();
        if (arg.op === 'toggleMax') setHubFull(!hubFull);
        if (arg.op === 'hide') hub.hide();
        if (arg.op === 'reset') hub.webContents.send('hub:open');
        return hubFull;
      }
      case 'addFolder': {
        const r = await dialog.showOpenDialog(hub, { title: 'Add a folder with apps or games', properties: ['openDirectory'] });
        if (r.canceled || !r.filePaths[0]) return libraryPayload();
        config.set('userFolders', [...new Set([...config.get('userFolders'), r.filePaths[0]])]);
        broadcast('config', config.data);
        return rescan({ announce: true });
      }
      case 'removeFolder': {
        config.set('userFolders', config.get('userFolders').filter((f) => f !== arg.path));
        broadcast('config', config.data);
        return rescan({ announce: false });
      }
      case 'addApp': {
        const r = await dialog.showOpenDialog(hub, {
          title: 'Add an application to PurpleOS', properties: ['openFile', 'multiSelections'],
          filters: [{ name: 'Applications and shortcuts', extensions: ['exe', 'lnk'] }],
        });
        if (r.canceled) return libraryPayload();
        return addPaths(r.filePaths);
      }
      case 'addPaths': return addPaths(arg.paths || [], arg.pin);
      case 'setSetting': {
        if (arg.key === 'autoStart') { setAutoStart(arg.value); broadcast('config', config.data); return config.data; }
        config.set(arg.key, arg.value);
        if (arg.key === 'taskbarEnabled') { setTaskbarEnabled(arg.value); return config.data; }
        if (arg.key === 'showFps') updateFpsWidget();
        if (arg.key === 'genie') applySystemMinAnimation();
        if (arg.key === 'winKeySearch') applyWinKey();
        if (arg.key === 'language') {
          // every window re-renders in the new language
          setTimeout(() => { for (const w of windows()) w.webContents.reload(); setTimeout(() => showHub('settings'), 900); }, 50);
        }
        if (arg.key === 'mediaWidget') placeMediaWidget();
        if (arg.key === 'reserveSpace' || arg.key === 'coverWindowsTaskbar') placeTaskbar();
        broadcast('config', config.data);
        return config.data;
      }
      case 'setNotifyPref': {
        config.set('notifications', { ...config.data.notifications, [arg.key]: arg.value });
        broadcast('config', config.data);
        return config.data;
      }
      case 'grantNotifications': grantNotifications(); return config.data;
      case 'revokeNotifications': revokeNotifications(); return config.data;
      case 'markNotificationsRead': notifications = notifications.map((n) => ({ ...n, read: true })); broadcast('notifications', notifications); return true;
      case 'clearNotifications': notifications = []; broadcast('notifications', notifications); return true;
      case 'dismissNotification': notifications = notifications.filter((n) => n.id !== arg.id); broadcast('notifications', notifications); return true;
      case 'openSettingsUri': {
        // Only Windows Settings pages (ms-settings:) - read-only navigation.
        if (/^ms-settings:[\w-]*$/.test(arg.uri)) await shell.openExternal(arg.uri);
        return true;
      }
      case 'system': return systemInfo();
      case 'autoStart': return autoStartState();
      case 'openFolder': {
        // Settings -> "Open folder": where PurpleOS is installed, or its own data folder.
        const dir = arg.which === 'data' ? app.getPath('userData') : app.isPackaged ? path.dirname(process.execPath) : app.getAppPath();
        await shell.openPath(dir);
        return dir;
      }
      case 'weather': return weatherCommand(arg);
      case 'news': {
        // news for the city shown on the taskbar (Settings -> weather locations)
        const w = config.get('weather') || {};
        const r = (w.regions || []).find((x) => x.id === w.primary) || (w.regions || [])[0];
        if (!r) return { error: 'Add a city in the weather panel first.' };
        try { return await cityNews({ city: r.name, country: r.country, uiLang: config.get('language') }); } catch (e) { return { city: r.name, error: e.message }; }
      }
      case 'openLink': {
        // news articles open in the default browser; only https links are accepted
        try { const u = new URL(String(arg.url)); if (u.protocol === 'https:') await shell.openExternal(u.href); } catch { /* ignore */ }
        return true;
      }
      case 'cloud': return cloudCommand(arg);
      case 'chess': {
        if (arg.op === 'status') return { engine: chess.available(), path: chess.path() };
        if (arg.op === 'move') {
          try { return { move: await chess.bestMove(String(arg.fen || ''), arg.level) }; } catch (e) { return { error: e.message }; }
        }
        if (arg.op === 'pickEngine') {
          const r = await dialog.showOpenDialog(hub, { title: 'Choose a UCI chess engine (e.g. stockfish.exe)', properties: ['openFile'], filters: [{ name: 'Engine', extensions: ['exe'] }] });
          if (!r.canceled && r.filePaths[0]) { chess.stop(); config.set('chessEnginePath', r.filePaths[0]); broadcast('config', config.data); }
          return { engine: chess.available(), path: chess.path() };
        }
        return null;
      }
      case 'media': return media ? media.command(arg.cmd, arg.app) : false;
      case 'mediaCollapse': {
        config.set('mediaCollapsed', !!arg.on);
        broadcast('config', config.data);
        placeMediaWidget();
        return true;
      }
      case 'slots': taskbarSlots = Array.isArray(arg.slots) ? arg.slots : []; return true;
      case 'exit': exitPurpleOS(); return true;
      default: throw new Error(`unknown command ${cmd}`);
    }
  });
}

// ---------------------------------------------------------------- online (Supabase)
// Windows notification for online events, unless you are already looking at PurpleOS
function cloudToast(title, body) {
  if (hub && !hub.isDestroyed() && hub.isVisible() && hub.isFocused()) return;
  notify(title, body, { toast: true, silent: true }); // PurpleOS plays its own message sound (Settings)
}

function cloudEvent(type, payload) {
  broadcast('cloud', { type, payload });
  if (!cloud || !cloud.user) return;
  if (type === 'message' && payload.incoming && payload.message) {
    cloud.minis([payload.message.sender]).then((m) => {
      const p = m[payload.message.sender];
      cloudToast(p ? p.nickname : 'New message', String(payload.message.body).slice(0, 140));
    }).catch(() => {});
  }
  if (type === 'friends' && payload.type === 'INSERT' && payload.row && payload.row.addressee === cloud.user.id) {
    cloud.minis([payload.row.requester]).then((m) => {
      const p = m[payload.row.requester];
      notify('Friend request', `${p ? p.nickname : 'A player'} wants to be your friend. Open PurpleOS → Profile → Friends.`, { toast: true, silent: true });
    }).catch(() => {});
  }
  if (type === 'follower' && payload.row) {
    cloud.minis([payload.row.follower]).then((m) => {
      const p = m[payload.row.follower];
      notify('New follower', `${p ? p.nickname : 'A player'} followed you.`, { toast: true, silent: true });
    }).catch(() => {});
  }
  if (type === 'mention' && payload.mention) {
    cloud.client.from('posts').select('author').eq('id', payload.mention.post_id).maybeSingle()
      .then(({ data }) => (data ? cloud.minis([data.author]) : {}))
      .then((m) => { const p = Object.values(m)[0]; notify('You were tagged', `${p ? p.nickname : 'A player'} tagged you in a post.`, { toast: true, silent: true }); })
      .catch(() => {});
  }
  if (type === 'post' && payload.post && ['approved', 'rejected'].includes(payload.post.status)) {
    notify(payload.post.status === 'approved' ? 'Post published' : 'Post rejected',
      payload.post.status === 'approved' ? 'A moderator approved your post. Everyone can see it now.' : `A moderator rejected your post${payload.post.reject_reason ? `: ${payload.post.reject_reason}` : '.'}`, { toast: true });
  }
  if (type === 'chess' && payload.type === 'INSERT' && payload.game && cloud && cloud.user
      && payload.game.status === 'invited' && payload.game.inviter !== cloud.user.id) {
    cloud.getProfile(payload.game.inviter).then((p) => {
      notify('Chess invitation', `${p ? p.nickname : 'A player'} invites you to a game of chess. Open PurpleOS → Profile to accept.`, { toast: true });
    }).catch(() => {});
  }
}

async function cloudCommand(arg) {
  if (!cloud) return { error: 'not ready' };
  try {
    switch (arg.op) {
      case 'state': return cloud.state();
      case 'setConfig': return await cloud.setConfig(arg.url, arg.anonKey);
      case 'signUp': return await cloud.signUp(arg);
      case 'signIn': return await cloud.signIn(arg);
      case 'signOut': return await cloud.signOut();
      case 'updateProfile': return await cloud.updateProfile(arg.profile || {});
      case 'pickPicture': {
        const r = await dialog.showOpenDialog(hub, {
          title: arg.kind === 'banner' ? 'Choose a banner (wide picture, up to 6 MB)' : arg.kind === 'post' ? 'Choose a picture for your post' : 'Choose an avatar (up to 4 MB)',
          properties: ['openFile'], filters: [{ name: 'Pictures', extensions: ['png', 'jpg', 'jpeg', 'webp'] }],
        });
        if (r.canceled || !r.filePaths[0]) return { canceled: true };
        return cloud.registerPick(arg.kind, r.filePaths[0]);
      }
      case 'submitPicture': return await cloud.submitPicture(arg.token, arg.crop);
      case 'createPost': return await cloud.createPost(arg.token, arg.crop, arg.caption);
      case 'posts': return await cloud.userPosts(arg.userId);
      case 'deletePost': return await cloud.deletePost(arg.id);
      case 'moderatePost': return await cloud.moderatePost(arg);
      case 'profileByNick': return await cloud.profileByNickname(arg.nickname);
      case 'friends': return await cloud.friends();
      case 'follow': return await cloud.follow(arg.userId, !!arg.on);
      case 'followList': return await cloud.followList(arg.userId, arg.kind);
      case 'friendAction': return await cloud.friendAction(arg.userId, arg.action);
      case 'conversations': return await cloud.conversations();
      case 'thread': return await cloud.thread(arg.userId, arg.before);
      case 'sendMessage': return await cloud.sendMessage(arg.userId, arg.body);
      case 'markRead': return await cloud.markRead(arg.userId);
      case 'unread': return await cloud.unreadCount();
      case 'online': return [...cloud.online];
      case 'removePicture': return await cloud.removePicture(arg.kind);
      case 'linkDiscord': return await cloud.linkDiscord((url) => shell.openExternal(url));
      case 'unlinkDiscord': return await cloud.unlinkDiscord();
      case 'search': return await cloud.searchPlayers(arg.q);
      case 'profile': return await cloud.getProfile(arg.id);
      case 'modQueue': return await cloud.moderationQueue();
      case 'moderate': return await cloud.moderate(arg);
      case 'setRole': return await cloud.setRole(arg.userId, arg.role);
      case 'invite': return await cloud.inviteChess(arg.opponentId, arg.color);
      case 'games': return await cloud.myGames();
      case 'updateGame': return await cloud.updateGame(arg.id, arg.patch || {});
      default: return { error: `unknown cloud command ${arg.op}` };
    }
  } catch (e) {
    const cause = e.cause ? ` (${e.cause.code || ''} ${e.cause.message || e.cause})` : '';
    logLine(`[cloud] ${arg.op}: ${e.message}${cause}`);
    return { error: e.message + cause };
  }
}

async function weatherCommand(arg) {
  const w = { ...config.get('weather') };
  switch (arg.op) {
    case 'search': return Weather.search(arg.q, arg.lang || 'ru').catch((e) => ({ error: e.message }));
    case 'add': {
      const p = arg.place;
      if (!p || typeof p.lat !== 'number' || typeof p.lon !== 'number') return false;
      if (!w.regions.some((r) => r.id === p.id)) w.regions = [...w.regions, { id: String(p.id), name: String(p.name).slice(0, 80), admin: String(p.admin || '').slice(0, 80), country: String(p.country || '').slice(0, 60), lat: p.lat, lon: p.lon }].slice(0, 12);
      if (arg.primary || !w.primary) w.primary = String(p.id);
      break;
    }
    case 'remove': w.regions = w.regions.filter((r) => r.id !== arg.id); if (w.primary === arg.id) w.primary = w.regions[0] ? w.regions[0].id : null; break;
    case 'primary': if (w.regions.some((r) => r.id === arg.id)) w.primary = arg.id; break;
    case 'unit': w.unit = arg.unit === 'F' ? 'F' : 'C'; break;
    case 'refresh': break;
    default: return false;
  }
  config.set('weather', w);
  broadcast('config', config.data);
  await weather.refresh();
  return weather.state;
}

async function addPaths(paths, pin) {
  const manual = config.get('manualApps');
  let added = 0;
  for (const p of paths) {
    if (!/\.(exe|lnk)$/i.test(p) || !fs.existsSync(p)) continue;
    if (manual.some((m) => m.path.toLowerCase() === p.toLowerCase())) continue;
    const entry = { path: p, name: path.basename(p).replace(/\.(exe|lnk)$/i, '') };
    if (/\.lnk$/i.test(p)) {
      try {
        const s = shell.readShortcutLink(p);
        entry.target = s.target;
        entry.args = s.args;
      } catch { continue; }
    }
    manual.push(entry);
    added++;
  }
  config.set('manualApps', manual);
  const res = await rescan({ announce: false });
  if (added) notify('App added', `${added} app${added > 1 ? 's' : ''} added to your PurpleOS library.`);
  if (pin) {
    for (const p of paths) {
      const a = library.apps.find((x) => x.sources.includes('user-added') && (x.launch.path || '').toLowerCase() === p.toLowerCase());
      if (a) setPinned(a.id, true);
    }
  }
  return res;
}

// ---------------------------------------------------------------- lifecycle
// `electron . --quit` (or `npm run quit`) asks a running PurpleOS to exit safely.
// `electron . --view=library` opens the running Hub on a page.
app.on('second-instance', (_e, argv) => {
  if (argv.includes('--quit')) return exitPurpleOS();
  // Test hooks: `--flyout=background` opens a taskbar flyout, `--taskbar-menu` the taskbar's right-click menu.
  const tb = argv.find((a) => a.startsWith('--taskbar='));
  if (tb) return setTaskbarEnabled(tb.slice(10) !== 'off');
  const fl = argv.find((a) => a.startsWith('--flyout='));
  if (fl) {
    const kind = fl.slice(9);
    if (kind === 'none') return hideFlyout();
    const [w, h] = FLYOUT_SIZES[kind] || [];
    return showFlyout(kind, { align: 'right', force: true, height: h || 300, width: w, data: kind === 'weather' ? { reset: true } : null });
  }
  if (argv.includes('--hub-hide') && hub) return hub.hide();
  // `--capture=flyout|taskbar|hub|media|fps` saves that window's current image (for testing).
  // `--set=key=jsonValue` changes a setting from the command line, e.g. --set=showFps=true
  const st = argv.find((a) => a.startsWith('--set='));
  if (st) {
    const [key, ...rest] = st.slice(6).split('=');
    let value = rest.join('=');
    try { value = JSON.parse(value); } catch { /* plain string */ }
    if (key in config.data) {
      config.set(key, value);
      if (key === 'taskbarEnabled') setTaskbarEnabled(value !== false);
      if (key === 'showFps') updateFpsWidget();
      if (key === 'genie') applySystemMinAnimation();
      if (key === 'mediaWidget' || key === 'mediaCollapsed') placeMediaWidget();
      broadcast('config', config.data);
    }
    return undefined;
  }
  // `--media-test` shows the mini player with sample data for 10 s (UI testing without music).
  if (argv.includes('--media-test') && media) {
    media.set([{ app: 'Spotify.exe', title: 'Purple Rain', artist: 'Prince', album: '', status: 'Playing', playing: true, art: pathToFileURL(path.join(ASSETS, 'icon.png')).href, canNext: true, canPrev: true, position: 83, duration: 520, player: 'Spotify' }]);
    setTimeout(() => media.set([]), 10000);
    return undefined;
  }
  // `--diag-images` lists every <img> that failed to load on each Hub page and the taskbar.
  if (argv.includes('--diag-images')) {
    (async () => {
      const broken = (pre) => `new Promise((res) => setTimeout(() => res([...document.images].filter((i) => i.complete && !i.naturalWidth).map((i) => '${pre}: ' + i.getAttribute('src'))), 1500))`;
      const out = [];
      for (const v of ['home', 'library', 'games', 'running', 'settings']) {
        hub.webContents.send('hub:view', v);
        out.push(...await hub.webContents.executeJavaScript(broken(v)));
      }
      out.push(...await taskbar.webContents.executeJavaScript(broken('taskbar')));
      fs.writeFileSync(path.join(app.getPath('temp'), 'purpleos-broken-images.json'), JSON.stringify(out, null, 1));
    })().catch((e) => console.log('[diag]', e.message));
    return undefined;
  }
  // `--hub-click=<css selector>` clicks a Hub element (UI testing)
  const hc = argv.find((a) => a.startsWith('--hub-click='));
  if (hc) { hub.webContents.executeJavaScript(`document.querySelector(${JSON.stringify(hc.slice(12))})?.click()`); return undefined; }
  // `--hub-hit=<selector>`: which element really receives a click at that element's centre (UI testing)
  const hh = argv.find((a) => a.startsWith('--hub-hit='));
  if (hh) {
    hub.webContents.executeJavaScript(`[...document.querySelectorAll(${JSON.stringify(hh.slice(10))})].map((el) => {
      const r = el.getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return (el.outerHTML.slice(0, 60)) + ' -> ' + (top ? (top === el || el.contains(top) ? 'OK' : 'BLOCKED by ' + top.outerHTML.slice(0, 120)) : 'nothing');
    }).join(' || ')`).then((r) => fs.writeFileSync(path.join(app.getPath('temp'), 'purpleos-hit.txt'), String(r)));
    return undefined;
  }
  // `--hub-test=<file.js>` (development only, never in the packaged app): run a UI test script in the Hub
  const ht = argv.find((a) => a.startsWith('--hub-test=') || a.startsWith('--flyout-test='));
  if (ht && !app.isPackaged) {
    const code = fs.readFileSync(ht.slice(ht.indexOf('=') + 1), 'utf8');
    (ht.startsWith('--flyout-test=') ? flyout : hub).webContents.executeJavaScript(`(async () => { ${code} })()`).then((r) => fs.writeFileSync(path.join(app.getPath('temp'), 'purpleos-test.txt'), String(r)))
      .catch((e) => fs.writeFileSync(path.join(app.getPath('temp'), 'purpleos-test.txt'), `ERROR ${e.message}`));
    return undefined;
  }
  const cap = argv.find((a) => a.startsWith('--capture='));
  if (cap) {
    const [name, file] = cap.slice(10).split('|');
    const w = { flyout, taskbar, hub, media: mediaWin, fps: fpsWin }[name];
    if (w && !w.isDestroyed()) w.webContents.capturePage().then((img) => fs.writeFileSync(file || path.join(app.getPath('temp'), `purpleos-${name}.png`), img.toPNG()));
    return undefined;
  }
  if (argv.includes('--taskbar-menu')) {
    return taskbar.webContents.executeJavaScript(`document.getElementById('bar').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 300, clientY: 10 }))`);
  }
  const v = argv.find((a) => a.startsWith('--view='));
  showHub(v ? v.slice(7) : undefined);
});
if (process.argv.includes('--quit')) { app.quit(); return; }

app.whenReady().then(async () => {
  config = new Config(app.getPath('userData'), logLine);
  readWindowsClock();
  // follow changes made in Windows' region settings
  setInterval(() => { const before = winClock.hour12; readWindowsClock(); if (before !== winClock.hour12) broadcast('config', config.data); }, 60000);
  logLine(`[start] PurpleOS ${app.getVersion()} from ${process.env.PORTABLE_EXECUTABLE_FILE || process.execPath}`);
  // save before Windows shuts down, restarts, signs out or sleeps
  const { powerMonitor } = require('electron');
  for (const ev of ['shutdown', 'suspend', 'lock-screen']) powerMonitor.on(ev, () => { try { config.flush(); } catch { /* ignore */ } });
  const cacheDir = path.join(app.getPath('userData'), 'cache');
  fs.mkdirSync(cacheDir, { recursive: true });
  detector = new Detector({ cacheDir });
  icons = new IconCache(path.join(cacheDir, 'icons'));
  loadCachedLibrary();

  registerIpc();
  createTaskbar();
  createFlyout();
  createHub();
  createTray();
  createGenie();
  mediaWin = widgetWindow('media.html');
  updateFpsWidget();
  win32.watchMinimize(onMinimizeEvent);
  win32.watchForeground(() => raiseCoverSoon());
  applySystemMinAnimation();

  cloud = new Cloud({
    dir: app.getPath('userData'),
    bundledConfig: path.join(__dirname, 'cloud-config.json'),
    onEvent: cloudEvent,
    log: logLine,
  });
  cloud.init().catch((e) => logLine(`[cloud] init: ${e.message}`));

  weather = new Weather({ getConfig: () => config.get('weather'), onUpdate: (st) => broadcast('weather', st) });
  weather.start();
  media = new Media({
    artDir: path.join(app.getPath('userData'), 'cache', 'media'),
    onUpdate: (st) => { broadcast('media', st); placeMediaWidget(); },
    // the player app's own icon for the basic (no session) player
    iconFor: (exe) => { const a = library.apps.find((x) => x.exePath && x.exePath.toLowerCase() === String(exe).toLowerCase()); return a ? a.icon : null; },
    // no session yet: show the player app's window so the user can press play there
    mediaKey: (exe) => {
      const a = library.apps.find((x) => x.exePath && x.exePath.toLowerCase() === String(exe).toLowerCase());
      if (a) activateApp(a.id);
    },
  });

  monitor = new Monitor({
    getApps: () => library.apps.filter((a) => !isSelf(a)),
    iconCache: icons,
    onChange: (next, prev) => {
      broadcast('running', next);
      updateFullscreen();
      if (next.foreground !== prev.foreground) setTimeout(() => snapForeground(), 350);
      const n = config.data.notifications;
      const was = new Set(prev.running);
      const now = new Set(next.running);
      for (const a of library.apps) {
        const started = now.has(a.id) && !was.has(a.id);
        const stopped = was.has(a.id) && !now.has(a.id);
        if (!started && !stopped) continue;
        if (!prev.windows.length && !prev.running.length) continue; // first sample
        if (a.known === 'discord' && n.discord) {
          notify(started ? 'Discord is running' : 'Discord closed', started ? 'Discord started on this PC.' : 'Discord is no longer running.', { toast: true, appId: a.id });
        } else if (n.appEvents && config.get('pinned').includes(a.id)) {
          notify(started ? `${a.name} started` : `${a.name} closed`, '', { toast: true, appId: a.id });
        }
      }
    },
  });
  monitor.start();

  setInterval(() => {
    sampleCpu();
    if (taskbar && !taskbar.isDestroyed()) taskbar.webContents.send('system', systemInfo());
  }, 4000);

  setInterval(() => keepCoverOnTop(), 300);
  setInterval(() => snapForeground(), 3000); // keeps the genie's window picture fresh
  // Start the music helper only while Spotify / Yandex Music is running.
  setInterval(() => { if (monitor) media.sync(monitor.procs); }, 3000);
  // Windows taskbar moved, resized or switched auto-hide: re-check every few seconds.
  setInterval(() => { if (config.get('coverWindowsTaskbar')) placeTaskbar(); }, 3000);

  let placeTimer = null;
  screen.on('display-metrics-changed', () => {
    clearTimeout(placeTimer);
    placeTimer = setTimeout(() => {
      placeTaskbar();
      if (hubFull) setHubFull(true); // follow work-area changes
    }, 300);
  });

  // Start menu hotkey: first combination that no other app (e.g. Claude's Ctrl+Alt+Space) owns.
  const toggleStart = () => toggleSearch(false);
  applyWinKey();
  // Windows silently drops a keyboard hook that ever answers too slowly: re-arm it regularly.
  setInterval(() => { if (config.get('winKeySearch') !== false) { win32.unwatchWinKey(); applyWinKey(); } }, 60000);
  startHotkey = ['Control+Alt+P', 'Alt+Shift+P', 'Control+Shift+Alt+P']
    .find((acc) => { try { return globalShortcut.register(acc, toggleStart); } catch { return false; } }) || null;
  console.log('[hotkey] start menu:', startHotkey || 'none available');
  broadcast('config', config.data);

  await rescan({ announce: false });
});

app.on('window-all-closed', (e) => { if (!quitting) e.preventDefault(); });
app.on('before-quit', () => { quitting = true; cleanupShell(); });
app.on('will-quit', () => { cleanupShell(); globalShortcut.unregisterAll(); });
process.on('exit', cleanupShell);
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => exitPurpleOS());
process.on('uncaughtException', (e) => {
  logLine(`[uncaught] ${e && e.stack ? e.stack : e}`);
  // Never leave a reserved screen area behind.
  cleanupShell();
});
