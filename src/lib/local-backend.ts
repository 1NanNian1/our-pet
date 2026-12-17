/**
 * 本地演示后端：没有配置 Supabase 环境变量时启用。
 * 用 localStorage 当数据库、sessionStorage 当「登录态」，
 * 同一浏览器开两个标签页就是两个玩家，规则与 supabase/functions.sql 一一对应。
 * 注意：数据只存在本机浏览器里，换设备/换浏览器看不到同一个房间。
 */
import {
  CHAT_BOTH_MOOD,
  CHAT_ONE_MOOD,
  DAY_EXP,
  DECAY,
  FALLBACK_DIARY,
  FEED_EFFECTS,
  MAX_DAY,
  MAX_LEVEL,
  TASK_TEMPLATES,
  UNLOCKS,
  WALK_EFFECTS,
  clampStat,
} from "./rules";
import { petVoice } from "./petVoice";
import { getLocalUid } from "./session";
import type {
  CareTask,
  CreateRoomInput,
  Diary,
  GameBackend,
  Message,
  Player,
  Room,
  RoomEntry,
  RoomState,
  SettleResult,
  Submission,
  TaskType,
  Unlock,
} from "./types";

const DB_KEY = "pet.local.db.v1";
const CHANNEL_NAME = "pet.local.channel";

interface LocalDB {
  rooms: Room[];
  players: Player[];
  tasks: CareTask[];
  submissions: Submission[];
  diaries: Diary[];
  messages: Message[];
  unlocks: Unlock[];
}

function emptyDB(): LocalDB {
  return { rooms: [], players: [], tasks: [], submissions: [], diaries: [], messages: [], unlocks: [] };
}

function load(): LocalDB {
  try {
    const raw = window.localStorage.getItem(DB_KEY);
    if (!raw) return emptyDB();
    return { ...emptyDB(), ...(JSON.parse(raw) as Partial<LocalDB>) };
  } catch {
    return emptyDB();
  }
}

function notify() {
  try {
    if (typeof BroadcastChannel !== "undefined") {
      const ch = new BroadcastChannel(CHANNEL_NAME);
      ch.postMessage({ t: Date.now() });
      ch.close();
    }
  } catch {
    /* ignore */
  }
}

function save(db: LocalDB) {
  try {
    window.localStorage.setItem(DB_KEY, JSON.stringify(db));
  } catch {
    /* ignore quota errors */
  }
  notify();
}

const uid = () => getLocalUid();
const nowISO = () => new Date().toISOString();

function genCode(db: LocalDB): string {
  for (let i = 0; i < 50; i++) {
    const code = String(Math.floor(Math.random() * 1000000)).padStart(6, "0");
    if (!db.rooms.some((r) => r.code === code)) return code;
  }
  throw new Error("房间码生成失败，请重试");
}

function findRoom(db: LocalDB, roomId: string): Room {
  const room = db.rooms.find((r) => r.id === roomId);
  if (!room) throw new Error("房间不存在");
  return room;
}

function findMe(db: LocalDB, roomId: string): Player {
  const me = db.players.find((p) => p.room_id === roomId && p.user_id === uid());
  if (!me) throw new Error("不在房间内");
  return me;
}

function createDayTasks(db: LocalDB, roomId: string, day: number): number {
  for (const tpl of TASK_TEMPLATES) {
    const exists = db.tasks.some((t) => t.room_id === roomId && t.day === day && t.task_type === tpl.task_type);
    if (!exists) {
      db.tasks.push({
        id: crypto.randomUUID(),
        room_id: roomId,
        day,
        task_type: tpl.task_type,
        title: tpl.title,
        prompt: tpl.prompt,
        assigned_role: tpl.assigned_role,
        options: tpl.options ? tpl.options.map((o) => ({ ...o })) : null,
        status: "pending",
      });
    }
  }
  return db.tasks.filter((t) => t.room_id === roomId && t.day === day).length;
}

function entryOf(room: Room, player: Player): RoomEntry {
  return { roomId: room.id, playerId: player.id, code: room.code, role: player.role };
}

function toSettleResult(db: LocalDB, room: Room, diary: Diary): SettleResult {
  return {
    day: diary.day,
    content: diary.content,
    ai_comment: diary.ai_comment,
    room: {
      level: room.level,
      exp: room.exp,
      hunger: room.hunger,
      mood: room.mood,
      energy: room.energy,
      intimacy: room.intimacy,
    },
  };
}

export const localBackend: GameBackend = {
  mode: "local",

  async createRoom(input: CreateRoomInput) {
    const db = load();
    const name = input.petName.trim() || "小团子";
    const type = input.petType || "cat";
    const personality = input.personality || "clingy";
    const nick = input.nickname.trim() || "主人A";

    if (name.length > 20) throw new Error("宠物名字过长");
    if (nick.length > 20) throw new Error("昵称过长");
    if (!["cat", "dog", "other"].includes(type)) throw new Error("宠物类型无效");
    if (!["clingy", "gluttony", "tsundere", "quiet"].includes(personality)) throw new Error("性格无效");

    const room: Room = {
      id: crypto.randomUUID(),
      code: genCode(db),
      pet_name: name,
      pet_type: type,
      personality,
      day: 1,
      level: 1,
      exp: 0,
      hunger: 60,
      mood: 60,
      energy: 60,
      intimacy: 0,
      status: "waiting",
      expires_at: new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString(),
    };
    const player: Player = {
      id: crypto.randomUUID(),
      room_id: room.id,
      user_id: uid(),
      nickname: nick,
      role: "A",
    };
    db.rooms.push(room);
    db.players.push(player);
    save(db);
    return entryOf(room, player);
  },

  async joinRoom(code, nickname) {
    const db = load();
    const nick = nickname.trim() || "主人B";
    if (nick.length > 20) throw new Error("昵称过长");

    const room = db.rooms.find((r) => r.code === code.trim());
    if (!room) throw new Error("房间不存在");
    if (new Date(room.expires_at).getTime() < Date.now()) throw new Error("房间已过期");

    const existing = db.players.find((p) => p.room_id === room.id && p.user_id === uid());
    if (existing) return entryOf(room, existing);

    if (room.status !== "waiting") throw new Error("游戏已开始，不能加入");
    if (db.players.filter((p) => p.room_id === room.id).length >= 2) throw new Error("房间已满");

    const player: Player = {
      id: crypto.randomUUID(),
      room_id: room.id,
      user_id: uid(),
      nickname: nick,
      role: "B",
    };
    db.players.push(player);
    save(db);
    return entryOf(room, player);
  },

  async startGame(roomId) {
    const db = load();
    const room = findRoom(db, roomId);
    const me = findMe(db, roomId);
    if (me.role !== "A") throw new Error("只有房主可以开始");
    if (room.status !== "waiting") throw new Error("当前状态不能开始");
    if (db.players.filter((p) => p.room_id === roomId).length < 2) throw new Error("等待对方加入");

    room.status = "playing";
    room.day = 1;
    createDayTasks(db, roomId, 1);
    save(db);
  },

  async submitCare(taskId, choice, content) {
    const db = load();
    const task = db.tasks.find((t) => t.id === taskId);
    if (!task) throw new Error("任务不存在");
    const me = findMe(db, task.room_id);
    const room = findRoom(db, task.room_id);

    if (room.status === "ended") throw new Error("这一轮已经结束了");
    if (task.day !== room.day) throw new Error("这不是今天的任务");
    if (task.status === "completed") return { status: "completed", task_type: task.task_type };

    if (task.assigned_role !== "BOTH" && me.role !== task.assigned_role) throw new Error("这不是你的任务");

    let finalChoice: string | null = null;
    let finalContent: string | null = null;

    if (task.task_type === "feed" || task.task_type === "walk") {
      const options = task.options ?? [];
      if (!choice || !options.some((o) => o.id === choice)) throw new Error("选项无效");
      finalChoice = choice;
    } else {
      const text = (content ?? "").trim();
      if (!text) throw new Error("写一句话吧");
      if (text.length > 200) throw new Error("内容过长");
      finalContent = text;
    }

    const exists = db.submissions.some((s) => s.task_id === taskId && s.player_id === me.id);
    if (!exists) {
      db.submissions.push({
        id: crypto.randomUUID(),
        task_id: taskId,
        room_id: task.room_id,
        player_id: me.id,
        choice: finalChoice,
        content: finalContent,
        created_at: nowISO(),
      });
    }

    const count = db.submissions.filter((s) => s.task_id === taskId).length;
    const need = task.assigned_role === "BOTH" ? 2 : 1;
    if (count >= need) {
      task.status = "completed";
      save(db);
      return { status: "completed", task_type: task.task_type };
    }
    save(db);
    return { status: "waiting", task_type: task.task_type };
  },

  async settleDay(roomId, day) {
    const db = load();
    findMe(db, roomId);
    const room = findRoom(db, roomId);
    if (room.day !== day) throw new Error("天数不匹配");

    const existing = db.diaries.find((d) => d.room_id === roomId && d.day === day);
    if (existing) return toSettleResult(db, room, existing);

    const tasks = db.tasks.filter((t) => t.room_id === roomId && t.day === day);
    const done = tasks.filter((t) => t.status === "completed");
    if (tasks.length !== 3 || done.length !== 3) throw new Error("今天的照顾还没全部完成");

    const subsOf = (type: TaskType) => {
      const task = tasks.find((t) => t.task_type === type);
      if (!task) return [];
      return db.submissions.filter((s) => s.task_id === task.id);
    };
    const feedChoice = subsOf("feed")[0]?.choice ?? null;
    const walkChoice = subsOf("walk")[0]?.choice ?? null;
    const chatSubs = subsOf("chat");
    const chatCount = chatSubs.length;

    // 自然衰减
    let hunger = clampStat(room.hunger + DECAY.hunger);
    let mood = clampStat(room.mood + DECAY.mood);
    let energy = clampStat(room.energy + DECAY.energy);

    // 喂食（A）
    const feed = FEED_EFFECTS[feedChoice ?? ""];
    if (feed) {
      hunger = clampStat(hunger + feed.hunger);
      mood = clampStat(mood + feed.mood);
    }
    // 遛弯（B）
    const walk = WALK_EFFECTS[walkChoice ?? ""];
    if (walk) {
      mood = clampStat(mood + walk.mood);
      energy = clampStat(energy + walk.energy);
    }
    // 聊天（BOTH）
    mood = clampStat(mood + (chatCount >= 2 ? CHAT_BOTH_MOOD : CHAT_ONE_MOOD));

    // 经验与升级
    let exp = room.exp + DAY_EXP;
    let level = room.level;
    while (exp >= level * 100 && level < MAX_LEVEL) {
      exp -= level * 100;
      level += 1;
    }

    room.hunger = hunger;
    room.mood = mood;
    room.energy = energy;
    room.exp = exp;
    room.level = level;
    room.intimacy += 1;
    room.status = "settling";

    for (const u of UNLOCKS) {
      if (level >= u.level && !db.unlocks.some((x) => x.room_id === roomId && x.item === u.item)) {
        db.unlocks.push({ room_id: roomId, item: u.item, unlocked_at: nowISO() });
      }
    }

    const diary: Diary = {
      id: crypto.randomUUID(),
      room_id: roomId,
      day,
      content: FALLBACK_DIARY,
      // 本地演示模式用本地生成的宠物口吻代替 AI 评语
      ai_comment: petVoice({
        petName: room.pet_name,
        personality: room.personality,
        day,
        feed: feedChoice,
        walk: walkChoice,
        chatCount,
        chats: chatSubs.map((s) => s.content ?? ""),
      }),
      created_at: nowISO(),
    };
    db.diaries.push(diary);
    save(db);
    return toSettleResult(db, room, diary);
  },

  async nextDay(roomId) {
    const db = load();
    findMe(db, roomId);
    const room = findRoom(db, roomId);
    if (room.status !== "settling") throw new Error("请先完成今天的照顾");
    if (!db.diaries.some((d) => d.room_id === roomId && d.day === room.day)) throw new Error("今天还没有结算");

    if (room.day >= MAX_DAY) {
      room.status = "ended";
      save(db);
      return { status: "ended", day: room.day };
    }

    const newDay = room.day + 1;
    room.day = newDay;
    room.status = "playing";
    createDayTasks(db, roomId, newDay);
    save(db);
    return { status: "playing", day: newDay };
  },

  async fetchStateByCode(code) {
    const db = load();
    const room = db.rooms.find((r) => r.code === code.trim());
    if (!room) throw new Error("房间不存在，或你还不是房间成员");

    const players = db.players
      .filter((p) => p.room_id === room.id)
      .sort((a, b) => (a.role === b.role ? 0 : a.role === "A" ? -1 : 1));
    const me = players.find((p) => p.user_id === uid()) ?? null;
    const tasks = db.tasks
      .filter((t) => t.room_id === room.id && t.day === room.day)
      .sort((a, b) => ["feed", "walk", "chat"].indexOf(a.task_type) - ["feed", "walk", "chat"].indexOf(b.task_type));
    const taskIds = new Set(tasks.map((t) => t.id));
    const submissions = db.submissions.filter((s) => taskIds.has(s.task_id));
    const diaries = db.diaries.filter((d) => d.room_id === room.id).sort((a, b) => b.day - a.day);
    const messages = db.messages
      .filter((m) => m.room_id === room.id)
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .slice(-100);
    const unlocks = db.unlocks.filter((u) => u.room_id === room.id);

    const state: RoomState = { room, players, tasks, submissions, diaries, messages, unlocks, me };
    return state;
  },

  async sendMessage(roomId, content) {
    const db = load();
    const me = findMe(db, roomId);
    const text = content.trim();
    if (text.length < 1 || text.length > 200) throw new Error("留言需要 1~200 个字");
    db.messages.push({
      id: crypto.randomUUID(),
      room_id: roomId,
      player_id: me.id,
      content: text,
      created_at: nowISO(),
    });
    save(db);
  },

  async requestDiaryAI() {
    // 本地演示模式在日结时已经写好了本地生成的宠物口吻评语
  },

  subscribe(roomId, onChange) {
    void roomId;
    let ch: BroadcastChannel | null = null;
    const handler = () => onChange();
    try {
      if (typeof BroadcastChannel !== "undefined") {
        ch = new BroadcastChannel(CHANNEL_NAME);
        ch.onmessage = handler;
      }
      window.addEventListener("storage", handler);
    } catch {
      /* ignore */
    }
    return () => {
      try {
        window.removeEventListener("storage", handler);
        ch?.close();
      } catch {
        /* ignore */
      }
    };
  },
};
