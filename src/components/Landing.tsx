"use client";

import { useState } from "react";
import { HAS_SUPABASE } from "@/lib/config";
import { PERSONALITIES, PET_TYPES } from "@/lib/rules";
import type { CreateRoomInput, Personality, PetType } from "@/lib/types";

interface Props {
  busy: boolean;
  onCreate: (input: CreateRoomInput) => Promise<void>;
  onJoin: (code: string, nickname: string) => Promise<void>;
}

export default function Landing({ busy, onCreate, onJoin }: Props) {
  const [tab, setTab] = useState<"create" | "join">("create");
  const [petName, setPetName] = useState("小团子");
  const [petType, setPetType] = useState<PetType>("cat");
  const [personality, setPersonality] = useState<Personality>("clingy");
  const [nickA, setNickA] = useState("");
  const [code, setCode] = useState("");
  const [nickB, setNickB] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (tab === "create") {
      await onCreate({ petName, petType, personality, nickname: nickA });
    } else {
      await onJoin(code, nickB);
    }
  };

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pb-10 safe-top">
      <header className="pt-8 pb-6 text-center animate-rise">
        <div className="floaty mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-[1.75rem] bg-peach shadow-card">
          <PawIcon className="h-11 w-11 text-paper" />
        </div>
        <h1 className="font-rounded text-[2rem] leading-tight font-extrabold tracking-wide text-ink">我们的小宠物</h1>
        <p className="mt-2 text-sm text-muted">两个人，一起把一只小东西养大。</p>
      </header>

      {!HAS_SUPABASE && (
        <div className="mb-4 rounded-2xl border border-gold/60 bg-gold/15 px-4 py-3 text-xs leading-relaxed text-ink/80 animate-rise">
          <span className="font-semibold text-peach-dark">本地演示模式</span>
          ：还没有配置 Supabase 环境变量，数据只存在这台设备的浏览器里。想两个人用手机联机，请按 README 配好
          <code className="mx-1 rounded bg-paper px-1 py-0.5 text-[11px]">NEXT_PUBLIC_SUPABASE_URL</code>
          与
          <code className="mx-1 rounded bg-paper px-1 py-0.5 text-[11px]">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>
          后重新部署。
        </div>
      )}

      <form onSubmit={submit} className="rounded-3xl border border-line bg-paper p-5 shadow-card animate-rise">
        <div className="mb-5 grid grid-cols-2 gap-1 rounded-2xl bg-cream p-1">
          <button
            type="button"
            data-testid="tab-create"
            onClick={() => setTab("create")}
            className={`rounded-xl py-2.5 text-sm font-medium transition ${
              tab === "create" ? "bg-paper text-ink shadow-card" : "text-muted"
            }`}
          >
            创建宠物
          </button>
          <button
            type="button"
            data-testid="tab-join"
            onClick={() => setTab("join")}
            className={`rounded-xl py-2.5 text-sm font-medium transition ${
              tab === "join" ? "bg-paper text-ink shadow-card" : "text-muted"
            }`}
          >
            加入房间
          </button>
        </div>

        {tab === "create" ? (
          <div className="space-y-4">
            <label className="block">
              <span className="mb-1.5 flex items-baseline justify-between px-1">
                <span className="text-sm font-medium text-ink">宠物的名字</span>
                <span className="text-[11px] text-muted/80">默认「小团子」</span>
              </span>
              <input
                data-testid="input-pet-name"
                value={petName}
                onChange={(e) => setPetName(e.target.value)}
                maxLength={20}
                placeholder="小团子"
                className="w-full rounded-2xl border border-line bg-cream/60 px-4 py-3 text-ink outline-none placeholder:text-muted/50 focus:border-peach"
              />
            </label>

            <div>
              <p className="mb-2 px-1 text-sm font-medium text-ink">它是什么</p>
              <div className="grid grid-cols-3 gap-2">
                {PET_TYPES.map((t) => {
                  const active = petType === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      data-testid={`pet-type-${t.id}`}
                      onClick={() => setPetType(t.id)}
                      className={`rounded-2xl border px-2 py-3 text-center transition active:scale-[0.97] ${
                        active ? "border-peach bg-peach/8 shadow-card" : "border-line bg-paper"
                      }`}
                    >
                      <span className="block text-2xl">{t.emoji}</span>
                      <span className={`mt-1 block text-sm font-medium ${active ? "text-peach-dark" : "text-ink/80"}`}>
                        {t.label}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="mt-2 px-1 text-[11px] text-muted">{PET_TYPES.find((t) => t.id === petType)?.desc}</p>
            </div>

            <div>
              <p className="mb-2 px-1 text-sm font-medium text-ink">它的性格</p>
              <div className="grid grid-cols-2 gap-2">
                {PERSONALITIES.map((p) => {
                  const active = personality === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      data-testid={`personality-${p.id}`}
                      onClick={() => setPersonality(p.id)}
                      className={`rounded-2xl border px-3 py-2.5 text-left transition active:scale-[0.98] ${
                        active ? "border-sage bg-sage/10 shadow-card" : "border-line bg-paper"
                      }`}
                    >
                      <span className="flex items-center gap-1.5 text-sm font-medium text-ink">
                        <span>{p.emoji}</span>
                        {p.label}
                      </span>
                      <span className="mt-0.5 block text-[11px] leading-snug text-muted">{p.desc}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="block">
              <span className="mb-1.5 flex items-baseline justify-between px-1">
                <span className="text-sm font-medium text-ink">你的称呼</span>
                <span className="text-[11px] text-muted/80">选填，默认「主人A」</span>
              </span>
              <input
                data-testid="input-nick-a"
                value={nickA}
                onChange={(e) => setNickA(e.target.value)}
                maxLength={20}
                placeholder="主人A"
                className="w-full rounded-2xl border border-line bg-cream/60 px-4 py-3 text-ink outline-none placeholder:text-muted/50 focus:border-peach"
              />
            </label>

            <button
              type="submit"
              data-testid="btn-create"
              disabled={busy}
              className="mt-2 w-full rounded-2xl bg-peach py-3.5 text-base font-semibold text-paper shadow-card transition active:scale-[0.99] disabled:opacity-60"
            >
              {busy ? "正在准备小窝…" : "创建宠物"}
            </button>
            <p className="text-center text-xs leading-relaxed text-muted">
              创建后会生成一个 6 位房间码，
              <br />
              发给对方，她输入房间码就能一起养。
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <label className="block">
              <span className="mb-1.5 flex items-baseline justify-between px-1">
                <span className="text-sm font-medium text-ink">6 位房间码</span>
                <span className="text-[11px] text-muted/80">向对方要一下</span>
              </span>
              <input
                data-testid="input-code"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="000000"
                className="w-full rounded-2xl border border-line bg-cream/60 px-4 py-3 text-center text-2xl font-semibold tracking-[0.4em] text-ink outline-none placeholder:text-muted/30 focus:border-peach"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 flex items-baseline justify-between px-1">
                <span className="text-sm font-medium text-ink">你的称呼</span>
                <span className="text-[11px] text-muted/80">选填，默认「主人B」</span>
              </span>
              <input
                data-testid="input-nick-b"
                value={nickB}
                onChange={(e) => setNickB(e.target.value)}
                maxLength={20}
                placeholder="主人B"
                className="w-full rounded-2xl border border-line bg-cream/60 px-4 py-3 text-ink outline-none placeholder:text-muted/50 focus:border-peach"
              />
            </label>
            <button
              type="submit"
              data-testid="btn-join"
              disabled={busy || code.length !== 6}
              className="mt-2 w-full rounded-2xl bg-peach py-3.5 text-base font-semibold text-paper shadow-card transition active:scale-[0.99] disabled:opacity-60"
            >
              {busy ? "正在加入…" : "加入房间"}
            </button>
            <p className="text-center text-xs leading-relaxed text-muted">加入后，等房主点「开始照顾」就可以一起养啦。</p>
          </div>
        )}
      </form>

      <footer className="mt-auto pt-8 text-center text-[11px] leading-relaxed text-muted/70">
        每天 3 件小事：喂食、遛弯、聊聊天 · 30 天，看它慢慢长大
      </footer>
    </main>
  );
}

export function PawIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <ellipse cx="7.2" cy="9.6" rx="2.1" ry="2.7" transform="rotate(-18 7.2 9.6)" fill="currentColor" />
      <ellipse cx="10.9" cy="6.2" rx="2.1" ry="2.8" transform="rotate(-6 10.9 6.2)" fill="currentColor" />
      <ellipse cx="14.7" cy="6.4" rx="2.1" ry="2.8" transform="rotate(8 14.7 6.4)" fill="currentColor" />
      <ellipse cx="18.3" cy="9.9" rx="2.1" ry="2.7" transform="rotate(20 18.3 9.9)" fill="currentColor" />
      <path
        d="M12 11.2c-2.9 0-6.2 2.8-6.2 6 0 2.2 1.7 3.6 3.7 3.2 1.1-.2 1.7-.7 2.5-.7s1.4.5 2.5.7c2 .4 3.7-1 3.7-3.2 0-3.2-3.3-6-6.2-6Z"
        fill="currentColor"
      />
    </svg>
  );
}
