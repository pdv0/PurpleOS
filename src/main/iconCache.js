'use strict';
// Real application icons, extracted once through the Windows Shell and cached as PNG.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { pathToFileURL } = require('url');
const { app } = require('electron');
const { runPowerShell } = require('./detector');

class IconCache {
  constructor(dir) {
    this.dir = dir;
    fs.mkdirSync(dir, { recursive: true });
    this.exeIcons = new Map();
    this.running = null;
  }

  fileFor(source) {
    // v3: small icons / Store tiles are cropped + enlarged, so older cached files are re-extracted once
    const h = crypto.createHash('sha1').update(`v3|${String(source).toLowerCase()}`).digest('hex').slice(0, 20);
    return path.join(this.dir, `${h}.png`);
  }

  /** Sets app.icon for cached icons; extracts missing ones in the background. */
  async apply(apps, onUpdate) {
    const missing = [];
    for (const a of apps) {
      if (!a.iconSource) continue;
      const f = this.fileFor(a.iconSource);
      if (fs.existsSync(f)) a.icon = pathToFileURL(f).href;
      else missing.push({ key: a.id, source: a.iconSource, out: f });
    }
    if (!missing.length) return;
    if (this.running) await this.running;
    this.running = this.extract(missing).finally(() => { this.running = null; });
    await this.running;
    for (const a of apps) {
      if (a.icon || !a.iconSource) continue;
      const f = this.fileFor(a.iconSource);
      if (fs.existsSync(f)) a.icon = pathToFileURL(f).href;
    }
    // Fallback: Electron's own (smaller) shell icon for anything the batch couldn't read.
    await Promise.all(apps.filter((a) => !a.icon && a.exePath).map(async (a) => { a.icon = await this.forExe(a.exePath); }));
    onUpdate && onUpdate();
  }

  async extract(jobs) {
    for (let i = 0; i < jobs.length; i += 80) {
      const chunk = jobs.slice(i, i + 80);
      const jobFile = path.join(this.dir, `jobs-${process.pid}-${i}.json`);
      fs.writeFileSync(jobFile, JSON.stringify(chunk));
      try {
        await runPowerShell('icons.ps1', ['-Jobs', jobFile], 120000);
      } catch (e) {
        console.warn('[icons]', e.message);
      } finally {
        for (const f of [jobFile, `${jobFile}.result.json`]) fs.rmSync(f, { force: true });
      }
    }
  }

  /** Icon for an arbitrary running exe (windows not in the library). */
  async forExe(exePath) {
    if (!exePath) return null;
    const k = exePath.toLowerCase();
    if (this.exeIcons.has(k)) return this.exeIcons.get(k);
    let url = null;
    const f = this.fileFor(exePath);
    if (fs.existsSync(f)) url = pathToFileURL(f).href;
    else {
      try {
        const img = await app.getFileIcon(exePath, { size: 'large' });
        // Saved as a file: a short file:// URL instead of a multi-KB data URL in every status update.
        if (!img.isEmpty()) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, img.toPNG()); url = pathToFileURL(f).href; }
      } catch { url = null; }
    }
    this.exeIcons.set(k, url);
    return url;
  }
}

module.exports = { IconCache };
