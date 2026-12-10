// 和報帳系統、幹部入口（nccusa.tw/admin）共用登入狀態（2026-12-10 起）
// 三個系統用同一個 Supabase 專案，登入狀態存在同一個位置：在任何一邊登入，點到另一邊不用再登入；
// 在任何一邊登出，三邊一起登出。
// 存放位置和規則要跟報帳系統 assets/app.js、幹部入口 admin/admin.js 一模一樣，改了要三邊一起改：
//   AUTH_KEY    = 'nccusa-reimbursement-auth'（登入狀態存放的名字）
//   PUBLIC_FLAG = 'rb-public-computer'（登入時勾了「公用電腦」：只存在這個分頁，關掉瀏覽器就登出）
(function () {
  'use strict';
  const AUTH_KEY = 'nccusa-reimbursement-auth';
  const PUBLIC_FLAG = 'rb-public-computer';
  const storage = {
    getItem(k) { try { return sessionStorage.getItem(k) ?? localStorage.getItem(k); } catch (_) { return null; } },
    setItem(k, v) {
      try {
        if (sessionStorage.getItem(PUBLIC_FLAG) === '1') { sessionStorage.setItem(k, v); localStorage.removeItem(k); }
        else localStorage.setItem(k, v);
      } catch (_) { /* 瀏覽器不給存就算了 */ }
    },
    removeItem(k) { try { sessionStorage.removeItem(k); localStorage.removeItem(k); } catch (_) { /* ignore */ } },
  };
  window.GS = window.GS || {};
  // 給 supabase.createClient 的 auth 設定
  window.GS.sharedAuth = { persistSession: true, autoRefreshToken: true, storageKey: AUTH_KEY, storage };
})();
