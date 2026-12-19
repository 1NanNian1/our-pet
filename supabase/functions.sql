-- ============================================================
-- 我们的小宠物 · RPC 实现
-- 所有函数均为 security definer，前端只能通过 RPC 改数据
-- ============================================================

-- ---------- 1. 辅助函数 ----------
create or replace function generate_room_code()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text;
begin
  loop
    v_code := lpad((floor(random() * 1000000))::int::text, 6, '0');
    exit when not exists (select 1 from rooms where code = v_code);
  end loop;
  return v_code;
end;
$$;

create or replace function is_room_member(p_room_id uuid)
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1 from players
    where room_id = p_room_id and user_id = auth.uid()
  );
$$;

create or replace function create_day_tasks(p_room_id uuid, p_day int)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count int;
begin
  insert into care_tasks (room_id, day, task_type, title, prompt, assigned_role, options, status)
  values
    (p_room_id, p_day, 'feed', '喂食', '今天给它吃什么？', 'A',
      '[{"id":"pet_food","text":"宠物粮"},{"id":"canned","text":"罐头"},{"id":"homemade","text":"自制零食"}]'::jsonb, 'pending'),
    (p_room_id, p_day, 'walk', '遛弯', '带它去哪走走？', 'B',
      '[{"id":"park","text":"公园"},{"id":"river","text":"河边"},{"id":"neighborhood","text":"小区"}]'::jsonb, 'pending'),
    (p_room_id, p_day, 'chat', '聊天', '对它说一句话', 'BOTH', null, 'pending')
  on conflict (room_id, day, task_type) do nothing;

  select count(*) into v_count
  from care_tasks
  where room_id = p_room_id and day = p_day;

  return v_count;
end;
$$;

-- ---------- 2. 房间 ----------

-- 2.1 创建房间
create or replace function create_room(
  p_pet_name text,
  p_pet_type text,
  p_personality text,
  p_nickname text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_code text;
  v_room_id uuid;
  v_player_id uuid;
  v_name text;
  v_type text;
  v_personality text;
  v_nick text;
begin
  if v_uid is null then raise exception '未登录'; end if;

  v_name := coalesce(nullif(trim(p_pet_name), ''), '小团子');
  v_type := coalesce(nullif(trim(p_pet_type), ''), 'cat');
  v_personality := coalesce(nullif(trim(p_personality), ''), 'clingy');
  v_nick := coalesce(nullif(trim(p_nickname), ''), '主人A');

  if char_length(v_name) > 20 then raise exception '宠物名字过长'; end if;
  if char_length(v_nick) > 20 then raise exception '昵称过长'; end if;
  if v_type not in ('cat', 'dog', 'other') then raise exception '宠物类型无效'; end if;
  if v_personality not in ('clingy', 'gluttony', 'tsundere', 'quiet') then raise exception '性格无效'; end if;

  v_code := generate_room_code();

  insert into rooms (code, pet_name, pet_type, personality, created_by, status)
  values (v_code, v_name, v_type, v_personality, v_uid, 'waiting')
  returning id into v_room_id;

  insert into players (room_id, user_id, nickname, role)
  values (v_room_id, v_uid, v_nick, 'A')
  returning id into v_player_id;

  return jsonb_build_object('room_id', v_room_id, 'player_id', v_player_id, 'code', v_code, 'role', 'A');
end;
$$;

-- 2.2 加入房间
create or replace function join_room(p_code text, p_nickname text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room rooms%rowtype;
  v_existing players%rowtype;
  v_player_id uuid;
  v_count int;
  v_nick text;
begin
  if v_uid is null then raise exception '未登录'; end if;

  v_nick := coalesce(nullif(trim(p_nickname), ''), '主人B');
  if char_length(v_nick) > 20 then raise exception '昵称过长'; end if;

  -- 行锁：防止两个 B 同时加入塞进第 3 个人
  select * into v_room from rooms where code = trim(p_code) for update;
  if not found then raise exception '房间不存在'; end if;
  if v_room.expires_at < now() then raise exception '房间已过期'; end if;

  select * into v_existing from players
  where room_id = v_room.id and user_id = v_uid;
  if found then
    return jsonb_build_object('room_id', v_room.id, 'player_id', v_existing.id, 'code', v_room.code, 'role', v_existing.role);
  end if;

  if v_room.status <> 'waiting' then raise exception '游戏已开始，不能加入'; end if;

  select count(*) into v_count from players where room_id = v_room.id;
  if v_count >= 2 then raise exception '房间已满'; end if;

  insert into players (room_id, user_id, nickname, role)
  values (v_room.id, v_uid, v_nick, 'B')
  returning id into v_player_id;

  return jsonb_build_object('room_id', v_room.id, 'player_id', v_player_id, 'code', v_room.code, 'role', 'B');
end;
$$;

-- 2.2b 房间座位（给「换手机 / 主屏幕 App 存储独立」时恢复身份用）
create or replace function room_seats(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room rooms%rowtype;
  v_seats jsonb;
begin
  if auth.uid() is null then raise exception '未登录'; end if;

  select * into v_room from rooms where code = trim(p_code);
  if not found then raise exception '房间不存在'; end if;

  select coalesce(
    jsonb_agg(jsonb_build_object('role', role, 'nickname', nickname) order by role),
    '[]'::jsonb
  )
  into v_seats
  from players
  where room_id = v_room.id;

  return jsonb_build_object(
    'room_id', v_room.id,
    'code', v_room.code,
    'pet_name', v_room.pet_name,
    'status', v_room.status,
    'seats', v_seats
  );
end;
$$;

-- 2.2c 恢复身份：把某个角色的座位重新绑定到当前匿名用户
-- 场景：iPhone 主屏幕 App 的存储和 Safari 相互隔离，会是一个全新的匿名用户，
-- 这时用房间码 + 角色认领原来的座位（房间码本身就是两个人的共享密钥）。
create or replace function claim_seat(p_code text, p_role text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room rooms%rowtype;
  v_player players%rowtype;
  v_existing players%rowtype;
begin
  if v_uid is null then raise exception '未登录'; end if;
  if p_role not in ('A', 'B') then raise exception '角色无效'; end if;

  select * into v_room from rooms where code = trim(p_code) for update;
  if not found then raise exception '房间不存在'; end if;
  if v_room.expires_at < now() then raise exception '房间已过期'; end if;

  -- 已经在房间里：直接返回自己的座位
  select * into v_existing from players where room_id = v_room.id and user_id = v_uid;
  if found then
    return jsonb_build_object('room_id', v_room.id, 'player_id', v_existing.id, 'code', v_room.code, 'role', v_existing.role);
  end if;

  select * into v_player from players where room_id = v_room.id and role = p_role;
  if not found then raise exception '这个位置还没有人'; end if;

  update players set user_id = v_uid where id = v_player.id;

  return jsonb_build_object('room_id', v_room.id, 'player_id', v_player.id, 'code', v_room.code, 'role', v_player.role);
end;
$$;

-- 2.3 开始游戏
create or replace function start_game(p_room_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_room rooms%rowtype;
  v_player players%rowtype;
  v_count int;
  v_tasks int;
begin
  if v_uid is null then raise exception '未登录'; end if;

  select * into v_room from rooms where id = p_room_id for update;
  if not found then raise exception '房间不存在'; end if;

  select * into v_player from players where room_id = p_room_id and user_id = v_uid;
  if not found then raise exception '不在房间内'; end if;
  if v_player.role <> 'A' then raise exception '只有房主可以开始'; end if;
  if v_room.status <> 'waiting' then raise exception '当前状态不能开始'; end if;

  select count(*) into v_count from players where room_id = p_room_id;
  if v_count < 2 then raise exception '等待对方加入'; end if;

  update rooms set status = 'playing', day = 1 where id = p_room_id;

  select create_day_tasks(p_room_id, 1) into v_tasks;

  return jsonb_build_object('room_id', p_room_id, 'day', 1, 'tasks', v_tasks);
end;
$$;

-- ---------- 3. 照顾任务 ----------

-- 3.1 提交照顾
create or replace function submit_care(
  p_task_id uuid,
  p_choice text default null,
  p_content text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_task care_tasks%rowtype;
  v_player players%rowtype;
  v_room rooms%rowtype;
  v_sub_count int;
  v_need int;
  v_content text;
begin
  if v_uid is null then raise exception '未登录'; end if;

  select * into v_task from care_tasks where id = p_task_id for update;
  if not found then raise exception '任务不存在'; end if;

  select * into v_player from players where room_id = v_task.room_id and user_id = v_uid;
  if not found then raise exception '不在房间内'; end if;

  select * into v_room from rooms where id = v_task.room_id;
  if v_room.status = 'ended' then raise exception '这一轮已经结束了'; end if;
  if v_task.day <> v_room.day then raise exception '这不是今天的任务'; end if;

  if v_task.status = 'completed' then
    return jsonb_build_object('status', 'completed', 'task_type', v_task.task_type);
  end if;

  if v_task.assigned_role <> 'BOTH' and v_player.role <> v_task.assigned_role then
    raise exception '这不是你的任务';
  end if;

  if v_task.task_type in ('feed', 'walk') then
    if p_choice is null or not exists (
      select 1 from jsonb_array_elements(v_task.options) e where e->>'id' = p_choice
    ) then
      raise exception '选项无效';
    end if;
  else
    v_content := nullif(trim(coalesce(p_content, '')), '');
    if v_content is null then
      raise exception '写一句话吧';
    end if;
    if char_length(v_content) > 200 then
      raise exception '内容过长';
    end if;
    p_content := v_content;
  end if;

  insert into care_submissions (task_id, room_id, player_id, choice, content)
  values (p_task_id, v_task.room_id, v_player.id, p_choice, p_content)
  on conflict (task_id, player_id) do nothing;

  select count(*) into v_sub_count from care_submissions where task_id = p_task_id;

  v_need := case when v_task.assigned_role = 'BOTH' then 2 else 1 end;

  if v_sub_count >= v_need then
    update care_tasks set status = 'completed' where id = p_task_id;
    return jsonb_build_object('status', 'completed', 'task_type', v_task.task_type);
  end if;

  return jsonb_build_object('status', 'waiting', 'task_type', v_task.task_type);
end;
$$;

-- ---------- 4. 日结与下一天 ----------

-- 4.1 日结
create or replace function settle_day(p_room_id uuid, p_day int)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_player players%rowtype;
  v_room rooms%rowtype;
  v_total int;
  v_done int;
  v_feed_choice text;
  v_walk_choice text;
  v_chat_count int;
  v_hunger int;
  v_mood int;
  v_energy int;
  v_exp int;
  v_level int;
  v_intimacy int;
  v_diary pet_diaries%rowtype;
  v_content text;
begin
  if v_uid is null then raise exception '未登录'; end if;

  select * into v_player from players where room_id = p_room_id and user_id = v_uid;
  if not found then raise exception '不在房间内'; end if;

  select * into v_room from rooms where id = p_room_id for update;
  if not found then raise exception '房间不存在'; end if;
  if v_room.day <> p_day then raise exception '天数不匹配'; end if;

  -- 幂等：已结算过直接返回同一份日记
  select * into v_diary from pet_diaries where room_id = p_room_id and day = p_day;
  if found then
    return jsonb_build_object(
      'day', v_diary.day, 'content', v_diary.content, 'ai_comment', v_diary.ai_comment,
      'room', jsonb_build_object(
        'level', v_room.level, 'exp', v_room.exp,
        'hunger', v_room.hunger, 'mood', v_room.mood, 'energy', v_room.energy,
        'intimacy', v_room.intimacy
      )
    );
  end if;

  select count(*) into v_total from care_tasks where room_id = p_room_id and day = p_day;
  select count(*) into v_done from care_tasks where room_id = p_room_id and day = p_day and status = 'completed';

  if v_total <> 3 or v_done <> 3 then raise exception '今天的照顾还没全部完成'; end if;

  select choice into v_feed_choice
  from care_submissions s
  join care_tasks t on t.id = s.task_id
  where t.room_id = p_room_id and t.day = p_day and t.task_type = 'feed'
  limit 1;

  select choice into v_walk_choice
  from care_submissions s
  join care_tasks t on t.id = s.task_id
  where t.room_id = p_room_id and t.day = p_day and t.task_type = 'walk'
  limit 1;

  select count(*) into v_chat_count
  from care_submissions s
  join care_tasks t on t.id = s.task_id
  where t.room_id = p_room_id and t.day = p_day and t.task_type = 'chat';

  -- 自然衰减（先应用）
  v_hunger := greatest(0, least(100, v_room.hunger - 20));
  v_mood := greatest(0, least(100, v_room.mood - 5));
  v_energy := greatest(0, least(100, v_room.energy + 15));

  -- 喂食（A）
  if v_feed_choice = 'pet_food' then
    v_hunger := least(100, v_hunger + 30);
  elsif v_feed_choice = 'canned' then
    v_hunger := least(100, v_hunger + 25);
    v_mood := least(100, v_mood + 10);
  elsif v_feed_choice = 'homemade' then
    v_hunger := least(100, v_hunger + 15);
    v_mood := least(100, v_mood + 20);
  end if;

  -- 遛弯（B）
  if v_walk_choice = 'park' then
    v_mood := least(100, v_mood + 15);
    v_energy := greatest(0, v_energy - 20);
  elsif v_walk_choice = 'river' then
    v_mood := least(100, v_mood + 20);
    v_energy := greatest(0, v_energy - 15);
  elsif v_walk_choice = 'neighborhood' then
    v_mood := least(100, v_mood + 10);
    v_energy := greatest(0, v_energy - 10);
  end if;

  -- 聊天（BOTH）：双方都提交 +15，只有一方 +5
  if v_chat_count >= 2 then
    v_mood := least(100, v_mood + 15);
  else
    v_mood := least(100, v_mood + 5);
  end if;

  -- 经验与升级：exp >= level * 100 升级，扣掉所需经验保留余数，上限 10 级
  v_exp := v_room.exp + 50;
  v_level := v_room.level;
  while v_exp >= v_level * 100 and v_level < 10 loop
    v_exp := v_exp - v_level * 100;
    v_level := v_level + 1;
  end loop;

  v_intimacy := v_room.intimacy + 1;

  update rooms
  set hunger = v_hunger,
      mood = v_mood,
      energy = v_energy,
      exp = v_exp,
      level = v_level,
      intimacy = v_intimacy,
      status = 'settling'
  where id = p_room_id;

  if v_level >= 2 then insert into unlocks (room_id, item) values (p_room_id, 'cozy_bed') on conflict do nothing; end if;
  if v_level >= 3 then insert into unlocks (room_id, item) values (p_room_id, 'toy_ball') on conflict do nothing; end if;
  if v_level >= 5 then insert into unlocks (room_id, item) values (p_room_id, 'new_look') on conflict do nothing; end if;
  if v_level >= 7 then insert into unlocks (room_id, item) values (p_room_id, 'window_seat') on conflict do nothing; end if;

  v_content := '今天被照顾得很好，我记下了。';

  insert into pet_diaries (room_id, day, content, ai_comment)
  values (p_room_id, p_day, v_content, null)
  on conflict (room_id, day) do nothing
  returning * into v_diary;

  if not found then
    select * into v_diary from pet_diaries where room_id = p_room_id and day = p_day;
  end if;

  return jsonb_build_object(
    'day', p_day,
    'content', v_diary.content,
    'ai_comment', v_diary.ai_comment,
    'room', jsonb_build_object(
      'level', v_level, 'exp', v_exp,
      'hunger', v_hunger, 'mood', v_mood, 'energy', v_energy,
      'intimacy', v_intimacy
    )
  );
end;
$$;

-- 4.2 进入下一天
create or replace function next_day(p_room_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_player players%rowtype;
  v_room rooms%rowtype;
  v_new_day int;
  v_tasks int;
begin
  if v_uid is null then raise exception '未登录'; end if;

  select * into v_player from players where room_id = p_room_id and user_id = v_uid;
  if not found then raise exception '不在房间内'; end if;

  select * into v_room from rooms where id = p_room_id for update;
  if not found then raise exception '房间不存在'; end if;

  if v_room.status <> 'settling' then raise exception '请先完成今天的照顾'; end if;

  if not exists (
    select 1 from pet_diaries where room_id = p_room_id and day = v_room.day
  ) then
    raise exception '今天还没有结算';
  end if;

  if v_room.day >= 30 then
    update rooms set status = 'ended' where id = p_room_id;
    return jsonb_build_object('status', 'ended', 'day', v_room.day);
  end if;

  v_new_day := v_room.day + 1;
  update rooms set day = v_new_day, status = 'playing' where id = p_room_id;

  select create_day_tasks(p_room_id, v_new_day) into v_tasks;

  return jsonb_build_object('status', 'playing', 'day', v_new_day, 'tasks', v_tasks);
end;
$$;
