// 畢業領巾預購頁（前台）：Service Worker（12/8 22:11 會長：前台也要可以加到手機主畫面）
// 和後台一樣網路優先：網頁檔一律先抓最新版，斷線時才用快取；只快取頁面、樣式、程式、字型和圖示，開場圖片和商品圖交給瀏覽器自己的快取。
// 後台和掃描器（admin/）有自己的 Service Worker，這裡不管；Supabase、Turnstile 等外部請求也不經過這裡。
const CACHE = 'gs-front-20261208z6';
const SHELL = ['./', './index.html', './order.html', './manifest.webmanifest', './icons/app-192.png'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {}));
  self.skipWaiting();
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('gs-front-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  const p = url.pathname;
  if (p.includes('/admin/') || p.includes('/assets/sql/') || p.includes('/vendor/pglite/')) return;
  const shell = req.mode === 'navigate' || /\.(html|css|js|woff2|webmanifest)$/.test(p) || p.includes('/icons/');
  if (!shell) return;   // 圖片：瀏覽器自己快取
  // 頁面請求（navigate）用網址重抓：有些瀏覽器不讓帶著設定複製 navigate 請求
  e.respondWith(fetch(req.mode === 'navigate' ? req.url : req, { cache: 'no-cache' }).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || (req.mode === 'navigate' ? caches.match(p.endsWith('order.html') ? './order.html' : './index.html') : null)).then((r) => r || Response.error())));
});
