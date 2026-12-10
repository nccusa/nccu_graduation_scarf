// 幹部「用 Google 登入」（2026-12-10 會長決定先在領巾預購後台試用）
// 做法：Google 提供的登入按鈕拿到身分證明，再交給 Supabase（signInWithIdToken）換成登入狀態，
// 和原本用 Email＋密碼登入得到的是同一個帳號、同一套權限。
// 只有已經有幹部帳號的人能用：這個 Supabase 專案關閉了自行註冊，同一個信箱的 Google 帳號會自動接到原本的帳號；
// 信箱不一樣（例如註冊時用 Gmail、按鈕選了學校帳號）會被擋下來，原本的 Email＋密碼照常可用。
// 開關在 config.js 的 googleLogin：
//   clientId 沒填 → 完全不顯示按鈕；
//   pilot: true → 只有在網址後面加過 ?google=1 的那台裝置看得到（加 ?google=0 關掉），測好後改成 false 就全部顯示。
// Google 的用戶端編號本來就會出現在網頁上，不是密碼；用戶端密鑰只放在 Supabase 後台，不放這裡。
(function () {
  const GS = (window.GS = window.GS || {});
  const C = window.GS_CONFIG || {};
  const G = C.googleLogin || {};
  const PILOT_KEY = 'nccusa-google-login-pilot';
  let loading = null;

  function enabled() {
    if (!G.clientId) return false;
    if (!G.pilot) return true;
    try {
      const q = new URLSearchParams(location.search).get('google');
      if (q === '1') localStorage.setItem(PILOT_KEY, '1');
      if (q === '0') localStorage.removeItem(PILOT_KEY);
      return localStorage.getItem(PILOT_KEY) === '1';
    } catch (_) { return false; }
  }

  // Google 登入在這些地方用不了：LINE／IG／FB 內建的瀏覽器、iPhone 加到主畫面的 App
  function blockedReason() {
    const ua = navigator.userAgent || '';
    if (/\bLine\/|Instagram|FBAN|FBAV|FB_IAB/i.test(ua)) return '在 LINE 或 IG 裡打開的網頁沒辦法用 Google 登入，請改用 Safari 或 Chrome 打開，或用下面的 Email 和密碼登入。';
    if (window.navigator.standalone === true) return 'iPhone 主畫面的 App 裡沒辦法用 Google 登入，請用下面的 Email 和密碼，或改用 Safari 打開。';
    return '';
  }

  function style() {
    if (document.getElementById('g-login-css')) return;
    const s = document.createElement('style');
    s.id = 'g-login-css';
    s.textContent = '.g-login[hidden],.g-or[hidden],.g-note[hidden],.g-login .g-note[hidden]{display:none!important}'
      + '.g-login{display:flex;justify-content:center;min-height:44px;margin:0 0 6px}'
      + '.g-login .g-note{font-size:13px;line-height:1.6;opacity:.75;margin:0;text-align:left}'
      + '.g-or{display:flex;align-items:center;gap:10px;font-size:13px;opacity:.7;margin:10px 0 14px}'
      + '.g-or::before,.g-or::after{content:"";flex:1;height:1px;background:currentColor;opacity:.3}';
    document.head.appendChild(s);
  }

  function loadScript() {
    if (window.google && google.accounts && google.accounts.id) return Promise.resolve();
    if (!loading) loading = new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.onload = () => ok();
      s.onerror = () => { loading = null; no(new Error('load')); };
      document.head.appendChild(s);
    });
    return loading;
  }

  // 每次登入用一個新的隨機值（nonce），防止別人拿舊的身分證明重送
  async function makeNonce() {
    const raw = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(24))));
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
    const hashed = Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
    return { raw, hashed };
  }

  function friendly(err) {
    const m = String((err && err.message) || err || '');
    if (/signups? not allowed|not allowed for this instance/i.test(m)) return '這個 Google 帳號還沒有幹部帳號。請選你在報帳系統註冊時用的那個信箱，或用下面的 Email 和密碼登入。';
    if (/banned/i.test(m)) return '這個帳號已經停用，有問題請找會長或財務部。';
    if (/nonce|audience|aud/i.test(m)) return 'Google 登入驗證沒有通過，請重新整理頁面再試一次。';
    if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return '連不上網路，請確認網路後再試一次。';
    return 'Google 登入失敗：' + m;
  }

  // box：放按鈕的容器；or：「或用 Email 登入」分隔線（可省略）；sb：Supabase client
  // onDone(session)：登入成功；onError(訊息)：顯示錯誤。回傳 true 代表按鈕有出現。
  async function mount(box, or, sb, onDone, onError) {
    if (!box) return false;
    box.hidden = true; if (or) or.hidden = true;
    if (!enabled() || !sb || !(sb.auth && sb.auth.signInWithIdToken)) return false;
    style();
    const why = blockedReason();
    if (why) { box.innerHTML = `<p class="g-note">${why}</p>`; box.hidden = false; if (or) or.hidden = false; return false; }
    try { await loadScript(); } catch (_) { return false; }   // 載不到 Google（被擋或沒網路）就只留 Email 登入
    if (!box.isConnected) return false;
    const n = await makeNonce();
    google.accounts.id.initialize({
      client_id: G.clientId,
      nonce: n.hashed,
      ux_mode: 'popup',
      auto_select: false,
      callback: async (resp) => {
        try {
          const { data, error } = await sb.auth.signInWithIdToken({ provider: 'google', token: resp.credential, nonce: n.raw });
          if (error) throw error;
          onDone(data.session);
        } catch (err) {
          onError(friendly(err));
          mount(box, or, sb, onDone, onError);   // 換一個新的 nonce，讓他可以再按一次
        }
      },
    });
    box.innerHTML = '';
    box.hidden = false; if (or) or.hidden = false;
    const w = Math.max(200, Math.min(400, Math.floor(box.getBoundingClientRect().width) || 320));
    google.accounts.id.renderButton(box, { type: 'standard', theme: 'outline', size: 'large', text: 'signin_with', shape: 'pill', logo_alignment: 'center', width: w, locale: 'zh-TW' });
    return true;
  }

  GS.googleLogin = { enabled, mount };
})();
