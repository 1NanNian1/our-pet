"use client";

import { useState } from "react";
import type { CareTask, Player, RoomState, Submission, SubmitResult } from "@/lib/types";
import { RoomHeader } from "./PetWidgets";

interface Props {
  state: RoomState;
  busy: boolean;
  onSubmit: (taskId: string, choice: string | null, content: string | null) => Promise<SubmitResult | null>;
  onSettle: () => void;
}

const ROLE_CHIP: Record<string, string> = { A: "A 负责", B: "B 负责", BOTH: "一起" };
const TASK_EMOJI: Record<string, string> = { feed: "🍚", walk: "🌳", chat: "💬" };

export default function CarePage({ state, busy, onSubmit, onSettle }: Props) {
  const { room, tasks, submissions, me, players } = state;
  const partner = players.find((p) => p.id !== me?.id) ?? null;
  const partnerName = partner?.nickname ?? "对方";
  const doneCount = tasks.filter((t) => t.status === "completed").length;
  const allDone = tasks.length === 3 && doneCount === 3;

  return (
    <main className="mx-auto w-full max-w-md px-5 pb-36 safe-top">
      <RoomHeader
        room={room}
        title="今天的照顾"
        right={
          <span data-testid="care-progress" className="shrink-0 rounded-full border border-line bg-paper px-3 py-1.5 text-xs font-semibold text-peach-dark">
            {doneCount}/3
          </span>
        }
      />

      <p className="mb-4 rounded-2xl border border-line bg-paper/70 px-4 py-3 text-xs leading-relaxed text-muted animate-rise">
        你是 <span className="font-semibold text-ink">主人{me?.role}</span>（{me?.nickname}）：
        {me?.role === "A" ? "负责喂食，也可以一起聊天" : "负责遛弯，也可以一起聊天"}。
        对方不在线也可以先做自己的部分。
      </p>

      <div className="space-y-4">
        {tasks.map((task) =>
          task.task_type === "chat" ? (
            <ChatCard
              key={task.id}
              task={task}
              me={me}
              partnerName={partnerName}
              subs={submissions.filter((s) => s.task_id === task.id)}
              busy={busy}
              onSubmit={onSubmit}
            />
          ) : (
            <ChoiceTaskCard
              key={task.id}
              task={task}
              me={me}
              partnerName={partnerName}
              mine={submissions.find((s) => s.task_id === task.id && s.player_id === me?.id) ?? null}
              partnerSub={submissions.find((s) => s.task_id === task.id && s.player_id !== me?.id) ?? null}
              busy={busy}
              onSubmit={onSubmit}
            />
          )
        )}
        {tasks.length === 0 && (
          <div className="rounded-3xl border border-line bg-paper p-6 text-center text-sm text-muted">今天的任务还在准备中…</div>
        )}
      </div>

      <div className="fixed inset-x-0 bottom-[4.6rem] z-20 px-5">
        <div className="mx-auto w-full max-w-md">
          {allDone ? (
            <button
              data-testid="btn-settle"
              onClick={onSettle}
              disabled={busy || room.status !== "playing"}
              className="w-full rounded-2xl bg-ink py-4 text-base font-semibold text-paper shadow-float transition active:scale-[0.99] disabled:opacity-60"
            >
              {busy ? "正在写今天的日记…" : "结束今天 · 看宠物日记"}
            </button>
          ) : (
            <div className="rounded-2xl border border-line bg-paper/95 px-4 py-3 text-center text-xs text-muted shadow-card backdrop-blur">
              还有 {3 - doneCount} 件事没做完，做完 3 件就能结束今天
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

function StatusBadge({ done, waiting, children }: { done: boolean; waiting?: boolean; children: React.ReactNode }) {
  return (
    <span
      className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium ${
        done ? "bg-sage/20 text-sage-dark" : waiting ? "bg-gold/30 text-gold-dark" : "bg-peach/15 text-peach-dark"
      }`}
    >
      {children}
    </span>
  );
}

function ChoiceTaskCard({
  task,
  me,
  partnerName,
  mine,
  partnerSub,
  busy,
  onSubmit,
}: {
  task: CareTask;
  me: Player | null;
  partnerName: string;
  mine: Submission | null;
  partnerSub: Submission | null;
  busy: boolean;
  onSubmit: Props["onSubmit"];
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const isMyRole = me?.role === task.assigned_role;
  const done = task.status === "completed";
  const options = task.options ?? [];
  const chosen = mine?.choice ?? partnerSub?.choice ?? null;
  const chosenText = options.find((o) => o.id === chosen)?.text ?? "";
  const role = task.assigned_role as "A" | "B";

  let badge: React.ReactNode;
  if (done) badge = "已完成 ✓";
  else if (!isMyRole) badge = partnerSub ? "等对方确认" : "等对方";
  else badge = "轮到你";

  return (
    <section data-testid={`task-card-${task.task_type}`} className="rounded-3xl border border-line bg-paper p-5 shadow-card animate-rise">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="text-2xl">{TASK_EMOJI[task.task_type]}</span>
          <div>
            <h2 className="font-rounded text-lg font-bold text-ink">{task.title}</h2>
            <p className="text-[11px] text-muted">{ROLE_CHIP[task.assigned_role]} · {task.prompt}</p>
          </div>
        </div>
        <StatusBadge done={done} waiting={!isMyRole && !done}>
          {badge}
        </StatusBadge>
      </div>

      {done ? (
        <div className="mt-4">
          <div className="flex items-center gap-2.5 rounded-2xl bg-sage/10 px-4 py-3.5">
            <span className="text-lg">✅</span>
            <div>
              <p className="text-sm font-medium text-ink">
                {role === "A" ? "主人A" : "主人B"} 选了：{chosenText}
              </p>
              <p className="mt-0.5 text-[11px] text-muted">
                {mine ? "你完成了这一步" : `${partnerName} 已经完成这一步`}
              </p>
            </div>
          </div>
        </div>
      ) : !isMyRole ? (
        <div className="mt-4" data-testid={`task-waiting-${task.task_type}`}>
          <div className="space-y-2 opacity-55">
            {options.map((o) => (
              <div key={o.id} className="rounded-2xl border border-line bg-cream/50 px-4 py-3 text-sm text-ink/80">
                {o.text}
              </div>
            ))}
          </div>
          <p className="mt-3 text-center text-xs text-muted">
            这一步由{partnerName}（主人{role}）负责，ta 选完就会自动完成。
          </p>
        </div>
      ) : (
        <div className="mt-4">
          <div className="space-y-2.5">
            {options.map((o) => {
              const active = picked === o.id;
              return (
                <button
                  key={o.id}
                  data-testid={`option-${task.task_type}-${o.id}`}
                  onClick={() => setPicked(o.id)}
                  disabled={busy}
                  className={`flex w-full items-center gap-3 rounded-2xl border px-4 py-3.5 text-left text-sm transition active:scale-[0.99] ${
                    active ? "border-peach bg-peach/8 font-medium text-ink shadow-card" : "border-line bg-paper text-ink/85"
                  }`}
                >
                  <span
                    className={`flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border-2 ${
                      active ? "border-peach bg-peach" : "border-line"
                    }`}
                  >
                    {active && <span className="h-1.5 w-1.5 rounded-full bg-paper" />}
                  </span>
                  {o.text}
                </button>
              );
            })}
          </div>
          <button
            data-testid={`confirm-${task.task_type}`}
            onClick={() => picked && onSubmit(task.id, picked, null)}
            disabled={!picked || busy}
            className="mt-3.5 w-full rounded-2xl bg-peach py-3.5 text-sm font-semibold text-paper shadow-card transition active:scale-[0.99] disabled:opacity-50"
          >
            {busy ? "提交中…" : `确认${task.title}`}
          </button>
        </div>
      )}
    </section>
  );
}

function ChatCard({
  task,
  me,
  partnerName,
  subs,
  busy,
  onSubmit,
}: {
  task: CareTask;
  me: Player | null;
  partnerName: string;
  subs: Submission[];
  busy: boolean;
  onSubmit: Props["onSubmit"];
}) {
  const [text, setText] = useState("");
  const done = task.status === "completed";
  const mine = subs.find((s) => s.player_id === me?.id) ?? null;
  const partnerChat = subs.find((s) => s.player_id !== me?.id) ?? null;

  const send = async () => {
    const content = text.trim();
    if (!content || busy) return;
    const res = await onSubmit(task.id, null, content);
    if (res) setText("");
  };

  return (
    <section data-testid="task-card-chat" className="rounded-3xl border border-line bg-paper p-5 shadow-card animate-rise">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="text-2xl">💬</span>
          <div>
            <h2 className="font-rounded text-lg font-bold text-ink">{task.title}</h2>
            <p className="text-[11px] text-muted">一起 · {task.prompt}</p>
          </div>
        </div>
        <StatusBadge done={done} waiting={!done && Boolean(mine)}>
          {done ? "已完成 ✓" : mine ? `等${partnerName}` : partnerChat ? "轮到你" : "双方各写一句"}
        </StatusBadge>
      </div>

      <div className="mt-4 space-y-2.5">
        {partnerChat && (
          <div className="flex justify-start">
            <div className="max-w-[85%]">
              <p className="mb-1 px-1 text-[11px] text-muted">{partnerName}</p>
              <div data-testid="chat-partner" className="rounded-2xl rounded-tl-md bg-cream px-4 py-2.5 text-sm leading-relaxed text-ink">
                {partnerChat.content}
              </div>
            </div>
          </div>
        )}
        {mine && (
          <div className="flex justify-end">
            <div className="max-w-[85%] text-right">
              <p className="mb-1 px-1 text-[11px] text-muted">我</p>
              <div data-testid="chat-mine" className="rounded-2xl rounded-tr-md bg-peach px-4 py-2.5 text-sm leading-relaxed text-paper">
                {mine.content}
              </div>
            </div>
          </div>
        )}
      </div>

      {done ? (
        <p className="mt-4 rounded-2xl bg-sage/10 px-4 py-3 text-center text-xs text-sage-dark">
          今天的两句话都写好啦，它都听见了 ✓
        </p>
      ) : mine ? (
        <p data-testid="chat-waiting" className="mt-4 flex items-center justify-center gap-2 rounded-2xl bg-gold/15 px-4 py-3 text-xs text-gold-dark">
          <span className="h-2 w-2 animate-pulse rounded-full bg-gold-dark" />
          已写下，等{partnerName}也写一句…
        </p>
      ) : (
        <div className="mt-4">
          <textarea
            data-testid="chat-input"
            value={text}
            onChange={(e) => setText(e.target.value.slice(0, 200))}
            rows={2}
            placeholder="想对它说点什么？"
            className="w-full resize-none rounded-2xl border border-line bg-cream/60 px-4 py-3 text-sm text-ink outline-none placeholder:text-muted/50 focus:border-peach"
          />
          <div className="mt-1 flex items-center justify-between">
            <span className="text-[10px] text-muted/60">{text.length}/200</span>
            <button
              data-testid="chat-send"
              onClick={() => void send()}
              disabled={!text.trim() || busy}
              className="rounded-2xl bg-peach px-5 py-2.5 text-sm font-semibold text-paper shadow-card transition active:scale-95 disabled:opacity-50"
            >
              {busy ? "提交中…" : "对它说"}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
