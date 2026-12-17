"use client";

import { useEffect, useRef, useState } from "react";
import type { RoomState } from "@/lib/types";
import { RoomHeader } from "./PetWidgets";

interface Props {
  state: RoomState;
  busy: boolean;
  onSend: (content: string) => Promise<void>;
}

function fmtTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${d.getMonth() + 1}/${d.getDate()} ${hh}:${mm}`;
}

export default function MessagesPage({ state, busy, onSend }: Props) {
  const { room, messages, players, me } = state;
  const [text, setText] = useState("");
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  const send = async () => {
    const content = text.trim();
    if (!content || busy) return;
    await onSend(content);
    setText("");
  };

  const nameOf = (playerId: string) => {
    const p = players.find((x) => x.id === playerId);
    if (!p) return "某人";
    return p.id === me?.id ? "我" : p.nickname;
  };

  return (
    <main className="mx-auto w-full max-w-md px-5 pb-44 safe-top">
      <RoomHeader
        room={room}
        title="留言板"
        right={
          <span className="shrink-0 rounded-full border border-line bg-paper px-3 py-1.5 text-xs font-medium text-muted">
            {messages.length} 条
          </span>
        }
      />

      <div data-testid="msg-list" className="space-y-3">
        {messages.length === 0 && (
          <div className="rounded-3xl border border-dashed border-line bg-paper/70 px-6 py-12 text-center animate-rise">
            <p className="text-3xl">💌</p>
            <p className="mt-3 text-sm leading-relaxed text-muted">
              还没有留言。
              <br />
              跟对方说一句「今天辛苦啦」，或者替它转告一句话。
            </p>
          </div>
        )}
        {messages.map((m) => {
          const mine = m.player_id === me?.id;
          return (
            <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[82%] ${mine ? "text-right" : "text-left"}`}>
                <p className="mb-1 px-1 text-[11px] text-muted/80">
                  {nameOf(m.player_id)} · {fmtTime(m.created_at)}
                </p>
                <div
                  className={`inline-block rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                    mine ? "rounded-tr-md bg-peach text-paper" : "rounded-tl-md bg-paper text-ink shadow-card"
                  }`}
                >
                  {m.content}
                </div>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      <div className="fixed inset-x-0 bottom-[4.4rem] z-20 px-4">
        <div className="mx-auto w-full max-w-md rounded-3xl border border-line bg-paper/95 p-2.5 shadow-float backdrop-blur">
          <div className="flex items-end gap-2">
            <textarea
              data-testid="msg-input"
              value={text}
              onChange={(e) => setText(e.target.value.slice(0, 200))}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void send();
                }
              }}
              rows={1}
              placeholder="写一句留言…"
              className="max-h-24 min-h-[44px] flex-1 resize-none rounded-2xl border border-line bg-cream/60 px-4 py-3 text-sm text-ink outline-none placeholder:text-muted/50 focus:border-peach"
            />
            <button
              data-testid="msg-send"
              onClick={() => void send()}
              disabled={!text.trim() || busy}
              className="h-11 shrink-0 rounded-2xl bg-peach px-5 text-sm font-semibold text-paper transition active:scale-95 disabled:opacity-50"
            >
              {busy ? "发送中…" : "发送"}
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
