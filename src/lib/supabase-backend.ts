/**
 * Supabase 后端：配置了 NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY 时启用。
 * 所有写操作都走 supabase/setup.sql 里的 security definer RPC，读操作受 RLS 保护。
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "./config";
import type {
  CareTask,
  CreateRoomInput,
  Diary,
  GameBackend,
  Message,
  Player,
  Room,
  RoomSeats,
  RoomState,
  RoomStatus,
  SettleResult,
  Submission,
  SubmitResult,
  Unlock,
} from "./types";

let client: SupabaseClient | null = null;

function getClient(): SupabaseClient {
  if (!client) {
    client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    });
  }
  return client;
}

function mapError(msg: string): string {
  if (/anonymous sign-ins? (are|is) disabled/i.test(msg)) {
    return "Supabase 还没开启匿名登录：控制台 Authentication → Sign In / Providers → 打开 Allow anonymous sign-ins";
  }
  if (/invalid api key|no api key/i.test(msg)) {
    return "Supabase 公钥无效，请检查 NEXT_PUBLIC_SUPABASE_ANON_KEY";
  }
  if (/failed to fetch|networkerror|load failed/i.test(msg)) {
    return "连不上 Supabase，请检查网络或 NEXT_PUBLIC_SUPABASE_URL";
  }
  if (/permission denied/i.test(msg)) {
    return "没有权限执行该操作，请确认已经在 Supabase 执行过 supabase/setup.sql";
  }
  if (/does not exist|schema cache/i.test(msg)) {
    return "数据库里还没有对应的函数或表，请先在 Supabase 执行 supabase/setup.sql";
  }
  return msg;
}

let authPromise: Promise<string> | null = null;

async function ensureAuth(): Promise<string> {
  if (!authPromise) {
    authPromise = (async () => {
      const c = getClient();
      const { data } = await c.auth.getSession();
      if (data.session?.user) return data.session.user.id;

      const { data: signed, error } = await c.auth.signInAnonymously();
      if (error || !signed.user) {
        throw new Error(mapError(error?.message ?? "匿名登录失败"));
      }
      return signed.user.id;
    })().catch((e) => {
      authPromise = null;
      throw e;
    });
  }
  return authPromise;
}

async function callRpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const c = getClient();
  await ensureAuth();
  const { data, error } = await c.rpc(fn, args);
  if (error) throw new Error(mapError(error.message));
  return data as T;
}

export const supabaseBackend: GameBackend = {
  mode: "supabase",

  async createRoom(input: CreateRoomInput) {
    const r = await callRpc<{ room_id: string; player_id: string; code: string; role: "A" | "B" }>("create_room", {
      p_pet_name: input.petName,
      p_pet_type: input.petType,
      p_personality: input.personality,
      p_nickname: input.nickname,
    });
    return { roomId: r.room_id, playerId: r.player_id, code: r.code, role: r.role };
  },

  async joinRoom(code, nickname) {
    const r = await callRpc<{ room_id: string; player_id: string; code: string; role: "A" | "B" }>("join_room", {
      p_code: code,
      p_nickname: nickname,
    });
    return { roomId: r.room_id, playerId: r.player_id, code: r.code, role: r.role };
  },

  async roomSeats(code) {
    const r = await callRpc<{
      room_id: string;
      code: string;
      pet_name: string;
      status: RoomStatus;
      seats: { role: "A" | "B"; nickname: string }[];
    }>("room_seats", { p_code: code });
    return {
      roomId: r.room_id,
      code: r.code,
      petName: r.pet_name,
      status: r.status,
      seats: r.seats ?? [],
    };
  },

  async claimSeat(code, role) {
    const r = await callRpc<{ room_id: string; player_id: string; code: string; role: "A" | "B" }>("claim_seat", {
      p_code: code,
      p_role: role,
    });
    return { roomId: r.room_id, playerId: r.player_id, code: r.code, role: r.role };
  },

  async startGame(roomId) {
    await callRpc("start_game", { p_room_id: roomId });
  },

  async submitCare(taskId, choice, content) {
    return callRpc<SubmitResult>("submit_care", {
      p_task_id: taskId,
      p_choice: choice,
      p_content: content,
    });
  },

  async settleDay(roomId, day) {
    const r = await callRpc<{
      day: number;
      content: string;
      ai_comment: string | null;
      room: SettleResult["room"];
    }>("settle_day", { p_room_id: roomId, p_day: day });
    return {
      day: r.day,
      content: r.content,
      ai_comment: r.ai_comment,
      room: {
        level: r.room.level,
        exp: r.room.exp,
        hunger: r.room.hunger,
        mood: r.room.mood,
        energy: r.room.energy,
        intimacy: r.room.intimacy ?? 0,
      },
    };
  },

  async nextDay(roomId) {
    const r = await callRpc<{ status: RoomStatus; day: number }>("next_day", { p_room_id: roomId });
    return { status: r.status, day: r.day };
  },

  async fetchStateByCode(code) {
    const c = getClient();
    const uid = await ensureAuth();

    const { data: roomRow, error: roomErr } = await c.from("rooms").select("*").eq("code", code).maybeSingle();
    if (roomErr) throw new Error(mapError(roomErr.message));
    if (!roomRow) throw new Error("房间不存在，或你还不是房间成员");
    const room = roomRow as Room;

    const [playersRes, tasksRes, diariesRes, messagesRes, unlocksRes] = await Promise.all([
      c.from("players").select("*").eq("room_id", room.id),
      c.from("care_tasks").select("*").eq("room_id", room.id).eq("day", room.day),
      c.from("pet_diaries").select("*").eq("room_id", room.id).order("day", { ascending: false }),
      c.from("messages").select("*").eq("room_id", room.id).order("created_at", { ascending: true }).limit(100),
      c.from("unlocks").select("*").eq("room_id", room.id),
    ]);
    for (const res of [playersRes, tasksRes, diariesRes, messagesRes, unlocksRes]) {
      if (res.error) throw new Error(mapError(res.error.message));
    }

    const players = ((playersRes.data ?? []) as Player[]).sort((a, b) =>
      a.role === b.role ? 0 : a.role === "A" ? -1 : 1
    );
    const me = players.find((p) => p.user_id === uid) ?? null;

    const order: Record<string, number> = { feed: 0, walk: 1, chat: 2 };
    const tasks = ((tasksRes.data ?? []) as CareTask[]).sort(
      (a, b) => (order[a.task_type] ?? 9) - (order[b.task_type] ?? 9)
    );

    let submissions: Submission[] = [];
    if (tasks.length > 0) {
      const { data, error } = await c
        .from("care_submissions")
        .select("*")
        .in(
          "task_id",
          tasks.map((t) => t.id)
        );
      if (error) throw new Error(mapError(error.message));
      submissions = (data ?? []) as Submission[];
    }

    const state: RoomState = {
      room,
      players,
      tasks,
      submissions,
      diaries: (diariesRes.data ?? []) as Diary[],
      messages: (messagesRes.data ?? []) as Message[],
      unlocks: (unlocksRes.data ?? []) as Unlock[],
      me,
    };
    return state;
  },

  async sendMessage(roomId, content) {
    const c = getClient();
    const uid = await ensureAuth();
    const { data: player, error: pErr } = await c
      .from("players")
      .select("id")
      .eq("room_id", roomId)
      .eq("user_id", uid)
      .maybeSingle();
    if (pErr) throw new Error(mapError(pErr.message));
    if (!player) throw new Error("不在房间内");

    const { error } = await c.from("messages").insert({
      room_id: roomId,
      player_id: (player as { id: string }).id,
      content: content.trim(),
    });
    if (error) throw new Error(mapError(error.message));
  },

  async requestDiaryAI(roomId, day) {
    const c = getClient();
    await ensureAuth();
    const { error } = await c.functions.invoke("generate-pet-diary", {
      body: { room_id: roomId, day },
    });
    if (error) throw new Error(mapError(error.message));
  },

  subscribe(roomId, onChange) {
    const c = getClient();
    // 匿名会话的 token 同步给 Realtime，否则 postgres_changes 会被 RLS 拦下
    void c.auth.getSession().then(({ data }) => {
      const token = data.session?.access_token;
      if (token) {
        try {
          c.realtime.setAuth(token);
        } catch {
          /* 旧版本 SDK 无此方法时忽略 */
        }
      }
    });

    const filter = `room_id=eq.${roomId}`;
    const channel = c
      .channel(`pet-room:${roomId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "rooms", filter: `id=eq.${roomId}` }, onChange)
      .on("postgres_changes", { event: "*", schema: "public", table: "players", filter }, onChange)
      .on("postgres_changes", { event: "*", schema: "public", table: "care_tasks", filter }, onChange)
      .on("postgres_changes", { event: "*", schema: "public", table: "care_submissions", filter }, onChange)
      .on("postgres_changes", { event: "*", schema: "public", table: "pet_diaries", filter }, onChange)
      .on("postgres_changes", { event: "*", schema: "public", table: "messages", filter }, onChange)
      .subscribe();

    return () => {
      void c.removeChannel(channel);
    };
  },
};
