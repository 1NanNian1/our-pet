-- ============================================================
-- 我们的小宠物 · 数据库结构
-- 适用于 Supabase (PostgreSQL 15+) / 本地 PGlite 测试
-- ============================================================

-- ---------- 房间（同时也是宠物档案） ----------
create table if not exists rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  pet_name text not null default '小团子',
  pet_type text not null default 'cat' check (pet_type in ('cat', 'dog', 'other')),
  personality text not null default 'clingy'
    check (personality in ('clingy', 'gluttony', 'tsundere', 'quiet')),
  created_by uuid not null,
  day int not null default 1 check (day >= 1),
  level int not null default 1 check (level between 1 and 10),
  exp int not null default 0 check (exp >= 0),
  hunger int not null default 60 check (hunger between 0 and 100),
  mood int not null default 60 check (mood between 0 and 100),
  energy int not null default 60 check (energy between 0 and 100),
  intimacy int not null default 0 check (intimacy >= 0),
  status text not null default 'waiting'
    check (status in ('waiting', 'playing', 'settling', 'ended')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '30 days')
);

-- ---------- 玩家 ----------
create table if not exists players (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references rooms (id) on delete cascade,
  user_id uuid not null,
  nickname text not null,
  role text not null check (role in ('A', 'B')),
  last_seen timestamptz not null default now(),
  unique (room_id, user_id),
  unique (room_id, role)
);

-- ---------- 每日照顾任务 ----------
create table if not exists care_tasks (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references rooms (id) on delete cascade,
  day int not null,
  task_type text not null check (task_type in ('feed', 'walk', 'chat')),
  title text not null,
  prompt text not null,
  assigned_role text not null check (assigned_role in ('A', 'B', 'BOTH')),
  options jsonb,
  status text not null default 'pending' check (status in ('pending', 'completed')),
  created_at timestamptz not null default now(),
  unique (room_id, day, task_type)
);

-- ---------- 照顾提交 ----------
create table if not exists care_submissions (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references care_tasks (id) on delete cascade,
  room_id uuid not null references rooms (id) on delete cascade,
  player_id uuid not null references players (id) on delete cascade,
  choice text,
  content text,
  created_at timestamptz not null default now(),
  unique (task_id, player_id)
);

-- ---------- 宠物日记 ----------
create table if not exists pet_diaries (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references rooms (id) on delete cascade,
  day int not null,
  content text not null,
  ai_comment text,
  created_at timestamptz not null default now(),
  unique (room_id, day)
);

-- ---------- 留言板 ----------
create table if not exists messages (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references rooms (id) on delete cascade,
  player_id uuid not null references players (id) on delete cascade,
  content text not null check (char_length(content) between 1 and 200),
  created_at timestamptz not null default now()
);

-- ---------- 解锁物 ----------
create table if not exists unlocks (
  room_id uuid not null references rooms (id) on delete cascade,
  item text not null,
  unlocked_at timestamptz not null default now(),
  primary key (room_id, item)
);

-- ---------- 索引 ----------
create index if not exists idx_players_room on players (room_id);
create index if not exists idx_tasks_room_day on care_tasks (room_id, day);
create index if not exists idx_submissions_task on care_submissions (task_id);
create index if not exists idx_submissions_room on care_submissions (room_id);
create index if not exists idx_diaries_room_day on pet_diaries (room_id, day);
create index if not exists idx_messages_room_created on messages (room_id, created_at);
