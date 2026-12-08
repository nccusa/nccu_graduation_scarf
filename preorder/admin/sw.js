// 畢業領巾預購後台和掃描器（scan.html）：Service Worker（12/8 會長：後台要能像 App 一樣加到主畫面）
// 和聖誕露天電影院一樣：網頁檔一律先抓最新版（網路優先），斷線時才用快取；Supabase 的資料請求完全不經過這裡。
const CACHE = 'gs-admin-20261208z6';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icons/admin-192.png', './scan.html', './scan.webmanifest', './icons/scan-192.png'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).catch(() => {}));
  self.skipWaiting();
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('gs-admin-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;                       // Supabase、Turnstile 等外部請求不經過這裡
  if (url.pathname.includes('/assets/sql/') || url.pathname.includes('/vendor/pglite/')) return;  // 測試環境的資料庫檔案很大，不快取
  // 頁面請求（navigate）用網址重抓：有些瀏覽器不讓帶著設定複製 navigate 請求
  e.respondWith(fetch(req.mode === 'navigate' ? req.url : req, { cache: 'no-cache' }).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || (req.mode === 'navigate' ? caches.match(url.pathname.endsWith('/scan.html') ? './scan.html' : './index.html') : null)).then((r) => r || Response.error())));
});
