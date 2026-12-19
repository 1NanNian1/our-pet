/**
 * PWA manifest（/pwa.webmanifest）
 *
 * start_url 默认是首页；在 WorkBuddy 托管（*.apps.workbuddy.host）上访问时，
 * 自动带上分享码「/?sharecode=...」，这样从手机主屏幕图标启动时也会种下访问 Cookie，
 * 不会落到「链接不完整」的 403 页。Vercel / 本地访问时保持 "/"。
 */
const SHARE_CODE_FALLBACK = "YBTW6FXTGK";

function resolveStartUrl(host: string): string {
  const fromEnv = process.env.NEXT_PUBLIC_PWA_START_URL;
  if (fromEnv) return fromEnv;
  if (/(^|\.)apps\.workbuddy\.host$/i.test(host)) return `/?sharecode=${SHARE_CODE_FALLBACK}`;
  return "/";
}

export function GET(request: Request) {
  const host = request.headers.get("host") ?? "";
  const manifest = {
    name: "我们的小宠物",
    short_name: "小宠物",
    description: "两个人一起养一只宠物：喂食、遛弯、聊天，看它长大。",
    lang: "zh-CN",
    start_url: resolveStartUrl(host),
    scope: "/",
    display: "standalone",
    background_color: "#fbf3e9",
    theme_color: "#e07a5f",
    orientation: "portrait",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    ],
  };
  return new Response(JSON.stringify(manifest), {
    headers: { "Content-Type": "application/manifest+json; charset=utf-8" },
  });
}
