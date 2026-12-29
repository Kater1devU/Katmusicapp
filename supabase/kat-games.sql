-- Kat: phòng chơi hai người (Caro).
-- Dán cả file vào Supabase → SQL Editor → Run, một lần. Chạy lại cũng không mất gì. Cần chạy kat.sql trước.
-- Không ai đọc hay sửa thẳng được bảng này: mọi việc đi qua các hàm bên dưới, và hàm tự kiểm tra ai đang hỏi,
-- tới lượt ai, ô còn trống không, đã thắng chưa. Người không ở trong phòng không thấy gì.

create table if not exists public.kat_rooms (
  id       uuid primary key default gen_random_uuid(),
  code     text not null unique,
  game     text not null default 'caro',
  rule     text not null default 'open' check (rule in ('open', 'block2')), -- block2: năm quân bị chặn hai đầu thì không tính
  p0       uuid not null references auth.users (id) on delete cascade,      -- người tạo phòng
  p1       uuid references auth.users (id) on delete cascade,
  n0       text not null default '' check (length(n0) <= 24),
  n1       text not null default '' check (length(n1) <= 24),
  face0    smallint not null default 0 check (face0 in (0, 1)),             -- nhân vật của người tạo; người kia lấy nhân vật còn lại
  round    int not null default 1,
  starter  smallint not null default 0,
  moves    smallint[] not null default '{}',                                -- ô 0..224, theo thứ tự đánh
  winner   smallint,                                                        -- 0, 1; 2 = hoà
  how      text,                                                            -- line, resign, draw
  line     smallint[],
  score0   int not null default 0,
  score1   int not null default 0,
  again    smallint not null default 0,                                     -- ai đã bấm ván mới: 1, 2, cả hai = 3
  gone     smallint not null default 0,                                     -- ai đã rời phòng
  seen0    timestamptz not null default now(),
  seen1    timestamptz not null default now(),
  v        bigint not null default 1,                                       -- tăng mỗi khi có gì đổi
  moved_at timestamptz not null default now()
);
create index if not exists kat_rooms_p0 on public.kat_rooms (p0);
create index if not exists kat_rooms_p1 on public.kat_rooms (p1);
create index if not exists kat_rooms_moved on public.kat_rooms (moved_at);
alter table public.kat_rooms enable row level security; -- không có luật nào: chỉ các hàm bên dưới đụng tới được

-- Nước cuối có tạo thành năm quân không. Trả về các ô của hàng đó, hoặc null
create or replace function public.kat_caro_line(moves smallint[], rule text)
returns smallint[] language plpgsql immutable set search_path = '' as $$
declare
  n int := coalesce(array_length(moves, 1), 0);
  who int[] := array_fill(0, array[225]); -- 0 trống, 1 của người vừa đánh, 2 của người kia
  c int; x0 int; y0 int; x int; y int; d int; s int; blocked int; run smallint[];
  dx int[] := array[1, 0, 1, 1]; dy int[] := array[0, 1, 1, -1];
begin
  if n < 9 then return null; end if;
  for i in 1..n loop who[moves[i] + 1] := case when (n - i) % 2 = 0 then 1 else 2 end; end loop;
  c := moves[n]; x0 := c % 15; y0 := c / 15;
  for d in 1..4 loop
    run := array[c]::smallint[]; blocked := 0;
    foreach s in array array[1, -1] loop
      x := x0 + dx[d] * s; y := y0 + dy[d] * s;
      while x between 0 and 14 and y between 0 and 14 and who[y * 15 + x + 1] = 1 loop
        run := run || (y * 15 + x)::smallint; x := x + dx[d] * s; y := y + dy[d] * s;
      end loop;
      if x between 0 and 14 and y between 0 and 14 and who[y * 15 + x + 1] = 2 then blocked := blocked + 1; end if;
    end loop;
    if array_length(run, 1) >= 5 and (rule = 'open' or blocked < 2) then return run; end if;
  end loop;
  return null;
end $$;

-- Phòng dưới mắt của một người trong phòng
create or replace function public.kat_room_view(r public.kat_rooms, me uuid)
returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'id', r.id, 'code', r.code, 'game', r.game, 'rule', r.rule, 'me', case when r.p0 = me then 0 else 1 end,
    'names', jsonb_build_array(r.n0, r.n1), 'full', r.p1 is not null, 'face0', r.face0,
    'round', r.round, 'starter', r.starter, 'moves', to_jsonb(r.moves), 'winner', r.winner, 'how', r.how, 'line', to_jsonb(r.line),
    'score', jsonb_build_array(r.score0, r.score1), 'again', r.again, 'gone', r.gone, 'v', r.v,
    'away', extract(epoch from clock_timestamp() - case when r.p0 = me then r.seen1 else r.seen0 end)::int)
$$;

create or replace function public.kat_room_open(name text, rule text default 'open', face int default 0)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  abc text := 'ABCDEFGHJKLMNPQRTUVWXYZ2346789'; -- không có chữ và số dễ nhìn nhầm
  b bytea; c text; r public.kat_rooms;
begin
  if me is null then raise exception 'chưa đăng nhập' using errcode = '28000'; end if;
  delete from public.kat_rooms k where k.moved_at < now() - interval '3 days' or (k.p0 = me and k.p1 is null);
  -- mỗi người giữ tối đa 10 phòng: phòng cũ nhất nhường chỗ
  delete from public.kat_rooms k where k.id in (select o.id from public.kat_rooms o where o.p0 = me order by o.moved_at desc offset 9);
  for i in 1..20 loop
    b := decode(replace(gen_random_uuid()::text, '-', ''), 'hex'); c := '';
    for j in 0..5 loop c := c || substr(abc, get_byte(b, j) % 30 + 1, 1); end loop;
    insert into public.kat_rooms (code, rule, p0, n0, face0) values (c, kat_room_open.rule, me, left(trim(kat_room_open.name), 24), kat_room_open.face)
      on conflict (code) do nothing returning * into r;
    exit when r.id is not null;
  end loop;
  return public.kat_room_view(r, me);
end $$;

create or replace function public.kat_room_join(code text, name text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); r public.kat_rooms;
begin
  if me is null then raise exception 'chưa đăng nhập' using errcode = '28000'; end if;
  select * into r from public.kat_rooms k where k.code = upper(regexp_replace(kat_room_join.code, '[^A-Za-z0-9]', '', 'g')) for update;
  if r.id is null then return jsonb_build_object('error', 'none'); end if;
  if me = r.p0 or me = r.p1 then -- vào lại
    update public.kat_rooms k set gone = k.gone & (case when me = r.p0 then 2 else 1 end),
      seen0 = case when me = r.p0 then now() else k.seen0 end, seen1 = case when me = r.p1 then now() else k.seen1 end, v = k.v + 1
      where k.id = r.id returning * into r;
  elsif r.p1 is null then
    update public.kat_rooms k set p1 = me, n1 = left(trim(kat_room_join.name), 24), seen1 = now(), v = k.v + 1, moved_at = now() where k.id = r.id returning * into r;
  else
    return jsonb_build_object('error', 'full');
  end if;
  return public.kat_room_view(r, me);
end $$;

-- Lấy phòng để sửa; null nếu người hỏi không ở trong đó
create or replace function public.kat_room_mine(room uuid, me uuid)
returns public.kat_rooms language sql set search_path = '' as $$
  select * from public.kat_rooms k where k.id = room and me is not null and (k.p0 = me or k.p1 = me) for update
$$;

create or replace function public.kat_room_state(room uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); r public.kat_rooms;
begin
  r := public.kat_room_mine(room, me);
  if r.id is null then return jsonb_build_object('error', 'none'); end if;
  update public.kat_rooms k set seen0 = case when me = k.p0 then now() else k.seen0 end, seen1 = case when me = k.p1 then now() else k.seen1 end where k.id = r.id;
  return public.kat_room_view(r, me);
end $$;

-- Đánh một nước. n = số nước đã có trên bàn lúc bấm: gửi lại vì rớt mạng thì không bị đánh hai lần
create or replace function public.kat_room_play(room uuid, round int, n int, cell int)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid(); r public.kat_rooms; side int; len int; l smallint[];
begin
  r := public.kat_room_mine(room, me);
  if r.id is null then return jsonb_build_object('error', 'none'); end if;
  side := case when r.p0 = me then 0 else 1 end;
  len := coalesce(array_length(r.moves, 1), 0);
  if r.p1 is null or r.winner is not null or r.round <> kat_room_play.round or len <> kat_room_play.n
     or (r.starter + len) % 2 <> side or kat_room_play.cell not between 0 and 224 or kat_room_play.cell = any (r.moves) then
    return public.kat_room_view(r, me); -- không phải lúc: người chơi nhận lại bàn cờ đúng
  end if;
  r.moves := r.moves || kat_room_play.cell::smallint;
  l := public.kat_caro_line(r.moves, r.rule);
  update public.kat_rooms k set
    moves = r.moves, line = l,
    winner = case when l is not null then side when len = 224 then 2 end,
    how = case when l is not null then 'line' when len = 224 then 'draw' end,
    score0 = k.score0 + (l is not null and side = 0)::int, score1 = k.score1 + (l is not null and side = 1)::int,
    seen0 = case when side = 0 then now() else k.seen0 end, seen1 = case when side = 1 then now() else k.seen1 end,
    v = k.v + 1, moved_at = now()
    where k.id = r.id returning * into r;
  return public.kat_room_view(r, me);
end $$;

create or replace function public.kat_room_resign(room uuid, round int)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); r public.kat_rooms; side int;
begin
  r := public.kat_room_mine(room, me);
  if r.id is null then return jsonb_build_object('error', 'none'); end if;
  side := case when r.p0 = me then 0 else 1 end;
  if r.p1 is not null and r.winner is null and r.round = kat_room_resign.round and array_length(r.moves, 1) > 0 then
    update public.kat_rooms k set winner = 1 - side, how = 'resign', score0 = k.score0 + (side = 1)::int, score1 = k.score1 + (side = 0)::int, v = k.v + 1, moved_at = now()
      where k.id = r.id returning * into r;
  end if;
  return public.kat_room_view(r, me);
end $$;

-- Ván mới khi cả hai cùng bấm; người đi trước đổi phiên
create or replace function public.kat_room_again(room uuid, round int)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); r public.kat_rooms; mine int;
begin
  r := public.kat_room_mine(room, me);
  if r.id is null then return jsonb_build_object('error', 'none'); end if;
  mine := case when r.p0 = me then 1 else 2 end;
  if r.winner is not null and r.round = kat_room_again.round then
    if (r.again | mine) = 3 then
      update public.kat_rooms k set round = k.round + 1, starter = 1 - k.starter, moves = '{}', winner = null, how = null, line = null, again = 0, v = k.v + 1, moved_at = now()
        where k.id = r.id returning * into r;
    elsif (r.again & mine) = 0 then
      update public.kat_rooms k set again = k.again | mine, v = k.v + 1, moved_at = now() where k.id = r.id returning * into r;
    end if;
  end if;
  return public.kat_room_view(r, me);
end $$;

-- Rời phòng. Vào lại được bằng mã cũ, trừ khi cả hai đã rời
create or replace function public.kat_room_leave(room uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); r public.kat_rooms; mine int;
begin
  r := public.kat_room_mine(room, me);
  if r.id is null then return jsonb_build_object('error', 'none'); end if;
  mine := case when r.p0 = me then 1 else 2 end;
  if r.p1 is null or (r.gone | mine) = 3 then
    delete from public.kat_rooms k where k.id = r.id;
  else
    update public.kat_rooms k set gone = k.gone | mine, v = k.v + 1 where k.id = r.id;
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- Chỉ người đã đăng nhập gọi được, và chỉ gọi được những hàm này
revoke all on public.kat_rooms from public, anon, authenticated;
revoke all on function public.kat_caro_line(smallint[], text), public.kat_room_view(public.kat_rooms, uuid), public.kat_room_mine(uuid, uuid) from public, anon, authenticated;
revoke all on function public.kat_room_open(text, text, int), public.kat_room_join(text, text), public.kat_room_state(uuid), public.kat_room_play(uuid, int, int, int),
  public.kat_room_resign(uuid, int), public.kat_room_again(uuid, int), public.kat_room_leave(uuid) from public, anon, authenticated;
grant execute on function public.kat_room_open(text, text, int), public.kat_room_join(text, text), public.kat_room_state(uuid), public.kat_room_play(uuid, int, int, int),
  public.kat_room_resign(uuid, int), public.kat_room_again(uuid, int), public.kat_room_leave(uuid) to authenticated;

notify pgrst, 'reload schema';

select 'Kat: phòng chơi đã sẵn sàng' as ket_qua;
