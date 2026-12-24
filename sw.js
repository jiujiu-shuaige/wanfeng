/* 晚风仍在 · Service Worker（只缓存静态资源，加速回访）
   注意：以后修改了 app.js / style.css / pet.js / pet 图片后，把下面的 CACHE_VERSION 加 1（例如 v1 -> v2），
   访客浏览器会自动安装新 SW 并清掉旧缓存；HTML 和 /api/ 接口一律不缓存，避免旧内容/隐私问题。 */
const CACHE_VERSION = 'v1';
const CACHE_NAME = 'wanfeng-static-' + CACHE_VERSION;
const PRECACHE = ['/app.js', '/style.css', '/pet.js', '/share-cover.png', '/pet/sit.webp', '/pet/lid.webp'];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return Promise.all(PRECACHE.map(function (u) {
        return fetch(u, { cache: 'reload' }).then(function (res) {
          if (res && res.ok) return cache.put(u, res);
        }).catch(function () {});
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k.indexOf('wanfeng-static-') === 0 && k !== CACHE_NAME; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  const req = e.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return;
  const p = url.pathname;
  // 动态接口、HTML、后台等一律交给网络，不缓存
  if (p === '/api' || p.indexOf('/api/') === 0) return;
  const isStatic = (p === '/app.js' || p === '/style.css' || p === '/pet.js' || p === '/share-cover.png' || p.indexOf('/pet/') === 0);
  if (!isStatic) return;

  e.respondWith((async function () {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(req, { ignoreSearch: true });
    if (cached) {
      // 缓存优先 + 后台悄悄更新（stale-while-revalidate）：回访秒开，下次打开就是最新
      e.waitUntil(fetch(req).then(function (res) {
        if (res && res.ok) return cache.put(req, res.clone());
      }).catch(function () {}));
      return cached;
    }
    try {
      const res = await fetch(req);
      if (res && res.ok) cache.put(req, res.clone());
      return res;
    } catch (err) {
      return Response.error();
    }
  })());
});
