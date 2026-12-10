// 畢業領巾預購・後台（M3 對帳＋M4 後台）
// 會長要求「後台自由度要夠大」：開賣設定、頁面文字和圖片、收款和領取、訂單和對帳都在這裡改。
// 所有動作都呼叫資料庫的 gs_admin_* 函式；權限、原因、紀錄由資料庫把關，這裡只負責畫面。
// 正式環境用報帳系統的幹部帳號登入（同一個 Supabase 專案）；測試環境用「測試管理員」。
(function () {
  const C = window.GS_CONFIG, GS = window.GS, $ = GS.$, $$ = GS.$$, e = GS.esc;
  const call = (fn, args) => GS.api.staff(fn, args);
  const A = { role: null, name: '', view: 'home', ov: null, settings: null, of: { q: '', status: [], delivery: '', member: 'any', offset: 0 } };
  const ROLE = { admin: '管理員', finance: '財務', scanner: '掃碼' };
  const STATUS = { pending: '待付款', reported: '已回報', paid: '已付款', picked_up: '已領取', shipped: '已寄出', returned: '寄送退回', cancelled: '已取消', refunded: '已退款' };
  const NEXT = {
    pending: ['cancelled'], reported: ['pending', 'cancelled'],
    paid: ['picked_up', 'shipped', 'refunded', 'pending'], picked_up: ['paid', 'refunded'],
    shipped: ['returned', 'paid', 'refunded'], returned: ['shipped', 'picked_up', 'refunded'], cancelled: [], refunded: [],
  };
  const MCHK = { none: '', matched: '會費優惠價', manual: '會費優惠價（人工）', not_found: '會費名單比對不到', used: '學號額度已用', ship: '寄送不適用會費優惠價（12/8 以前）', unverified: '沒過人機驗證，沒比對', limited: '比對次數超過上限，沒比對', transferred: '額度已轉給本人' };
  const FLAG = { members5: '填 5 位以上繳會費同學', fail_half: '會費名單比對失敗超過一半', src_burst: '同一來源比對很多次', unpaid_report: '回報後查不到款項' };
  const METHOD = { memo: '對帳：備註有訂單編號', last5: '對帳：末五碼和金額', manual: '人工入帳', cash: '現金', test: '測試模擬付款', gift: '贈送' };
  const NAV = [
    ['home', '總覽', ['admin', 'finance', 'scanner']],
    ['orders', '訂單', ['admin', 'finance', 'scanner']],
    ['pickup', '領取', ['admin', 'finance', 'scanner']],
    ['recon', '對帳', ['admin', 'finance']],
    ['cash', '現金', ['admin', 'finance']],
    ['ship', '寄送', ['admin', 'finance']],
    ['cancel', '待取消', ['admin', 'finance']],
    ['quota', '會費優惠額度', ['admin', 'finance']],
    '-',
    ['mail', '寄信', ['admin']],
    ['sales', '開賣設定', ['admin']],
    ['content', '頁面內容', ['admin']],
    ['money', '收款和領取', ['admin']],
    ['staff', '幹部', ['admin']],
    ['log', '紀錄', ['admin']],
  ];
  let sb = null;

  // ---------- 小工具 ----------
  const pill = (s, label) => `<span class="st ${e(s)}">${e(label || STATUS[s] || s)}</span>`;
  const money = GS.money;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2600); }
  async function busy(btn, fn) {
    if (btn) btn.classList.add('busy');
    try { return await fn(); } catch (err) { GS.say(String(err.message || err)); return undefined; } finally { if (btn) btn.classList.remove('busy'); }
  }
  // 人工變更都要寫原因（資料庫會擋沒寫的）
  function askReason(title, def, extra) {
    return new Promise((res) => {
      const d = document.createElement('dialog');
      d.className = 'ask';
      d.innerHTML = `<form method="dialog"><p style="font-size:17px;line-height:1.6;font-weight:700">${e(title)}</p>${extra || ''}
<label class="f" style="display:block;margin-top:12px"><span class="lab">原因（會記在操作紀錄）</span><textarea class="input" name="r" rows="2" maxlength="300" required>${e(def || '')}</textarea></label>
<div class="row"><button type="button" class="btn btn-ghost" data-r="0">取消</button><button class="btn btn-primary" data-r="1">確定</button></div></form>`;
      document.body.appendChild(d);
      const f = d.querySelector('form');
      d.querySelector('[data-r="0"]').addEventListener('click', () => { d.close(); d.remove(); res(null); });
      f.addEventListener('submit', (ev) => {
        ev.preventDefault();
        const r = f.r.value.trim();
        if (r.length < 2) { f.r.focus(); return; }
        const out = { reason: r };
        $$('[data-x]', d).forEach((x) => { out[x.dataset.x] = x.type === 'checkbox' ? x.checked : x.value; });
        d.close(); d.remove(); res(out);
      });
      d.addEventListener('cancel', () => { d.remove(); res(null); });
      d.showModal();
      setTimeout(() => { const t = d.querySelector('textarea'); t.focus(); t.select(); }, 30);
    });
  }
  // datetime-local（台北時間）⇄ ISO
  const pad = (n) => String(n).padStart(2, '0');
  function toLocal(iso) {
    if (!iso) return '';
    const d = new Date(new Date(iso).getTime() + 8 * 36e5);
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
  }
  const fromLocal = (v) => (v ? v + ':00+08:00' : '');
  function csv(name, head, rows) {
    const cell = (x) => { const s = x == null ? '' : String(x); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const text = '﻿' + [head, ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
    a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  const can = (...roles) => roles.includes(A.role);
  const val = (id) => { const x = document.getElementById(id); return x ? (x.type === 'checkbox' ? x.checked : x.value) : undefined; };
  const field = (id, label, input, hint) => `<div class="f"><label for="${id}">${label}</label>${input}${hint ? `<span class="hint">${hint}</span>` : ''}</div>`;
  const inp = (id, v, attrs) => `<input class="input" id="${id}" value="${e(v == null ? '' : v)}" ${attrs || ''}>`;
  const area = (id, v, attrs) => `<textarea class="input" id="${id}" ${attrs || ''}>${e(v == null ? '' : v)}</textarea>`;
  const sw = (id, on, title, desc) => `<label class="switch"><input type="checkbox" id="${id}"${on ? ' checked' : ''}><span><b>${title}</b>${desc ? `<span>${desc}</span>` : ''}</span></label>`;
  const page = (title, sub, acts) => `<div class="ph"><div><h1 class="h2">${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div>${acts ? `<div class="acts">${acts}</div>` : ''}</div>`;

  // ---------- 登入 ----------
  function showLogin(msg) {
    $('#shell').hidden = true; $('#login').hidden = false;
    const b = $('#login-body');
    if (GS.api.isTest) {
      b.innerHTML = `<p class="small muted" style="margin-bottom:16px">這是測試環境：資料只存在這台裝置。正式環境用報帳系統的幹部帳號登入。</p><button type="button" class="btn btn-primary" id="lg-test" style="width:100%">以測試管理員進入</button>`;
      $('#lg-test').addEventListener('click', () => enter());
      return;
    }
    // 「用 Google 登入」（試用中，開關在 config.js 的 googleLogin；沒開就完全不出現）（12/10 另一個對話加的，照搬）
    b.innerHTML = `<div class="g-login" id="lg-google" hidden></div><div class="g-or" id="lg-or" hidden>或用 Email 和密碼登入</div>
<form id="lg">${field('lg-email', 'Email', '<input class="input" id="lg-email" type="email" autocomplete="username" required>')}
${field('lg-pw', '密碼', '<input class="input" id="lg-pw" type="password" autocomplete="current-password" required>', '和財務部報帳系統同一組帳號密碼；忘記密碼請到報帳系統重設。')}
<button class="btn btn-primary" style="width:100%;margin-top:6px">登入</button><p class="err" id="lg-err" role="alert">${e(msg || '')}</p></form>`;
    $('#lg').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      $('#lg-err').textContent = '';
      const { data, error } = await sb.auth.signInWithPassword({ email: $('#lg-email').value.trim(), password: $('#lg-pw').value });
      if (error) { $('#lg-err').textContent = /Invalid login/i.test(error.message) ? 'Email 或密碼不對' : '登入失敗：' + error.message; return; }
      GS.api.setToken(data.session.access_token);
      enter();
    });
    if (GS.googleLogin) GS.googleLogin.mount($('#lg-google'), $('#lg-or'), sb, (s) => { GS.api.setToken(s.access_token); enter(); }, (m) => { $('#lg-err').textContent = m; });
  }
  async function enter() {
    let me;
    try { me = await call('gs_admin_whoami'); } catch (err) { showLogin(err.message); return; }
    if (!me || !me.role) {
      $('#login').hidden = false; $('#shell').hidden = true;
      $('#login-body').innerHTML = `<p>這個帳號還沒有預購後台的權限。</p><p class="small muted" style="margin-top:8px">請會長（或其他管理員）在後台「幹部」把你加進來。</p><button type="button" class="btn btn-ghost" id="lg-out" style="width:100%;margin-top:18px">換一個帳號</button>`;
      $('#lg-out').addEventListener('click', logout);
      return;
    }
    A.role = me.role; A.name = me.display_name || '';
    $('#login').hidden = true; $('#shell').hidden = false;
    $('#who').textContent = `${A.name || '工作人員'}・${ROLE[A.role]}`;
    $('#mode').hidden = !me.test_mode; $('#mode').textContent = GS.api.isTest ? '測試環境' : '試營運（測試模式）';
    nav();
    route();
  }
  async function logout() {
    if (sb) await sb.auth.signOut().catch(() => {});
    GS.api.setToken(null);
    showLogin();
  }

  // ---------- 導覽 ----------
  function nav() {
    $('#nav').innerHTML = NAV.map((n) => (n === '-' ? '<span class="sep" aria-hidden="true"></span>' : n[2].includes(A.role)
      ? `<button type="button" data-v="${n[0]}"${A.view === n[0] ? ' aria-current="page"' : ''}>${n[1]}<span class="badge" id="bd-${n[0]}" hidden></span></button>` : '')).join('');
    $$('#nav [data-v]').forEach((b) => b.addEventListener('click', () => { location.hash = b.dataset.v; }));
  }
  function route() {
    stopScan();  // 離開領取頁就關相機
    const v = (location.hash || '#home').slice(1).split('/')[0];
    const ok = NAV.find((n) => n !== '-' && n[0] === v && n[2].includes(A.role));
    A.view = ok ? v : 'home';
    $$('#nav [data-v]').forEach((b) => (b.dataset.v === A.view ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
    const m = $('#main');
    m.innerHTML = '<p class="empty">讀取中…</p>';
    busy(null, () => VIEWS[A.view](m)).then(() => m.focus({ preventScroll: true }));
  }
  window.addEventListener('hashchange', () => { if (A.role) route(); });

  // ---------- 訂單從哪裡來（v8，12/8 23:45 會長）----------
  // 連結上的 UTM 標記（utm_source＝管道、utm_medium＝形式、utm_campaign＝活動），同學下單時跟著訂單存
  const REF_SRC = { ig: 'IG', instagram: 'IG', threads: 'Threads', fb: 'FB', facebook: 'FB', line: 'LINE', discord: 'Discord', poster: '海報', qr: 'QR code',
    lab: '實驗室頁', email: 'Email', mail: 'Email', dcard: 'Dcard', web: '學生會網站' };
  const REF_MED = { story: '限動', post: '貼文', reel: 'Reels', bio: '個人檔案連結', group: '群組', oa: '官方帳號', dm: '私訊', qr: 'QR code', announce: '公告', link: '連結' };
  const refLabel = (r) => {
    r = r || {};
    if (r.source) return (REF_SRC[r.source] || r.source) + (r.medium ? '・' + (REF_MED[r.medium] || r.medium) : '');
    const s = r.site || '';
    if (!s) return '直接打開或沒帶標記';
    if (s === 'scarf-lab') return '實驗室頁（沒帶標記）';
    if (s === 'meta') return 'FB／IG／Threads（沒帶標記）';
    const hit = [['instagram', 'IG'], ['threads', 'Threads'], ['facebook', 'FB'], ['line', 'LINE'], ['discord', 'Discord'], ['google', 'Google 搜尋'], ['dcard', 'Dcard']].find(([k]) => s.includes(k));
    return (hit ? hit[1] : s) + '（沒帶標記）';
  };
  // 做帶標記的連結（貼文、限動、海報 QR code 用）
  const REF_LINKS = [['ig', 'story', 'IG 限動'], ['ig', 'post', 'IG 貼文'], ['ig', 'bio', 'IG 個人檔案連結'], ['threads', 'post', 'Threads 貼文'], ['fb', 'post', 'FB 貼文'],
    ['line', 'group', 'LINE 群組'], ['line', 'oa', 'LINE 官方帳號'], ['discord', 'announce', 'Discord 公告'], ['poster', 'qr', '海報 QR code'], ['email', 'link', 'Email'], ['lab', 'link', '實驗室頁']];
  const preorderUrl = () => { const u = String(C.siteUrl || ''); return /\/preorder\/$/.test(u) ? u : new URL('../', location.href).href; };
  const refUrl = (src, med, camp) => preorderUrl() + `?utm_source=${encodeURIComponent(src)}&utm_medium=${encodeURIComponent(med)}&utm_campaign=${encodeURIComponent(camp || 'preorder')}`;

  // ---------- 總覽 ----------
  async function vHome(m) {
    const ov = A.ov = await call('gs_admin_overview');
    const bs = ov.by_status || {}, cnt = (k) => (bs[k] ? bs[k].orders : 0);
    const pct = Math.min(100, Math.round((ov.paid_qty / Math.max(1, ov.threshold)) * 100));
    const SALES = { open: '開放預購中', not_yet: '還沒開放', closed: '已截止', paused: '暫停接單' };
    const days = (ov.by_day || []).slice(-21), maxq = Math.max(1, ...days.map((d) => d.qty));
    const chk = (ok, title, desc, go) => `<li class="${ok ? 'ok' : 'no'}"><span class="ic">${ok ? '✓' : '!'}</span><span><b>${title}</b>${desc ? `<br><span class="muted">${desc}</span>` : ''}${go && !ok ? `　<a href="#${go}">去設定</a>` : ''}</span></li>`;
    const hrs = ov.last_import ? Math.floor((Date.now() - new Date(ov.last_import)) / 36e5) : null;
    m.innerHTML = page('總覽', ov.test_mode ? '測試模式開著：現在的數字只算測試訂單，正式開賣前要到「開賣設定」關掉測試模式。' : '正式訂單的數字（不含測試訂單）。') + `
<div class="kpis">
  <div class="kpi"><span>已付款</span><b>${ov.paid_qty}<small style="display:inline;font-size:15px"> 條</small></b><small>門檻 ${ov.threshold} 條・${pct}%</small><div class="prog"><i style="width:${pct}%"></i></div></div>
  <div class="kpi"><span>待付款</span><b>${ov.open_qty}<small style="display:inline;font-size:15px"> 條</small></b><small>${cnt('pending') + cnt('reported')} 筆訂單</small></div>
  <div class="kpi"><span>已收金額</span><b>${money(ov.received)}</b><small>會費優惠價 ${ov.member_items} 條・寄送 ${ov.ship_orders} 筆</small></div>
  <div class="kpi"><span>今天新訂單</span><b>${ov.today}</b><small>已領取 ${cnt('picked_up')} 筆・已寄出 ${cnt('shipped')} 筆</small></div>
</div>
<div class="grid2 home2">
  <div class="cardx"><h3>開賣狀態：${SALES[ov.sales] || ov.sales}</h3><p class="sub">${ov.preorder_open_at ? `預購 ${GS.dt(ov.preorder_open_at)} 開放，${ov.preorder_close_at ? GS.dt(ov.preorder_close_at) + ' 截止' : '沒有設截止時間'}` : '還沒設定預購時間'}</p>
    ${can('admin') ? `<div class="actrow">${ov.sales === 'paused' ? '<button type="button" class="btn-s" id="hm-resume">恢復接單</button>' : '<button type="button" class="btn-s ghost" id="hm-pause">暫停接單</button>'}<a class="btn-s quiet" href="#sales">開賣設定</a></div>` : ''}</div>
  <div class="cardx"><h3>待辦</h3><ul class="checks">
    ${ov.bank_unmatched ? `<li class="no"><span class="ic">!</span><span><b>${ov.bank_unmatched} 筆款項等人工確認</b>　<a href="#recon">去對帳</a></span></li>` : ''}
    ${chk(ov.account_ready, '收款帳號', ov.account_ready ? '' : '還沒填，同學下單後看不到轉帳帳號', 'money')}
    ${chk(ov.member_key_ready, '會費名單比對金鑰', ov.member_key_ready ? '' : '會長要在 Supabase Vault 存 gs_member_hmac_key（不經過 Claude）')}
    ${chk(ov.members_loaded > 0, '會費名單', ov.members_loaded ? `已匯入 ${ov.members_loaded} 位繳會費同學${ov.member_price_enabled ? '' : '（會費優惠價目前關閉）'}` : '還沒匯入，會費優惠價都會比對不到', 'sales')}
    ${chk(ov.cash_sessions_upcoming > 0, '現金繳費時段', ov.cash_sessions_upcoming ? `接下來有 ${ov.cash_sessions_upcoming} 個時段` : '還沒有之後的時段', 'cash')}
    ${chk(hrs != null && hrs < 48, '郵局明細', hrs == null ? '還沒匯入過；轉帳訂單要匯入明細才會變已付款' : `最後一筆明細是 ${hrs} 小時前`, 'recon')}
    ${chk(!ov.test_mode, '測試模式', ov.test_mode ? `開著（目前有 ${ov.test_orders} 筆測試訂單）` : '已關閉，收的是正式訂單', 'sales')}
  </ul></div>
</div>
<div class="cardx"><h3>每天訂單（條數）</h3>${days.length ? `<div class="bars">${days.map((d) => `<div title="${e(d.day)}：${d.orders} 筆、${d.qty} 條"><small>${d.qty}</small><i style="height:${Math.round((d.qty / maxq) * 90)}px"></i><small>${e(d.day.slice(5).replace('-', '/'))}</small></div>`).join('')}</div>` : '<p class="empty">還沒有訂單</p>'}</div>
<div class="cardx"><h3>訂單從哪裡來</h3><p class="sub">看同學是從哪個連結點進來下單的（記在同學的裝置 30 天，以最後一次點進來的連結為準；不含取消和贈送）。發文時用下面的「做帶標記的連結」，這裡才分得出來。</p>
${(ov.by_source || []).length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>來源</th><th class="r">訂單</th><th class="r">條數</th><th class="r">已付款</th></tr></thead><tbody>${ov.by_source.map((r) => `<tr><td>${e(refLabel(r))}</td><td class="r">${r.orders}</td><td class="r">${r.qty}</td><td class="r">${r.paid_orders} 筆・${r.paid_qty} 條</td></tr>`).join('')}</tbody></table></div>` : '<p class="empty">還沒有訂單</p>'}
<details class="reflink" style="margin-top:12px"><summary><b>做帶標記的連結</b></summary>
<div class="grid2" style="margin-top:10px">${field('rl-ch', '發在哪裡', `<select class="input" id="rl-ch">${REF_LINKS.map(([a, b, t], k) => `<option value="${k}">${e(t)}</option>`).join('')}</select>`)}${field('rl-camp', '活動代號（英文小寫，可以不改）', inp('rl-camp', 'preorder', 'maxlength="30" spellcheck="false" autocapitalize="off"'))}</div>
<p class="mono small" id="rl-out" style="word-break:break-all;margin-top:8px"></p><button type="button" class="btn-s ghost" id="rl-copy">複製連結</button></details></div>
${ov.test_mode && can('admin') && ov.test_orders ? `<div class="cardx"><h3>試營運結束後</h3><p class="sub">測試訂單有 ${ov.test_orders} 筆。正式開賣前先清掉，再關掉測試模式；正式訂單不會被刪。</p><button type="button" class="btn-s danger" id="hm-purge">清掉全部測試訂單</button></div>` : ''}`;
    const p = $('#hm-pause'), r = $('#hm-resume'), pg = $('#hm-purge');
    if (p) p.addEventListener('click', () => pauseSales(p));
    if (r) r.addEventListener('click', async () => { const a = await askReason('恢復接單（照預購起訖時間）', '恢復接單'); if (a) await busy(r, async () => { await call('gs_admin_update_settings', { p: { sales_state: 'auto' }, p_reason: a.reason }); toast('已恢復接單'); route(); }); });
    if (pg) pg.addEventListener('click', () => purgeTest(pg));
    const bd = $('#bd-recon'); if (bd) { bd.hidden = !ov.bank_unmatched; bd.textContent = ov.bank_unmatched; }
    const rl = () => { const [a, b] = REF_LINKS[+$('#rl-ch').value]; const camp = ($('#rl-camp').value || 'preorder').trim().toLowerCase().replace(/[^a-z0-9._-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 30) || 'preorder'; return refUrl(a, b, camp); };
    const rlo = () => { $('#rl-out').textContent = rl(); };
    if ($('#rl-ch')) { $('#rl-ch').addEventListener('change', rlo); $('#rl-camp').addEventListener('input', rlo); rlo(); $('#rl-copy').addEventListener('click', (ev) => GS.copy(rl(), ev.currentTarget)); }
  }
  async function pauseSales(btn) {
    const a = await askReason('暫停接單', '', `<label class="f" style="display:block;margin-top:10px"><span class="lab">給同學看的說明</span><input class="input" data-x="msg" maxlength="300" value="系統維護中，請稍後再來。已經下單的人可以照常查訂單、付款。"></label>`);
    if (!a) return;
    await busy(btn, async () => { await call('gs_admin_update_settings', { p: { sales_state: 'paused', pause_message: a.msg }, p_reason: a.reason }); toast('已暫停接單'); route(); });
  }
  async function purgeTest(btn) {
    if (!(await GS.ask('刪掉全部測試訂單和測試明細？正式訂單不會被刪，但刪掉的測試資料救不回來。', '刪掉'))) return;
    const a = await askReason('清掉測試訂單', '試營運結束，清掉測試訂單');
    if (!a) return;
    await busy(btn, async () => { const r = await call('gs_admin_purge_test', { p_reason: a.reason }); toast(`刪掉 ${r.orders} 筆測試訂單、${r.bank_rows} 筆測試明細`); route(); });
  }

  // ---------- 訂單 ----------
  async function vOrders(m) {
    const f = A.of;
    const chips = [['', '全部'], ['pending,reported', '待付款'], ['paid', '已付款'], ['picked_up', '已領取'], ['shipped', '已寄出'], ['cancelled', '已取消'], ['refunded', '已退款']];
    m.innerHTML = page('訂單', '點一列看明細、補登付款、改狀態或寫備註。', `${can('admin', 'finance') ? '<button type="button" class="btn-s ghost" id="od-csv">匯出名單</button>' : ''}${can('admin') ? '<button type="button" class="btn-s" id="od-gift">新增贈送訂單</button>' : ''}`) + `
<div class="filters"><input class="input q" id="od-q" type="search" placeholder="訂單編號、姓名、手機、Email、末五碼、收件人、門市店號" value="${e(f.q)}" aria-label="搜尋訂單">
<select class="input" id="od-dl" style="width:auto" aria-label="領取方式"><option value="">全部領取方式</option><option value="pickup"${f.delivery === 'pickup' ? ' selected' : ''}>辦公室領取</option><option value="ship"${f.delivery === 'ship' ? ' selected' : ''}>7-11 寄送</option></select>
<select class="input" id="od-mb" style="width:auto" aria-label="會費優惠價"><option value="any">會費優惠價：全部</option><option value="member"${f.member === 'member' ? ' selected' : ''}>有會費優惠價</option><option value="not_found"${f.member === 'not_found' ? ' selected' : ''}>會費名單比對不到或額度已用</option></select>
<label class="small" style="display:flex;align-items:center;gap:6px"><input type="checkbox" id="od-flag"${f.flag ? ' checked' : ''}>只看可疑訂單</label></div>
<div class="chips" style="margin-bottom:14px">${chips.map(([k, n]) => `<button type="button" class="chip" data-s="${k}" aria-pressed="${f.status.join(',') === k}">${n}</button>`).join('')}</div>
<div id="od-list"><p class="empty">讀取中…</p></div>`;
    let t;
    $('#od-q').addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { f.q = $('#od-q').value.trim(); f.offset = 0; loadOrders(); }, 300); });
    $('#od-dl').addEventListener('change', () => { f.delivery = $('#od-dl').value; f.offset = 0; loadOrders(); });
    $('#od-mb').addEventListener('change', () => { f.member = $('#od-mb').value; f.offset = 0; loadOrders(); });
    $('#od-flag').addEventListener('change', () => { f.flag = $('#od-flag').checked; f.offset = 0; loadOrders(); });
    $$('.chip[data-s]').forEach((b) => b.addEventListener('click', () => { f.status = b.dataset.s ? b.dataset.s.split(',') : []; f.offset = 0; $$('.chip[data-s]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); loadOrders(); }));
    const cb = $('#od-csv'); if (cb) cb.addEventListener('click', () => busy(cb, exportOrders));
    const gb = $('#od-gift'); if (gb) gb.addEventListener('click', giftOrder);
    await loadOrders();
    const deep = (location.hash.split('/')[1] || '').toUpperCase();
    if (deep) openOrder(deep);
  }
  async function loadOrders(more) {
    const f = A.of, box = $('#od-list');
    const p = { q: f.q, status: f.status, member: f.member, limit: 50, offset: f.offset };
    if (f.delivery) p.delivery = f.delivery;
    if (f.flag) p.flag = 'suspicious';
    const r = await call('gs_admin_list_orders', { p });
    const rows = r.rows.map((o) => `<tr class="click" data-no="${e(o.order_no)}" tabindex="0">
<td><span class="mono">${e(o.order_no)}</span><span class="sub">${GS.dt(o.created_at)}</span></td>
<td>${e(o.buyer_name)}<span class="sub">${e(o.phone)}</span></td>
<td class="r">${o.qty}<span class="sub">${o.members ? `會費優惠 ${o.members}` : ''}${o.member_issue ? '・待查' : ''}</span></td>
<td class="r">${money(o.total)}<span class="sub">${o.paid_amount ? '已收 ' + money(o.paid_amount) : ''}</span></td>
<td>${o.delivery === 'ship' ? '寄送' : '領取'}<span class="sub">${o.payment_method === 'cash' ? '現金' : o.payment_method === 'transfer' ? '轉帳 ' + e(o.payer_last5 || '') : '免付款'}</span></td>
<td>${pill(o.status, o.status_label)}${o.is_gift ? ' ' + pill('test', '贈送') : ''}${o.is_test ? ' ' + pill('test', '測試') : ''}${o.has_note ? ' ' + pill('test', '有備註') : ''}${(o.flags || []).length ? `<span class="sub flag">可疑：${o.flags.map((x) => e(FLAG[x] || x)).join('、')}</span>` : ''}</td></tr>`).join('');
    const html = r.rows.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>訂單</th><th>訂購人</th><th class="r">條數</th><th class="r">金額</th><th>方式</th><th>狀態</th></tr></thead><tbody>${rows}</tbody></table></div>
<div class="more"><span class="small muted">共 ${r.total} 筆，顯示 ${Math.min(r.total, f.offset + r.rows.length)} 筆</span>${f.offset + r.rows.length < r.total ? '　<button type="button" class="btn-s quiet" id="od-more">再載 50 筆</button>' : ''}</div>`
      : '<p class="empty">沒有符合的訂單</p>';
    if (more) {
      const tb = $('#od-list tbody'); tb.insertAdjacentHTML('beforeend', rows);
      $('#od-list .more').outerHTML = html.slice(html.indexOf('<div class="more">'));
    } else box.innerHTML = html;
    $$('#od-list tr[data-no]').forEach((tr) => {
      if (tr.dataset.bound) return; tr.dataset.bound = '1';
      tr.addEventListener('click', () => openOrder(tr.dataset.no));
      tr.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') openOrder(tr.dataset.no); });
    });
    const mb = $('#od-more'); if (mb) mb.addEventListener('click', () => { f.offset += 50; busy(mb, () => loadOrders(true)); });
  }
  async function exportOrders() {
    const rows = await call('gs_admin_export', { p: { status: A.of.status } });
    const K = [['order_no', '訂單編號'], ['status', '狀態'], ['created_at', '下單時間'], ['buyer_name', '訂購人'], ['phone', '手機'], ['email', 'Email'], ['qty', '條數'], ['total', '金額'], ['paid_amount', '已收'], ['delivery', '領取方式'], ['payment_method', '付款方式'], ['payer_last5', '末五碼'], ['seq', '第幾條'], ['unit_price', '單價'], ['member', '會費優惠價'], ['recipient_name', '收件人'], ['recipient_phone', '收件人手機'], ['store_id', '門市店號'], ['store_name', '門市'], ['tracking_code', '貨運單號'], ['gift', '贈送'], ['note', '內部備註'], ['ref_source', '來源管道'], ['ref_medium', '來源形式'], ['ref_campaign', '來源活動'], ['ref_site', '來源網站']];
    csv(`畢業領巾預購名單_${toLocal(new Date().toISOString()).replace(/[-:T]/g, '')}.csv`, K.map((k) => k[1]), rows.map((r) => K.map(([k]) => (k === 'created_at' ? GS.dt(r[k]) : k === 'gift' ? (r[k] ? '是' : '') : r[k]))));
    toast(`匯出 ${rows.length} 列（一條領巾一列）`);
  }
  async function giftOrder() {
    const a = await askReason('新增贈送訂單（0 元，直接是已付款）', 'IG 抽獎得獎', `<div class="grid2" style="margin-top:10px">
<label class="f"><span class="lab">姓名</span><input class="input" data-x="name" maxlength="30"></label><label class="f"><span class="lab">手機</span><input class="input" data-x="phone" inputmode="numeric" maxlength="12"></label>
<label class="f"><span class="lab">Email</span><input class="input" data-x="email" type="email"></label><label class="f"><span class="lab">條數</span><input class="input" data-x="qty" type="number" min="1" max="5" value="1"></label></div>`);
    if (!a) return;
    await busy(null, async () => {
      const o = await call('gs_admin_create_gift_order', { p: { buyer_name: a.name, phone: a.phone, email: a.email, qty: Number(a.qty || 1), delivery: 'pickup' }, p_reason: a.reason });
      toast('已建立 ' + o.order_no); loadOrders(); openOrder(o.order_no);
    });
  }

  // 單筆訂單（右側抽屜）
  async function openOrder(no) {
    const dlg = $('#drawer');
    $('#dr-t').textContent = no;
    $('#dr-b').innerHTML = '<p class="empty">讀取中…</p>';
    if (!dlg.open) dlg.showModal();
    const d = await busy(null, () => call('gs_admin_order_detail', { p_order_no: no }));
    if (!d) { dlg.close(); return; }
    renderOrder(d);
  }
  function renderOrder(d) {
    const link = new URL('../order.html#t=' + d.lookup_token, location.href).href;
    const sh = d.shipment;
    const nexts = (NEXT[d.status] || []).filter((s) => s !== 'picked_up' || d.delivery === 'pickup').filter((s) => s !== 'shipped' || d.delivery === 'ship');
    $('#dr-b').innerHTML = `
<div class="dsec"><div class="actrow" style="align-items:center">${pill(d.status, d.status_label)}${d.is_gift ? pill('test', '贈送') : ''}${d.is_test ? pill('test', '測試訂單') : ''}<span class="big num" style="margin-left:auto">${money(d.total)}</span></div>
<p class="small muted" style="margin-top:6px">${d.paid_amount ? `已收 ${money(d.paid_amount)}` : '還沒收款'}${d.balance && d.status !== 'cancelled' ? `・還差 ${money(d.balance)}` : ''}${d.payment_deadline && ['pending', 'reported'].includes(d.status) ? `・付款期限 ${GS.dt(d.payment_deadline)}` : ''}</p></div>
<div class="dsec"><h4>動作</h4><div class="actrow">
${can('admin', 'finance') && ['pending', 'reported'].includes(d.status) ? '<button type="button" class="btn-s" id="o-pay">補登付款</button>' : ''}
${can('admin', 'finance') && ['pending', 'reported'].includes(d.status) && d.payment_method === 'cash' ? '<button type="button" class="btn-s" id="o-cash">收現金</button>' : ''}
${d.status === 'paid' && d.delivery === 'pickup' ? '<button type="button" class="btn-s" id="o-pick">登記領取</button>' : ''}
${can('admin', 'finance') && nexts.length ? `<select class="input" id="o-next" style="width:auto;height:40px"><option value="">改狀態…</option>${nexts.map((s) => `<option value="${s}">${STATUS[s]}</option>`).join('')}</select>` : ''}
<button type="button" class="btn-s quiet" id="o-link">複製同學的訂單連結</button></div></div>
<div class="dsec"><h4>訂購人</h4><dl class="kvs"><dt>姓名</dt><dd>${e(d.buyer_name)}</dd><dt>手機</dt><dd>${e(d.phone)}</dd><dt>Email</dt><dd>${e(d.email)}</dd>
<dt>付款</dt><dd>${d.payment_method === 'cash' ? '現金' : d.payment_method === 'transfer' ? `轉帳・末五碼 ${e(d.payer_last5 || '沒填')}` : '免付款'}</dd><dt>下單</dt><dd>${GS.dt(d.created_at)}${d.captcha_ok === false ? '（沒通過人機驗證）' : ''}</dd>
<dt>領取</dt><dd>${d.delivery === 'ship' ? '7-11 寄送' : '辦公室領取'}</dd><dt>來源</dt><dd>${e(refLabel(d.ref))}${d.ref && d.ref.campaign ? `<span class="muted">（活動 ${e(d.ref.campaign)}）</span>` : ''}</dd></dl>
${can('admin', 'finance') ? '<button type="button" class="linkbtn" id="o-edit">修改訂購人資料</button>' : ''}</div>
<div class="dsec"><h4>每一條</h4><div class="tbl-wrap"><table class="tbl"><tbody>${(d.items_detail || []).map((it) => `<tr><td>第 ${it.seq} 條</td><td class="r">${money(it.unit_price)}</td><td>${e(MCHK[it.member_check] || '')}</td><td class="r">${can('admin', 'finance') && ['not_found', 'used', 'none'].includes(it.member_check) && !it.is_member_price && d.delivery === 'pickup' && ['pending', 'reported'].includes(d.status) && !d.paid_amount ? `<button type="button" class="linkbtn" data-mem="${it.seq}">改成會費優惠價</button>` : ''}</td></tr>`).join('')}</tbody></table></div></div>
${sh ? `<div class="dsec"><h4>寄送</h4><div class="grid2">
${field('s-rn', '收件人', inp('s-rn', sh.recipient_name, 'maxlength="30"'))}${field('s-rp', '收件人手機', inp('s-rp', sh.recipient_phone, 'maxlength="12"'))}
${field('s-si', '門市店號', inp('s-si', sh.store_id, 'maxlength="6" inputmode="numeric"'))}${field('s-sn', '門市', inp('s-sn', sh.store_name, 'maxlength="40"'))}
${field('s-tc', '貨運單號', inp('s-tc', sh.tracking_code, 'maxlength="40"'))}${field('s-st', '寄送進度', `<select class="input" id="s-st">${[['waiting', '等待寄出'], ['labeled', '已列印寄件單'], ['shipped', '已寄出'], ['delivered', '已到店'], ['returned', '退回']].map(([k, n]) => `<option value="${k}"${sh.status === k ? ' selected' : ''}>${n}</option>`).join('')}</select>`)}</div>
<button type="button" class="btn-s ghost" id="o-ship" style="margin-top:10px">儲存寄送資料</button></div>` : ''}
<div class="dsec"><h4>內部備註（同學看不到）</h4>${area('o-note', d.internal_note, 'maxlength="1000" rows="3"')}<button type="button" class="btn-s ghost" id="o-savenote" style="margin-top:8px">儲存備註</button></div>
<div class="dsec"><h4>付款紀錄</h4>${(d.matches || []).length ? `<ul class="hist">${d.matches.map((x) => `<li><b>${money(x.amount)}</b>　${e(METHOD[x.method] || x.method)}${x.txn_at ? `・明細 ${GS.dt(x.txn_at)}「${e(x.txn_memo || '')}」` : ''}<br><span class="t">${GS.dt(x.at)}${x.by ? '・' + e(x.by) : ''}</span></li>`).join('')}</ul>` : '<p class="small muted">還沒有</p>'}
${(d.reports || []).length ? `<p class="small muted" style="margin-top:8px">同學回報：${d.reports.map((r) => `${GS.dt(r.at)} 末五碼 ${e(r.last5)}${r.bank ? '（' + e(r.bank) + '）' : ''}`).join('；')}</p>` : ''}</div>
<div class="dsec"><h4>歷程</h4><ul class="hist">${(d.history || []).map((h) => `<li>${e(histText(h))}<br><span class="t">${GS.dt(h.at)}・${e(h.by)}${h.reason ? '・' + e(h.reason) : ''}</span></li>`).join('')}</ul></div>`;
    const no = d.order_no, refresh = (x) => { renderOrder(x); if (A.view === 'orders') loadOrders(); };
    const on = (id, fn) => { const b = document.getElementById(id); if (b) b.addEventListener('click', () => fn(b)); };
    on('o-link', (b) => GS.copy(link, b));
    on('o-pay', async (b) => {
      const a = await askReason(`補登付款（應付 ${money(d.balance)}）`, '', `<label class="f" style="display:block;margin-top:10px"><span class="lab">金額</span><input class="input" data-x="amt" type="number" min="1" value="${d.balance}"></label><label class="f" style="display:block;margin-top:10px"><span class="lab">方式</span><select class="input" data-x="m"><option value="manual">轉帳（明細對不上，人工確認）</option><option value="cash">現金</option></select></label>`);
      if (a) await busy(b, async () => { await call('gs_admin_mark_paid', { p_order_no: no, p_amount: Number(a.amt), p_method: a.m, p_reason: a.reason }); refresh(await call('gs_admin_order_detail', { p_order_no: no })); toast('已入帳'); });
    });
    on('o-cash', (b) => busy(b, async () => { refresh(await call('gs_admin_cash_pay', { p_order_no: no, p_note: '' })); toast('已收現金'); }));
    on('o-pick', async (b) => {
      const a = await askReason('登記領取', '本人領取');
      if (a) await busy(b, async () => { refresh(await call('gs_admin_pickup', { p_order_no: no, p_note: a.reason })); toast('已登記領取'); });
    });
    const nx = $('#o-next');
    if (nx) nx.addEventListener('change', async () => {
      const s = nx.value; nx.value = ''; if (!s) return;
      const a = await askReason(`改成「${STATUS[s]}」`, s === 'cancelled' ? '同學要求取消' : '');
      if (a) await busy(null, async () => { await call('gs_admin_set_status', { p_order_no: no, p_status: s, p_reason: a.reason }); refresh(await call('gs_admin_order_detail', { p_order_no: no })); toast('已改成' + STATUS[s]); });
    });
    on('o-edit', async (b) => {
      const a = await askReason('修改訂購人資料', '同學來信更正', `<div class="grid2" style="margin-top:10px"><label class="f"><span class="lab">姓名</span><input class="input" data-x="n" value="${e(d.buyer_name)}"></label><label class="f"><span class="lab">手機</span><input class="input" data-x="p" value="${e(d.phone)}"></label><label class="f"><span class="lab">Email</span><input class="input" data-x="m" value="${e(d.email)}"></label><label class="f"><span class="lab">末五碼</span><input class="input" data-x="l" value="${e(d.payer_last5 || '')}" maxlength="5"></label></div>`);
      if (a) await busy(b, async () => refresh(await call('gs_admin_update_order', { p_order_no: no, p: { buyer_name: a.n, phone: a.p, email: a.m, payer_last5: a.l }, p_reason: a.reason })));
    });
    on('o-savenote', (b) => busy(b, async () => { refresh(await call('gs_admin_update_order', { p_order_no: no, p: { internal_note: $('#o-note').value }, p_reason: '更新內部備註' })); toast('備註已儲存'); }));
    on('o-ship', async (b) => {
      const a = await askReason('儲存寄送資料', '更新寄送資料');
      if (a) await busy(b, async () => { refresh(await call('gs_admin_update_order', { p_order_no: no, p: { shipment: { recipient_name: val('s-rn'), recipient_phone: val('s-rp'), store_id: val('s-si'), store_name: val('s-sn'), tracking_code: val('s-tc'), status: val('s-st') } }, p_reason: a.reason })); toast('寄送資料已儲存'); });
    });
    $$('[data-mem]').forEach((b) => b.addEventListener('click', async () => {
      const a = await askReason(`第 ${b.dataset.mem} 條改成會費優惠價`, '人工確認有繳會費');
      if (a) await busy(b, async () => { await call('gs_admin_apply_member_price', { p_order_no: no, p_seq: Number(b.dataset.mem), p_reason: a.reason }); refresh(await call('gs_admin_order_detail', { p_order_no: no })); });
    }));
  }
  function histText(h) {
    const A2 = { create: '建立訂單', status: '改狀態', update: '修改', admin_edit: '後台修改資料', member_manual: '人工改會費優惠價', update_shipment: '同學更新寄送資料' };
    let t = A2[h.action] || h.action;
    if (h.new && h.new.status) t += `：${STATUS[(h.old || {}).status] || ''} → ${STATUS[h.new.status] || h.new.status}`;
    else if (h.new && h.new.paid_amount != null) t += `：已收 ${h.new.paid_amount}`;
    return t;
  }
  $('#drawer').addEventListener('click', (ev) => { if (ev.target.closest('[data-close]') || ev.target === $('#drawer')) $('#drawer').close(); });

  // ---------- 領取 ----------
  async function vPickup(m) {
    // 12/8 會長：在校生可以掃學生證領取（條碼是學號，有些多一碼檢查碼；和聖誕露天電影院同一種做法），也能掃訂單頁的 QR code
    stopScan();
    m.innerHTML = page('領取', '掃同學訂單頁上的 QR code 或學生證，也可以輸入訂單編號（GS- 後面 6 碼也可以）或學號。條碼槍也能用。') + `
<p class="note-box" style="margin-bottom:14px">現場排隊領取時，用<a href="scan.html" id="pk-scanner">全螢幕掃描器</a>比較快：鏡頭一直開著、結果整塊換色，也可以單獨加到手機主畫面。</p>
<div class="cardx"><div class="scanbox"><div class="f"><label for="pk-no">訂單編號或學號</label><input class="input" id="pk-no" autocomplete="off" autocapitalize="characters" placeholder="GS-XXXXXX 或 學號" enterkeyhint="search"></div>
<button type="button" class="btn-s" id="pk-go" style="min-height:56px">查詢</button><button type="button" class="btn-s ghost" id="pk-cam" style="min-height:56px">用相機掃描</button></div>
<div class="scanwrap" id="pk-wrap" hidden><video class="scanv" id="pk-v" playsinline muted></video><p class="small muted" id="pk-msg" style="margin:8px 0 0">對準 QR code 或學生證背面的條碼</p></div></div>
<div id="pk-res"></div>`;
    const show = async (no) => {
      const d = await busy($('#pk-go'), () => call('gs_admin_order_detail', { p_order_no: no }));
      if (!d) return;
      const ready = d.status === 'paid' && d.delivery === 'pickup';
      $('#pk-res').innerHTML = `<div class="cardx"><div class="actrow" style="align-items:center"><span class="big num">${e(d.order_no)}</span>${pill(d.status, d.status_label)}</div>
<p class="big" style="margin-top:8px">${e(d.buyer_name)}・${d.qty} 條</p>
<p class="small muted">${d.delivery === 'ship' ? '這筆是 7-11 寄送，不在辦公室領。' : ''}${d.status === 'picked_up' ? '這筆已經領過了：' + e((d.pickups || []).map((p) => GS.dt(p.at) + (p.by ? ' ' + p.by : '')).join('、')) : ''}${['pending', 'reported'].includes(d.status) ? '還沒付款，不能領。' : ''}</p>
${d.internal_note ? `<p class="note-box" style="margin-top:10px">備註：${e(d.internal_note)}</p>` : ''}
${ready ? `<div class="scanbox" style="margin-top:14px"><div class="f" style="flex:1 1 220px"><label for="pk-note">代領的話寫代領人</label><input class="input" id="pk-note" style="font:400 16px/1 var(--sys);text-transform:none;height:44px" placeholder="本人領取"></div><button type="button" class="btn-s" id="pk-ok" style="min-height:48px">登記領取</button></div>` : ''}
<button type="button" class="linkbtn" id="pk-detail">看完整訂單</button></div>`;
      const ok = $('#pk-ok');
      if (ok) ok.addEventListener('click', () => busy(ok, async () => { await call('gs_admin_pickup', { p_order_no: d.order_no, p_note: $('#pk-note').value || '本人領取' }); toast(d.order_no + ' 已領取'); $('#pk-no').value = ''; $('#pk-res').innerHTML = `<p class="cardx">${e(d.order_no)}　${e(d.buyer_name)} 已登記領取 ${d.qty} 條。</p>`; $('#pk-no').focus(); }));
      $('#pk-detail').addEventListener('click', () => openOrder(d.order_no));
    };
    const go = async (raw) => {
      let v = String(raw != null ? raw : $('#pk-no').value).trim().toUpperCase().replace(/\s/g, '');
      if (!v) return;
      const gm = v.match(/GS-[2-9A-HJKMNP-Z]{6}/);
      if (gm) v = gm[0]; else if (/^[2-9A-HJKMNP-Z]{6}$/.test(v)) v = 'GS-' + v;
      $('#pk-no').value = v;
      if (/^GS-/.test(v)) return show(v);
      // 不是訂單編號：當成學號（學生證條碼）找
      const r = await busy($('#pk-go'), () => call('gs_admin_find_by_sid', { p_code: v }));
      if (!r) return;
      if (!r.found) { $('#pk-res').innerHTML = `<div class="cardx"><p class="big">找不到訂單</p><p class="small muted">${e(r.reason || '')}</p></div>`; return; }
      const os = r.orders;
      if (os.length === 1) return show(os[0].order_no);
      $('#pk-res').innerHTML = `<div class="cardx"><p class="big">學號末四碼 ${e(r.sid4)}：${os.length} 筆訂單</p><div class="tbl-wrap" style="margin-top:10px"><table class="tbl"><tbody>${os.map((o) => `<tr><td class="num">${e(o.order_no)}</td><td>${e(o.buyer_name)}・${o.qty} 條${o.why === 'member' ? '<span class="sub">他是這筆訂單裡的繳會費同學</span>' : ''}</td><td>${pill(o.status, o.status_label)}</td><td class="r"><button type="button" class="linkbtn" data-pick="${e(o.order_no)}">看這筆</button></td></tr>`).join('')}</tbody></table></div></div>`;
      $$('[data-pick]').forEach((b) => b.addEventListener('click', () => show(b.dataset.pick)));
    };
    $('#pk-go').addEventListener('click', () => go());
    $('#pk-no').addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); go(); } });
    $('#pk-cam').addEventListener('click', async () => {
      if (SCAN.stream) { stopScan(); return; }
      const v = $('#pk-v'), msg = $('#pk-msg');
      $('#pk-wrap').hidden = false; $('#pk-cam').textContent = '停止掃描'; msg.textContent = '正在開相機…';
      try {
        const [det, st] = await Promise.all([detector(), navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })]);
        SCAN.stream = st; v.srcObject = st; await v.play().catch(() => {});
        msg.textContent = '對準 QR code 或學生證背面的條碼';
        let last = '', lastAt = 0, busyD = false;
        const loop = async () => {
          if (!SCAN.stream) return;
          if (!busyD && v.readyState >= 2 && v.videoWidth) {
            busyD = true;
            try {
              const r = await det.detect(v);
              const code = r && r[0] && String(r[0].rawValue || '').trim();
              if (code && !(code === last && Date.now() - lastAt < 4000)) { last = code; lastAt = Date.now(); if (navigator.vibrate) navigator.vibrate(60); go(code); }
            } catch (er) { /* 這一格沒有 */ }
            busyD = false;
          }
          SCAN.timer = setTimeout(loop, 150);
        };
        loop();
      } catch (er) { stopScan(); GS.say(/Permission|NotAllowed/i.test(er.name + er.message) ? '沒有相機權限：請在瀏覽器設定允許相機，或用條碼槍、手動輸入。' : '沒辦法開相機：' + er.message); }
    });
    $('#pk-no').focus();
  }
  // 相機掃描：瀏覽器有內建條碼辨識就用內建的，不然（iPhone 等）載入和聖誕露天電影院一樣的辨識程式（zxing-wasm）
  const SCAN = { stream: null, timer: 0, det: null };
  const WANT = ['code_128', 'code_39', 'codabar', 'ean_13', 'itf', 'qr_code'];
  function stopScan() {
    clearTimeout(SCAN.timer);
    if (SCAN.stream) { SCAN.stream.getTracks().forEach((t) => t.stop()); SCAN.stream = null; }
    const w = $('#pk-wrap'), c = $('#pk-cam'); if (w) w.hidden = true; if (c) c.textContent = '用相機掃描';
  }
  function loadScript(src) { return new Promise((ok, no) => { const x = document.createElement('script'); x.src = src; x.onload = ok; x.onerror = () => no(new Error('掃描程式載入失敗')); document.head.appendChild(x); }); }
  async function detector() {
    if (SCAN.det) return SCAN.det;
    if ('BarcodeDetector' in window) {
      try { const f = await window.BarcodeDetector.getSupportedFormats(); const use = WANT.filter((x) => f.includes(x)); if (use.includes('code_128') && use.includes('qr_code')) return (SCAN.det = new window.BarcodeDetector({ formats: use })); } catch (er) { /* 用替代的 */ }
    }
    if (!window.BarcodeDetectionAPI) await loadScript('../assets/vendor/barcode-detector.js?v=20261208');
    const api = window.BarcodeDetectionAPI;
    api.prepareZXingModule({ overrides: { locateFile: (path, prefix) => (path.endsWith('.wasm') ? new URL('../assets/vendor/zxing_reader.wasm?v=20261208', location.href).href : prefix + path) }, fireImmediately: true });
    return (SCAN.det = new api.BarcodeDetector({ formats: WANT }));
  }

  // ---------- 對帳 ----------
  // 郵局 CSV 解析：沿用露天電影院報名系統的做法（交易日期是民國年、「續上一筆」是附言的延續、沖正和利息略過）
  function parseLine(line) {
    const out = []; let cur = '', q = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (q) { if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; } else if (ch === '"') q = true; else if (ch === ',') { out.push(cur); cur = ''; } else cur += ch;
    }
    out.push(cur);
    return out.map((c) => c.replace(/^=/, '').trim());
  }
  function parsePostCSV(text) {
    text = text.replace(/^﻿/, '');
    let period = '', header = false, started = false, last = null, skipped = 0, outgoing = 0;
    const rows = [], seen = {};
    for (const ln of text.split(/\r?\n/)) {
      if (!ln.trim()) continue;
      const c = parseLine(ln);
      if (c[0] === '存簿帳號') { period = c[3] || ''; continue; }
      if (/交易日期/.test(c[0])) { started = true; header = true; continue; }
      if (!started) continue;
      const mm = c[0].match(/^(\d{2,3})\/(\d{2})\/(\d{2}) (\d{2}:\d{2}:\d{2})$/); if (!mm) continue;
      const summary = (c[1] || '').replace(/\s/g, ''), note = (c[6] || '').normalize('NFKC'), memo = (c[7] || '').normalize('NFKC').trim();
      if (summary === '續上一筆') { if (last) { if (/^\d{3}\D/.test(note) && !last.payer_bank) last.payer_bank = note; if (memo) last.memo = (last.memo + ' ' + memo).trim(); } continue; }
      last = null;
      const dep = parseInt((c[4] || '').replace(/[^0-9]/g, ''), 10) || 0;
      if (dep <= 0) { if (summary !== '手續費') outgoing++; continue; }
      if (c[2]) { skipped++; continue; }
      if (/利息|薪資|委發款項|票證/.test(summary)) { skipped++; continue; }
      const tok = (note.split(/\s+/)[0] || '').replace(/[^0-9*]/g, '');
      const last5 = /\d{5}$/.test(tok) ? tok.slice(-5) : null;
      const iso = `${parseInt(mm[1], 10) + 1911}-${mm[2]}-${mm[3]}T${mm[4]}+08:00`;
      last = { txn_at: iso, amount: dep, payer_last5: last5, memo, payer_bank: '' };
      rows.push(last);
    }
    // 同一份明細裡完全相同的交易，用第幾次出現來區分（重複匯入同一段期間時一樣會被略過）
    rows.forEach((r) => { const k = [r.txn_at, r.amount, r.payer_last5, r.memo].join('|'); seen[k] = (seen[k] || 0) + 1; r.seq = seen[k]; });
    return { period, rows, skipped, outgoing, header };
  }
  async function vRecon(m) {
    m.innerHTML = page('對帳', '匯入郵局交易明細，系統自動配對；對不上的款項在下面人工處理。') + `
<div class="cardx"><h3>匯入郵局交易明細</h3><p class="sub">從電腦版網路郵局「交易明細查詢」匯出 CSV（不要先用 Excel 開再存）。檔案在這台電腦解析，只上傳時間、金額、轉出帳號末五碼和附言；同一段期間重複匯入不會重複入帳。</p>
<label class="drop" id="rc-drop"><b>拖曳 CSV 到這裡，或點一下選擇檔案</b><span class="small muted">支援郵局匯出的 UTF-8 或 Big5 格式</span><input type="file" id="rc-file" accept=".csv,text/csv" hidden></label><div id="rc-prev"></div></div>
<div id="rc-list"><p class="empty">讀取中…</p></div>`;
    const read = async (f) => {
      const buf = await f.arrayBuffer();
      let text = new TextDecoder('utf-8').decode(buf);
      if (!/交易日期/.test(text)) { try { const t2 = new TextDecoder('big5').decode(buf); if (/交易日期/.test(t2)) text = t2; } catch (er) { /* 不支援 Big5 */ } }
      const P = parsePostCSV(text);
      const box = $('#rc-prev');
      if (!P.header) { box.innerHTML = '<p class="note-box" style="margin-top:12px">這不是郵局的交易明細（找不到「交易日期」欄位）。請從電腦版網路郵局匯出 CSV。</p>'; return; }
      const sum = P.rows.reduce((a, r) => a + r.amount, 0);
      box.innerHTML = `<div class="note-box" style="margin-top:12px"><b>${e(f.name)}</b>　${e(P.period)}<br>存入 ${P.rows.length} 筆、共 ${money(sum)}；略過 ${P.skipped} 筆（沖正、利息等），支出 ${P.outgoing} 筆不處理。</div>
${P.rows.length ? `<div class="tbl-wrap" style="margin-top:10px;max-height:240px"><table class="tbl"><thead><tr><th>時間</th><th class="r">金額</th><th>末五碼</th><th>附言</th></tr></thead><tbody>${P.rows.slice(0, 50).map((r) => `<tr><td>${GS.dt(r.txn_at)}</td><td class="r">${money(r.amount)}</td><td class="mono">${e(r.payer_last5 || '—')}</td><td>${e(r.memo)}</td></tr>`).join('')}</tbody></table></div>
<div class="actrow" style="margin-top:12px"><button type="button" class="btn-s" id="rc-imp">匯入並自動對帳</button></div>` : ''}`;
      const ib = $('#rc-imp');
      if (ib) ib.addEventListener('click', () => busy(ib, async () => {
        const r = await call('gs_admin_import_bank', { p: { rows: P.rows, period: P.period || f.name }, p_reason: '匯入郵局明細 ' + f.name });
        box.innerHTML = `<p class="note-box" style="margin-top:12px">新增 ${r.new} 筆（${r.rows - r.new} 筆之前匯入過）。自動入帳：備註 ${r.matched_memo} 筆、末五碼 ${r.matched_last5} 筆；待人工確認 ${r.suggested} 筆。</p>`;
        toast('對帳完成'); loadBank();
      }));
    };
    const dz = $('#rc-drop');
    $('#rc-file').addEventListener('change', (ev) => { if (ev.target.files[0]) read(ev.target.files[0]); ev.target.value = ''; });
    dz.addEventListener('dragover', (ev) => { ev.preventDefault(); dz.classList.add('over'); });
    dz.addEventListener('dragleave', () => dz.classList.remove('over'));
    dz.addEventListener('drop', (ev) => { ev.preventDefault(); dz.classList.remove('over'); if (ev.dataTransfer.files[0]) read(ev.dataTransfer.files[0]); });
    await loadBank();
  }
  async function loadBank() {
    const r = await call('gs_admin_bank_list', { p: {} });
    const box = $('#rc-list');
    box.innerHTML = `<div class="cardx"><h3>要人工處理的款項（${r.rows.length}）</h3><p class="sub">系統找不到唯一對應的訂單。選一筆訂單入帳，或標成「不相關」（例如別的活動的款項）。</p>
${r.rows.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>時間</th><th class="r">金額</th><th>末五碼／附言</th><th>處理</th></tr></thead><tbody>${r.rows.map((t) => `<tr><td>${GS.dt(t.txn_at)}<span class="sub">${t.status === 'suggested' ? '待確認' : '找不到'}</span></td><td class="r">${money(t.amount)}</td>
<td><span class="mono">${e(t.payer_last5 || '—')}</span>　${e(t.memo || '')}<span class="sub">${e(t.note || '')}</span></td>
<td><div class="cand"><select class="input" data-t="${t.id}" style="height:40px"><option value="">選訂單…</option>${(t.candidates || []).map((c) => `<option value="${e(c.order_no)}">${e(c.order_no)}・${e(c.buyer_name)}・應付 ${c.balance}・末五碼 ${e(c.payer_last5 || '—')}</option>`).join('')}<option value="?">輸入其他訂單編號</option></select>
<button type="button" class="btn-s" data-ok="${t.id}">入帳</button><button type="button" class="btn-s quiet" data-ig="${t.id}">不相關</button></div></td></tr>`).join('')}</tbody></table></div>` : '<p class="empty">目前沒有要人工處理的款項。</p>'}</div>
<div class="cardx"><h3>匯入紀錄</h3>${r.batches.length ? `<ul class="hist">${r.batches.map((b) => `<li>${GS.dt(b.at)}　${e(b.period || '')}　${b.rows} 列、新增 ${b.new} 筆<span class="t">　明細到 ${b.covered_until ? GS.dt(b.covered_until) : '—'}</span></li>`).join('')}</ul>` : '<p class="small muted">還沒匯入過</p>'}</div>`;
    $$('[data-ok]', box).forEach((b) => b.addEventListener('click', async () => {
      const sel = $(`select[data-t="${b.dataset.ok}"]`, box);
      let no = sel.value;
      if (no === '?') { const a = await askReason('輸入訂單編號', '', '<label class="f" style="display:block;margin-top:10px"><span class="lab">訂單編號</span><input class="input" data-x="no" placeholder="GS-XXXXXX"></label>'); if (!a) return; no = a.no.trim().toUpperCase(); await busy(b, async () => { await call('gs_admin_bank_confirm', { p_txn: b.dataset.ok, p_order_no: no, p_reason: a.reason }); toast('已入帳 ' + no); loadBank(); }); return; }
      if (!no) { sel.focus(); return; }
      const a = await askReason(`把這筆款項入帳到 ${no}`, '人工確認');
      if (a) await busy(b, async () => { await call('gs_admin_bank_confirm', { p_txn: b.dataset.ok, p_order_no: no, p_reason: a.reason }); toast('已入帳 ' + no); loadBank(); });
    }));
    $$('[data-ig]', box).forEach((b) => b.addEventListener('click', async () => {
      const a = await askReason('標成不相關的款項', '不是領巾的款項');
      if (a) await busy(b, async () => { await call('gs_admin_bank_ignore', { p_txn: b.dataset.ig, p_reason: a.reason }); loadBank(); });
    }));
  }

  // ---------- 小型 xlsx：電話、店號都存成文字，Excel 打開不會吃掉開頭的 0 ----------
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = (b) => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  function zip(files) {
    const enc = new TextEncoder(), parts = [], cen = []; let off = 0;
    files.forEach(([name, text]) => {
      const nb = enc.encode(name), db = enc.encode(text), c = crc32(db);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint32(14, c, true); h.setUint32(18, db.length, true); h.setUint32(22, db.length, true); h.setUint16(26, nb.length, true);
      parts.push(new Uint8Array(h.buffer), nb, db);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint32(16, c, true); ch.setUint32(20, db.length, true); ch.setUint32(24, db.length, true); ch.setUint16(28, nb.length, true); ch.setUint32(42, off, true);
      cen.push(new Uint8Array(ch.buffer), nb);
      off += 30 + nb.length + db.length;
    });
    const size = cen.reduce((a, b) => a + b.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, size, true); end.setUint32(16, off, true);
    return new Blob([...parts, ...cen, new Uint8Array(end.buffer)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  // rows：每一列是陣列；數字放 number，其他一律當文字。merge：例如 'A1:L1'
  function xlsx(name, sheet, rows, merge) {
    const x = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const col = (i) => (i >= 26 ? String.fromCharCode(64 + Math.floor(i / 26)) : '') + String.fromCharCode(65 + (i % 26));
    const data = rows.map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => (v == null || v === '' ? '' : typeof v === 'number'
      ? `<c r="${col(ci)}${ri + 1}"><v>${v}</v></c>` : `<c r="${col(ci)}${ri + 1}" t="inlineStr"><is><t xml:space="preserve">${x(v)}</t></is></c>`)).join('')}</row>`).join('');
    const ws = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${data}</sheetData>${merge ? `<mergeCells count="1"><mergeCell ref="${merge}"/></mergeCells>` : ''}</worksheet>`;
    const blob = zip([
      ['[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'],
      ['_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${x(sheet)}" sheetId="1" r:id="rId1"/></sheets></workbook>`],
      ['xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>'],
      ['xl/worksheets/sheet1.xml', ws],
    ]);
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  // ---------- 寄送：7-11 交貨便批次寄件 ----------
  // 檔案照官方「一般交貨便－取貨不付款」匯入範本排：第 1 列標題、第 2 列欄名、第 3 列起是資料，B～L 欄
  const SHIP_HEAD = ['', '寄件人姓名', '寄件人電話', '寄件人mail', '實際包裏價值', '收件門市', '收件門市店號', '收件人姓名(請填寫證件姓名)', '收件人電話', '收件人mail', '退貨門市', '退貨門市店號'];
  async function vShip(m) {
    const all = !!A.shipAll;
    const res = await call('gs_admin_export_711', { p: { all } });
    const rows = res.rows || [], sh = res.shipper || {};
    const orders = [...new Set(rows.map((r) => r.order_no))];
    const shipOk = sh.name && sh.phone && sh.email;
    m.innerHTML = page('寄送', '7-11 店到店的訂單：已付款、還沒建單的會列在這裡，下載後匯入 7-11 交貨便。') + `
<div class="cardx"><h3>怎麼寄</h3><ol class="steps">
<li>按「下載匯入檔」。一個檔案最多 100 個包裹（7-11 一次最多匯入 100 筆）；包裹價值超過 5,000 元的訂單已經拆成幾包，每包最多 12 條。</li>
<li>到 <a href="https://myship2.7-11.com.tw/C2C/Import" target="_blank" rel="noopener">7-11 交貨便「批次匯入訂單」</a>（一般交貨便－取貨不付款）上傳。只能用 Windows 的 Excel 開檔。如果顯示格式錯誤，就下載官方範本，把這個檔第 3 列以下 B～L 欄複製，在範本的 B3 按右鍵「選擇性貼上 → 值」，存檔後再上傳。</li>
<li>用寄件人手機登入 OPEN POINT App 或 ibon，印出寄件單、貼上包裹，到門市寄。</li>
<li>回到這裡按「標成已建單」，下次匯出就不會重複。寄出後再到訂單明細填寄件編號、改成「已寄出」。</li></ol></div>
<div class="cardx"><h3>寄件人</h3>${can('admin') ? `<p class="sub">寄件人姓名要和證件一樣（包裹被退回時要憑證件領）；手機用來登入 OPEN POINT 印單。只有後台看得到。</p><div class="grid3">
${field('sp-n', '寄件人姓名', inp('sp-n', sh.name, 'maxlength="20"'))}${field('sp-p', '寄件人手機', inp('sp-p', sh.phone, 'maxlength="12" inputmode="numeric"'))}${field('sp-e', '寄件人 Email', inp('sp-e', sh.email, 'maxlength="120" type="email"'))}
${field('sp-rn', '退貨門市（選填）', inp('sp-rn', sh.return_store_name, 'maxlength="20" placeholder="例如 政大門市"'), '沒填的話，退件回到寄件的門市')}${field('sp-ri', '退貨門市店號（選填）', inp('sp-ri', sh.return_store_id, 'maxlength="6" inputmode="numeric"'))}</div>
<div class="actrow"><button type="button" class="btn-s" id="sp-save">儲存寄件人</button></div>` : `<p class="sub">${shipOk ? `${e(sh.name)}・${e(sh.phone)}` : '管理員還沒填寄件人資料。'}</p>`}</div>
<div class="cardx"><h3>要寄的包裹（${rows.length} 包、${orders.length} 筆訂單）</h3>
${sw('sp-all', all, '連已建單的也列出來', '補印或重新匯入時用')}
${rows.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>訂單</th><th>包裹</th><th>條數</th><th>包裹價值</th><th>門市</th><th>收件人</th><th>狀態</th></tr></thead><tbody>${rows.map((r) => `<tr><td class="num">${e(r.order_no)}</td><td>${r.pkgs > 1 ? `${r.pkg}／${r.pkgs}` : ''}</td><td>${r.qty}</td><td${r.value > 5000 ? ' class="bad"' : ''}>${money(r.value)}</td><td>${e(r.store_name)}（${e(r.store_id)}）</td><td>${e(r.recipient_name)}<span class="sub">${e(r.recipient_phone)}</span></td><td>${r.ship_status === 'waiting' ? '還沒建單' : '已建單'}</td></tr>`).join('')}</tbody></table></div>` : '<p class="empty">目前沒有要寄的包裹。</p>'}
<div class="actrow" style="margin-top:12px">${rows.length ? `<button type="button" class="btn-s" id="sp-dl"${shipOk ? '' : ' disabled'}>下載匯入檔</button><button type="button" class="btn-s ghost" id="sp-pack">下載包裝清單</button>` : ''}${rows.some((r) => r.ship_status === 'waiting') ? '<button type="button" class="btn-s ghost" id="sp-mark">標成已建單</button>' : ''}</div>
${rows.length && !shipOk ? '<p class="small muted" style="margin-top:8px">要先填寄件人姓名、手機和 Email 才能下載匯入檔。</p>' : ''}</div>`;
    $('#sp-all').addEventListener('change', () => { A.shipAll = val('sp-all'); route(); });
    const sv = $('#sp-save');
    if (sv) sv.addEventListener('click', async (ev) => {
      const a = await askReason('儲存寄件人資料', '設定 7-11 寄件人'); if (!a) return;
      await busy(ev.target, async () => { await call('gs_admin_update_settings', { p: { shipper: { name: val('sp-n'), phone: val('sp-p'), email: val('sp-e'), return_store_name: val('sp-rn'), return_store_id: val('sp-ri') } }, p_reason: a.reason }); toast('已儲存'); route(); });
    });
    const stamp = toLocal(new Date().toISOString()).replace(/[-:T]/g, '');
    const dl = $('#sp-dl');
    if (dl) dl.addEventListener('click', () => {
      for (let i = 0; i < rows.length; i += 100) {
        const part = rows.slice(i, i + 100);
        const body = part.map((r) => ['', sh.name, sh.phone, sh.email, r.value, r.store_name, r.store_id, r.recipient_name, r.recipient_phone, r.recipient_email, sh.return_store_name || '', sh.return_store_id || '']);
        xlsx(`7-11交貨便匯入_${stamp}_${i / 100 + 1}.xlsx`, '工作表1', [['一般交貨便-取貨不付款(以下欄位皆必填)'], SHIP_HEAD, ...body], 'A1:L1');
      }
      toast(`下載 ${Math.ceil(rows.length / 100)} 個檔案、${rows.length} 個包裹`);
    });
    const pk = $('#sp-pack');
    if (pk) pk.addEventListener('click', () => csv(`畢業領巾寄送包裝清單_${stamp}.csv`, ['訂單編號', '包裹', '條數', '收件人', '收件人手機', '門市', '店號'], rows.map((r) => [r.order_no, r.pkgs > 1 ? `${r.pkg}/${r.pkgs}` : '1/1', r.qty, r.recipient_name, r.recipient_phone, r.store_name, r.store_id])));
    const mk = $('#sp-mark');
    if (mk) mk.addEventListener('click', async (ev) => {
      const nos = [...new Set(rows.filter((r) => r.ship_status === 'waiting').map((r) => r.order_no))];
      const a = await askReason(`把 ${nos.length} 筆訂單標成已建單`, '已匯入 7-11 交貨便'); if (!a) return;
      await busy(ev.target, async () => { const r = await call('gs_admin_mark_labeled', { p_order_nos: nos, p_reason: a.reason }); toast(`已標記 ${r.count} 筆`); route(); });
    });
  }

  // ---------- 現金 ----------
  async function vCash(m) {
    const [list, loose] = await Promise.all([call('gs_admin_cash_sessions'), call('gs_admin_cash_roster', { p_session: null })]);
    const slot = (c) => `${GS.md(c.starts_at)} ${GS.time(c.starts_at)}–${GS.time(c.ends_at)}`;
    const today = toLocal(new Date().toISOString()).slice(0, 10);
    const timeOf = (c) => `${GS.time(c.starts_at)}–${GS.time(c.ends_at)}`;
    // 已停用、而且沒人選的時段先收起來（批次新增切錯了，停用後就不會一直佔版面）
    const shownList = list.filter((c) => c.active || c.booked > 0 || A.csShowOff), hiddenOff = list.length - list.filter((c) => c.active || c.booked > 0).length;
    const days = [...new Set(shownList.map((c) => GS.md(c.starts_at)))];
    m.innerHTML = page('現金', '繳費時段會顯示在預購頁和選現金的訂單頁。辦公室收錢後，在這裡或訂單明細按「收現金」。') + `
<div class="cardx"><h3>收現金</h3><div class="scanbox"><div class="f"><label for="ch-no">訂單編號</label><input class="input" id="ch-no" placeholder="GS-XXXXXX" autocapitalize="characters"></div><button type="button" class="btn-s" id="ch-go" style="min-height:56px">查詢</button></div><div id="ch-res"></div></div>
<div class="cardx"><h3>繳費時段</h3><p class="small muted" style="margin:-4px 0 12px">付現金的同學下單時會選一個時段。「會來」是選了這個時段的訂單（不含取消），「還要收」是其中還沒付款的；按「名單」看是誰，可以複製去排班。</p>
${loose.length ? `<p class="small" style="margin:0 0 12px"><b>${loose.length} 筆</b>付現金的訂單還沒選時段，或選的時段已經停用、過了（${loose.reduce((a, x) => a + x.qty, 0)} 條、${money(loose.reduce((a, x) => a + x.balance, 0))}）。<button type="button" class="linkbtn" data-roster="">看名單</button></p>` : ''}
${shownList.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>時間</th><th>地點</th><th class="r">會來</th><th class="r">還要收</th><th class="r">這段時間收到</th><th></th></tr></thead><tbody>${days.map((d) => { const rows = shownList.filter((c) => GS.md(c.starts_at) === d); return `<tr class="grp"><td colspan="6"><b>${e(d)}</b><span class="sub" style="display:inline;margin-left:8px">${rows.length} 個時段・會來 ${rows.reduce((a, c) => a + c.booked, 0)} 筆</span></td></tr>` + rows.map((c) => `<tr><td>${timeOf(c)}${c.active ? '' : '<span class="sub">已停用</span>'}${c.note ? `<span class="sub">${e(c.note)}</span>` : ''}</td><td>${e(c.place)}</td><td class="r">${c.booked} 筆<span class="sub">${c.booked_qty} 條</span></td><td class="r">${money(c.due)}<span class="sub">${c.due_orders} 筆沒付</span></td><td class="r">${money(c.paid)}</td>
<td class="r"><button type="button" class="linkbtn" data-roster="${c.id}">名單</button>　<button type="button" class="linkbtn" data-edit="${c.id}">修改</button>　<button type="button" class="linkbtn" data-tog="${c.id}" data-on="${c.active}">${c.active ? '停用' : '恢復'}</button></td></tr>`).join(''); }).join('')}</tbody></table></div>` : '<p class="small muted">還沒有時段</p>'}
${hiddenOff ? `<p class="small muted" style="margin:8px 0 0"><button type="button" class="linkbtn" id="cs-off">${A.csShowOff ? '收起' : '顯示'}已停用、沒人選的時段（${hiddenOff} 個）</button></p>` : ''}
<div id="cs-edit"></div>
<div id="cs-roster"></div>
<h4 class="h3" style="margin:18px 0 6px;font-size:15px">新增時段</h4><p class="small muted" style="margin:0 0 10px">開好幾天的話，日期按「再加一天」；每一天會照「每段」切成幾個時段，讓同學選幾點來。</p>
<div class="f"><span class="lab">日期</span><div id="cs-days" style="display:flex;flex-wrap:wrap;gap:8px;align-items:center"><input class="input" type="date" data-day value="${today}" style="width:auto"><button type="button" class="linkbtn" id="cs-more">＋再加一天</button></div></div>
<div class="grid3" style="margin-top:10px">${field('cs-a', '從', '<input class="input" id="cs-a" type="time" value="12:00">')}${field('cs-b', '到', '<input class="input" id="cs-b" type="time" value="14:00">')}${field('cs-len', '每段', `<select class="input" id="cs-len">${[[0, '不分段（整段一個時段）'], [15, '15 分鐘'], [20, '20 分鐘'], [30, '30 分鐘'], [60, '1 小時']].map(([v, t]) => `<option value="${v}"${v === 30 ? ' selected' : ''}>${t}</option>`).join('')}</select>`)}
${field('cs-p', '地點', inp('cs-p', '學生會辦公室', 'maxlength="60"'))}${field('cs-n', '說明（選填）', inp('cs-n', '', 'maxlength="200" placeholder="例如 午休時段"'))}</div>
<p class="small" id="cs-prev" style="margin:10px 0 0"></p>
<button type="button" class="btn-s" id="cs-add" style="margin-top:10px">新增這些時段</button></div>`;
    // 12/8 會長：開好幾天時，一次切好每天的時段；後台可以改
    const mm = (t) => { const [h, x] = String(t || '').split(':').map(Number); return h * 60 + x; };
    const hm = (n) => String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');
    const plan = () => {
      const ds = [...new Set($$('[data-day]').map((x) => x.value).filter(Boolean))].sort();
      const a = mm(val('cs-a')), b = mm(val('cs-b')), len = Number(val('cs-len'));
      if (!ds.length || !(b > a)) return { err: !ds.length ? '請選日期' : '「到」要比「從」晚', slots: [] };
      const out = [];
      ds.forEach((d) => { if (!len) { out.push([d, a, b]); return; } for (let t = a; t < b; t += len) out.push([d, t, Math.min(b, t + len)]); });
      return { ds, slots: out };
    };
    const preview = () => {
      const p = plan(), el = $('#cs-prev');
      if (p.err) { el.textContent = p.err; return; }
      const per = p.slots.length / p.ds.length;
      el.textContent = `會新增 ${p.ds.length} 天 × ${per} 段＝${p.slots.length} 個時段：` + p.slots.slice(0, 6).map(([d, x, y]) => `${GS.md(d)} ${hm(x)}–${hm(y)}`).join('、') + (p.slots.length > 6 ? ' …' : '');
    };
    const bindDays = () => $$('[data-day]').forEach((x) => { x.oninput = preview; });
    bindDays(); ['cs-a', 'cs-b', 'cs-len'].forEach((id) => $('#' + id).addEventListener('input', preview)); preview();
    $('#cs-more').addEventListener('click', () => {
      const ins = $$('[data-day]'), last = ins[ins.length - 1].value;
      const nx = last ? new Date(new Date(last + 'T12:00:00+08:00').getTime() + 864e5).toISOString().slice(0, 10) : today;
      $('#cs-more').insertAdjacentHTML('beforebegin', `<input class="input" type="date" data-day value="${nx}" style="width:auto">`);
      bindDays(); preview();
    });
    $('#cs-add').addEventListener('click', async (ev) => {
      const p = plan();
      if (p.err) { toast(p.err); return; }
      if (p.slots.length > 60) { toast('一次最多新增 60 個時段，請把每段拉長或分兩次'); return; }
      const a = await askReason(`新增 ${p.slots.length} 個繳費時段`, '新增繳費時段');
      if (!a) return;
      await busy(ev.target, async () => {
        for (const [d, x, y] of p.slots) {
          await call('gs_admin_save_cash_session', { p: { starts_at: fromLocal(d + 'T' + hm(x)), ends_at: fromLocal(d + 'T' + hm(y)), place: val('cs-p'), note: val('cs-n') }, p_reason: a.reason });
        }
        toast(`已新增 ${p.slots.length} 個時段`); route();
      });
    });
    const off = $('#cs-off'); if (off) off.addEventListener('click', () => { A.csShowOff = !A.csShowOff; route(); });
    $$('[data-edit]').forEach((b) => b.addEventListener('click', () => {
      const c = list.find((x) => x.id === b.dataset.edit), box = $('#cs-edit');
      const loc = (t) => toLocal(t);  // YYYY-MM-DDTHH:MM（台北時間）
      box.innerHTML = `<div class="note-box" style="margin-top:14px"><h4 class="h3" style="margin:0 0 10px;font-size:15px">修改時段：${e(slot(c))}</h4>${c.booked ? `<p class="small" style="margin:0 0 10px">有 <b>${c.booked} 筆</b>訂單選了這個時段。改時間後，他們的訂單頁會顯示新時間，但之前的確認信寫的是舊時間，建議私訊通知。</p>` : ''}<div class="grid3">
${field('ce-d', '日期', `<input class="input" id="ce-d" type="date" value="${loc(c.starts_at).slice(0, 10)}">`)}${field('ce-a', '開始', `<input class="input" id="ce-a" type="time" value="${loc(c.starts_at).slice(11, 16)}">`)}${field('ce-b', '結束', `<input class="input" id="ce-b" type="time" value="${loc(c.ends_at).slice(11, 16)}">`)}
${field('ce-p', '地點', inp('ce-p', c.place, 'maxlength="60"'))}${field('ce-n', '說明（選填）', inp('ce-n', c.note || '', 'maxlength="200"'))}</div>
<div style="display:flex;gap:10px;margin-top:12px"><button type="button" class="btn-s" id="ce-ok">儲存修改</button><button type="button" class="btn-s quiet" id="ce-x">取消</button></div></div>`;
      $('#ce-x').addEventListener('click', () => { box.innerHTML = ''; });
      $('#ce-ok').addEventListener('click', async (ev) => {
        const d = val('ce-d');
        if (!d || !(mm(val('ce-b')) > mm(val('ce-a')))) { toast('請填日期，「結束」要比「開始」晚'); return; }
        const a = await askReason('修改繳費時段', c.booked ? '時段調整（會私訊通知選了的人）' : '時段調整');
        if (a) await busy(ev.target, async () => { await call('gs_admin_save_cash_session', { p: { id: c.id, starts_at: fromLocal(d + 'T' + val('ce-a')), ends_at: fromLocal(d + 'T' + val('ce-b')), place: val('ce-p'), note: val('ce-n') }, p_reason: a.reason }); toast('已修改'); route(); });
      });
      box.scrollIntoView({ block: 'nearest' });
    }));
    $$('[data-tog]').forEach((b) => b.addEventListener('click', async () => {
      const c = list.find((x) => x.id === b.dataset.tog), on = b.dataset.on !== 'true';
      const a = await askReason(on ? '恢復這個時段' : (c.due_orders ? `停用這個時段（有 ${c.due_orders} 筆還沒付款的訂單選了它，停用後他們的訂單頁會請他們改選，建議也私訊通知）` : '停用這個時段'), on ? '恢復時段' : '時段取消');
      if (a) await busy(b, async () => { await call('gs_admin_save_cash_session', { p: { id: c.id, starts_at: c.starts_at, ends_at: c.ends_at, active: on }, p_reason: a.reason }); route(); });
    }));
    // v4：某個時段會來的人（排班用）
    $$('[data-roster]').forEach((b) => b.addEventListener('click', async () => {
      const id = b.dataset.roster || null, c = id ? list.find((x) => x.id === id) : null;
      const rows = id ? await busy(b, () => call('gs_admin_cash_roster', { p_session: id })) : loose;
      if (!rows) return;
      const title = c ? `${slot(c)}・${c.place}` : '還沒選時段，或選的時段已經停用、過了';
      const text = [title, ...rows.map((r, i) => `${i + 1}. ${r.order_no} ${r.buyer_name} ${r.phone} ${r.qty} 條 ${['pending', 'reported'].includes(r.status) ? '應收 ' + money(r.balance) : r.status_label}`)].join('\n');
      const box = $('#cs-roster');
      box.innerHTML = `<h4 class="h3" style="margin:18px 0 10px;font-size:15px">${e(title)}：${rows.length} 筆、${rows.reduce((a, r) => a + r.qty, 0)} 條</h4>
${rows.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>訂單</th><th>姓名</th><th>手機</th><th class="r">條數</th><th class="r">應收</th><th>狀態</th><th></th></tr></thead><tbody>${rows.map((r) => `<tr><td class="num">${e(r.order_no)}</td><td>${e(r.buyer_name)}</td><td class="num">${e(r.phone)}</td><td class="r">${r.qty}</td><td class="r">${money(r.balance)}</td><td>${pill(r.status, r.status_label)}</td>
<td class="r">${can('admin', 'finance') && ['pending', 'reported'].includes(r.status) ? `<button type="button" class="linkbtn" data-rpay="${e(r.order_no)}">收現金</button>` : ''}</td></tr>`).join('')}</tbody></table></div>
<button type="button" class="btn-s quiet" id="cs-copy" style="margin-top:10px">複製名單（貼到排班群組）</button>` : '<p class="small muted">沒有人</p>'}`;
      const cp = $('#cs-copy'); if (cp) cp.addEventListener('click', () => GS.copy(text, cp));
      $$('[data-rpay]', box).forEach((x) => x.addEventListener('click', () => busy(x, async () => { await call('gs_admin_cash_pay', { p_order_no: x.dataset.rpay, p_note: '' }); toast('已收現金'); route(); })));
      box.scrollIntoView({ block: 'nearest' });
    }));
    const go = async () => {
      let v = val('ch-no').trim().toUpperCase(); if (/^[2-9A-HJKMNP-Z]{6}$/.test(v)) v = 'GS-' + v;
      const d = await busy($('#ch-go'), () => call('gs_admin_order_detail', { p_order_no: v }));
      if (!d) return;
      const due = ['pending', 'reported'].includes(d.status);
      $('#ch-res').innerHTML = `<p style="margin-top:12px"><b class="num">${e(d.order_no)}</b>　${e(d.buyer_name)}・${d.qty} 條　${pill(d.status, d.status_label)}</p>${due ? `<p class="big" style="margin:8px 0">應收 ${money(d.balance)}</p><button type="button" class="btn-s" id="ch-ok">收到 ${money(d.balance)} 現金</button>` : ''}`;
      const ok = $('#ch-ok');
      if (ok) ok.addEventListener('click', () => busy(ok, async () => { await call('gs_admin_cash_pay', { p_order_no: d.order_no, p_note: '' }); toast('已收現金'); $('#ch-res').innerHTML = `<p style="margin-top:12px">${e(d.order_no)} 已收 ${money(d.balance)}。</p>`; }));
    };
    $('#ch-go').addEventListener('click', go);
    $('#ch-no').addEventListener('keydown', (ev) => { if (ev.key === 'Enter') go(); });
  }

  // ---------- 開賣設定 ----------
  async function vSales(m) {
    const s = A.settings = await call('gs_admin_get_settings');
    const ov = A.ov || await call('gs_admin_overview');
    const prov = s.provisional || [];
    const stg = (k, label, on) => `<div class="stg"><span><b>${label}</b><span class="sub">${on ? '已標記：' + GS.dt(on) : '還沒標記'}</span></span><button type="button" class="btn-s${on ? ' quiet' : ''}" data-stage="${k}" data-on="${on ? '0' : '1'}">${on ? '撤回' : '標記'}</button></div>`;
    m.innerHTML = page('開賣設定', '改完按最下面的「儲存」，要寫原因。價格和運費只影響之後的新訂單。') + `
<div class="cardx"><h3>訂單進度（同學訂單頁的進度條）</h3><p class="sub">同學看到的是「確認訂單 → 已付款 → 製作中 → 待取貨」。付款是每筆訂單自己的；製作中和到貨是全部一起，在這裡按。標到貨時，會寄到貨通知給已付款的訂單（測試模式只寄測試名單）。</p>
${stg('producing', '製作中（已向廠商下單）', s.producing_at)}${stg('arrived', '到貨（開放領取、開始寄送）', s.arrived_at)}</div>
<div class="cardx"><h3>開賣狀態</h3><p class="sub">「依時間」會照下面的開放和截止時間自動開關；測試模式開著時一律開放。</p>
<div class="seg" role="radiogroup" aria-label="開賣狀態">${[['auto', '依時間'], ['open', '強制開放'], ['paused', '暫停接單'], ['closed', '強制截止']].map(([k, n]) => `<label><input type="radio" name="ss" value="${k}"${s.sales_state === k ? ' checked' : ''}><span>${n}</span></label>`).join('')}</div>
<div class="grid2" style="margin-top:14px">${field('s-open', '開放預購（台北時間）', `<input class="input" id="s-open" type="datetime-local" value="${toLocal(s.preorder_open_at)}">`)}${field('s-close', '預購截止（台北時間）', `<input class="input" id="s-close" type="datetime-local" value="${toLocal(s.preorder_close_at)}">`)}</div>
${field('s-pm', '暫停接單時給同學看的說明', area('s-pm', s.pause_message, 'rows="2" maxlength="300" placeholder="例如：系統維護到晚上 8 點，已經下單的人可以照常查訂單"'))}</div>
<div class="cardx"><h3>價格和數量</h3><div class="grid3">
${field('s-pm1', '會費優惠價', `<input class="input" id="s-pm1" type="number" min="0" value="${s.price_member}">`)}${field('s-pg', '一般價（頁面上叫優惠價）', `<input class="input" id="s-pg" type="number" min="0" value="${s.price_general}">`)}${field('s-fee', '寄送運費（每筆）', `<input class="input" id="s-fee" type="number" min="0" value="${s.shipping_fee}">`)}
${field('s-th', '成團門檻（條）', `<input class="input" id="s-th" type="number" min="0" value="${s.threshold}">`)}${field('s-max', '每筆最多幾條', `<input class="input" id="s-max" type="number" min="1" max="200" placeholder="不限" value="${s.max_qty_per_order == null ? '' : s.max_qty_per_order}">`, '空白＝不限（系統另有每筆 200 條的保險上限）')}</div>
${sw('s-mem', s.member_price_enabled, '提供會費優惠價', '關掉後下單頁不顯示繳會費同學的學號欄位，全部一般價')}${sw('s-prog', s.show_progress, '在預購頁公開成團進度', '顯示目前已付款的條數')}
${field('s-ppct', '付款條數到門檻的幾 % 才顯示進度條', `<input class="input" id="s-ppct" type="number" min="0" max="100" value="${s.progress_min_pct}">`, '開賣第一天的「0／300」反而讓人猶豫；0＝一開始就顯示')}</div>
<div class="cardx"><h3>會費名單比對</h3><p class="sub">同學按「看訂單摘要」時，伺服器先比對會費名單（要過人機驗證），回傳只說符合或不符合。學號和姓名都對得上就是會費優惠價，領取時不用看學生證。</p><div class="grid3">
${field('s-mmax', '一筆最多填幾位繳會費同學', `<input class="input" id="s-mmax" type="number" min="1" max="50" value="${s.max_members_per_order}">`)}${field('s-mph', '同一網路每小時最多比對幾位', `<input class="input" id="s-mph" type="number" min="1" max="200" value="${s.member_check_per_hour}">`, '學校 Wi-Fi 很多人共用一個對外網路；開賣當天如果有人被擋，可以調高')}</div>
${sw('s-mrev', s.member_check_reveal, '逐位顯示誰符合', '關掉＝只說「幾位符合」，不說是誰（比較保護隱私，但打錯字的人不知道是誰錯）')}${sw('s-mcap', s.member_check_need_captcha, '沒通過人機驗證就不比對', '建議開著；Turnstile 還沒設定前，正式模式的會費優惠價都會比對不到')}</div>
<div class="cardx"><h3>領取和付款方式</h3><div class="grid2"><div>${sw('s-pick', s.pickup_enabled, '到辦公室領取')}${sw('s-ship', s.ship_enabled, '7-11 寄送')}</div><div>${sw('s-tr', s.transfer_enabled, '轉帳')}${sw('s-cash', s.cash_enabled, '到辦公室付現金')}</div></div></div>
<div class="cardx"><h3>付款期限和自動取消</h3><div class="grid3">
${field('s-hold', '轉帳保留天數', `<input class="input" id="s-hold" type="number" min="1" max="30" value="${s.transfer_hold_days}">`, '下單後幾天內要轉帳')}${field('s-cw', '對帳工作天', `<input class="input" id="s-cw" type="number" min="1" max="30" value="${s.confirm_workdays}">`, '頁面寫「幾個工作天內確認」')}${field('s-grace', '自動取消前的緩衝（小時）', `<input class="input" id="s-grace" type="number" min="0" max="240" value="${s.auto_cancel_grace_hours}">`)}</div>
${sw('s-ac', s.auto_cancel, '逾期沒付款自動取消', '付款期限一到先寄提醒信；過了緩衝時間、而且匯入過涵蓋那段時間的郵局明細、沒有金額相同的待處理款項，才會取消')}
<div class="grid2">${field('s-clw', '已回報但查不到款項：涵蓋回報後幾個工作天才列進「待取消」', `<input class="input" id="s-clw" type="number" min="1" max="30" value="${s.cancel_list_workdays}">`)}${field('s-hol', '國定假日（算工作天時跳過）', inp('s-hol', (s.holidays || []).join(', '), 'placeholder="2027-01-01, 2027-02-05"'), '日期用逗號分開')}</div>${sw('s-rep', s.report_sets_reported, '同學回報轉帳後改成「已回報」', '已回報的不會被自動取消（規格做法）；關掉＝露天電影院做法，只更新末五碼')}</div>
<div class="cardx"><h3>頁面標「暫定」的項目</h3><p class="sub">勾起來的值，預購頁會在旁邊加「（暫定）」。</p>${[['preorder_open_at', '開放時間'], ['preorder_close_at', '截止時間'], ['ship_info_deadline', '寄送資料截止日'], ['pickup_from', '開始領取日']].map(([k, n]) => `<label class="switch"><input type="checkbox" data-prov="${k}"${prov.includes(k) ? ' checked' : ''}><span><b>${n}</b></span></label>`).join('')}</div>
<div class="cardx"><h3>防灌單</h3><div class="grid2">${field('s-ip1', '同一網路每小時下單上限（有通過人機驗證）', `<input class="input" id="s-ip1" type="number" min="1" value="${s.order_ip_limit_per_hour}">`, '學校 Wi-Fi 很多人共用一個對外網路，不要設太低')}${field('s-ip2', '沒通過人機驗證的上限', `<input class="input" id="s-ip2" type="number" min="1" value="${s.order_ip_limit_unverified}">`)}</div></div>
<div class="cardx"><h3>會費名單</h3><p class="sub">目前有 ${ov.members_loaded} 位繳會費同學的雜湊值。名單在會長電腦上用 tools/member_hash.py 轉成雜湊 JSON 後從這裡匯入；名單原文和金鑰都不會上傳。</p>
<div class="grid3">${field('mh-term', '學期', inp('mh-term', '115-1', 'maxlength="20"'))}<div class="f"><span class="lab">匯入方式</span>${sw('mh-rep', false, '取代舊名單', '刪掉這次名單裡沒有、而且還沒用過的舊資料')}</div><div class="f"><span class="lab">檔案</span><input type="file" id="mh-file" accept=".json,application/json"></div></div></div>
<div class="cardx"><h3>測試模式</h3><p class="sub">開著的時候，所有新訂單都是測試訂單、可以模擬付款、預購頁上方會標「試營運」。正式開賣前：先清掉測試訂單，再關掉這裡。</p>${sw('s-test', s.test_mode, '測試模式')}
${s.test_mode && ov.test_orders ? `<button type="button" class="btn-s danger" id="s-purge" style="margin-top:6px">清掉全部測試訂單（${ov.test_orders} 筆）</button>` : ''}</div>
<div class="savebar"><span class="msg" id="s-msg"></span><button type="button" class="btn-s" id="s-save">儲存</button></div>`;
    $$('[data-stage]').forEach((b) => b.addEventListener('click', async () => {
      const k = b.dataset.stage, on = b.dataset.on === '1';
      const title = on ? (k === 'arrived' ? '標成到貨（會寄到貨通知給已付款的訂單，寄出的信收不回來）' : '標成製作中') : (k === 'arrived' ? '撤回到貨' : '撤回製作中');
      const a = await askReason(title, on ? (k === 'arrived' ? '廠商交貨' : '已向廠商下單') : '標錯了');
      if (a) await busy(b, async () => { const r = await call('gs_admin_set_stage', { p_stage: k, p_on: on, p_reason: a.reason }); toast(r.mails ? `已標記，排了 ${r.mails} 封到貨通知` : '已標記'); route(); });
    }));
    $('#mh-file').addEventListener('change', async (ev) => {
      const f = ev.target.files[0]; if (!f) return;
      let rows; try { rows = JSON.parse(await f.text()); if (!Array.isArray(rows)) rows = rows.rows; } catch (er) { GS.say('讀不懂這個檔案，請用 tools/member_hash.py 產生的 JSON'); return; }
      const a = await askReason(`匯入 ${rows.length} 位繳會費同學的雜湊`, '匯入會費名單');
      if (!a) return;
      await busy(null, async () => { const r = await call('gs_admin_import_member_hashes', { p_rows: rows, p_term: val('mh-term'), p_replace: val('mh-rep') }); toast(`新增 ${r.new}、更新 ${r.updated}、刪除 ${r.deleted}；共 ${r.total} 位`); route(); });
    });
    const pg = $('#s-purge'); if (pg) pg.addEventListener('click', () => purgeTest(pg));
    $('#s-save').addEventListener('click', async (ev) => {
      const n = (id) => Number(val(id));
      const want = {
        sales_state: ($('input[name=ss]:checked') || {}).value, preorder_open_at: fromLocal(val('s-open')), preorder_close_at: fromLocal(val('s-close')), pause_message: val('s-pm'),
        price_member: n('s-pm1'), price_general: n('s-pg'), shipping_fee: n('s-fee'), threshold: n('s-th'), max_qty_per_order: val('s-max') === '' ? null : n('s-max'),
        member_price_enabled: val('s-mem'), show_progress: val('s-prog'), pickup_enabled: val('s-pick'), ship_enabled: val('s-ship'), transfer_enabled: val('s-tr'), cash_enabled: val('s-cash'),
        transfer_hold_days: n('s-hold'), confirm_workdays: n('s-cw'), auto_cancel_grace_hours: n('s-grace'), auto_cancel: val('s-ac'), report_sets_reported: val('s-rep'),
        order_ip_limit_per_hour: n('s-ip1'), order_ip_limit_unverified: n('s-ip2'), test_mode: val('s-test'),
        progress_min_pct: n('s-ppct'), max_members_per_order: n('s-mmax'), member_check_per_hour: n('s-mph'), member_check_reveal: val('s-mrev'), member_check_need_captcha: val('s-mcap'),
        cancel_list_workdays: n('s-clw'), holidays: val('s-hol').split(/[,，\s]+/).map((x) => x.trim()).filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x)),
        provisional: $$('[data-prov]').filter((x) => x.checked).map((x) => x.dataset.prov),
      };
      const p = {};
      Object.keys(want).forEach((k) => {
        const a = want[k], b = s[k];
        const same = k.endsWith('_at') ? (a ? new Date(a).getTime() : null) === (b ? new Date(b).getTime() : null) : JSON.stringify(a) === JSON.stringify(b == null ? '' : b) || (Array.isArray(a) && JSON.stringify([...a].sort()) === JSON.stringify([...(b || [])].sort()));
        if (!same) p[k] = a;
      });
      if (!Object.keys(p).length) { $('#s-msg').textContent = '沒有改動'; return; }
      if ('test_mode' in p && !p.test_mode && !(await GS.ask('關掉測試模式後，新訂單就是正式訂單、會真的收錢。確定要關？', '關掉測試模式'))) return;
      if ('test_mode' in p && p.test_mode && !(await GS.ask('打開測試模式後，新訂單都會變成測試訂單（正式開賣期間不要開）。確定？', '打開'))) return;
      const a = await askReason(`儲存 ${Object.keys(p).length} 項設定`, '');
      if (!a) return;
      await busy(ev.target, async () => { A.settings = await call('gs_admin_update_settings', { p, p_reason: a.reason }); A.ov = null; toast('已儲存'); route(); });
    });
  }

  // ---------- 收款和領取 ----------
  async function vMoney(m) {
    const s = A.settings = await call('gs_admin_get_settings');
    const ct = s.content || {};
    m.innerHTML = page('收款和領取', '收款帳號只存在資料庫，不會出現在操作紀錄；同學在訂單頁看得到。') + `
<div class="cardx"><h3>收款帳號</h3><div class="grid2">
${field('m-bn', '銀行', inp('m-bn', s.bank_name, 'maxlength="40"'))}${field('m-bc', '銀行代碼', inp('m-bc', s.bank_code, 'maxlength="10" inputmode="numeric"'))}
${field('m-an', '帳號', inp('m-an', s.account_no, 'maxlength="20" inputmode="numeric" autocomplete="off"'), '郵局 14 碼，只填數字')}${field('m-am', '戶名', inp('m-am', s.account_name, 'maxlength="60"'))}</div>
${field('m-ci', '聯絡方式（顯示在頁面）', inp('m-ci', s.contact_info, 'maxlength="200"'))}</div>
<div class="cardx"><h3>領取</h3><div class="grid2">${field('m-pf', '開始領取日', `<input class="input" id="m-pf" type="date" value="${e(s.pickup_from || '')}">`)}<div></div></div>
${field('m-pi', '領取方式的說明（下單頁）', area('m-pi', ct.pickup_info, `rows="2" maxlength="500" placeholder="留空就用預設：預計 2/15（一）起，帶領取碼來拿。"`), '時間、地點有變就改這裡')}</div>
<div class="cardx"><h3>寄送</h3><div class="grid2">${field('m-sd', '寄送資料確認截止日', `<input class="input" id="m-sd" type="date" value="${e(s.ship_info_deadline || '')}">`, '這天之後同學不能自己改門市')}${field('m-dp', '個資刪除期限', `<input class="input" id="m-dp" type="date" value="${e(s.data_purge_by || '')}">`)}</div>
${field('m-si', '寄送方式的說明（下單頁）', area('m-si', ct.ship_info, 'rows="2" maxlength="500" placeholder="留空就用預設：寒假寄出。"'))}</div>
<div class="cardx"><h3>到辦公室付現金</h3>${field('m-ci2', '現金付款的說明（下單頁）', area('m-ci2', ct.cash_info, 'rows="2" maxlength="500" placeholder="留空就用預設：{時段}，預購截止前付清。"'), '寫 {時段} 會自動換成最近兩個繳費時段；時段在「現金」頁新增或修改')}
<p class="small muted" style="margin-top:8px">要暫停現金付款：到「開賣設定」關掉「到辦公室付現金」。</p></div>
<div class="savebar"><span class="msg" id="m-msg"></span><button type="button" class="btn-s" id="m-save">儲存</button></div>`;
    $('#m-save').addEventListener('click', async (ev) => {
      const p = {}, want = { bank_name: val('m-bn'), bank_code: val('m-bc'), account_no: val('m-an'), account_name: val('m-am'), contact_info: val('m-ci'), pickup_from: val('m-pf'), ship_info_deadline: val('m-sd'), data_purge_by: val('m-dp') };
      Object.keys(want).forEach((k) => { if ((want[k] || '') !== (s[k] || '')) p[k] = want[k]; });
      const c = {};
      if ((val('m-pi') || '') !== (ct.pickup_info || '')) c.pickup_info = val('m-pi') || null;
      if ((val('m-si') || '') !== (ct.ship_info || '')) c.ship_info = val('m-si') || null;
      if ((val('m-ci2') || '') !== (ct.cash_info || '')) c.cash_info = val('m-ci2') || null;
      if (!Object.keys(p).length && !Object.keys(c).length) { $('#m-msg').textContent = '沒有改動'; return; }
      const a = await askReason('儲存收款和領取設定', '');
      if (!a) return;
      await busy(ev.target, async () => {
        if (Object.keys(p).length) await call('gs_admin_update_settings', { p, p_reason: a.reason });
        if (Object.keys(c).length) await call('gs_admin_update_content', { p: c, p_reason: a.reason });
        A.ov = null; toast('已儲存'); route();
      });
    });
  }

  // ---------- 頁面內容 ----------
  // 留空＝用預設文字（預設是 assets/config.js 和頁面程式裡的文字）
  const D = JSON.parse(JSON.stringify({ product: C.product, seller: C.seller, pending: C.pending, survey: C.survey, texts: C.texts }));
  // 12/8 23:03 會長：價格區和表單的文字要可以在後台調整
  const TF = [['general', '390 的叫法'], ['member', '340 的叫法'], ['marketLabel', '市價那一列的標題'], ['marketPrice', '市價金額（填「無」就不顯示這一列）'], ['marketNote', '市價後面的說明'], ['marketStrike', '市價劃線（「是」＝劃線，「否」＝不劃線）'],
    ['generalNote', '優惠價那一列的說明'], ['memberNote', '會費優惠價那一列的說明'], ['heroMemberNote', '第一屏價格旁邊的小字'], ['formMember', '表單：會費優惠價旁邊的說明'], ['formMemberInfoLabel', '表單：「怎麼算有繳會費」那一行的開頭'], ['formMemberRule', '表單：怎麼填的說明'], ['formNoMember', '表單：不提供會費優惠價時的說明']];
  const TF_AREA = ['formMember', 'formMemberRule', 'formNoMember', 'memberNote'];
  const PF = [['name', '正式品名'], ['style', '款式'], ['styleNote', '款式補充'], ['size', '尺寸'], ['material', '材質'], ['embroidery', '刺繡方式'], ['origin', '產地'], ['care', '洗滌和保養'], ['license', '校徽授權'], ['imageNote', '示意圖說明（寫進預購須知）']];
  const SF = [['name', '賣方名稱'], ['representative', '代表人'], ['address', '地址'], ['phone', '電話'], ['email', 'Email'], ['instagram', 'IG 帳號'], ['instagramUrl', 'IG 網址']];
  const NF = [['resultDays', '截止後幾天內公布成團結果'], ['latestDelivery', '最晚交貨日'], ['refundFeeNote', '退款手續費說明'], ['retentionDays', '個資保存天數'], ['exchangeMethod', '瑕疵品換貨方式']];
  const IMG = [['still', '主圖（正面）', 'assets/img/still.webp'], ['emblem', '校徽近看', 'assets/img/close-emblem.webp'], ['name', '校名近看', 'assets/img/close-name.webp'], ['studio', '3D 示意圖', 'assets/img/studio.webp']];
  const htmlText = (h) => { const d = document.createElement('div'); d.innerHTML = h.replace(/<\/(p|li|dd|dt|h3)>/g, '\n').replace(/<br\s*\/?>/g, '\n'); return d.textContent.replace(/\n{3,}/g, '\n\n').trim(); };
  async function vContent(m) {
    const s = A.settings = await call('gs_admin_get_settings');
    const cat = await GS.api.catalog();
    const ct = s.content || {};
    const g = (grp, k) => (ct[grp] && ct[grp][k] != null ? ct[grp][k] : '');
    const groupFields = (grp, list) => `<div class="grid2">${list.map(([k, n]) => field(`c-${grp}-${k}`, n, k === 'imageNote' || k === 'style' || TF_AREA.includes(k) ? area(`c-${grp}-${k}`, g(grp, k), `rows="3" maxlength="1500" placeholder="${e(D[grp][k] || '待補')}"`) : inp(`c-${grp}-${k}`, g(grp, k), `maxlength="300" placeholder="${e(D[grp][k] == null ? '待補' : D[grp][k])}"`))).join('')}</div>`;
    const terms = GS.termsList(cat).filter((t) => !/^t-x/.test(t.id));
    const ov = ct.terms_override || {};
    m.innerHTML = page('頁面內容', '欄位留空＝用預設文字（灰色提示字）。文字都是純文字，空一行是新段落。存檔後預購頁重新整理就會看到。', '<a class="btn-s ghost" href="../index.html" target="_blank" rel="noopener">開預購頁對照</a>') + `
<div class="cardx"><h3>標題、說明、公告</h3>
${field('c-title', '商品標題（三個版本的大標題）', inp('c-title', ct.title, 'maxlength="60" placeholder="政大美式畢業領巾"'))}
${field('c-lede', '首屏說明', area('c-lede', ct.lede, 'rows="2" maxlength="400" placeholder="1,240 份問卷選出來的這一條：品牌藍底、白色刺繡，左邊英文圓形校徽，右邊書法校名。"'))}
${field('c-ann', '公告（頁面最上方一列，留空就不顯示）', inp('c-ann', ct.announcement, 'maxlength="300" placeholder="例如：12/20 晚上 10 點系統維護 10 分鐘"'))}</div>
<div class="cardx"><h3>價格區和表單的文字</h3><p class="sub">留空＝用灰色的預設文字；填「無」＝不顯示那一段。文字裡可以放 {預購價}、{會費優惠價}（兩種價格的叫法），{預購價金額}、{會費優惠價金額}、{運費}（開賣設定裡的金額），會自動換成實際的字（舊的 {優惠價}、{優惠價金額} 也可以）。價格本身在「開賣設定」改。這些文字大家都看得到。</p>${groupFields('texts', TF)}${field('c-minfo', '表單：怎麼算有繳會費（接在上面那個開頭後面）', area('c-minfo', ct.member_info, 'rows="2" maxlength="400" placeholder="還沒填時顯示「哪一學期、在哪裡繳的會費，待公布」；例如：115-1 學期有繳學生會會費的同學（學生會官網或會辦繳的都算）"'))}</div>
<div class="cardx"><h3>圖片</h3><p class="sub">${GS.api.isTest ? '測試環境不能上傳，只能貼網址。' : '上傳的圖存在 Supabase（公開網址）；建議正方形、寬 1100 像素以上、WebP 或 JPG。'}結單前換成廠商打樣的實物照片。</p>
<div class="imgs">${IMG.map(([k, n, def]) => { const cur = (ct.images || {})[k] || ''; return `<figure><img src="${e(cur || '../' + def)}" alt="${e(n)}" id="ci-p-${k}"><figcaption><b>${n}</b><input class="input" id="ci-${k}" value="${e(cur)}" placeholder="預設圖" style="height:38px;font-size:13px">${GS.api.isTest ? '' : `<label class="btn-s quiet" style="cursor:pointer">上傳<input type="file" accept="image/webp,image/png,image/jpeg" data-upimg="${k}" hidden></label>`}</figcaption></figure>`; }).join('')}</div></div>
<div class="cardx"><h3>商品資訊</h3><p class="sub">商品資訊是契約的一部分，改之前先確認。</p>${groupFields('product', PF)}</div>
<div class="cardx"><h3>賣方資訊（消保法第 18 條）</h3>${groupFields('seller', SF)}</div>
<div class="cardx"><h3>預購規則裡待補的值</h3>${groupFields('pending', NF)}</div>
<div class="cardx"><h3>調查數字</h3><div class="grid3">${[['responses', '問卷份數'], ['navyPct', '品牌藍 %'], ['whitePct', '白色刺繡 %'], ['circEnPct', '英文圓形校徽 %'], ['calliPct', '書法校名 %']].map(([k, n]) => field(`c-sv-${k}`, n, `<input class="input" id="c-sv-${k}" type="number" step="0.1" value="${e(g('survey', k))}" placeholder="${e(D.survey[k])}">`)).join('')}</div></div>
<div class="cardx"><h3>常見問題</h3><p class="sub">${(ct.faq || []).length ? '目前用的是後台寫的版本。' : '目前用預設的 9 題（價格、門檻、日期會自動帶入）。要改的話先按「用預設內容開始編輯」，改完存檔後就固定成這裡的文字。'}</p>
<div class="rows" id="c-faq"></div><div class="actrow"><button type="button" class="btn-s quiet" id="c-faq-add">加一題</button><button type="button" class="btn-s quiet" id="c-faq-def">用預設內容開始編輯</button>${(ct.faq || []).length ? '<button type="button" class="btn-s quiet" id="c-faq-clear">恢復預設</button>' : ''}</div></div>
<div class="cardx"><h3>時程</h3><p class="sub">${(ct.timeline || []).length ? '目前用的是後台寫的版本。' : '目前依預購起訖和領取日自動產生。'}</p>
<div class="rows" id="c-tl"></div><div class="actrow"><button type="button" class="btn-s quiet" id="c-tl-add">加一列</button>${(ct.timeline || []).length ? '<button type="button" class="btn-s quiet" id="c-tl-clear">恢復自動產生</button>' : ''}</div></div>
<div class="cardx"><h3>預購須知</h3><p class="sub">每一節可以整段改寫；沒改的節照預設（日期、價格會自動帶入）。法律相關的文字，改之前先請懂法律的人看過。</p>
${terms.map((t) => `<details class="acc"${ov[t.id] ? ' open' : ''}><summary><span class="q">${e(t.title)}</span><span class="s">${ov[t.id] ? '已改寫' : '預設'}</span></summary><div class="body">
${area('c-t-' + t.id, ov[t.id] || '', `rows="8" data-term="${t.id}" placeholder="${e(htmlText(t.html))}"`)}<div class="actrow" style="margin-top:8px"><button type="button" class="btn-s quiet" data-tcopy="${t.id}">把預設文字放進來再改</button></div></div></details>`).join('')}
<h4 class="h3" style="margin:18px 0 8px;font-size:15px">另外加的節</h4><div class="rows" id="c-tx"></div><button type="button" class="btn-s quiet" id="c-tx-add">加一節</button></div>
<div class="cardx"><h3>其他</h3>
${field('c-priv', '個資告知最後補充一段（選填）', area('c-priv', ct.privacy_extra, 'rows="2" maxlength="2000"'))}
${field('c-disc', '頁尾的授權和示意圖說明', area('c-disc', ct.image_disclosure, 'rows="2" maxlength="2000" placeholder="政大校徽和校名依學校授權使用；頁面上的領巾圖都是示意圖。"'))}
${field('c-ga', 'Google Analytics 的 Google 代碼 ID（選填）', inp('c-ga', ct.ga4_id, 'maxlength="20" placeholder="GTM-XXXXXXX" autocapitalize="characters" spellcheck="false"'), '填了才會載入 GA（GTM- 開頭的 Google 代碼；舊的 G- 評估 ID 也可以）。只記錄頁面網址、來源標記和固定的事件代號，不送姓名、手機、Email、訂單編號；個資告知會自動加一句說明。在 GA 的「管理 → 資料串流 → 查看代碼操作說明」可以找到')}
${field('c-foot', '頁尾補充（選填）', inp('c-foot', ct.footer_note, 'maxlength="300"'))}</div>
<div class="savebar"><span class="msg" id="c-msg"></span><button type="button" class="btn-s" id="c-save">儲存頁面內容</button></div>`;

    // 清單編輯器
    const rowsEd = (box, list, keys) => {
      const el = $(box);
      const draw = () => {
        el.innerHTML = list.map((x, i) => `<div class="row">${keys.map(([k, n, big]) => (big ? area(`r-${box.slice(1)}-${i}-${k}`, x[k], `rows="3" aria-label="${n}" placeholder="${n}"`) : inp(`r-${box.slice(1)}-${i}-${k}`, x[k], `aria-label="${n}" placeholder="${n}"`))).join('')}
<div class="tools"><button type="button" class="linkbtn" data-up="${i}"${i ? '' : ' disabled'}>上移</button>　<button type="button" class="linkbtn" data-del="${i}">刪掉</button></div></div>`).join('') || '<p class="small muted">（沒有）</p>';
        $$('input,textarea', el).forEach((f) => f.addEventListener('input', () => { const [, , i, k] = f.id.match(/^r-(.+)-(\d+)-(\w+)$/); list[+i][k] = f.value; }));
        $$('[data-del]', el).forEach((b) => b.addEventListener('click', () => { list.splice(+b.dataset.del, 1); draw(); }));
        $$('[data-up]', el).forEach((b) => b.addEventListener('click', () => { const i = +b.dataset.up; [list[i - 1], list[i]] = [list[i], list[i - 1]]; draw(); }));
      };
      draw();
      return { list, draw, add: (x) => { list.push(x); draw(); }, set: (l) => { list.splice(0, list.length, ...l); draw(); } };
    };
    const faq = rowsEd('#c-faq', JSON.parse(JSON.stringify(ct.faq || [])), [['q', '問題'], ['a', '回答', true]]);
    const tl = rowsEd('#c-tl', JSON.parse(JSON.stringify(ct.timeline || [])), [['when', '時間（例如 12/15（一））'], ['what', '事件']]);
    const tx = rowsEd('#c-tx', JSON.parse(JSON.stringify(ct.terms_extra || [])), [['title', '節名'], ['body', '內容', true]]);
    const faqTouched = { v: false };
    $('#c-faq-add').addEventListener('click', () => { faqTouched.v = true; faq.add({ q: '', a: '' }); });
    $('#c-faq-def').addEventListener('click', () => { faqTouched.v = true; faq.set(GS.Info.faqDefaults(cat).map(([q, a]) => ({ q, a: htmlText(a) }))); });
    const fc = $('#c-faq-clear'); if (fc) fc.addEventListener('click', () => { faqTouched.v = true; faq.set([]); });
    $('#c-tl-add').addEventListener('click', () => tl.add({ when: '', what: '' }));
    const tc = $('#c-tl-clear'); if (tc) tc.addEventListener('click', () => tl.set([]));
    $('#c-tx-add').addEventListener('click', () => tx.add({ title: '', body: '' }));
    $$('[data-tcopy]').forEach((b) => b.addEventListener('click', () => { const t = $('#c-t-' + b.dataset.tcopy); t.value = t.placeholder; t.focus(); }));
    // 圖片
    IMG.forEach(([k]) => $('#ci-' + k).addEventListener('change', () => { $('#ci-p-' + k).src = $('#ci-' + k).value || $('#ci-p-' + k).src; }));
    $$('[data-upimg]').forEach((f) => f.addEventListener('change', async () => {
      const file = f.files[0]; if (!file) return;
      if (file.size > 5 * 1024 * 1024) { GS.say('圖片要小於 5 MB'); return; }
      await busy(f.closest('label'), async () => {
        const ext = { 'image/webp': 'webp', 'image/png': 'png', 'image/jpeg': 'jpg' }[file.type] || 'webp';
        const path = `img/${f.dataset.upimg}-${Date.now()}.${ext}`;
        const { error } = await sb.storage.from('gs-public').upload(path, file, { contentType: file.type, upsert: false, cacheControl: '31536000' });
        if (error) throw new Error('上傳失敗：' + error.message);
        const url = sb.storage.from('gs-public').getPublicUrl(path).data.publicUrl;
        $('#ci-' + f.dataset.upimg).value = url; $('#ci-p-' + f.dataset.upimg).src = url;
        toast('已上傳，記得按「儲存頁面內容」');
      });
    }));
    $('#c-save').addEventListener('click', async (ev) => {
      const p = {};
      const txt = (k, id) => { const v = (val(id) || '').trim(); if (v !== (ct[k] || '')) p[k] = v || null; };
      txt('title', 'c-title'); txt('lede', 'c-lede'); txt('announcement', 'c-ann'); txt('privacy_extra', 'c-priv'); txt('image_disclosure', 'c-disc'); txt('footer_note', 'c-foot'); txt('ga4_id', 'c-ga'); txt('member_info', 'c-minfo');
      [['product', PF], ['seller', SF], ['pending', NF], ['texts', TF]].forEach(([grp, list]) => {
        const o = {}; let ch = false;
        list.forEach(([k]) => { const v = (val(`c-${grp}-${k}`) || '').trim(); if (v !== String(g(grp, k))) { o[k] = v || null; ch = true; } });
        if (ch) p[grp] = o;
      });
      const sv = {}; let svc = false;
      ['responses', 'navyPct', 'whitePct', 'circEnPct', 'calliPct'].forEach((k) => { const v = val('c-sv-' + k); if (String(v) !== String(g('survey', k))) { sv[k] = v === '' ? null : Number(v); svc = true; } });
      if (svc) p.survey = sv;
      const im = {}; let imc = false;
      IMG.forEach(([k]) => { const v = (val('ci-' + k) || '').trim(); if (v !== ((ct.images || {})[k] || '')) { im[k] = v || null; imc = true; } });
      if (imc) p.images = im;
      const clean = (l, a) => l.filter((x) => (x[a] || '').trim());
      if (JSON.stringify(clean(faq.list, 'q')) !== JSON.stringify(ct.faq || [])) p.faq = clean(faq.list, 'q');
      if (JSON.stringify(clean(tl.list, 'when')) !== JSON.stringify(ct.timeline || [])) p.timeline = clean(tl.list, 'when');
      if (JSON.stringify(clean(tx.list, 'title')) !== JSON.stringify(ct.terms_extra || [])) p.terms_extra = clean(tx.list, 'title');
      const to = {};
      $$('[data-term]').forEach((t) => { if (t.value.trim()) to[t.dataset.term] = t.value.trim(); });
      if (JSON.stringify(to) !== JSON.stringify(ov)) p.terms_override = to;
      if (!Object.keys(p).length) { $('#c-msg').textContent = '沒有改動'; return; }
      const a = await askReason(`儲存頁面內容（${Object.keys(p).length} 項）`, '');
      if (!a) return;
      await busy(ev.target, async () => { await call('gs_admin_update_content', { p, p_reason: a.reason }); toast('已儲存，預購頁重新整理就會看到'); route(); });
    });
  }

  // ---------- 幹部 ----------
  async function vStaff(m) {
    const r = await call('gs_admin_staff');
    const have = new Set(r.staff.map((x) => x.user_id));
    const byId = Object.fromEntries(r.candidates.map((c) => [c.user_id, c]));
    m.innerHTML = page('幹部', '管理員：全部功能。財務：訂單、對帳、現金、退款、匯出、領取。掃碼：只能查單和登記領取。') + `
<div class="cardx"><h3>有預購後台權限的人</h3><div class="tbl-wrap"><table class="tbl"><thead><tr><th>姓名</th><th>部門・職位</th><th>角色</th><th></th></tr></thead><tbody>
${r.staff.map((x) => { const c = byId[x.user_id] || {}; return `<tr><td>${e(x.display_name || c.name || '（未命名）')}${x.user_id === r.me ? '<span class="sub">你自己</span>' : ''}</td><td>${e([c.department, c.position].filter(Boolean).join('・'))}<span class="sub">${e(c.email || '')}</span></td>
<td><select class="input" data-role="${x.user_id}" style="height:38px;width:auto">${Object.entries(ROLE).map(([k, n]) => `<option value="${k}"${x.role === k ? ' selected' : ''}>${n}</option>`).join('')}</select></td><td class="r"><button type="button" class="linkbtn" data-rm="${x.user_id}">移除</button></td></tr>`; }).join('')}</tbody></table></div></div>
<div class="cardx"><h3>加人</h3>${r.candidates.length ? `<p class="sub">從財務部報帳系統的幹部帳號裡選（同一組帳號密碼登入）。報帳系統沒有帳號的人，要先在報帳系統註冊。</p>
<input class="input" id="sf-q" type="search" placeholder="搜尋姓名、部門、職位" style="max-width:360px;margin-bottom:10px"><div class="tbl-wrap" style="max-height:360px"><table class="tbl"><tbody id="sf-list"></tbody></table></div>` : `<p class="sub">${GS.api.isTest ? '測試環境沒有報帳系統的帳號可以選。' : '找不到報帳系統的幹部帳號。'}</p>`}</div>`;
    const drawC = () => {
      const q = (val('sf-q') || '').toLowerCase();
      $('#sf-list').innerHTML = r.candidates.filter((c) => !have.has(c.user_id) && (!q || [c.name, c.department, c.position, c.email].some((x) => String(x || '').toLowerCase().includes(q)))).slice(0, 80)
        .map((c) => `<tr><td>${e(c.name)}<span class="sub">${e(c.email || '')}</span></td><td>${e([c.department, c.position].filter(Boolean).join('・'))}</td><td class="r"><select class="input" data-addrole="${c.user_id}" style="height:38px;width:auto"><option value="">加入為…</option>${Object.entries(ROLE).map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select></td></tr>`).join('') || '<tr><td class="empty">沒有符合的人</td></tr>';
      $$('[data-addrole]').forEach((s) => s.addEventListener('change', async () => {
        if (!s.value) return;
        const c = byId[s.dataset.addrole];
        const a = await askReason(`把 ${c.name} 加為${ROLE[s.value]}`, '');
        if (!a) { s.value = ''; return; }
        await busy(null, async () => { await call('gs_admin_set_staff', { p_user: c.user_id, p_role: s.value, p_name: c.name, p_reason: a.reason }); toast('已加入'); route(); });
      }));
    };
    if ($('#sf-list')) { drawC(); $('#sf-q').addEventListener('input', drawC); }
    $$('[data-role]').forEach((s) => s.addEventListener('change', async () => {
      const x = r.staff.find((y) => y.user_id === s.dataset.role);
      const a = await askReason(`改成${ROLE[s.value]}`, '');
      if (!a) { s.value = x.role; return; }
      await busy(null, async () => { await call('gs_admin_set_staff', { p_user: x.user_id, p_role: s.value, p_name: null, p_reason: a.reason }); toast('已更新'); route(); });
    }));
    $$('[data-rm]').forEach((b) => b.addEventListener('click', async () => {
      const a = await askReason('移除預購後台權限', '');
      if (a) await busy(b, async () => { await call('gs_admin_set_staff', { p_user: b.dataset.rm, p_role: null, p_name: null, p_reason: a.reason }); toast('已移除'); route(); });
    }));
  }

  // ---------- 紀錄 ----------
  async function vLog(m) {
    m.innerHTML = page('操作紀錄', '誰在什麼時候改了什麼、為什麼。收款帳號只記「有改」，不記內容。') + `
<div class="filters"><select class="input" id="lg-e" style="width:auto" aria-label="類別"><option value="">全部</option><option value="orders">訂單</option><option value="settings">設定和頁面內容</option><option value="bank_transactions">對帳</option><option value="import_batches">匯入明細</option><option value="cash_sessions">現金時段</option><option value="staff">幹部</option></select>
<label class="switch" style="padding:0"><input type="checkbox" id="lg-s" checked><span><b>只看幹部操作</b></span></label><input class="input q" id="lg-q" type="search" placeholder="訂單編號或原因"></div><div id="lg-list"></div>`;
    const load = async () => {
      const p = { staff_only: val('lg-s') }; if (val('lg-e')) p.entity = val('lg-e'); if (val('lg-q')) p.q = val('lg-q');
      const rows = await call('gs_admin_audit', { p });
      $('#lg-list').innerHTML = rows.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>時間</th><th>誰</th><th>做了什麼</th><th>原因</th></tr></thead><tbody>${rows.map((x) => `<tr><td style="white-space:nowrap">${GS.dt(x.at)}</td><td>${e(x.by)}</td><td>${e(x.action)}　<span class="mono">${e(x.entity_id || '')}</span><span class="sub">${e(x.new ? JSON.stringify(x.new).slice(0, 160) : '')}</span></td><td>${e(x.reason || '')}</td></tr>`).join('')}</tbody></table></div>` : '<p class="empty">沒有紀錄</p>';
    };
    ['lg-e', 'lg-s'].forEach((id) => $('#' + id).addEventListener('change', load));
    let t; $('#lg-q').addEventListener('input', () => { clearTimeout(t); t = setTimeout(load, 300); });
    await load();
  }

  // ---------- 待取消：已回報但查不到款項（或沒開自動取消時的逾期訂單）----------
  async function vCancel(m) {
    const r = await call('gs_admin_cancel_candidates');
    m.innerHTML = page('待取消', `已匯入的郵局明細涵蓋到同學回報後 ${r.workdays} 個工作天，仍找不到相符款項的訂單。先寄補正通知，同學還是沒補正再取消；取消會釋出會費優惠額度。${r.covered_until ? `明細目前涵蓋到 ${GS.dt(r.covered_until)}。` : '還沒匯入過郵局明細，匯入後才會列出這裡的訂單。'}`) +
      (r.rows.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th><input type="checkbox" id="cc-all" aria-label="全選"></th><th>訂單</th><th>訂購人</th><th class="r">金額</th><th>回報</th><th>補正通知</th></tr></thead><tbody>${r.rows.map((o) => `<tr>
<td><input type="checkbox" data-cc="${e(o.order_no)}" aria-label="選 ${e(o.order_no)}"></td><td><a class="mono" href="#orders/${e(o.order_no)}">${e(o.order_no)}</a><span class="sub">${e(o.status_label)}・下單 ${GS.dt(o.created_at)}</span></td>
<td>${e(o.buyer_name)}${o.members ? `<span class="sub">會費優惠價 ${o.members} 條</span>` : ''}</td><td class="r">${money(o.total)}</td>
<td>${o.reported_at ? GS.dt(o.reported_at) : '—'}<span class="sub">末五碼 ${e(o.payer_last5 || '—')}</span></td><td>${o.warned_at ? '已寄 ' + GS.dt(o.warned_at) : '還沒寄'}</td></tr>`).join('')}</tbody></table></div>
<div class="actrow" style="margin-top:12px"><button type="button" class="btn-s ghost" id="cc-warn">寄補正通知</button><button type="button" class="btn-s danger" id="cc-cancel">取消並釋出額度</button></div>` : '<div class="cardx"><p class="empty">目前沒有待取消的訂單</p></div>');
    if (!r.rows.length) return;
    const picked = () => $$('[data-cc]').filter((x) => x.checked).map((x) => x.dataset.cc);
    $('#cc-all').addEventListener('change', (ev) => $$('[data-cc]').forEach((x) => { x.checked = ev.target.checked; }));
    $('#cc-warn').addEventListener('click', async (ev) => {
      const nos = picked(); if (!nos.length) { GS.say('先勾選訂單'); return; }
      const a = await askReason(`寄補正通知給 ${nos.length} 筆訂單`, '已回報轉帳但對不到款項'); if (!a) return;
      await busy(ev.target, async () => { const x = await call('gs_admin_cancel_warn', { p_order_nos: nos, p_reason: a.reason }); toast(`已排入寄信 ${x.warned} 封`); route(); });
    });
    $('#cc-cancel').addEventListener('click', async (ev) => {
      const nos = picked(); if (!nos.length) { GS.say('先勾選訂單'); return; }
      if (!(await GS.ask(`取消 ${nos.length} 筆訂單、釋出會費優惠額度，並寄取消通知？取消後不能復原。`, '取消訂單'))) return;
      const a = await askReason(`取消 ${nos.length} 筆訂單`, '回報後查不到款項，寄補正通知後仍未補正'); if (!a) return;
      await busy(ev.target, async () => { const x = await call('gs_admin_cancel_orders', { p_order_nos: nos, p_reason: a.reason }); toast(`已取消 ${x.cancelled} 筆`); route(); });
    });
  }

  // ---------- 會費優惠額度：用學號查額度被哪一筆用掉、轉回給本人 ----------
  async function vQuota(m) {
    m.innerHTML = page('會費優惠額度', '繳會費同學本人帶學生證來，說額度被別人用掉時用這裡。學號只用來算雜湊，紀錄只留末四碼；每次查詢都會記在操作紀錄。') + `
<div class="cardx"><h3>查額度</h3><form id="qt-f" class="actrow">${inp('qt-sid', '', 'placeholder="學號" maxlength="12" autocomplete="off" spellcheck="false" style="max-width:220px"')}<button class="btn-s">查詢</button></form><div id="qt-r" style="margin-top:12px"></div></div>`;
    $('#qt-f').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const sid = val('qt-sid').trim(); if (!sid) return;
      const r = await busy(null, () => call('gs_admin_quota_lookup', { p_sid: sid })); if (!r) return;
      const box = $('#qt-r');
      if (!r.found) { box.innerHTML = `<p class="note-box">學號末四碼 ${e(r.sid4)} 不在會費名單上。確定有繳會費的話，可以在訂單明細用「改成會費優惠價」人工加註。</p>`; return; }
      box.innerHTML = `<dl class="kvs"><dt>學號</dt><dd>末四碼 ${e(r.sid4)}（${e(r.term)} 名單）</dd><dt>額度</dt><dd>${r.used ? `已被 <a class="mono" href="#orders/${e(r.order_no)}">${e(r.order_no)}</a> 用掉（${e(r.buyer_name)}・${e(r.order_status)}・${GS.dt(r.used_at)}）` : '還沒用過'}</dd></dl>
<form id="qt-t" class="actrow" style="margin-top:12px">${inp('qt-to', '', 'placeholder="本人的訂單編號 GS-XXXXXX" maxlength="9" style="max-width:240px;text-transform:uppercase"')}<button class="btn-s">${r.used ? '把額度轉到這筆訂單' : '把額度用在這筆訂單'}</button></form>
<p class="small muted" style="margin-top:6px">原訂單那一條會改成一般價，差額在原訂單領取時補收。本人還沒下單的話，先幫他建一筆訂單再轉。</p>`;
      $('#qt-t').addEventListener('submit', async (e2) => {
        e2.preventDefault();
        const to = val('qt-to').trim().toUpperCase(); if (!/^GS-[2-9A-HJKMNP-Z]{6}$/.test(to)) { GS.say('訂單編號是 GS- 加 6 碼'); return; }
        const a = await askReason(`把學號末四碼 ${r.sid4} 的會費優惠額度轉到 ${to}`, '繳會費同學本人帶學生證到辦公室，確認是本人'); if (!a) return;
        await busy(null, async () => { const x = await call('gs_admin_quota_transfer', { p_sid: sid, p_to_order_no: to, p_reason: a.reason }); toast(`已轉到 ${x.to}（${money(x.to_total)}）${x.from ? `，${x.from} 改為 ${money(x.from_total)}` : ''}`); $('#qt-f').requestSubmit(); });
      });
    });
  }

  // ---------- 寄信 ----------
  async function vMail(m) {
    const r = await call('gs_admin_mail_status');
    const K = { order_created: '訂單成立', paid: '收到款項', reported: '收到轉帳回報', cancel_warning: '還沒收到款項', cancelled: '訂單取消', test: '測試信' };
    const S = { pending: '排隊中', sending: '寄送中', sent: '已寄出', skipped: '略過', failed: '失敗' };
    const lr = r.last_run;
    const retry = (r.recent || []).some((x) => ['failed', 'skipped'].includes(x.status));
    m.innerHTML = page('寄信', '用學生會 Gmail 寄（和報帳系統、露天電影院同一套寄法）。排程每 5 分鐘寄一批，付款相關的信先寄。訂單頁是主要通知管道，信晚一點到不影響付款。') + `
<div class="cardx"><h3>狀態</h3><dl class="kvs"><dt>寄信</dt><dd>${r.enabled ? '<b>開著</b>' : '關著（信會留在佇列，不會寄出）'}</dd><dt>最近 24 小時</dt><dd>已寄 ${r.sent_24h} 封，上限 ${r.daily_cap} 封</dd>
<dt>佇列</dt><dd>${Object.entries(r.counts || {}).map(([k, n]) => `${S[k] || k} ${n}`).join('・') || '空的'}</dd>
<dt>最近一輪</dt><dd>${lr ? `${GS.dt(lr.at)}・${lr.method === 'apps_script' ? 'Apps Script' : lr.method === 'gmail_api' ? 'Gmail API' : '還沒設定寄信方式'}${lr.sent != null ? `・寄出 ${lr.sent} 封` : ''}${lr.failed ? `・失敗 ${lr.failed} 封` : ''}${lr.note ? `<br><span class="small">${e(lr.note)}</span>` : ''}` : '排程還沒跑過'}</dd></dl>
${sw('ml-on', r.enabled, '寄信開關', '打開前要會長同意；測試模式時，測試訂單只寄給下面名單裡的信箱')}
<div class="grid2">${field('ml-cap', '滾動 24 小時最多寄幾封', `<input class="input" id="ml-cap" type="number" min="0" max="2000" value="${r.daily_cap}">`, '學生會 Gmail 一天約 500 封，和報帳系統共用，要留空間')}${field('ml-allow', '測試訂單只寄給這些信箱', inp('ml-allow', (r.test_allow || []).join(', '), 'placeholder="幹部自己的信箱，用逗號分開"'))}</div>
<div class="actrow"><button type="button" class="btn-s" id="ml-save">儲存</button><button type="button" class="btn-s ghost" id="ml-test">寄一封測試信給我</button></div></div>
<div class="cardx"><h3>最近 50 封</h3>${(r.recent || []).length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr>${retry ? '<th></th>' : ''}<th>信</th><th>收件人</th><th>狀態</th></tr></thead><tbody>${r.recent.map((x) => `<tr>${retry ? `<td>${['failed', 'skipped'].includes(x.status) ? `<input type="checkbox" data-ml="${x.id}" aria-label="重寄">` : ''}</td>` : ''}<td>${e(K[x.kind] || x.kind)}${x.order_no ? `<span class="sub mono">${e(x.order_no)}</span>` : ''}</td><td>${e(x.to || '')}</td><td>${e(S[x.status] || x.status)}<span class="sub">${x.sent_at ? GS.dt(x.sent_at) : GS.dt(x.created_at)}${x.error ? '・' + e(x.error) : ''}</span></td></tr>`).join('')}</tbody></table></div>
${retry ? '<button type="button" class="btn-s ghost" id="ml-retry" style="margin-top:10px">重寄勾選的信</button>' : ''}` : '<p class="empty">還沒有信</p>'}</div>`;
    $('#ml-save').addEventListener('click', async (ev) => {
      const p = {};
      if (val('ml-on') !== r.enabled) p.mail_enabled = val('ml-on');
      if (Number(val('ml-cap')) !== r.daily_cap) p.mail_daily_cap = Number(val('ml-cap'));
      const allow = val('ml-allow').split(/[,，\s]+/).map((x) => x.trim()).filter(Boolean);
      if (JSON.stringify(allow) !== JSON.stringify(r.test_allow || [])) p.mail_test_allow = allow;
      if (!Object.keys(p).length) { toast('沒有改動'); return; }
      if (p.mail_enabled && !(await GS.ask('打開後系統會開始用學生會信箱寄信給下單的人。確定會長已經同意？', '打開寄信'))) return;
      const a = await askReason('儲存寄信設定', ''); if (!a) return;
      await busy(ev.target, async () => { await call('gs_admin_update_settings', { p, p_reason: a.reason }); toast('已儲存'); route(); });
    });
    $('#ml-test').addEventListener('click', (ev) => busy(ev.target, async () => { const x = await call('gs_admin_mail_test'); toast(`測試信已排入，會寄到 ${x.to}（寄信開關要開著）`); route(); }));
    const rt = $('#ml-retry');
    if (rt) rt.addEventListener('click', async (ev) => {
      const ids = $$('[data-ml]').filter((x) => x.checked).map((x) => Number(x.dataset.ml)); if (!ids.length) { GS.say('先勾選要重寄的信'); return; }
      const a = await askReason(`重寄 ${ids.length} 封`, '修正後重寄'); if (!a) return;
      await busy(ev.target, async () => { const x = await call('gs_admin_mail_retry', { p_ids: ids, p_reason: a.reason }); toast(`已重新排入 ${x.requeued} 封`); route(); });
    });
  }

  const VIEWS = { home: vHome, orders: vOrders, pickup: vPickup, recon: vRecon, cash: vCash, ship: vShip, cancel: vCancel, quota: vQuota, mail: vMail, sales: vSales, content: vContent, money: vMoney, staff: vStaff, log: vLog };

  // ---------- 開始 ----------
  $('#logout').addEventListener('click', logout);
  (async () => {
    if (GS.api.isTest) { showLogin(); return; }
    if (!window.supabase || !C.supabase.url) { showLogin('還沒設定正式環境的連線（assets/config.js）'); return; }
    // 和報帳系統、幹部入口共用登入狀態（說明見 assets/shared-login.js）
    sb = window.supabase.createClient(C.supabase.url, C.supabase.anonKey, { auth: GS.sharedAuth || { persistSession: true, autoRefreshToken: true } });
    sb.auth.onAuthStateChange((ev, s) => { GS.api.setToken(s ? s.access_token : null); if (ev === 'SIGNED_OUT') showLogin(); });
    const { data } = await sb.auth.getSession();
    if (data.session) { GS.api.setToken(data.session.access_token); enter(); } else showLogin();
  })();
})();
