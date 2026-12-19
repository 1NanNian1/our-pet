# 我们的小宠物 · 两个人一起养

手机端双人共同养一只宠物：两个人用 6 位房间码进同一个房间，每天各自完成照顾任务（A 喂食 / B 遛弯 / 一起聊天），双方都完成后日结，宠物状态变化、涨经验升级、解锁新东西、写下宠物日记。

- 前端：Next.js 16（App Router）+ React 19 + Tailwind CSS 4，PWA（可添加到主屏幕）
- 后端：Supabase（PostgreSQL + 匿名登录 + RLS + Realtime + security definer RPC + 1 个 Edge Function）
- 未配置 Supabase 时自动进入**本地演示模式**（localStorage 当数据库，同一浏览器两个标签页 = 两个玩家），规则与 SQL 完全一致

> 这个目录是独立项目（有自己的 `package.json`、依赖和 git 仓库），与上一级目录的咖啡店项目互不影响。

---

## 1. 五分钟跑通（Supabase 真实联机）

### 1.1 建 Supabase 项目

1. 打开 <https://supabase.com> 新建免费项目（Region 选近的，如 Singapore）。
2. 左侧 **SQL Editor → New query**，把 [`supabase/setup.sql`](supabase/setup.sql) 全部内容粘贴进去 → **Run**。
   已按顺序包含：建表、RPC、RLS/权限/Realtime 发布，**可重复执行**。
3. 左侧 **Authentication → Sign In / Providers**，打开 **Allow anonymous sign-ins** 并保存。
   ⚠️ 不开这个，创建/加入会报「匿名登录未开启」。
4. 左侧 **Project Settings → API**，记下 `Project URL` 和 `anon public` key。

### 1.2 本地运行

```bash
cp .env.example .env.local     # 填入上面两个值
npm install
npm run dev                    # http://localhost:3000
```

> 不配 `.env.local` 也能 `npm run dev`，只是走本地演示模式（页面顶部有黄色提示）。

### 1.3 玩法

1. 你打开首页 → 「创建宠物」（起名字、选类型和性格）→ 得到 6 位房间码。
2. 对方打开同一个链接 → 「加入房间」→ 输入房间码；或者直接打开你发过去的 `/room/房间码` 链接，在门槛页填个称呼就能加入。
3. 房主点「开始照顾」→ 进入第 1 天，生成 3 个任务：
   - 🍚 喂食：只有 A 能选（宠物粮 / 罐头 / 自制零食）
   - 🌳 遛弯：只有 B 能选（公园 / 河边 / 小区）
   - 💬 聊天：双方各写一句话，两句都写上才算完成
4. 3 个任务都完成后任意一方点「结束今天」→ 弹出宠物日记（状态数值、等级经验、新解锁）→ 点「进入第 N 天」。
5. 底部 Tab：**宠物 / 照顾 / 日记 / 留言**；宠物主页还有「成长与解锁」入口。第 30 天结束后进入结局页。

同一台电脑测试请用**两个不同的浏览器或无痕窗口**（同一个浏览器标签页共享登录态，第二个标签页会被识别成房主本人）。

---

## 2. 部署到 Vercel（免费）

### 2.0 当前线上状态（已部署）

| 项 | 值 |
| --- | --- |
| 线上地址（国内可直连，推荐） | **https://wbapp-kzhzabcckm3h1uk1v5oj3t.apps.workbuddy.host/?sharecode=YBTW6FXTGK** |
| 线上地址（Vercel 生产域名） | https://our-pet-beta.vercel.app |
| Supabase 项目 | `jmpmbpgljbmzmbpaklfa`（ap-northeast-2 / 免费版），已执行 `supabase/setup.sql`，已开匿名登录 |
| Vercel 账号 | `1nannian1`（Hobby 免费版） |
| GitHub 仓库 | https://github.com/1NanNian1/our-pet（public） |
| 项目设置 | Framework = Next.js，Root Directory = `./`，Node = 26.x；已配 `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY`（production/preview/development） |
| Git 集成 | 已安装 Vercel GitHub App，`createDeployments = enabled`（推 main 即自动部署） |
| 当前状态 | **真实联机模式**（Supabase 匿名登录 + RPC + RLS + Realtime） |

> **两个地址的区别**
> - WorkBuddy 应用托管地址（`*.apps.workbuddy.host`）：国内网络可直连，打开时带 `?sharecode=...`（会种 30 天 cookie）；代码改动后需重新发布才会更新。
> - Vercel 地址：`our-pet-beta.vercel.app` 与 `our-pet-1nannian1.vercel.app` 均已关闭部署保护，可直接访问。
> - `package-lock.json` 的 `resolved` 已从 npmmirror 改回 `registry.npmjs.org`，否则无外网镜像的构建沙箱会报 `EALLOWREMOTE`。
> - AI 日记 Edge Function 未部署（没配 `AI_API_KEY`），日记用前端本地宠物口吻兜底，功能不受影响。

### 2.1 推送到 GitHub

本目录已经是独立的 git 仓库（`git log` 可查看提交记录）：

```bash
gh repo create our-pet --private --source=. --push      # 有 gh CLI 时
# 或者：在 GitHub 新建空仓库，然后
# git remote add origin git@github.com:<你>/our-pet.git
# git push -u origin main
```

> 如果你把整个工作区（上一级目录）推到 GitHub，记得在 Vercel 项目里把 **Root Directory** 设成 `pet`。
>
> **GitHub 仓库可见性**：想让 Vercel 用「Enter a git repository URL」直接导入，仓库必须是 **public**（或给 Vercel 完整 GitHub App 授权）。当前 `1NanNian1/our-pet` 是 public。
>
> **踩坑**：Vercel 新建项目时若没走对 provider，可能把 `gitProviderOptions.createDeployments` 设成 `disabled`，之后 push 不触发部署。改成 `enabled` 即可，或者直接 push 一次 main 触发。

### 2.2 在 Vercel 导入

用 GitHub 登录 <https://vercel.com> → **Add New… → Project** → 选择仓库 → Framework 自动识别 Next.js → **Deploy**。

### 2.3 配置环境变量（最关键）

**Settings → Environment Variables** 添加两条，并确保 **Production / Preview / Development 都勾选**：

| Name | Value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://xxxx.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase 的 `anon public` key |

保存后 **Deployments → 最新一条 → ⋯ → Redeploy**（`NEXT_PUBLIC_*` 是构建期内联的，必须重新构建才生效）。成功后首页顶部的「本地演示模式」提示会消失。

### 2.4 部署 AI 日记 Edge Function（可选，不部署也有兜底）

`supabase/functions/generate-pet-diary/index.ts` 已经写好：读取当天喂食/遛弯/聊天内容，让 LLM 用宠物口吻写一句 ≤40 字的日记，写入 `pet_diaries.ai_comment` 并缓存。没部署或调用失败时，前端自动用本地生成的宠物口吻文案兜底，日记功能不受影响。

```bash
npm i -g supabase
supabase login
supabase link --project-ref <你的项目ref>
supabase functions deploy generate-pet-diary
supabase secrets set AI_API_KEY=sk-xxx                 # 必填，OpenAI 兼容接口的 key
supabase secrets set AI_API_URL=https://api.openai.com/v1/chat/completions   # 可选
supabase secrets set AI_MODEL=gpt-4o-mini              # 可选
```

- 函数会用调用者的 JWT 调 `is_room_member` 校验身份，非房间成员返回 403。
- `SUPABASE_URL` / `SUPABASE_ANON_KEY` / `SUPABASE_SERVICE_ROLE_KEY` 由平台自动注入，不需要手动配置。
- 前端不直接调 LLM，AI 也不修改任何宠物数值。

### 2.5 国内访问与 PWA

- `*.vercel.app` 默认域名在国内部分网络下可能打不开：最稳是 **Settings → Domains** 绑定自己的域名，再加一条 CNAME 指向 `cname.vercel-dns.com`。
- **添加到手机主屏幕**：
  - iPhone（Safari）：先打开完整分享链接（带 `?sharecode=...`），点底部「分享」→「添加到主屏幕」。
  - Android（Chrome / Edge）：打开链接后，菜单里点「安装应用」或「添加到主屏幕」。
  - 已带 PWA：`manifest.webmanifest`（standalone、192/512 图标）+ `sw.js` + `apple-mobile-web-app-capable`。
- **主屏幕图标的启动地址**：
  - `public/manifest.webmanifest` 的 `start_url` 是 `/?sharecode=YBTW6FXTGK`（WorkBuddy 托管必须带分享码才会种下访问 Cookie）。
  - `src/app/pwa.webmanifest/route.ts` 是动态版本：WorkBuddy 域名下同样带分享码，Vercel / 本地返回 `/`。
- **iPhone 主屏幕 App 的存储和 Safari 是隔离的**：从主屏幕图标打开会是一个全新的匿名用户，进不了已经开局的房间。此时在首页「加入房间」里输入房间码，会自动跳到房间门槛页，点「我是 主人A / 主人B」即可用原身份回来（`room_seats` + `claim_seat` RPC，认领后 Safari 那边的身份会失效，可以再认领回来）。Android 主屏幕 App 和 Chrome 共享存储，没有这个问题。

---

## 3. 测试

```bash
npm run test:sql   # PGlite（PostgreSQL 19 wasm）真实执行 supabase/setup.sql，111 项断言
npm run test:e2e   # Playwright（本机 Edge 内核）两个玩家走完第 1~2 天 + 升级解锁 + 日记/留言/成长页
npm run test       # 两个一起跑
```

- `tests/sql-rpc.test.ts`：在真实 Postgres 里垫上 `auth.uid()` / `anon` / `authenticated`，逐条验证
  建房（含默认值、参数校验）、加入（含满员/过期/幂等）、开始、三种任务的角色限制、聊天只有一方提交不算完成、日结数值（衰减 → 喂食 → 遛弯 → 聊天 → clamp）、经验升级与解锁（逐日跑到 30 天）、日结幂等、`next_day`、结局后禁止操作、RLS 越权读取、前端不能直接改 rooms / 写 submissions、Realtime 发布表、以及前端 RPC 参数名契约。
- `e2e/pet.spec.ts`：Playwright 起生产构建，本地演示模式下两个标签页当两个主人，真实点击完整流程，并把结算后的数值（65/100/60、75/100/55）、Lv.2 升级、小窝软垫解锁、宠物口吻日记、留言同步逐项断言。

> `npm run test:e2e` 走 `scripts/e2e.mjs`：会先把旧的 `.next` 归档到 `.archive/` 再跑，避免本机沙箱拦截批量删除。

---

## 4. 目录结构

```
supabase/
  schema.sql        建表：rooms / players / care_tasks / care_submissions / pet_diaries / messages / unlocks
  functions.sql     RPC：generate_room_code、is_room_member、create_day_tasks、create_room、join_room、start_game、submit_care、settle_day、next_day
  rls.sql           RLS 策略（可重复执行）+ 权限 + Realtime 发布
  setup.sql         以上三份合并而成，粘贴进 SQL Editor 一次执行
  functions/generate-pet-diary/index.ts   AI 宠物日记 Edge Function（Deno）
src/
  app/              首页 + /room/[code]（宠物）/ care / diary / messages / growth
  components/       Landing、LandingGate、Lobby、RoomApp、TabBar、PetWidgets、PetHome、CarePage、DiaryPage、MessagesPage、GrowthPage、DiaryModal、EndedView
  lib/
    config.ts            读取 NEXT_PUBLIC_* 环境变量
    backend.ts           有 Supabase 配置走 supabase-backend，否则 local-backend
    supabase-backend.ts  匿名登录 + RPC + RLS 读 + Realtime 订阅 + 调用 Edge Function
    local-backend.ts     本地演示后端（与 SQL 逻辑一一对应）
    rules.ts             任务模板、效果表、解锁表、数值工具（与 SQL 常量保持一致）
    petVoice.ts          宠物口吻兜底文案
    session.ts / types.ts
tests/sql-rpc.test.ts   PGlite 数据库测试
e2e/pet.spec.ts         Playwright 端到端测试
scripts/                build-sql / gen-icons / e2e
```

---

## 5. 相对原始开发文档的改动

| 改动 | 原因 |
| --- | --- |
| `join_room` 查房间加 `for update` 行锁 | 防止两个 B 并发加入时都读到 `count=1`，塞进第 3 个人（另有 `unique(room_id, role)` 兜底） |
| RLS 策略改为 `drop policy if exists` + `create policy` | 原脚本重跑会在 "policy already exists" 报错 |
| `next_day` 增加成员校验 + 当天日记存在校验 | 原函数只查了登录，没查是不是房间成员 |
| `submit_care` 增加「是否今天的任务」「这一轮是否已结束」校验，聊天内容 trim 后入库 | 防止对旧任务/已结束房间提交、防止纯空格绕过 |
| `settle_day` 幂等分支补上 `room.intimacy` | 原来幂等返回的 room 对象少了 intimacy 字段，和正常返回结构不一致 |
| 新增路由 `/room/[code]/growth` 页面 + 宠物主页入口 | 文档第 4 节路由表没列成长页，但底部 Tab 只有 4 个、验收要求成长页展示，所以从宠物主页进入 |
| 未配置 Supabase 时自动进入本地演示模式 | 没配环境变量也能预览、也能跑 e2e |
| AI 评语兜底：前端用本地生成的宠物口吻文案 | Edge Function 没部署/失败时日记依然有内容 |
| 4 秒轮询兜底 + Realtime 订阅 | Realtime 被网络或配置拦住时双方依然能同步 |

### 一个需要你拍板的数值问题

按文档的规则（每天 3 个任务全完成 +50 经验，升级需要 `level * 100`，30 天结束），30 天一共 1500 经验，累计升到 Lv.7 需要 100 + 200 + 300 + 400 + 500 + 600 = 2100 经验，所以**第 7 级的解锁 `window_seat`（窗边座位）在 30 天内不可达**，30 天满打满算最高 Lv.6（第 30 天刚好升 Lv.6）。SQL 测试里已经把这个结论固化成断言。

如果希望 Lv.7 可达，两种改法（都只改一处）：
- 把 `next_day` 里的 `if v_room.day >= 30` 改成 `>= 42`（`rooms.expires_at` 也相应放宽），或者
- 把 `settle_day` 里的 `+ 50` 经验提高（例如 +75，30 天 = 2250 经验，可到 Lv.7）。

我按文档原样实现（30 天 / +50），没有擅自改动；你确定方向后我改一行即可。

---

## 6. 常见问题

- **页面顶部一直显示「本地演示模式」**：Vercel 上没配环境变量，或配完没 Redeploy。
- **创建/加入报「匿名登录未开启」**：Supabase → Authentication → Sign In / Providers → 打开 Allow anonymous sign-ins。
- **报 `does not exist` / `schema cache`**：`supabase/setup.sql` 没执行成功，重新粘贴执行一遍。
- **日记一直是兜底文案**：Edge Function 没部署，或 `AI_API_KEY` 没配（看 Supabase → Edge Functions → Logs）；不影响其他功能。
- **对方看不到我的操作**：`setup.sql` 里的 Realtime 段落会把 `rooms / players / care_tasks / care_submissions / pet_diaries / messages` 加进 `supabase_realtime` 发布；即使 Realtime 没通，4 秒轮询也会同步。
- **两个人用同一个浏览器测试进不去**：同一个浏览器共享匿名登录态，请用无痕窗口或另一台设备。
