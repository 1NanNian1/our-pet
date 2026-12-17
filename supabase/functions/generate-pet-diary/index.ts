// Supabase Edge Function: generate-pet-diary
// 作用：读取房间当天数据，让 LLM 用宠物口吻写一句日记评语，写入 pet_diaries.ai_comment（缓存，重复调用直接返回）
// 部署：supabase functions deploy generate-pet-diary
// 需要配置的 Secrets（supabase secrets set ...）：
//   AI_API_KEY   必填，OpenAI 兼容接口的 key
//   AI_API_URL   选填，默认 https://api.openai.com/v1/chat/completions
//   AI_MODEL     选填，默认 gpt-4o-mini
// SUPABASE_URL / SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY 由平台自动注入，不需要手动配置
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const PERSONALITY_LABEL: Record<string, string> = {
  clingy: "黏人",
  gluttony: "贪吃",
  tsundere: "傲娇",
  quiet: "安静",
};

const OPTION_LABEL: Record<string, string> = {
  pet_food: "宠物粮",
  canned: "罐头",
  homemade: "自制零食",
  park: "公园",
  river: "河边",
  neighborhood: "小区",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const { room_id, day } = (await req.json()) as { room_id?: string; day?: number };
    if (!room_id || !day) return json({ ok: false, error: "缺少 room_id 或 day" }, 400);

    const url = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const authHeader = req.headers.get("Authorization") ?? "";

    // 1. 用调用者的 JWT 校验：必须是房间成员
    const userClient = createClient(url, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: member, error: memberErr } = await userClient.rpc("is_room_member", {
      p_room_id: room_id,
    });
    if (memberErr || !member) return json({ ok: false, error: "不在房间内" }, 403);

    // 2. 用 service role 读取当天数据（前端读不到别人的提交也没关系）
    const admin = createClient(url, serviceKey);

    const { data: diary } = await admin
      .from("pet_diaries")
      .select("ai_comment")
      .eq("room_id", room_id)
      .eq("day", day)
      .maybeSingle();
    if (!diary) return json({ ok: false, error: "当天还没有结算" }, 400);
    if (diary.ai_comment && String(diary.ai_comment).trim()) {
      return json({ ok: true, ai_comment: diary.ai_comment, cached: true });
    }

    const apiKey = Deno.env.get("AI_API_KEY");
    if (!apiKey) return json({ ok: false, error: "AI_API_KEY 未配置，前端会使用兜底文案" });

    const { data: room } = await admin.from("rooms").select("*").eq("id", room_id).single();
    if (!room) return json({ ok: false, error: "房间不存在" }, 404);

    const { data: tasks } = await admin
      .from("care_tasks")
      .select("id, task_type")
      .eq("room_id", room_id)
      .eq("day", day);
    const taskList = tasks ?? [];
    const taskIds = taskList.map((t) => t.id as string);
    const { data: subs } = taskIds.length
      ? await admin
          .from("care_submissions")
          .select("task_id, choice, content")
          .in("task_id", taskIds)
      : { data: [] as { task_id: string; choice: string | null; content: string | null }[] };
    const submissions = subs ?? [];

    const taskOf = (type: string) => taskList.find((t) => t.task_type === type)?.id;
    const feed = submissions.find((s) => s.task_id === taskOf("feed"))?.choice ?? null;
    const walk = submissions.find((s) => s.task_id === taskOf("walk"))?.choice ?? null;
    const chats = submissions
      .filter((s) => s.task_id === taskOf("chat") && s.content && String(s.content).trim())
      .map((s) => String(s.content).trim());

    const prompt = [
      `你是一只情侣共同养的宠物，名字叫${room.pet_name}，性格是${PERSONALITY_LABEL[room.personality] ?? room.personality}。`,
      `根据今天主人A喂了${OPTION_LABEL[feed ?? ""] ?? "好吃的"}、主人B带你去${OPTION_LABEL[walk ?? ""] ?? "外面"}、以及他们说的话（${chats.length ? chats.join(" / ") : "今天没说什么"}），`,
      `用宠物口吻写一句不超过40字的话。可爱、不油腻、不评价感情。只输出一句话。`,
    ].join("");

    // 3. 调用 LLM（12 秒超时，失败不抛错，交给前端兜底）
    const apiUrl = Deno.env.get("AI_API_URL") ?? "https://api.openai.com/v1/chat/completions";
    const model = Deno.env.get("AI_MODEL") ?? "gpt-4o-mini";
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    let resp: Response;
    try {
      resp = await fetch(apiUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model,
          messages: [{ role: "user", content: prompt }],
          temperature: 0.9,
          max_tokens: 80,
        }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
    if (!resp.ok) return json({ ok: false, error: `AI 接口返回 ${resp.status}` });

    const data = await resp.json();
    let text = String(data?.choices?.[0]?.message?.content ?? "")
      .trim()
      .replace(/^["“「『]+|["”」』]+$/g, "")
      .replace(/\s+/g, " ");
    if (!text) return json({ ok: false, error: "AI 返回为空" });
    if ([...text].length > 60) text = [...text].slice(0, 60).join("");

    // 4. 写回并缓存
    const { error: updErr } = await admin
      .from("pet_diaries")
      .update({ ai_comment: text })
      .eq("room_id", room_id)
      .eq("day", day);
    if (updErr) return json({ ok: false, error: updErr.message });

    return json({ ok: true, ai_comment: text, cached: false });
  } catch (e) {
    return json({ ok: false, error: String((e as Error)?.message ?? e) });
  }
});
