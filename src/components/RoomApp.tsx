"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { getBackend } from "@/lib/backend";
import { petVoice } from "@/lib/petVoice";
import { UNLOCKS } from "@/lib/rules";
import { clearIdentity, saveIdentity } from "@/lib/session";
import type { Role, RoomSeats, RoomState, SettleResult } from "@/lib/types";
import Lobby from "./Lobby";
import TabBar, { type TabKey } from "./TabBar";
import PetHome from "./PetHome";
import CarePage from "./CarePage";
import DiaryPage from "./DiaryPage";
import MessagesPage from "./MessagesPage";
import GrowthPage from "./GrowthPage";
import DiaryModal from "./DiaryModal";
import EndedView from "./EndedView";

const backend = getBackend();
const mode = backend.mode;

export type RoomPage = "home" | "care" | "diary" | "messages" | "growth";

interface Props {
  code: string;
  page: RoomPage;
}

function errMsg(e: unknown): string {
  return e instanceof Error && e.message ? e.message : "出了点小问题，请再试一次";
}

/** 用当天任务与提交生成宠物口吻的兜底日记（AI 评语没生成时用） */
function voiceFromState(state: RoomState): string {
  const { room, tasks, submissions } = state;
  const idOf = (t: string) => tasks.find((x) => x.task_type === t)?.id;
  const feed = submissions.find((s) => s.task_id === idOf("feed"))?.choice ?? null;
  const walk = submissions.find((s) => s.task_id === idOf("walk"))?.choice ?? null;
  const chats = submissions.filter((s) => s.task_id === idOf("chat") && s.content).map((s) => s.content as string);
  return petVoice({
    petName: room.pet_name,
    personality: room.personality,
    day: room.day,
    feed,
    walk,
    chatCount: chats.length,
    chats,
  });
}

interface SettleInfo {
  result: SettleResult;
  newUnlocks: string[];
}

export default function RoomApp({ code, page }: Props) {
  const router = useRouter();
  const [booted, setBooted] = useState(false);
  const [state, setState] = useState<RoomState | null>(null);
  const [gate, setGate] = useState(false);
  const [fatal, setFatal] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [settleInfo, setSettleInfo] = useState<SettleInfo | null>(null);
  const [gateNick, setGateNick] = useState("");
  const [seats, setSeats] = useState<RoomSeats | null>(null);
  const busyRef = useRef(false);

  useEffect(() => {
    const t = setTimeout(() => setBooted(true), 0);
    if (typeof navigator !== "undefined" && "serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    return () => clearTimeout(t);
  }, []);

  // 门槛页：拉一下房间里的两个座位，方便换设备 / 主屏幕 App（存储独立）用原身份回来
  useEffect(() => {
    if (!gate || !backend.roomSeats) return;
    let cancelled = false;
    void backend
      .roomSeats(code)
      .then((s) => {
        if (!cancelled) setSeats(s);
      })
      .catch(() => {
        /* 房间不存在等情况：不显示恢复入口即可 */
      });
    return () => {
      cancelled = true;
    };
  }, [gate, code]);

  const refresh = useCallback(async (c: string) => {
    try {
      const s = await backend.fetchStateByCode(c);
      setState(s);
      setFatal(null);
      setGate(false);
    } catch (e) {
      const m = errMsg(e);
      if (/房间不存在|不是房间成员/.test(m)) {
        setGate(true);
        setState(null);
      } else {
        setFatal(m);
      }
    }
  }, []);

  // 进入页面：拉取状态 + 低频轮询兜底（实时订阅挂了也能同步）
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const s = await backend.fetchStateByCode(code);
        if (!cancelled) {
          setState(s);
          setFatal(null);
          setGate(false);
        }
      } catch (e) {
        if (!cancelled) {
          const m = errMsg(e);
          if (/房间不存在|不是房间成员/.test(m)) {
            setGate(true);
            setState(null);
          } else {
            setFatal(m);
          }
        }
      }
    })();

    const poll = setInterval(() => {
      if (!cancelled && document.visibilityState === "visible") void refresh(code);
    }, 4000);

    return () => {
      cancelled = true;
      clearInterval(poll);
    };
  }, [code, refresh]);

  // 拿到 room.id 后订阅 Realtime
  const roomId = state?.room.id ?? null;
  useEffect(() => {
    if (!roomId) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const unsub = backend.subscribe(roomId, () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void refresh(code), 180);
    });
    return () => {
      unsub();
      if (timer) clearTimeout(timer);
    };
  }, [roomId, code, refresh]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  const run = useCallback(async <T,>(fn: () => Promise<T>): Promise<T | null> => {
    if (busyRef.current) return null;
    busyRef.current = true;
    setBusy(true);
    try {
      return await fn();
    } catch (e) {
      setToast(errMsg(e));
      return null;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, []);

  const handleJoinGate = async () => {
    const entry = await run(() => backend.joinRoom(code, gateNick));
    if (!entry) return;
    saveIdentity(mode, { roomId: entry.roomId, playerId: entry.playerId, code: entry.code, role: entry.role });
    await refresh(code);
  };

  const handleClaimSeat = async (role: Role) => {
    if (!backend.claimSeat) return;
    const entry = await run(() => backend.claimSeat!(code, role));
    if (!entry) return;
    saveIdentity(mode, { roomId: entry.roomId, playerId: entry.playerId, code: entry.code, role: entry.role });
    await refresh(code);
  };

  const handleStart = async () => {
    if (!state) return;
    const res = await run(() => backend.startGame(state.room.id));
    if (res !== null) await refresh(code);
  };

  const handleSubmitCare = async (taskId: string, choice: string | null, content: string | null) => {
    const res = await run(() => backend.submitCare(taskId, choice, content));
    if (res) await refresh(code);
    return res;
  };

  const handleSettle = async () => {
    if (!state) return;
    const before = new Set(state.unlocks.map((u) => u.item));
    const res = await run(() => backend.settleDay(state.room.id, state.room.day));
    if (!res) return;
    const newUnlocks = UNLOCKS.filter((u) => res.room.level >= u.level && !before.has(u.item)).map((u) => u.item);
    setSettleInfo({ result: res, newUnlocks });
    await refresh(code);
    // AI 日记评语：失败静默，前端用兜底文案
    void backend
      .requestDiaryAI(state.room.id, state.room.day)
      .then(() => refresh(code))
      .catch(() => {});
  };

  const handleNextDay = async () => {
    if (!state) return;
    const res = await run(() => backend.nextDay(state.room.id));
    if (!res) return;
    setSettleInfo(null);
    await refresh(code);
    if (res.status === "playing") router.push(`/room/${code}`);
  };

  const handleSendMessage = async (content: string) => {
    if (!state) return;
    const res = await run(() => backend.sendMessage(state.room.id, content));
    if (res !== null) await refresh(code);
  };

  const handleLeave = () => {
    clearIdentity(mode);
    router.push("/");
  };

  // ---------- 渲染 ----------
  let body: React.ReactNode;
  if (!booted) {
    body = <Splash text="正在打开小窝…" />;
  } else if (gate) {
    body = (
      <JoinGate
        code={code}
        nickname={gateNick}
        onNickname={setGateNick}
        busy={busy}
        onJoin={() => void handleJoinGate()}
        seats={seats}
        onClaim={(role) => void handleClaimSeat(role)}
      />
    );
  } else if (fatal && !state) {
    body = <ErrorScreen message={fatal} onRetry={() => void refresh(code)} onHome={() => router.push("/")} />;
  } else if (!state) {
    body = <Splash text="正在推开门…" />;
  } else if (!state.me) {
    body = (
      <JoinGate
        code={code}
        nickname={gateNick}
        onNickname={setGateNick}
        busy={busy}
        onJoin={() => void handleJoinGate()}
        seats={seats}
        onClaim={(role) => void handleClaimSeat(role)}
      />
    );
  } else if (state.room.status === "waiting") {
    body = <Lobby state={state} busy={busy} onStart={handleStart} onLeave={handleLeave} />;
  } else if (state.room.status === "ended" && page !== "diary") {
    body = <EndedView state={state} code={code} onLeave={handleLeave} />;
  } else {
    const currentDiary = state.diaries.find((d) => d.day === state.room.day) ?? null;
    const settling = state.room.status === "settling";
    const derivedResult: SettleResult | null =
      settling && currentDiary
        ? {
            day: currentDiary.day,
            content: currentDiary.content,
            ai_comment: currentDiary.ai_comment,
            room: {
              level: state.room.level,
              exp: state.room.exp,
              hunger: state.room.hunger,
              mood: state.room.mood,
              energy: state.room.energy,
              intimacy: state.room.intimacy,
            },
          }
        : null;
    const modalResult = settleInfo?.result ?? derivedResult;
    const modalText = currentDiary?.ai_comment?.trim() || voiceFromState(state);
    const tab: TabKey = page === "growth" ? "home" : page;

    body = (
      <>
        {page === "home" && <PetHome state={state} code={code} />}
        {page === "care" && <CarePage state={state} busy={busy} onSubmit={handleSubmitCare} onSettle={handleSettle} />}
        {page === "diary" && <DiaryPage state={state} fallbackCurrentDay={voiceFromState(state)} />}
        {page === "messages" && <MessagesPage state={state} busy={busy} onSend={handleSendMessage} />}
        {page === "growth" && <GrowthPage state={state} />}
        {state.room.status !== "ended" && <TabBar code={code} active={tab} />}
        {modalResult && currentDiary && (
          <DiaryModal
            result={modalResult}
            petType={state.room.pet_type}
            text={modalText}
            newUnlocks={settleInfo?.newUnlocks ?? []}
            busy={busy}
            onNext={() => void handleNextDay()}
          />
        )}
      </>
    );
  }

  return (
    <div className="min-h-dvh">
      {body}
      {toast && (
        <div
          data-testid="toast"
          className="fixed bottom-24 left-1/2 z-[60] w-max max-w-[86vw] -translate-x-1/2 rounded-2xl bg-ink px-4 py-2.5 text-center text-xs leading-relaxed text-paper shadow-float animate-pop"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

function Splash({ text }: { text: string }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-3 text-muted">
      <div className="floaty flex h-16 w-16 items-center justify-center rounded-[1.5rem] bg-peach shadow-card">
        <span className="text-3xl">🐾</span>
      </div>
      <p className="text-sm">{text}</p>
    </div>
  );
}

function ErrorScreen({ message, onRetry, onHome }: { message: string; onRetry: () => void; onHome: () => void }) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col items-center justify-center px-6 text-center">
      <p className="text-4xl">🫧</p>
      <h1 className="mt-4 font-rounded text-xl font-bold text-ink">没能进到小窝里</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">{message}</p>
      <div className="mt-6 flex w-full gap-2">
        <button onClick={onRetry} className="flex-1 rounded-2xl bg-peach py-3 text-sm font-semibold text-paper transition active:scale-[0.98]">
          重试
        </button>
        <button onClick={onHome} className="flex-1 rounded-2xl border border-line bg-paper py-3 text-sm font-medium text-ink transition active:scale-[0.98]">
          返回首页
        </button>
      </div>
    </div>
  );
}

function JoinGate({
  code,
  nickname,
  onNickname,
  busy,
  onJoin,
  seats,
  onClaim,
}: {
  code: string;
  nickname: string;
  onNickname: (v: string) => void;
  busy: boolean;
  onJoin: () => void;
  seats: RoomSeats | null;
  onClaim: (role: Role) => void;
}) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-5 safe-top">
      <div className="rounded-3xl border border-line bg-paper p-6 shadow-card animate-rise">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-[1.5rem] bg-peach shadow-card">
          <span className="text-3xl">🐾</span>
        </div>
        <h1 className="text-center font-rounded text-xl font-extrabold text-ink">加入这间小窝</h1>
        <p className="mt-2 text-center text-sm leading-relaxed text-muted">
          房间码 <span data-testid="gate-code" className="font-semibold tracking-widest text-peach-dark">{code}</span>
          <br />
          填个称呼，成为它的另一位主人。
        </p>
        <input
          data-testid="gate-nick"
          value={nickname}
          onChange={(e) => onNickname(e.target.value)}
          maxLength={20}
          placeholder="主人B"
          className="mt-5 w-full rounded-2xl border border-line bg-cream/60 px-4 py-3 text-ink outline-none placeholder:text-muted/50 focus:border-peach"
        />
        <button
          data-testid="gate-join"
          onClick={onJoin}
          disabled={busy}
          className="mt-4 w-full rounded-2xl bg-peach py-3.5 text-base font-semibold text-paper shadow-card transition active:scale-[0.99] disabled:opacity-60"
        >
          {busy ? "正在加入…" : "加入房间"}
        </button>
        {seats && seats.seats.length > 0 && (
          <div data-testid="gate-claim" className="mt-5 rounded-2xl border border-dashed border-line bg-cream/50 p-4">
            <p className="text-center text-xs leading-relaxed text-muted">
              已经在「{seats.petName}」的小窝里了？
              <br />
              换了手机或从主屏幕图标打开时，点自己的名字回到原来的身份。
            </p>
            <div className="mt-3 flex gap-2">
              {seats.seats.map((s) => (
                <button
                  key={s.role}
                  data-testid={`gate-claim-${s.role}`}
                  onClick={() => onClaim(s.role)}
                  disabled={busy}
                  className="flex-1 rounded-xl border border-line bg-paper px-3 py-2.5 text-sm font-medium text-ink transition active:scale-[0.98] disabled:opacity-60"
                >
                  我是 {s.nickname}
                </button>
              ))}
            </div>
          </div>
        )}
        <Link href="/" className="mt-4 block text-center text-xs text-muted underline-offset-2 hover:underline">
          回首页，自己创建一只
        </Link>
      </div>
    </main>
  );
}
