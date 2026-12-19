import type { MetadataRoute } from "next";

/**
 * PWA manifest（/manifest.webmanifest）
 *
 * start_url 默认是首页；在 WorkBuddy 托管上部署时通过 NEXT_PUBLIC_PWA_START_URL
 * 注入「/?sharecode=...」，这样从手机主屏幕图标启动时也会带上分享码、种下访问 Cookie，
 * 不会落到「链接不完整」的 403 页。
 */
const START_URL = process.env.NEXT_PUBLIC_PWA_START_URL || "/";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "我们的小宠物",
    short_name: "小宠物",
    description: "两个人一起养一只宠物：喂食、遛弯、聊天，看它长大。",
    lang: "zh-CN",
    start_url: START_URL,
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
}
