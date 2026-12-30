// 인터넷이 끊겨도 게임이 켜지게 파일을 기기에 담아 둔다. build.mjs 가 판 번호와 파일 목록을 채운다.
const PREFIX = 'twig-1t-';
const CACHE = PREFIX + '__VERSION__';
const FILES = __FILES__;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // 주소 뒤에 판 번호를 붙여, 중간에 남아 있던 옛 파일이 새 판에 섞이지 않게 한다
    await Promise.all(FILES.map(async (file) => {
      const res = await fetch(`${file}?v=__VERSION__`, { cache: 'reload' });
      if (!res.ok) throw new Error(`${file} ${res.status}`);
      await cache.put(file, res);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    // 같은 주소(github.io)의 다른 앱이 담아 둔 것은 건드리지 않는다
    for (const key of await caches.keys()) if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(request.mode === 'navigate' ? './' : request, { ignoreSearch: true });
    return hit || fetch(request);
  })());
});
