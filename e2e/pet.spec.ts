import { test, expect, type Page } from "@playwright/test";

const DAY1_CHAT_A = "今天也要乖乖吃饭呀";
const DAY1_CHAT_B = "晚安，做个好梦";
const DAY2_CHAT_A = "第二天也要开心";
const DAY2_CHAT_B = "晚安";

async function bringToFront(page: Page) {
  await page.bringToFront(); // 后台标签页 rAF 会被节流，操作前先切到前台
}

/** 只看可见元素：Next 的部分预取会在 DOM 里放隐藏的预览副本，避免 strict mode 命中两份 */
const vis = (page: Page, testId: string) => page.getByTestId(testId).filter({ visible: true }).first();

test("创建宠物、房间码、加入房间与错误提示", async ({ context }) => {
  const a = await context.newPage();
  await a.goto("/");
  await expect(a.getByText("本地演示模式")).toBeVisible();
  await expect(a.getByRole("heading", { name: "我们的小宠物" })).toBeVisible();

  // 加入不存在的房间
  await a.getByTestId("tab-join").click();
  await a.getByTestId("input-code").fill("000000");
  await a.getByTestId("btn-join").click();
  await expect(a.getByTestId("toast")).toContainText("房间不存在");

  // 创建宠物：小狗 + 贪吃
  await a.getByTestId("tab-create").click();
  await a.getByTestId("input-pet-name").fill("小团子");
  await a.getByTestId("pet-type-dog").click();
  await a.getByTestId("personality-gluttony").click();
  await a.getByTestId("input-nick-a").fill("小A");
  await a.getByTestId("btn-create").click();

  await expect(a.getByTestId("room-code")).toBeVisible();
  const code = (await a.getByTestId("room-code").innerText()).replace(/\D/g, "");
  expect(code).toMatch(/^\d{6}$/);
  expect(new URL(a.url()).pathname).toBe(`/room/${code}`);
  await expect(a.getByText("小团子的小窝")).toBeVisible();
  await expect(a.getByTestId("btn-start")).toBeDisabled();

  // 第二个标签页直接打开房间链接：进入加入门槛页
  const b = await context.newPage();
  await b.goto(`/room/${code}`);
  await expect(b.getByTestId("gate-code")).toHaveText(code);
  await b.getByTestId("gate-nick").fill("小B");
  await b.getByTestId("gate-join").click();
  await expect(b.getByTestId("room-code")).toBeVisible();
  await expect(b.getByText("等房主点「开始照顾」")).toBeVisible();

  // 房主看到对方加入，按钮解锁
  await bringToFront(a);
  await expect(a.getByTestId("btn-start")).toBeEnabled();
  await expect(a.getByText("小B")).toBeVisible();

  // 刷新后仍是房主
  await a.reload();
  await expect(a.getByTestId("room-code")).toBeVisible();
  await expect(a.getByTestId("btn-start")).toBeEnabled();

  // 开始照顾
  await a.getByTestId("btn-start").click();
  await expect(a.getByTestId("pet-level")).toHaveText("Lv.1");
  await expect(b.getByTestId("pet-level")).toHaveText("Lv.1");

  // 游戏开始后第三个人进不来
  const c = await context.newPage();
  await c.goto(`/room/${code}`);
  await expect(c.getByTestId("gate-join")).toBeVisible();
  await c.getByTestId("gate-nick").fill("小C");
  await c.getByTestId("gate-join").click();
  await expect(c.getByTestId("toast")).toContainText("游戏已开始，不能加入");
});

test("两个主人从第 1 天照顾到第 2 天升级解锁（含日记、留言、成长页）", async ({ context }) => {
  // ---------- 建房 + 加入 + 开始 ----------
  const a = await context.newPage();
  await a.goto("/");
  await a.getByTestId("input-pet-name").fill("小团子");
  await a.getByTestId("input-nick-a").fill("小A");
  await a.getByTestId("btn-create").click();
  await expect(a.getByTestId("room-code")).toBeVisible();
  const code = (await a.getByTestId("room-code").innerText()).replace(/\D/g, "");

  const b = await context.newPage();
  await b.goto("/");
  await b.getByTestId("tab-join").click();
  await b.getByTestId("input-code").fill(code);
  await b.getByTestId("input-nick-b").fill("小B");
  await b.getByTestId("btn-join").click();
  await expect(b.getByTestId("room-code")).toBeVisible();

  await bringToFront(a);
  await expect(a.getByTestId("btn-start")).toBeEnabled();
  await a.getByTestId("btn-start").click();

  // ---------- 第 1 天 · 宠物主页初始状态 ----------
  await expect(a.getByTestId("stat-hunger")).toHaveAttribute("data-value", "60");
  await expect(a.getByTestId("stat-mood")).toHaveAttribute("data-value", "60");
  await expect(a.getByTestId("stat-energy")).toHaveAttribute("data-value", "60");
  await expect(a.getByTestId("exp-bar")).toHaveAttribute("data-level", "1");
  await expect(a.getByTestId("exp-bar")).toHaveAttribute("data-exp", "0");
  await expect(a.getByTestId("today-progress")).toHaveText("0/3");
  await expect(b.getByTestId("today-progress")).toHaveText("0/3");

  // ---------- 第 1 天 · A 在照顾页 ----------
  await a.getByTestId("go-care").click();
  await expect(a).toHaveURL(new RegExp(`/room/${code}/care$`));
  // A 只能操作喂食和聊天；遛弯显示"由 B 负责"
  await expect(a.getByTestId("task-waiting-walk")).toBeVisible();
  await expect(a.getByTestId("option-walk-park")).toHaveCount(0);
  await expect(a.getByTestId("option-feed-canned")).toBeVisible();
  await expect(a.getByTestId("chat-input")).toBeVisible();
  await expect(a.getByTestId("btn-settle")).toHaveCount(0);

  // A 选罐头
  await a.getByTestId("option-feed-canned").click();
  await a.getByTestId("confirm-feed").click();
  await expect(a.getByTestId("task-card-feed")).toContainText("主人A 选了：罐头");
  await expect(a.getByTestId("task-card-feed")).toContainText("已完成");
  await expect(a.getByTestId("care-progress")).toHaveText("1/3");

  // A 写一句话：只提交一方 → 任务仍未完成
  await a.getByTestId("chat-input").fill(DAY1_CHAT_A);
  await a.getByTestId("chat-send").click();
  await expect(a.getByTestId("chat-mine")).toHaveText(DAY1_CHAT_A);
  await expect(a.getByTestId("chat-waiting")).toContainText("等小B也写一句");
  await expect(a.getByTestId("care-progress")).toHaveText("1/3");
  await expect(a.getByTestId("btn-settle")).toHaveCount(0);

  // ---------- 第 1 天 · B 在照顾页 ----------
  await bringToFront(b);
  await vis(b, "tab-care").click();
  await expect(b.getByTestId("task-card-feed")).toContainText("主人A 选了：罐头");
  await expect(b.getByTestId("task-card-feed")).toContainText("小A 已经完成这一步");
  await expect(b.getByTestId("task-waiting-feed")).toHaveCount(0);
  // B 不能选喂食，但能看到 A 写的话
  await expect(b.getByTestId("option-feed-canned")).toHaveCount(0);
  await expect(b.getByTestId("chat-partner")).toHaveText(DAY1_CHAT_A);

  // B 写一句 → 聊天完成
  await b.getByTestId("chat-input").fill(DAY1_CHAT_B);
  await b.getByTestId("chat-send").click();
  await expect(b.getByTestId("chat-mine")).toHaveText(DAY1_CHAT_B);
  await expect(b.getByTestId("chat-partner")).toHaveText(DAY1_CHAT_A);
  await expect(b.getByTestId("task-card-chat")).toContainText("今天的两句话都写好啦");
  await expect(b.getByTestId("care-progress")).toHaveText("2/3");

  // B 选河边
  await b.getByTestId("option-walk-river").click();
  await b.getByTestId("confirm-walk").click();
  await expect(b.getByTestId("task-card-walk")).toContainText("主人B 选了：河边");
  await expect(b.getByTestId("care-progress")).toHaveText("3/3");
  await expect(b.getByTestId("btn-settle")).toBeVisible();

  // ---------- 日结：A 点结束今天 ----------
  await bringToFront(a);
  await expect(a.getByTestId("btn-settle")).toBeVisible();
  await a.getByTestId("btn-settle").click();

  // 两边都弹出宠物日记
  await expect(a.getByTestId("diary-modal")).toBeVisible();
  await expect(b.getByTestId("diary-modal")).toBeVisible();
  // 本地宠物口吻兜底：clingy 第 1 天用第二条模板，引用 A 的前 8 个字
  await expect(a.getByTestId("diary-text")).toContainText("你们说「今天也要乖乖吃饭…」的时候，我的尾巴动了一下。");
  await expect(b.getByTestId("diary-text")).toContainText("尾巴动了一下");
  await expect(a.getByTestId("diary-level")).toHaveText("Lv.1");
  // 数值：饱食 60-20+25=65；心情 60-5+10(罐头)+20(河边)+15(聊天)=100；精力 60+15-15=60
  const modalText = await a.getByTestId("diary-modal").innerText();
  expect(modalText).toContain("65");
  expect(modalText).toContain("100");
  expect(modalText).toContain("60");

  // B 点"进入第 2 天"（任意一方都可以）
  await bringToFront(b);
  await b.getByTestId("btn-next-day").click();
  await expect(b.getByTestId("diary-modal")).toHaveCount(0);
  await expect(a.getByTestId("diary-modal")).toHaveCount(0);
  await expect(b).toHaveURL(new RegExp(`/room/${code}$`));

  // ---------- 第 2 天 · 主页数值 ----------
  await bringToFront(a);
  await vis(a, "tab-home").click();
  await expect(a).toHaveURL(new RegExp(`/room/${code}$`));
  await expect(a.getByTestId("stat-hunger")).toHaveAttribute("data-value", "65");
  await expect(a.getByTestId("stat-mood")).toHaveAttribute("data-value", "100");
  await expect(a.getByTestId("stat-energy")).toHaveAttribute("data-value", "60");
  await expect(a.getByTestId("exp-bar")).toHaveAttribute("data-level", "1");
  await expect(a.getByTestId("exp-bar")).toHaveAttribute("data-exp", "50");
  await expect(a.getByTestId("today-progress")).toHaveText("0/3");
  await expect(a.getByText("第 2 / 30 天")).toBeVisible();

  // ---------- 第 2 天 · 双方各自动作（这次 B 先做） ----------
  await bringToFront(b);
  await vis(b, "tab-care").click();
  await b.getByTestId("option-walk-park").click();
  await b.getByTestId("confirm-walk").click();
  await expect(b.getByTestId("task-card-walk")).toContainText("主人B 选了：公园");
  await b.getByTestId("chat-input").fill(DAY2_CHAT_B);
  await b.getByTestId("chat-send").click();
  await expect(b.getByTestId("chat-waiting")).toContainText("等小A也写一句");

  await bringToFront(a);
  await a.getByTestId("go-care").click();
  await expect(a.getByTestId("task-card-walk")).toContainText("主人B 选了：公园");
  await expect(a.getByTestId("chat-partner")).toHaveText(DAY2_CHAT_B);
  await a.getByTestId("option-feed-pet_food").click();
  await a.getByTestId("confirm-feed").click();
  await a.getByTestId("chat-input").fill(DAY2_CHAT_A);
  await a.getByTestId("chat-send").click();
  await expect(a.getByTestId("care-progress")).toHaveText("3/3");

  // A 日结 → 第 2 天经验 50+50=100 → 升到 Lv.2，解锁小窝软垫
  await a.getByTestId("btn-settle").click();
  await expect(a.getByTestId("diary-modal")).toBeVisible();
  await expect(a.getByTestId("diary-level")).toHaveText("Lv.2");
  await expect(a.getByTestId("diary-unlocks")).toContainText("小窝软垫");
  await expect(b.getByTestId("diary-modal")).toBeVisible();
  await expect(b.getByTestId("diary-level")).toHaveText("Lv.2");

  await bringToFront(a);
  await a.getByTestId("btn-next-day").click();
  await expect(a.getByTestId("diary-modal")).toHaveCount(0);

  // ---------- 第 3 天 · 主页数值与等级 ----------
  // 第 2 天结算：饱食 65-20+30=75；心情 100-5+0+15+15=100；精力 60+15-20=55；Lv.2 exp 0
  await expect(a.getByTestId("stat-hunger")).toHaveAttribute("data-value", "75");
  await expect(a.getByTestId("stat-mood")).toHaveAttribute("data-value", "100");
  await expect(a.getByTestId("stat-energy")).toHaveAttribute("data-value", "55");
  await expect(a.getByTestId("exp-bar")).toHaveAttribute("data-level", "2");
  await expect(a.getByTestId("exp-bar")).toHaveAttribute("data-exp", "0");
  await expect(a.getByTestId("pet-level")).toHaveText("Lv.2");

  // ---------- 成长页 ----------
  await a.getByTestId("go-growth").click();
  await expect(a).toHaveURL(new RegExp(`/room/${code}/growth$`));
  await expect(a.getByTestId("unlock-cozy_bed")).toHaveAttribute("data-unlocked", "true");
  await expect(a.getByTestId("unlock-toy_ball")).toHaveAttribute("data-unlocked", "false");
  await expect(a.getByTestId("unlock-new_look")).toHaveAttribute("data-unlocked", "false");
  await expect(a.getByTestId("unlock-window_seat")).toHaveAttribute("data-unlocked", "false");
  await expect(a.getByText("再攒 200 点经验升到 Lv.3")).toBeVisible();

  // ---------- 日记页 ----------
  await vis(a, "tab-diary").click();
  await expect(a).toHaveURL(new RegExp(`/room/${code}/diary$`));
  await expect(a.getByTestId("diary-card-2")).toBeVisible();
  await expect(a.getByTestId("diary-card-1")).toBeVisible();
  await expect(a.getByTestId("diary-text-1")).toContainText("尾巴动了一下");
  await expect(a.getByTestId("diary-text-2")).not.toBeEmpty();

  // ---------- 留言板 ----------
  await vis(a, "tab-messages").click();
  await expect(a).toHaveURL(new RegExp(`/room/${code}/messages$`));
  await a.getByTestId("msg-input").fill("今天辛苦啦，小团子今天很开心");
  await a.getByTestId("msg-send").click();
  await expect(a.getByTestId("msg-list")).toContainText("今天辛苦啦，小团子今天很开心");

  await bringToFront(b);
  await vis(b, "tab-messages").click();
  await expect(b.getByTestId("msg-list")).toContainText("今天辛苦啦，小团子今天很开心");

  // ---------- 回到宠物主页（底部 Tab） ----------
  await bringToFront(a);
  await vis(a, "tab-home").click();
  await expect(a).toHaveURL(new RegExp(`/room/${code}$`));
  await expect(a.getByTestId("today-progress")).toHaveText("0/3");

  // ---------- 直接打开不存在的房间链接：加入门槛页 ----------
  const d = await context.newPage();
  await d.goto("/room/999999");
  await expect(d.getByTestId("gate-join")).toBeVisible();
  await d.getByTestId("gate-join").click();
  await expect(d.getByTestId("toast")).toContainText("房间不存在");
});
