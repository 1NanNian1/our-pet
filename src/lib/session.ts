import type { Role } from "./types";

export interface Identity {
  roomId: string;
  playerId: string;
  code: string;
  role: Role;
}

export type Mode = "supabase" | "local";

const ID_KEY: Record<Mode, string> = {
  supabase: "pet.identity.supabase",
  local: "pet.identity.local",
};

// 本地演示模式：同一浏览器开两个标签页 = 两个玩家，所以身份按标签页（sessionStorage）存
function store(mode: Mode): Storage | null {
  if (typeof window === "undefined") return null;
  return mode === "local" ? window.sessionStorage : window.localStorage;
}

export function loadIdentity(mode: Mode): Identity | null {
  try {
    const raw = store(mode)?.getItem(ID_KEY[mode]);
    if (!raw) return null;
    const v = JSON.parse(raw) as Identity;
    if (!v?.roomId || !v?.playerId || !v?.code) return null;
    return v;
  } catch {
    return null;
  }
}

export function saveIdentity(mode: Mode, identity: Identity) {
  try {
    store(mode)?.setItem(ID_KEY[mode], JSON.stringify(identity));
  } catch {
    /* 隐私模式下写入失败时忽略，本次会话仍可用 */
  }
}

export function clearIdentity(mode: Mode) {
  try {
    store(mode)?.removeItem(ID_KEY[mode]);
  } catch {
    /* ignore */
  }
}

/** 本地演示模式的玩家 uid：按标签页区分 */
export function getLocalUid(): string {
  const KEY = "pet.local.uid";
  try {
    let uid = window.sessionStorage.getItem(KEY);
    if (!uid) {
      uid = crypto.randomUUID();
      window.sessionStorage.setItem(KEY, uid);
    }
    return uid;
  } catch {
    return "00000000-0000-4000-8000-000000000000";
  }
}
