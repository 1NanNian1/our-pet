import { OPTION_LABELS, personalityMeta } from "./rules";
import type { Diary, Personality } from "./types";

interface VoiceInput {
  petName: string;
  personality: Personality;
  day: number;
  feed: string | null;
  walk: string | null;
  chatCount: number;
  chats: string[];
}

/**
 * 宠物口吻的日记兜底文案（≤40 字）：
 * 本地演示模式直接用它当 ai_comment；Supabase 模式下 Edge Function 没部署/失败时前端用它兜底。
 */
export function petVoice(input: VoiceInput): string {
  const feed = OPTION_LABELS[input.feed ?? ""] ?? "好吃的";
  const walk = OPTION_LABELS[input.walk ?? ""] ?? "外面";
  const chatLine = input.chats.find((c) => c && c.trim().length > 0)?.trim() ?? "";
  const snippet = chatLine.length > 8 ? chatLine.slice(0, 8) + "…" : chatLine;

  const pools: Record<Personality, string[]> = {
    clingy: [
      `今天${feed}好好吃，${walk}的时候我一直回头看你们。`,
      `你们说「${snippet}」的时候，我的尾巴动了一下。`,
      `${feed}吃完了，${walk}也去了。明天也要一起哦。`,
    ],
    gluttony: [
      `${feed}才半饱……明天能不能再来一份？`,
      `${walk}走完更饿了，${feed}的碗好像有点小。`,
      `听见袋子响我就冲过来了！今天${feed}最好吃。`,
    ],
    tsundere: [
      `哼，${walk}也就一般般吧。……明天还去。`,
      `${feed}还行，勉强给你们打八分。`,
      `才不是想你们呢，只是刚好路过门口。`,
    ],
    quiet: [
      `今天很安静。${feed}和${walk}，我都记得。`,
      `你们说「${snippet}」的时候，我悄悄靠近了一点。`,
      `趴在${walk === "外面" ? "窗边" : walk}旁边，等你们回来。`,
    ],
  };

  const pool = pools[input.personality] ?? pools.clingy;
  const pick = pool[input.day % pool.length];
  return input.chatCount < 2 && input.personality !== "quiet" ? `${pick}今天有一句话没听完，有点小失落。` : pick;
}

/** 展示用：优先 AI 评语，其次兜底内容 */
export function diaryText(diary: Diary, fallback?: string): string {
  if (diary.ai_comment && diary.ai_comment.trim()) return diary.ai_comment.trim();
  if (fallback) return fallback;
  return diary.content;
}

export function personalityLabel(p: Personality): string {
  return personalityMeta(p).label;
}
