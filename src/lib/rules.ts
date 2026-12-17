import type { AssignedRole, Personality, PetType, TaskType } from "./types";

export const MAX_DAY = 30;
export const MAX_LEVEL = 10;
export const DAY_EXP = 50;
export const CHAT_BOTH_MOOD = 15;
export const CHAT_ONE_MOOD = 5;
export const DECAY = { hunger: -20, mood: -5, energy: 15 } as const;
export const FALLBACK_DIARY = "今天被照顾得很好，我记下了。";

export const PET_TYPES: { id: PetType; label: string; emoji: string; desc: string }[] = [
  { id: "cat", label: "小猫", emoji: "🐱", desc: "会踩奶，也会假装听不见" },
  { id: "dog", label: "小狗", emoji: "🐶", desc: "你一进门它就摇尾巴" },
  { id: "other", label: "其他", emoji: "🐹", desc: "仓鼠、兔子，或者一只小恐龙" },
];

export const PERSONALITIES: { id: Personality; label: string; emoji: string; desc: string }[] = [
  { id: "clingy", label: "黏人", emoji: "🥰", desc: "你走到哪它跟到哪" },
  { id: "gluttony", label: "贪吃", emoji: "🍖", desc: "听见包装袋响就冲过来" },
  { id: "tsundere", label: "傲娇", emoji: "😤", desc: "嘴上嫌弃，身体很诚实" },
  { id: "quiet", label: "安静", emoji: "🌙", desc: "不吵不闹，但总在你脚边" },
];

export interface TaskTemplate {
  task_type: TaskType;
  title: string;
  prompt: string;
  assigned_role: AssignedRole;
  options: { id: string; text: string }[] | null;
}

/** 与 supabase/functions.sql 里 create_day_tasks 的常量保持一致 */
export const TASK_TEMPLATES: TaskTemplate[] = [
  {
    task_type: "feed",
    title: "喂食",
    prompt: "今天给它吃什么？",
    assigned_role: "A",
    options: [
      { id: "pet_food", text: "宠物粮" },
      { id: "canned", text: "罐头" },
      { id: "homemade", text: "自制零食" },
    ],
  },
  {
    task_type: "walk",
    title: "遛弯",
    prompt: "带它去哪走走？",
    assigned_role: "B",
    options: [
      { id: "park", text: "公园" },
      { id: "river", text: "河边" },
      { id: "neighborhood", text: "小区" },
    ],
  },
  {
    task_type: "chat",
    title: "聊天",
    prompt: "对它说一句话",
    assigned_role: "BOTH",
    options: null,
  },
];

export const FEED_EFFECTS: Record<string, { hunger: number; mood: number }> = {
  pet_food: { hunger: 30, mood: 0 },
  canned: { hunger: 25, mood: 10 },
  homemade: { hunger: 15, mood: 20 },
};

export const WALK_EFFECTS: Record<string, { mood: number; energy: number }> = {
  park: { mood: 15, energy: -20 },
  river: { mood: 20, energy: -15 },
  neighborhood: { mood: 10, energy: -10 },
};

export const OPTION_LABELS: Record<string, string> = {
  pet_food: "宠物粮",
  canned: "罐头",
  homemade: "自制零食",
  park: "公园",
  river: "河边",
  neighborhood: "小区",
};

export interface UnlockDef {
  item: string;
  name: string;
  emoji: string;
  level: number;
  desc: string;
}

export const UNLOCKS: UnlockDef[] = [
  { item: "cozy_bed", name: "小窝软垫", emoji: "🛏️", level: 2, desc: "它终于愿意睡在自己的窝里了" },
  { item: "toy_ball", name: "新玩具", emoji: "🎾", level: 3, desc: "一个会响的球，能玩一整个下午" },
  { item: "new_look", name: "新外观", emoji: "🎀", level: 5, desc: "换了一身毛，走路都带风" },
  { item: "window_seat", name: "窗边座位", emoji: "🪟", level: 7, desc: "晒太阳的专属位置" },
];

export const STATUS_LABEL: Record<string, string> = {
  waiting: "等对方加入",
  playing: "照顾中",
  settling: "今天结束啦",
  ended: "这一轮结束了",
};

export const clampStat = (v: number) => Math.max(0, Math.min(100, v));
export const expNeeded = (level: number) => level * 100;

export function petTypeMeta(type: PetType) {
  return PET_TYPES.find((t) => t.id === type) ?? PET_TYPES[0];
}

export function personalityMeta(p: Personality) {
  return PERSONALITIES.find((x) => x.id === p) ?? PERSONALITIES[0];
}

/** 根据当前数值给一句状态描述 */
export function petMoodLine(room: { hunger: number; mood: number; energy: number }): string {
  if (room.hunger < 30) return "肚子咕咕叫了，一直盯着食盆看。";
  if (room.mood < 30) return "今天有点低落，趴在角落里不理人。";
  if (room.energy < 25) return "玩累了，眼皮在打架。";
  if (room.mood >= 85 && room.hunger >= 70) return "心情超好，尾巴快要摇断了。";
  if (room.energy >= 85) return "精力旺盛，正在屋里来回巡逻。";
  return "状态还不错，正在安静地陪着你。";
}
