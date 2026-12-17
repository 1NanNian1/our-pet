// 运行 Playwright e2e：先把旧构建/产物目录改名归档（当前沙箱禁止批量删除），再执行 playwright test
import { existsSync, mkdirSync, renameSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const archive = join(root, ".archive");
mkdirSync(archive, { recursive: true });

for (const dir of [".next", ".playwright-out", "test-results"]) {
  const p = join(root, dir);
  if (existsSync(p)) {
    try {
      renameSync(p, join(archive, `${dir.replace(/[^a-z0-9]/gi, "_")}-${Date.now()}`));
    } catch {
      /* 改名失败（例如被占用）时忽略 */
    }
  }
}

const args = ["playwright", "test", ...process.argv.slice(2)];
const res = spawnSync("npx", args, { stdio: "inherit", cwd: root, shell: true });
process.exit(res.status ?? 1);
