'use strict';
// PurpleOS native layer: documented Win32 APIs available on Windows 10 (most since XP/Vista).
// Read-only process/window inspection plus user-initiated window actions
// (focus / minimize / restore / close). No code injection, no system changes.
const koffi = require('koffi');

const user32 = koffi.load('user32.dll');
const kernel32 = koffi.load('kernel32.dll');
const dwmapi = koffi.load('dwmapi.dll');
const shell32 = koffi.load('shell32.dll');

const EnumWindowsProc = koffi.proto('bool __stdcall EnumWindowsProc(intptr_t hwnd, intptr_t lParam)');

const EnumWindows = user32.func('bool __stdcall EnumWindows(EnumWindowsProc *cb, intptr_t lParam)');
const EnumChildWindows = user32.func('bool __stdcall EnumChildWindows(intptr_t parent, EnumWindowsProc *cb, intptr_t lParam)');
const IsWindowVisible = user32.func('bool __stdcall IsWindowVisible(intptr_t hwnd)');
const IsWindow = user32.func('bool __stdcall IsWindow(intptr_t hwnd)');
const IsIconic = user32.func('bool __stdcall IsIconic(intptr_t hwnd)');
const GetWindowTextW = user32.func('int __stdcall GetWindowTextW(intptr_t hwnd, _Out_ uint8_t *buf, int max)');
const GetWindowTextLengthW = user32.func('int __stdcall GetWindowTextLengthW(intptr_t hwnd)');
const GetClassNameW = user32.func('int __stdcall GetClassNameW(intptr_t hwnd, _Out_ uint8_t *buf, int max)');
const GetWindowThreadProcessId = user32.func('uint32_t __stdcall GetWindowThreadProcessId(intptr_t hwnd, _Out_ uint32_t *pid)');
const GetWindowLongPtrW = user32.func('intptr_t __stdcall GetWindowLongPtrW(intptr_t hwnd, int index)');
const GetWindow = user32.func('intptr_t __stdcall GetWindow(intptr_t hwnd, uint32_t cmd)');
const GetForegroundWindow = user32.func('intptr_t __stdcall GetForegroundWindow()');
const SetForegroundWindow = user32.func('bool __stdcall SetForegroundWindow(intptr_t hwnd)');
const ShowWindow = user32.func('bool __stdcall ShowWindow(intptr_t hwnd, int cmd)');
const BringWindowToTop = user32.func('bool __stdcall BringWindowToTop(intptr_t hwnd)');
const PostMessageW = user32.func('bool __stdcall PostMessageW(intptr_t hwnd, uint32_t msg, uintptr_t w, intptr_t l)');
const AllowSetForegroundWindow = user32.func('bool __stdcall AllowSetForegroundWindow(uint32_t pid)');
const keybd_event = user32.func('void __stdcall keybd_event(uint8_t vk, uint8_t scan, uint32_t flags, uintptr_t extra)');

const OpenProcess = kernel32.func('intptr_t __stdcall OpenProcess(uint32_t access, bool inherit, uint32_t pid)');
const CloseHandle = kernel32.func('bool __stdcall CloseHandle(intptr_t h)');
const QueryFullProcessImageNameW = kernel32.func('bool __stdcall QueryFullProcessImageNameW(intptr_t h, uint32_t flags, _Out_ uint8_t *buf, _Inout_ uint32_t *size)');
const K32EnumProcesses = kernel32.func('bool __stdcall K32EnumProcesses(_Out_ uint32_t *pids, uint32_t cb, _Out_ uint32_t *needed)');

const DwmGetWindowAttribute = dwmapi.func('int32_t __stdcall DwmGetWindowAttribute(intptr_t hwnd, uint32_t attr, _Out_ uint32_t *val, uint32_t size)');

// Undocumented-but-stable since Windows 10 1607: used only for the blur-behind look.
// Guarded: if it is missing we silently fall back to a solid translucent theme.
let SetWindowCompositionAttribute = null;
const AccentPolicy = koffi.struct('AccentPolicy', { AccentState: 'int', AccentFlags: 'int', GradientColor: 'uint32_t', AnimationId: 'int' });
const WinCompAttrData = koffi.struct('WinCompAttrData', { Attrib: 'int', pvData: 'AccentPolicy *', cbData: 'size_t' });
try {
  SetWindowCompositionAttribute = user32.func('bool __stdcall SetWindowCompositionAttribute(intptr_t hwnd, WinCompAttrData *data)');
} catch { /* not available */ }

// AppBar (documented Shell API, Windows 95+): reserves screen space for the taskbar.
const RECT = koffi.struct('RECT', { left: 'long', top: 'long', right: 'long', bottom: 'long' });
const APPBARDATA = koffi.struct('APPBARDATA', {
  cbSize: 'uint32_t', hWnd: 'intptr_t', uCallbackMessage: 'uint32_t', uEdge: 'uint32_t', rc: 'RECT', lParam: 'intptr_t',
});
const SHAppBarMessage = shell32.func('uintptr_t __stdcall SHAppBarMessage(uint32_t msg, _Inout_ APPBARDATA *data)');

const PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;
const GWL_EXSTYLE = -20;
const WS_EX_TOOLWINDOW = 0x80;
const WS_EX_NOACTIVATE = 0x08000000;
const WS_EX_APPWINDOW = 0x40000;
const GW_OWNER = 4;
const DWMWA_CLOAKED = 14;
const SW_MINIMIZE = 6;
const SW_RESTORE = 9;
const WM_CLOSE = 0x10;

const textBuf = Buffer.alloc(1024);
function readW(buf, chars) {
  return buf.toString('utf16le', 0, Math.max(0, chars) * 2);
}

function windowTitle(hwnd) {
  const len = GetWindowTextLengthW(hwnd);
  if (len <= 0) return '';
  const n = GetWindowTextW(hwnd, textBuf, 512);
  return readW(textBuf, n);
}

function className(hwnd) {
  const n = GetClassNameW(hwnd, textBuf, 256);
  return readW(textBuf, n);
}

function windowPid(hwnd) {
  const pid = [0];
  GetWindowThreadProcessId(hwnd, pid);
  return pid[0];
}

const pathBuf = Buffer.alloc(2048);
function processPath(pid) {
  const h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid);
  if (!h) return null;
  try {
    const size = [1024];
    if (!QueryFullProcessImageNameW(h, 0, pathBuf, size)) return null;
    return readW(pathBuf, size[0]);
  } finally {
    CloseHandle(h);
  }
}

function isCloaked(hwnd) {
  const v = [0];
  return DwmGetWindowAttribute(hwnd, DWMWA_CLOAKED, v, 4) === 0 && v[0] !== 0;
}

/**
 * All processes: [{ pid, path }] (path null for protected/system processes).
 * A pid's image path never changes while it lives, so paths are cached and only
 * new pids are opened (a few calls per poll instead of ~300).
 */
const pidPaths = new Map();
let pidBuf = new Uint32Array(4096);
function listProcesses() {
  for (;;) {
    const needed = [0];
    if (!K32EnumProcesses(pidBuf, pidBuf.length * 4, needed)) return [];
    const count = needed[0] / 4;
    if (count >= pidBuf.length) { pidBuf = new Uint32Array(pidBuf.length * 2); continue; }
    const out = [];
    const alive = new Set();
    for (let i = 0; i < count; i++) {
      const pid = pidBuf[i];
      if (pid <= 4) continue;
      alive.add(pid);
      let p = pidPaths.get(pid);
      if (p === undefined) { p = processPath(pid); pidPaths.set(pid, p); }
      out.push({ pid, path: p });
    }
    for (const pid of pidPaths.keys()) if (!alive.has(pid)) pidPaths.delete(pid); // pid reuse safety
    return out;
  }
}

/**
 * Visible top-level application windows, like the Windows 10 taskbar shows.
 * UWP apps are hosted by ApplicationFrameHost.exe: we resolve the real child process.
 */
function listAppWindows(excludePid) {
  const wins = [];
  const fg = GetForegroundWindow();
  EnumWindows((hwnd) => {
    if (!IsWindowVisible(hwnd)) return true;
    if (GetWindow(hwnd, GW_OWNER)) return true;
    const ex = Number(GetWindowLongPtrW(hwnd, GWL_EXSTYLE));
    if ((ex & WS_EX_TOOLWINDOW) && !(ex & WS_EX_APPWINDOW)) return true;
    if ((ex & WS_EX_NOACTIVATE) && !(ex & WS_EX_APPWINDOW)) return true;
    if (isCloaked(hwnd)) return true;
    const title = windowTitle(hwnd);
    if (!title) return true;
    const cls = className(hwnd);
    if (cls === 'Progman' || cls === 'Shell_TrayWnd' || cls === 'WorkerW') return true;
    let pid = windowPid(hwnd);
    if (cls === 'ApplicationFrameWindow') {
      let child = 0;
      EnumChildWindows(hwnd, (c) => {
        const cp = windowPid(c);
        if (cp !== pid) { child = cp; return false; }
        return true;
      }, 0);
      if (child) pid = child;
    }
    if (pid === excludePid) return true;
    wins.push({ hwnd: Number(hwnd), pid, title, cls, minimized: IsIconic(hwnd), foreground: hwnd === fg });
    return true;
  }, 0);
  const pathCache = new Map();
  for (const w of wins) {
    if (!pathCache.has(w.pid)) pathCache.set(w.pid, processPath(w.pid));
    w.path = pathCache.get(w.pid);
  }
  return wins;
}

/** Bring a window to front. Called only right after a user click in PurpleOS. */
function focusWindow(hwnd) {
  if (!IsWindow(hwnd)) return false;
  if (IsIconic(hwnd)) ShowWindow(hwnd, SW_RESTORE);
  // Windows only lets the foreground process hand over focus. A harmless ALT
  // tap is the documented-workaround used by launchers to satisfy that rule.
  keybd_event(0x12, 0, 0, 0);
  keybd_event(0x12, 0, 2, 0);
  const ok = SetForegroundWindow(hwnd);
  BringWindowToTop(hwnd);
  return ok;
}

function minimizeWindow(hwnd) {
  return IsWindow(hwnd) ? ShowWindow(hwnd, SW_MINIMIZE) : false;
}

function restoreWindow(hwnd) {
  if (!IsWindow(hwnd)) return false;
  ShowWindow(hwnd, SW_RESTORE);
  return focusWindow(hwnd);
}

/** Polite close request (same as clicking X). The app may ask to save. */
function closeWindow(hwnd) {
  return IsWindow(hwnd) ? PostMessageW(hwnd, WM_CLOSE, 0, 0) : false;
}

function foregroundWindow() {
  return Number(GetForegroundWindow());
}

const GetWindowRect = user32.func('bool __stdcall GetWindowRect(intptr_t hwnd, _Out_ RECT *rc)');
/** True when the foreground window covers the whole given monitor rect (physical px): games, F11, video. */
function foregroundIsFullscreen(monitor, ownPid) {
  const hwnd = GetForegroundWindow();
  if (!hwnd) return false;
  const cls = className(hwnd);
  if (cls === 'Progman' || cls === 'WorkerW' || cls === 'Shell_TrayWnd') return false; // the desktop itself
  if (windowPid(hwnd) === ownPid) return false;
  const r = {};
  if (!GetWindowRect(hwnd, r)) return false;
  // 3 px tolerance: DIP <-> pixel rounding at 125/150 % scaling (e.g. 3440 px becomes 3441)
  const T = 3;
  return r.left <= monitor.left + T && r.top <= monitor.top + T && r.right >= monitor.right - T && r.bottom >= monitor.bottom - T;
}

/** Win10 blur-behind for transparent windows. state: 3 = blur, 4 = acrylic. */
function setBlur(hwnd, { state = 3, color = 0x00000000 } = {}) {
  if (!SetWindowCompositionAttribute) return false;
  try {
    return SetWindowCompositionAttribute(hwnd, {
      Attrib: 19, // WCA_ACCENT_POLICY
      pvData: { AccentState: state, AccentFlags: 2, GradientColor: color, AnimationId: 0 },
      cbData: koffi.sizeof(AccentPolicy),
    });
  } catch {
    return false;
  }
}

// ---- AppBar -------------------------------------------------------------
const ABM_NEW = 0, ABM_REMOVE = 1, ABM_QUERYPOS = 2, ABM_SETPOS = 3;
const ABE_BOTTOM = 3;

function appBarData(hwnd, extra = {}) {
  return {
    cbSize: koffi.sizeof(APPBARDATA), hWnd: hwnd, uCallbackMessage: 0, uEdge: ABE_BOTTOM,
    rc: { left: 0, top: 0, right: 0, bottom: 0 }, lParam: 0, ...extra,
  };
}

function appBarRegister(hwnd, callbackMessage) {
  return !!SHAppBarMessage(ABM_NEW, appBarData(hwnd, { uCallbackMessage: callbackMessage }));
}

/** rc in physical pixels; returns the rect Windows granted. */
function appBarSetPos(hwnd, rc, height) {
  const d = appBarData(hwnd, { rc: { ...rc, top: rc.bottom - height } });
  SHAppBarMessage(ABM_QUERYPOS, d);
  d.rc.top = d.rc.bottom - height;
  SHAppBarMessage(ABM_SETPOS, d);
  return d.rc;
}

function appBarRemove(hwnd) {
  try { SHAppBarMessage(ABM_REMOVE, appBarData(hwnd)); } catch { /* ignore */ }
}

// ---- Minimize / restore notifications (for the macOS-style animation) -------------
// SetWinEventHook with WINEVENT_OUTOFCONTEXT: Windows *tells* PurpleOS that a window started
// minimizing/restoring (the accessibility notification screen readers use). Nothing is
// injected into other apps and nothing about them is changed.
const WinEventProc = koffi.proto('void __stdcall WinEventProc(intptr_t hook, uint32_t ev, intptr_t hwnd, int32_t idObject, int32_t idChild, uint32_t thread, uint32_t time)');
const SetWinEventHook = user32.func('intptr_t __stdcall SetWinEventHook(uint32_t evMin, uint32_t evMax, intptr_t hmod, WinEventProc *cb, uint32_t pid, uint32_t tid, uint32_t flags)');
const UnhookWinEvent = user32.func('bool __stdcall UnhookWinEvent(intptr_t hook)');
const WINDOWPLACEMENT = koffi.struct('WINDOWPLACEMENT', {
  length: 'uint32_t', flags: 'uint32_t', showCmd: 'uint32_t', ptMinX: 'long', ptMinY: 'long', ptMaxX: 'long', ptMaxY: 'long', rcNormal: 'RECT',
});
const GetWindowPlacement = user32.func('bool __stdcall GetWindowPlacement(intptr_t hwnd, _Inout_ WINDOWPLACEMENT *wp)');
const EVENT_SYSTEM_MINIMIZESTART = 0x16, EVENT_SYSTEM_MINIMIZEEND = 0x17;
let minHook = 0;
let minCb = null;
function watchMinimize(fn) {
  if (minHook) return true;
  minCb = koffi.register((hook, ev, hwnd, idObject) => {
    if (idObject !== 0) return; // OBJID_WINDOW only
    try { fn(ev === EVENT_SYSTEM_MINIMIZESTART ? 'minimize' : 'restore', Number(hwnd)); } catch { /* never throw into Windows */ }
  }, koffi.pointer(WinEventProc));
  minHook = SetWinEventHook(EVENT_SYSTEM_MINIMIZESTART, EVENT_SYSTEM_MINIMIZEEND, 0, minCb, 0, 0, 0x0002 /* OUTOFCONTEXT | SKIPOWNPROCESS */);
  return !!minHook;
}
function unwatchMinimize() {
  if (minHook) { UnhookWinEvent(minHook); minHook = 0; }
  if (minCb) { koffi.unregister(minCb); minCb = null; }
}
// Foreground changes (the same accessibility notification): lets PurpleOS put its taskbar back
// on top the instant Explorer raises its own (e.g. while a window minimizes), with no polling delay.
const EVENT_SYSTEM_FOREGROUND = 0x3;
let fgHook = 0;
let fgCb = null;
function watchForeground(fn) {
  if (fgHook) return true;
  fgCb = koffi.register((hook, ev, hwnd, idObject) => {
    if (idObject !== 0) return;
    try { fn(Number(hwnd)); } catch { /* never throw into Windows */ }
  }, koffi.pointer(WinEventProc));
  fgHook = SetWinEventHook(EVENT_SYSTEM_FOREGROUND, EVENT_SYSTEM_FOREGROUND, 0, fgCb, 0, 0, 0x0000 /* OUTOFCONTEXT, include own process */);
  return !!fgHook;
}
function unwatchForeground() {
  if (fgHook) { UnhookWinEvent(fgHook); fgHook = 0; }
  if (fgCb) { koffi.unregister(fgCb); fgCb = null; }
}

const DwmGetWindowAttributeRect = dwmapi.func('int32_t __stdcall DwmGetWindowAttribute(intptr_t hwnd, uint32_t attr, _Out_ RECT *val, uint32_t size)');
/** Visible bounds of a window (without Windows 10's invisible 8 px resize borders). */
function frameRect(hwnd) {
  const r = {};
  return DwmGetWindowAttributeRect(hwnd, 9 /* DWMWA_EXTENDED_FRAME_BOUNDS */, r, 16) === 0 && r.right > r.left ? r : null;
}
/** On-screen rect of a window (physical px, visible frame); the restored rect if it is minimized. */
function windowRect(hwnd) {
  const r = {};
  if (GetWindowRect(hwnd, r) && r.left > -30000 && r.right - r.left > 40) return frameRect(hwnd) || r;
  const wp = { length: koffi.sizeof(WINDOWPLACEMENT), flags: 0, showCmd: 0, ptMinX: 0, ptMinY: 0, ptMaxX: 0, ptMaxY: 0, rcNormal: { left: 0, top: 0, right: 0, bottom: 0 } };
  if (!GetWindowPlacement(hwnd, wp)) return null;
  return wp.rcNormal;
}

// ---- Window snapshot for the genie (PrintWindow: documented, read-only) -----------
const gdi32 = koffi.load('gdi32.dll');
const GetDC = user32.func('intptr_t __stdcall GetDC(intptr_t hwnd)');
const ReleaseDC = user32.func('int __stdcall ReleaseDC(intptr_t hwnd, intptr_t hdc)');
const PrintWindow = user32.func('bool __stdcall PrintWindow(intptr_t hwnd, intptr_t hdc, uint32_t flags)');
const CreateCompatibleDC = gdi32.func('intptr_t __stdcall CreateCompatibleDC(intptr_t hdc)');
const CreateCompatibleBitmap = gdi32.func('intptr_t __stdcall CreateCompatibleBitmap(intptr_t hdc, int w, int h)');
const SelectObject = gdi32.func('intptr_t __stdcall SelectObject(intptr_t hdc, intptr_t obj)');
const DeleteDC = gdi32.func('bool __stdcall DeleteDC(intptr_t hdc)');
const GdiDeleteObject = gdi32.func('bool __stdcall DeleteObject(intptr_t obj)');
const GetDIBits = gdi32.func('int __stdcall GetDIBits(intptr_t hdc, intptr_t hbm, uint32_t start, uint32_t lines, _Out_ uint8_t *bits, _Inout_ uint8_t *bmi, uint32_t usage)');

const StretchBlt = gdi32.func('bool __stdcall StretchBlt(intptr_t dst, int x, int y, int w, int h, intptr_t src, int sx, int sy, int sw, int sh, uint32_t rop)');
const SetStretchBltMode = gdi32.func('int __stdcall SetStretchBltMode(intptr_t hdc, int mode)');

/**
 * Picture of a window, downscaled by GDI to at most maxW px wide, as BGRA pixels.
 * PrintWindow runs on a worker thread (koffi .async) so a busy app can never freeze PurpleOS.
 */
function snapshotWindow(hwnd, w0, h0, maxW, cb) {
  // PrintWindow draws the whole window rect; only the visible frame part is kept.
  const wr = {};
  if (!GetWindowRect(hwnd, wr)) { cb(null); return; }
  const fr = frameRect(hwnd) || wr;
  const w = wr.right - wr.left;
  const h = wr.bottom - wr.top;
  const cx = fr.left - wr.left;
  const cy = fr.top - wr.top;
  const cw = fr.right - fr.left;
  const ch = fr.bottom - fr.top;
  if (cw < 16 || ch < 16 || w > 8000 || h > 8000) { cb(null); return; }
  const k = Math.max(1, cw / maxW);
  const sw = Math.max(1, Math.round(cw / k));
  const sh = Math.max(1, Math.round(ch / k));
  const screenDc = GetDC(0);
  const mem = CreateCompatibleDC(screenDc);
  const bmp = CreateCompatibleBitmap(screenDc, w, h);
  const old = SelectObject(mem, bmp);
  const small = CreateCompatibleDC(screenDc);
  const sbmp = CreateCompatibleBitmap(screenDc, sw, sh);
  const sold = SelectObject(small, sbmp);
  const done = (img) => {
    SelectObject(mem, old); GdiDeleteObject(bmp); DeleteDC(mem);
    SelectObject(small, sold); GdiDeleteObject(sbmp); DeleteDC(small);
    ReleaseDC(0, screenDc);
    cb(img);
  };
  PrintWindow.async(hwnd, mem, 2 /* PW_RENDERFULLCONTENT */, (err, ok) => {
    try {
      if (err || !ok) { done(null); return; }
      SetStretchBltMode(small, 4 /* HALFTONE */);
      StretchBlt(small, 0, 0, sw, sh, mem, cx, cy, cw, ch, 0x00CC0020 /* SRCCOPY */);
      const bmi = Buffer.alloc(44);
      bmi.writeUInt32LE(40, 0); bmi.writeInt32LE(sw, 4); bmi.writeInt32LE(-sh, 8); // top-down
      bmi.writeUInt16LE(1, 12); bmi.writeUInt16LE(32, 14);
      const px = Buffer.alloc(sw * sh * 4);
      if (!GetDIBits(small, sbmp, 0, sh, px, bmi, 0)) { done(null); return; }
      let lit = 0;
      let samples = 0;
      for (let i = 0; i < px.length; i += 4) {
        px[i + 3] = 255; // PrintWindow leaves alpha at 0
        if ((i & 63) === 0) { samples++; if (px[i] + px[i + 1] + px[i + 2] > 60) lit++; }
      }
      done(lit > samples * 0.04 ? { width: sw, height: sh, bgra: px } : null); // (nearly) black = not captured
    } catch { done(null); }
  });
}

// ---- Windows' own minimize/restore animation (session-only, restored on exit) ----
// SystemParametersInfo(SPI_SETANIMATION) without SPIF_UPDATEINIFILE: nothing is written to
// the registry; the setting lasts for this sign-in only and PurpleOS puts it back on exit.
const SystemParametersInfoW = user32.func('bool __stdcall SystemParametersInfoW(uint32_t action, uint32_t param, _Inout_ uint8_t *data, uint32_t winIni)');
const SPI_GETANIMATION = 0x48, SPI_SETANIMATION = 0x49, SPIF_SENDCHANGE = 0x2;
function getMinMaxAnimation() {
  const b = Buffer.alloc(8); b.writeUInt32LE(8, 0);
  return SystemParametersInfoW(SPI_GETANIMATION, 8, b, 0) ? b.readInt32LE(4) !== 0 : null;
}
function setMinMaxAnimation(on) {
  const b = Buffer.alloc(8); b.writeUInt32LE(8, 0); b.writeInt32LE(on ? 1 : 0, 4);
  return SystemParametersInfoW(SPI_SETANIMATION, 8, b, SPIF_SENDCHANGE);
}

// ---- Win key: tap = PurpleOS search, hold 3 s = Windows Start --------------------
// A low-level keyboard hook runs inside PurpleOS (nothing is injected into other apps).
// Only the Windows key is ever held back; every other key passes straight through.
// Win+<key> shortcuts (Win+D, Win+E, Win+Shift+S...) are replayed to Windows unchanged.
const KBD = koffi.struct('KBDLLHOOKSTRUCT', { vkCode: 'uint32_t', scanCode: 'uint32_t', flags: 'uint32_t', time: 'uint32_t', dwExtraInfo: 'uintptr_t' });
const LowLevelKeyboardProc = koffi.proto('intptr_t __stdcall LowLevelKeyboardProc(int nCode, uintptr_t wParam, void *lParam)');
const SetWindowsHookExW = user32.func('intptr_t __stdcall SetWindowsHookExW(int idHook, LowLevelKeyboardProc *proc, intptr_t hmod, uint32_t tid)');
const UnhookWindowsHookEx = user32.func('bool __stdcall UnhookWindowsHookEx(intptr_t hook)');
const CallNextHookEx = user32.func('intptr_t __stdcall CallNextHookEx(intptr_t hook, int nCode, uintptr_t wParam, void *lParam)');
const GetModuleHandleW = kernel32.func('intptr_t __stdcall GetModuleHandleW(str16 name)');
const MARK = 0x50555250; // 'PURP': keys PurpleOS itself replays
const VK_LWIN = 0x5B, VK_RWIN = 0x5C;
let kbHook = 0;
let kbCb = null;
let winState = 'idle'; // idle | down | passthrough | consumed
let winVk = VK_LWIN;
let winTimer = null;
let winOpts = null;

function sendKey(vk, up, scan = 0, extended = false) {
  keybd_event(vk, scan, (up ? 2 : 0) | (extended ? 1 : 0), MARK);
}

function kbProc(nCode, wParam, lParam) {
  try {
    if (nCode === 0) {
      const k = koffi.decode(lParam, KBD);
      const allowInjected = process.env.PURPLEOS_TEST_KEYS === '1'; // testing only
      if (Number(k.dwExtraInfo) !== MARK && (allowInjected || !(k.flags & 0x10) /* injected by others: leave alone */)) {
        const down = wParam === 0x100 || wParam === 0x104;
        const isWin = k.vkCode === VK_LWIN || k.vkCode === VK_RWIN;
        if (isWin) {
          if (down) {
            if (winState === 'idle') {
              winState = 'down'; winVk = k.vkCode;
              winTimer = setTimeout(() => {
                if (winState !== 'down') return;
                winState = 'consumed';
                setImmediate(() => { sendKey(winVk, false, 0, true); sendKey(winVk, true, 0, true); }); // real Windows Start
                winOpts.onHold && winOpts.onHold();
              }, winOpts.holdMs);
              winOpts.onDown && winOpts.onDown();
              return 1;
            }
            if (winState === 'down' || winState === 'consumed') return 1; // auto-repeat
          } else {
            const st = winState;
            winState = 'idle';
            clearTimeout(winTimer);
            if (st === 'down') { winOpts.onTap && setImmediate(winOpts.onTap); return 1; }
            if (st === 'consumed') { winOpts.onUp && winOpts.onUp(); return 1; }
            // passthrough: Windows saw our replayed Win down, let it see the real Win up
          }
        } else if (down && winState === 'down') {
          // Win+<key>: hand the shortcut to Windows exactly as typed
          clearTimeout(winTimer);
          winState = 'passthrough';
          winOpts.onUp && winOpts.onUp();
          const vk = k.vkCode; const sc = k.scanCode; const ext = !!(k.flags & 1);
          setImmediate(() => { sendKey(winVk, false, 0, true); sendKey(vk, false, sc, ext); });
          return 1;
        }
      }
    }
  } catch { /* never block the keyboard */ }
  return CallNextHookEx(0, nCode, wParam, lParam);
}

/** Press a keyboard media key (Play/Pause, Next, Previous). */
function mediaKey(which) {
  const vk = { playpause: 0xB3, next: 0xB0, prev: 0xB1 }[which];
  if (!vk) return false;
  keybd_event(vk, 0, 1, 0); keybd_event(vk, 0, 3, 0); // extended key down / up
  return true;
}

function watchWinKey(opts) {
  winOpts = { holdMs: 3000, ...opts };
  if (kbHook) return true;
  kbCb = kbCb || koffi.register(kbProc, koffi.pointer(LowLevelKeyboardProc));
  kbHook = SetWindowsHookExW(13 /* WH_KEYBOARD_LL */, kbCb, GetModuleHandleW(null), 0);
  return !!kbHook;
}
function unwatchWinKey() {
  if (kbHook) { UnhookWindowsHookEx(kbHook); kbHook = 0; }
  if (winState === 'passthrough') sendKey(winVk, true, 0, true); // never leave Win "stuck"
  winState = 'idle';
  clearTimeout(winTimer);
}

// ---- Monitor refresh rate (documented DWM timing info, read-only) --------------
// DWM_TIMING_INFO is packed; rateRefresh sits at offset 4. (Its frame counters are no longer
// maintained on Windows 8.1+, so FPS itself is measured in the overlay with requestAnimationFrame.)
const DwmGetCompositionTimingInfo = dwmapi.func('int32_t __stdcall DwmGetCompositionTimingInfo(intptr_t hwnd, _Inout_ uint8_t *info)');
function refreshRate() {
  const b = Buffer.alloc(512);
  b.writeUInt32LE(292, 0);
  if (DwmGetCompositionTimingInfo(0, b) !== 0) return null;
  return Math.round(b.readUInt32LE(4) / (b.readUInt32LE(8) || 1)) || null;
}

// ---- Cover mode: sit exactly on top of the Windows taskbar ----------------
// Read-only: we only look up where Explorer's taskbar is; it is never moved, hidden or changed.
const FindWindowW = user32.func('intptr_t __stdcall FindWindowW(str16 cls, str16 title)');
const SetWindowPos = user32.func('bool __stdcall SetWindowPos(intptr_t hwnd, intptr_t after, int x, int y, int cx, int cy, uint32_t flags)');
const ABM_GETSTATE = 4, ABS_AUTOHIDE = 1;

/** The Windows taskbar's rect in physical px, or null if it is missing/hidden/auto-hide. */
function windowsTaskbar() {
  const hwnd = FindWindowW('Shell_TrayWnd', null);
  if (!hwnd || (!IsWindowVisible(hwnd) && !explorerBarHidden)) return null;
  const st = Number(SHAppBarMessage(ABM_GETSTATE, appBarData(hwnd)));
  const r = {};
  if (!GetWindowRect(hwnd, r)) return null;
  return { hwnd: Number(hwnd), autoHide: !!(st & ABS_AUTOHIDE), rc: r };
}

// While PurpleOS covers it, Explorer's own taskbar is hidden (ShowWindow) so it can never flash
// on top during minimize/restore. Shown again on exit; a watchdog shows it if PurpleOS is killed.
let explorerBarHidden = false;
function setExplorerTaskbarHidden(hide) {
  const hwnd = FindWindowW('Shell_TrayWnd', null);
  if (!hwnd) return false;
  if (hide) { if (IsWindowVisible(hwnd)) ShowWindow(hwnd, 0 /* SW_HIDE */); explorerBarHidden = true; }
  else if (explorerBarHidden || !IsWindowVisible(hwnd)) { ShowWindow(hwnd, 8 /* SW_SHOWNA */); explorerBarHidden = false; }
  return true;
}

/** Put a window at the top of the always-on-top band without activating it. */
function raiseTopmost(hwnd) {
  // HWND_TOPMOST, SWP_NOMOVE|SWP_NOSIZE|SWP_NOACTIVATE|SWP_NOOWNERZORDER
  return SetWindowPos(hwnd, -1, 0, 0, 0, 0, 0x0001 | 0x0002 | 0x0010 | 0x0200);
}

function hwndFromBuffer(buf) {
  return Number(buf.readBigUInt64LE(0));
}

module.exports = {
  listProcesses, listAppWindows, processPath, focusWindow, minimizeWindow, restoreWindow, closeWindow,
  foregroundWindow, foregroundIsFullscreen, setBlur, appBarRegister, appBarSetPos, appBarRemove, hwndFromBuffer, AllowSetForegroundWindow,
  windowsTaskbar, raiseTopmost, setExplorerTaskbarHidden, refreshRate, watchMinimize, unwatchMinimize, windowRect, snapshotWindow, getMinMaxAnimation, setMinMaxAnimation, watchWinKey, unwatchWinKey, mediaKey, watchForeground, unwatchForeground,
};
