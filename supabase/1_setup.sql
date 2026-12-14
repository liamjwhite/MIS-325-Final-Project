-- LinksLog database setup. Run once in the Supabase SQL Editor.

-- ---------- Tables ----------
create table public.courses (
  id text primary key check (char_length(id) <= 60),
  name text not null check (char_length(name) between 1 and 160),
  city text check (char_length(city) <= 80),
  state text not null check (state ~ '^[A-Z]{2}$'),
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  par int check (par between 9 and 200),
  type text check (char_length(type) <= 40),
  created_at timestamptz not null default now()
);
create index courses_state_idx on public.courses (state, name);

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 40),
  bio text check (char_length(bio) <= 160),
  home_course_id text references public.courses on delete set null,
  handicap numeric(3,1) check (handicap between -10 and 54),
  avatar_path text,
  created_at timestamptz not null default now()
);

create table public.logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  course_id text not null references public.courses,
  played_on date not null,
  rating int not null check (rating between 1 and 5),
  caption text check (char_length(caption) <= 280),
  tags text[] not null default '{}' check (cardinality(tags) <= 5),
  score int check (score between 18 and 250),
  photo_path text,
  created_at timestamptz not null default now()
);
create index logs_user_idx on public.logs (user_id, created_at desc);
create index logs_course_idx on public.logs (course_id, played_on desc);

create table public.follows (
  follower_id uuid not null default auth.uid() references public.profiles on delete cascade,
  following_id uuid not null references public.profiles on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id),
  check (follower_id <> following_id)
);

create table public.likes (
  log_id uuid not null references public.logs on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  primary key (log_id, user_id)
);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  log_id uuid not null references public.logs on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  body text not null check (char_length(body) between 1 and 280),
  created_at timestamptz not null default now()
);
create index comments_log_idx on public.comments (log_id, created_at);

create table public.bucket_list (
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  course_id text not null references public.courses,
  created_at timestamptz not null default now(),
  primary key (user_id, course_id)
);

create table public.user_badges (
  user_id uuid not null references public.profiles on delete cascade,
  badge_id text not null,
  earned_at timestamptz not null default now(),
  primary key (user_id, badge_id)
);

create table public.invites (
  id uuid primary key default gen_random_uuid(),
  from_user uuid not null default auth.uid() references public.profiles on delete cascade,
  to_user uuid not null references public.profiles on delete cascade,
  course_id text not null references public.courses,
  play_on date,
  message text check (char_length(message) <= 200),
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  check (from_user <> to_user)
);

create view public.course_stats with (security_invoker = true) as
  select course_id, round(avg(rating), 1) as avg_rating, count(*)::int as log_count
  from public.logs group by course_id;

-- ---------- Create a profile for every new account ----------
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), 'New golfer'), 40));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Accounts created before this script ran still need a profile.
insert into public.profiles (id, display_name)
  select id, left(coalesce(nullif(trim(raw_user_meta_data ->> 'display_name'), ''), 'New golfer'), 40)
  from auth.users
  on conflict (id) do nothing;

-- ---------- Badges: recalculated whenever a log changes ----------
create function public.recalc_badges() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := coalesce(new.user_id, old.user_id);
  n_courses int; n_states int; n_photos int; n_repeat int;
  earned text[];
begin
  if not exists (select 1 from public.profiles where id = uid) then return null; end if;

  select count(distinct l.course_id), count(distinct c.state), count(l.photo_path)
    into n_courses, n_states, n_photos
    from public.logs l join public.courses c on c.id = l.course_id where l.user_id = uid;
  select coalesce(max(n), 0) into n_repeat
    from (select count(*) n from public.logs where user_id = uid group by course_id) t;

  earned := array_remove(array[
    case when n_courses >= 1  then 'first_stamp' end,
    case when n_courses >= 5  then 'five_courses' end,
    case when n_courses >= 10 then 'ten_courses' end,
    case when n_courses >= 25 then 'twenty_five_courses' end,
    case when n_states >= 2   then 'two_states' end,
    case when n_states >= 5   then 'five_states' end,
    case when n_repeat >= 3   then 'regular' end,
    case when n_photos >= 3   then 'shutterbug' end
  ], null);

  delete from public.user_badges where user_id = uid and badge_id <> all (earned);
  insert into public.user_badges (user_id, badge_id)
    select uid, unnest(earned) on conflict do nothing;
  return null;
end $$;
create trigger logs_recalc_badges after insert or update or delete on public.logs
  for each row execute function public.recalc_badges();

revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.recalc_badges() from public, anon, authenticated;

-- ---------- Security: signed-in users can read; people change only their own data ----------
alter table public.courses enable row level security;
alter table public.profiles enable row level security;
alter table public.logs enable row level security;
alter table public.follows enable row level security;
alter table public.likes enable row level security;
alter table public.comments enable row level security;
alter table public.bucket_list enable row level security;
alter table public.user_badges enable row level security;
alter table public.invites enable row level security;

revoke all on public.courses, public.profiles, public.logs, public.follows, public.likes,
  public.comments, public.bucket_list, public.user_badges, public.invites, public.course_stats
  from anon, authenticated;
grant usage on schema public to authenticated;
grant select on public.courses, public.profiles, public.logs, public.follows, public.likes,
  public.comments, public.bucket_list, public.user_badges, public.invites, public.course_stats
  to authenticated;
grant insert on public.courses to authenticated;
grant update (display_name, bio, home_course_id, handicap, avatar_path) on public.profiles to authenticated;
grant insert, delete on public.logs, public.follows, public.likes, public.comments,
  public.bucket_list, public.invites to authenticated;
grant update (course_id, played_on, rating, caption, tags, score, photo_path) on public.logs to authenticated;
grant update (status) on public.invites to authenticated;

create policy "read" on public.courses for select to authenticated using (true);
create policy "cache new courses" on public.courses for insert to authenticated with check (true);

create policy "read" on public.profiles for select to authenticated using (true);
create policy "update own" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "read" on public.logs for select to authenticated using (true);
create policy "insert own" on public.logs for insert to authenticated with check (user_id = (select auth.uid()));
create policy "update own" on public.logs for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "delete own" on public.logs for delete to authenticated using (user_id = (select auth.uid()));

create policy "read" on public.follows for select to authenticated using (true);
create policy "insert own" on public.follows for insert to authenticated with check (follower_id = (select auth.uid()));
create policy "delete own" on public.follows for delete to authenticated using (follower_id = (select auth.uid()));

create policy "read" on public.likes for select to authenticated using (true);
create policy "insert own" on public.likes for insert to authenticated with check (user_id = (select auth.uid()));
create policy "delete own" on public.likes for delete to authenticated using (user_id = (select auth.uid()));

create policy "read" on public.comments for select to authenticated using (true);
create policy "insert own" on public.comments for insert to authenticated with check (user_id = (select auth.uid()));
create policy "delete own" on public.comments for delete to authenticated using (user_id = (select auth.uid()));

create policy "read" on public.bucket_list for select to authenticated using (true);
create policy "insert own" on public.bucket_list for insert to authenticated with check (user_id = (select auth.uid()));
create policy "delete own" on public.bucket_list for delete to authenticated using (user_id = (select auth.uid()));

create policy "read" on public.user_badges for select to authenticated using (true);

create policy "read own invites" on public.invites for select to authenticated
  using ((select auth.uid()) in (from_user, to_user));
create policy "send" on public.invites for insert to authenticated
  with check (from_user = (select auth.uid()) and status = 'pending');
create policy "recipient responds" on public.invites for update to authenticated
  using (to_user = (select auth.uid())) with check (to_user = (select auth.uid()));
create policy "sender cancels" on public.invites for delete to authenticated
  using (from_user = (select auth.uid()));

-- ---------- Photo storage (2 MB images; each user writes only to their own folder) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "photos: read own" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "photos: upload own" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "photos: delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
