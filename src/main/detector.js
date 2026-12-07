'use strict';
// PurpleOS application detection: runs the read-only PowerShell scan and merges
// its sources (Start apps registration, Start Menu/Desktop shortcuts, Appx
// packages, App Paths, Uninstall info, aliases, user folders, known locations)
// into one verified, de-duplicated list. Every app returned has a launch target
// that was confirmed to exist at scan time.
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');
const { steamNotInstalled } = require('./steamOwned');
const { KNOWN_APPS, categorize } = require('./knownApps');

const PS_DIR = path.join(__dirname, 'ps').replace('app.asar', 'app.asar.unpacked');

const KNOWN_FOLDERS = {
  '{6D809377-6AF0-444B-8957-A3773F02200E}': process.env.ProgramW6432 || process.env.ProgramFiles,
  '{905E63B6-C1BF-494E-B29C-65B732D3D21A}': process.env.ProgramFiles,
  '{7C5A40EF-A0FB-4BFC-874A-C0F2E0B9FA8E}': process.env['ProgramFiles(x86)'],
  '{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}': path.join(process.env.SystemRoot || 'C:\\Windows', 'System32'),
  '{D65231B0-B2F1-4857-A4CE-A8E7C6EA7D27}': path.join(process.env.SystemRoot || 'C:\\Windows', 'SysWOW64'),
  '{F38BF404-1D43-42F2-9305-67DE0B28FC23}': process.env.SystemRoot || 'C:\\Windows',
  '{F1B32785-6FBA-4FCF-9D55-7B8E7F157091}': process.env.LOCALAPPDATA,
  '{3EB685DB-65F9-4CF6-A03A-E3EF65729F3D}': process.env.APPDATA,
  '{5E6C858F-0E22-4760-9AFE-EA3317B67173}': os.homedir(),
};

const NOISE_NAME = /(uninstall|деинсталл|удален|удалить|readme|read me|release notes|what's new|help\b|справка|documentation|manual|license|лиценз|website|on the web|support center|\bfaq\b|changelog|crash report)/i;
const NOISE_EXE = /^(unins\d*|uninstall|uninst|setup|install|helper|crashpad_handler|update)\.exe$/i;

const lc = (s) => (s || '').toLowerCase();
const idOf = (s) => crypto.createHash('sha1').update(lc(s)).digest('hex').slice(0, 16);
const exists = (p) => { try { return !!p && fs.existsSync(p); } catch { return false; } };

function runPowerShell(script, args, timeoutMs = 60000) {
  return new Promise((resolve, reject) => {
    execFile('powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Sta', '-File', path.join(PS_DIR, script), ...args],
      { windowsHide: true, timeout: timeoutMs, maxBuffer: 16 * 1024 * 1024 },
      (err, _stdout, stderr) => (err ? reject(new Error(`${script}: ${err.message} ${stderr || ''}`)) : resolve()));
  });
}

function resolveKnownFolderPath(p) {
  const m = /^(\{[0-9A-F-]+\})\\(.*)$/i.exec(p);
  if (!m) return p;
  const base = KNOWN_FOLDERS[m[1].toUpperCase()];
  return base ? path.join(base, m[2]) : null;
}

/** Steam games that are actually installed (appmanifest present). */
function readSteamLibrary(steamPath) {
  const games = new Map();
  if (!steamPath) return games;
  const root = path.normalize(steamPath);
  const libs = new Set([root]);
  try {
    const vdf = fs.readFileSync(path.join(root, 'steamapps', 'libraryfolders.vdf'), 'utf8');
    for (const m of vdf.matchAll(/"path"\s+"([^"]+)"/g)) libs.add(path.normalize(m[1].replace(/\\\\/g, '\\')));
  } catch { /* single library */ }
  for (const lib of libs) {
    const dir = path.join(lib, 'steamapps');
    let files = [];
    try { files = fs.readdirSync(dir); } catch { continue; }
    for (const f of files) {
      const m = /^appmanifest_(\d+)\.acf$/.exec(f);
      if (!m) continue;
      try {
        const acf = fs.readFileSync(path.join(dir, f), 'utf8');
        const installdir = /"installdir"\s+"([^"]+)"/.exec(acf);
        const name = /"name"\s+"([^"]+)"/.exec(acf);
        games.set(m[1], {
          id: m[1], name: name ? name[1] : null, installdir: installdir ? installdir[1] : null,
          dir: installdir ? path.join(dir, 'common', installdir[1]) : null,
        });
      } catch { /* skip */ }
    }
  }
  return games;
}

/**
 * Artwork Steam already keeps on disk for the library view (appcache/librarycache).
 * Read-only, no network. Handles both the old flat layout (<id>_header.jpg) and the
 * newer per-game folders, with optional language suffixes (header_russian.jpg).
 */
function steamArt(steamRoot, id) {
  const art = {};
  if (!steamRoot) return art;
  const cache = path.join(path.normalize(steamRoot), 'appcache', 'librarycache');
  const files = [];
  const walk = (dir, depth) => {
    let ents = [];
    try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      if (e.isDirectory() && depth < 2) walk(path.join(dir, e.name), depth + 1);
      else if (e.isFile()) files.push(path.join(dir, e.name));
    }
  };
  walk(path.join(cache, id), 0);
  for (const suffix of ['header.jpg', 'library_hero.jpg', 'library_hero_blur.jpg', 'library_600x900.jpg', 'logo.png']) {
    const f = path.join(cache, `${id}_${suffix}`);
    if (exists(f)) files.push(f);
  }
  const pick = (re) => files.find((f) => re.test(path.basename(f)));
  art.hero = pick(/^(\d+_)?library_hero(_[a-z]+)?\.jpg$/i);
  art.heroBlur = pick(/^(\d+_)?library_hero_blur(_[a-z]+)?\.jpg$/i);
  art.header = pick(/^(\d+_)?(library_)?header(_[a-z]+)?\.jpg$/i);
  art.capsule = pick(/^(\d+_)?library_600x900(_[a-z]+)?\.jpg$/i);
  art.logo = pick(/^(\d+_)?logo(_[a-z]+)?\.png$/i);
  art.icon = pick(/^[0-9a-f]{40}\.jpg$/i) || (exists(path.join(path.normalize(steamRoot), 'steam', 'games', `${id}.ico`)) ? path.join(path.normalize(steamRoot), 'steam', 'games', `${id}.ico`) : undefined);
  for (const k of Object.keys(art)) if (!art[k]) delete art[k];
  return art;
}

/** The game's main .exe (largest in the usual places), used only to show its real icon. */
const NOT_MAIN_EXE = /unins|crash|redist|setup|start_protected_game|vc_?redist|dxsetup|dotnet|install|helper|report|updater|ue4prereq|easyanticheat|be(service|launcher)|cefprocess|webhelper/i;
function gameExeForIcon(dir) {
  if (!dir) return null;
  let best = null;
  for (const sub of ['', 'bin', 'Binaries/Win64', 'game/bin/win64', 'x64', 'bin/win64', 'System']) {
    let ents = [];
    try { ents = fs.readdirSync(path.join(dir, sub), { withFileTypes: true }); } catch { continue; }
    for (const e of ents) {
      if (!e.isFile() || !/\.exe$/i.test(e.name) || NOT_MAIN_EXE.test(e.name)) continue;
      const f = path.join(dir, sub, e.name);
      let size = 0;
      try { size = fs.statSync(f).size; } catch { continue; }
      if (!best || size > best.size) best = { f, size };
    }
    if (best && sub === '') break; // a top-level exe is the game in almost every case
  }
  return best ? best.f : null;
}

/**
 * Store / MSIX app logo straight from the package (AppxManifest.xml): the largest variant of the
 * app's Square44x44Logo (prefers "altform-unplated", made for dark backgrounds), else the
 * Square150x150Logo. Windows' shell sometimes returns only a generic placeholder for these.
 */
function packageLogo(installDir, appId) {
  if (!installDir) return null;
  let xml;
  try { xml = fs.readFileSync(path.join(installDir, 'AppxManifest.xml'), 'utf8'); } catch { return null; }
  const id = appId && appId.includes('!') ? appId.split('!')[1] : null;
  const apps = [...xml.matchAll(/<Application\s[^>]*?\bId="([^"]+)"[\s\S]*?<\/Application>/g)];
  const block = (apps.find((m) => m[1] === id) || apps[0] || [''])[0];
  const pick = (attr) => (new RegExp(`${attr}="([^"]+)"`).exec(block) || [])[1];
  const candidates = [];
  for (const rel of [pick('Square44x44Logo'), pick('Square150x150Logo')].filter(Boolean)) {
    const dir = path.join(installDir, path.dirname(rel));
    const base = path.basename(rel, path.extname(rel)).toLowerCase();
    let files = [];
    try { files = fs.readdirSync(dir); } catch { continue; }
    for (const f of files) {
      const lf = f.toLowerCase();
      if (!lf.startsWith(base) || !lf.endsWith('.png') || /contrast|lightunplated/.test(lf)) continue;
      const size = Number((/targetsize-(\d+)/.exec(lf) || [])[1]) || Number((/scale-(\d+)/.exec(lf) || [])[1]) * (base.includes('44') ? 0.44 : 1.5) || 44;
      const score = size + (/altform-unplated/.test(lf) ? 1000 : 0) + (base.includes('44') ? 500 : 0);
      candidates.push({ f: path.join(dir, f), score, size });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  const best = candidates.find((c) => c.size >= 64) || candidates[0];
  return best ? best.f : null;
}

/** Minimal parser for Valve's text KeyValues (.vdf) files. */
function parseVdf(text) {
  const root = {};
  const stack = [root];
  const re = /"((?:[^"\\]|\\.)*)"|([{}])/g;
  let key = null;
  let m;
  while ((m = re.exec(text))) {
    if (m[2] === '{') { const o = {}; stack[stack.length - 1][key] = o; stack.push(o); key = null; } else if (m[2] === '}') { stack.pop(); key = null; if (!stack.length) break; } else if (key === null) key = m[1];
    else { stack[stack.length - 1][key] = m[1]; key = null; }
  }
  return root;
}
const ci = (o, k) => o && o[Object.keys(o).find((x) => x.toLowerCase() === k.toLowerCase())];

/** Minutes played + last played time per Steam app id, for the signed-in Steam user (read-only). */
function steamPlaytime(steamRoot) {
  const out = new Map();
  if (!steamRoot) return out;
  const ud = path.join(path.normalize(steamRoot), 'userdata');
  let best = null;
  try {
    for (const id of fs.readdirSync(ud)) {
      const f = path.join(ud, id, 'config', 'localconfig.vdf');
      try { const t = fs.statSync(f).mtimeMs; if (!best || t > best.t) best = { f, t }; } catch { /* no config */ }
    }
  } catch { return out; }
  if (!best) return out;
  try {
    const v = parseVdf(fs.readFileSync(best.f, 'utf8'));
    const apps = ci(ci(ci(ci(ci(v, 'UserLocalConfigStore'), 'Software'), 'Valve'), 'Steam'), 'apps') || {};
    for (const [id, e] of Object.entries(apps)) {
      const minutes = Number(ci(e, 'Playtime') || 0);
      const last = Number(ci(e, 'LastPlayed') || 0);
      if (minutes || last) out.set(id, { minutes, last });
    }
  } catch { /* unreadable */ }
  return out;
}

// Steam "apps" that are not games (tools, runtimes) - shown in the library, not in Games.
const STEAM_NOT_GAME = /redistributable|proton|steam linux runtime|steamvr|steamworks|dedicated server|\bsdk\b|soundpad|wallpaper engine|obs studio|blender|source filmmaker|rpg maker|game ?maker|aseprite|krita/i;

// Generic hosts: a shortcut that runs a script through them is not "the" cmd/powershell
// app, so its running state can't be told apart from any other cmd/powershell window.
const GENERIC_HOSTS = new Set(['cmd.exe', 'powershell.exe', 'pwsh.exe', 'wscript.exe', 'cscript.exe', 'rundll32.exe',
  'mmc.exe', 'msiexec.exe', 'java.exe', 'javaw.exe', 'conhost.exe', 'py.exe', 'pythonw.exe', 'python.exe', 'hh.exe']);

/** How to recognise this app's processes. */
function processRulesForExe(exe, args) {
  if (!exe) return [];
  if (args && args.trim() && GENERIC_HOSTS.has(lc(path.basename(exe)))) return []; // ambiguous - never guess
  const dir = path.dirname(exe);
  const rules = [{ dir: lc(dir), base: lc(path.basename(exe)) }];
  const ps = /--processStart\s+"?([^"\s]+)/i.exec(args || ''); // Squirrel apps (Discord, Teams...)
  if (ps) rules.push({ dir: lc(dir), base: lc(ps[1]) });
  return rules;
}

class Detector {
  constructor({ cacheDir }) {
    this.cacheDir = cacheDir;
  }

  async scan({ userFolders = [], manualApps = [] } = {}) {
    const started = Date.now();
    const out = path.join(this.cacheDir, 'detect-raw.json');
    const folders = userFolders.filter(exists).join('|');
    await runPowerShell('detect.ps1', ['-Out', out, '-ExtraFolders', folders]);
    const raw = JSON.parse(fs.readFileSync(out, 'utf8').replace(/^\uFEFF/, ''));
    const result = this.merge(raw, manualApps);
    result.scanMs = Date.now() - started;
    result.scannedAt = new Date().toISOString();
    return result;
  }

  merge(raw, manualApps) {
    const arr = (x) => (Array.isArray(x) ? x : x ? [x] : []);
    const startApps = arr(raw.startApps);
    const shortcuts = arr(raw.shortcuts);
    const packages = new Map(arr(raw.packages).map((p) => [lc(p.family), p]));
    const protocols = raw.protocols || {};
    const appPaths = new Map(arr(raw.appPaths).map((a) => [lc(a.exe), a.path]));
    const aliases = new Set(arr(raw.aliases).map(lc));
    const installed = arr(raw.installed);
    const steamGames = readSteamLibrary(raw.steam && raw.steam.path);

    const byName = new Map();
    for (const s of shortcuts) {
      const k = lc(s.name);
      if (!byName.has(k) || (byName.get(k).source !== 'startmenu' && s.source === 'startmenu')) byName.set(k, s);
    }
    // Any shortcut named exactly like a registered Start app is that app.
    const startNames = new Set(startApps.map((s) => lc((s.name || '').trim())));
    const consumed = new Set(shortcuts.filter((s) => startNames.has(lc(s.name))).map((s) => lc(s.path)));
    const apps = [];
    const seen = new Set();

    const add = (app) => {
      // Same name + same target = duplicate registration
      const dupKey = `${lc(app.name)}|${lc(app.exePath || app.launch.url || app.appId || app.id)}`;
      if (seen.has(app.id) || seen.has(dupKey)) return;
      seen.add(app.id);
      seen.add(dupKey);
      app.category = app.category || categorize(app.name, `${app.exePath || ''} ${app.launch.url || ''}`);
      apps.push(app);
    };

    const fromUrl = (name, url, shortcut, sources) => {
      const scheme = lc((/^([a-z][\w.+-]*):/i.exec(url) || [])[1]);
      if (!scheme || scheme === 'http' || scheme === 'https' || scheme === 'file') return null;
      if (!protocols[scheme]) return null; // handler not registered -> not launchable
      let match = [];
      let installPath = null;
      const game = /^steam:\/\/rungameid\/(\d+)/i.exec(url);
      if (game) {
        const g = steamGames.get(game[1]);
        if (!g) return null; // shortcut left behind by an uninstalled game
        installPath = g.dir;
        if (g.dir) match = [{ dir: lc(g.dir) }];
      }
      return {
        id: idOf(`url:${url}`), name, kind: game ? 'steam-game' : 'protocol',
        launch: { type: 'protocol', url }, exePath: null, installPath,
        iconSource: shortcut ? shortcut.path : null, match, sources,
        category: game ? (categorize(name) === 'Other' ? 'Games' : categorize(name)) : undefined,
      };
    };

    // 1. Registered Start apps (authoritative list of launchable apps on Win10)
    for (const sa of startApps) {
      const name = (sa.name || '').trim();
      const appId = sa.appId || '';
      if (!name || !appId || NOISE_NAME.test(name)) continue;
      const sc = byName.get(lc(name));
      if (sc) consumed.add(lc(sc.path));

      if (appId.includes('!')) { // Store / UWP / MSIX
        const pkg = packages.get(lc(appId.split('!')[0]));
        add({
          id: idOf(`app:${appId}`), name, kind: 'uwp', appId,
          launch: { type: 'appsfolder', appId }, exePath: null,
          installPath: pkg ? pkg.installLocation : null,
          iconSource: `shell:AppsFolder\\${appId}`,
          match: pkg ? [{ dir: lc(pkg.installLocation) }] : [],
          family: pkg ? pkg.family : appId.split('!')[0], sources: ['registration', 'packages'],
        });
        continue;
      }
      if (/^[a-z][\w.+-]*:\/\//i.test(appId)) { // steam://, http:// ...
        const a = fromUrl(name, appId, sc, ['registration']);
        if (a) { a.id = idOf(`app:${appId}`); add(a); }
        continue;
      }
      if (/^\{[0-9A-F-]+\}\\|^[a-z]:\\/i.test(appId)) { // file path
        const p = resolveKnownFolderPath(appId);
        if (!p || !/\.exe$/i.test(p) || !exists(p) || NOISE_EXE.test(path.basename(p))) continue;
        const useSc = sc && sc.kind === 'lnk' && lc(path.normalize(sc.target || '')) === lc(path.normalize(p)) && exists(sc.path);
        add({
          id: idOf(`app:${appId}`), name, kind: 'win32', appId,
          launch: useSc ? { type: 'shortcut', path: sc.path } : { type: 'exe', path: p, args: '', cwd: path.dirname(p) },
          exePath: p, installPath: path.dirname(p), iconSource: `shell:AppsFolder\\${appId}`,
          match: processRulesForExe(p, useSc ? sc.args : ''), sources: ['registration', ...(useSc ? ['shortcut'] : [])],
        });
        continue;
      }
      // AppUserModelID of a Win32 app (Chrome, Discord, VS Code...)
      const target = sc && sc.kind === 'lnk' && exists(sc.target) ? sc.target : null;
      if (target && NOISE_EXE.test(path.basename(target)) && !/--processStart/i.test(sc.args || '')) continue;
      add({
        id: idOf(`app:${appId}`), name, kind: 'win32', appId,
        launch: target ? { type: 'shortcut', path: sc.path } : { type: 'appsfolder', appId },
        exePath: target, installPath: target ? path.dirname(target) : null,
        iconSource: `shell:AppsFolder\\${appId}`,
        match: processRulesForExe(target, sc && sc.args), sources: ['registration', ...(target ? ['shortcut'] : [])],
      });
    }

    // 2. Shortcuts that are not part of the Start registration (Desktop, user folders)
    const shortcutTargets = new Set(apps.filter((a) => a.exePath).map((a) => lc(a.exePath)));
    for (const sc of shortcuts) {
      if (consumed.has(lc(sc.path)) || NOISE_NAME.test(sc.name)) continue;
      const sources = [sc.source === 'userfolder' ? 'user-folder' : sc.source === 'desktop' ? 'desktop-shortcut' : 'shortcut'];
      if (sc.kind === 'url') {
        const a = fromUrl(sc.name, sc.target || '', sc, sources);
        if (a) add(a);
        continue;
      }
      const target = sc.kind === 'exe' ? sc.path : sc.target;
      if (!target || !/\.exe$/i.test(target) || !exists(target)) continue;
      if (NOISE_EXE.test(path.basename(target)) && !/--processStart/i.test(sc.args || '')) continue;
      // Same exe + no special args = same app already listed
      if (!sc.args && shortcutTargets.has(lc(target))) continue;
      add({
        id: idOf(`${sc.kind}:${sc.kind === 'exe' ? target : `${target}|${sc.args}`}`), name: sc.name, kind: 'win32',
        launch: sc.kind === 'exe' ? { type: 'exe', path: target, args: '', cwd: path.dirname(target) } : { type: 'shortcut', path: sc.path },
        exePath: target, installPath: path.dirname(target), iconSource: sc.path,
        match: processRulesForExe(target, sc.args), sources,
      });
      shortcutTargets.add(lc(target));
    }

    // 3. Apps the user added manually
    for (const m of manualApps || []) {
      if (!m || !m.path) continue;
      const isLnk = /\.lnk$/i.test(m.path);
      const exe = isLnk ? m.target : m.path;
      if (!exists(m.path) || (exe && !exists(exe))) continue; // moved/uninstalled -> not shown as launchable
      add({
        id: idOf(`manual:${m.path}`), name: m.name || path.basename(m.path).replace(/\.(exe|lnk)$/i, ''), kind: 'manual',
        launch: isLnk ? { type: 'shortcut', path: m.path } : { type: 'exe', path: m.path, args: '', cwd: path.dirname(m.path) },
        exePath: exe || null, installPath: exe ? path.dirname(exe) : null, iconSource: m.path,
        match: processRulesForExe(exe, m.args), sources: ['user-added'],
      });
    }

    // 3b. Every installed Steam game (appmanifest verified), even without a Start shortcut.
    const steamRoot = raw.steam && raw.steam.path;
    const playtime = steamPlaytime(steamRoot);
    if (protocols.steam) {
      const byGame = new Map();
      for (const a of apps) {
        const g = a.launch.type === 'protocol' && /^steam:\/\/rungameid\/(\d+)/i.exec(a.launch.url || '');
        if (g) byGame.set(g[1], a);
      }
      for (const g of steamGames.values()) {
        if (g.id === '228980' || /redistributable|steam linux runtime|^proton(?![a-z])/i.test(g.name || '')) continue; // runtimes, not apps
        let a = byGame.get(g.id);
        if (!a) {
          const name = g.name && !/^appid_\d+$/i.test(g.name) ? g.name : g.installdir || `Steam game ${g.id}`;
          if (!g.dir || !exists(g.dir)) continue; // manifest without files: not really installed
          a = {
            id: idOf(`url:steam://rungameid/${g.id}`), name, kind: 'steam-game',
            launch: { type: 'protocol', url: `steam://rungameid/${g.id}` }, exePath: null, installPath: g.dir,
            iconSource: null, match: [{ dir: lc(g.dir) }], sources: ['steam-library'],
          };
          add(a);
        }
        a.kind = 'steam-game';
        a.steam = { appId: g.id, ...steamArt(steamRoot, g.id) };
        const pt = playtime.get(g.id);
        if (pt) { a.playtime = pt.minutes; a.lastPlayed = pt.last; }
        a.isGame = !STEAM_NOT_GAME.test(a.name) && g.id !== '228980';
        if (a.isGame && (!a.category || a.category === 'Other')) a.category = 'Games';
        // Real icon: the game's own exe (usually has a 256 px icon), else its shortcut (Steam
        // shortcuts often carry only a 32 px icon). Steam's tiny .jpg is the last resort.
        a.iconSource = gameExeForIcon(g.dir) || (a.iconSource && !/\.jpg$/i.test(a.iconSource) ? a.iconSource : null);
      }
    }

    // 4. Identify featured apps precisely; fall back to verified known locations.
    const featured = [];
    for (const k of KNOWN_APPS) {
      let best = null;
      let bestScore = 0;
      for (const a of apps) {
        if (a.known) continue;
        let score = 0;
        if (k.families && a.family && k.families.some((f) => lc(f) === lc(a.family))) score = 4;
        else if (k.aumids && a.appId && k.aumids.some((x) => lc(x) === lc(a.appId))) score = 4;
        else if (k.names.some((n) => lc(n) === lc(a.name))) score = 3;
        if (score > bestScore) { best = a; bestScore = score; }
      }
      if (!best) {
        // Known install location verified on disk (or via App Paths registration)
        const cand = (k.candidates || []).find((c) => exists(c.exe))
          || (k.exeNames || []).map((e) => appPaths.get(e)).filter(exists).map((exe) => ({ exe }))[0];
        if (cand) {
          best = {
            id: idOf(`known:${cand.exe}`), name: k.name, kind: 'win32',
            launch: { type: 'exe', path: cand.exe, args: (cand.args || []).join(' '), argv: cand.args || [], cwd: path.dirname(cand.exe) },
            exePath: cand.exe, installPath: cand.root || path.dirname(cand.exe), iconSource: cand.exe,
            match: cand.proc ? [{ dir: lc(cand.root), base: lc(cand.proc) }] : processRulesForExe(cand.exe),
            sources: ['known-location'],
          };
          add(best);
        }
      }
      if (best) {
        best.known = k.key;
        best.category = k.category;
        // Squirrel apps (Discord): match the real versioned process too.
        if (k.key === 'discord' && best.exePath) {
          const root = best.exePath.toLowerCase().includes(`${path.sep}discord${path.sep}`)
            ? best.exePath.slice(0, best.exePath.toLowerCase().indexOf(`${path.sep}discord${path.sep}`) + 9) : path.dirname(best.exePath);
          best.match.push({ dir: lc(root), base: 'discord.exe' });
        }
      }
      featured.push({ key: k.key, name: k.name, category: k.category, installed: !!best, appId: best ? best.id : null });
    }

    // How each app can be uninstalled (only ever started by the user, after a confirmation):
    // its registered uninstaller, Steam for Steam games, Windows Settings for Store apps.
    const clean = (v) => lc(String(v || '').replace(/,\s*-?\d+$/, '').replace(/"/g, '').trim());
    for (const a of apps) {
      if (a.steam) { a.uninstall = { type: 'steam', appId: a.steam.appId }; continue; }
      if (a.kind === 'uwp') { a.uninstall = { type: 'settings' }; continue; }
      const exe = lc(a.exePath || '');
      const inst = exe && installed.find((i) => i.uninstall && (
        clean(i.displayIcon) === exe
        || (i.installLocation && exe.startsWith(lc(i.installLocation).replace(/[\\/]+$/, '') + path.sep))
      )) || installed.find((i) => i.uninstall && lc(i.name) === lc(a.name));
      a.uninstall = inst ? { type: 'command', command: inst.uninstall, name: inst.name } : { type: 'settings' };
    }

    // Store / MSIX apps: use the logo shipped inside the package
    for (const a of apps) {
      if (a.kind !== 'uwp') continue;
      const logo = packageLogo(a.installPath, a.appId);
      if (logo) a.iconSource = logo;
    }

    // Enrich install paths from "installed programs" information
    for (const a of apps) {
      if (a.installPath) continue;
      const inst = installed.find((i) => lc(i.name) === lc(a.name) && i.installLocation && exists(i.installLocation));
      if (inst) a.installPath = inst.installLocation;
    }
    for (const a of apps) {
      a.alias = a.exePath ? aliases.has(lc(path.basename(a.exePath))) : false;
    }

    apps.sort((x, y) => x.name.localeCompare(y.name));
    // Steam games you own but haven't installed (shown at the bottom of Games with an Install button)
    const installedSteam = new Set([...steamGames.keys()]);
    const steamMissing = steamNotInstalled(steamRoot, installedSteam, (id) => steamArt(steamRoot, id), playtime);

    return {
      apps, featured, steamMissing,
      stats: {
        startApps: startApps.length, shortcuts: shortcuts.length, packages: packages.size,
        installedPrograms: installed.length, appPaths: appPaths.size, aliases: aliases.size, steamGames: steamGames.size,
      },
    };
  }
}

module.exports = { Detector, runPowerShell };
