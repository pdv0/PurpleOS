-- =====================================================================================
-- PurpleOS online: profiles, moderated avatars/banners, linked accounts, chess invites.
-- Run once in Supabase -> SQL Editor (safe to run again: it only adds what is missing).
-- =====================================================================================

-- ---------- profiles -----------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  nickname text not null check (char_length(nickname) between 3 and 24 and nickname ~ '^[A-Za-z0-9_.-]+$'),
  bio text not null default '' check (char_length(bio) <= 300),
  role text not null default 'user' check (role in ('user', 'moderator', 'owner')),
  -- approved pictures (bucket "public-media") and pictures waiting for a moderator (bucket "pending-media")
  avatar_path text,
  banner_path text,
  pending_avatar text,
  pending_banner text,
  avatar_status text not null default 'none' check (avatar_status in ('none', 'pending', 'approved', 'rejected')),
  banner_status text not null default 'none' check (banner_status in ('none', 'pending', 'approved', 'rejected')),
  avatar_reject_reason text,
  banner_reject_reason text,
  -- linked accounts: Discord is verified (comes from a real Discord login), the rest are typed in
  discord_id text,
  discord_username text,
  roblox text check (char_length(roblox) <= 40),
  youtube text check (char_length(youtube) <= 100),
  chesscom text check (char_length(chesscom) <= 40),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists profiles_nickname_key on public.profiles (lower(nickname));

-- who may moderate (security definer so it also works inside policies)
create or replace function public.is_moderator(uid uuid) returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.profiles where id = uid and role in ('moderator', 'owner'));
$$;

-- "is this nickname free?" (used on the sign-up screen, works before logging in)
create or replace function public.nickname_available(n text) returns boolean
language sql security definer stable set search_path = public as $$
  select not exists (select 1 from public.profiles where lower(nickname) = lower(n));
$$;
grant execute on function public.nickname_available(text) to anon, authenticated;

-- every new account gets a profile with the nickname chosen at sign-up
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, nickname) values (new.id, new.raw_user_meta_data ->> 'nickname');
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Guard: users edit their nickname, bio, links and *submit* pictures; only moderation (via
-- moderate()) approves pictures, only sync_discord() writes Discord, only the owner changes roles.
-- auth.uid() is null in the SQL Editor, which is trusted (that's you).
create or replace function public.protect_profile() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  trusted boolean := auth.uid() is null;
  system_change boolean := coalesce(current_setting('purpleos.system', true), '') = 'on';
  is_owner boolean := trusted or exists (select 1 from public.profiles where id = auth.uid() and role = 'owner');
begin
  if tg_op = 'INSERT' then
    if not trusted then
      new.role := 'user';
      new.avatar_path := null; new.banner_path := null; new.pending_avatar := null; new.pending_banner := null;
      new.avatar_status := 'none'; new.banner_status := 'none';
      new.discord_id := null; new.discord_username := null;
    end if;
    return new;
  end if;

  if new.role is distinct from old.role and not is_owner then
    raise exception 'only the owner can change roles';
  end if;
  if old.role = 'owner' and new.role <> 'owner' and not trusted then
    raise exception 'the owner role can only be changed in the SQL Editor';
  end if;

  if not (trusted or system_change) then
    -- approved pictures: you may only remove yours, never set one yourself
    if new.avatar_path is distinct from old.avatar_path and new.avatar_path is not null then raise exception 'avatars are approved by moderators'; end if;
    if new.banner_path is distinct from old.banner_path and new.banner_path is not null then raise exception 'banners are approved by moderators'; end if;
    if new.discord_id is distinct from old.discord_id or new.discord_username is distinct from old.discord_username then
      raise exception 'Discord is linked through a Discord login';
    end if;
    new.avatar_reject_reason := old.avatar_reject_reason;
    new.banner_reject_reason := old.banner_reject_reason;
    -- a newly submitted picture always waits for a moderator
    if new.pending_avatar is distinct from old.pending_avatar then
      new.avatar_status := case when new.pending_avatar is not null then 'pending' when new.avatar_path is not null then 'approved' else 'none' end;
      if new.pending_avatar is not null then new.avatar_reject_reason := null; end if;
    else
      new.avatar_status := case when new.avatar_path is null and old.avatar_status = 'approved' then 'none' else old.avatar_status end;
    end if;
    if new.pending_banner is distinct from old.pending_banner then
      new.banner_status := case when new.pending_banner is not null then 'pending' when new.banner_path is not null then 'approved' else 'none' end;
      if new.pending_banner is not null then new.banner_reject_reason := null; end if;
    else
      new.banner_status := case when new.banner_path is null and old.banner_status = 'approved' then 'none' else old.banner_status end;
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists protect_profile on public.profiles;
create trigger protect_profile before insert or update on public.profiles
  for each row execute function public.protect_profile();

alter table public.profiles enable row level security;
drop policy if exists "profiles are public" on public.profiles;
create policy "profiles are public" on public.profiles for select using (true);
drop policy if exists "edit own profile" on public.profiles;
create policy "edit own profile" on public.profiles for update
  using (id = auth.uid() or public.is_moderator(auth.uid()));

-- ---------- moderation -----------------------------------------------------------------
create table if not exists public.moderation_log (
  id bigint generated always as identity primary key,
  moderator uuid not null references public.profiles (id) on delete cascade,
  target uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  approved boolean not null,
  reason text,
  created_at timestamptz not null default now()
);
alter table public.moderation_log enable row level security;
drop policy if exists "moderators read the log" on public.moderation_log;
create policy "moderators read the log" on public.moderation_log for select using (public.is_moderator(auth.uid()));

-- approve: the moderator's app has already copied the picture to "public-media" (new_path)
create or replace function public.moderate(target uuid, kind text, approve boolean, new_path text default null, reason text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_moderator(auth.uid()) then raise exception 'moderators only'; end if;
  if kind not in ('avatar', 'banner') then raise exception 'unknown kind %', kind; end if;
  if approve and (new_path is null or new_path not like (kind || 's/' || target::text || '/%')) then
    raise exception 'approved picture must be in %s/<user>/', kind;
  end if;
  perform set_config('purpleos.system', 'on', true);
  if kind = 'avatar' then
    if approve then
      update public.profiles set avatar_path = new_path, pending_avatar = null, avatar_status = 'approved', avatar_reject_reason = null where id = target;
    else
      update public.profiles set pending_avatar = null, avatar_status = 'rejected', avatar_reject_reason = left(reason, 200) where id = target;
    end if;
  else
    if approve then
      update public.profiles set banner_path = new_path, pending_banner = null, banner_status = 'approved', banner_reject_reason = null where id = target;
    else
      update public.profiles set pending_banner = null, banner_status = 'rejected', banner_reject_reason = left(reason, 200) where id = target;
    end if;
  end if;
  insert into public.moderation_log (moderator, target, kind, approved, reason) values (auth.uid(), target, kind, approve, left(reason, 200));
  perform set_config('purpleos.system', 'off', true);
end $$;
grant execute on function public.moderate(uuid, text, boolean, text, text) to authenticated;

-- copy the Discord account from the user's real Discord login into the profile (or clear it)
create or replace function public.sync_discord() returns void
language plpgsql security definer set search_path = public, auth as $$
declare d jsonb;
begin
  if auth.uid() is null then return; end if;
  select identity_data into d from auth.identities where user_id = auth.uid() and provider = 'discord' limit 1;
  perform set_config('purpleos.system', 'on', true);
  update public.profiles set
    discord_id = d ->> 'provider_id',
    discord_username = coalesce(d -> 'custom_claims' ->> 'global_name', d ->> 'full_name', d ->> 'name', d ->> 'user_name')
  where id = auth.uid();
  perform set_config('purpleos.system', 'off', true);
end $$;
grant execute on function public.sync_discord() to authenticated;

-- ---------- chess invites / games between players ---------------------------------------
create table if not exists public.chess_games (
  id uuid primary key default gen_random_uuid(),
  white uuid not null references public.profiles (id) on delete cascade,
  black uuid not null references public.profiles (id) on delete cascade,
  inviter uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'invited' check (status in ('invited', 'active', 'declined', 'finished', 'cancelled')),
  fen text not null default 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  pgn text not null default '',
  last_move text,
  result text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (white <> black)
);
alter table public.chess_games enable row level security;
drop policy if exists "players see their games" on public.chess_games;
create policy "players see their games" on public.chess_games for select using (auth.uid() in (white, black));
drop policy if exists "invite to a game" on public.chess_games;
create policy "invite to a game" on public.chess_games for insert
  with check (inviter = auth.uid() and auth.uid() in (white, black) and status = 'invited');
drop policy if exists "players update their games" on public.chess_games;
create policy "players update their games" on public.chess_games for update using (auth.uid() in (white, black));

-- table access for the API (newer projects don't grant it automatically; RLS still decides rows)
grant usage on schema public to anon, authenticated;
grant select on public.profiles to anon, authenticated;
grant update on public.profiles to authenticated;
grant select on public.moderation_log to authenticated;
grant select, insert, update on public.chess_games to authenticated;

-- live updates (invites, moves, profile changes)
do $$ begin
  begin alter publication supabase_realtime add table public.chess_games; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.profiles; exception when duplicate_object then null; end;
end $$;

-- ---------- storage for pictures ---------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('pending-media', 'pending-media', false, 5242880, array['image/png', 'image/jpeg', 'image/webp']),
  ('public-media', 'public-media', true, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

-- pending pictures: you upload into your own folder; only you and moderators can see them
drop policy if exists "upload own pending picture" on storage.objects;
create policy "upload own pending picture" on storage.objects for insert to authenticated
  with check (bucket_id = 'pending-media' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "see own or moderate pending" on storage.objects;
create policy "see own or moderate pending" on storage.objects for select to authenticated
  using (bucket_id = 'pending-media' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_moderator(auth.uid())));
drop policy if exists "remove own or moderate pending" on storage.objects;
create policy "remove own or moderate pending" on storage.objects for delete to authenticated
  using (bucket_id = 'pending-media' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_moderator(auth.uid())));

-- approved pictures: everyone can view; only moderators put them there
drop policy if exists "moderators publish pictures" on storage.objects;
create policy "moderators publish pictures" on storage.objects for insert to authenticated
  with check (bucket_id = 'public-media' and public.is_moderator(auth.uid()));
drop policy if exists "moderators remove published pictures" on storage.objects;
create policy "moderators remove published pictures" on storage.objects for delete to authenticated
  using (bucket_id = 'public-media' and public.is_moderator(auth.uid()));

-- ---------- part 2: flag, TikTok, friends, messages, posts ----------------------------

-- ---------- profile: flag and TikTok ---------------------------------------------------
alter table public.profiles add column if not exists country text check (country ~ '^[A-Z]{2}$');
alter table public.profiles add column if not exists tiktok text check (char_length(tiktok) <= 40);

-- ---------- friends (a request, then accepted by the other player) -----------------------
create table if not exists public.friendships (
  requester uuid not null references public.profiles (id) on delete cascade,
  addressee uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (requester, addressee),
  check (requester <> addressee)
);
create unique index if not exists friendships_pair on public.friendships (least(requester, addressee), greatest(requester, addressee));
alter table public.friendships enable row level security;
drop policy if exists "see own friendships" on public.friendships;
create policy "see own friendships" on public.friendships for select using (auth.uid() in (requester, addressee));
drop policy if exists "send friend request" on public.friendships;
create policy "send friend request" on public.friendships for insert with check (requester = auth.uid() and status = 'pending');
drop policy if exists "accept friend request" on public.friendships;
create policy "accept friend request" on public.friendships for update using (addressee = auth.uid()) with check (status = 'accepted');
drop policy if exists "remove friendship" on public.friendships;
create policy "remove friendship" on public.friendships for delete using (auth.uid() in (requester, addressee));

-- friend counts are public (the list itself is private to the two players)
create or replace function public.friend_count(uid uuid) returns integer
language sql security definer stable set search_path = public as $$
  select count(*)::int from public.friendships where status = 'accepted' and uid in (requester, addressee);
$$;
grant execute on function public.friend_count(uuid) to anon, authenticated;

-- ---------- private messages ---------------------------------------------------------
create table if not exists public.messages (
  id bigint generated always as identity primary key,
  sender uuid not null references public.profiles (id) on delete cascade,
  recipient uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  check (sender <> recipient)
);
create index if not exists messages_pair on public.messages (least(sender, recipient), greatest(sender, recipient), created_at desc);
create index if not exists messages_unread on public.messages (recipient) where read_at is null;
alter table public.messages enable row level security;
drop policy if exists "read own messages" on public.messages;
create policy "read own messages" on public.messages for select using (auth.uid() in (sender, recipient));
drop policy if exists "send messages" on public.messages;
create policy "send messages" on public.messages for insert with check (sender = auth.uid() and read_at is null);
drop policy if exists "mark messages read" on public.messages;
create policy "mark messages read" on public.messages for update using (recipient = auth.uid());

-- ---------- posts (picture + caption, shown after a moderator approves them) -----------
create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  author uuid not null references public.profiles (id) on delete cascade,
  pending_image text,
  image_path text,
  caption text not null default '' check (char_length(caption) <= 500),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reject_reason text,
  created_at timestamptz not null default now(),
  approved_at timestamptz
);
create index if not exists posts_author on public.posts (author, created_at desc);
alter table public.posts enable row level security;
drop policy if exists "see approved, own or moderated posts" on public.posts;
create policy "see approved, own or moderated posts" on public.posts for select
  using (status = 'approved' or author = auth.uid() or public.is_moderator(auth.uid()));
drop policy if exists "create own post" on public.posts;
create policy "create own post" on public.posts for insert
  with check (author = auth.uid() and status = 'pending' and image_path is null and approved_at is null and reject_reason is null
    and pending_image like (auth.uid()::text || '/post-%'));
drop policy if exists "delete own post" on public.posts;
create policy "delete own post" on public.posts for delete using (author = auth.uid() or public.is_moderator(auth.uid()));

-- people tagged with @nickname in an approved post
create table if not exists public.post_mentions (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
alter table public.post_mentions enable row level security;
drop policy if exists "mentions are visible" on public.post_mentions;
create policy "mentions are visible" on public.post_mentions for select using (true);

alter table public.moderation_log add column if not exists post_id uuid;

create or replace function public.moderate_post(post uuid, approve boolean, new_path text default null, reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare p public.posts;
begin
  if not public.is_moderator(auth.uid()) then raise exception 'moderators only'; end if;
  select * into p from public.posts where id = post for update;
  if not found then raise exception 'post not found'; end if;
  if p.status <> 'pending' then raise exception 'this post was already handled'; end if;
  if approve then
    if new_path is null or new_path not like ('posts/' || p.author::text || '/%') then raise exception 'approved picture must be in posts/<user>/'; end if;
    update public.posts set image_path = new_path, pending_image = null, status = 'approved', approved_at = now(), reject_reason = null where id = post;
    insert into public.post_mentions (post_id, user_id)
      select post, pr.id from public.profiles pr
      where pr.id <> p.author
        and lower(pr.nickname) in (select lower(m[1]) from regexp_matches(p.caption, '@([A-Za-z0-9_.-]{3,24})', 'g') as m)
      on conflict do nothing;
  else
    update public.posts set pending_image = null, status = 'rejected', reject_reason = left(reason, 200) where id = post;
  end if;
  insert into public.moderation_log (moderator, target, kind, approved, reason, post_id) values (auth.uid(), p.author, 'post', approve, left(reason, 200), post);
end $$;
grant execute on function public.moderate_post(uuid, boolean, text, text) to authenticated;

-- authors may also remove the published picture of their own post
drop policy if exists "authors remove own post pictures" on storage.objects;
create policy "authors remove own post pictures" on storage.objects for delete to authenticated
  using (bucket_id = 'public-media' and (storage.foldername(name))[1] = 'posts' and (storage.foldername(name))[2] = auth.uid()::text);

-- ---------- API access and live updates -------------------------------------------------
grant select, insert, delete on public.friendships to authenticated;
grant update (status) on public.friendships to authenticated;
grant select, insert on public.messages to authenticated;
grant update (read_at) on public.messages to authenticated;
grant select on public.posts to anon, authenticated;
grant insert, delete on public.posts to authenticated;
grant select on public.post_mentions to anon, authenticated;

do $$ begin
  begin alter publication supabase_realtime add table public.friendships; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.messages; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.posts; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.post_mentions; exception when duplicate_object then null; end;
end $$;

-- ---------- part 3: followers and moderated descriptions -------------------------------

-- ---------- followers --------------------------------------------------------------------
create table if not exists public.follows (
  follower uuid not null references public.profiles (id) on delete cascade,
  followee uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower, followee),
  check (follower <> followee)
);
create index if not exists follows_followee on public.follows (followee);
alter table public.follows enable row level security;
drop policy if exists "follows are public" on public.follows;
create policy "follows are public" on public.follows for select using (true);
drop policy if exists "follow someone" on public.follows;
create policy "follow someone" on public.follows for insert with check (follower = auth.uid());
drop policy if exists "unfollow" on public.follows;
create policy "unfollow" on public.follows for delete using (follower = auth.uid());
grant select on public.follows to anon, authenticated;
grant insert, delete on public.follows to authenticated;

create or replace function public.follow_counts(uid uuid) returns table (followers integer, following integer)
language sql security definer stable set search_path = public as $$
  select (select count(*)::int from public.follows where followee = uid),
         (select count(*)::int from public.follows where follower = uid);
$$;
grant execute on function public.follow_counts(uuid) to anon, authenticated;

-- ---------- descriptions wait for a moderator, like pictures ---------------------------
alter table public.profiles add column if not exists pending_bio text check (char_length(pending_bio) <= 300);
alter table public.profiles add column if not exists bio_status text not null default 'none' check (bio_status in ('none', 'pending', 'approved', 'rejected'));
alter table public.profiles add column if not exists bio_reject_reason text;

create or replace function public.protect_profile() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  trusted boolean := auth.uid() is null;
  system_change boolean := coalesce(current_setting('purpleos.system', true), '') = 'on';
  is_owner boolean := trusted or exists (select 1 from public.profiles where id = auth.uid() and role = 'owner');
begin
  if tg_op = 'INSERT' then
    if not trusted then
      new.role := 'user';
      new.avatar_path := null; new.banner_path := null; new.pending_avatar := null; new.pending_banner := null;
      new.avatar_status := 'none'; new.banner_status := 'none';
      new.discord_id := null; new.discord_username := null;
      new.bio := ''; new.pending_bio := null; new.bio_status := 'none';
    end if;
    return new;
  end if;

  if new.role is distinct from old.role and not is_owner then
    raise exception 'only the owner can change roles';
  end if;
  if old.role = 'owner' and new.role <> 'owner' and not trusted then
    raise exception 'the owner role can only be changed in the SQL Editor';
  end if;

  if not (trusted or system_change) then
    -- approved pictures: you may only remove yours, never set one yourself
    if new.avatar_path is distinct from old.avatar_path and new.avatar_path is not null then raise exception 'avatars are approved by moderators'; end if;
    if new.banner_path is distinct from old.banner_path and new.banner_path is not null then raise exception 'banners are approved by moderators'; end if;
    if new.discord_id is distinct from old.discord_id or new.discord_username is distinct from old.discord_username then
      raise exception 'Discord is linked through a Discord login';
    end if;
    new.avatar_reject_reason := old.avatar_reject_reason;
    new.banner_reject_reason := old.banner_reject_reason;
    new.bio_reject_reason := old.bio_reject_reason;
    -- a newly submitted picture always waits for a moderator
    if new.pending_avatar is distinct from old.pending_avatar then
      new.avatar_status := case when new.pending_avatar is not null then 'pending' when new.avatar_path is not null then 'approved' else 'none' end;
      if new.pending_avatar is not null then new.avatar_reject_reason := null; end if;
    else
      new.avatar_status := case when new.avatar_path is null and old.avatar_status = 'approved' then 'none' else old.avatar_status end;
    end if;
    if new.pending_banner is distinct from old.pending_banner then
      new.banner_status := case when new.pending_banner is not null then 'pending' when new.banner_path is not null then 'approved' else 'none' end;
      if new.pending_banner is not null then new.banner_reject_reason := null; end if;
    else
      new.banner_status := case when new.banner_path is null and old.banner_status = 'approved' then 'none' else old.banner_status end;
    end if;
    -- a new description waits for a moderator too (clearing it is immediate)
    if new.bio is distinct from old.bio then
      if coalesce(new.bio, '') = '' then
        new.bio := ''; new.pending_bio := null; new.bio_status := 'none';
      else
        new.pending_bio := new.bio; new.bio := old.bio; new.bio_status := 'pending'; new.bio_reject_reason := null;
      end if;
    elsif new.pending_bio is distinct from old.pending_bio then
      new.bio_status := case when new.pending_bio is not null then 'pending' when new.bio <> '' then 'approved' else 'none' end;
      if new.pending_bio is not null then new.bio_reject_reason := null; end if;
    else
      new.bio_status := old.bio_status;
    end if;
  end if;
  new.updated_at := now();
  return new;
end $$;

create or replace function public.moderate(target uuid, kind text, approve boolean, new_path text default null, reason text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_moderator(auth.uid()) then raise exception 'moderators only'; end if;
  if kind not in ('avatar', 'banner', 'bio') then raise exception 'unknown kind %', kind; end if;
  if approve and kind <> 'bio' and (new_path is null or new_path not like (kind || 's/' || target::text || '/%')) then
    raise exception 'approved picture must be in %s/<user>/', kind;
  end if;
  perform set_config('purpleos.system', 'on', true);
  if kind = 'avatar' then
    if approve then
      update public.profiles set avatar_path = new_path, pending_avatar = null, avatar_status = 'approved', avatar_reject_reason = null where id = target;
    else
      update public.profiles set pending_avatar = null, avatar_status = 'rejected', avatar_reject_reason = left(reason, 200) where id = target;
    end if;
  elsif kind = 'banner' then
    if approve then
      update public.profiles set banner_path = new_path, pending_banner = null, banner_status = 'approved', banner_reject_reason = null where id = target;
    else
      update public.profiles set pending_banner = null, banner_status = 'rejected', banner_reject_reason = left(reason, 200) where id = target;
    end if;
  else
    if approve then
      update public.profiles set bio = coalesce(pending_bio, bio), pending_bio = null, bio_status = 'approved', bio_reject_reason = null where id = target;
    else
      update public.profiles set pending_bio = null, bio_status = 'rejected', bio_reject_reason = left(reason, 200) where id = target;
    end if;
  end if;
  insert into public.moderation_log (moderator, target, kind, approved, reason) values (auth.uid(), target, kind, approve, left(reason, 200));
  perform set_config('purpleos.system', 'off', true);
end $$;
grant execute on function public.moderate(uuid, text, boolean, text, text) to authenticated;

do $$ begin
  begin alter publication supabase_realtime add table public.follows; exception when duplicate_object then null; end;
end $$;

-- =====================================================================================
-- AFTER you have registered "PurpleDev" in PurpleOS, run this one line to become the owner:
--   update public.profiles set role = 'owner' where lower(nickname) = 'purpledev';
-- To make someone a moderator (you can also do it from PurpleOS as the owner):
--   update public.profiles set role = 'moderator' where lower(nickname) = 'their_nick';
-- =====================================================================================
