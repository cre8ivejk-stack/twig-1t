// 공개판 만들기: 1t.html → docs/ (GitHub Pages 가 보여 주는 폴더). 쓰는 법: npm run build
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const SITE = 'https://cre8ivejk-stack.github.io/twig-1t/';
const FS = 'node_modules/@fontsource/', FONTS = 'docs/assets/fonts/';
mkdirSync(FONTS, { recursive: true });

const fonts = {
  'inter-latin.woff2': 'node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2',
  'jua-korean.woff2': FS + 'jua/files/jua-korean-400-normal.woff2',
  'jua-latin.woff2': FS + 'jua/files/jua-latin-400-normal.woff2',
  'gaegu-korean-400.woff2': FS + 'gaegu/files/gaegu-korean-400-normal.woff2',
  'gaegu-latin-400.woff2': FS + 'gaegu/files/gaegu-latin-400-normal.woff2',
  'gaegu-korean-700.woff2': FS + 'gaegu/files/gaegu-korean-700-normal.woff2',
  'gaegu-latin-700.woff2': FS + 'gaegu/files/gaegu-latin-700-normal.woff2'
};
for (const [to, from] of Object.entries(fonts)) copyFileSync(from, FONTS + to);
copyFileSync('node_modules/@fontsource-variable/inter/LICENSE', FONTS + 'LICENSE-Inter.txt');
copyFileSync(FS + 'jua/LICENSE', FONTS + 'LICENSE-Jua.txt');
copyFileSync(FS + 'gaegu/LICENSE', FONTS + 'LICENSE-Gaegu.txt');

execFileSync(process.execPath, ['node_modules/tailwindcss/lib/cli.js', '--content', '1t.html', '-i', 'scripts/app.css', '-o', 'docs/assets/app.css', '--minify'], { stdio: 'inherit' });

const src = readFileSync('1t.html', 'utf8');
const marker = /^ *<!-- WEBAPP:.*-->$/m;
if (!marker.test(src)) throw new Error('1t.html 에 WEBAPP 표시가 없음');
const html = src.replaceAll('docs/assets/', 'assets/').replace(marker, `    <meta property="og:url" content="${SITE}">
    <meta property="og:image" content="${SITE}assets/icon-512.png">
    <link rel="manifest" href="manifest.webmanifest">`);
if (/(src|href)="https?:/.test(html)) throw new Error('인터넷에서 받아 오는 파일이 남아 있음');
writeFileSync('docs/index.html', html);

const icon = (name, size, purpose) => ({ src: `assets/${name}`, sizes: `${size}x${size}`, type: 'image/png', purpose });
writeFileSync('docs/manifest.webmanifest', JSON.stringify({
  id: './', name: '나뭇가지 1T 떨어뜨리기', short_name: '나뭇가지 1T', lang: 'ko',
  description: '나뭇가지 1조 개를 떨어뜨려 나만의 집과 마을을 키우는 게임',
  start_url: './', scope: './', display: 'standalone', background_color: '#faf6ed', theme_color: '#2d2926',
  icons: [icon('icon-192.png', 192, 'any'), icon('icon-512.png', 512, 'any'), icon('icon-maskable-512.png', 512, 'maskable')]
}, null, 2) + '\n');
writeFileSync('docs/.nojekyll', '');

const files = ['./', 'manifest.webmanifest', 'assets/app.css', 'assets/icon-180.png', 'assets/icon-192.png', 'assets/icon-512.png', 'assets/icon-maskable-512.png', ...Object.keys(fonts).map(f => 'assets/fonts/' + f)];
const template = readFileSync('scripts/sw.template.js', 'utf8');
const hash = createHash('sha256').update(template);
for (const f of files) hash.update(readFileSync('docs/' + (f === './' ? 'index.html' : f)));
const version = hash.digest('hex').slice(0, 10);
writeFileSync('docs/sw.js', template.replaceAll('__VERSION__', version).replace('__FILES__', JSON.stringify(files)));
console.log('공개판을 만들었어요. 판 번호:', version);
