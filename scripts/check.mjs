// 실제 크롬(보이지 않는 창, 임시 기록 폴더)으로 게임을 켜서 확인한다.
// 쓰는 법: node check.mjs <결과를 담을 폴더>
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const out = process.argv[2];
if (!out) { console.error('결과 폴더를 적어 주세요'); process.exit(1); }
mkdirSync(out, { recursive: true });
const PORT = 3999, DEBUG = 9339;
const URL_ = `http://localhost:${PORT}/`;
const KEY = 'twig_drop_1t_save_v4';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

const server = spawn(process.execPath, [fileURLToPath(new URL('../server.mjs', import.meta.url)), String(PORT)], { stdio: 'inherit' });
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [
  '--headless=new', `--remote-debugging-port=${DEBUG}`, `--user-data-dir=${join(out, 'chrome-profile')}`,
  '--no-first-run', '--no-default-browser-check', '--mute-audio', '--window-size=390,844', 'about:blank'
], { stdio: 'ignore' });

let failed = 0;
const check = (name, ok, info = '') => { if (!ok) failed++; console.log(`${ok ? '통과' : '실패'} | ${name}${info !== '' ? ' | ' + info : ''}`); };

try {
  let target;
  for (let i = 0; i < 40 && !target; i++) {
    await sleep(500);
    try { target = (await (await fetch(`http://127.0.0.1:${DEBUG}/json`)).json()).find(t => t.type === 'page'); } catch {}
  }
  if (!target) throw new Error('크롬이 켜지지 않음');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const wait = new Map(); const errors = [];
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id) { wait.get(d.id)?.(d); wait.delete(d.id); }
    if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text);
  };
  const send = (method, params = {}) => new Promise(r => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description);
    return r.result.result.value;
  };
  const click = async (sel) => {
    // 움직이는 창이 멈추기를 기다리고, 아래 메뉴에 가리지 않게 가운데로 옮긴 뒤 누른다
    await sleep(350);
    const p = await ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(e.closest('.page-tab-scroll, #buildModal'))e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();const x=r.x+r.width/2,y=r.y+r.height/2;const h=document.elementFromPoint(x,y);return{x,y,hit:e.contains(h)?'':(h?(h.id||h.className||h.tagName):'화면 밖')}})()`);
    if (p.hit) console.log(`  (가림) ${sel} 자리에서 눌린 것: ${typeof p.hit === 'string' ? p.hit : 'svg'}`);
    delete p.hit;
    for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, ...p, button: 'left', clickCount: 1 });
    await sleep(60);
  };
  const shot = async (name) => { await sleep(500); const r = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(out, name + '.png'), Buffer.from(r.result.data, 'base64')); };
  const visible = (sel) => ev(`document.querySelector('${sel}').offsetParent!==null || getComputedStyle(document.querySelector('${sel}')).display!=='none'`);
  // 저장 기록을 바꿔 다시 켠다: 떠날 때 저장이 덮어쓰지 않게 빈 화면(404)에서 넣는다
  const boot = async (save) => {
    await send('Page.navigate', { url: URL_ + 'blank' }); await sleep(400);
    await ev(save ? `localStorage.setItem('${KEY}', ${JSON.stringify(JSON.stringify(save))})` : `localStorage.removeItem('${KEY}')`);
    await send('Page.navigate', { url: URL_ }); await sleep(2500);
  };

  await send('Runtime.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });

  // 처음 시작
  await boot(null);
  check('화면 디자인이 적용됨', await ev(`getComputedStyle(document.getElementById('groundBar')).position === 'relative'`));

  // 1. 버튼을 눌러도 나무가 안 쳐짐
  for (const s of ['#toggleUpgradeBtn', '#closeUpgradeBtn', '#soundToggleBtn', '#soundToggleBtn', '#resetBtn', '#cancelResetBtn', '.theme-btn[data-theme=comic]', '.theme-btn[data-theme=stickman]']) await click(s);
  check('1. 업글·소리·초기화·그림체 버튼을 눌러도 가지 0개', (await ev('state.dropped')) === 0);
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 195, y: 450, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 195, y: 450, button: 'left', clickCount: 1 });
  check('1. 나무를 누르면 쳐짐', (await ev('state.dropped')) === 1);

  // 4. 속도 표시
  await click('#toggleUpgradeBtn'); await shot('업글창');
  check('4. 속도 표시', await ev(`document.getElementById('buySpeedBtn').textContent.includes('+0.5회/초')`));
  check('4. 레벨마다 0.5회', await ev(`(()=>{const o=state.speedLv;state.speedLv=3;const r=getAutoSpeedPerSec();state.speedLv=o;return r})()`) === 1.5);
  await click('#closeUpgradeBtn');

  // 5. 크리스마스 트리
  check('5. 트리 x1.5, 힘 1·2·3·10일 때', JSON.stringify(await ev(`(()=>{state.equippedSkin='xmas';const r=[1,2,3,10].map(l=>{state.powerLv=l;return getPowerPerKick()});state.powerLv=1;state.equippedSkin='default';return r})()`)) === '[2,3,5,30]');

  // 옛 기록 이어짐 (lastSeen 없는 기록)
  const old = { dropped: 12345, money: 0, powerLv: 7, speedLv: 0, valueLv: 3, soundOn: false, theme: 'crayon', ownedSkins: ['default', 'xmas'], equippedSkin: 'xmas', ownedFurniture: ['lamp', 'sofa'], placedFurniture: ['lamp', 'sofa'], townName: '시험 마을',
    townTiles: Array.from({ length: 9 }, (_, i) => ({ unlocked: i === 0, building: i === 0 ? 'school' : null })) };
  await boot(old);
  const st = await ev('state');
  check('옛 기록이 이어짐', st.dropped === 12345 && st.powerLv === 7 && st.valueLv === 3 && st.townName === '시험 마을' && st.equippedSkin === 'xmas' && st.theme === 'crayon' && st.townTiles[0].building === 'school');
  check('옛 기록에는 꺼 둔 수익 창이 뜨지 않음', !(await visible('#offlineModal')));

  // 2. 창을 열어 둔 채 돈이 모이면 버튼이 켜짐
  const btn = (s) => ev(`document.querySelector("${s}").disabled`);
  await boot({ ...old, townTiles: old.townTiles.map(t => ({ ...t, building: null })) });
  const cases = [['shop', "[onclick*=\\\"'palm'\\\"]", 50000], ['house', "[onclick*=\\\"'brickhouse'\\\"]", 50000], ['house', '#upgradeHouseSizeBtn', 5000]];
  for (const [tab, sel, price] of cases) {
    await ev(`state.money=0;updateUI()`); await click(`[data-tab=${tab}]`);
    const before = await btn(sel); await ev(`state.money=${price};updateUI()`); const after = await btn(sel);
    check(`2. ${tab} 버튼이 바로 켜짐 (${price}원)`, before === true && after === false);
    await ev(`state.money=0;updateUI()`); check(`2. ${tab} 돈이 모자라면 다시 꺼짐`, await btn(sel));
  }
  await ev(`state.money=0;updateUI()`); await click('[data-tab=town]'); await click('#townGrid button');
  const cafe = "[onclick*=\\\"constructBuilding('cafe')\\\"]";
  const b0 = await btn(cafe); await ev(`state.money=20000;updateUI()`);
  check('2. 건물 선택 창 버튼이 바로 켜짐', b0 && !(await btn(cafe)));

  // 3. 건물 바꾸기 확인
  await click(`[onclick*="constructBuilding('cafe')"]`);
  check('3. 빈 땅에는 묻지 않고 지음', (await ev('state.townTiles[0].building')) === 'cafe' && !(await visible('#replaceModal')));
  await ev(`state.money=30000;updateUI()`); await click('#townGrid button');
  await click(`[onclick*="constructBuilding('store')"]`);
  check('3. 바꿀 때 확인 창이 뜨고 아직 안 바뀜', (await visible('#replaceModal')) && (await ev('state.townTiles[0].building')) === 'cafe', await ev(`document.getElementById('replacePaidText').textContent`));
  await shot('건물바꾸기');
  await click('#cancelReplaceBtn'); check('3. 취소하면 그대로', (await ev('state.townTiles[0].building')) === 'cafe' && (await ev('state.money')) >= 30000);
  await click(`[onclick*="constructBuilding('store')"]`); await click('#confirmReplaceBtn');
  check('3. 바꾸기를 누르면 바뀜', (await ev('state.townTiles[0].building')) === 'store');

  // 6. 밀린 자동 발차기: 8시간 밀림 × 초당 4,999.5회
  const r6 = await ev(`(()=>{state.speedLv=9999;state.powerLv=1;state.equippedSkin='default';state.valueLv=0;const d0=state.dropped;lastFrameTime=performance.now()-8*3600*1000;const t=performance.now();const raf=window.requestAnimationFrame;window.requestAnimationFrame=()=>0;gameLoop(performance.now());window.requestAnimationFrame=raf;const ms=performance.now()-t;state.speedLv=0;return{ms,n:state.dropped-d0}})()`);
  check('6. 8시간 밀린 발차기를 멈춤 없이 처리', r6.ms < 100 && Math.abs(r6.n - 143985600) < 5000, `${r6.ms.toFixed(1)}ms, ${r6.n}회`);

  // 7. 스탠드 그림
  await click('[data-tab=shop]'); await click('.sub-tab-btn[data-sub=furniture]'); await ev(`document.querySelector('#shopFurnitureContainer svg').scrollIntoView({block:'center'})`); await shot('상점가구');
  await click('[data-tab=house]'); await ev(`document.getElementById('roomGrid').scrollIntoView({block:'center'})`); await shot('내방');
  check('7. 스탠드가 그림으로 나옴(상점)', await ev(`!!document.querySelector('#shopFurnitureContainer svg')`));

  // 꺼 둔 동안의 수익
  const rich = { ...old, theme: 'stickman', equippedSkin: 'default', powerLv: 1, valueLv: 0, speedLv: 4, dropped: 100 };
  await boot({ ...rich, lastSeen: Date.now() - 3600e3 });
  let o = await ev(`({d:state.dropped,m:state.money,t:document.getElementById('offlineTimeText').textContent})`);
  // 1시간: 발차기 2회/초×3600×0.5=3600, 학교 50×3600×0.5=90000 → 93600 (켠 뒤 몇 초치 추가)
  check('꺼 둔 1시간: 절반이 쌓임', (await visible('#offlineModal')) && Math.abs(o.d - 3700) < 30 && Math.abs(o.m - 93600) < 600, JSON.stringify(o));
  await shot('꺼둔수익');
  await boot({ ...rich, lastSeen: Date.now() - 48 * 3600e3 });
  o = await ev(`({d:state.dropped,t:document.getElementById('offlineTimeText').textContent})`);
  check('꺼 둔 48시간: 8시간치까지만', Math.abs(o.d - 28900) < 30, JSON.stringify(o));
  await send('Page.navigate', { url: URL_ }); await sleep(1500);
  check('바로 다시 켜면 또 주지 않음', !(await visible('#offlineModal')) && (await ev('state.dropped')) < 28960);

  // 다음 땅 진행 표시
  await boot({ ...rich, speedLv: 0, dropped: 1e12 - 1, victoryShown: false });
  await click('[data-tab=town]'); await ev(`performKick(null,null,true)`);
  check('1조 달성: 축하 창 + 2번째 땅', (await visible('#victoryModal')) && (await ev('state.townTiles.filter(t=>t.unlocked).length')) === 2);
  await click('#closeVictoryBtn'); await ev(`state.dropped=1.25e12;checkMilestones();updateUI()`);
  check('1.25조: 다음 땅 25%', await ev(`document.getElementById('landProgressText').textContent`) === '다음 땅까지 7500억개 남음 (25.0%)', await ev(`document.getElementById('remainingLabel').textContent+document.getElementById('remainingText').textContent`));
  await shot('마을진행');
  await ev(`state.dropped=5e13;checkMilestones();updateUI()`);
  check('땅 9칸 모두 열림', (await ev('state.townTiles.filter(t=>t.unlocked).length')) === 9 && await ev(`document.getElementById('landProgressText').textContent.includes('모두')`));

  // 새 물건: 정말 살 수 있는지, 그림이 바뀌는지
  await ev(`state.money=1e27;updateUI()`);
  await click('[data-tab=shop]'); await click('.sub-tab-btn[data-sub=skins]');
  for (const [s, mult] of [['crystal', 8], ['rainbow', 12], ['space', 20], ['world', 50]]) {
    await click('[data-tab=shop]'); await click(`[onclick*="handleSkinAction('${s}')"]`);
    check(`새 스킨 ${s}: 힘 x${mult}`, (await ev('state.equippedSkin')) === s && (await ev('getPowerPerKick()')) === mult);
    if (s === 'world') await shot('상점스킨');
    await click('[data-tab=tree]'); await shot('나무-' + s);
  }
  await click('[data-tab=town]');
  let n = 1;
  for (const b of ['amusement', 'airport', 'spacebase', 'cloudcity', 'galaxy']) {
    await click(`[onclick="openBuildModal(${n})"]`); if (b === 'galaxy') await shot('건물고르기');
    await click(`[onclick*="constructBuilding('${b}')"]`);
    check(`새 건물 ${b}`, (await ev(`state.townTiles[${n}].building`)) === b); n++;
  }
  await shot('마을');
  await sleep(300);
  check('화면 오류 없음', errors.length === 0, errors.slice(0, 3).join(' / '));
  ws.close();
} catch (e) { failed++; console.log('중단 | ' + (e.stack || e)); }
finally { chrome.kill(); server.kill(); }
console.log(failed ? `실패 ${failed}건` : '모두 통과');
process.exit(failed ? 1 : 0);
