// 나뭇가지 1T 를 같은 와이파이의 폰에서 열 수 있게 게임과 디자인 파일만 보여 주는 작은 서버
import http from 'node:http';
import { readFile } from 'node:fs/promises';

const PORT = Number(process.argv[2]) || 3002;
const TYPES = { html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8', woff2: 'font/woff2', png: 'image/png' };

http.createServer(async (req, res) => {
  const path = (req.url || '/').split('?')[0];
  const file = path === '/' || path === '/1t.html' ? '1t.html'
    : /^\/docs\/assets\/(fonts\/)?[\w-]+\.(css|woff2|png)$/.test(path) ? path.slice(1) : null;
  try {
    if (!file) throw new Error('없는 주소');
    const body = await readFile(new URL('./' + file, import.meta.url));
    // no-store: 게임을 고친 뒤 폰에 예전 화면이 남지 않게 한다
    res.writeHead(200, { 'Content-Type': TYPES[file.split('.').pop()], 'Cache-Control': 'no-store' });
    res.end(body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('없는 주소예요');
  }
}).listen(PORT, () => console.log(`나뭇가지 1T 서버: ${PORT}`));
