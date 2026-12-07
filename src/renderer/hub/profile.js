// PurpleOS online: my profile, other players, friends, private messages, posts, chess invites
// and the moderation panel. All data comes from the main process (window.purple.cloud),
// which talks to Supabase.
import { brandLogo } from './brands.js';
import { flagImg, countries, countryName } from './flags.js';
import { openCropper } from './crop.js';
import { sfx } from './sfx.js';

const ROLE_BADGE = { owner: 'Owner/Developer', moderator: 'Moderator' };

let ctx = null; // { root, P, icon, esc, toast, t, confirmDialog, modal, closeLayer, go, locale, getConfig, onState, onUnread, onChess, openOnlineGame }
let cloud = { configured: false, user: null, profile: null, isModerator: false };
let online = new Set();
const ui = {
  authTab: 'signin', editing: false, query: '', players: [], viewing: null, games: [], mod: null,
  friends: null, posts: {}, unread: 0,
  chat: { list: [], partner: null, profile: null, messages: [], sending: false },
};

export function cloudState() { return cloud; }
export function unreadCount() { return ui.unread; }

export async function initCloud(deps) {
  ctx = deps;
  cloud = await ctx.P.cloud('state');
  try { online = new Set(await ctx.P.cloud('online')); } catch { /* not signed in */ }
  refreshUnread();
  ctx.P.on('cloud', ({ type, payload }) => {
    if (type === 'state') {
      const wasUser = cloud.user && cloud.user.id;
      cloud = payload;
      if ((cloud.user && cloud.user.id) !== wasUser) { ui.friends = null; ui.posts = {}; ui.chat = { list: [], partner: null, profile: null, messages: [], sending: false }; refreshUnread(); }
      ctx.onState(cloud);
      if (isShown('profile') && !ui.editing) render();
    }
    if (type === 'chess') { ctx.onChess(payload); if (isShown('profile')) loadGames(); }
    if (type === 'modqueue' && isShown('moderation')) loadQueue();
    if (type === 'presence') { online = new Set(payload); paintDots(); }
    if (type === 'message') onMessage(payload);
    if (type === 'messageRead') onMessageRead(payload);
    if (type === 'friends') onFriendsChanged();
    if (type === 'post' && isShown('profile')) loadPosts(cloud.user && cloud.user.id);
  });
  return cloud;
}

const isShown = (v) => ctx && ctx.root.isConnected && ctx.root.dataset.view === v;
const T = (s) => (ctx.t ? ctx.t(s) : s);
const locale = () => (ctx.locale ? ctx.locale() : undefined);
const me = () => (cloud.user ? cloud.user.id : null);

async function call(op, arg = {}) {
  const r = await ctx.P.cloud(op, arg);
  if (r && r.error) { ctx.toast(r.error, { error: true }); throw new Error(r.error); }
  return r;
}

// ------------------------------------------------------------ shared pieces
// "1 друг / 2 друга / 5 друзей": word forms by number for languages that need them
const PLURALS = {
  ru: { friends: ['друг', 'друга', 'друзей'], followers: ['подписчик', 'подписчика', 'подписчиков'], following: ['подписка', 'подписки', 'подписок'], posts: ['пост', 'поста', 'постов'] },
  uk: { friends: ['друг', 'друга', 'друзів'], followers: ['підписник', 'підписники', 'підписників'], following: ['підписка', 'підписки', 'підписок'], posts: ['допис', 'дописи', 'дописів'] },
  be: { friends: ['сябар', 'сябры', 'сяброў'], followers: ['падпісчык', 'падпісчыкі', 'падпісчыкаў'], following: ['падпіска', 'падпіскі', 'падпісак'], posts: ['допіс', 'допісы', 'допісаў'] },
};
function countWord(n, key) {
  const lang = String(locale() || '').slice(0, 2);
  const forms = PLURALS[lang] && PLURALS[lang][key];
  if (!forms) return T(key);
  const m10 = n % 10; const m100 = n % 100;
  return forms[m10 === 1 && m100 !== 11 ? 0 : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? 1 : 2];
}

function badge(role) {
  return ROLE_BADGE[role] ? `<span class="role-badge ${role}">${ctx.icon(role === 'owner' ? 'sparkles' : 'shield', 'sm')}${ROLE_BADGE[role]}</span>` : '';
}
function avatarHtml(p, size = 96) {
  const { esc } = ctx;
  return p && p.avatar ? `<img class="pf-avatar" src="${esc(p.avatar)}" alt="" style="width:${size}px;height:${size}px">`
    : `<div class="pf-avatar letter" style="width:${size}px;height:${size}px;font-size:${Math.round(size * 0.42)}px">${esc(((p && p.nickname) || '?')[0].toUpperCase())}</div>`;
}
/** Avatar with the Discord-style dot: green when the player is online, grey when not. */
function avatarDot(p, size = 40) {
  const d = Math.max(10, Math.round(size * 0.3));
  return `<span class="av-wrap" style="width:${size}px;height:${size}px">${avatarHtml(p, size)}${p && p.id ? `<i class="ol-dot ${online.has(p.id) ? 'on' : ''}" data-online="${ctx.esc(p.id)}" style="width:${d}px;height:${d}px;border-width:${Math.max(2, Math.round(d / 5))}px" title="${online.has(p.id) ? T('Online') : T('Offline')}"></i>` : ''}</span>`;
}
function paintDots() {
  document.querySelectorAll('[data-online]').forEach((el) => {
    const on = online.has(el.dataset.online);
    el.classList.toggle('on', on);
    el.title = on ? T('Online') : T('Offline');
  });
  if (isShown('profile') && ui.friends) { const el = ctx.root.querySelector('#friends'); if (el) { el.innerHTML = friendsHtml(); bindFriends(); } }
}
const nameLine = (p) => `${ctx.esc(p.nickname)}${p.country ? flagImg(p.country, 'flag sm') : ''}`;
function timeShort(iso) {
  const d = new Date(iso);
  const today = new Date();
  return d.toDateString() === today.toDateString()
    ? d.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString(locale(), { day: 'numeric', month: 'short' });
}
/** Escaped text with @nickname turned into links to that player's profile. */
function withMentions(text) {
  return ctx.esc(text || '').replace(/(^|[^A-Za-z0-9_.-])@([A-Za-z0-9_.-]{3,24})/g, (_, pre, nick) => `${pre}<a class="mention" data-mention="${nick}">@${nick}</a>`);
}
function bindMentions(root) {
  root.querySelectorAll('[data-mention]').forEach((a) => { a.onclick = (e) => { e.preventDefault(); openProfileByNick(a.dataset.mention); }; });
}

const linkUrl = {
  discord: (p) => (p.discord_id ? `https://discord.com/users/${encodeURIComponent(p.discord_id)}` : null),
  roblox: (p) => (p.roblox ? `https://www.roblox.com/search/users?keyword=${encodeURIComponent(p.roblox)}` : null),
  youtube: (p) => (!p.youtube ? null : /^https:\/\//.test(p.youtube) ? p.youtube : `https://www.youtube.com/@${encodeURIComponent(p.youtube.replace(/^@/, ''))}`),
  tiktok: (p) => (p.tiktok ? `https://www.tiktok.com/@${encodeURIComponent(p.tiktok.replace(/^@/, ''))}` : null),
  chesscom: (p) => (p.chesscom ? `https://www.chess.com/member/${encodeURIComponent(p.chesscom)}` : null),
};
const LINK_NAMES = { roblox: 'Roblox', youtube: 'YouTube', tiktok: 'TikTok', chesscom: 'chess.com' };
function linksHtml(p, own) {
  const { esc } = ctx;
  const chips = [];
  if (p.discord_username) chips.push(`<button class="link-chip discord" data-link="${esc(linkUrl.discord(p))}" title="Discord (verified)">${brandLogo('discord')}${esc(p.discord_username)}<span class="verified" title="Verified through a Discord login">✓</span></button>`);
  else if (own) chips.push(`<button class="link-chip add" id="linkDiscord">${brandLogo('discord')}${T('Link Discord')}</button>`);
  for (const k of ['roblox', 'youtube', 'tiktok', 'chesscom']) {
    if (p[k]) chips.push(`<button class="link-chip ${k}" data-link="${esc(linkUrl[k](p))}" title="${LINK_NAMES[k]}">${brandLogo(k)}${esc(k === 'tiktok' ? `@${p[k].replace(/^@/, '')}` : p[k])}</button>`);
  }
  return chips.length ? `<div class="pf-links">${chips.join('')}</div>` : '';
}

function relationButtons(p) {
  const { icon, esc } = ctx;
  const id = esc(p.id);
  const friend = {
    none: `<button class="btn primary" data-friend="request" data-user="${id}">${icon('plus', 'sm')}${T('Add friend')}</button>`,
    outgoing: `<button class="btn" data-friend="cancel" data-user="${id}">${icon('clock', 'sm')}${T('Request sent')}</button>`,
    incoming: `<button class="btn primary" data-friend="accept" data-user="${id}">${icon('check', 'sm')}${T('Accept friend request')}</button><button class="btn ghost" data-friend="decline" data-user="${id}">${T('Decline')}</button>`,
    friends: `<button class="btn friends-on" data-friend="remove" data-user="${id}">${icon('check', 'sm')}${T('Friends')}</button>`,
  }[p.relation || 'none'] || '';
  const follow = p.following_them
    ? `<button class="btn friends-on" data-follow="0" data-user="${id}">${icon('check', 'sm')}${T('You follow')}</button>`
    : `<button class="btn" data-follow="1" data-user="${id}">${icon('bell', 'sm')}${T('Follow')}</button>`;
  return `<div class="pf-actions">${friend}${follow}
    <button class="btn" data-chat="${id}">${icon('chat', 'sm')}${T('Message')}</button>
    <button class="btn" id="inviteChess" data-user="${id}">${icon('chess', 'sm')}${T('Invite to chess')}</button></div>`;
}

function profileCard(p, own) {
  const { esc, icon } = ctx;
  const banner = p.banner || (own && p.pendingBanner) || null;
  const pendingBanner = own && p.banner_status === 'pending';
  const pendingAvatar = own && p.avatar_status === 'pending';
  const av = own && !p.avatar && p.pendingAvatar ? { ...p, avatar: p.pendingAvatar } : p;
  const friendCount = own ? (ui.friends ? ui.friends.friends.length : null) : p.friendCount;
  const posts = ui.posts[p.id];
  const postCount = posts ? posts.filter((x) => x.status === 'approved').length : null;
  return `<div class="glass pf-card ${p.role || ''}">
    <div class="pf-banner ${banner ? '' : 'empty'}" ${banner ? `style="background-image:url('${esc(banner)}')"` : ''}>
      ${pendingBanner ? `<span class="pf-pending">${icon('clock', 'sm')}${T('Banner waiting for moderation')}</span>` : ''}
      ${own ? `<button class="btn pf-banner-btn" data-pic="banner">${icon('palette2', 'sm')}${T('Change banner')}</button>` : ''}
    </div>
    <div class="pf-head">
      <div class="pf-avatar-wrap ${pendingAvatar ? 'pending' : ''}">${avatarHtml(av, 112)}
        <i class="ol-dot big ${online.has(p.id) ? 'on' : ''}" data-online="${esc(p.id)}" title="${online.has(p.id) ? T('Online') : T('Offline')}"></i>
        ${own ? `<button class="pf-avatar-btn" data-pic="avatar" title="${T('Change avatar')}">${icon('plus', 'sm')}</button>` : ''}</div>
      <div class="pf-name"><h1>${esc(p.nickname)}</h1>${p.country ? flagImg(p.country, 'flag lg') : ''}${badge(p.role)}
        <div class="pf-stats"><span><b id="statFriends">${friendCount ?? '…'}</b> <i id="wFriends">${countWord(friendCount || 0, 'friends')}</i></span>
          <button class="pf-stat" data-follows="followers" data-user="${esc(p.id)}"><b>${p.followers ?? 0}</b> ${countWord(p.followers || 0, 'followers')}</button>
          <button class="pf-stat" data-follows="following" data-user="${esc(p.id)}"><b>${p.followingCount ?? 0}</b> ${countWord(p.followingCount || 0, 'following')}</button>
          <span><b id="statPosts">${postCount ?? '…'}</b> <i id="wPosts">${countWord(postCount || 0, 'posts')}</i></span></div></div>
      ${own ? '' : relationButtons(p)}
    </div>
    ${p.bio ? `<p class="pf-bio">${withMentions(p.bio)}</p>` : own ? `<p class="pf-bio muted">${T('No description yet.')}</p>` : ''}
    ${linksHtml(p, own)}
    ${own ? statusLines(p) : ''}
  </div>`;
}
function statusLines(p) {
  const { esc, icon } = ctx;
  const out = [];
  if (p.avatar_status === 'pending') out.push(`<div class="pf-note">${icon('clock', 'sm')}${T('Your new avatar is waiting for a moderator. Others see it after approval.')}</div>`);
  if (p.banner_status === 'pending') out.push(`<div class="pf-note">${icon('clock', 'sm')}${T('Your new banner is waiting for a moderator. Others see it after approval.')}</div>`);
  if (p.bio_status === 'pending' && p.pending_bio) out.push(`<div class="pf-note">${icon('clock', 'sm')}<span>${T('Your new description is waiting for a moderator:')} <i>${esc(p.pending_bio)}</i></span></div>`);
  if (p.bio_status === 'rejected') out.push(`<div class="pf-note bad">${icon('x', 'sm')}${T('Description rejected')}${p.bio_reject_reason ? `: ${esc(p.bio_reject_reason)}` : ''}</div>`);
  if (p.avatar_status === 'rejected') out.push(`<div class="pf-note bad">${icon('x', 'sm')}${T('Avatar rejected')}${p.avatar_reject_reason ? `: ${esc(p.avatar_reject_reason)}` : ''}</div>`);
  if (p.banner_status === 'rejected') out.push(`<div class="pf-note bad">${icon('x', 'sm')}${T('Banner rejected')}${p.banner_reject_reason ? `: ${esc(p.banner_reject_reason)}` : ''}</div>`);
  return out.join('');
}

// ------------------------------------------------------------ Profile view
export function renderProfile(root) {
  ctx.root = root;
  root.dataset.view = 'profile';
  render();
  if (cloud.user) {
    loadGames(); loadFriends();
    loadPosts(ui.viewing ? ui.viewing.id : me());
    if (!ui.players.length) searchPlayers('');
  }
}

function render() {
  const { root, esc, icon } = ctx;
  if (!cloud.configured) { root.innerHTML = setupHtml(); bindSetup(); return; }
  if (!cloud.user) { root.innerHTML = authHtml(); bindAuth(); return; }
  const p = cloud.profile;
  if (!p) { root.innerHTML = `<div class="glass empty">${icon('info')}<div>${T('Your account has no profile yet.')}</div><button class="btn" id="signOut">${T('Sign out')}</button></div>`; root.querySelector('#signOut').onclick = () => call('signOut'); return; }
  const viewing = ui.viewing;
  if (viewing) {
    root.innerHTML = `<button class="btn ghost back-btn" id="backToMe">${icon('left', 'sm')}${T('Back to my profile')}</button>
      ${profileCard(viewing, false)}${postsBox(viewing, false)}`;
  } else {
    root.innerHTML = `
      ${ui.editing ? editHtml(p) : profileCard(p, true)}
      ${ui.editing ? '' : `<div class="pf-toolbar"><button class="btn" id="editProfile">${icon('sliders', 'sm')}${T('Edit profile')}</button>
        ${p.discord_username ? `<button class="btn ghost" id="unlinkDiscord">${T('Unlink Discord')}</button>` : ''}
        <span style="flex:1"></span>
        <button class="btn ghost" id="signOut">${icon('logout', 'sm')}${T('Sign out')}</button></div>`}
      ${ui.editing ? '' : postsBox(p, true)}
      <div class="pf-cols">
        <div class="glass pf-box"><h3>${icon('user')}${T('Friends')}</h3><div id="friends">${friendsHtml()}</div></div>
        <div class="glass pf-box"><h3>${icon('chess')}${T('Chess with friends')}</h3><div id="games">${gamesHtml()}</div></div>
      </div>
      <div class="glass pf-box"><h3>${icon('search')}${T('Players')}</h3>
        <label class="pf-search">${icon('search', 'sm')}<input id="playerQ" placeholder="${T('Find a player by nickname…')}" value="${esc(ui.query)}" autocomplete="off" spellcheck="false"></label>
        <div class="pf-players" id="players">${playersHtml()}</div></div>`;
  }
  bindProfile();
}

function editHtml(p) {
  const { esc, icon } = ctx;
  const f = (id, label, val, ph, max, logo) => `<label class="pf-field"><span>${logo ? brandLogo(logo, 14) : ''}${label}</span><input id="${id}" value="${esc(val || '')}" placeholder="${esc(ph)}" maxlength="${max}" spellcheck="false"></label>`;
  return `<div class="glass pf-card pf-edit">
    <h3>${icon('sliders')}${T('Edit profile')}</h3>
    <div class="pf-edit-row">
      ${f('fNick', T('Nickname'), p.nickname, 'PurpleDev', 24)}
      <div class="pf-field"><span>${T('Flag next to your nickname')}</span>
        <button type="button" class="country-btn" id="fCountryBtn" data-code="${esc(p.country || '')}">${countryLabel(p.country)}</button></div>
    </div>
    <label class="pf-field"><span>${T('Description')}</span><textarea id="fBio" maxlength="300" rows="3" placeholder="${T('A few words about you')}">${esc(p.pending_bio || p.bio || '')}</textarea></label>
    <div class="pf-note">${icon('shield', 'sm')}${T('A new description appears on your profile after a moderator approves it.')}</div>
    <div class="pf-edit-grid">
      ${f('fRoblox', 'Roblox', p.roblox, T('Roblox username'), 40, 'roblox')}
      ${f('fYoutube', 'YouTube', p.youtube, '@channel', 100, 'youtube')}
      ${f('fTiktok', 'TikTok', p.tiktok, '@username', 40, 'tiktok')}
      ${f('fChess', 'chess.com', p.chesscom, T('chess.com username'), 40, 'chesscom')}
    </div>
    <div class="pf-note">${icon('info', 'sm')}${T('Discord is linked with a real Discord login (shows a ✓). Roblox, YouTube, TikTok and chess.com are shown as you type them.')}</div>
    <div class="pf-toolbar"><button class="btn primary" id="saveProfile">${icon('check', 'sm')}${T('Save')}</button><button class="btn" id="cancelEdit">${T('Cancel')}</button>
      <span style="flex:1"></span>
      ${p.avatar || p.pendingAvatar ? `<button class="btn ghost" data-rmpic="avatar">${T('Remove avatar')}</button>` : ''}
      ${p.banner || p.pendingBanner ? `<button class="btn ghost" data-rmpic="banner">${T('Remove banner')}</button>` : ''}</div>
  </div>`;
}
function countryLabel(code) {
  return code ? `${flagImg(code)}<span>${ctx.esc(countryName(code, locale()))}</span>` : `<span class="muted">${T('No flag')}</span>`;
}
function chooseCountry(current) {
  return new Promise((resolve) => {
    const { icon, esc } = ctx;
    const list = countries(locale());
    const rows = (q) => {
      const ql = q.toLowerCase();
      return list.filter((c) => !ql || c.name.toLowerCase().includes(ql) || c.code.toLowerCase() === ql)
        .map((c) => `<button class="country-row ${c.code === current ? 'on' : ''}" data-cc="${c.code}">${flagImg(c.code)}<span>${esc(c.name)}</span></button>`).join('');
    };
    const s = ctx.modal(`<h2>${icon('globe')}<span>${T('Choose your flag')}</span></h2>
      <label class="pf-search">${icon('search', 'sm')}<input id="ccQ" placeholder="${T('Search countries…')}" autocomplete="off" spellcheck="false"></label>
      <div class="country-list"><button class="country-row" data-cc="">${T('No flag')}</button><div id="ccRows">${rows('')}</div></div>
      <div class="foot"><button class="btn ghost" data-cc-cancel>${T('Cancel')}</button></div>`);
    const q = s.querySelector('#ccQ');
    q.focus();
    q.oninput = () => { s.querySelector('#ccRows').innerHTML = rows(q.value.trim()); };
    s.addEventListener('click', (e) => {
      const b = e.target.closest('[data-cc]');
      if (b) { ctx.closeLayer(); resolve(b.dataset.cc); return; }
      if (e.target.closest('[data-cc-cancel]') || e.target === s) { ctx.closeLayer(); resolve(null); }
    });
  });
}

// ------------------------------------------------------------ friends
function friendsHtml() {
  const { esc, icon } = ctx;
  if (!ui.friends) return `<div class="pf-empty"><span class="spinner"></span>${T('Loading…')}</div>`;
  const { friends, incoming, outgoing } = ui.friends;
  const row = (p, btns) => `<div class="pf-friend" data-player="${esc(p.id)}">${avatarDot(p, 36)}<div class="info"><b>${nameLine(p)}</b><span>${online.has(p.id) ? `<em class="on">${T('Online')}</em>` : T('Offline')}</span></div>${btns}</div>`;
  const sorted = [...friends].sort((a, b) => (online.has(b.id) - online.has(a.id)) || a.nickname.localeCompare(b.nickname));
  return `${incoming.length ? `<div class="pf-sub">${T('Friend requests')} <span class="count hot">${incoming.length}</span></div>
      ${incoming.map((p) => row(p, `<button class="btn primary" data-friend="accept" data-user="${esc(p.id)}">${T('Accept')}</button><button class="btn ghost" data-friend="decline" data-user="${esc(p.id)}">${T('Decline')}</button>`)).join('')}` : ''}
    ${sorted.length ? `${incoming.length ? `<div class="pf-sub">${T('Friends')} · ${sorted.length}</div>` : ''}
      ${sorted.map((p) => row(p, `<button class="btn ghost icon-btn" data-chat="${esc(p.id)}" title="${T('Message')}">${icon('chat', 'sm')}</button>`)).join('')}`
    : `<div class="pf-empty">${T('No friends yet. Find players below and add them.')}</div>`}
    ${outgoing.length ? `<div class="pf-sub">${T('Sent requests')}</div>
      ${outgoing.map((p) => row(p, `<button class="btn ghost" data-friend="cancel" data-user="${esc(p.id)}">${T('Cancel')}</button>`)).join('')}` : ''}`;
}
async function loadFriends() {
  try { ui.friends = await call('friends'); } catch { return; }
  if (!isShown('profile')) return;
  const el = ctx.root.querySelector('#friends');
  if (el) { el.innerHTML = friendsHtml(); bindFriends(); }
  const stat = !ui.viewing && ctx.root.querySelector('#statFriends');
  if (stat) { stat.textContent = String(ui.friends.friends.length); const w = ctx.root.querySelector('#wFriends'); if (w) w.textContent = countWord(ui.friends.friends.length, 'friends'); }
}
async function onFriendsChanged() {
  if (!cloud.user) return;
  if (ui.viewing) { try { const p = await call('profile', { id: ui.viewing.id }); if (p && ui.viewing && p.id === ui.viewing.id) { ui.viewing = p; if (isShown('profile')) render(); } } catch { /* offline */ } }
  loadFriends();
}
async function friendAction(userId, action) {
  if (action === 'remove' && !await ctx.confirmDialog(T('Remove from friends?'), T('You can add each other again later.'), T('Remove'))) return;
  const op = action === 'decline' || action === 'cancel' ? 'remove' : action;
  try { await call('friendAction', { userId, action: op }); } catch { return; }
  ctx.toast({ request: T('Friend request sent'), accept: T('You are friends now'), decline: T('Request declined'), cancel: T('Request cancelled'), remove: T('Removed from friends') }[action]);
  onFriendsChanged();
}
function bindFriends() {
  const r = ctx.root;
  r.querySelectorAll('#friends [data-player]').forEach((row) => {
    row.onclick = (e) => { if (!e.target.closest('button')) openProfile(row.dataset.player); };
  });
  bindActions(r.querySelector('#friends'));
}
function bindActions(scope) {
  if (!scope) return;
  scope.querySelectorAll('[data-friend]').forEach((b) => { b.onclick = (e) => { e.stopPropagation(); friendAction(b.dataset.user, b.dataset.friend); }; });
  scope.querySelectorAll('[data-chat]').forEach((b) => { b.onclick = (e) => { e.stopPropagation(); openChat(b.dataset.chat); }; });
  scope.querySelectorAll('[data-follow]').forEach((b) => {
    b.onclick = async (e) => {
      e.stopPropagation();
      const on = b.dataset.follow === '1';
      try {
        const res = await call('follow', { userId: b.dataset.user, on });
        if (ui.viewing && ui.viewing.id === b.dataset.user) { Object.assign(ui.viewing, res); render(); }
        ctx.toast(on ? T('You follow this player now') : T('You unfollowed this player'));
      } catch { /* toast */ }
    };
  });
}
async function showFollowList(userId, kind) {
  let list;
  try { list = await call('followList', { userId, kind }); } catch { return; }
  const { esc, icon } = ctx;
  const s = ctx.modal(`<h2>${icon(kind === 'followers' ? 'user' : 'bell')}<span>${T(kind === 'followers' ? 'Followers' : 'Following')}</span></h2>
    <div class="follow-list">${list.length ? list.map((p) => `<button class="pf-friend" data-fl="${esc(p.id)}">${avatarDot(p, 36)}<div class="info"><b>${nameLine(p)}</b>${badge(p.role)}</div></button>`).join('')
      : `<div class="pf-empty">${T(kind === 'followers' ? 'No followers yet.' : 'Not following anyone yet.')}</div>`}</div>
    <div class="foot"><button class="btn" data-fl-close>${T('Close')}</button></div>`);
  s.addEventListener('click', (e) => {
    const b = e.target.closest('[data-fl]');
    if (b) { ctx.closeLayer(); openProfile(b.dataset.fl); return; }
    if (e.target.closest('[data-fl-close]') || e.target === s) ctx.closeLayer();
  });
}

// ------------------------------------------------------------ posts
function postsBox(p, own) {
  const { icon } = ctx;
  const posts = ui.posts[p.id];
  const visible = posts ? posts.filter((x) => own || x.status === 'approved') : null;
  return `<div class="glass pf-box pf-posts"><h3>${icon('grid')}${T('Posts')}
      ${own ? `<button class="btn primary pf-newpost" id="newPost">${icon('plus', 'sm')}${T('New post')}</button>` : ''}</h3>
    ${!visible ? `<div class="pf-empty"><span class="spinner"></span>${T('Loading…')}</div>`
      : visible.length ? `<div class="post-grid">${visible.map(postTile).join('')}</div>`
        : `<div class="pf-empty">${own ? T('No posts yet. Share a picture with a caption, it appears after a moderator approves it.') : T('No posts yet.')}</div>`}
  </div>`;
}
function postTile(x) {
  const { esc, icon } = ctx;
  return `<button class="post-tile ${x.status}" data-post="${esc(x.id)}">${x.image ? `<img src="${esc(x.image)}" alt="" loading="lazy">` : ''}
    ${x.status === 'pending' ? `<span class="post-flag">${icon('clock', 'sm')}${T('Waiting for moderation')}</span>` : x.status === 'rejected' ? `<span class="post-flag bad">${icon('x', 'sm')}${T('Rejected')}</span>` : ''}</button>`;
}
async function loadPosts(userId) {
  if (!userId) return;
  try { ui.posts[userId] = await call('posts', { userId }); } catch { return; }
  if (!isShown('profile') || ui.editing) return;
  const shownId = ui.viewing ? ui.viewing.id : me();
  if (shownId !== userId) return;
  const box = ctx.root.querySelector('.pf-posts');
  if (!box) { render(); return; }
  const owner = ui.viewing || { ...cloud.profile, id: me() };
  box.outerHTML = postsBox(owner, !ui.viewing);
  const stat = ctx.root.querySelector('#statPosts');
  if (stat) { const n = ui.posts[userId].filter((x) => x.status === 'approved').length; stat.textContent = String(n); const w = ctx.root.querySelector('#wPosts'); if (w) w.textContent = countWord(n, 'posts'); }
  bindPosts();
}
function openPost(post, author) {
  const { esc, icon } = ctx;
  const canDelete = post.author === me() || cloud.isModerator;
  const s = ctx.modal(`<div class="post-view">
      <div class="post-img">${post.image ? `<img src="${esc(post.image)}" alt="">` : ''}</div>
      <div class="post-side">
        <div class="post-author" data-player="${esc(author.id)}">${avatarDot(author, 38)}<b>${nameLine(author)}</b>${badge(author.role)}</div>
        <div class="post-caption">${post.caption ? withMentions(post.caption) : `<span class="muted">${T('No caption')}</span>`}</div>
        ${post.status === 'pending' ? `<div class="pf-note">${icon('clock', 'sm')}${T('Waiting for moderation. Others see this post after approval.')}</div>` : ''}
        ${post.status === 'rejected' ? `<div class="pf-note bad">${icon('x', 'sm')}${T('Rejected')}${post.reject_reason ? `: ${esc(post.reject_reason)}` : ''}</div>` : ''}
        <div class="post-date">${new Date(post.approved_at || post.created_at).toLocaleString(locale(), { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</div>
        <div class="foot">${canDelete ? `<button class="btn danger" id="delPost">${icon('trash', 'sm')}${T('Delete')}</button>` : ''}<button class="btn" id="closePost">${T('Close')}</button></div>
      </div></div>`);
  s.querySelector('.modal').classList.add('wide', 'post-modal');
  bindMentions(s);
  s.querySelector('#closePost').onclick = () => ctx.closeLayer();
  s.addEventListener('click', (e) => { if (e.target === s) ctx.closeLayer(); });
  s.querySelector('.post-author').onclick = () => { ctx.closeLayer(); openProfile(author.id); };
  const del = s.querySelector('#delPost');
  if (del) {
    del.onclick = async () => {
      ctx.closeLayer();
      if (!await ctx.confirmDialog(T('Delete this post?'), T('The picture and caption are removed for everyone.'), T('Delete'))) return;
      try { await call('deletePost', { id: post.id }); ctx.toast(T('Post deleted')); loadPosts(post.author); } catch { /* toast */ }
    };
  }
}
async function newPost() {
  let pick;
  try { pick = await call('pickPicture', { kind: 'post' }); } catch { return; }
  if (!pick || pick.canceled) return;
  const res = await openCropper({
    pick, modal: ctx.modal, closeLayer: ctx.closeLayer, title: T('New post'),
    labels: { zoom: T('Zoom'), hint: T('Drag the picture to move it, scroll to zoom'), cancel: T('Cancel'), ok: T('Send to moderation') },
    extraHtml: `<label class="pf-field post-caption-field"><span>${T('Caption')}</span>
      <textarea id="postCaption" maxlength="500" rows="3" placeholder="${T('Write a caption… Tag players with @nickname')}"></textarea>
      <div class="mention-pop" id="mentionPop" hidden></div></label>`,
    onMount: (s) => mentionHelper(s.querySelector('#postCaption'), s.querySelector('#mentionPop')),
    collect: (s) => ({ caption: s.querySelector('#postCaption').value }),
  });
  if (!res) return;
  try {
    await call('createPost', { token: pick.token, crop: res.crop, caption: res.extra.caption });
    ctx.toast(T('Sent to moderation. Others will see it after approval.'));
    loadPosts(me());
  } catch { /* toast */ }
}
/** Suggest nicknames while typing @… in a caption. */
function mentionHelper(ta, pop) {
  let timer = null;
  const word = () => { const m = ta.value.slice(0, ta.selectionStart).match(/@([A-Za-z0-9_.-]{1,24})$/); return m ? m[1] : null; };
  ta.addEventListener('input', () => {
    clearTimeout(timer);
    const w = word();
    if (!w) { pop.hidden = true; return; }
    timer = setTimeout(async () => {
      let list = [];
      try { list = await call('search', { q: w }); } catch { return; }
      list = list.filter((p) => p.id !== me()).slice(0, 6);
      if (!list.length || word() !== w) { pop.hidden = true; return; }
      pop.innerHTML = list.map((p) => `<button type="button" data-nick="${ctx.esc(p.nickname)}">${avatarHtml(p, 24)}<b>${nameLine(p)}</b></button>`).join('');
      pop.hidden = false;
      pop.querySelectorAll('[data-nick]').forEach((b) => {
        b.onmousedown = (e) => {
          e.preventDefault();
          const before = ta.value.slice(0, ta.selectionStart).replace(/@([A-Za-z0-9_.-]{1,24})$/, `@${b.dataset.nick} `);
          ta.value = before + ta.value.slice(ta.selectionStart);
          ta.selectionStart = ta.selectionEnd = before.length;
          pop.hidden = true; ta.focus();
        };
      });
    }, 250);
  });
  ta.addEventListener('blur', () => setTimeout(() => { pop.hidden = true; }, 150));
}
async function changePicture(kind) {
  let pick;
  try { pick = await call('pickPicture', { kind }); } catch { return; }
  if (!pick || pick.canceled) return;
  const res = await openCropper({
    pick, modal: ctx.modal, closeLayer: ctx.closeLayer, title: T(kind === 'avatar' ? 'Change avatar' : 'Change banner'),
    labels: { zoom: T('Zoom'), hint: T('Drag the picture to move it, scroll to zoom'), cancel: T('Cancel'), ok: T('Send to moderation') },
  });
  if (!res) return;
  try { await call('submitPicture', { token: pick.token, crop: res.crop }); ctx.toast(T('Sent to moderation. Others will see it after approval.')); } catch { /* toast */ }
}

// ------------------------------------------------------------ chess & players
function gameLabel(g) {
  const my = me();
  const opp = g.white === my ? g.blackProfile : g.whiteProfile;
  return { opp, myColor: g.white === my ? 'white' : 'black', incoming: g.status === 'invited' && g.inviter !== my };
}
function gamesHtml() {
  const { esc, icon } = ctx;
  if (!ui.games.length) return `<div class="pf-empty">${T('No games yet. Find a player and invite them to chess.')}</div>`;
  return ui.games.map((g) => {
    const { opp, myColor, incoming } = gameLabel(g);
    const name = opp ? esc(opp.nickname) : '?';
    const st = g.status === 'invited' ? (incoming ? T('invites you') : T('invitation sent')) : g.status === 'active' ? T('in progress') : esc(g.result || T('finished'));
    return `<div class="pf-game ${g.status}">${avatarDot(opp, 34)}<div class="info"><b>${name}</b><span>${T(myColor === 'white' ? 'You play White' : 'You play Black')} · ${st}</span></div>
      ${incoming ? `<button class="btn primary" data-game-accept="${g.id}">${T('Accept')}</button><button class="btn ghost" data-game-decline="${g.id}">${T('Decline')}</button>`
        : g.status === 'invited' ? `<button class="btn ghost" data-game-cancel="${g.id}">${T('Cancel')}</button>`
          : g.status === 'active' ? `<button class="btn primary" data-game-open="${g.id}">${icon('play', 'sm')}${T('Play')}</button>`
            : `<button class="btn ghost" data-game-open="${g.id}">${T('View')}</button>`}</div>`;
  }).join('');
}
function playersHtml() {
  const { esc } = ctx;
  const list = ui.players.filter((p) => !cloud.user || p.id !== me());
  if (!list.length) return `<div class="pf-empty">${ui.query ? T('Nobody with that nickname.') : T('No other players yet.')}</div>`;
  return list.map((p) => `<button class="pf-player" data-player="${esc(p.id)}">${avatarDot(p, 40)}<span class="nm"><b>${nameLine(p)}</b>${badge(p.role)}</span></button>`).join('');
}

async function loadGames() {
  try { ui.games = await call('games'); } catch { return; }
  const el = ctx.root.querySelector('#games');
  if (el) { el.innerHTML = gamesHtml(); bindGames(); }
}
export function gamesCache() { return ui.games; }

let searchTimer = null;
async function searchPlayers(q) {
  ui.query = q;
  try { ui.players = await call('search', { q }); } catch { return; }
  const el = ctx.root.querySelector('#players');
  if (el) { el.innerHTML = playersHtml(); bindPlayers(); }
}

async function openProfile(id) {
  if (id === me()) { ui.viewing = null; } else {
    let p;
    try { p = await call('profile', { id }); } catch { return; }
    if (!p) return;
    ui.viewing = p;
  }
  if (isShown('profile')) { render(); ctx.root.scrollTop = 0; loadPosts(ui.viewing ? ui.viewing.id : me()); } else ctx.go('profile');
}
async function openProfileByNick(nick) {
  ctx.closeLayer();
  let p;
  try { p = await call('profileByNick', { nickname: nick }); } catch { return; }
  if (!p) { ctx.toast(T('Nobody with that nickname.'), { error: true }); return; }
  openProfile(p.id);
}

const p0 = () => cloud.profile || {};
function bindProfile() {
  const r = ctx.root;
  const on = (sel, fn) => { const el = r.querySelector(sel); if (el) el.onclick = fn; };
  on('#signOut', () => call('signOut'));
  on('#editProfile', () => { ui.editing = true; render(); });
  on('#cancelEdit', () => { ui.editing = false; render(); });
  on('#fCountryBtn', async () => {
    const btn = r.querySelector('#fCountryBtn');
    const code = await chooseCountry(btn.dataset.code);
    if (code == null) return;
    btn.dataset.code = code;
    btn.innerHTML = countryLabel(code);
  });
  on('#saveProfile', async () => {
    const v = (id) => r.querySelector(id).value;
    const bioChanged = v('#fBio').trim() !== String(p0().pending_bio || p0().bio || '').trim() && v('#fBio').trim() !== '';
    try {
      await call('updateProfile', { profile: { nickname: v('#fNick'), bio: v('#fBio'), roblox: v('#fRoblox'), youtube: v('#fYoutube'), tiktok: v('#fTiktok'), chesscom: v('#fChess'), country: r.querySelector('#fCountryBtn').dataset.code || null } });
      ui.editing = false; ctx.toast(bioChanged ? T('Profile saved. The new description is sent to moderation.') : T('Profile saved')); render();
    } catch { /* toast shown */ }
  });
  on('#linkDiscord', async () => { ctx.toast(T('Discord login opened in your browser…')); try { await call('linkDiscord'); ctx.toast(T('Discord linked')); } catch { /* toast */ } });
  on('#unlinkDiscord', async () => { if (await ctx.confirmDialog(T('Unlink Discord?'), T('Your Discord account will no longer be shown on your profile.'), T('Unlink'))) call('unlinkDiscord'); });
  on('#backToMe', () => { ui.viewing = null; render(); loadPosts(me()); });
  on('#inviteChess', (e) => invite(e.currentTarget.dataset.user));
  r.querySelectorAll('[data-pic]').forEach((b) => { b.onclick = () => changePicture(b.dataset.pic); });
  r.querySelectorAll('[data-rmpic]').forEach((b) => { b.onclick = () => call('removePicture', { kind: b.dataset.rmpic }).then(render); });
  r.querySelectorAll('[data-link]').forEach((b) => { b.onclick = () => ctx.P.openLink(b.dataset.link); });
  bindPosts();
  bindMentions(r);
  const q = r.querySelector('#playerQ');
  if (q) q.oninput = () => { clearTimeout(searchTimer); searchTimer = setTimeout(() => searchPlayers(q.value.trim()), 300); };
  bindActions(r.querySelector('.pf-card .pf-actions'));
  r.querySelectorAll('[data-follows]').forEach((b) => { b.onclick = () => showFollowList(b.dataset.user, b.dataset.follows); });
  bindGames();
  bindPlayers();
  bindFriends();
}
function bindPosts() {
  const r = ctx.root;
  const nb = r.querySelector('#newPost');
  if (nb) nb.onclick = newPost;
  r.querySelectorAll('[data-post]').forEach((b) => {
    b.onclick = () => {
      const owner = ui.viewing || { ...cloud.profile, id: me() };
      const post = (ui.posts[owner.id] || []).find((x) => x.id === b.dataset.post);
      if (post) openPost(post, owner);
    };
  });
}
function bindPlayers() {
  ctx.root.querySelectorAll('#players [data-player]').forEach((b) => { b.onclick = () => openProfile(b.dataset.player); });
}
function bindGames() {
  const r = ctx.root;
  r.querySelectorAll('[data-game-accept]').forEach((b) => { b.onclick = async () => { const g = await call('updateGame', { id: b.dataset.gameAccept, patch: { status: 'active' } }); await loadGames(); openGame(g.id); }; });
  r.querySelectorAll('[data-game-decline]').forEach((b) => { b.onclick = () => call('updateGame', { id: b.dataset.gameDecline, patch: { status: 'declined' } }).then(loadGames); });
  r.querySelectorAll('[data-game-cancel]').forEach((b) => { b.onclick = () => call('updateGame', { id: b.dataset.gameCancel, patch: { status: 'cancelled' } }).then(loadGames); });
  r.querySelectorAll('[data-game-open]').forEach((b) => { b.onclick = () => openGame(b.dataset.gameOpen); });
}
function openGame(id) {
  const g = ui.games.find((x) => x.id === id);
  if (g) ctx.openOnlineGame(g, me());
}

async function invite(userId) {
  const color = await chooseColor();
  if (!color) return;
  await call('invite', { opponentId: userId, color });
  ctx.toast(T('Invitation sent'));
  ui.viewing = null;
  render();
}
function chooseColor() {
  return new Promise((resolve) => {
    const { icon } = ctx;
    const s = ctx.modal(`<h2>${icon('chess')}<span>${T('Invite to chess')}</span></h2><p>${T('Which side do you want to play?')}</p>
      <div class="pf-colors"><button class="btn" data-c="white">♔ ${T('White')}</button><button class="btn primary" data-c="random">${T('Random')}</button><button class="btn" data-c="black">♚ ${T('Black')}</button></div>
      <div class="foot"><button class="btn ghost" data-c="">${T('Cancel')}</button></div>`);
    s.addEventListener('click', (e) => {
      const b = e.target.closest('[data-c]');
      if (b || e.target === s) { ctx.closeLayer(); resolve(b ? b.dataset.c || null : null); }
    });
  });
}

// ------------------------------------------------------------ Messages view
export function openChat(userId) {
  ui.chat.partner = userId;
  ui.chat.messages = [];
  ui.chat.profile = null;
  if (isShown('messages')) renderChatPane(); else ctx.go('messages');
}

export function renderMessages(root) {
  ctx.root = root;
  root.dataset.view = 'messages';
  const { icon } = ctx;
  if (!cloud.user) { root.innerHTML = `<div class="glass empty">${icon('chat')}<div>${T('Sign in on the Profile page to send messages.')}</div></div>`; return; }
  root.innerHTML = `<div class="chat">
    <div class="glass chat-list"><div class="chat-list-head"><h3>${icon('chat')}${T('Messages')}</h3></div><div id="chatList"><div class="pf-empty"><span class="spinner"></span>${T('Loading…')}</div></div></div>
    <div class="glass chat-pane" id="chatPane"></div>
  </div>`;
  loadConversations();
  renderChatPane();
}

async function loadConversations() {
  try { ui.chat.list = await call('conversations'); } catch { return; }
  if (!ui.friends) { try { ui.friends = await call('friends'); } catch { /* offline */ } }
  paintChatList();
}
function paintChatList() {
  const el = isShown('messages') && ctx.root.querySelector('#chatList');
  if (!el) return;
  const { esc } = ctx;
  const talked = new Set(ui.chat.list.map((c) => c.partner));
  const friendsNoChat = ((ui.friends && ui.friends.friends) || []).filter((f) => !talked.has(f.id));
  el.innerHTML = `${ui.chat.list.map((c) => `<button class="chat-item ${c.partner === ui.chat.partner ? 'on' : ''}" data-open-chat="${esc(c.partner)}">
      ${avatarDot(c.profile, 42)}<span class="ci-text"><b>${nameLine(c.profile)}</b><span>${c.last.sender === me() ? `${T('You')}: ` : ''}${esc(c.last.body.slice(0, 60))}</span></span>
      <span class="ci-meta"><time>${timeShort(c.last.created_at)}</time>${c.unread ? `<span class="count hot">${c.unread}</span>` : ''}</span></button>`).join('')}
    ${friendsNoChat.length ? `<div class="pf-sub">${T('Friends')}</div>${friendsNoChat.map((f) => `<button class="chat-item ${f.id === ui.chat.partner ? 'on' : ''}" data-open-chat="${esc(f.id)}">${avatarDot(f, 42)}<span class="ci-text"><b>${nameLine(f)}</b><span>${T('Start a conversation')}</span></span></button>`).join('')}` : ''}
    ${!ui.chat.list.length && !friendsNoChat.length ? `<div class="pf-empty">${T('No conversations yet. Open a player\'s profile and press Message.')}</div>` : ''}`;
  el.querySelectorAll('[data-open-chat]').forEach((b) => { b.onclick = () => { ui.chat.partner = b.dataset.openChat; ui.chat.messages = []; ui.chat.profile = null; paintChatList(); renderChatPane(); }; });
}

async function renderChatPane() {
  const pane = isShown('messages') && ctx.root.querySelector('#chatPane');
  if (!pane) return;
  const { icon, esc } = ctx;
  const partner = ui.chat.partner;
  if (!partner) { pane.innerHTML = `<div class="chat-empty">${icon('chat')}<div>${T('Choose a conversation')}</div></div>`; return; }
  if (!ui.chat.profile || ui.chat.profile.id !== partner) {
    pane.innerHTML = `<div class="chat-empty"><span class="spinner"></span></div>`;
    try {
      const [p, msgs] = await Promise.all([call('profile', { id: partner }), call('thread', { userId: partner })]);
      if (ui.chat.partner !== partner) return;
      ui.chat.profile = p; ui.chat.messages = msgs;
    } catch { return; }
  }
  const p = ui.chat.profile;
  if (!p) { pane.innerHTML = `<div class="chat-empty">${T('This player no longer exists.')}</div>`; return; }
  pane.innerHTML = `<div class="chat-head" data-player="${esc(p.id)}">${avatarDot(p, 38)}<div class="info"><b>${nameLine(p)}</b>${badge(p.role)}
      <span class="chat-status" data-status="${esc(p.id)}">${online.has(p.id) ? T('Online') : T('Offline')}</span></div></div>
    <div class="chat-msgs" id="chatMsgs">${messagesHtml()}</div>
    <div class="chat-input"><textarea id="chatText" rows="1" maxlength="2000" placeholder="${T('Write a message…')}"></textarea>
      <button class="btn primary icon-btn" id="chatSend" title="${T('Send')}">${icon('send', 'sm')}</button></div>`;
  pane.querySelector('.chat-head').onclick = () => openProfile(p.id);
  const box = pane.querySelector('#chatMsgs');
  box.scrollTop = box.scrollHeight;
  const ta = pane.querySelector('#chatText');
  const grow = () => { ta.style.height = 'auto'; ta.style.height = `${Math.min(140, ta.scrollHeight)}px`; };
  ta.oninput = grow;
  ta.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } };
  pane.querySelector('#chatSend').onclick = send;
  ta.focus();
  async function send() {
    const body = ta.value.trim();
    if (!body || ui.chat.sending) return;
    ui.chat.sending = true;
    try {
      const m = await call('sendMessage', { userId: partner, body });
      ta.value = ''; grow();
      addMessage(m);
    } catch { /* toast */ } finally { ui.chat.sending = false; ta.focus(); }
  }
  markRead(partner);
}
function messagesHtml() {
  const { esc } = ctx;
  if (!ui.chat.messages.length) return `<div class="chat-empty small">${T('No messages yet. Say hi!')}</div>`;
  let lastDay = '';
  return ui.chat.messages.map((m) => {
    const day = new Date(m.created_at).toDateString();
    const sep = day !== lastDay ? `<div class="chat-day">${new Date(m.created_at).toLocaleDateString(locale(), { day: 'numeric', month: 'long' })}</div>` : '';
    lastDay = day;
    const mine = m.sender === me();
    return `${sep}<div class="msg ${mine ? 'mine' : ''}" data-msg="${m.id}"><div class="bubble">${withMentions(m.body)}<span class="msg-meta">${new Date(m.created_at).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })}${mine ? `<i class="ticks ${m.read_at ? 'read' : ''}" title="${m.read_at ? T('Read') : T('Sent')}">${m.read_at ? '✓✓' : '✓'}</i>` : ''}</span></div></div>`;
  }).join('');
}
function addMessage(m) {
  if (ui.chat.messages.some((x) => x.id === m.id)) return;
  ui.chat.messages.push(m);
  const box = isShown('messages') && ctx.root.querySelector('#chatMsgs');
  if (box) {
    const near = box.scrollHeight - box.scrollTop - box.clientHeight < 120;
    box.innerHTML = messagesHtml();
    bindMentions(box);
    if (near || m.sender === me()) box.scrollTop = box.scrollHeight;
  }
}
async function markRead(partner) {
  try { ui.unread = await call('markRead', { userId: partner }); } catch { return; }
  ctx.onUnread(ui.unread);
  const c = ui.chat.list.find((x) => x.partner === partner);
  if (c && c.unread) { c.unread = 0; paintChatList(); }
}
async function refreshUnread() {
  if (!cloud.user) { ui.unread = 0; if (ctx.onUnread) ctx.onUnread(0); return; }
  try { ui.unread = await ctx.P.cloud('unread'); } catch { return; }
  if (typeof ui.unread !== 'number') ui.unread = 0;
  ctx.onUnread(ui.unread);
}
function onMessage({ message: m, incoming }) {
  if (!m) return;
  const partner = incoming ? m.sender : m.recipient;
  const looking = isShown('messages') && ui.chat.partner === partner && document.hasFocus();
  if (incoming && !looking && (ctx.getConfig() || {}).msgSound !== false) sfx.message();
  if (isShown('messages') && ui.chat.partner === partner) { addMessage(m); if (incoming) markRead(partner); }
  if (isShown('messages')) loadConversations();
  if (incoming && !(isShown('messages') && ui.chat.partner === partner)) refreshUnread();
}
function onMessageRead({ message: m }) {
  if (!m) return;
  const x = ui.chat.messages.find((y) => y.id === m.id);
  if (!x) return;
  x.read_at = m.read_at;
  const el = isShown('messages') && ctx.root.querySelector(`[data-msg="${m.id}"] .ticks`);
  if (el) { el.classList.toggle('read', !!m.read_at); el.textContent = m.read_at ? '✓✓' : '✓'; el.title = m.read_at ? T('Read') : T('Sent'); }
}

// ------------------------------------------------------------ sign in / sign up / setup
function authHtml() {
  const { icon } = ctx;
  const up = ui.authTab === 'signup';
  return `<div class="glass pf-auth">
    <div class="pf-auth-hero">${icon('globe')}<h2>PurpleOS Online</h2><p>${T('Your profile, avatar and banner, linked accounts and chess with friends.')}</p></div>
    <div class="seg pf-tabs"><button data-tab="signin" class="${up ? '' : 'on'}">${T('Sign in')}</button><button data-tab="signup" class="${up ? 'on' : ''}">${T('Create account')}</button></div>
    ${up ? `<label class="pf-field"><span>${T('Nickname')}</span><input id="aNick" maxlength="24" placeholder="PurpleDev" spellcheck="false"></label>` : ''}
    <label class="pf-field"><span>Email</span><input id="aEmail" type="email" autocomplete="email" spellcheck="false"></label>
    <label class="pf-field"><span>${T('Password')}</span><input id="aPass" type="password" autocomplete="${up ? 'new-password' : 'current-password'}" minlength="8"></label>
    <button class="btn primary pf-auth-go" id="authGo">${up ? T('Create account') : T('Sign in')}</button>
    <div class="pf-note">${icon('shield', 'sm')}${T('Your password goes only to the PurpleOS account service (Supabase). The session is stored encrypted on this PC.')}</div>
  </div>`;
}
function bindAuth() {
  const r = ctx.root;
  r.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => { ui.authTab = b.dataset.tab; render(); }; });
  const go = async () => {
    const email = r.querySelector('#aEmail').value; const password = r.querySelector('#aPass').value;
    if (ui.authTab === 'signup') {
      if (password.length < 8) { ctx.toast(T('Password: at least 8 characters'), { error: true }); return; }
      try {
        const res = await call('signUp', { email, password, nickname: r.querySelector('#aNick').value });
        ctx.toast(res.needsConfirmation ? T('Account created. Confirm it with the link in your email, then sign in.') : T('Welcome to PurpleOS Online!'));
        if (res.needsConfirmation) { ui.authTab = 'signin'; render(); }
      } catch { /* toast */ }
    } else {
      try { await call('signIn', { email, password }); } catch { /* toast */ }
    }
  };
  r.querySelector('#authGo').onclick = go;
  r.querySelector('#aPass').onkeydown = (e) => { if (e.key === 'Enter') go(); };
}
function setupHtml() {
  const { icon } = ctx;
  return `<div class="glass pf-auth">
    <div class="pf-auth-hero">${icon('globe')}<h2>PurpleOS Online</h2><p>${T('Online profiles need a Supabase project. Follow docs/ONLINE-SETUP.md, then paste the project URL and the anon public key here.')}</p></div>
    <label class="pf-field"><span>Project URL</span><input id="sUrl" placeholder="https://xxxx.supabase.co" spellcheck="false"></label>
    <label class="pf-field"><span>Publishable (anon) key</span><input id="sKey" placeholder="sb_publishable_…" spellcheck="false"></label>
    <button class="btn primary pf-auth-go" id="setupGo">${T('Connect')}</button>
  </div>`;
}
function bindSetup() {
  ctx.root.querySelector('#setupGo').onclick = async () => {
    try { await call('setConfig', { url: ctx.root.querySelector('#sUrl').value, anonKey: ctx.root.querySelector('#sKey').value }); ctx.toast(T('Connected')); } catch { /* toast */ }
  };
}

// ------------------------------------------------------------ Moderation view (moderators / owner)
export function renderModeration(root) {
  ctx.root = root;
  root.dataset.view = 'moderation';
  if (!cloud.isModerator) { root.innerHTML = `<div class="glass empty">${ctx.icon('shield')}<div>${T('Only moderators can open this page.')}</div></div>`; return; }
  root.innerHTML = `<div class="h2">${ctx.icon('shield')}${T('Moderation')}<span class="meta">${T('Avatars, banners, descriptions and posts appear only after approval')}</span></div><div id="modBody"><div class="pf-empty"><span class="spinner"></span>${T('Loading…')}</div></div>`;
  loadQueue();
}

const KIND_LABEL = { avatar: 'Avatar', banner: 'Banner', post: 'Post', bio: 'Description' };
const KIND_OF = { avatar: 'the avatar of', banner: 'the banner of', post: 'the post of', bio: 'the description of' };
async function loadQueue() {
  try { ui.mod = await call('modQueue'); } catch { return; }
  const body = ctx.root.querySelector('#modBody');
  if (!body) return;
  const { esc, icon } = ctx;
  const { items, log } = ui.mod;
  body.innerHTML = `
    ${items.length ? `<div class="mod-grid">${items.map((it, i) => `<div class="glass mod-card ${it.kind}">
      <div class="mod-head">${icon(it.kind === 'avatar' ? 'user' : it.kind === 'post' ? 'grid' : it.kind === 'bio' ? 'info' : 'palette2', 'sm')}<b>${esc(it.nickname)}</b>${badge(it.role)}<span class="kind">${T(KIND_LABEL[it.kind])}</span></div>
      ${it.kind === 'bio' ? `<div class="mod-bio"><div class="mod-bio-new">${esc(it.text)}</div>${it.currentText ? `<div class="mod-bio-old"><span>${T('Current')}:</span> ${esc(it.currentText)}</div>` : ''}</div>`
        : `<div class="mod-preview ${it.kind}">${it.preview ? `<img src="${esc(it.preview)}" alt="">` : `<div class="pf-empty">${T('Picture unavailable')}</div>`}</div>`}
      ${it.kind === 'post' ? `<div class="mod-caption">${it.caption ? withMentions(it.caption) : `<span class="muted">${T('No caption')}</span>`}</div>` : ''}
      ${it.current ? `<div class="mod-current"><span>${T('Current')}:</span><img src="${esc(it.current)}" alt=""></div>` : ''}
      <input class="mod-reason" data-reason="${i}" placeholder="${T('Reason (shown to the user if rejected)')}" maxlength="200">
      <div class="mod-btns"><button class="btn primary" data-approve="${i}">${icon('check', 'sm')}${T('Approve')}</button><button class="btn danger" data-reject="${i}">${icon('x', 'sm')}${T('Reject')}</button></div>
    </div>`).join('')}</div>` : `<div class="glass empty">${icon('check')}<div>${T('Nothing to review right now.')}</div></div>`}
    ${cloud.profile && cloud.profile.role === 'owner' ? `<div class="glass pf-box mod-roles"><h3>${icon('shield')}${T('Moderators')}</h3>
      <label class="pf-search">${icon('search', 'sm')}<input id="roleQ" placeholder="${T('Find a player by nickname…')}" spellcheck="false"></label><div id="roleList"></div></div>` : ''}
    ${log.length ? `<div class="glass pf-box"><h3>${icon('clock')}${T('Recent decisions')}</h3>${log.map((l) => `<div class="mod-log ${l.approved ? 'ok' : 'bad'}"><b>${esc((l.moderator && l.moderator.nickname) || '?')}</b> ${l.approved ? T('approved') : T('rejected')} ${T(KIND_OF[l.kind] || 'the banner of')} <b>${esc((l.target && l.target.nickname) || '?')}</b>${l.reason ? ` — ${esc(l.reason)}` : ''}<span>${new Date(l.created_at).toLocaleString(locale())}</span></div>`).join('')}</div>` : ''}`;
  bindMentions(body);
  body.querySelectorAll('[data-approve],[data-reject]').forEach((b) => {
    b.onclick = async () => {
      const i = Number(b.dataset.approve ?? b.dataset.reject);
      const it = items[i];
      const approve = b.dataset.approve != null;
      const reason = body.querySelector(`[data-reason="${i}"]`).value.trim();
      b.disabled = true;
      try {
        ui.mod = it.kind === 'post' ? await call('moderatePost', { postId: it.postId, approve, reason }) : await call('moderate', { userId: it.userId, kind: it.kind, approve, reason });
        ctx.toast(approve ? T('Approved') : T('Rejected'));
      } catch { /* toast */ }
      loadQueue();
    };
  });
  const rq = body.querySelector('#roleQ');
  if (rq) {
    const show = async () => {
      let list = [];
      try { list = await call('search', { q: rq.value.trim() }); } catch { return; }
      const el = body.querySelector('#roleList');
      el.innerHTML = list.filter((p) => p.role !== 'owner').map((p) => `<div class="pf-game">${avatarDot(p, 30)}<div class="info"><b>${nameLine(p)}</b>${badge(p.role)}</div>
        <button class="btn ${p.role === 'moderator' ? 'ghost' : 'primary'}" data-role="${esc(p.id)}" data-to="${p.role === 'moderator' ? 'user' : 'moderator'}">${p.role === 'moderator' ? T('Remove moderator') : T('Make moderator')}</button></div>`).join('') || `<div class="pf-empty">${T('Nobody with that nickname.')}</div>`;
      el.querySelectorAll('[data-role]').forEach((x) => { x.onclick = async () => { await call('setRole', { userId: x.dataset.role, role: x.dataset.to }); show(); }; });
    };
    rq.oninput = () => { clearTimeout(searchTimer); searchTimer = setTimeout(show, 300); };
    show();
  }
}
