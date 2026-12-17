"use client";

import { useEffect, useState } from "react";
import { personalityMeta, petTypeMeta } from "@/lib/rules";
import type { RoomState } from "@/lib/types";

interface Props {
  state: RoomState;
  busy: boolean;
  onStart: () => void;
  onLeave: () => void;
}

export default function Lobby({ state, busy, onStart, onLeave }: Props) {
  const { room, players, me } = state;
  const [copied, setCopied] = useState<"code" | "invite" | null>(null);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(null), 1800);
    return () => clearTimeout(t);
  }, [copied]);

  const isHost = me?.role === "A";
  const full = players.length >= 2;
  const typeMeta = petTypeMeta(room.pet_type);
  const pMeta = personalityMeta(room.personality);

  const copy = async (text: string, which: "code" | "invite") => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(which);
    } catch {
      setCopied(null);
    }
  };

  const inviteText = () =>
    `我和你在「我们的小宠物」里养了一只${typeMeta.label}，叫「${room.pet_name}」，房间码 ${room.code}，打开 ${window.location.origin} 输入房间码一起来养它吧～`;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pb-8 safe-top">
      <header className="flex items-center justify-between pt-4 pb-4 animate-rise">
        <div>
          <p className="text-xs tracking-widest text-muted">小窝已经准备好了</p>
          <h1 className="mt-1 font-rounded text-2xl font-extrabold text-ink">{room.pet_name}的小窝</h1>
        </div>
        <button
          onClick={onLeave}
          className="rounded-full border border-line bg-paper px-3.5 py-1.5 text-xs text-muted transition active:scale-95"
        >
          离开
        </button>
      </header>

      <section className="rounded-3xl border border-line bg-paper p-5 shadow-card animate-rise">
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-gold/70 via-peach/30 to-sage/30">
            <span className="text-3xl">{typeMeta.emoji}</span>
          </div>
          <div className="min-w-0">
            <p className="font-rounded text-lg font-bold text-ink">{room.pet_name}</p>
            <p className="mt-0.5 text-xs text-muted">
              {typeMeta.label} · {pMeta.emoji} {pMeta.label}
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-muted/80">{pMeta.desc}</p>
          </div>
        </div>
        <p className="mt-4 rounded-2xl bg-cream/80 px-4 py-2.5 text-xs leading-relaxed text-muted">
          它在等另一位主人。两个人都到齐、点下「开始照顾」，第一天就开始了。
        </p>
      </section>

      <section className="mt-4 rounded-3xl border border-line bg-paper p-6 text-center shadow-card animate-rise">
        <p className="text-sm text-muted">把房间码发给对方</p>
        <div data-testid="room-code" className="mt-4 flex justify-center gap-2">
          {room.code.split("").map((d, i) => (
            <span
              key={i}
              className="flex h-12 w-10 items-center justify-center rounded-xl bg-cream font-rounded text-2xl font-extrabold text-ink"
            >
              {d}
            </span>
          ))}
        </div>
        <div className="mt-5 flex gap-2">
          <button
            data-testid="btn-copy-code"
            onClick={() => copy(room.code, "code")}
            className="flex-1 rounded-2xl border border-line bg-paper py-2.5 text-sm font-medium text-ink transition active:scale-[0.98]"
          >
            {copied === "code" ? "已复制 ✓" : "复制房间码"}
          </button>
          <button
            data-testid="btn-copy-invite"
            onClick={() => copy(inviteText(), "invite")}
            className="flex-1 rounded-2xl bg-peach py-2.5 text-sm font-medium text-paper transition active:scale-[0.98]"
          >
            {copied === "invite" ? "已复制 ✓" : "复制邀请文案"}
          </button>
        </div>
      </section>

      <section className="mt-4 rounded-3xl border border-line bg-paper p-5 shadow-card animate-rise">
        <p className="mb-3 text-sm font-medium text-ink">两位主人</p>
        <div className="space-y-2.5">
          {(["A", "B"] as const).map((role) => {
            const p = players.find((x) => x.role === role);
            return (
              <div key={role} className="flex items-center gap-3 rounded-2xl bg-cream/70 px-4 py-3">
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold text-paper ${
                    role === "A" ? "bg-peach" : "bg-sage"
                  }`}
                >
                  {role}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink">
                    {p ? p.nickname : role === "A" ? "主人A" : "等待对方加入…"}
                    {p && me?.id === p.id && <span className="ml-2 text-[11px] font-normal text-peach-dark">我</span>}
                  </p>
                  <p className="text-[11px] text-muted/80">{role === "A" ? "负责喂食，也可以一起聊天" : "负责遛弯，也可以一起聊天"}</p>
                </div>
                {p ? <span className="text-xs text-sage-dark">已就位</span> : <span className="h-2 w-2 animate-pulse rounded-full bg-gold" />}
              </div>
            );
          })}
        </div>
      </section>

      <div className="mt-5 animate-rise">
        {isHost ? (
          <>
            <button
              data-testid="btn-start"
              onClick={onStart}
              disabled={busy || !full}
              className="w-full rounded-2xl bg-peach py-4 text-base font-semibold text-paper shadow-card transition active:scale-[0.99] disabled:opacity-50"
            >
              {busy ? "正在准备…" : full ? "开始照顾" : "等待对方加入…"}
            </button>
            {!full && <p className="mt-3 text-center text-xs text-muted">把上面的房间码发给对方，她加入后就能开始。</p>}
          </>
        ) : (
          <div className="flex items-center justify-center gap-2.5 rounded-2xl border border-line bg-paper px-4 py-4 text-sm text-muted">
            <span className="h-2 w-2 animate-pulse rounded-full bg-sage" />
            已加入，等房主点「开始照顾」…
          </div>
        )}
      </div>
    </main>
  );
}
