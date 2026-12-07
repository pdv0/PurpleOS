'use strict';
// Steam games in the user's library that are NOT installed (for the "Not installed" row in Games).
// Read-only, local: names/types come from Steam's own app info cache (appcache/appinfo/*.vdf,
// binary KeyValues whose keys index a per-file string table); "in your library" = Steam keeps
// library artwork for it (appcache/librarycache/<appid>).
const fs = require('fs');
const path = require('path');

function readShard(buf) {
  const start = buf.indexOf(Buffer.from('appinfo\0appid\0', 'latin1'));
  if (start < 0) return [];
  const strings = [];
  let p = start;
  while (p < buf.length && strings.length < 5000) {
    const e = buf.indexOf(0, p);
    if (e < 0) break;
    const s = buf.toString('utf8', p, e);
    if (!s || /[\x00-\x1f]/.test(s)) break;
    strings.push(s);
    p = e + 1;
  }
  const iAppid = strings.indexOf('appid');
  const iName = strings.indexOf('name');
  const iType = strings.indexOf('type');
  const out = [];
  let cur = null;
  for (let i = p; i < buf.length - 9; i++) {
    const t = buf[i];
    if (t === 2 && buf.readInt32LE(i + 1) === iAppid) { cur = { appid: buf.readInt32LE(i + 5) }; out.push(cur); i += 8; continue; }
    if (cur && t === 1) {
      const k = buf.readInt32LE(i + 1);
      if ((k === iName && !cur.name) || (k === iType && !cur.type)) {
        const e = buf.indexOf(0, i + 5);
        if (e > 0 && e - i < 300) {
          const v = buf.toString('utf8', i + 5, e);
          if (k === iName) cur.name = v; else cur.type = v;
          i = e;
        }
      }
    }
  }
  return out;
}

/** All apps Steam knows about locally: Map appid -> { name, type } (both old and new cache layouts). */
function steamAppInfo(steamRoot) {
  const map = new Map();
  const cache = path.join(path.normalize(steamRoot), 'appcache');
  const files = [];
  try { for (const f of fs.readdirSync(path.join(cache, 'appinfo'))) files.push(path.join(cache, 'appinfo', f)); } catch { /* old layout */ }
  for (const f of files) {
    try { for (const a of readShard(fs.readFileSync(f))) if (a.name) map.set(String(a.appid), { name: a.name, type: (a.type || '').toLowerCase() }); } catch { /* skip */ }
  }
  return map;
}

function steamNotInstalled(steamRoot, installedIds, artFor, playtime) {
  if (!steamRoot) return [];
  const info = steamAppInfo(steamRoot);
  let ids = [];
  try { ids = fs.readdirSync(path.join(path.normalize(steamRoot), 'appcache', 'librarycache')).filter((d) => /^\d+$/.test(d)); } catch { return []; }
  const out = [];
  for (const id of ids) {
    const a = info.get(id);
    if (!a || a.type !== 'game' || installedIds.has(id)) continue;
    const pt = playtime.get(id);
    out.push({ appId: id, name: a.name, art: artFor(id), playtime: pt ? pt.minutes : 0, lastPlayed: pt ? pt.last : 0 });
  }
  return out.sort((x, y) => (y.lastPlayed || 0) - (x.lastPlayed || 0) || x.name.localeCompare(y.name));
}

module.exports = { steamNotInstalled };
