/**
 * 用 PGlite（PostgreSQL 19 wasm）真实执行 supabase/setup.sql，
 * 模拟 Supabase 的 auth.uid() / anon / authenticated 角色，
 * 验证宠物规则（衰减/喂食/遛弯/聊天/经验/升级/解锁）、幂等、RLS 与权限。
 *
 * 运行：npm run test:sql
 */
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const setupSql = readFileSync(join(root, "supabase", "setup.sql"), "utf8");

let passed = 0;
const failures: string[] = [];

function ok(cond: unknown, name: string) {
  if (cond) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failures.push(name);
    console.log(`  ✗ ${name}`);
  }
}

function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  if (v && typeof v === "object") {
    const obj = v as Record<string, unknown>;
    return `{${Object.keys(obj)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical(obj[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(v);
}

function eq(actual: unknown, expected: unknown, name: string) {
  const a = canonical(actual);
  const b = canonical(expected);
  if (a === b) {
    passed++;
    console.log(`  ✓ ${name}`);
  } else {
    failures.push(`${name}（期望 ${b}，实际 ${a}）`);
    console.log(`  ✗ ${name}：期望 ${b}，实际 ${a}`);
  }
}

function section(title: string) {
  console.log(`\n${title}`);
}

async function main() {
  const db = new PGlite();

  // ---------- Supabase 环境垫片 ----------
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create schema if not exists auth;
    create or replace function auth.uid() returns uuid
      language sql stable
      as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
    grant usage on schema public to anon, authenticated;
    create publication supabase_realtime;
  `);

  await db.exec(setupSql);

  const asUser = async <T>(uid: string | null, fn: () => Promise<T>): Promise<T> => {
    await db.query("reset role");
    if (uid === null) {
      await db.query("set role anon");
      await db.query("select set_config('request.jwt.claim.sub', '', false)");
    } else {
      await db.query("set role authenticated");
      await db.query("select set_config('request.jwt.claim.sub', $1, false)", [uid]);
    }
    try {
      return await fn();
    } finally {
      await db.query("reset role");
    }
  };

  const rpc = async <T = any>(uid: string | null, fn: string, params: unknown[] = []): Promise<T> => {
    return asUser(uid, async () => {
      const placeholders = params.map((_, i) => `$${i + 1}`).join(", ");
      const r = await db.query<T>(`select ${fn}(${placeholders}) as r`, params);
      return (r.rows[0] as any).r as T;
    });
  };

  const expectError = async (uid: string | null, fn: string, params: unknown[], pattern: RegExp, name: string) => {
    try {
      await rpc(uid, fn, params);
      ok(false, `${name}（未抛错）`);
    } catch (e: any) {
      ok(pattern.test(String(e?.message ?? e)), `${name} → ${String(e?.message ?? e).slice(0, 50)}`);
    }
  };

  const A = "11111111-1111-1111-1111-111111111111";
  const B = "22222222-2222-2222-2222-222222222222";
  const C = "33333333-3333-3333-3333-333333333333";
  const D = "44444444-4444-4444-4444-444444444444";
  const E = "55555555-5555-5555-5555-555555555555";
  const F = "66666666-6666-6666-6666-666666666666";

  const roomOf = async (roomId: string) =>
    (await db.query<any>("select * from rooms where id = $1", [roomId])).rows[0];

  const tasksOf = async (roomId: string, day: number) =>
    (await db.query<any>("select * from care_tasks where room_id = $1 and day = $2 order by task_type", [roomId, day])).rows;

  /** 完整做完一天（全用默认选项 pet_food / park / 双方聊天），返回日结结果 */
  const playDay = async (roomId: string, day: number, uidA: string, uidB: string) => {
    const tasks = await tasksOf(roomId, day);
    const feed = tasks.find((t) => t.task_type === "feed");
    const walk = tasks.find((t) => t.task_type === "walk");
    const chat = tasks.find((t) => t.task_type === "chat");
    await rpc(uidA, "submit_care", [feed.id, "pet_food", null]);
    await rpc(uidB, "submit_care", [walk.id, "park", null]);
    await rpc(uidA, "submit_care", [chat.id, null, `第 ${day} 天 A 说：要健康长大呀`]);
    await rpc(uidB, "submit_care", [chat.id, null, `第 ${day} 天 B 说：晚安小团子`]);
    return rpc<any>(uidA, "settle_day", [roomId, day]);
  };

  // ============================================================
  section("1. 权限与参数校验");
  await expectError(null, "create_room", ["团子", "cat", "clingy", "匿名"], /permission denied/, "anon 不能调用 create_room");
  await expectError(A, "create_day_tasks", ["00000000-0000-0000-0000-000000000000", 1], /permission denied/, "authenticated 不能调用 create_day_tasks");
  await expectError(A, "generate_room_code", [], /permission denied/, "authenticated 不能调用 generate_room_code");
  await expectError(A, "create_room", ["团子", "dragon", "clingy", "小A"], /宠物类型无效/, "非法宠物类型被拒绝");
  await expectError(A, "create_room", ["团子", "cat", "grumpy", "小A"], /性格无效/, "非法性格被拒绝");
  await expectError(A, "create_room", ["团子", "cat", "clingy", "名".repeat(21)], /昵称过长/, "昵称过长被拒绝");
  await expectError(A, "create_room", ["团".repeat(21), "cat", "clingy", "小A"], /宠物名字过长/, "宠物名字过长被拒绝");

  // ============================================================
  section("2. 创建房间 / 加入房间");
  const created = await rpc<any>(A, "create_room", ["小团子", "cat", "clingy", "主人A"]);
  ok(/^\d{6}$/.test(created.code), `房间码为 6 位数字（${created.code}）`);
  eq(created.role, "A", "创建者角色为 A");
  const room1: string = created.room_id;

  const r1 = await roomOf(room1);
  eq(
    { status: r1.status, day: r1.day, level: r1.level, exp: r1.exp, hunger: r1.hunger, mood: r1.mood, energy: r1.energy, intimacy: r1.intimacy },
    { status: "waiting", day: 1, level: 1, exp: 0, hunger: 60, mood: 60, energy: 60, intimacy: 0 },
    "初始状态：waiting / Lv1 / exp0 / 60-60-60 / 亲密 0"
  );
  const defaultRoom = await rpc<any>(D, "create_room", ["", "", "", ""]);
  const dr = await roomOf(defaultRoom.room_id);
  eq({ name: dr.pet_name, type: dr.pet_type, p: dr.personality }, { name: "小团子", type: "cat", p: "clingy" }, "留空时使用默认宠物名/类型/性格");
  const drPlayer = (await db.query<any>("select nickname from players where id = $1", [defaultRoom.player_id])).rows[0];
  eq(drPlayer.nickname, "主人A", "留空时使用默认昵称");

  await expectError(B, "join_room", ["000000", "主人B"], /房间不存在/, "错误的房间码无法加入");
  const joined = await rpc<any>(B, "join_room", [created.code, "主人B"]);
  eq(joined.role, "B", "第二人加入后角色为 B");
  const joinedAgain = await rpc<any>(B, "join_room", [created.code, "主人B改"]);
  eq(joinedAgain.player_id, joined.player_id, "同账号重复加入返回原玩家（幂等）");
  await expectError(C, "join_room", [created.code, "主人C"], /房间已满/, "第三个人无法加入");

  // RLS
  eq(await asUser(C, async () => (await db.query("select * from rooms")).rows.length), 0, "RLS：非成员看不到房间");
  eq(await asUser(C, async () => (await db.query("select * from players")).rows.length), 0, "RLS：非成员看不到玩家");
  eq(await asUser(C, async () => (await db.query("select * from care_tasks")).rows.length), 0, "RLS：非成员看不到任务");
  eq(await asUser(C, async () => (await db.query("select * from pet_diaries")).rows.length), 0, "RLS：非成员看不到日记");
  eq(await asUser(C, async () => (await db.query("select * from unlocks")).rows.length), 0, "RLS：非成员看不到解锁物");
  eq(await asUser(A, async () => (await db.query("select * from rooms")).rows.length), 1, "RLS：成员能看到自己的房间");
  eq(await asUser(A, async () => (await db.query("select * from players")).rows.length), 2, "RLS：成员能看到房间内两个玩家");

  // 前端不能直接写 rooms / care_submissions
  let directUpdateDenied = false;
  try {
    await asUser(A, async () => db.query("update rooms set level = 9 where id = $1", [room1]));
  } catch (e: any) {
    directUpdateDenied = /permission denied/.test(String(e.message));
  }
  ok(directUpdateDenied, "前端不能直接 update rooms 数值");
  let directInsertDenied = false;
  try {
    await asUser(A, async () =>
      db.query("insert into care_submissions (task_id, room_id, player_id, choice) values (gen_random_uuid(), $1, $2, 'canned')", [room1, created.player_id])
    );
  } catch (e: any) {
    directInsertDenied = /permission denied/.test(String(e.message));
  }
  ok(directInsertDenied, "前端不能直接 insert care_submissions");

  // ============================================================
  section("3. 开始游戏与任务生成");
  await expectError(B, "start_game", [room1], /只有房主可以开始/, "B 不能开始游戏");
  await expectError(C, "start_game", [room1], /不在房间内/, "非成员不能开始游戏");
  const started = await rpc<any>(A, "start_game", [room1]);
  eq({ day: started.day, tasks: started.tasks }, { day: 1, tasks: 3 }, "开始后进入第 1 天并生成 3 个任务");
  await expectError(A, "start_game", [room1], /当前状态不能开始/, "重复开始被拒绝");
  await expectError(C, "join_room", [created.code, "主人C"], /游戏已开始/, "开始后不能再加入");

  const t1 = await tasksOf(room1, 1);
  eq(t1.map((t) => [t.task_type, t.assigned_role, t.status]), [
    ["chat", "BOTH", "pending"],
    ["feed", "A", "pending"],
    ["walk", "B", "pending"],
  ], "任务角色：feed=A / walk=B / chat=BOTH");
  eq(t1.find((t) => t.task_type === "feed").options.map((o: any) => o.id), ["pet_food", "canned", "homemade"], "喂食选项正确");
  eq(t1.find((t) => t.task_type === "walk").options.map((o: any) => o.id), ["park", "river", "neighborhood"], "遛弯选项正确");
  eq(t1.find((t) => t.task_type === "chat").options, null, "聊天任务没有选项");
  eq(await asUser(C, async () => (await db.query("select * from care_tasks")).rows.length), 0, "RLS：非成员看不到新生成的任务");

  // ============================================================
  section("4. 提交照顾");
  const feedTask = t1.find((t) => t.task_type === "feed");
  const walkTask = t1.find((t) => t.task_type === "walk");
  const chatTask = t1.find((t) => t.task_type === "chat");

  await expectError(A, "submit_care", [walkTask.id, "park", null], /这不是你的任务/, "A 不能提交 B 的遛弯");
  await expectError(B, "submit_care", [feedTask.id, "pet_food", null], /这不是你的任务/, "B 不能提交 A 的喂食");
  await expectError(A, "submit_care", [feedTask.id, "steak", null], /选项无效/, "喂食非法选项被拒绝");
  await expectError(B, "submit_care", [walkTask.id, "moon", null], /选项无效/, "遛弯非法选项被拒绝");
  await expectError(A, "submit_care", [chatTask.id, null, "   "], /写一句话吧/, "聊天空内容被拒绝");
  await expectError(A, "submit_care", [chatTask.id, null, "字".repeat(201)], /内容过长/, "聊天超过 200 字被拒绝");

  const f1 = await rpc<any>(A, "submit_care", [feedTask.id, "pet_food", null]);
  eq(f1, { status: "completed", task_type: "feed" }, "A 提交喂食后任务立即完成");
  const f2 = await rpc<any>(A, "submit_care", [feedTask.id, "canned", null]);
  eq(f2, { status: "completed", task_type: "feed" }, "重复提交返回 completed（幂等）");
  const feedSubs = (await db.query<any>("select * from care_submissions where task_id = $1", [feedTask.id])).rows;
  eq(feedSubs.length, 1, "重复提交不会产生第二条记录");
  eq(feedSubs[0].choice, "pet_food", "保留第一次的选择");

  // 聊天：一方提交 → waiting，任务仍未完成
  const c1 = await rpc<any>(A, "submit_care", [chatTask.id, null, "  今天也要开心呀  "]);
  eq(c1, { status: "waiting", task_type: "chat" }, "聊天只有一方提交时状态为 waiting");
  const chatAfterA = (await db.query<any>("select status from care_tasks where id = $1", [chatTask.id])).rows[0];
  eq(chatAfterA.status, "pending", "聊天只有一方提交时任务仍未完成");
  eq((await db.query<any>("select count(*)::int as c from care_submissions where task_id = $1", [chatTask.id])).rows[0].c, 1, "只有一条聊天记录");
  const chatSubA = (await db.query<any>("select content from care_submissions where task_id = $1", [chatTask.id])).rows[0];
  eq(chatSubA.content, "今天也要开心呀", "聊天内容首尾空格被去掉");
  // 成员可读对方提交（聊天需要展示）
  const bSees = await asUser(B, async () => (await db.query("select content from care_submissions where task_id = $1", [chatTask.id])).rows);
  eq(bSees.length, 1, "RLS：成员能看到聊天提交内容");
  await expectError(B, "settle_day", [room1, 1], /今天的照顾还没全部完成/, "聊天未完成时不能日结");

  const c2 = await rpc<any>(B, "submit_care", [chatTask.id, null, "晚安小团子"]);
  eq(c2, { status: "completed", task_type: "chat" }, "双方都提交后聊天任务完成");
  const c3 = await rpc<any>(A, "submit_care", [chatTask.id, null, "再说一句"]);
  eq(c3, { status: "completed", task_type: "chat" }, "已完成的聊天任务再次提交返回 completed");
  eq((await db.query<any>("select count(*)::int as c from care_submissions where task_id = $1", [chatTask.id])).rows[0].c, 2, "聊天最多两条记录");

  const w1 = await rpc<any>(B, "submit_care", [walkTask.id, "park", null]);
  eq(w1, { status: "completed", task_type: "walk" }, "B 提交遛弯后任务完成");
  eq((await tasksOf(room1, 1)).map((t) => t.status), ["completed", "completed", "completed"], "3 个任务全部完成");

  // ============================================================
  section("5. 日结（第 1 天：pet_food + park + 双方聊天）");
  const settled = await rpc<any>(A, "settle_day", [room1, 1]);
  // hunger: 60-20=40 +30=70; mood: 60-5=55 +0 +15 +15=85; energy: 60+15=75 -20=55
  eq(settled.room, { level: 1, exp: 50, hunger: 70, mood: 85, energy: 55, intimacy: 1 }, "日结数值：70/85/55，exp 50，亲密 1");
  eq(settled.day, 1, "返回 day=1");
  eq(settled.content, "今天被照顾得很好，我记下了。", "写入兜底日记内容");
  eq(settled.ai_comment, null, "ai_comment 初始为 null（等 AI 或前端兜底）");
  eq((await roomOf(room1)).status, "settling", "日结后房间进入 settling");

  const settledAgain = await rpc<any>(B, "settle_day", [room1, 1]);
  eq(settledAgain.room, settled.room, "日结幂等：重复调用返回同一份结果");
  eq(settledAgain.content, settled.content, "日结幂等：日记内容一致");
  eq((await db.query<any>("select count(*)::int as c from pet_diaries where room_id = $1", [room1])).rows[0].c, 1, "只生成一条日记");
  eq((await roomOf(room1)).intimacy, 1, "重复日结不会重复加亲密");
  await expectError(B, "settle_day", [room1, 2], /天数不匹配/, "天数不匹配的日结被拒绝");
  await expectError(C, "settle_day", [room1, 1], /不在房间内/, "非成员不能日结");

  // ============================================================
  section("6. 进入下一天");
  const nd = await rpc<any>(B, "next_day", [room1]);
  eq(nd, { status: "playing", day: 2, tasks: 3 }, "next_day 进入第 2 天并生成 3 个新任务");
  eq((await tasksOf(room1, 2)).map((t) => t.status), ["pending", "pending", "pending"], "第 2 天任务均为 pending");
  eq((await tasksOf(room1, 2)).length, 3, "第 2 天 3 个任务");
  await expectError(A, "next_day", [room1], /请先完成今天的照顾/, "未日结不能进入下一天");
  await expectError(C, "next_day", [room1], /不在房间内/, "非成员不能 next_day");

  // ============================================================
  section("7. 其它组合与边界");
  // 7.1 canned + river + 双方聊天
  const room2 = await rpc<any>(C, "create_room", ["年糕", "dog", "gluttony", "主人C"]);
  await rpc(D, "join_room", [room2.code, "主人D"]);
  await rpc(C, "start_game", [room2.room_id]);
  await expectError(C, "settle_day", [room2.room_id, 1], /今天的照顾还没全部完成/, "任务没做完不能日结");
  const t2 = await tasksOf(room2.room_id, 1);
  await rpc(C, "submit_care", [t2.find((t) => t.task_type === "feed").id, "canned", null]);
  await rpc(D, "submit_care", [t2.find((t) => t.task_type === "walk").id, "river", null]);
  await rpc(C, "submit_care", [t2.find((t) => t.task_type === "chat").id, null, "汪！"]);
  await rpc(D, "submit_care", [t2.find((t) => t.task_type === "chat").id, null, "汪汪！"]);
  const s2 = await rpc<any>(C, "settle_day", [room2.room_id, 1]);
  // hunger 40+25=65; mood 55+10+20+15=100; energy 75-15=60
  eq({ h: s2.room.hunger, m: s2.room.mood, e: s2.room.energy }, { h: 65, m: 100, e: 60 }, "canned + river：65 / 100 / 60");

  // 7.2 homemade + neighborhood
  const room3 = await rpc<any>(E, "create_room", ["布丁", "cat", "tsundere", "主人E"]);
  await rpc(F, "join_room", [room3.code, "主人F"]);
  await rpc(E, "start_game", [room3.room_id]);
  const t3 = await tasksOf(room3.room_id, 1);
  await rpc(E, "submit_care", [t3.find((t) => t.task_type === "feed").id, "homemade", null]);
  await rpc(F, "submit_care", [t3.find((t) => t.task_type === "walk").id, "neighborhood", null]);
  await rpc(E, "submit_care", [t3.find((t) => t.task_type === "chat").id, null, "哼"]);
  await rpc(F, "submit_care", [t3.find((t) => t.task_type === "chat").id, null, "哼什么哼"]);
  const s3 = await rpc<any>(E, "settle_day", [room3.room_id, 1]);
  // hunger 40+15=55; mood 55+20+10+15=100; energy 75-10=65
  eq({ h: s3.room.hunger, m: s3.room.mood, e: s3.room.energy }, { h: 55, m: 100, e: 65 }, "homemade + neighborhood：55 / 100 / 65");

  // 7.3 clamp 下限/上限：把 room3 数值改到边界再玩一天
  await rpc(E, "next_day", [room3.room_id]);
  await db.query("update rooms set hunger = 5, mood = 2, energy = 95 where id = $1", [room3.room_id]);
  const t3d2 = await tasksOf(room3.room_id, 2);
  await rpc(E, "submit_care", [t3d2.find((t) => t.task_type === "feed").id, "pet_food", null]);
  await rpc(F, "submit_care", [t3d2.find((t) => t.task_type === "walk").id, "park", null]);
  await rpc(E, "submit_care", [t3d2.find((t) => t.task_type === "chat").id, null, "今天也要乖"]);
  await rpc(F, "submit_care", [t3d2.find((t) => t.task_type === "chat").id, null, "嗯嗯"]);
  const s3d2 = await rpc<any>(E, "settle_day", [room3.room_id, 2]);
  // hunger: max(0, 5-20)=0 +30=30; mood: max(0,2-5)=0 +0 +15 +15=30; energy: min(100,95+15)=100 -20=80
  eq({ h: s3d2.room.hunger, m: s3d2.room.mood, e: s3d2.room.energy }, { h: 30, m: 30, e: 80 }, "数值 clamp 到 0-100 后再应用照顾效果");

  // 7.4 聊天只有一方提交（构造数据验证 +5 分支）
  const room4 = await rpc<any>(A, "create_room", ["麻薯", "other", "quiet", "主人A"]);
  await rpc(B, "join_room", [room4.code, "主人B"]);
  await rpc(A, "start_game", [room4.room_id]);
  const t4 = await tasksOf(room4.room_id, 1);
  await rpc(A, "submit_care", [t4.find((t) => t.task_type === "feed").id, "pet_food", null]);
  await rpc(B, "submit_care", [t4.find((t) => t.task_type === "walk").id, "park", null]);
  await rpc(A, "submit_care", [t4.find((t) => t.task_type === "chat").id, null, "只有我说了一句"]);
  await db.query("update care_tasks set status = 'completed' where room_id = $1 and day = 1 and task_type = 'chat'", [room4.room_id]);
  const s4 = await rpc<any>(A, "settle_day", [room4.room_id, 1]);
  // mood: 60-5 +0 +15 +5 = 75
  eq(s4.room.mood, 75, "聊天只有一方提交时心情只 +5（55+15+5=75）");

  // ============================================================
  section("8. 升级、解锁与 30 天全流程");
  const room5 = await rpc<any>(A, "create_room", ["汤圆", "cat", "clingy", "主人A"]);
  await rpc(B, "join_room", [room5.code, "主人B"]);
  await rpc(A, "start_game", [room5.room_id]);
  const room5Id: string = room5.room_id;

  // 逐日验证关键节点
  const expectAt: Record<number, { level: number; exp: number }> = {
    1: { level: 1, exp: 50 },
    2: { level: 2, exp: 0 },
    5: { level: 2, exp: 150 },
    6: { level: 3, exp: 0 },
    12: { level: 4, exp: 0 },
    20: { level: 5, exp: 0 },
    30: { level: 6, exp: 0 },
  };
  let last: any = null;
  for (let day = 1; day <= 30; day++) {
    const res = await playDay(room5Id, day, A, B);
    last = res;
    if (expectAt[day]) {
      eq({ level: res.room.level, exp: res.room.exp }, expectAt[day], `第 ${day} 天：等级 ${expectAt[day].level}，经验 ${expectAt[day].exp}`);
    }
    if (day === 2) {
      const items = (await db.query<any>("select item from unlocks where room_id = $1 order by item", [room5Id])).rows.map((r) => r.item);
      eq(items, ["cozy_bed"], "Lv2 解锁 cozy_bed（小窝软垫）");
    }
    if (day === 6) {
      const items = (await db.query<any>("select item from unlocks where room_id = $1 order by item", [room5Id])).rows.map((r) => r.item);
      eq(items, ["cozy_bed", "toy_ball"], "第 6 天升到 Lv3，解锁 toy_ball（新玩具）");
    }
    if (day === 20) {
      const items = (await db.query<any>("select item from unlocks where room_id = $1 order by item", [room5Id])).rows.map((r) => r.item);
      eq(items, ["cozy_bed", "new_look", "toy_ball"], "Lv5 解锁 new_look（新外观）");
    }
    if (day === 30) {
      const items = (await db.query<any>("select item from unlocks where room_id = $1 order by item", [room5Id])).rows.map((r) => r.item);
      eq(items, ["cozy_bed", "new_look", "toy_ball"], "Lv7 的 window_seat 在 30 天内不可达（最高 Lv6）");
    }
    if (day < 30) {
      const n = await rpc<any>(A, "next_day", [room5Id]);
      if (n.status !== "playing" || n.day !== day + 1) ok(false, `第 ${day} 天 next_day 异常：${JSON.stringify(n)}`);
    }
  }
  passed++;
  console.log("  ✓ 30 天 90 个任务全流程无异常");
  eq(last.room.intimacy, 30, "30 天后亲密度 = 30");
  eq((await db.query<any>("select count(*)::int as c from pet_diaries where room_id = $1", [room5Id])).rows[0].c, 30, "共 30 篇宠物日记");
  eq((await db.query<any>("select count(*)::int as c from care_tasks where room_id = $1", [room5Id])).rows[0].c, 90, "共 90 个任务");
  eq((await db.query<any>("select count(*)::int as c from care_submissions where room_id = $1", [room5Id])).rows[0].c, 120, "共 120 条提交（每天 1+1+2）");

  const end = await rpc<any>(B, "next_day", [room5Id]);
  eq(end, { status: "ended", day: 30 }, "第 30 天日结后 next_day → ended");
  eq((await roomOf(room5Id)).status, "ended", "房间状态 ended");
  await expectError(A, "next_day", [room5Id], /请先完成今天的照顾/, "结局后不能再 next_day");
  const day30Task = (await tasksOf(room5Id, 30))[0];
  await expectError(A, "submit_care", [day30Task.id, "pet_food", null], /这一轮已经结束了/, "结局后不能再提交照顾");

  // ============================================================
  section("9. 过期房间");
  const oldRoom = await rpc<any>(E, "create_room", ["老房间", "cat", "quiet", "主人E"]);
  await db.query("update rooms set expires_at = now() - interval '1 minute' where id = $1", [oldRoom.room_id]);
  await expectError(F, "join_room", [oldRoom.code, "主人F"], /房间已过期/, "过期房间不能加入");

  // ============================================================
  section("10. Realtime 发布");
  const pubTables = (
    await db.query<{ tablename: string }>(
      "select tablename from pg_publication_tables where pubname = 'supabase_realtime' order by tablename"
    )
  ).rows.map((r) => r.tablename);
  eq(pubTables, ["care_submissions", "care_tasks", "messages", "pet_diaries", "players", "rooms"], "Realtime 发布了 6 张表");

  // ============================================================
  section("10b. 换设备恢复身份（room_seats / claim_seat）");
  const G = "77777777-7777-7777-7777-777777777777";
  const H = "88888888-8888-8888-8888-888888888888";
  const G2 = "99999999-9999-9999-9999-999999999999";
  const H2 = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
  const seatRoom = await rpc<any>(G, "create_room", ["座位测试", "dog", "quiet", "老A"]);
  await expectError(G2, "room_seats", ["000000"], /房间不存在/, "room_seats：房间不存在时报错");
  const seatsWaiting = await rpc<any>(G2, "room_seats", [seatRoom.code]);
  eq(seatsWaiting.seats, [{ role: "A", nickname: "老A" }], "room_seats：等待中只显示 A 一个座位");
  await expectError(G2, "claim_seat", [seatRoom.code, "B"], /这个位置还没有人/, "claim_seat：空座位不能认领");
  await expectError(G2, "claim_seat", [seatRoom.code, "C"], /角色无效/, "claim_seat：非法角色被拒绝");
  await rpc(H, "join_room", [seatRoom.code, "老B"]);
  await rpc(G, "start_game", [seatRoom.room_id]);
  const seatsPlaying = await rpc<any>(G2, "room_seats", [seatRoom.code]);
  eq(
    { status: seatsPlaying.status, pet: seatsPlaying.pet_name, seats: seatsPlaying.seats },
    { status: "playing", pet: "座位测试", seats: [{ role: "A", nickname: "老A" }, { role: "B", nickname: "老B" }] },
    "room_seats：开局后返回两个座位与宠物名"
  );
  const claimedA = await rpc<any>(G2, "claim_seat", [seatRoom.code, "A"]);
  eq({ role: claimedA.role, player: claimedA.player_id }, { role: "A", player: seatRoom.player_id }, "claim_seat：认领 A 座位绑定到新用户");
  eq(await asUser(G2, async () => (await db.query("select * from rooms where id = $1", [seatRoom.room_id])).rows.length), 1, "claim_seat：新用户可以读到房间（成为成员）");
  eq(await asUser(G, async () => (await db.query("select * from rooms where id = $1", [seatRoom.room_id])).rows.length), 0, "claim_seat：旧设备不再能读到房间");
  const claimedAgain = await rpc<any>(G2, "claim_seat", [seatRoom.code, "B"]);
  eq({ role: claimedAgain.role, player: claimedAgain.player_id }, { role: "A", player: seatRoom.player_id }, "claim_seat：已是成员时幂等返回自己的座位");
  const seatTasks = await tasksOf(seatRoom.room_id, 1);
  const seatFeed = seatTasks.find((t) => t.task_type === "feed");
  const seatSubmit = await rpc<any>(G2, "submit_care", [seatFeed.id, "pet_food", null]);
  eq(seatSubmit.status, "completed", "claim_seat：认领后可以继续完成当天任务");
  await expectError(null, "room_seats", [seatRoom.code], /permission denied/, "anon 不能调用 room_seats");
  await expectError(null, "claim_seat", [seatRoom.code, "A"], /permission denied/, "anon 不能调用 claim_seat");

  // ============================================================
  section("11. 前后端契约：supabase-backend.ts 调用的 RPC 与参数名必须和数据库一致");
  const backendSrc = readFileSync(join(root, "src", "lib", "supabase-backend.ts"), "utf8");
  const rpcContract: [string, string[]][] = [
    ["create_room", ["p_pet_name", "p_pet_type", "p_personality", "p_nickname"]],
    ["join_room", ["p_code", "p_nickname"]],
    ["room_seats", ["p_code"]],
    ["claim_seat", ["p_code", "p_role"]],
    ["start_game", ["p_room_id"]],
    ["submit_care", ["p_task_id", "p_choice", "p_content"]],
    ["settle_day", ["p_room_id", "p_day"]],
    ["next_day", ["p_room_id"]],
  ];
  for (const [fn, args] of rpcContract) {
    const row = (
      await db.query<{ proargnames: string[] | null }>(
        `select p.proargnames from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public' and p.proname = $1`,
        [fn]
      )
    ).rows[0];
    ok(Boolean(row) && args.every((a) => (row?.proargnames ?? []).includes(a)), `数据库函数 ${fn}(${args.join(", ")}) 存在且参数名匹配`);
    ok(backendSrc.includes(`"${fn}"`) && args.every((a) => backendSrc.includes(`${a}:`)), `前端调用 ${fn} 的参数名与数据库一致`);
  }

  // ============================================================
  console.log(`\n========== 结果：通过 ${passed} 项，失败 ${failures.length} 项 ==========`);
  if (failures.length) {
    console.log("失败项：");
    failures.forEach((f) => console.log(" - " + f));
    process.exit(1);
  }
}

main().catch((e) => {
  console.error("测试运行异常：", e);
  process.exit(1);
});
