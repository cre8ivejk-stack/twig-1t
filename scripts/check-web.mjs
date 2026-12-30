// 공개판(docs)을 보이지 않는 크롬으로 확인: 설치 조건, 인터넷 끊김, 새 판 반영, 창 두 개, 키보드·마우스, 화면 크기
// 쓰는 법: node scripts/check-web.mjs <결과 폴더> [공개 주소]   (주소를 주면 실제 주소에서 새 판 시험만 빼고 확인)
import { spawn } from 'node:child_process';
import http from 'node:http';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { extname, join } from 'node:path';

const out = process.argv[2], live = process.argv[3];
if (!out) { console.error('결과 폴더를 적어 주세요'); process.exit(1); }
const site = join(out, 'site'), profile = join(out, 'chrome-web');
for (const d of [site, profile]) rmSync(d, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(fileURLToPath(new URL('../docs', import.meta.url)), site, { recursive: true });
const PORT = 3998, DEBUG = 9338, KEY = 'twig_drop_1t_save_v4';
const BASE = live || `http://localhost:${PORT}/twig-1t/`;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let failed = 0;
const check = (name, ok, info = '') => { if (!ok) failed++; console.log(`${ok ? '통과' : '실패'} | ${name}${info !== '' ? ' | ' + info : ''}`); };

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
const makeServer = () => http.createServer((req, res) => {
  const p = req.url.split('?')[0].replace('/twig-1t/', '') || 'index.html';
  try { const b = readFileSync(join(site, p)); res.writeHead(200, { 'Content-Type': TYPES[extname(p)] || 'text/plain', 'Cache-Control': 'max-age=600' }); res.end(b); }
  catch { res.writeHead(404); res.end(); }
});
let server = null;
const serve = () => new Promise(r => { server = makeServer(); server.listen(PORT, r); });
const stop = () => new Promise(r => { server.closeAllConnections(); server.close(r); server = null; });
if (!live) await serve();

const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', `--remote-debugging-port=${DEBUG}`, `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--mute-audio', 'about:blank'], { stdio: 'ignore' });

async function open(url) {
  const t = await (await fetch(`http://127.0.0.1:${DEBUG}/json/new?${encodeURIComponent(url)}`, { method: 'PUT' })).json();
  const ws = new WebSocket(t.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const wait = new Map(); const page = { errors: [], requests: [] };
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id) { wait.get(d.id)?.(d); wait.delete(d.id); }
    if (d.method === 'Runtime.exceptionThrown') page.errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
    if (d.method === 'Network.requestWillBeSent') page.requests.push(d.params.request.url);
  };
  page.send = (method, params = {}) => new Promise(r => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  page.ev = async (expression) => {
    const r = await page.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description);
    return r.result.result.value;
  };
  page.key = async (code, key = code) => { for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, code, key, windowsVirtualKeyCode: { Space: 32, Escape: 27 }[code] || key.toUpperCase().charCodeAt(0) }); await sleep(80); };
  page.mouse = async (x, y, button = 'left') => { for (const type of ['mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, x, y, button, clickCount: 1 }); await sleep(80); };
  page.shot = async (name) => { await sleep(500); const r = await page.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(out, name + '.png'), Buffer.from(r.result.data, 'base64')); };
  page.go = async (u) => { await page.send('Page.navigate', { url: u }); await sleep(2500); };
  page.size = (width, height, mobile) => page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
  await page.send('Runtime.enable'); await page.send('Page.enable'); await page.send('Network.enable');
  return page;
}

try {
  for (let i = 0; i < 40; i++) { await sleep(500); try { await fetch(`http://127.0.0.1:${DEBUG}/json`); break; } catch {} }
  const p = await open('about:blank');
  await p.size(1366, 768, false);
  await p.go(BASE); await sleep(3000);

  // 처음 열기·설치 조건
  const outside = p.requests.filter(u => /^http/.test(u) && !u.startsWith(new URL(BASE).origin));
  check('다른 사이트에서 받아 오는 파일 없음', outside.length === 0, outside.slice(0, 3).join(' '));
  const inst = (await p.send('Page.getInstallabilityErrors')).result.installabilityErrors;
  check('앱 설치 조건을 모두 갖춤', inst.length === 0, JSON.stringify(inst));
  check('앱 정보(이름·아이콘)에 오류 없음', (await p.send('Page.getAppManifest')).result.errors.length === 0);
  check('검색에 나오지 않게 하는 표시', await p.ev(`document.querySelector('meta[name=robots]').content.includes('noindex')`));
  check('인터넷 없이 켤 준비가 됨', await p.ev(`!!navigator.serviceWorker.controller`));
  check('그림체 이름 짱구 유지', await p.ev(`document.querySelector('.theme-btn[data-theme=crayon]').textContent.includes('짱구')`));
  check('그림 글자 판별', JSON.stringify(await p.ev(`[em('🛝'), em('🌳'), drawEmoji('\\u{1FAFE}') === MISSING_EMOJI, drawEmoji('🛝') === MISSING_EMOJI]`)) === JSON.stringify(['🛝', '🌳', true, false]));

  // 키보드·마우스
  const d = () => p.ev('state.dropped');
  await p.key('Space', ' '); check('스페이스로 나무 치기', await d() === 1);
  await p.mouse(700, 350, 'right'); check('오른쪽 버튼으로는 치지 않음', await d() === 1);
  await p.mouse(700, 350); check('왼쪽 버튼으로 치기', await d() === 2);
  await p.key('KeyU', 'u'); check('U 로 업글 창 열기', await p.ev(`upgradeDrawer.classList.contains('open')`)); await p.shot('윈도우-업글');
  await p.key('Escape'); check('Esc 로 닫기', !(await p.ev(`upgradeDrawer.classList.contains('open')`)));
  await p.key('Digit2', '2'); check('2 로 상점', !(await p.ev(`document.getElementById('tab-shop').classList.contains('hidden')`)));
  await p.key('Space', ' '); check('상점에서는 스페이스로 치지 않음', await d() === 2); await p.shot('윈도우-상점');
  await p.key('Digit3', '3'); await p.shot('윈도우-내집');
  await p.key('Digit4', '4'); await p.ev(`openBuildModal(0)`); await p.key('Digit2', '2');
  check('창이 떠 있으면 숫자 키가 먹지 않음', !(await p.ev(`document.getElementById('tab-town').classList.contains('hidden')`))); await p.shot('윈도우-마을');
  await p.key('Escape'); check('Esc 로 건물 창 닫기', await p.ev(`document.getElementById('buildModal').classList.contains('hidden')`));
  await p.ev(`document.getElementById('townNameInput').focus()`); await p.key('Digit1', '1');
  check('마을 이름을 쓸 때는 단축키가 먹지 않음', !(await p.ev(`document.getElementById('tab-town').classList.contains('hidden')`)));
  await p.ev(`document.activeElement.blur()`); await p.key('Digit1', '1');

  // 인터넷 끊기 (실제 주소 시험은 크롬의 연결을 끊고, 로컬 시험은 서버를 끈다)
  await p.ev(`state.money=777;state.theme='crayon';saveState()`);
  if (live) await p.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 }); else await stop();
  await p.go('about:blank'); await p.go(BASE);
  check('인터넷이 끊겨도 켜지고 기록이 이어짐', await p.ev(`state.money`) === 777 && await p.ev('state.theme') === 'crayon');
  check('끊긴 채로 디자인 적용', await p.ev(`getComputedStyle(document.getElementById('groundBar')).position === 'relative'`));
  const fontsOk = await p.ev(`Promise.all(['16px Inter','16px Jua','400 16px Gaegu','700 16px Gaegu'].map(f=>document.fonts.load(f,'가힣A1').then(l=>l.length))).then(a=>a.join())`);
  check('끊긴 채로 글꼴 3종 적용', fontsOk.split(',').every(n => Number(n) >= 1), fontsOk);
  await p.shot('끊김-짱구');
  if (live) await p.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }); else await serve();

  // 새 판
  if (!live) {
    writeFileSync(join(site, 'index.html'), readFileSync(join(site, 'index.html'), 'utf8').replace('<title>', '<title>새판 '));
    const sw = readFileSync(join(site, 'sw.js'), 'utf8');
    writeFileSync(join(site, 'sw.js'), sw.replaceAll(sw.match(/PREFIX \+ '(\w+)'/)[1], 'newversion'));
    await p.go(BASE); await sleep(2500);
    check('새 판이 올라오면 알림 버튼이 뜸', !(await p.ev(`document.getElementById('updateBtn').classList.contains('hidden')`))); await p.shot('새판알림');
    await p.ev(`document.getElementById('updateBtn').click()`); await sleep(2500);
    check('누르면 새 판으로 바뀌고 기록은 그대로', (await p.ev('document.title')).startsWith('새판') && await p.ev('state.money') === 777);
    check('옛 판 파일은 정리됨', (await p.ev('caches.keys().then(k=>k.join())')) === 'twig-1t-newversion');
  }

  // 창 두 개
  const q = await open(BASE); await sleep(2500);
  await q.ev(`state.money=5000;saveState()`); await p.ev(`state.money=1;saveState()`);
  check('창을 둘 켜면 앞 창이 멈추고 기록을 덮지 않음', await p.ev('paused') && await p.ev(`JSON.parse(localStorage.getItem('${KEY}')).money`) === 5000);
  await p.send('Page.bringToFront'); await p.shot('창두개');
  await p.ev(`document.getElementById('resumeHereBtn').click()`); await sleep(2500);
  check('여기서 이어 하기: 최신 기록으로 이어짐', await p.ev('state.money') === 5000 && !(await p.ev('paused')));

  // 화면 크기
  await p.ev(`applyTheme('stickman')`);
  for (const [n, w, h, m] of [['큰화면', 1920, 1080, false], ['노트북', 1366, 768, false], ['작은폰', 320, 568, true], ['폰', 390, 844, true], ['폰가로', 844, 390, true]]) { await p.size(w, h, m); await p.shot('크기-' + n); }
  await p.size(390, 844, true);
  const safe = await p.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 59, bottom: 34, left: 0, right: 0 } });
  if (!safe.error) { await p.shot('아이폰-여백'); check('노치 자리를 비움', await p.ev(`document.getElementById('fixedMoneyBadge').getBoundingClientRect().top`) >= 71); }

  // 기기별 설치 안내
  const UAS = {
    아이폰: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
    안드로이드: 'Mozilla/5.0 (Linux; Android 15; SM-S921N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36',
    카톡: 'Mozilla/5.0 (Linux; Android 15; SM-S921N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36 KAKAOTALK 25.1'
  };
  for (const [n, userAgent] of Object.entries(UAS)) {
    await p.send('Emulation.setUserAgentOverride', { userAgent }); await p.go(BASE);
    await p.ev(`installPrompt=null;document.getElementById('installBtn').click()`);
    check(`설치 안내: ${n}`, !(await p.ev(`document.getElementById('installModal').classList.contains('hidden')`)), await p.ev(`document.getElementById('installSteps').textContent.slice(0,60)`));
    await p.shot('설치안내-' + n);
  }
  check('화면 오류 없음', p.errors.length + q.errors.length === 0, [...p.errors, ...q.errors].slice(0, 3).join(' / '));
} catch (e) { failed++; console.log('중단 | ' + (e.stack || e)); }
finally { chrome.kill(); if (server) await stop(); }
console.log(failed ? `실패 ${failed}건` : '모두 통과');
process.exit(failed ? 1 : 0);
