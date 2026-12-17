"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { getBackend } from "@/lib/backend";
import { loadIdentity, saveIdentity } from "@/lib/session";
import type { CreateRoomInput } from "@/lib/types";
import Landing from "./Landing";

const backend = getBackend();
const mode = backend.mode;

function errMsg(e: unknown): string {
  return e instanceof Error && e.message ? e.message : "出了点小问题，请再试一次";
}

export default function LandingGate() {
  const router = useRouter();
  const [booted, setBooted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const busyRef = useRef(false);

  // 已经在小窝里：直接回到自己的房间
  useEffect(() => {
    const saved = loadIdentity(mode);
    const t = setTimeout(() => {
      if (saved) router.replace(`/room/${saved.code}`);
      else setBooted(true);
    }, 0);
    return () => clearTimeout(t);
  }, [router]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  const run = async <T,>(fn: () => Promise<T>): Promise<T | null> => {
    if (busyRef.current) return null;
    busyRef.current = true;
    setBusy(true);
    try {
      return await fn();
    } catch (e) {
      setToast(errMsg(e));
      return null;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const handleCreate = async (input: CreateRoomInput) => {
    const entry = await run(() => backend.createRoom(input));
    if (!entry) return;
    saveIdentity(mode, { roomId: entry.roomId, playerId: entry.playerId, code: entry.code, role: entry.role });
    router.push(`/room/${entry.code}`);
  };

  const handleJoin = async (code: string, nickname: string) => {
    const entry = await run(() => backend.joinRoom(code, nickname));
    if (!entry) return;
    saveIdentity(mode, { roomId: entry.roomId, playerId: entry.playerId, code: entry.code, role: entry.role });
    router.push(`/room/${entry.code}`);
  };

  if (!booted) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 text-muted">
        <div className="floaty flex h-16 w-16 items-center justify-center rounded-[1.5rem] bg-peach shadow-card">
          <span className="text-3xl">🐾</span>
        </div>
        <p className="text-sm">正在打开小窝…</p>
      </div>
    );
  }

  return (
    <>
      <Landing busy={busy} onCreate={handleCreate} onJoin={handleJoin} />
      {toast && (
        <div
          data-testid="toast"
          className="fixed bottom-24 left-1/2 z-[60] w-max max-w-[86vw] -translate-x-1/2 rounded-2xl bg-ink px-4 py-2.5 text-center text-xs leading-relaxed text-paper shadow-float animate-pop"
        >
          {toast}
        </div>
      )}
    </>
  );
}
