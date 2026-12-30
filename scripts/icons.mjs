// 앱 아이콘 만들기(그림을 바꿀 때만): 크롬으로 SVG 를 PNG 로 찍는다. 쓰는 법: node scripts/icons.mjs <임시 폴더>
import { spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const tmp = process.argv[2];
const out = fileURLToPath(new URL('../docs/assets/', import.meta.url));
const tree = `<rect x="43" y="68" width="14" height="18" rx="2" fill="#7c2d12"/><polygon points="50,14 22,50 78,50" fill="#22c55e" stroke="#2d2926" stroke-width="3" stroke-linejoin="round"/><polygon points="50,30 16,68 84,68" fill="#16a34a" stroke="#2d2926" stroke-width="3" stroke-linejoin="round"/>`;
// [이름, 크기, 모서리 둥글기, 나무 크기] — 아이폰·안드로이드용은 기기가 모서리를 깎으므로 꽉 채운다
for (const [name, size, rx, scale] of [['icon-192', 192, 22, 1], ['icon-512', 512, 22, 1], ['icon-180', 180, 0, 0.88], ['icon-maskable-512', 512, 0, 0.72]]) {
  const page = join(tmp, name + '.html');
  writeFileSync(page, `<style>body{margin:0;background:transparent}svg{display:block}</style><svg width="${size}" height="${size}" viewBox="0 0 100 100"><rect width="100" height="100" rx="${rx}" fill="#faf6ed"/><g transform="translate(50 50) scale(${scale}) translate(-50 -50)">${tree}</g></svg>`);
  const r = spawnSync('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', `--user-data-dir=${join(tmp, 'chrome-icons')}`, '--no-first-run', '--hide-scrollbars', '--default-background-color=00000000', `--window-size=${size},${size}`, `--screenshot=${join(out, name + '.png')}`, 'file://' + page], { stdio: 'ignore', timeout: 60000 });
  console.log(name, r.status);
}
