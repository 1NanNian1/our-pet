"use client";

import { expNeeded, UNLOCKS } from "@/lib/rules";
import type { RoomState } from "@/lib/types";
import { ExpBar, PetAvatar, RoomHeader } from "./PetWidgets";

export default function GrowthPage({ state }: { state: RoomState }) {
  const { room, unlocks } = state;
  const have = (item: string) => unlocks.some((u) => u.item === item);
  const need = expNeeded(room.level);
  const remain = Math.max(0, need - room.exp);

  return (
    <main className="mx-auto w-full max-w-md px-5 pb-32 safe-top">
      <RoomHeader room={room} title="成长与解锁" />

      <section className="rounded-3xl border border-line bg-paper p-5 shadow-card animate-rise">
        <div className="flex items-center gap-4">
          <PetAvatar room={room} />
          <div className="min-w-0 flex-1">
            <p className="font-rounded text-lg font-bold text-ink">{room.pet_name}</p>
            <p className="mt-0.5 text-xs text-muted">
              已经陪伴你们 {room.day} 天 · 亲密度 {room.intimacy}
            </p>
            <div className="mt-3">
              <ExpBar level={room.level} exp={room.exp} expNeeded={need} />
            </div>
            <p className="mt-2 text-[11px] text-muted">
              {room.level >= 10 ? "已经满级啦，它长大了。" : `再攒 ${remain} 点经验升到 Lv.${room.level + 1}`}
            </p>
          </div>
        </div>
        <p className="mt-4 rounded-2xl bg-cream/80 px-4 py-2.5 text-xs leading-relaxed text-muted">
          每天 3 件小事都完成 +50 经验；经验满了就升级，升级会解锁新东西。
        </p>
      </section>

      <section className="mt-4">
        <h2 className="mb-2.5 px-1 text-sm font-semibold text-ink">解锁图鉴</h2>
        <div className="grid grid-cols-2 gap-3">
          {UNLOCKS.map((u) => {
            const unlocked = have(u.item);
            return (
              <div
                key={u.item}
                data-testid={`unlock-${u.item}`}
                data-unlocked={unlocked ? "true" : "false"}
                className={`rounded-3xl border p-4 transition ${
                  unlocked ? "border-sage/60 bg-paper shadow-card" : "border-dashed border-line bg-paper/50"
                }`}
              >
                <div className="flex items-start justify-between">
                  <span className={`text-3xl ${unlocked ? "" : "opacity-35 grayscale"}`}>{u.emoji}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      unlocked ? "bg-sage/20 text-sage-dark" : "bg-cream text-muted"
                    }`}
                  >
                    {unlocked ? "已解锁" : `Lv.${u.level}`}
                  </span>
                </div>
                <p className={`mt-2.5 text-sm font-semibold ${unlocked ? "text-ink" : "text-muted"}`}>{u.name}</p>
                <p className="mt-1 text-[11px] leading-relaxed text-muted/85">{unlocked ? u.desc : `升到 Lv.${u.level} 解锁`}</p>
              </div>
            );
          })}
        </div>
      </section>

      <p className="mt-5 text-center text-[11px] leading-relaxed text-muted/70">
        最高 Lv.10 · 每一级需要的经验 = 当前等级 × 100
      </p>
    </main>
  );
}
