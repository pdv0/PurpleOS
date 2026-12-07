import { sfx, setSoundsEnabled } from './sfx.js';
// Texas Hold'em vs 3 bots. Blinds 10/20, side pots, showdown with hand names.
// Bots estimate their winning chance with a quick Monte-Carlo simulation and compare it
// with the pot odds; each bot has its own style (tight / loose / aggressive).
const RANKS = '23456789TJQKA';
const SUITS = ['♠', '♥', '♦', '♣'];
const HAND_NAMES = ['High card', 'Pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush'];
const START_CHIPS = 1000;
const SB = 10;
const BB = 20;

const BOTS = [
  { name: 'Nova', style: { tight: 0.05, aggr: 0.55, bluff: 0.06 } },
  { name: 'Orion', style: { tight: -0.04, aggr: 0.35, bluff: 0.12 } },
  { name: 'Luna', style: { tight: 0.1, aggr: 0.75, bluff: 0.04 } },
];

let ctx = null;
let G = null; // game state
let botTimer = null;

export function mountPoker(root, deps) {
  ctx = { root, ...deps };
  setSoundsEnabled(ctx.store.config.gameSounds);
  if (!G) newSession();
  render();
  scheduleBot();
}

function T(s) { return ctx.t ? ctx.t(s) : s; }

// ---------------------------------------------------------------- cards & hands
function deck() {
  const d = [];
  for (const s of SUITS) for (let r = 0; r < 13; r++) d.push({ r, s });
  for (let i = d.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [d[i], d[j]] = [d[j], d[i]]; }
  return d;
}

/** Value of exactly 5 cards: [category, tiebreakers...] (bigger is better). */
function eval5(cs) {
  const rs = cs.map((c) => c.r).sort((a, b) => b - a);
  const flush = cs.every((c) => c.s === cs[0].s);
  const uniq = [...new Set(rs)];
  let straightHigh = -1;
  if (uniq.length === 5) {
    if (rs[0] - rs[4] === 4) straightHigh = rs[0];
    else if (rs[0] === 12 && rs[1] === 3) straightHigh = 3; // wheel A-2-3-4-5
  }
  const counts = {};
  for (const r of rs) counts[r] = (counts[r] || 0) + 1;
  const groups = Object.entries(counts).map(([r, n]) => [n, Number(r)]).sort((a, b) => b[0] - a[0] || b[1] - a[1]);
  if (straightHigh >= 0 && flush) return [8, straightHigh];
  if (groups[0][0] === 4) return [7, groups[0][1], groups[1][1]];
  if (groups[0][0] === 3 && groups[1][0] === 2) return [6, groups[0][1], groups[1][1]];
  if (flush) return [5, ...rs];
  if (straightHigh >= 0) return [4, straightHigh];
  if (groups[0][0] === 3) return [3, groups[0][1], ...groups.slice(1).map((g) => g[1])];
  if (groups[0][0] === 2 && groups[1][0] === 2) return [2, groups[0][1], groups[1][1], groups[2][1]];
  if (groups[0][0] === 2) return [1, groups[0][1], ...groups.slice(1).map((g) => g[1])];
  return [0, ...rs];
}
const cmp = (a, b) => { for (let i = 0; i < Math.max(a.length, b.length); i++) { const d = (a[i] || 0) - (b[i] || 0); if (d) return d; } return 0; };
/** Best 5-card value out of 5, 6 or 7 cards. */
function best(cards) {
  const n = cards.length;
  if (n <= 5) return eval5(cards);
  let top = null;
  const consider = (five) => { const v = eval5(five); if (!top || cmp(v, top) > 0) top = v; };
  if (n === 6) for (let a = 0; a < 6; a++) consider(cards.filter((_, i) => i !== a));
  else for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) consider(cards.filter((_, i) => i !== a && i !== b));
  return top;
}
const handName = (v) => T(HAND_NAMES[v[0]]);

/** Chance to win (ties count half) against `opp` random hands, by simulation. */
function equity(hole, board, opp, iters = 260) {
  const known = new Set([...hole, ...board].map((c) => c.r * 4 + SUITS.indexOf(c.s)));
  const rest = [];
  for (const s of SUITS) for (let r = 0; r < 13; r++) if (!known.has(r * 4 + SUITS.indexOf(s))) rest.push({ r, s });
  let score = 0;
  for (let it = 0; it < iters; it++) {
    for (let i = 0; i < 2 * opp + 5 - board.length; i++) { const j = i + Math.floor(Math.random() * (rest.length - i)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
    let k = 0;
    const full = [...board];
    while (full.length < 5) full.push(rest[k++]);
    const mine = best([...hole, ...full]);
    let lose = false; let tie = 0;
    for (let o = 0; o < opp; o++) {
      const v = best([rest[k++], rest[k++], ...full]);
      const c = cmp(v, mine);
      if (c > 0) { lose = true; break; }
      if (c === 0) tie++;
    }
    if (!lose) score += tie ? 1 / (tie + 1) : 1;
  }
  return score / iters;
}

// ---------------------------------------------------------------- game flow
function newSession() {
  G = {
    players: [{ name: T('You'), chips: START_CHIPS, bot: false }, ...BOTS.map((b) => ({ name: b.name, chips: START_CHIPS, bot: true, style: b.style }))],
    dealer: Math.floor(Math.random() * 4),
    hand: 0,
    log: [],
  };
  startHand();
}

const active = () => G.players.filter((p) => !p.out && !p.folded);
const canAct = (p) => !p.out && !p.folded && !p.allIn;
const pot = () => G.players.reduce((s, p) => s + p.contrib, 0);
const nextIdx = (i, pred) => { for (let k = 1; k <= 4; k++) { const j = (i + k) % 4; if (pred(G.players[j])) return j; } return -1; };

function log(msg) { G.log.unshift(msg); G.log = G.log.slice(0, 40); }

function startHand() {
  clearTimeout(botTimer);
  // bots that went broke rebuy so the table stays full
  for (const p of G.players) if (p.bot && p.chips <= 0) { p.chips = START_CHIPS; log(`${p.name} ${T('rebuys')} ${START_CHIPS}`); }
  for (const p of G.players) Object.assign(p, { out: p.chips <= 0, folded: false, allIn: false, bet: 0, contrib: 0, hole: [], shown: false, win: 0, best: null });
  if (G.players[0].out) { G.over = true; render(); return; }
  G.over = false;
  G.hand++;
  G.deck = deck();
  G.board = [];
  G.seen = new Set(); // cards already shown get no deal animation on later re-renders
  setTimeout(() => { for (let i = 0; i < 4; i++) setTimeout(() => sfx.deal(), i * 90); }, 50);
  G.street = 'preflop';
  G.result = null;
  G.dealer = nextIdx(G.dealer, (p) => !p.out);
  const sb = nextIdx(G.dealer, (p) => !p.out);
  const bb = nextIdx(sb, (p) => !p.out);
  for (const p of G.players) if (!p.out) p.hole = [G.deck.pop(), G.deck.pop()];
  pay(sb, SB); pay(bb, BB);
  G.currentBet = BB;
  G.minRaise = BB;
  G.need = new Set(G.players.map((p, i) => (canAct(p) ? i : -1)).filter((i) => i >= 0));
  G.toAct = nextIdx(bb, canAct);
  log(`— ${T('Hand')} #${G.hand} —`);
}

function pay(i, amount) {
  const p = G.players[i];
  const a = Math.min(amount, p.chips);
  p.chips -= a; p.bet += a; p.contrib += a;
  if (p.chips === 0) p.allIn = true;
  return a;
}

function act(i, action, raiseTo = 0) {
  const p = G.players[i];
  if (G.result || i !== G.toAct) return;
  const toCall = G.currentBet - p.bet;
  if (action === 'fold') { p.folded = true; sfx.fold(); log(`${p.name} ${T('folds')}`); }
  else if (action === 'check') { sfx.knock(); log(`${p.name} ${T('checks')}`); }
  else if (action === 'call') { sfx.chips(); const a = pay(i, toCall); log(`${p.name} ${T('calls')} ${a}${p.allIn ? ` (${T('all-in')})` : ''}`); }
  else if (action === 'raise') {
    sfx.chips(); setTimeout(() => sfx.chips(), 120);
    const target = Math.min(p.bet + p.chips, Math.max(raiseTo, G.currentBet + G.minRaise));
    const raisedBy = target - G.currentBet;
    pay(i, target - p.bet);
    if (raisedBy > 0) {
      if (raisedBy >= G.minRaise) G.minRaise = raisedBy;
      G.currentBet = target;
      G.need = new Set(G.players.map((q, j) => (j !== i && canAct(q) ? j : -1)).filter((j) => j >= 0));
    }
    log(`${p.name} ${p.allIn ? T('goes all-in') : T('raises to')} ${target}`);
  }
  G.need.delete(i);
  advance(i);
}

function advance(last) {
  if (active().length === 1) { finish(); return; }
  const pending = [...G.need].filter((j) => canAct(G.players[j]));
  if (pending.length) { G.toAct = nextIdx(last, (q) => G.need.has(G.players.indexOf(q)) && canAct(q)); render(); scheduleBot(); return; }
  // betting round over
  for (const p of G.players) p.bet = 0;
  G.currentBet = 0;
  G.minRaise = BB;
  const actors = G.players.filter(canAct);
  if (G.street === 'river') { finish(); return; }
  G.street = { preflop: 'flop', flop: 'turn', turn: 'river' }[G.street];
  G.deck.pop(); // burn
  G.board.push(...Array.from({ length: G.street === 'flop' ? 3 : 1 }, () => G.deck.pop()));
  for (let k = 0; k < (G.street === 'flop' ? 3 : 1); k++) setTimeout(() => sfx.deal(), k * 110);
  log(`${T(G.street[0].toUpperCase() + G.street.slice(1))}: ${G.board.map(cardText).join(' ')}`);
  if (actors.length <= 1) { // everyone else is all-in: run out the board
    render();
    setTimeout(() => advance(last), 900);
    G.need = new Set();
    return;
  }
  G.need = new Set(G.players.map((q, j) => (canAct(q) ? j : -1)).filter((j) => j >= 0));
  G.toAct = nextIdx(G.dealer, canAct);
  render();
  scheduleBot();
}

function finish() {
  const contenders = active();
  if (contenders.length === 1) {
    const w = contenders[0];
    w.win = pot();
    w.chips += w.win;
    G.result = { text: `${w.name} ${T('wins')} ${w.win}`, winners: [G.players.indexOf(w)] };
    log(G.result.text);
  } else {
    while (G.board.length < 5) G.board.push(G.deck.pop());
    for (const p of contenders) { p.best = best([...p.hole, ...G.board]); p.shown = true; }
    // side pots by contribution level
    const levels = [...new Set(G.players.map((p) => p.contrib).filter((c) => c > 0))].sort((a, b) => a - b);
    let prev = 0;
    for (const lv of levels) {
      const amount = G.players.reduce((s, p) => s + Math.max(0, Math.min(p.contrib, lv) - prev), 0);
      const elig = contenders.filter((p) => p.contrib >= lv);
      prev = lv;
      if (!elig.length || !amount) continue;
      let top = null;
      for (const p of elig) if (!top || cmp(p.best, top) > 0) top = p.best;
      const ws = elig.filter((p) => cmp(p.best, top) === 0);
      ws.forEach((p, k) => { const share = Math.floor(amount / ws.length) + (k === 0 ? amount % ws.length : 0); p.win += share; p.chips += share; });
    }
    const winners = G.players.filter((p) => p.win > 0);
    G.result = { text: winners.map((p) => `${p.name} ${T('wins')} ${p.win} — ${handName(p.best)}`).join(' · '), winners: winners.map((p) => G.players.indexOf(p)) };
    log(G.result.text);
  }
  if (G.result.winners.includes(0)) sfx.win(); else { sfx.chips(); setTimeout(() => sfx.chips(), 140); }
  render();
}

// ---------------------------------------------------------------- bots
function scheduleBot() {
  clearTimeout(botTimer);
  if (!G || G.result || G.over) return;
  const p = G.players[G.toAct];
  if (!p || !p.bot) return;
  botTimer = setTimeout(() => botMove(G.toAct), 1000 + Math.random() * 1000); // bots think 1-2 s
}

function botMove(i) {
  if (!ctx || !ctx.root.isConnected) return; // left the Poker tab: resume when it comes back
  const p = G.players[i];
  const st = p.style;
  const opp = active().length - 1;
  const eq = equity(p.hole, G.board, Math.max(1, opp), G.street === 'preflop' ? 180 : 260);
  const toCall = G.currentBet - p.bet;
  const potNow = pot();
  const odds = toCall / (potNow + toCall || 1);
  const r = Math.random();
  const strong = eq > 0.62 - st.tight / 2 + (opp - 1) * -0.06;
  const raiseSize = (f) => G.currentBet + Math.max(G.minRaise, Math.round((potNow * f) / BB) * BB);
  if (toCall === 0) {
    if (strong && r < 0.5 + st.aggr / 2) return act(i, 'raise', raiseSize(0.6 + st.aggr * 0.6));
    if (r < st.bluff) return act(i, 'raise', raiseSize(0.5));
    return act(i, 'check');
  }
  if (eq + st.bluff * 0.5 < odds - st.tight && r > st.bluff) return act(i, 'fold');
  if (strong && r < st.aggr) return act(i, 'raise', raiseSize(0.75 + st.aggr));
  return act(i, 'call');
}

// ---------------------------------------------------------------- UI
const cardText = (c) => `${RANKS[c.r].replace('T', '10')}${c.s}`;
function cardHtml(c, hidden = false, i = 0, where = '') {
  if (!c) return '<div class="pcard slot"></div>';
  const key = `${where}${i}${hidden ? 'h' : ''}${c.r}${c.s}`;
  const fresh = G && G.seen && !G.seen.has(key);
  if (fresh) G.seen.add(key);
  if (hidden) return `<div class="pcard back ${fresh ? 'new' : ''}" style="--i:${i}"></div>`;
  const red = c.s === '♥' || c.s === '♦';
  const rank = RANKS[c.r].replace('T', '10');
  return `<div class="pcard ${red ? 'red' : ''} ${fresh ? 'new' : ''}" style="--i:${i}"><b>${rank}</b><i>${c.s}</i><em>${c.s}</em></div>`;
}

function render() {
  if (!ctx || !ctx.root.isConnected) return;
  const { root, icon, esc } = ctx;
  const me = G.players[0];
  if (G.over) {
    root.innerHTML = `<div class="poker"><div class="glass empty">${icon('cards')}<div>${T('You are out of chips.')}</div>
      <button class="btn primary" id="rebuy">${T('Start again with')} ${START_CHIPS}</button></div></div>`;
    root.querySelector('#rebuy').onclick = () => { newSession(); render(); scheduleBot(); };
    return;
  }
  const myTurn = !G.result && G.toAct === 0 && canAct(me);
  const toCall = G.currentBet - me.bet;
  const minTo = Math.min(me.bet + me.chips, G.currentBet + G.minRaise);
  const maxTo = me.bet + me.chips;
  const seats = G.players.map((p, i) => {
    const showCards = i === 0 || p.shown;
    return `<div class="seat s${i} ${G.toAct === i && !G.result ? 'turn' : ''} ${p.folded ? 'folded' : ''} ${G.result && G.result.winners.includes(i) ? 'winner' : ''} ${p.out ? 'out' : ''}">
      <div class="hole">${p.hole.map((c, k) => cardHtml(c, !showCards, k, `p${i}`)).join('')}</div>
      <div class="who"><span class="av">${esc(p.name[0])}</span><div><b>${esc(p.name)}${G.dealer === i ? ' <span class="dealer">D</span>' : ''}</b>
        <span>${p.out ? T('Out') : `${p.chips} ${T('chips')}`}${p.allIn ? ` · ${T('All-in')}` : ''}</span></div></div>
      ${p.best && p.shown ? `<div class="hname">${esc(handName(p.best))}</div>` : ''}
      ${p.bet ? `<div class="bet">${p.bet}</div>` : ''}
    </div>`;
  }).join('');
  root.innerHTML = `
    <div class="poker">
      <div class="table">
        <div class="felt">
          <div class="pot">${T('Pot')}: <b>${pot()}</b></div>
          <div class="board-cards">${[0, 1, 2, 3, 4].map((k) => cardHtml(G.board[k], false, k, 'b')).join('')}</div>
          ${G.result ? `<div class="result">${esc(G.result.text)}</div>` : `<div class="street">${T(G.street[0].toUpperCase() + G.street.slice(1))}</div>`}
        </div>
        ${seats}
        ${myTurn ? `<div class="my-bar">
          <span class="my-turn">${T('Your turn')}</span>
          <button class="btn danger" data-a="fold" title="F">${T('Fold')}</button>
          ${toCall === 0 ? `<button class="btn" data-a="check" title="C">${T('Check')}</button>` : `<button class="btn" data-a="call" title="C">${T('Call')} ${Math.min(toCall, me.chips)}</button>`}
          ${maxTo > G.currentBet ? `<button class="btn primary" data-quick="min" title="R">${T('Raise to')} ${minTo}</button><button class="btn" data-quick="all" title="A">${T('All-in')}</button>` : ''}
        </div>` : G.result ? `<div class="my-bar"><button class="btn primary big" data-next="1">${icon('play', 'sm')}${T('Next hand')}</button></div>` : ''}
      </div>
      <div class="pk-side glass">
        <div class="cs-head">${icon('cards')}<button class="snd" id="sound" title="${ctx.store.config.gameSounds === false ? T('Sound off') : T('Sound on')}">${icon(ctx.store.config.gameSounds === false ? 'mute' : 'volume', 'sm')}</button><div><b>${T("Texas Hold'em")}</b><span>${T('Blinds')} ${SB}/${BB} · ${T('Hand')} #${G.hand}</span></div></div>
        <div class="pk-actions">
          ${G.result ? `<button class="btn primary big" id="next">${icon('play', 'sm')}${T('Next hand')}</button>`
            : myTurn ? `
              <div class="pk-row">
                <button class="btn danger" data-a="fold">${T('Fold')}</button>
                ${toCall === 0 ? `<button class="btn" data-a="check">${T('Check')}</button>` : `<button class="btn" data-a="call">${T('Call')} ${Math.min(toCall, me.chips)}</button>`}
              </div>
              ${maxTo > G.currentBet ? `<div class="pk-raise"><input type="range" id="amt" min="${minTo}" max="${maxTo}" step="${BB / 2}" value="${minTo}">
                <button class="btn primary" data-a="raise" id="raiseBtn">${T('Raise to')} <span id="amtv">${minTo}</span></button>
                <div class="pk-quick"><button data-q="0.5">½ ${T('pot')}</button><button data-q="1">${T('Pot')}</button><button data-q="all">${T('All-in')}</button></div></div>` : ''}`
            : `<div class="pk-wait"><span class="spinner"></span>${esc(G.players[G.toAct] ? G.players[G.toAct].name : '')} ${T('is thinking…')}</div>`}
        </div>
        <div class="pk-log scroll">${G.log.map((l) => `<div>${esc(l)}</div>`).join('')}</div>
        <button class="btn ghost" id="restart">${icon('refresh', 'sm')}${T('New game')}</button>
      </div>
    </div>`;
  const amt = root.querySelector('#amt');
  if (amt) {
    const set = (v) => { amt.value = v; root.querySelector('#amtv').textContent = amt.value; };
    amt.oninput = () => set(amt.value);
    root.querySelectorAll('[data-q]').forEach((b) => {
      b.onclick = () => set(b.dataset.q === 'all' ? maxTo : Math.max(minTo, Math.min(maxTo, G.currentBet + Math.round((pot() * Number(b.dataset.q)) / 10) * 10)));
    });
  }
  root.querySelectorAll('[data-a]').forEach((b) => { b.onclick = () => act(0, b.dataset.a, amt ? Number(amt.value) : 0); });
  root.querySelectorAll('[data-quick]').forEach((b) => { b.onclick = () => act(0, 'raise', b.dataset.quick === 'all' ? maxTo : minTo); });
  const nextHand = () => { startHand(); render(); scheduleBot(); };
  const nx = root.querySelector('#next');
  if (nx) nx.onclick = nextHand;
  root.querySelectorAll('[data-next]').forEach((b) => { b.onclick = nextHand; });
  root.querySelector('#restart').onclick = () => { newSession(); render(); scheduleBot(); };
  root.querySelector('#sound').onclick = () => { const on = ctx.store.config.gameSounds === false; setSoundsEnabled(on); ctx.P.setSetting('gameSounds', on).then(render); };
  clearTimeout(G.noAnimTimer);
  G.noAnimTimer = setTimeout(() => root.classList.add('no-anim'), 550); // re-renders don't replay the page fade-in
}

// Keyboard: F fold · C check/call · R min raise · A all-in · Space/Enter next hand
window.addEventListener('keydown', (e) => {
  if (!ctx || !ctx.root.isConnected || !ctx.root.querySelector('.poker') || e.target.closest?.('input, select, textarea')) return;
  const k = e.key.toLowerCase();
  const click = (sel) => { const b = ctx.root.querySelector(sel); if (b) { e.preventDefault(); b.click(); } };
  if (k === 'f') click('.my-bar [data-a="fold"]');
  else if (k === 'c') click('.my-bar [data-a="check"], .my-bar [data-a="call"]');
  else if (k === 'r') click('.my-bar [data-quick="min"]');
  else if (k === 'a') click('.my-bar [data-quick="all"]');
  else if (k === ' ' || k === 'enter') click('[data-next]');
});
