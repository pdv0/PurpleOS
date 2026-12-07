// Chess vs Stockfish (or a small built-in engine if Stockfish is missing).
// Rules (castling, en passant, promotion, mate/stalemate/draws) come from chess.js.
import { Chess } from '../../../node_modules/chess.js/dist/esm/chess.js';
import { sfx, setSoundsEnabled } from './sfx.js';

const GLYPH = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' };
const LEVEL_NAMES = ['', 'Beginner', 'Casual', 'Club', 'Intermediate', 'Advanced', 'Expert', 'Master', 'Grandmaster'];
const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

const state = {
  game: new Chess(),
  player: 'w',
  flipped: false,
  selected: null,
  lastMove: null,
  thinking: false,
  hint: null,
  engine: null, // { engine: bool }
  token: 0,
  arrows: [], // right-drag arrows [{ from, to }]
  circles: [], // right-click circles [square]
};
try {
  const saved = JSON.parse(localStorage.getItem('purpleos-chess') || 'null');
  if (saved && saved.pgn != null) { state.game.loadPgn(saved.pgn); state.player = saved.player || 'w'; state.flipped = state.player === 'b'; }
} catch { /* fresh game */ }
const save = () => { if (state.online) return; try { localStorage.setItem('purpleos-chess', JSON.stringify({ pgn: state.game.pgn(), player: state.player })); } catch { /* ignore */ } };

let ctx = null; // { root, P, store, icon, esc, t, toast }
let dragging = null;

export function mountChess(root, deps) {
  ctx = { root, ...deps };
  setSoundsEnabled(ctx.store.config.gameSounds);
  if (!state.engine) ctx.P.chess('status').then((s) => { state.engine = s; render(); maybeEngineMove(); });
  render();
  maybeEngineMove();
}

export function chessConfigChanged() { if (ctx && ctx.root.isConnected) { paintBoardColours(); setSoundsEnabled(ctx.store.config.gameSounds); } }

function T(s) { return ctx.t ? ctx.t(s) : s; }

function paintBoardColours() {
  const c = (ctx.store.config && ctx.store.config.chessBoard) || {};
  ctx.root.style.setProperty('--sq-light', c.light || '#ebecd0');
  ctx.root.style.setProperty('--sq-dark', c.dark || '#739552');
}

function statusText() {
  const g = state.game;
  if (state.online) return onlineStatus();
  if (g.isCheckmate()) return g.turn() === state.player ? `${T('Checkmate')} — ${T('Stockfish wins')}` : `${T('Checkmate')} — ${T('You win!')}`;
  if (g.isStalemate()) return T('Stalemate — draw');
  if (g.isInsufficientMaterial()) return T('Draw — insufficient material');
  if (g.isThreefoldRepetition()) return T('Draw — threefold repetition');
  if (g.isDraw()) return T('Draw (50-move rule)');
  if (state.thinking) return T('Stockfish is thinking…');
  const yours = g.turn() === state.player;
  return `${yours ? T('Your move') : T('Opponent to move')}${g.inCheck() ? ` · ${T('Check!')}` : ''}`;
}

function captured() {
  const start = { p: 8, n: 2, b: 2, r: 2, q: 1 };
  const have = { w: { p: 0, n: 0, b: 0, r: 0, q: 0 }, b: { p: 0, n: 0, b: 0, r: 0, q: 0 } };
  for (const row of state.game.board()) for (const sq of row) if (sq && sq.type !== 'k') have[sq.color][sq.type]++;
  const lost = (c) => Object.keys(start).flatMap((k) => Array(Math.max(0, start[k] - have[c][k])).fill(k));
  const mat = (c) => Object.keys(start).reduce((s, k) => s + have[c][k] * VALUE[k], 0);
  return { byWhite: lost('b'), byBlack: lost('w'), diff: mat('w') - mat('b') };
}

function render() {
  const { root, icon, esc } = ctx;
  const g = state.game;
  const level = ctx.store.config.chessLevel || 3;
  const cap = captured();
  const engineOk = state.engine ? state.engine.engine : true;
  const hist = g.history();
  const rows = [];
  for (let i = 0; i < hist.length; i += 2) rows.push(`<div class="mv"><span>${i / 2 + 1}.</span><b>${esc(hist[i])}</b><b>${esc(hist[i + 1] || '')}</b></div>`);
  const over = g.isGameOver();
  root.innerHTML = `
    <div class="chess">
      <div class="board-wrap">
        <div class="board ${state.flipped ? 'flipped' : ''}" id="board">${boardHtml()}</div>
        <svg class="arrows" id="arrows" viewBox="0 0 8 8" aria-hidden="true"></svg>
        <div class="promo" id="promo" hidden></div>
      </div>
      <div class="chess-side glass">
        ${state.online ? onlineHead() : `<div class="cs-head">${icon('chess')}<button class="snd" id="sound" title="${ctx.store.config.gameSounds === false ? T('Sound off') : T('Sound on')}">${icon(ctx.store.config.gameSounds === false ? 'mute' : 'volume', 'sm')}</button><div><b>${T('Chess')}</b><span>${engineOk ? `Stockfish · ${T(LEVEL_NAMES[level])}` : T('Built-in engine (Stockfish not found)')}</span></div></div>`}
        <div class="cs-status ${over ? 'over' : ''} ${g.inCheck() ? 'check' : ''}">${state.thinking ? '<span class="spinner"></span>' : ''}${esc(statusText())}</div>
        <div class="cs-cap"><span>${cap.byWhite.map((k) => `<i class="pc b">${GLYPH[k]}</i>`).join('')}</span>${cap.diff > 0 ? `<em>+${cap.diff}</em>` : ''}</div>
        <div class="cs-cap"><span>${cap.byBlack.map((k) => `<i class="pc w">${GLYPH[k]}</i>`).join('')}</span>${cap.diff < 0 ? `<em>+${-cap.diff}</em>` : ''}</div>
        <div class="cs-moves scroll" id="moves">${rows.join('') || `<div class="cs-empty">${T('No moves yet')}</div>`}</div>
        ${state.online ? onlineControls() : `
        <label class="cs-row">${T('Level')} <input type="range" min="1" max="8" value="${level}" id="lvl"><b>${level}</b></label>
        <div class="cs-btns">
          <button class="btn primary" id="newW">${icon('play', 'sm')}${T('New game as White')}</button>
          <button class="btn" id="newB">${T('as Black')}</button>
        </div>
        <div class="cs-btns">
          <button class="btn" id="undo" ${hist.length && !state.thinking ? '' : 'disabled'}>${icon('left', 'sm')}${T('Undo')}</button>
          <button class="btn" id="flip">${icon('refresh', 'sm')}${T('Flip')}</button>
          <button class="btn" id="hint" ${over || state.thinking || g.turn() !== state.player ? 'disabled' : ''}>${icon('sparkles', 'sm')}${T('Hint')}</button>
        </div>
        ${engineOk ? '' : `<button class="btn ghost" id="pickEngine">${icon('folder', 'sm')}${T('Choose Stockfish…')}</button>`}`}
      </div>
    </div>`;
  paintBoardColours();
  drawArrows();
  slidePieces();
  // re-rendering after a move must not replay the page's fade-in (that was the "flash")
  clearTimeout(state.noAnimTimer);
  state.noAnimTimer = setTimeout(() => root.classList.add('no-anim'), 550);
  const mv = root.querySelector('#moves');
  mv.scrollTop = mv.scrollHeight;
  bind();
}

function squares() {
  const files = 'abcdefgh';
  const out = [];
  for (let r = 7; r >= 0; r--) for (let f = 0; f < 8; f++) out.push(files[f] + (r + 1));
  return state.flipped ? out.reverse() : out;
}

function boardHtml() {
  const g = state.game;
  const targets = new Set(state.selected ? g.moves({ square: state.selected, verbose: true }).map((m) => m.to) : []);
  const king = g.inCheck() ? findKing(g.turn()) : null;
  return squares().map((sq, i) => {
    const p = g.get(sq);
    const light = ((sq.charCodeAt(0) - 97) + Number(sq[1])) % 2 === 1;
    const cls = [light ? 'l' : 'd', state.selected === sq ? 'sel' : '', state.lastMove && (state.lastMove.from === sq || state.lastMove.to === sq) ? 'last' : '',
      targets.has(sq) ? (p ? 'cap' : 'tgt') : '', king === sq ? 'chk' : ''].join(' ');
    const col = i % 8;
    const row = Math.floor(i / 8);
    return `<div class="sq ${cls}" data-sq="${sq}">${p ? `<span class="pc ${p.color}" draggable="false">${GLYPH[p.type]}</span>` : ''}
      ${col === 0 ? `<em class="rk">${sq[1]}</em>` : ''}${row === 7 ? `<em class="fl">${sq[0]}</em>` : ''}</div>`;
  }).join('');
}

function findKing(color) {
  for (const row of state.game.board()) for (const s of row) if (s && s.type === 'k' && s.color === color) return s.square;
  return null;
}

// chess.com-style move animation: the piece glides from its old square to the new one (FLIP).
function slidePieces() {
  const a = state.anim;
  state.anim = null;
  if (!a) return;
  const moves = [[a.from, a.to]];
  if (a.flags && /[kq]/.test(a.flags)) { // castling: the rook glides too
    const r = a.to[1];
    moves.push(a.flags.includes('k') ? [`h${r}`, `f${r}`] : [`a${r}`, `d${r}`]);
  }
  for (const [from, to] of moves) {
    const toSq = ctx.root.querySelector(`.sq[data-sq="${to}"]`);
    const fromSq = ctx.root.querySelector(`.sq[data-sq="${from}"]`);
    const pc = toSq && toSq.querySelector('.pc');
    if (!pc || !fromSq) continue;
    const f = fromSq.getBoundingClientRect();
    const t = toSq.getBoundingClientRect();
    pc.style.transition = 'none';
    pc.style.transform = `translate(${f.left - t.left}px, ${f.top - t.top}px)`;
    pc.style.zIndex = '6';
    void pc.offsetWidth;
    pc.style.transition = 'transform .2s cubic-bezier(.25, .8, .35, 1)';
    pc.style.transform = '';
    setTimeout(() => { pc.style.transition = ''; pc.style.zIndex = ''; }, 230);
  }
}

function redrawBoard() {
  const b = ctx.root.querySelector('#board');
  if (b) b.innerHTML = boardHtml();
  drawArrows();
}

// ---- arrows (right-drag), circles (right-click) and the hint arrow ------------------------
function centre(sq) {
  const f = sq.charCodeAt(0) - 97;
  const r = Number(sq[1]) - 1;
  return state.flipped ? [7 - f + 0.5, r + 0.5] : [f + 0.5, 7 - r + 0.5];
}
function arrowSvg(from, to, cls) {
  const [x1, y1] = centre(from);
  const [x2, y2] = centre(to);
  const len = Math.hypot(x2 - x1, y2 - y1);
  const ux = (x2 - x1) / len; const uy = (y2 - y1) / len;
  const head = 0.42; const w = 0.17; const hw = 0.34;
  const sx = x1 + ux * 0.28; const sy = y1 + uy * 0.28; // start a bit off-centre
  const bx = x2 - ux * head; const by = y2 - uy * head;
  const px = -uy; const py = ux;
  const pts = [[sx + px * w / 2, sy + py * w / 2], [bx + px * w / 2, by + py * w / 2], [bx + px * hw, by + py * hw], [x2, y2],
    [bx - px * hw, by - py * hw], [bx - px * w / 2, by - py * w / 2], [sx - px * w / 2, sy - py * w / 2]];
  return `<polygon class="${cls}" points="${pts.map((p) => p.map((v) => v.toFixed(3)).join(',')).join(' ')}"/>`;
}
function drawArrows() {
  const svg = ctx && ctx.root.querySelector('#arrows');
  if (!svg) return;
  svg.innerHTML = [
    ...state.circles.map((sq) => { const [x, y] = centre(sq); return `<circle class="ring" cx="${x}" cy="${y}" r="0.44"/>`; }),
    ...state.arrows.map((a) => arrowSvg(a.from, a.to, 'arr')),
    ...(state.hint ? [arrowSvg(state.hint.from, state.hint.to, 'arr hint')] : []),
  ].join('');
}
let rightFrom = null;
function onRightDown(e) {
  const sqEl = e.target.closest('.sq');
  rightFrom = sqEl ? sqEl.dataset.sq : null;
}
function onRightUp(e) {
  if (!rightFrom) return;
  const to = document.elementFromPoint(e.clientX, e.clientY)?.closest('.sq')?.dataset.sq;
  const from = rightFrom;
  rightFrom = null;
  if (!to) return;
  if (to === from) {
    state.circles = state.circles.includes(to) ? state.circles.filter((x) => x !== to) : [...state.circles, to];
  } else {
    const i = state.arrows.findIndex((a) => a.from === from && a.to === to);
    if (i >= 0) state.arrows.splice(i, 1); else state.arrows.push({ from, to });
  }
  drawArrows();
}

function bind() {
  const r = ctx.root;
  const board = r.querySelector('#board');
  board.addEventListener('pointerdown', (e) => {
    if (e.button === 2) { onRightDown(e); return; }
    if (e.button !== 0) return;
    if (state.arrows.length || state.circles.length) { state.arrows = []; state.circles = []; drawArrows(); } // left click clears arrows
    onDown(e);
  });
  board.addEventListener('pointerup', (e) => { if (e.button === 2) onRightUp(e); });
  board.addEventListener('contextmenu', (e) => e.preventDefault());
  const snd = r.querySelector('#sound');
  if (snd) snd.onclick = () => ctx.P.setSetting('gameSounds', ctx.store.config.gameSounds === false);
  if (state.online) { bindOnline(); return; }
  r.querySelector('#lvl').addEventListener('input', (e) => { r.querySelector('#lvl').nextElementSibling.textContent = e.target.value; });
  r.querySelector('#lvl').addEventListener('change', (e) => ctx.P.setSetting('chessLevel', Number(e.target.value)));
  r.querySelector('#newW').onclick = () => newGame('w');
  r.querySelector('#newB').onclick = () => newGame('b');
  r.querySelector('#flip').onclick = () => { state.flipped = !state.flipped; render(); };
  r.querySelector('#undo').onclick = () => {
    state.token++; state.thinking = false;
    state.game.undo();
    if (state.game.turn() !== state.player && state.game.history().length) state.game.undo();
    state.selected = null; state.hint = null;
    const h = state.game.history({ verbose: true });
    state.lastMove = h[h.length - 1] || null;
    save(); render();
  };
  r.querySelector('#hint').onclick = async () => {
    const res = await hintFor(state.game.fen());
    if (res && !state.thinking) { state.hint = res; drawArrows(); clearTimeout(state.hintTimer); state.hintTimer = setTimeout(() => { state.hint = null; drawArrows(); }, 8000); }
  };
  // work the hint out in the background while it's your move, so the button shows it at once
  if (!state.game.isGameOver() && !state.thinking && state.game.turn() === state.player) hintFor(state.game.fen());
  const pe = r.querySelector('#pickEngine');
  if (pe) pe.onclick = async () => { state.engine = await ctx.P.chess('pickEngine'); render(); };
}

function newGame(color) {
  state.token++;
  state.game = new Chess();
  state.player = color;
  state.flipped = color === 'b';
  state.selected = null; state.lastMove = null; state.hint = null; state.thinking = false;
  save(); render();
  maybeEngineMove();
}

function showThinking() {
  const st = ctx.root.querySelector('.cs-status');
  if (st) { st.innerHTML = `<span class="spinner"></span>${ctx.esc(statusText())}`; st.classList.remove('check'); }
  for (const id of ['#undo', '#hint']) { const b = ctx.root.querySelector(id); if (b) b.disabled = true; }
}

function canMove() {
  if (state.online && (state.online.status !== 'active' || state.online.sending)) return false; // online: only while the game is live
  return !state.thinking && !state.game.isGameOver() && state.game.turn() === state.player;
}

function onDown(e) {
  const sqEl = e.target.closest('.sq');
  if (!sqEl || !canMove()) return;
  const sq = sqEl.dataset.sq;
  const p = state.game.get(sq);
  if (state.selected && state.selected !== sq && tryMove(state.selected, sq)) return;
  if (p && p.color === state.player) {
    state.selected = sq;
    redrawBoard();
    startDrag(e, sq);
  } else {
    state.selected = null;
    redrawBoard();
  }
}

// Drag a piece: a floating copy follows the pointer every frame (no easing = no "slow mouse").
// Releasing over any part of another square plays the move; a plain click keeps it selected.
function startDrag(e, from) {
  const pieceEl = ctx.root.querySelector(`.sq[data-sq="${from}"] .pc`);
  if (!pieceEl) return;
  const r = pieceEl.getBoundingClientRect();
  const ghost = pieceEl.cloneNode(true);
  ghost.classList.add('drag');
  ghost.style.width = `${r.width}px`;
  ghost.style.height = `${r.height}px`;
  ghost.style.fontSize = getComputedStyle(pieceEl).fontSize;
  document.body.appendChild(ghost);
  let x = e.clientX; let y = e.clientY;
  let raf = 0;
  let moved = false;
  const place = () => { raf = 0; ghost.style.transform = `translate3d(${x - r.width / 2}px, ${y - r.height / 2}px, 0)`; };
  place();
  const move = (ev) => {
    x = ev.clientX; y = ev.clientY;
    if (!moved && Math.abs(x - e.clientX) + Math.abs(y - e.clientY) > 3) { moved = true; pieceEl.style.opacity = '.25'; }
    if (!raf) raf = requestAnimationFrame(place);
  };
  const up = (ev) => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    cancelAnimationFrame(raf);
    ghost.remove();
    pieceEl.style.opacity = '';
    if (ev.button !== 0) return;
    const target = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.sq');
    if (target && target.dataset.sq !== from) { if (!tryMove(from, target.dataset.sq, moved) && moved) { sfx.illegal(); state.selected = null; redrawBoard(); } }
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
}

function tryMove(from, to, dragged = false) {
  const legal = state.game.moves({ square: from, verbose: true }).filter((m) => m.to === to);
  if (!legal.length) return false;
  if (legal.some((m) => m.promotion)) { askPromotion(from, to); return true; }
  play({ from, to }, dragged);
  return true;
}

function askPromotion(from, to) {
  const box = ctx.root.querySelector('#promo');
  const c = state.player;
  box.hidden = false;
  box.innerHTML = `<div class="promo-in"><b>${T('Promote to')}</b><div>${['q', 'r', 'b', 'n'].map((k) => `<button data-p="${k}"><span class="pc ${c}">${GLYPH[k]}</span></button>`).join('')}</div></div>`;
  box.onclick = (e) => {
    const b = e.target.closest('[data-p]');
    box.hidden = true;
    if (b) play({ from, to, promotion: b.dataset.p });
    else { state.selected = null; redrawBoard(); }
  };
}

function moveSound(res) {
  const g = state.game;
  if (g.isGameOver()) {
    if (g.isCheckmate()) (g.turn() === state.player ? sfx.lose : sfx.win)(); else sfx.draw();
    return;
  }
  if (g.inCheck()) sfx.check();
  else if (res.flags && /[kq]/.test(res.flags)) sfx.castle();
  else if (res.captured) sfx.capture();
  else sfx.move();
}

function play(m, dragged = false) {
  try {
    const res = state.game.move(m);
    state.lastMove = res;
    if (!dragged) state.anim = res;
    moveSound(res);
  } catch { return; }
  state.selected = null; state.hint = null; state.arrows = []; state.circles = [];
  save(); render();
  if (state.online) { pushOnline(); return; }
  maybeEngineMove();
}

async function maybeEngineMove() {
  if (state.online) return;
  const g = state.game;
  if (!ctx || g.isGameOver() || g.turn() === state.player || state.thinking) return;
  state.thinking = true;
  const token = ++state.token;
  showThinking(); // only the status line changes, so the piece that just moved keeps gliding
  const res = await engineMove(ctx.store.config.chessLevel || 3);
  if (token !== state.token) return; // new game / undo meanwhile
  state.thinking = false;
  if (res) {
    try { state.lastMove = state.game.move(res); state.anim = state.lastMove; moveSound(state.lastMove); } catch { /* ignore */ }
    save();
  }
  if (ctx.root.isConnected) render();
}

/** Hint for a position, computed once and reused (prefetched while it's the player's move). */
const hintCache = new Map();
function hintFor(fen) {
  if (!hintCache.has(fen)) {
    if (hintCache.size > 40) hintCache.clear();
    const p = engineBest(Math.max(6, ctx.store.config.chessLevel || 3), fen).catch(() => null);
    hintCache.set(fen, p);
    p.then((r) => { if (!r) hintCache.delete(fen); });
  }
  return hintCache.get(fen);
}

/** Best move from Stockfish, or from the small built-in search if Stockfish isn't available. */
async function engineMove(level, instant = false) {
  const started = Date.now();
  const think = instant ? 0 : 2000 + Math.random() * 2000; // the bot "thinks" 2-4 s like a person
  const res = await engineBest(level);
  const left = think - (Date.now() - started);
  if (left > 0) await new Promise((r) => setTimeout(r, left));
  return res;
}

async function engineBest(level, fen = state.game.fen()) {
  if (!state.engine || state.engine.engine) {
    const r = await ctx.P.chess('move', { fen, level });
    if (r && r.move) return { from: r.move.slice(0, 2), to: r.move.slice(2, 4), promotion: r.move[4] };
    state.engine = { engine: false };
  }
  await new Promise((res) => setTimeout(res, 30));
  return builtinBest(new Chess(fen), level <= 2 ? 1 : level <= 5 ? 2 : 3);
}

// ---- built-in fallback engine: alpha-beta on material + piece activity -------
const PV = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
function evaluate(g) {
  let s = 0;
  const b = g.board();
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
    const p = b[r][f];
    if (!p) continue;
    const centre = 14 - (Math.abs(3.5 - r) + Math.abs(3.5 - f)) * 2;
    const adv = p.type === 'p' ? (p.color === 'w' ? 7 - r : r) * 6 : 0;
    s += (p.color === 'w' ? 1 : -1) * (PV[p.type] + (p.type === 'k' ? 0 : centre) + adv);
  }
  return g.turn() === 'w' ? s : -s;
}
function search(g, depth, alpha, beta) {
  if (depth === 0) return evaluate(g);
  const moves = g.moves({ verbose: true });
  if (!moves.length) return g.inCheck() ? -100000 - depth : 0;
  moves.sort((a, b) => (b.captured ? PV[b.captured] : 0) - (a.captured ? PV[a.captured] : 0));
  for (const m of moves) {
    g.move(m);
    const v = -search(g, depth - 1, -beta, -alpha);
    g.undo();
    if (v >= beta) return beta;
    if (v > alpha) alpha = v;
  }
  return alpha;
}
function builtinBest(g, depth) {
  const moves = g.moves({ verbose: true });
  let best = null;
  let bestV = -Infinity;
  for (const m of moves.sort(() => Math.random() - 0.5)) {
    g.move(m);
    const v = -search(g, depth - 1, -Infinity, Infinity);
    g.undo();
    if (v > bestV) { bestV = v; best = m; }
  }
  return best && { from: best.from, to: best.to, promotion: best.promotion };
}

// ---- online games against other PurpleOS players (moves travel through Supabase) ----------
let botBackup = null;

/** Open a game from the Profile page. meId = my account id. */
export function openOnlineGame(game, meId) {
  if (!state.online) botBackup = { pgn: state.game.pgn(), player: state.player, flipped: state.flipped };
  const mine = game.white === meId ? 'w' : 'b';
  const opp = mine === 'w' ? game.blackProfile : game.whiteProfile;
  state.online = { id: game.id, status: game.status, result: game.result, oppName: opp ? opp.nickname : '?', sending: false };
  state.player = mine;
  state.flipped = mine === 'b';
  loadOnline(game, false);
  state.token++; state.thinking = false; state.selected = null; state.hint = null; state.arrows = []; state.circles = [];
  if (ctx && ctx.root.isConnected && ctx.root.querySelector('.chess')) render();
}

function loadOnline(game, animate) {
  const g = new Chess();
  try { if (game.pgn) g.loadPgn(game.pgn); else g.load(game.fen); } catch { try { g.load(game.fen); } catch { /* keep start */ } }
  const h = g.history({ verbose: true });
  const before = state.game.history().length;
  state.game = g;
  state.lastMove = h[h.length - 1] || null;
  if (animate && h.length > before && state.lastMove) { state.anim = state.lastMove; moveSound(state.lastMove); }
}

/** Live update from Supabase for the game on screen. */
export function onlineUpdate(game) {
  if (!state.online || !game || game.id !== state.online.id) return;
  const changed = game.pgn !== state.game.pgn();
  state.online.status = game.status;
  state.online.result = game.result;
  if (changed) loadOnline(game, true);
  if (ctx && ctx.root.isConnected && ctx.root.querySelector('.chess')) render();
}

function onlineResult() {
  const g = state.game;
  if (g.isCheckmate()) return `${g.turn() === 'w' ? '0-1' : '1-0'} (checkmate)`;
  if (g.isStalemate()) return '1/2-1/2 (stalemate)';
  if (g.isInsufficientMaterial()) return '1/2-1/2 (insufficient material)';
  if (g.isThreefoldRepetition()) return '1/2-1/2 (repetition)';
  if (g.isDraw()) return '1/2-1/2 (50-move rule)';
  return null;
}

async function pushOnline() {
  const o = state.online;
  const result = onlineResult();
  const lm = state.lastMove;
  o.sending = true;
  const r = await ctx.P.cloud('updateGame', { id: o.id, patch: {
    pgn: state.game.pgn(), fen: state.game.fen(), last_move: lm ? `${lm.from}${lm.to}${lm.promotion || ''}` : null,
    status: result ? 'finished' : 'active', result,
  } });
  o.sending = false;
  if (r && r.error) ctx.toast(`${T('Move not sent')}: ${r.error}`, { error: true });
}

function onlineStatus() {
  const o = state.online;
  const g = state.game;
  if (o.status === 'finished' || g.isGameOver()) {
    const res = o.result || onlineResult() || '';
    const mineWon = (res.startsWith('1-0') && state.player === 'w') || (res.startsWith('0-1') && state.player === 'b');
    if (res.startsWith('1/2')) return `${T('Draw')} · ${res.replace(/^[^(]*\(|\)$/g, '')}`;
    return mineWon ? T('You win!') : `${o.oppName} ${T('wins')}`;
  }
  if (o.status === 'invited') return `${T('Waiting for')} ${o.oppName} ${T('to accept…')}`;
  if (o.status === 'declined' || o.status === 'cancelled') return T('This game was cancelled');
  const yours = g.turn() === state.player;
  return `${yours ? T('Your move') : `${o.oppName} ${T('is thinking…')}`}${g.inCheck() ? ` · ${T('Check!')}` : ''}`;
}

function onlineHead() {
  const { icon, esc } = ctx;
  return `<div class="cs-head">${icon('globe')}<button class="snd" id="sound" title="${ctx.store.config.gameSounds === false ? T('Sound off') : T('Sound on')}">${icon(ctx.store.config.gameSounds === false ? 'mute' : 'volume', 'sm')}</button>
    <div><b>${T('vs')} ${esc(state.online.oppName)}</b><span>${T('Online game')} · ${T(state.player === 'w' ? 'You play White' : 'You play Black')}</span></div></div>`;
}

function onlineControls() {
  const { icon } = ctx;
  const live = state.online.status === 'active' && !state.game.isGameOver();
  return `<div class="cs-btns">
      ${live ? `<button class="btn danger" id="resign">${icon('x', 'sm')}${T('Resign')}</button>` : ''}
      <button class="btn" id="flip">${icon('refresh', 'sm')}${T('Flip')}</button>
    </div>
    <div class="cs-btns"><button class="btn ghost" id="leaveOnline">${icon('left', 'sm')}${T('Back to games vs Stockfish')}</button></div>`;
}

function bindOnline() {
  const r = ctx.root;
  r.querySelector('#flip').onclick = () => { state.flipped = !state.flipped; render(); };
  const rs = r.querySelector('#resign');
  if (rs) rs.onclick = async () => {
    if (!(await ctx.confirmDialog(T('Resign this game?'), `${state.online.oppName} ${T('wins the game.')}`, T('Resign')))) return;
    await ctx.P.cloud('updateGame', { id: state.online.id, patch: { status: 'finished', result: `${state.player === 'w' ? '0-1' : '1-0'} (resigned)` } });
  };
  r.querySelector('#leaveOnline').onclick = () => {
    state.online = null;
    state.game = new Chess();
    if (botBackup) { try { state.game.loadPgn(botBackup.pgn); } catch { /* new game */ } state.player = botBackup.player; state.flipped = botBackup.flipped; }
    const h = state.game.history({ verbose: true });
    state.lastMove = h[h.length - 1] || null;
    render();
    maybeEngineMove();
  };
}
