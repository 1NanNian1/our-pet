"use client";

import { expNeeded, MAX_DAY, petTypeMeta, UNLOCKS } from "@/lib/rules";
import type { PetType, SettleResult } from "@/lib/types";

interface Props {
  result: SettleResult;
  petType: PetType;
  text: string;
  newUnlocks: string[];
  busy: boolean;
  onNext: () => void;
}

export default function DiaryModal({ result, petType, text, newUnlocks, busy, onNext }: Props) {
  const r = result.room;
  const isLast = result.day >= MAX_DAY;
  const petEmoji = petTypeMeta(petType).emoji;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" data-testid="diary-modal">
      <div className="absolute inset-0 bg-ink/45 backdrop-blur-[2px]" />
      <div className="relative z-10 max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-paper p-6 pb-7 shadow-float animate-pop sm:rounded-3xl">
        <div className="text-center">
          <p className="text-xs tracking-[0.3em] text-muted">第 {result.day} 天 · 宠物日记</p>
          <div className="mx-auto mt-4 flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-gold/70 via-peach/30 to-sage/30">
            <span className="floaty text-5xl">{petEmoji}</span>
          </div>
          <p data-testid="diary-text" className="mt-4 rounded-2xl bg-cream/80 px-4 py-4 text-left text-[15px] leading-relaxed text-ink">
            {text}
          </p>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2">
          <StatCell label="饱食度" value={r.hunger} />
          <StatCell label="心情" value={r.mood} />
          <StatCell label="精力" value={r.energy} />
        </div>

        <div className="mt-3 flex items-center justify-between rounded-2xl border border-line px-4 py-3">
          <div>
            <p className="text-[11px] text-muted">等级</p>
            <p data-testid="diary-level" className="text-lg font-bold text-ink">
              Lv.{r.level}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[11px] text-muted">经验</p>
            <p className="text-sm font-semibold text-ink">
              {r.exp} / {expNeeded(r.level)}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[11px] text-muted">亲密</p>
            <p className="text-sm font-semibold text-rose">{r.intimacy}</p>
          </div>
        </div>

        {newUnlocks.length > 0 && (
          <div data-testid="diary-unlocks" className="mt-3 rounded-2xl bg-sage/10 px-4 py-3 text-sm text-sage-dark">
            🎉 解锁新东西：
            {newUnlocks
              .map((item) => {
                const u = UNLOCKS.find((x) => x.item === item);
                return u ? `${u.emoji} ${u.name}` : item;
              })
              .join("、")}
          </div>
        )}

        <button
          data-testid="btn-next-day"
          onClick={onNext}
          disabled={busy}
          className="mt-5 w-full rounded-2xl bg-peach py-4 text-base font-semibold text-paper shadow-card transition active:scale-[0.99] disabled:opacity-60"
        >
          {busy ? "正在准备明天…" : isLast ? "看看这一个月的成长" : `进入第 ${result.day + 1} 天`}
        </button>
        <p className="mt-2.5 text-center text-xs text-muted">你们俩谁点都可以，点完一起进入{isLast ? "结局" : "明天"}。</p>
      </div>
    </div>
  );
}

function StatCell({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl bg-cream/70 px-2 py-3 text-center">
      <p className="text-[11px] text-muted">{label}</p>
      <p className="mt-0.5 text-lg font-bold text-ink">{value}</p>
    </div>
  );
}
