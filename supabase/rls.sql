-- ============================================================
-- 我们的小宠物 · RLS / 权限 / Realtime
-- 可重复执行（policy 先 drop 再 create）
-- ============================================================

alter table rooms enable row level security;
alter table players enable row level security;
alter table care_tasks enable row level security;
alter table care_submissions enable row level security;
alter table pet_diaries enable row level security;
alter table messages enable row level security;
alter table unlocks enable row level security;

-- rooms：房间成员可读
drop policy if exists rooms_select_member on rooms;
create policy rooms_select_member on rooms
for select using (is_room_member(id));

-- players：房间成员可读
drop policy if exists players_select_member on players;
create policy players_select_member on players
for select using (is_room_member(room_id));

-- care_tasks：房间成员可读
drop policy if exists tasks_select_member on care_tasks;
create policy tasks_select_member on care_tasks
for select using (is_room_member(room_id));

-- care_submissions：房间成员可读（聊天任务需要看到对方写的那句话）
drop policy if exists submissions_select_member on care_submissions;
create policy submissions_select_member on care_submissions
for select using (is_room_member(room_id));

-- pet_diaries：房间成员可读
drop policy if exists diaries_select_member on pet_diaries;
create policy diaries_select_member on pet_diaries
for select using (is_room_member(room_id));

-- unlocks：房间成员可读
drop policy if exists unlocks_select_member on unlocks;
create policy unlocks_select_member on unlocks
for select using (is_room_member(room_id));

-- messages：房间成员可读，可发自己的留言
drop policy if exists messages_select_member on messages;
create policy messages_select_member on messages
for select using (is_room_member(room_id));

drop policy if exists messages_insert_member on messages;
create policy messages_insert_member on messages
for insert with check (
  is_room_member(room_id)
  and player_id in (
    select id from players
    where user_id = auth.uid()
      and room_id = messages.room_id
  )
);

-- ---------- 权限 ----------
-- 收回 public 执行权限
revoke all on function generate_room_code() from public;
revoke all on function create_day_tasks(uuid, int) from public;

-- 前端可调用的 RPC
revoke all on function create_room(text, text, text, text) from public;
revoke all on function join_room(text, text) from public;
revoke all on function room_seats(text) from public;
revoke all on function claim_seat(text, text) from public;
revoke all on function start_game(uuid) from public;
revoke all on function submit_care(uuid, text, text) from public;
revoke all on function settle_day(uuid, int) from public;
revoke all on function next_day(uuid) from public;

grant execute on function create_room(text, text, text, text) to authenticated;
grant execute on function join_room(text, text) to authenticated;
grant execute on function room_seats(text) to authenticated;
grant execute on function claim_seat(text, text) to authenticated;
grant execute on function start_game(uuid) to authenticated;
grant execute on function submit_care(uuid, text, text) to authenticated;
grant execute on function settle_day(uuid, int) to authenticated;
grant execute on function next_day(uuid) to authenticated;

-- RLS 辅助函数
revoke all on function is_room_member(uuid) from public;
grant execute on function is_room_member(uuid) to authenticated;

-- 表权限
grant select on rooms, players, care_tasks, care_submissions, pet_diaries, messages, unlocks
  to authenticated;
grant insert on messages to authenticated;

-- ---------- Realtime ----------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime
        add table rooms, players, care_tasks, care_submissions, pet_diaries, messages;
    exception
      when duplicate_object then null;
    end;
  end if;
end
$$;
