'use strict';
// Stockfish (UCI) for the Chess tab. Started on first use, closed after 3 idle minutes.
// Stockfish is GPL-3.0 software by the Stockfish developers (engines/stockfish/Copying.txt).
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

// level 1..8 -> Stockfish "Skill Level" (0..20) and thinking time
const LEVELS = [null, [0, 60], [3, 120], [6, 200], [9, 300], [12, 450], [15, 700], [18, 1000], [20, 1600]];

class ChessEngine {
  constructor({ candidates }) {
    this.candidates = candidates;
    this.proc = null;
    this.buf = '';
    this.waiters = [];
    this.idle = null;
    this.queue = Promise.resolve();
  }

  path() {
    return this.candidates().find((p) => p && fs.existsSync(p)) || null;
  }

  available() { return !!this.path(); }

  start() {
    if (this.proc) return true;
    const exe = this.path();
    if (!exe) return false;
    const p = spawn(exe, [], { cwd: path.dirname(exe), windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
    this.proc = p;
    p.stdout.setEncoding('utf8');
    p.stdout.on('data', (d) => {
      this.buf += d;
      let i;
      while ((i = this.buf.indexOf('\n')) >= 0) {
        const line = this.buf.slice(0, i).trim();
        this.buf = this.buf.slice(i + 1);
        for (const w of [...this.waiters]) if (w.test(line)) { this.waiters.splice(this.waiters.indexOf(w), 1); w.resolve(line); }
      }
    });
    p.on('exit', () => { if (this.proc === p) this.proc = null; });
    p.on('error', () => { this.proc = null; });
    this.send('uci');
    this.send('setoption name Threads value 2');
    this.send('setoption name Hash value 64');
    return true;
  }

  send(cmd) { if (this.proc) this.proc.stdin.write(`${cmd}\n`); }

  wait(re, ms) {
    return new Promise((resolve, reject) => {
      const w = { test: (l) => re.test(l), resolve };
      this.waiters.push(w);
      setTimeout(() => { const i = this.waiters.indexOf(w); if (i >= 0) { this.waiters.splice(i, 1); reject(new Error('engine timeout')); } }, ms);
    });
  }

  /** Best move for a FEN position, e.g. "e2e4" or "e7e8q". Queued so requests never overlap. */
  bestMove(fen, level = 4) {
    const run = async () => {
      if (!this.start()) throw new Error('Stockfish not found');
      clearTimeout(this.idle);
      const [skill, ms] = LEVELS[Math.max(1, Math.min(8, level | 0))];
      this.send('isready');
      await this.wait(/^readyok/, 8000);
      this.send(`setoption name Skill Level value ${skill}`);
      this.send(`position fen ${fen}`);
      this.send(`go movetime ${ms}`);
      const line = await this.wait(/^bestmove/, ms + 8000);
      this.idle = setTimeout(() => this.stop(), 3 * 60 * 1000);
      const m = /^bestmove\s+(\S+)/.exec(line);
      return m && m[1] !== '(none)' ? m[1] : null;
    };
    const p = this.queue.then(run, run);
    this.queue = p.catch(() => {});
    return p;
  }

  stop() {
    if (!this.proc) return;
    try { this.send('quit'); } catch { /* ignore */ }
    const p = this.proc;
    this.proc = null;
    setTimeout(() => { try { p.kill(); } catch { /* ignore */ } }, 500);
  }
}

module.exports = { ChessEngine };
