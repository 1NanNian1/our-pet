"use client";

import type { ReactNode } from "react";
import { petMoodLine, petTypeMeta } from "@/lib/rules";
import type { Room } from "@/lib/types";

/** 状态条：0-100，越高越好 */
export function StatBar({
  testId,
  label,
  emoji,
  value,
  barClass,
}: {
  testId: string;
  label: string;
  emoji: string;
  value: number;
  barClass: string;
}) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div data-testid={testId} data-value={v}>
      <div className="mb-1 flex items-baseline justify-between">
        <span className="text-xs text-muted">
          <span className="mr-1">{emoji}</span>
          {label}
        </span>
        <span className="text-sm font-bold text-ink">{v}</span>
      </div>
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-cream">
        <div className={`h-full rounded-full transition-[width] duration-500 ${barClass}`} style={{ width: `${v}%` }} />
      </div>
    </div>
  );
}

/** 经验条：当前等级内进度 */
export function ExpBar({ level, exp, expNeeded }: { level: number; exp: number; expNeeded: number }) {
  const pct = Math.max(0, Math.min(100, Math.round((exp / expNeeded) * 100)));
  return (
    <div data-testid="exp-bar" data-level={level} data-exp={exp}>
      <div className="mb-1 flex items-baseline justify-between">
        <span className="text-xs text-muted">经验</span>
        <span className="text-xs font-semibold text-ink">
          {exp} / {expNeeded}
        </span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-cream">
        <div className="h-full rounded-full bg-gold transition-[width] duration-500" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/** 宠物大头像：类型 emoji + 等级徽章 */
export function PetAvatar({ room, size = "lg" }: { room: Room; size?: "lg" | "sm" }) {
  const meta = petTypeMeta(room.pet_type);
  const big = size === "lg";
  return (
    <div className="relative shrink-0">
      <div
        className={`flex items-center justify-center rounded-full bg-gradient-to-br from-gold/70 via-peach/30 to-sage/30 shadow-card ${
          big ? "h-28 w-28" : "h-16 w-16"
        }`}
      >
        <span className={big ? "text-6xl floaty" : "text-3xl"}>{meta.emoji}</span>
      </div>
      <span
        data-testid="pet-level"
        data-level={room.level}
        className={`absolute -bottom-1 -right-1 rounded-full border-2 border-paper bg-peach px-2 py-0.5 text-[11px] font-bold text-paper ${
          big ? "" : "text-[10px]"
        }`}
      >
        Lv.{room.level}
      </span>
    </div>
  );
}

/** 页面顶部的小标题栏 */
export function RoomHeader({
  room,
  title,
  right,
}: {
  room: Room;
  title: string;
  right?: ReactNode;
}) {
  return (
    <header className="flex items-center justify-between pt-4 pb-3 animate-rise">
      <div className="min-w-0">
        <p className="truncate text-xs tracking-widest text-muted">
          第 {room.day} 天 · {room.pet_name}
        </p>
        <h1 className="mt-0.5 font-rounded text-2xl font-extrabold text-ink">{title}</h1>
      </div>
      {right}
    </header>
  );
}

export function MoodLine({ room }: { room: Room }) {
  return (
    <p data-testid="mood-line" className="mt-3 rounded-2xl bg-cream/80 px-4 py-2.5 text-sm leading-relaxed text-ink/80">
      「{petMoodLine(room)}」
    </p>
  );
}
