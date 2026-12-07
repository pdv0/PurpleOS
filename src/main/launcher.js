'use strict';
// Launch exactly the detected application through its verified target:
// its Start Menu shortcut, its registered AppUserModelID, its executable, or its
// registered URL protocol. Never guesses an executable from a name.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { shell } = require('electron');

class LaunchError extends Error {
  constructor(friendly, detail) {
    super(friendly);
    this.friendly = friendly;
    this.detail = detail;
  }
}

function spawnDetached(file, argv, cwd) {
  return new Promise((resolve, reject) => {
    let child;
    try {
      child = spawn(file, argv, { cwd, detached: true, stdio: 'ignore', windowsHide: false });
    } catch (e) {
      reject(e);
      return;
    }
    child.once('error', reject);
    child.once('spawn', () => { child.unref(); resolve(); });
  });
}

function splitArgs(s) {
  const out = [];
  const re = /"([^"]*)"|(\S+)/g;
  let m;
  while ((m = re.exec(s || ''))) out.push(m[1] !== undefined ? m[1] : m[2]);
  return out;
}

async function launch(app) {
  if (!app) throw new LaunchError('This app is no longer in the library.');
  const L = app.launch;
  const name = app.name;
  switch (L.type) {
    case 'shortcut': {
      if (!fs.existsSync(L.path)) {
        throw new LaunchError(`${name}'s shortcut was moved or removed. Try "Rescan apps".`, L.path);
      }
      if (app.exePath && !fs.existsSync(app.exePath)) {
        throw new LaunchError(`${name} seems to have been uninstalled or moved.`, app.exePath);
      }
      const err = await shell.openPath(L.path);
      if (err) throw new LaunchError(`Windows couldn't start ${name}.`, err);
      return;
    }
    case 'exe': {
      if (!fs.existsSync(L.path)) throw new LaunchError(`${name} was not found at its install location.`, L.path);
      const argv = L.argv || splitArgs(L.args);
      try {
        await spawnDetached(L.path, argv, L.cwd || path.dirname(L.path));
      } catch (e) {
        // ERROR_ELEVATION_REQUIRED (740) / EACCES: let Windows show the UAC prompt.
        if (e.code === 'EACCES' || e.errno === -4092 || /740|elevation/i.test(String(e.message))) {
          const err = await shell.openPath(L.path);
          if (err) throw new LaunchError(`${name} needs administrator rights and couldn't be started.`, err);
          return;
        }
        throw new LaunchError(`Windows couldn't start ${name}.`, e.message);
      }
      return;
    }
    case 'appsfolder': {
      if (app.installPath && !fs.existsSync(app.installPath)) {
        throw new LaunchError(`${name} seems to have been uninstalled.`, app.installPath);
      }
      // Same activation the Start menu uses for this exact AppUserModelID.
      try {
        await spawnDetached('explorer.exe', [`shell:AppsFolder\\${L.appId}`], process.env.SystemRoot);
      } catch (e) {
        throw new LaunchError(`Windows couldn't start ${name}.`, e.message);
      }
      return;
    }
    case 'protocol': {
      try {
        await shell.openExternal(L.url, { activate: true });
      } catch (e) {
        throw new LaunchError(`The launcher for ${name} isn't responding or is no longer installed.`, e.message);
      }
      return;
    }
    default:
      throw new LaunchError(`PurpleOS doesn't know how to start ${name}.`);
  }
}

module.exports = { launch, LaunchError };
