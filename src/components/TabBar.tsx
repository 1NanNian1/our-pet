"use client";

import Link from "next/link";

export type TabKey = "home" | "care" | "diary" | "messages";

const TABS: { key: TabKey; href: string; label: string; emoji: string }[] = [
  { key: "home", href: "", label: "宠物", emoji: "🐾" },
  { key: "care", href: "/care", label: "照顾", emoji: "🧺" },
  { key: "diary", href: "/diary", label: "日记", emoji: "📖" },
  { key: "messages", href: "/messages", label: "留言", emoji: "💌" },
];

export default function TabBar({ code, active }: { code: string; active: TabKey }) {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line/80 bg-paper/95 backdrop-blur">
      <div className="safe-bottom mx-auto grid w-full max-w-md grid-cols-4 px-3 pt-2">
        {TABS.map((t) => {
          const on = active === t.key;
          return (
            <Link
              key={t.key}
              href={`/room/${code}${t.href}`}
              data-testid={`tab-${t.key}`}
              aria-current={on ? "page" : undefined}
              className="flex flex-col items-center gap-0.5 rounded-2xl py-1.5 transition active:scale-95"
            >
              <span
                className={`flex h-8 w-12 items-center justify-center rounded-full text-base transition ${
                  on ? "bg-peach/15" : ""
                }`}
              >
                {t.emoji}
              </span>
              <span className={`text-[11px] ${on ? "font-semibold text-peach-dark" : "text-muted"}`}>{t.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
