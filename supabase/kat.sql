-- Kat: nơi giữ dữ liệu chung giữa điện thoại và máy tính.
-- Dán cả file vào Supabase → SQL Editor → Run. Chạy lại nhiều lần cũng không mất dữ liệu.
-- Mỗi người một tài khoản và chỉ đọc, ghi được dữ liệu của chính mình.

create sequence if not exists public.kat_seq;

-- Bài đã thích, playlist, album và nghệ sĩ đã lưu, vài cài đặt chung (đếm ngày yêu, chuỗi ngày...)
create table if not exists public.kat_items (
  owner      uuid    not null default auth.uid() references auth.users (id) on delete cascade,
  kind       text    not null check (kind in ('liked', 'playlist', 'saved', 'kv')),
  id         text    not null check (length(id) between 1 and 300),
  data       jsonb   not null default '{}'::jsonb check (octet_length(data::text) < 3000000),
  changed_at bigint  not null,               -- lúc sửa, mili giây, theo máy đã sửa: bản sửa sau thắng
  gone       boolean not null default false, -- đã xoá: máy kia cần biết để xoá theo
  seq        bigint  not null default nextval('public.kat_seq'),
  primary key (owner, kind, id)
);
create index if not exists kat_items_seq on public.kat_items (owner, seq);

-- Tên bài, ca sĩ, ảnh bìa: giữ một lần, lịch sử nghe chỉ trỏ tới
create table if not exists public.kat_tracks (
  owner    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id       text not null check (length(id) between 1 and 200),
  title    text not null check (length(title) < 1000),
  artist   text not null default '' check (length(artist) < 1000),
  album    text check (length(album) < 1000),
  duration real not null default 0,
  thumb    text check (length(thumb) < 2000),
  primary key (owner, id)
);

-- Lịch sử nghe: mỗi lần nghe một dòng
create table if not exists public.kat_plays (
  owner     uuid   not null default auth.uid() references auth.users (id) on delete cascade,
  played_at bigint not null,
  track_id  text   not null,
  secs      real,
  ctx       jsonb  not null default '{}'::jsonb check (octet_length(ctx::text) < 4000),
  seq       bigint not null default nextval('public.kat_seq'),
  primary key (owner, played_at, track_id)
);
create index if not exists kat_plays_seq on public.kat_plays (owner, seq);

-- Ai chỉ thấy của người nấy
alter table public.kat_items  enable row level security;
alter table public.kat_tracks enable row level security;
alter table public.kat_plays  enable row level security;

drop policy if exists kat_own on public.kat_items;
drop policy if exists kat_own on public.kat_tracks;
drop policy if exists kat_own on public.kat_plays;
create policy kat_own on public.kat_items  for all to authenticated using ((select auth.uid()) = owner) with check ((select auth.uid()) = owner);
create policy kat_own on public.kat_tracks for all to authenticated using ((select auth.uid()) = owner) with check ((select auth.uid()) = owner);
create policy kat_own on public.kat_plays  for all to authenticated using ((select auth.uid()) = owner) with check ((select auth.uid()) = owner);

-- Gửi lên. Trả về số dòng thật sự được ghi
create or replace function public.kat_push(items jsonb default '[]', tracks jsonb default '[]', plays jsonb default '[]')
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  me  uuid   := auth.uid();
  now_ms bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  n_items int; n_plays int;
begin
  if me is null then raise exception 'chưa đăng nhập' using errcode = '28000'; end if;
  if jsonb_array_length(items) > 500 or jsonb_array_length(tracks) > 1000 or jsonb_array_length(plays) > 1000 then
    raise exception 'gửi quá nhiều trong một lần' using errcode = '54000';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text, 0)); -- hai máy cùng gửi thì lần lượt từng máy

  insert into public.kat_items as t (owner, kind, id, data, changed_at, gone)
  select distinct on (x.kind, x.id) me, x.kind, x.id, coalesce(x.data, '{}'::jsonb), least(x.changed_at, now_ms + 60000), coalesce(x.gone, false)
  from jsonb_to_recordset(items) as x(kind text, id text, data jsonb, changed_at bigint, gone boolean)
  order by x.kind, x.id, x.changed_at desc
  on conflict (owner, kind, id) do update
    set data = excluded.data, changed_at = excluded.changed_at, gone = excluded.gone, seq = nextval('public.kat_seq')
    where excluded.changed_at > t.changed_at;
  get diagnostics n_items = row_count;

  insert into public.kat_tracks as t (owner, id, title, artist, album, duration, thumb)
  select distinct on (x.id) me, x.id, x.title, coalesce(x.artist, ''), x.album, coalesce(x.duration, 0), x.thumb
  from jsonb_to_recordset(tracks) as x(id text, title text, artist text, album text, duration real, thumb text)
  order by x.id
  on conflict (owner, id) do update
    set title = excluded.title, artist = excluded.artist, album = coalesce(excluded.album, t.album),
        duration = case when excluded.duration > 0 then excluded.duration else t.duration end, thumb = coalesce(excluded.thumb, t.thumb)
    where (t.title, t.artist, t.thumb, t.duration) is distinct from (excluded.title, excluded.artist, excluded.thumb, excluded.duration);

  insert into public.kat_plays as t (owner, played_at, track_id, secs, ctx)
  select distinct on (x.played_at, x.track_id) me, x.played_at, x.track_id, x.secs, coalesce(x.ctx, '{}'::jsonb)
  from jsonb_to_recordset(plays) as x(played_at bigint, track_id text, secs real, ctx jsonb)
  order by x.played_at, x.track_id, x.secs desc nulls last
  on conflict (owner, played_at, track_id) do update
    set secs = excluded.secs, seq = nextval('public.kat_seq')
    where excluded.secs is not null and (t.secs is null or excluded.secs > t.secs);
  get diagnostics n_plays = row_count;

  -- Ai cũng đăng ký được, nên mỗi tài khoản có mức tối đa: một người không làm đầy chỗ của mọi người.
  -- 200.000 lần nghe là hơn 5 năm, mỗi ngày 100 bài
  if n_items > 0 and (select count(*) > 8000 or coalesce(sum(pg_column_size(data)), 0) > 25000000 from public.kat_items where owner = me)
     or n_plays > 0 and (select count(*) > 200000 from public.kat_plays where owner = me)
     or jsonb_array_length(tracks) > 0 and (select count(*) > 60000 from public.kat_tracks where owner = me) then
    raise exception 'tài khoản đã đầy' using errcode = '53400';
  end if;

  return jsonb_build_object('items', n_items, 'plays', n_plays);
end $$;

-- Lấy về những gì mới hơn lần trước
create or replace function public.kat_pull(items_after bigint default 0, plays_after bigint default 0, lim int default 500)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare
  me uuid := auth.uid();
  n int := least(greatest(lim, 1), 1000);
  i jsonb; p jsonb; k jsonb;
begin
  if me is null then raise exception 'chưa đăng nhập' using errcode = '28000'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('kind', x.kind, 'id', x.id, 'data', x.data, 'changed_at', x.changed_at, 'gone', x.gone, 'seq', x.seq) order by x.seq), '[]')
    into i from (select * from public.kat_items where owner = me and seq > items_after order by seq limit n) x;
  select coalesce(jsonb_agg(jsonb_build_object('played_at', x.played_at, 'track_id', x.track_id, 'secs', x.secs, 'ctx', x.ctx, 'seq', x.seq) order by x.seq), '[]')
    into p from (select * from public.kat_plays where owner = me and seq > plays_after order by seq limit n) x;
  select coalesce(jsonb_agg(to_jsonb(t) - 'owner'), '[]')
    into k from public.kat_tracks t where t.owner = me and t.id in (select e ->> 'track_id' from jsonb_array_elements(p) e);
  return jsonb_build_object('items', i, 'plays', p, 'tracks', k, 'more', jsonb_array_length(i) = n or jsonb_array_length(p) = n);
end $$;

-- Xoá sạch dữ liệu của chính mình trên Supabase (dữ liệu trong máy vẫn còn)
create or replace function public.kat_wipe() returns void language sql security invoker set search_path = '' as $$
  delete from public.kat_items  where owner = (select auth.uid());
  delete from public.kat_plays  where owner = (select auth.uid());
  delete from public.kat_tracks where owner = (select auth.uid());
$$;

-- Chỉ người đã đăng nhập mới dùng được; người lạ không có quyền gì
revoke all on public.kat_items, public.kat_tracks, public.kat_plays from public, anon, authenticated;
revoke all on sequence public.kat_seq from public, anon, authenticated;
revoke all on function public.kat_push(jsonb, jsonb, jsonb), public.kat_pull(bigint, bigint, int), public.kat_wipe() from public, anon, authenticated;
grant select, insert, update, delete on public.kat_items, public.kat_tracks, public.kat_plays to authenticated;
grant usage on sequence public.kat_seq to authenticated;
grant execute on function public.kat_push(jsonb, jsonb, jsonb), public.kat_pull(bigint, bigint, int), public.kat_wipe() to authenticated;

notify pgrst, 'reload schema';

select 'Kat: đã tạo xong ' || count(*) || ' bảng' as ket_qua from information_schema.tables where table_schema = 'public' and table_name in ('kat_items', 'kat_tracks', 'kat_plays');
