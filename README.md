# PurpleOS

A futuristic desktop environment for **Windows 10 (build 19045)** that runs *alongside* Explorer.
It detects your installed apps, launches the real ones, and tracks what is running.

## Run

```
npm install
npm start          # start PurpleOS
npm run quit       # exit safely (releases the taskbar's reserved screen space)
```

You can also exit from the Hub ("Exit PurpleOS"), the Start menu power button, or the PurpleOS tray icon.

Shortcuts: **Ctrl+Alt+P** opens Start · **Ctrl+K** searches in the Hub · `npx electron . --view=library` opens a Hub page.

## Build the exe

```
npm run dist
```

Output in `dist/`:
- `PurpleOS-Setup-0.1.0.exe`: installer (per-user, no admin; Start menu + desktop shortcuts, uninstall from Windows Settings).
- `PurpleOS-Portable-0.1.0.exe`: single exe, runs without installing.
- `win-unpacked/PurpleOS.exe`: the unpacked app. `PurpleOS.exe --quit` exits it.

The exe is not code-signed, so Windows SmartScreen may warn on first run ("More info" → "Run anyway").

## Taskbar and clock

- By default the PurpleOS taskbar **covers the Windows taskbar** exactly. Explorer's taskbar is never hidden, moved or changed; it stays underneath and comes back the moment PurpleOS exits. The Win key still opens the Windows Start menu as usual.
  If the Windows taskbar is set to auto-hide or docked to a side, PurpleOS falls back to its own bar above it (Settings → "Cover the Windows taskbar" toggles this).
- The clock always shows **Moscow time (MSK, UTC+3) in 24-hour format**, whatever the PC's time zone.
- Icons are **centered** (dock style). Right-click an empty part of the taskbar to align them left, open Task Manager, or **turn the PurpleOS taskbar off** (the Windows taskbar is used again). Turn it back on from the PurpleOS tray icon, Settings, or `PurpleOS.exe --taskbar=on`.
- The **^ arrow** next to the tray lists library apps running in the background (no window), with a count.

## Settings, widgets and effects

- **Colour**: 10 presets + any custom colour; every purple in the UI (and the logo) is re-tinted.
- **Clock**: any time zone (default Moscow) and 24/12-hour format, optional seconds.
- **Weather** next to the clock (Open-Meteo, no account; only the chosen cities' coordinates are sent). Click it for an iPhone-style panel: hourly + 7-day forecast, several cities, search to add, tap a city to show it on the taskbar.
- **Music player**: while Spotify or Yandex Music runs, a mini player appears bottom-right (cover, title, previous / play-pause / next, progress). The "–" button collapses it to a small square; click the square to expand. It uses the Windows media session (the same one the Windows volume flyout uses).
- **macOS-style minimize**: app windows fly into their taskbar icon when minimized and back out when restored (Windows accessibility notifications; nothing is injected into apps).
- **FPS counter** (top-left): how smoothly Windows is drawing the screen, next to the monitor's refresh rate. A game's own FPS would need admin-level tracing or hooking into the game, which PurpleOS doesn't do.
- **Folders**: open PurpleOS's program folder or its settings & cache folder.

Command line (`PurpleOS.exe …` or `npx electron . …` while it runs): `--quit`, `--view=games`, `--taskbar=off|on`, `--set=showFps=true`.

## Win key, languages, chess and poker

- **Win key**: tap = PurpleOS search; hold 3 s = the normal Windows Start menu (a ring fills around Start). Win+D, Win+E, Win+Shift+S etc. still work. Turn off in Settings → Effects & widgets.
- **Languages**: English, Español, Русский, Українська, Беларуская, Deutsch, हिन्दी (Settings → Language). Translations live in `src/renderer/shared/i18n.js`.
- **Chess** (left menu): play against Stockfish, 8 levels, undo, hint, flip, play as White or Black. Stockfish (GPL-3.0, `engines/stockfish/`) ships with the exe; Settings → Chess board changes and saves board colours. Without Stockfish a small built-in engine plays.
- **Poker**: Texas Hold'em against 3 bots (blinds 10/20, side pots, showdown with hand names).
- **Minimize animation**: the real picture of the window is pulled into its taskbar icon. While it is on, Windows' own minimize animation is switched off for the session only (not saved to the registry) and restored when PurpleOS exits.

## PurpleOS Online (social)

Profiles and social features run on a free Supabase project (setup: `docs/ONLINE-SETUP.md`, database: `supabase/setup.sql`). PurpleOS only uses the public key; the database rules decide what each player may do.

- **Profile**: nickname with a country flag, avatar and banner (zoom and drag to crop; avatar up to 4 MB, banner up to 6 MB), description, linked Discord (verified login), Roblox, YouTube, TikTok and chess.com with their logos. Your email is never shown.
- **Moderation**: avatars, banners, descriptions and posts are visible to others only after a moderator approves them (left menu → Moderation, for moderators and the owner).
- **Friends** (requests, accept/decline), **followers**, and a green/grey online dot next to avatars.
- **Messages**: private chats in real time with read ticks; the sound can be turned off in Settings → Notifications.
- **Posts**: a picture with a caption on your profile; tag players with `@nickname`.
- **Chess with friends**: invite a player and play online.

## Where settings live

Settings are in `%APPDATA%\PurpleOS\purpleos-config.json` (plus a `.backup.json`); errors go to `%APPDATA%\PurpleOS\logs\main.log`.

Note: a PurpleOS started *from inside the Claude desktop app* (a Store/MSIX app) has its `%APPDATA%` writes redirected by Windows to `%LOCALAPPDATA%\Packages\Claude_…\LocalCache\Roaming\PurpleOS`, so it saves into a hidden copy that the normally started PurpleOS never sees. Start PurpleOS normally (exe, Start menu, autostart). `scripts\migrate-settings.cmd`, run from Explorer, copies such settings into the real folder.

## Covering the Windows taskbar

While the PurpleOS taskbar covers it, Explorer's taskbar is hidden (so it can't flash on top when windows minimize) and shown again when PurpleOS exits. If PurpleOS is killed, a small watchdog (`logs\taskbar-watchdog.vbs`, run by wscript) shows it again. Turning the PurpleOS taskbar off also shows it.

## Games

The Games tab shows every installed Steam game (verified via Steam's library folders and `appmanifest` files). Artwork comes from Steam's local cache (`appcache\librarycache`), so nothing is downloaded; the icon comes from the game's shortcut or its own exe. Cards tilt away from the mouse in 3D; click to play (`steam://rungameid/<id>`).

## How it works

| Part | File |
|---|---|
| App detection (read-only): Start registration (`Get-StartApps`), Start Menu/Desktop shortcuts, Appx packages, App Paths, Uninstall info, execution aliases, Steam manifests, your folders, known install paths | `src/main/ps/detect.ps1`, `src/main/detector.js`, `src/main/knownApps.js` |
| Real icons via the Windows Shell (`IShellItemImageFactory`) | `src/main/ps/icons.ps1`, `src/main/iconCache.js` |
| Launching: exact Start Menu shortcut, AppUserModelID, executable or registered protocol | `src/main/launcher.js` |
| Live status, window switch/minimize/restore/close, AppBar taskbar (Win32 via koffi) | `src/main/win32.js`, `src/main/monitor.js` |
| UI: Hub, taskbar, Start/calendar/notification flyouts | `src/renderer/` |

Settings live in `%APPDATA%\purpleos\purpleos-config.json`.

## Tests

```
npm run test:detect                                          # print what detection finds
npx electron scripts/test-launch.js "Notepad" "Telegram"     # launch + window control test
```

## Safety

No Explorer replacement, no registry writes, no system-file changes, no changes to installed apps,
no reading of app data (Discord included). The only thing PurpleOS adds outside its own folder is a
"PurpleOS" Start menu shortcut, and only if you allow Windows notifications (removed when you turn them off).
