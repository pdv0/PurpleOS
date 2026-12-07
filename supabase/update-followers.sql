-- =====================================================================================
-- PurpleOS online, part 3: followers and moderated profile descriptions.
-- Safe to run again. setup.sql already contains it.
-- =====================================================================================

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
