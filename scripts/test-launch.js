// Real launch test: `npx electron scripts/test-launch.js "Notepad" "Telegram"`
// Uses the same detector, launcher, monitor matching and Win32 calls as PurpleOS.
const { app } = require('electron');
const os = require('os');
const path = require('path');
const fs = require('fs');
const { Detector } = require('../src/main/detector');
const { launch } = require('../src/main/launcher');
const { Monitor } = require('../src/main/monitor');
const win32 = require('../src/main/win32');

const scriptIdx = process.argv.findIndex((a) => /test-launch\.js$/i.test(a));
const names = process.argv.slice(scriptIdx + 1).filter((a) => !a.startsWith('-'));
const closeAll = process.argv.includes('--close'); // exercise window controls on every app, then close it
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log('[test]', ...a);

function state(a) {
  const procs = win32.listProcesses().filter((p) => Monitor.matches(a, p.path));
  const wins = win32.listAppWindows(process.pid).filter((w) => Monitor.matches(a, w.path));
  return { procs, wins };
}

app.whenReady().then(async () => {
  const dir = path.join(os.tmpdir(), 'purpleos-test');
  fs.mkdirSync(dir, { recursive: true });
  const { apps } = await new Detector({ cacheDir: dir }).scan();
  let failures = 0;
  for (const n of names) {
    const a = apps.find((x) => x.name.toLowerCase() === n.toLowerCase());
    if (!a) { log(`${n}: NOT DETECTED`); failures++; continue; }
    log(`${a.name}: launch=${JSON.stringify(a.launch)}`);
    const before = state(a);
    log(`  before: ${before.procs.length} process(es), ${before.wins.length} window(s)`);
    await launch(a);
    let after = before;
    for (let i = 0; i < 20; i++) { await wait(500); after = state(a); if (after.wins.length > before.wins.length) break; }
    log(`  after:  ${after.procs.length} process(es), ${after.wins.length} window(s) ${after.wins.map((w) => `"${w.title}"`).join(', ')}`);
    if (!after.procs.length) { log('  FAIL: no matching process after launch'); failures++; continue; }
    log('  PASS: launched and detected as running');

    if (closeAll || a.name.toLowerCase() === 'notepad') {
      const w = after.wins.find((x) => !before.wins.some((b) => b.hwnd === x.hwnd));
      if (!w) { log('  FAIL: new window not found'); failures++; continue; }
      win32.focusWindow(w.hwnd); await wait(400);
      log(`  focus:    foreground=${win32.foregroundWindow() === w.hwnd}`);
      win32.minimizeWindow(w.hwnd); await wait(400);
      log(`  minimize: minimized=${win32.listAppWindows(process.pid).find((x) => x.hwnd === w.hwnd)?.minimized}`);
      win32.restoreWindow(w.hwnd); await wait(400);
      log(`  restore:  minimized=${win32.listAppWindows(process.pid).find((x) => x.hwnd === w.hwnd)?.minimized} foreground=${win32.foregroundWindow() === w.hwnd}`);
      win32.closeWindow(w.hwnd); await wait(800);
      log(`  close:    window gone=${!win32.listAppWindows(process.pid).some((x) => x.hwnd === w.hwnd)}`);
    }
  }
  // Friendly error path: a launch target that no longer exists
  try {
    await launch({ name: 'Ghost App', launch: { type: 'exe', path: 'C:\\nope\\ghost.exe' } });
    log('error path: FAIL (no error)'); failures++;
  } catch (e) { log(`error path: PASS -> "${e.friendly}"`); }
  log(failures ? `${failures} FAILURE(S)` : 'ALL PASSED');
  app.exit(failures ? 1 : 0);
});
