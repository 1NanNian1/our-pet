// 生成 PWA 图标：public/icon-192.png、public/icon-512.png、public/apple-touch-icon.png、src/app/icon.png
import sharp from "sharp";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const svg = `
<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#e89070"/>
      <stop offset="1" stop-color="#cf6549"/>
    </linearGradient>
    <linearGradient id="paw" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fffdfa"/>
      <stop offset="1" stop-color="#fbeadf"/>
    </linearGradient>
  </defs>
  <rect width="512" height="512" rx="112" fill="url(#bg)"/>
  <circle cx="256" cy="256" r="196" fill="rgba(255,253,250,0.10)"/>
  <!-- toe beans -->
  <ellipse cx="160" cy="214" rx="34" ry="44" transform="rotate(-18 160 214)" fill="url(#paw)"/>
  <ellipse cx="222" cy="150" rx="34" ry="46" transform="rotate(-6 222 150)" fill="url(#paw)"/>
  <ellipse cx="292" cy="150" rx="34" ry="46" transform="rotate(6 292 150)" fill="url(#paw)"/>
  <ellipse cx="352" cy="214" rx="34" ry="44" transform="rotate(18 352 214)" fill="url(#paw)"/>
  <!-- main pad -->
  <path d="M256 232c-46 0-98 44-98 94 0 34 26 56 58 50 18-3 28-10 40-10s22 7 40 10c32 6 58-16 58-50 0-50-52-94-98-94z" fill="url(#paw)"/>
  <!-- little heart on pad -->
  <path d="M256 330c-8-9-24-19-24-32 0-10 8-16 16-16 5 0 8 2 8 5 0-3 3-5 8-5 8 0 16 6 16 16 0 13-16 23-24 32z" fill="#e07a5f"/>
</svg>`;

const targets = [
  ["public/icon-192.png", 192],
  ["public/icon-512.png", 512],
  ["public/apple-touch-icon.png", 180],
  ["src/app/icon.png", 256],
];

mkdirSync(join(root, "public"), { recursive: true });
for (const [rel, size] of targets) {
  await sharp(Buffer.from(svg)).resize(size, size).png().toFile(join(root, rel));
  console.log("generated", rel, size);
}
