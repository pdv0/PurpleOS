'use strict';
// PurpleOS online (Supabase): accounts, profiles with moderated avatar/banner, linked accounts,
// player search, moderation queue and chess invites/games in real time.
// Everything runs in the main process; the UI talks to it over IPC. The session is stored
// encrypted with Windows DPAPI (Electron safeStorage). Only the public "anon" key is used -
// what each user may do is enforced by the database rules in supabase/setup.sql.
const fs = require('fs');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const { pathToFileURL } = require('url');
const { safeStorage, nativeImage, net } = require('electron');
const { createClient } = require('@supabase/supabase-js');

// Supabase requests go through Chromium's network stack (like the app's windows),
// because Node's built-in fetch fails on some PCs ("TypeError: fetch failed").
const netFetch = (input, init) => net.fetch(input, init);

const OAUTH_PORT = 53682; // add http://127.0.0.1:53682/** to Supabase -> Authentication -> URL Configuration
const PROFILE_COLS = 'id,nickname,bio,role,avatar_path,banner_path,pending_avatar,pending_banner,avatar_status,banner_status,avatar_reject_reason,banner_reject_reason,discord_id,discord_username,roblox,youtube,chesscom,tiktok,country,pending_bio,bio_status,bio_reject_reason,created_at';
const MINI_COLS = 'id,nickname,role,avatar_path,country';
// biggest picture file you may choose (before PurpleOS crops and compresses it)
const MAX_BYTES = { avatar: 4 * 1024 * 1024, banner: 6 * 1024 * 1024, post: 6 * 1024 * 1024 };
const SIZES = { avatar: [256, 256], banner: [1200, 400], post: [1080, 1080] };

class Cloud {
  constructor({ dir, bundledConfig, onEvent, log }) {
    this.dir = dir;
    this.onEvent = onEvent;
    this.log = log || (() => {});
    this.cacheDir = path.join(dir, 'cache', 'cloud');
    fs.mkdirSync(this.cacheDir, { recursive: true });
    this.sessionFile = path.join(dir, 'cloud-session.bin');
    this.userConfigFile = path.join(dir, 'cloud-config.json');
    this.bundledConfig = bundledConfig;
    this.client = null;
    this.user = null;
    this.profile = null;
    this.channel = null;
    this.presence = null;
    this.online = new Set();
    this.picks = new Map(); // token -> picture file the user chose in the Open dialog
    this.store = this.loadStore();
  }

  // ---------- configuration -------------------------------------------------------------
  config() {
    for (const f of [this.userConfigFile, this.bundledConfig]) {
      try {
        const c = JSON.parse(fs.readFileSync(f, 'utf8'));
        if (c.url && c.anonKey && /^https:\/\/[a-z0-9]{20}\.supabase\.co\/?$/.test(c.url)) return { url: c.url.replace(/\/+$/, ''), anonKey: c.anonKey };
      } catch { /* try next */ }
    }
    return null;
  }

  configured() { return !!this.config(); }

  async setConfig(url, anonKey) {
    url = String(url || '').trim().replace(/\/+$/, '');
    anonKey = String(anonKey || '').trim();
    if (!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(url)) throw new Error('The project URL looks like https://abcdefghijklmnopqrst.supabase.co (Project Settings → Data API), not the project name');
    if (!/^[A-Za-z0-9_.-]{40,}$/.test(anonKey)) throw new Error('That does not look like the publishable (anon) key');
    let res;
    try { res = await netFetch(`${url}/auth/v1/settings`, { headers: { apikey: anonKey } }); } catch { throw new Error(`Can't reach ${url} - check the project URL`); }
    if (!res.ok) throw new Error(res.status === 401 ? 'The key was rejected - copy the publishable (anon) key again' : `The project answered ${res.status}`);
    fs.writeFileSync(this.userConfigFile, JSON.stringify({ url, anonKey }, null, 2));
    this.client = null;
    return this.init();
  }

  // ---------- encrypted session storage --------------------------------------------------
  loadStore() {
    try {
      const raw = fs.readFileSync(this.sessionFile);
      const text = safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(raw) : raw.toString('utf8');
      return JSON.parse(text);
    } catch { return {}; }
  }

  saveStore() {
    try {
      const text = JSON.stringify(this.store);
      fs.writeFileSync(this.sessionFile, safeStorage.isEncryptionAvailable() ? safeStorage.encryptString(text) : Buffer.from(text));
    } catch (e) { this.log(`[cloud] session save failed: ${e.message}`); }
  }

  storage() {
    return {
      getItem: (k) => (k in this.store ? this.store[k] : null),
      setItem: (k, v) => { this.store[k] = v; this.saveStore(); },
      removeItem: (k) => { delete this.store[k]; this.saveStore(); },
    };
  }

  // ---------- start ------------------------------------------------------------------------
  async init() {
    const cfg = this.config();
    if (!cfg) { this.emitState(); return this.state(); }
    if (!this.client) {
      this.client = createClient(cfg.url, cfg.anonKey, {
        global: { fetch: netFetch },
        auth: { storage: this.storage(), persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, flowType: 'pkce' },
      });
      this.client.auth.onAuthStateChange((event, session) => {
        // never await Supabase calls inside this callback (it would deadlock the auth lock)
        setTimeout(() => this.onSession(session, event), 0);
      });
    }
    const { data } = await this.client.auth.getSession();
    await this.onSession(data.session, 'INITIAL');
    return this.state();
  }

  async onSession(session, event) {
    const before = this.user && this.user.id;
    this.user = session ? session.user : null;
    if (!this.user) { this.profile = null; this.unsubscribe(); this.emitState(); return; }
    if (before !== this.user.id || event === 'INITIAL' || event === 'USER_UPDATED') {
      await this.refreshProfile();
      this.subscribe();
    }
  }

  async refreshProfile() {
    if (!this.user) return null;
    const { data, error } = await this.client.from('profiles').select(PROFILE_COLS).eq('id', this.user.id).maybeSingle();
    if (error) this.log(`[cloud] profile: ${error.message}`);
    this.profile = data ? await this.withImages(data, true) : null;
    if (this.profile) Object.assign(this.profile, await this.followCounts(this.user.id));
    this.emitState();
    return this.profile;
  }

  state() {
    return {
      configured: this.configured(),
      user: this.user ? { id: this.user.id, confirmed: !!this.user.email_confirmed_at } : null,
      profile: this.profile,
      isModerator: !!(this.profile && ['moderator', 'owner'].includes(this.profile.role)),
    };
  }

  emitState() { this.onEvent('state', this.state()); }

  // ---------- account ----------------------------------------------------------------------
  need() { if (!this.client) throw new Error('Online features are not set up yet'); }

  async signUp({ email, password, nickname }) {
    this.need();
    nickname = String(nickname || '').trim();
    if (!/^[A-Za-z0-9_.-]{3,24}$/.test(nickname)) throw new Error('Nickname: 3-24 letters, digits, _ . -');
    const { data: free, error: e1 } = await this.client.rpc('nickname_available', { n: nickname });
    if (e1) throw new Error(e1.message);
    if (!free) throw new Error(`The nickname ${nickname} is already taken`);
    const { data, error } = await this.client.auth.signUp({ email: String(email).trim(), password, options: { data: { nickname } } });
    if (error) throw new Error(error.message);
    return { needsConfirmation: !data.session };
  }

  async signIn({ email, password }) {
    this.need();
    const { error } = await this.client.auth.signInWithPassword({ email: String(email).trim(), password });
    if (error) throw new Error(error.message);
    return this.state();
  }

  async signOut() {
    if (this.client) await this.client.auth.signOut();
    this.user = null; this.profile = null;
    this.emitState();
    return this.state();
  }

  // ---------- profile ----------------------------------------------------------------------
  async updateProfile(p) {
    this.need();
    const clean = (v, max) => (v == null ? null : String(v).trim().slice(0, max) || null);
    const patch = {
      nickname: String(p.nickname || '').trim(),
      bio: String(p.bio || '').slice(0, 300),
      roblox: clean(p.roblox, 40),
      youtube: clean(p.youtube, 100),
      chesscom: clean(p.chesscom, 40),
      tiktok: clean(String(p.tiktok || '').replace(/^@/, ''), 40),
      country: /^[A-Z]{2}$/.test(String(p.country || '')) ? p.country : null,
    };
    if (!/^[A-Za-z0-9_.-]{3,24}$/.test(patch.nickname)) throw new Error('Nickname: 3-24 letters, digits, _ . -');
    const { error } = await this.client.from('profiles').update(patch).eq('id', this.user.id);
    if (error) throw new Error(/duplicate|unique/i.test(error.message) ? `The nickname ${patch.nickname} is already taken` : error.message);
    return this.refreshProfile();
  }

  /** Remember a picture chosen in the Open dialog; the UI gets a token and a preview to crop. */
  registerPick(kind, filePath) {
    if (!SIZES[kind]) throw new Error('unknown picture');
    const size = fs.statSync(filePath).size;
    if (size > MAX_BYTES[kind]) {
      const mb = MAX_BYTES[kind] / 1024 / 1024;
      throw new Error(kind === 'avatar' ? `The avatar file must be at most ${mb} MB` : kind === 'banner' ? `The banner file must be at most ${mb} MB` : `The picture must be at most ${mb} MB`);
    }
    const img = nativeImage.createFromPath(filePath);
    if (img.isEmpty()) throw new Error('That file is not a picture PurpleOS can read (PNG or JPG)');
    const token = crypto.randomBytes(12).toString('hex');
    this.picks.set(token, { kind, filePath });
    const { width, height } = img.getSize();
    return { token, kind, url: pathToFileURL(filePath).href, width, height, aspect: SIZES[kind][0] / SIZES[kind][1] };
  }

  /** Crop the chosen part (in picture pixels), scale it to the final size and encode as JPEG. */
  cropped(token, crop) {
    const pick = this.picks.get(token);
    if (!pick) throw new Error('Choose the picture again');
    this.picks.delete(token);
    let img = nativeImage.createFromPath(pick.filePath);
    if (img.isEmpty()) throw new Error('That file is not a picture PurpleOS can read (PNG or JPG)');
    const s = img.getSize();
    const [W, H] = SIZES[pick.kind];
    let { x, y, width, height } = crop || {};
    if (![x, y, width, height].every(Number.isFinite) || width < 8 || height < 8) { // no crop given: centre cover
      const sc = Math.min(s.width / W, s.height / H);
      width = W * sc; height = H * sc; x = (s.width - width) / 2; y = (s.height - height) / 2;
    }
    x = Math.max(0, Math.min(s.width - 1, Math.round(x)));
    y = Math.max(0, Math.min(s.height - 1, Math.round(y)));
    width = Math.max(1, Math.min(s.width - x, Math.round(width)));
    height = Math.max(1, Math.min(s.height - y, Math.round(height)));
    img = img.crop({ x, y, width, height }).resize({ width: W, height: H, quality: 'best' });
    return { kind: pick.kind, bytes: img.toJPEG(88) };
  }

  /** Upload the cropped avatar/banner to the private "pending" folder and send it to moderation. */
  async submitPicture(token, crop) {
    this.need();
    const { kind, bytes } = this.cropped(token, crop);
    if (!['avatar', 'banner'].includes(kind)) throw new Error('unknown picture');
    const name = `${this.user.id}/${kind}-${Date.now()}.jpg`;
    const { error } = await this.client.storage.from('pending-media').upload(name, bytes, { contentType: 'image/jpeg', upsert: false });
    if (error) throw new Error(error.message);
    const old = this.profile && this.profile[`pending_${kind}`];
    const { error: e2 } = await this.client.from('profiles').update({ [`pending_${kind}`]: name }).eq('id', this.user.id);
    if (e2) throw new Error(e2.message);
    if (old) await this.client.storage.from('pending-media').remove([old]);
    return this.refreshProfile();
  }

  async removePicture(kind) {
    this.need();
    const patch = { [`${kind}_path`]: null, [`pending_${kind}`]: null };
    const old = this.profile && this.profile[`pending_${kind}`];
    const { error } = await this.client.from('profiles').update(patch).eq('id', this.user.id);
    if (error) throw new Error(error.message);
    if (old) await this.client.storage.from('pending-media').remove([old]);
    return this.refreshProfile();
  }

  // ---------- pictures (cached on disk, shown as file:// URLs) -------------------------------
  async image(bucket, objectPath) {
    if (!objectPath) return null;
    const file = path.join(this.cacheDir, `${crypto.createHash('sha1').update(`${bucket}/${objectPath}`).digest('hex').slice(0, 24)}.jpg`);
    if (fs.existsSync(file)) return pathToFileURL(file).href;
    try {
      let bytes;
      if (bucket === 'public-media') {
        // approved pictures are public: plain download from the public URL
        const url = this.client.storage.from(bucket).getPublicUrl(objectPath).data.publicUrl;
        const r = await netFetch(url, { signal: AbortSignal.timeout(15000) });
        if (!r.ok) return null;
        bytes = Buffer.from(await r.arrayBuffer());
      } else {
        // pending pictures: only the uploader and moderators may read them (database rules)
        const { data, error } = await this.client.storage.from(bucket).download(objectPath);
        if (error || !data) return null;
        bytes = Buffer.from(await data.arrayBuffer());
      }
      fs.writeFileSync(file, bytes);
      return pathToFileURL(file).href;
    } catch { return null; }
  }

  async withImages(p, own = false) {
    const out = { ...p };
    out.avatar = await this.image('public-media', p.avatar_path);
    out.banner = await this.image('public-media', p.banner_path);
    if (own) { // you can see your own pictures that are still waiting for a moderator
      out.pendingAvatar = await this.image('pending-media', p.pending_avatar);
      out.pendingBanner = await this.image('pending-media', p.pending_banner);
    }
    if (!own) { delete out.pending_avatar; delete out.pending_banner; delete out.avatar_reject_reason; delete out.banner_reject_reason; delete out.pending_bio; delete out.bio_reject_reason; }
    return out;
  }

  // ---------- players ------------------------------------------------------------------------
  async searchPlayers(q) {
    this.need();
    q = String(q || '').trim().replace(/[%_,()]/g, '');
    let req = this.client.from('profiles').select(PROFILE_COLS).order('nickname').limit(30);
    if (q) req = req.ilike('nickname', `%${q}%`);
    const { data, error } = await req;
    if (error) throw new Error(error.message);
    return Promise.all(data.map((p) => this.withImages(p)));
  }

  async getProfile(id) {
    this.need();
    const { data, error } = await this.client.from('profiles').select(PROFILE_COLS).eq('id', id).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return null;
    const out = await this.withImages(data, this.user && data.id === this.user.id);
    const { data: n } = await this.client.rpc('friend_count', { uid: id });
    out.friendCount = n || 0;
    out.relation = this.user ? await this.relation(id) : 'none';
    Object.assign(out, await this.followCounts(id));
    if (this.user && id !== this.user.id) {
      const { data: f } = await this.client.from('follows').select('follower').eq('follower', this.user.id).eq('followee', id).maybeSingle();
      out.following_them = !!f;
    }
    return out;
  }

  // ---------- followers --------------------------------------------------------------------------
  async followCounts(id) {
    const { data } = await this.client.rpc('follow_counts', { uid: id });
    const row = Array.isArray(data) ? data[0] : data;
    return { followers: (row && row.followers) || 0, followingCount: (row && row.following) || 0 };
  }

  async follow(id, on) {
    this.need();
    if (!id || id === this.user.id) throw new Error('unknown player');
    const { error } = on
      ? await this.client.from('follows').upsert({ follower: this.user.id, followee: id }, { onConflict: 'follower,followee', ignoreDuplicates: true })
      : await this.client.from('follows').delete().eq('follower', this.user.id).eq('followee', id);
    if (error) throw new Error(error.message);
    return { following_them: !!on, ...(await this.followCounts(id)) };
  }

  /** Followers of a player, or the players they follow. */
  async followList(id, kind) {
    this.need();
    const [mine, other] = kind === 'following' ? ['follower', 'followee'] : ['followee', 'follower'];
    const { data, error } = await this.client.from('follows').select(other).eq(mine, id).order('created_at', { ascending: false }).limit(200);
    if (error) throw new Error(error.message);
    const people = await this.minis(data.map((r) => r[other]));
    return data.map((r) => people[r[other]]).filter(Boolean);
  }

  async profileByNickname(nickname) {
    this.need();
    const nick = String(nickname || '').replace(/^@/, '').trim();
    if (!/^[A-Za-z0-9_.-]{3,24}$/.test(nick)) return null;
    const { data } = await this.client.from('profiles').select('id').ilike('nickname', nick.replace(/[%_]/g, (c) => `\\${c}`)).limit(1).maybeSingle();
    return data ? this.getProfile(data.id) : null;
  }

  /** Small profile cards (nickname, role, avatar, flag) for lists. */
  async minis(ids) {
    ids = [...new Set(ids.filter(Boolean))];
    if (!ids.length) return {};
    const { data } = await this.client.from('profiles').select(MINI_COLS).in('id', ids);
    const pairs = await Promise.all((data || []).map(async (p) => [p.id, { ...p, avatar: await this.image('public-media', p.avatar_path) }]));
    return Object.fromEntries(pairs);
  }

  // ---------- friends ------------------------------------------------------------------------
  async relation(id) {
    if (!this.user || id === this.user.id) return 'self';
    const me = this.user.id;
    const { data } = await this.client.from('friendships').select('requester,addressee,status')
      .or(`and(requester.eq.${me},addressee.eq.${id}),and(requester.eq.${id},addressee.eq.${me})`).maybeSingle();
    if (!data) return 'none';
    if (data.status === 'accepted') return 'friends';
    return data.requester === me ? 'outgoing' : 'incoming';
  }

  async friends() {
    this.need();
    const me = this.user.id;
    const { data, error } = await this.client.from('friendships').select('*').or(`requester.eq.${me},addressee.eq.${me}`).order('created_at', { ascending: false });
    if (error) throw new Error(error.message);
    const other = (f) => (f.requester === me ? f.addressee : f.requester);
    const people = await this.minis(data.map(other));
    const pick = (f) => people[other(f)] || null;
    return {
      friends: data.filter((f) => f.status === 'accepted').map(pick).filter(Boolean).sort((a, b) => a.nickname.localeCompare(b.nickname)),
      incoming: data.filter((f) => f.status === 'pending' && f.addressee === me).map(pick).filter(Boolean),
      outgoing: data.filter((f) => f.status === 'pending' && f.requester === me).map(pick).filter(Boolean),
    };
  }

  async friendAction(id, action) {
    this.need();
    const me = this.user.id;
    if (!id || id === me) throw new Error('unknown player');
    let error;
    if (action === 'request') {
      const rel = await this.relation(id);
      if (rel === 'incoming') ({ error } = await this.client.from('friendships').update({ status: 'accepted' }).eq('requester', id).eq('addressee', me));
      else if (rel === 'none') ({ error } = await this.client.from('friendships').insert({ requester: me, addressee: id }));
    } else if (action === 'accept') {
      ({ error } = await this.client.from('friendships').update({ status: 'accepted' }).eq('requester', id).eq('addressee', me));
    } else if (action === 'remove') { // remove a friend, decline a request or cancel my request
      ({ error } = await this.client.from('friendships').delete().or(`and(requester.eq.${me},addressee.eq.${id}),and(requester.eq.${id},addressee.eq.${me})`));
    } else throw new Error('unknown action');
    if (error) throw new Error(error.message);
    return this.relation(id);
  }

  // ---------- private messages -----------------------------------------------------------------
  async conversations() {
    this.need();
    const me = this.user.id;
    const { data, error } = await this.client.from('messages').select('*').or(`sender.eq.${me},recipient.eq.${me}`)
      .order('created_at', { ascending: false }).limit(400);
    if (error) throw new Error(error.message);
    const byPartner = new Map();
    for (const m of data) {
      const partner = m.sender === me ? m.recipient : m.sender;
      if (!byPartner.has(partner)) byPartner.set(partner, { partner, last: m, unread: 0 });
      if (m.recipient === me && !m.read_at) byPartner.get(partner).unread += 1;
    }
    const people = await this.minis([...byPartner.keys()]);
    return [...byPartner.values()].map((c) => ({ ...c, profile: people[c.partner] || null })).filter((c) => c.profile);
  }

  async thread(partner, before = null) {
    this.need();
    const me = this.user.id;
    let q = this.client.from('messages').select('*')
      .or(`and(sender.eq.${me},recipient.eq.${partner}),and(sender.eq.${partner},recipient.eq.${me})`)
      .order('created_at', { ascending: false }).limit(80);
    if (before) q = q.lt('created_at', before);
    const { data, error } = await q;
    if (error) throw new Error(error.message);
    return data.reverse();
  }

  async sendMessage(to, body) {
    this.need();
    body = String(body || '').trim().slice(0, 2000);
    if (!body) throw new Error('Write a message first');
    const { data, error } = await this.client.from('messages').insert({ sender: this.user.id, recipient: to, body }).select().single();
    if (error) throw new Error(error.message);
    return data;
  }

  async markRead(partner) {
    this.need();
    const { error } = await this.client.from('messages').update({ read_at: new Date().toISOString() })
      .eq('recipient', this.user.id).eq('sender', partner).is('read_at', null);
    if (error) throw new Error(error.message);
    return this.unreadCount();
  }

  async unreadCount() {
    if (!this.client || !this.user) return 0;
    const { count } = await this.client.from('messages').select('id', { count: 'exact', head: true }).eq('recipient', this.user.id).is('read_at', null);
    return count || 0;
  }

  // ---------- posts ------------------------------------------------------------------------------
  async createPost(token, crop, caption) {
    this.need();
    caption = String(caption || '').trim().slice(0, 500);
    const { kind, bytes } = this.cropped(token, crop);
    if (kind !== 'post') throw new Error('unknown picture');
    const name = `${this.user.id}/post-${Date.now()}.jpg`;
    const { error } = await this.client.storage.from('pending-media').upload(name, bytes, { contentType: 'image/jpeg', upsert: false });
    if (error) throw new Error(error.message);
    const { data, error: e2 } = await this.client.from('posts').insert({ author: this.user.id, pending_image: name, caption }).select().single();
    if (e2) { await this.client.storage.from('pending-media').remove([name]); throw new Error(e2.message); }
    return data;
  }

  async postView(p) {
    const own = this.user && p.author === this.user.id;
    return {
      ...p,
      image: p.image_path ? await this.image('public-media', p.image_path) : (own || this.state().isModerator) ? await this.image('pending-media', p.pending_image) : null,
    };
  }

  async userPosts(userId) {
    this.need();
    const { data, error } = await this.client.from('posts').select('*').eq('author', userId).order('created_at', { ascending: false }).limit(60);
    if (error) throw new Error(error.message);
    return Promise.all(data.map((p) => this.postView(p)));
  }

  async deletePost(id) {
    this.need();
    const { data: p } = await this.client.from('posts').select('*').eq('id', id).maybeSingle();
    if (!p) return true;
    const { error } = await this.client.from('posts').delete().eq('id', id);
    if (error) throw new Error(error.message);
    if (p.pending_image) await this.client.storage.from('pending-media').remove([p.pending_image]);
    if (p.image_path) await this.client.storage.from('public-media').remove([p.image_path]);
    return true;
  }

  async moderatePost({ postId, approve, reason }) {
    this.need();
    const { data: p, error } = await this.client.from('posts').select('*').eq('id', postId).single();
    if (error) throw new Error(error.message);
    let newPath = null;
    if (approve) {
      if (!p.pending_image) throw new Error('This post was already handled');
      const { data: blob, error: e1 } = await this.client.storage.from('pending-media').download(p.pending_image);
      if (e1) throw new Error(e1.message);
      newPath = `posts/${p.author}/${Date.now()}.jpg`;
      const { error: e2 } = await this.client.storage.from('public-media').upload(newPath, Buffer.from(await blob.arrayBuffer()), { contentType: 'image/jpeg' });
      if (e2) throw new Error(e2.message);
    }
    const { error: e3 } = await this.client.rpc('moderate_post', { post: postId, approve: !!approve, new_path: newPath, reason: reason || null });
    if (e3) throw new Error(e3.message);
    if (p.pending_image) await this.client.storage.from('pending-media').remove([p.pending_image]);
    return this.moderationQueue();
  }

  // ---------- who is online (Discord-style green dot) ----------------------------------------------
  joinPresence() {
    this.leavePresence();
    if (!this.client || !this.user) return;
    const me = this.user.id;
    const ch = this.client.channel('purpleos-online', { config: { presence: { key: me } } });
    const sync = () => {
      this.online = new Set(Object.keys(ch.presenceState()));
      this.onEvent('presence', [...this.online]);
    };
    ch.on('presence', { event: 'sync' }, sync).on('presence', { event: 'join' }, sync).on('presence', { event: 'leave' }, sync)
      .subscribe((status) => { if (status === 'SUBSCRIBED') ch.track({ at: Date.now() }); });
    this.presence = ch;
  }

  leavePresence() {
    if (this.presence && this.client) this.client.removeChannel(this.presence);
    this.presence = null;
    this.online = new Set();
    this.onEvent('presence', []);
  }

  // ---------- Discord (real Discord login, linked to the account) ---------------------------
  /** Opens Discord's login in the browser; a one-time local page receives the result. */
  async linkDiscord(openExternal) {
    this.need();
    const redirectTo = `http://127.0.0.1:${OAUTH_PORT}/auth/callback`;
    const code = await new Promise((resolve, reject) => {
      const server = http.createServer((req, res) => {
        const u = new URL(req.url, redirectTo);
        if (u.pathname !== '/auth/callback') { res.writeHead(404); res.end(); return; }
        const c = u.searchParams.get('code');
        const err = u.searchParams.get('error_description') || u.searchParams.get('error');
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`<!doctype html><meta charset="utf-8"><title>PurpleOS</title><body style="font-family:Segoe UI;background:#0b0619;color:#f3eeff;display:grid;place-items:center;height:100vh;margin:0">
          <div style="text-align:center"><h1 style="color:#c084fc">${c ? 'Discord linked ✓' : 'Discord was not linked'}</h1><p>${c ? 'You can close this tab and go back to PurpleOS.' : String(err || '').replace(/[<>&]/g, '')}</p></div>`);
        clearTimeout(timer);
        server.close();
        if (c) resolve(c); else reject(new Error(err || 'Discord login was cancelled'));
      });
      const timer = setTimeout(() => { server.close(); reject(new Error('Discord login timed out')); }, 5 * 60 * 1000);
      server.on('error', (e) => reject(new Error(`Could not start the login helper (${e.message})`)));
      server.listen(OAUTH_PORT, '127.0.0.1', async () => {
        const { data, error } = await this.client.auth.linkIdentity({ provider: 'discord', options: { redirectTo, skipBrowserRedirect: true, scopes: 'identify' } });
        if (error) { clearTimeout(timer); server.close(); reject(new Error(error.message)); return; }
        openExternal(data.url);
      });
    });
    const { error } = await this.client.auth.exchangeCodeForSession(code);
    if (error) throw new Error(error.message);
    await this.client.rpc('sync_discord');
    return this.refreshProfile();
  }

  async unlinkDiscord() {
    this.need();
    const { data } = await this.client.auth.getUserIdentities();
    const id = data && data.identities.find((i) => i.provider === 'discord');
    if (id) { const { error } = await this.client.auth.unlinkIdentity(id); if (error) throw new Error(error.message); }
    await this.client.rpc('sync_discord');
    return this.refreshProfile();
  }

  // ---------- moderation -----------------------------------------------------------------------
  async moderationQueue() {
    this.need();
    const { data, error } = await this.client.from('profiles').select(PROFILE_COLS)
      .or('avatar_status.eq.pending,banner_status.eq.pending,bio_status.eq.pending').order('updated_at', { ascending: true }).limit(50);
    if (error) throw new Error(error.message);
    const items = [];
    for (const p of data) {
      if (p.bio_status === 'pending' && p.pending_bio) items.push({ userId: p.id, nickname: p.nickname, role: p.role, kind: 'bio', text: p.pending_bio, currentText: p.bio || '' });
      for (const kind of ['avatar', 'banner']) {
        if (p[`${kind}_status`] !== 'pending' || !p[`pending_${kind}`]) continue;
        items.push({
          userId: p.id, nickname: p.nickname, role: p.role, kind, submitted: p[`pending_${kind}`],
          preview: await this.image('pending-media', p[`pending_${kind}`]),
          current: await this.image('public-media', p[`${kind}_path`]),
        });
      }
    }
    const { data: posts } = await this.client.from('posts').select('*').eq('status', 'pending').order('created_at', { ascending: true }).limit(50);
    const authors = await this.minis((posts || []).map((x) => x.author));
    for (const x of posts || []) {
      const a = authors[x.author] || {};
      items.push({ kind: 'post', postId: x.id, userId: x.author, nickname: a.nickname || '?', role: a.role, caption: x.caption, preview: await this.image('pending-media', x.pending_image) });
    }
    const { data: log } = await this.client.from('moderation_log').select('kind,approved,reason,created_at,moderator:profiles!moderation_log_moderator_fkey(nickname),target:profiles!moderation_log_target_fkey(nickname)').order('created_at', { ascending: false }).limit(15);
    return { items, log: log || [] };
  }

  async moderate({ userId, kind, approve, reason }) {
    this.need();
    if (kind === 'bio') {
      const { error: eb } = await this.client.rpc('moderate', { target: userId, kind: 'bio', approve: !!approve, new_path: null, reason: reason || null });
      if (eb) throw new Error(eb.message);
      return this.moderationQueue();
    }
    const { data: p, error } = await this.client.from('profiles').select(`pending_${kind}`).eq('id', userId).single();
    if (error) throw new Error(error.message);
    const pending = p[`pending_${kind}`];
    let newPath = null;
    if (approve) {
      if (!pending) throw new Error('This picture was already handled');
      const { data: blob, error: e1 } = await this.client.storage.from('pending-media').download(pending);
      if (e1) throw new Error(e1.message);
      newPath = `${kind}s/${userId}/${Date.now()}.jpg`;
      const { error: e2 } = await this.client.storage.from('public-media').upload(newPath, Buffer.from(await blob.arrayBuffer()), { contentType: 'image/jpeg' });
      if (e2) throw new Error(e2.message);
    }
    const { error: e3 } = await this.client.rpc('moderate', { target: userId, kind, approve: !!approve, new_path: newPath, reason: reason || null });
    if (e3) throw new Error(e3.message);
    if (pending) await this.client.storage.from('pending-media').remove([pending]);
    return this.moderationQueue();
  }

  async setRole(userId, role) {
    this.need();
    if (!['user', 'moderator'].includes(role)) throw new Error('unknown role');
    const { error } = await this.client.from('profiles').update({ role }).eq('id', userId);
    if (error) throw new Error(error.message);
    return true;
  }

  // ---------- chess between players --------------------------------------------------------------
  async inviteChess(opponentId, color = 'random') {
    this.need();
    const meWhite = color === 'white' || (color === 'random' && Math.random() < 0.5);
    const row = { white: meWhite ? this.user.id : opponentId, black: meWhite ? opponentId : this.user.id, inviter: this.user.id };
    const { data, error } = await this.client.from('chess_games').insert(row).select().single();
    if (error) throw new Error(error.message);
    return data;
  }

  async myGames() {
    this.need();
    const { data, error } = await this.client.from('chess_games').select('*')
      .or(`white.eq.${this.user.id},black.eq.${this.user.id}`).in('status', ['invited', 'active', 'finished'])
      .order('updated_at', { ascending: false }).limit(20);
    if (error) throw new Error(error.message);
    const ids = [...new Set(data.flatMap((g) => [g.white, g.black]))];
    const { data: people } = ids.length ? await this.client.from('profiles').select('id,nickname,role,avatar_path').in('id', ids) : { data: [] };
    const byId = Object.fromEntries(await Promise.all((people || []).map(async (p) => [p.id, { ...p, avatar: await this.image('public-media', p.avatar_path) }])));
    return data.map((g) => ({ ...g, whiteProfile: byId[g.white] || null, blackProfile: byId[g.black] || null }));
  }

  async updateGame(id, patch) {
    this.need();
    const allowed = ['status', 'fen', 'pgn', 'last_move', 'result'];
    const clean = Object.fromEntries(Object.entries(patch).filter(([k]) => allowed.includes(k)));
    clean.updated_at = new Date().toISOString();
    const { data, error } = await this.client.from('chess_games').update(clean).eq('id', id).select().single();
    if (error) throw new Error(error.message);
    return data;
  }

  // ---------- live updates -------------------------------------------------------------------------
  subscribe() {
    this.unsubscribe();
    if (!this.client || !this.user) return;
    const me = this.user.id;
    this.channel = this.client.channel(`purpleos-${me}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chess_games' }, (msg) => {
        const g = msg.new && msg.new.id ? msg.new : msg.old;
        if (g && (g.white === me || g.black === me)) this.onEvent('chess', { type: msg.eventType, game: msg.new });
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'profiles' }, (msg) => {
        if (msg.new && msg.new.id === me) this.refreshProfile();
        if (this.state().isModerator) this.onEvent('modqueue', {});
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `recipient=eq.${me}` }, (msg) => this.onEvent('message', { message: msg.new, incoming: true }))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `sender=eq.${me}` }, (msg) => this.onEvent('message', { message: msg.new, incoming: false }))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages', filter: `sender=eq.${me}` }, (msg) => this.onEvent('messageRead', { message: msg.new }))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'friendships' }, (msg) => {
        const f = msg.new && msg.new.requester ? msg.new : msg.old;
        if (!f || (f.requester && f.requester !== me && f.addressee !== me)) return;
        this.onEvent('friends', { type: msg.eventType, row: msg.new && msg.new.requester ? msg.new : null });
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'posts' }, (msg) => {
        const p = msg.new && msg.new.id ? msg.new : null;
        if (p && p.author === me && msg.eventType === 'UPDATE') this.onEvent('post', { post: p });
        if (this.state().isModerator) this.onEvent('modqueue', {});
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'post_mentions', filter: `user_id=eq.${me}` }, (msg) => this.onEvent('mention', { mention: msg.new }))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'follows', filter: `followee=eq.${me}` }, (msg) => { this.onEvent('follower', { row: msg.new }); this.refreshProfile(); })
      .subscribe();
    this.joinPresence();
  }

  unsubscribe() {
    if (this.channel && this.client) this.client.removeChannel(this.channel);
    this.channel = null;
    this.leavePresence();
  }
}

module.exports = { Cloud };
