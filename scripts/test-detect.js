// Runs the real detector and prints what PurpleOS would show.
const os = require('os'); const path = require('path'); const fs = require('fs');
const { Detector } = require('../src/main/detector');
const dir = path.join(os.tmpdir(), 'purpleos-test'); fs.mkdirSync(dir, { recursive: true });
new Detector({ cacheDir: dir }).scan().then((r) => {
  console.log('scan ms', r.scanMs, r.stats, 'apps', r.apps.length);
  for (const f of r.featured) { const a = r.apps.find((x) => x.id === f.appId); console.log(f.installed ? 'OK  ' : 'MISS', f.name.padEnd(20), a ? `${a.kind} ${JSON.stringify(a.launch)} match=${JSON.stringify(a.match)}` : ''); }
  const byCat = {}; for (const a of r.apps) (byCat[a.category] ||= []).push(a.name);
  for (const [c, n] of Object.entries(byCat)) console.log(`\n[${c}] ${n.length}: ${n.join(', ')}`);
}).catch((e) => { console.error(e); process.exit(1); });
