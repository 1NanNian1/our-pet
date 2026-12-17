"use client";

import { diaryText } from "@/lib/petVoice";
import type { RoomState } from "@/lib/types";
import { RoomHeader } from "./PetWidgets";

export default function DiaryPage({ state, fallbackCurrentDay }: { state: RoomState; fallbackCurrentDay?: string }) {
  const { room, diaries } = state;
  const sorted = [...diaries].sort((a, b) => b.day - a.day);

  return (
    <main className="mx-auto w-full max-w-md px-5 pb-32 safe-top">
      <RoomHeader
        room={room}
        title="宠物日记"
        right={
          <span className="shrink-0 rounded-full border border-line bg-paper px-3 py-1.5 text-xs font-medium text-muted">
            共 {diaries.length} 篇
          </span>
        }
      />

      {sorted.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-line bg-paper/70 px-6 py-12 text-center animate-rise">
          <p className="text-3xl">📖</p>
          <p className="mt-3 text-sm text-muted">
            还没有日记。
            <br />
            完成第一天的照顾，它就会写下第一篇。
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {sorted.map((d, idx) => {
            const text = diaryText(d, d.day === room.day ? fallbackCurrentDay : undefined);
            const date = new Date(d.created_at);
            const dateLabel = Number.isNaN(date.getTime())
              ? ""
              : `${date.getMonth() + 1} 月 ${date.getDate()} 日`;
            return (
              <article
                key={d.id}
                data-testid={`diary-card-${d.day}`}
                style={{ animationDelay: `${Math.min(idx, 6) * 50}ms` }}
                className="rounded-3xl border border-line bg-paper p-5 shadow-card animate-rise"
              >
                <div className="flex items-center justify-between">
                  <span className="rounded-full bg-peach/12 px-3 py-1 text-xs font-semibold text-peach-dark">
                    第 {d.day} 天
                  </span>
                  <span className="text-[11px] text-muted/70">{dateLabel}</span>
                </div>
                <p data-testid={`diary-text-${d.day}`} className="mt-3 text-[15px] leading-relaxed text-ink">
                  {text}
                </p>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
