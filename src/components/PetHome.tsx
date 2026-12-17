"use client";

import Link from "next/link";
import { expNeeded, personalityMeta, petTypeMeta, UNLOCKS } from "@/lib/rules";
import type { CareTask, RoomState, Submission } from "@/lib/types";
import { ExpBar, MoodLine, PetAvatar, RoomHeader, StatBar } from "./PetWidgets";

const TASK_EMOJI: Record<string, string> = { feed: "🍚", walk: "🌳", chat: "💬" };

export function taskStatusLabel(task: CareTask, meRole: "A" | "B", mySubmitted: boolean, partnerName: string): string {
  if (task.status === "completed") return "已完成";
  if (task.assigned_role === "BOTH") return mySubmitted ? `等${partnerName}也写一句` : "轮到你";
  if (task.assigned_role === meRole) return "轮到你";
  return `由${partnerName}负责`;
}

export function findMySubmission(subs: Submission[], taskId: string, playerId: string | null): Submission | null {
  if (!playerId) return null;
  return subs.find((s) => s.task_id === taskId && s.player_id === playerId) ?? null;
}

export default function PetHome({ state, code }: { state: RoomState; code: string }) {
  const { room, tasks, submissions, me, players } = state;
  const typeMeta = petTypeMeta(room.pet_type);
  const pMeta = personalityMeta(room.personality);
  const partner = players.find((p) => p.id !== me?.id) ?? null;
  const partnerName = partner?.nickname ?? "对方";

  const doneCount = tasks.filter((t) => t.status === "completed").length;
  const nextUnlock = UNLOCKS.find((u) => u.level > room.level);
  const unlockedCount = UNLOCKS.filter((u) => state.unlocks.some((x) => x.item === u.item)).length;

  return (
    <main className="mx-auto w-full max-w-md px-5 pb-32 safe-top">
      <RoomHeader
        room={room}
        title={`${room.pet_name}的小窝`}
        right={
          <span className="shrink-0 rounded-full border border-line bg-paper px-3 py-1.5 text-xs font-medium text-muted">
            第 {room.day} / 30 天
          </span>
        }
      />

      <section className="rounded-3xl border border-line bg-paper p-5 shadow-card animate-rise">
        <div className="flex items-start gap-4">
          <PetAvatar room={room} />
          <div className="min-w-0 flex-1 pt-1">
            <div className="flex flex-wrap gap-1.5">
              <span className="rounded-full bg-cream px-2.5 py-1 text-[11px] text-muted">
                {typeMeta.emoji} {typeMeta.label}
              </span>
              <span className="rounded-full bg-cream px-2.5 py-1 text-[11px] text-muted">
                {pMeta.emoji} {pMeta.label}
              </span>
              <span className="rounded-full bg-rose/10 px-2.5 py-1 text-[11px] text-rose">💗 亲密 {room.intimacy}</span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-muted">{pMeta.desc}</p>
            <div className="mt-3">
              <ExpBar level={room.level} exp={room.exp} expNeeded={expNeeded(room.level)} />
            </div>
          </div>
        </div>
        <MoodLine room={room} />
      </section>

      <section className="mt-4 rounded-3xl border border-line bg-paper p-5 shadow-card animate-rise">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-ink">它现在的状态</h2>
          <span className="text-[11px] text-muted/80">0-100，越高越好</span>
        </div>
        <div className="space-y-4">
          <StatBar testId="stat-hunger" label="饱食度" emoji="🍚" value={room.hunger} barClass="bg-gold" />
          <StatBar testId="stat-mood" label="心情" emoji="🌈" value={room.mood} barClass="bg-peach" />
          <StatBar testId="stat-energy" label="精力" emoji="⚡" value={room.energy} barClass="bg-sage" />
        </div>
      </section>

      <section className="mt-4 rounded-3xl border border-line bg-paper p-5 shadow-card animate-rise">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-ink">今天的 3 件小事</h2>
          <span data-testid="today-progress" className="text-xs font-semibold text-peach-dark">
            {doneCount}/3
          </span>
        </div>
        <div className="space-y-2">
          {tasks.map((task) => {
            const mine = findMySubmission(submissions, task.id, me?.id ?? null);
            const label = taskStatusLabel(task, me?.role ?? "A", Boolean(mine), partnerName);
            const done = task.status === "completed";
            return (
              <div key={task.id} className="flex items-center gap-3 rounded-2xl bg-cream/70 px-4 py-3">
                <span className="text-xl">{TASK_EMOJI[task.task_type]}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-ink">{task.title}</p>
                  <p className="text-[11px] text-muted">{task.prompt}</p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium ${
                    done ? "bg-sage/20 text-sage-dark" : label.startsWith("等") ? "bg-gold/30 text-gold-dark" : "bg-peach/15 text-peach-dark"
                  }`}
                >
                  {done ? "已完成 ✓" : label}
                </span>
              </div>
            );
          })}
        </div>
        <Link
          href={`/room/${code}/care`}
          data-testid="go-care"
          className="mt-4 block w-full rounded-2xl bg-peach py-3.5 text-center text-base font-semibold text-paper shadow-card transition active:scale-[0.99]"
        >
          {doneCount === 3 ? "今天做完啦 · 去日结" : "去照顾它"}
        </Link>
      </section>

      <Link
        href={`/room/${code}/growth`}
        data-testid="go-growth"
        className="mt-4 flex items-center justify-between rounded-3xl border border-line bg-paper px-5 py-4 shadow-card transition active:scale-[0.99] animate-rise"
      >
        <div>
          <p className="text-sm font-semibold text-ink">成长与解锁</p>
          <p className="mt-0.5 text-xs text-muted">
            {nextUnlock ? `下一个：Lv.${nextUnlock.level} ${nextUnlock.emoji} ${nextUnlock.name}` : "全部解锁啦"}
            <span className="ml-2 text-muted/70">已解锁 {unlockedCount}/{UNLOCKS.length}</span>
          </p>
        </div>
        <span className="text-muted">→</span>
      </Link>
    </main>
  );
}
