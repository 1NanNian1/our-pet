"use client";

import Link from "next/link";
import { petTypeMeta } from "@/lib/rules";
import type { RoomState } from "@/lib/types";
import { PetAvatar } from "./PetWidgets";

export default function EndedView({ state, code, onLeave }: { state: RoomState; code: string; onLeave: () => void }) {
  const { room, diaries, unlocks, players } = state;
  const meta = petTypeMeta(room.pet_type);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pb-10 safe-top">
      <header className="pt-10 text-center animate-rise">
        <p className="text-xs tracking-[0.3em] text-muted">第 30 天 · 打烊</p>
        <h1 data-testid="ended-title" className="mt-2 font-rounded text-3xl font-extrabold text-ink">
          三十天，它长大了
        </h1>
      </header>

      <section className="mt-6 rounded-3xl border border-line bg-paper p-6 text-center shadow-card animate-rise">
        <div className="flex justify-center">
          <PetAvatar room={room} />
        </div>
        <p className="mt-4 font-rounded text-xl font-bold text-ink">{room.pet_name}</p>
        <p className="mt-1 text-sm text-muted">
          {meta.emoji} {meta.label} · 最终 Lv.{room.level} · 亲密度 {room.intimacy}
        </p>
        <div className="mt-5 grid grid-cols-3 gap-2">
          <Cell label="宠物日记" value={`${diaries.length} 篇`} />
          <Cell label="解锁图鉴" value={`${unlocks.length} 件`} />
          <Cell label="一起养了" value={`${room.day} 天`} />
        </div>
        <p className="mt-4 text-xs leading-relaxed text-muted">
          {players.map((p) => p.nickname).join(" 和 ")} 一起，把 {room.pet_name} 从第一天养到了第三十天。
        </p>
      </section>

      <div className="mt-6 space-y-3 animate-rise">
        <Link
          href={`/room/${code}/diary`}
          className="block w-full rounded-2xl border border-line bg-paper py-3.5 text-center text-sm font-semibold text-ink transition active:scale-[0.99]"
        >
          翻翻它的日记
        </Link>
        <button
          data-testid="btn-again"
          onClick={onLeave}
          className="w-full rounded-2xl bg-peach py-4 text-base font-semibold text-paper shadow-card transition active:scale-[0.99]"
        >
          再养一只
        </button>
      </div>
    </main>
  );
}

function Cell({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-cream/70 px-2 py-3 text-center">
      <p className="text-[11px] text-muted">{label}</p>
      <p className="mt-0.5 text-base font-bold text-ink">{value}</p>
    </div>
  );
}
