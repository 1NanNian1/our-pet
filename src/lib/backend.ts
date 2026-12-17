import { HAS_SUPABASE } from "./config";
import { localBackend } from "./local-backend";
import { supabaseBackend } from "./supabase-backend";
import type { GameBackend } from "./types";

let instance: GameBackend | null = null;

export function getBackend(): GameBackend {
  if (!instance) {
    instance = HAS_SUPABASE ? supabaseBackend : localBackend;
  }
  return instance;
}
