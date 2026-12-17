// 把 supabase/ 下的分块 SQL 合并成一份可直接粘贴到 Supabase SQL Editor 的 setup.sql
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const supabase = join(root, "supabase");

const parts = ["schema.sql", "functions.sql", "rls.sql"];
const header = `-- ============================================================
-- 我们的小宠物 · Supabase 一键初始化脚本（自动生成，请勿手改）
-- 生成方式：npm run sql:build
-- 用法：Supabase 控制台 → SQL Editor → 新建查询 → 粘贴全部内容 → Run
-- 可重复执行（幂等）
-- ============================================================

`;

const body = parts
  .map((name) => `-- >>> ${name}\n${readFileSync(join(supabase, name), "utf8").trim()}\n`)
  .join("\n");

writeFileSync(join(supabase, "setup.sql"), header + body, "utf8");
console.log("已生成 supabase/setup.sql");
