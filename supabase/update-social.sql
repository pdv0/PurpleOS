-- =====================================================================================
-- PurpleOS online, part 2: country flag, TikTok, friends, private messages,
-- posts (moderated, with @mentions). Safe to run again. setup.sql already contains it.
-- =====================================================================================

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
