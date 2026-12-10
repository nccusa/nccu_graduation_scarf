// 畢業領巾預購・掃描器（admin/scan.html）
// 12/8 會長：「我還要有掃描器」——照聖誕露天電影院的現場報到頁，做一個獨立、可以單獨加到主畫面的掃描頁。
// 掃同學訂單頁上的領取 QR code（內容是訂單編號），或學生證背面的條碼（學號，有些多一碼檢查碼；下單時有填學號才找得到）。
// 結果整塊換色：綠＝可以交、橘＝先停一下、紅＝不能交。付現金的訂單，管理員和財務可以直接在這裡登記收款。
// 用的資料庫函式和後台「領取」頁一樣（gs_admin_order_detail、gs_admin_find_by_sid、gs_admin_pickup、gs_admin_cash_pay），權限由資料庫把關。
(function () {
  const GS = window.GS, C = window.GS_CONFIG, e = GS.esc, money = GS.money;
  const $ = (id) => document.getElementById(id);
  const call = (fn, args) => GS.api.staff(fn, args);
  const ROLE = { admin: '管理員', finance: '財務', scanner: '掃碼' };
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const RECENT = 'gs_scan_recent';
  let sb = null, me = null, held = false, busy = false, current = null, resetTimer = 0, lastCode = '', lastAt = 0;
  let stream = null, track = null, det = null, scanTimer = 0, torchOn = false, installEvt = null;
  let recent = [];
  try { recent = JSON.parse(localStorage.getItem(RECENT) || '[]'); } catch (er) { recent = []; }

  // ---------- 圖示（線條，跟著字的顏色） ----------
  const P = {
    scan: '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 12h10"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.6-3.6"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
    ok: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 9.5"/>',
    checks: '<path d="M2.5 12.5l4.5 4.5L17 7"/><path d="M12.5 16l1 1L22 8.5"/>',
    xc: '<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>',
    ban: '<circle cx="12" cy="12" r="9"/><path d="M5.7 5.7l12.6 12.6"/>',
    alert: '<path d="M10.3 3.9L2.4 17.6A2 2 0 0 0 4.1 20.6h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9.5v4M12 17h.01"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4.5M12 8h.01"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    cash: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 9.5v.01M18 14.5v.01"/>',
    box: '<path d="M21 8l-9-5-9 5v8l9 5 9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
    truck: '<path d="M2.5 6.5h11V16h-11z"/><path d="M13.5 10h4l3 3v3h-7"/><circle cx="6.5" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
    torch: '<path d="M7 3h10v3l-2.5 4v11h-5V10L7 6z"/><path d="M12 13.5v2"/>',
    camera: '<path d="M3 8.5A1.5 1.5 0 0 1 4.5 7h2.8l1.7-2.5h6L16.7 7h2.8A1.5 1.5 0 0 1 21 8.5v10a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z"/><circle cx="12" cy="13" r="3.5"/>',
    camoff: '<path d="M3 8.5A1.5 1.5 0 0 1 4.5 7h2.8l1.7-2.5h6L16.7 7h2.8A1.5 1.5 0 0 1 21 8.5v10a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z"/><path d="M3 3l18 18"/>',
    sound: '<path d="M4 9.5h3.5L12 6v12l-4.5-3.5H4z"/><path d="M15.5 9.2a4 4 0 0 1 0 5.6M18.3 6.5a8 8 0 0 1 0 11"/>',
    vibrate: '<rect x="7.5" y="3" width="9" height="18" rx="2"/><path d="M3.5 9v6M20.5 9v6"/>',
    home: '<path d="M4 11.5L12 4l8 7.5"/><path d="M6 10v10h12V10"/>',
    logout: '<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/><path d="M9 8l-4 4 4 4M5 12h10"/>',
    plus: '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M12 8.5v7M8.5 12h7"/>',
    share: '<path d="M12 3v12M8 7l4-4 4 4"/><path d="M5.5 11.5V19a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-7.5"/>',
    loader: '<path d="M12 3a9 9 0 1 0 9 9"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    pause: '<circle cx="12" cy="12" r="9"/><path d="M10 9v6M14 9v6"/>',
    keyboard: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M6.5 10h.01M10 10h.01M14 10h.01M17.5 10h.01M7.5 14h9"/>',
    note: '<path d="M5 3.5h10l4 4v13H5z"/><path d="M15 3.5v4h4M8.5 12h7M8.5 15.5h5"/>',
    wifioff: '<path d="M3 3l18 18"/><path d="M8.5 16.5a5 5 0 0 1 7 0M5 12.6a10 10 0 0 1 5.2-2.6M14.5 10.2A10 10 0 0 1 19 12.6M12 20h.01"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>',
  };
  const ic = (n, cls) => `<svg class="i${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || ''}</svg>`;
  document.querySelectorAll('[data-ic]').forEach((x) => x.insertAdjacentHTML('afterbegin', ic(x.dataset.ic)));

  // ---------- 設定（存在這台裝置） ----------
  const pref = (k) => { try { return localStorage.getItem('gs_scan_' + k) !== '0'; } catch (er) { return true; } };
  const setPref = (k, v) => { try { localStorage.setItem('gs_scan_' + k, v ? '1' : '0'); } catch (er) { /* 無法存 */ } };
  [['optCam', 'cam'], ['optSound', 'sound'], ['optVibe', 'vibe']].forEach(([id, k]) => {
    const x = $(id); x.checked = pref(k);
    x.addEventListener('change', () => {
      setPref(k, x.checked);
      if (k === 'cam') { if (x.checked) startCamera(); else { stopCamera(); camMsg('camoff', '鏡頭關著：可以用條碼槍，或按「輸入」。'); } }
    });
  });

  // ---------- 聲音和震動（綠：清脆兩聲；橘：中音兩聲；紅：低音長響） ----------
  let actx = null;
  function feedback(tone) {
    if ($('optVibe').checked && navigator.vibrate) navigator.vibrate(tone === 'ok' ? 60 : tone === 'warn' ? [70, 60, 70] : [220, 80, 220]);
    if (!$('optSound').checked) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const seq = tone === 'ok' ? [[880, 0.08], [1320, 0.12]] : tone === 'warn' ? [[660, 0.1], [660, 0.1]] : [[200, 0.45]];
      let t = actx.currentTime;
      seq.forEach(([f, d]) => {
        const o = actx.createOscillator(), g = actx.createGain();
        o.type = tone === 'bad' ? 'square' : 'sine'; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
        o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + d + 0.02); t += d + 0.06;
      });
    } catch (er) { /* 沒有聲音也沒關係 */ }
  }

  // ---------- 錯誤訊息翻成白話 ----------
  function friendly(er) {
    const m = String((er && er.message) || er || '');
    if (/Failed to fetch|NetworkError|Load failed|network/i.test(m)) return '連不上網路，請確認網路後再掃一次';
    if (/JWT|jwt|not authenticated|登入/i.test(m)) return '登入過期了，請重新登入';
    if (/gs_admin_find_by_sid/.test(m) && /schema cache|Could not find/i.test(m)) return '資料庫還沒更新到能用學號找訂單的版本；請改掃訂單頁的 QR code，或按「輸入」打訂單編號';
    if (/沒有權限|permission denied/i.test(m)) return '這個帳號沒有這個權限，請找管理員';
    return m.replace(/^error:\s*/i, '');
  }

  // ---------- 登入（和後台同一組帳號；在後台登入過，這裡就不用再登入） ----------
  function showLogin(msg) {
    stopCamera(); closeSheets(); me = null;
    $('app').hidden = true; $('login').hidden = false;
    const b = $('login-body');
    if (GS.api.isTest) {
      b.innerHTML = `<p class="note">這是測試環境：訂單只存在這台裝置。正式環境用預購後台的幹部帳號登入。</p><button type="button" class="primary" id="lg-test">以測試管理員進入</button>`;
      $('lg-test').addEventListener('click', async (ev) => { ev.currentTarget.disabled = true; ev.currentTarget.textContent = '載入測試資料庫…'; await enter(); });
      return;
    }
    // 「用 Google 登入」（試用中，開關在 config.js 的 googleLogin；沒開就完全不出現）（12/10 另一個對話加的，照搬）
    b.innerHTML = `<div class="g-login" id="lg-google" hidden></div><div class="g-or" id="lg-or" hidden>或用 Email 和密碼登入</div>
<form id="lg"><label class="fld"><span>Email</span><input type="email" id="lg-email" autocomplete="username" required></label>
<label class="fld"><span>密碼</span><input type="password" id="lg-pw" autocomplete="current-password" required></label>
<p class="note">和預購後台、財務部報帳系統同一組帳號。在這台裝置的後台登入過，這裡就不用再登入。</p>
<button class="primary" id="lg-btn">登入</button><p class="err" id="lg-err" role="alert">${e(msg || '')}</p></form>`;
    $('lg').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const btn = $('lg-btn'); $('lg-err').textContent = ''; btn.disabled = true; btn.textContent = '登入中…';
      try {
        const { data, error } = await sb.auth.signInWithPassword({ email: $('lg-email').value.trim(), password: $('lg-pw').value });
        if (error) { $('lg-err').textContent = /Invalid login/i.test(error.message) ? 'Email 或密碼不對' : '登入失敗：' + error.message; return; }
        GS.api.setToken(data.session.access_token);
        await enter();
      } finally { btn.disabled = false; btn.textContent = '登入'; }
    });
    if (GS.googleLogin) GS.googleLogin.mount($('lg-google'), $('lg-or'), sb, (s) => { GS.api.setToken(s.access_token); enter(); }, (m) => { $('lg-err').textContent = m; });
  }
  async function enter() {
    try { me = await call('gs_admin_whoami'); } catch (er) { showLogin(friendly(er)); return; }
    if (!me || !me.role) {
      $('login-body').innerHTML = `<p>這個帳號還沒有預購後台的權限。</p><p class="note" style="margin-top:8px">請會長（或其他管理員）在後台「幹部」把你加進來，角色選「掃碼」就能用掃描器。</p><button type="button" class="secondary" id="lg-out">換一個帳號</button>`;
      $('lg-out').addEventListener('click', logout);
      me = null; return;
    }
    $('login').hidden = true; $('app').hidden = false;
    $('who').innerHTML = ic('user') + `<span>${e(me.display_name || '工作人員')}・${e(ROLE[me.role] || me.role)}</span>`;
    $('mode').hidden = !me.test_mode; $('mode').textContent = GS.api.isTest ? '測試環境' : '測試模式';
    idle();
    if ($('optCam').checked) startCamera(); else camMsg('camoff', '鏡頭關著：可以用條碼槍，或按「輸入」。');
    keepAwake();
  }
  async function logout() {
    if (sb) await sb.auth.signOut().catch(() => {});
    GS.api.setToken(null);
    recent = []; try { localStorage.removeItem(RECENT); } catch (er) { /* 無法存 */ }
    showLogin();
  }
  $('mOut').addEventListener('click', logout);
  const canCash = () => !!me && (me.role === 'admin' || me.role === 'finance');

  // ---------- 鏡頭 ----------
  // 瀏覽器有內建條碼辨識就用內建的；不然（iPhone、電腦版 Chrome 等）載入和聖誕露天電影院一樣的辨識程式（zxing-wasm）
  const WANT = ['code_128', 'code_39', 'codabar', 'ean_13', 'itf', 'qr_code'];
  function loadScript(src) { return new Promise((ok, no) => { const x = document.createElement('script'); x.src = src; x.onload = ok; x.onerror = () => no(new Error('掃描程式載入失敗')); document.head.appendChild(x); }); }
  async function detector() {
    if (det) return det;
    if ('BarcodeDetector' in window) {
      try { const f = await window.BarcodeDetector.getSupportedFormats(); const use = WANT.filter((x) => f.includes(x)); if (use.includes('code_128') && use.includes('qr_code')) return (det = new window.BarcodeDetector({ formats: use })); } catch (er) { /* 用替代的 */ }
    }
    if (!window.BarcodeDetectionAPI) await loadScript('../assets/vendor/barcode-detector.js?v=20261208');
    const api = window.BarcodeDetectionAPI;
    api.prepareZXingModule({ overrides: { locateFile: (path, prefix) => (path.endsWith('.wasm') ? new URL('../assets/vendor/zxing_reader.wasm?v=20261208', location.href).href : prefix + path) }, fireImmediately: true });
    return (det = new api.BarcodeDetector({ formats: WANT }));
  }
  function camMsg(n, text) { $('camMsg').innerHTML = ic(n) + `<span>${e(text)}</span>`; $('camMsg').hidden = false; $('cam').classList.add('paused'); }
  let starting = false;
  async function startCamera() {
    if (stream || starting || !me) return;
    starting = true;
    camMsg('loader', '正在開鏡頭…'); $('camMsg').querySelector('.i').classList.add('spin');
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('這個瀏覽器不能用鏡頭');
      const [d, st] = await Promise.all([detector(), navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false })]);
      if (!me || !$('optCam').checked) { st.getTracks().forEach((t) => t.stop()); return; }
      stream = st;
      const v = $('video'); v.setAttribute('playsinline', ''); v.muted = true; v.srcObject = st;
      await v.play().catch(() => {});
      $('camMsg').hidden = true; $('cam').classList.remove('paused');
      track = st.getVideoTracks()[0];
      try { const c = track.getCapabilities ? track.getCapabilities() : {}; if (c.focusMode && c.focusMode.includes('continuous')) await track.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }); $('torchBtn').hidden = !c.torch; } catch (er) { /* 不支援 */ }
      let busyD = false;
      const loop = async () => {
        if (!stream) return;
        if (!held && !busyD && v.readyState >= 2 && v.videoWidth) {
          busyD = true;
          try { const r = await d.detect(v); if (r && r.length) onCode(r[0].rawValue, 'cam'); } catch (er) { /* 這一格沒有 */ }
          busyD = false;
        }
        scanTimer = setTimeout(loop, 120);
      };
      loop();
    } catch (er) {
      stopCamera(true);
      camMsg('camoff', /Permission|NotAllowed/i.test(er.name + er.message) ? '沒有相機權限：請在瀏覽器設定允許相機，或用條碼槍、按「輸入」。' : '鏡頭打不開（' + er.message + '），可以用條碼槍或按「輸入」。');
    } finally { starting = false; }
  }
  function stopCamera(keepMsg) {
    clearTimeout(scanTimer); torchOn = false; $('torchBtn').classList.remove('on'); $('torchBtn').hidden = true;
    if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; }
    track = null;
    if (!keepMsg) $('cam').classList.add('paused');
  }
  $('torchBtn').addEventListener('click', async () => {
    if (!track) return;
    torchOn = !torchOn;
    try { await track.applyConstraints({ advanced: [{ torch: torchOn }] }); } catch (er) { torchOn = false; }
    $('torchBtn').classList.toggle('on', torchOn);
  });
  async function keepAwake() { try { if ('wakeLock' in navigator) await navigator.wakeLock.request('screen'); } catch (er) { /* 不支援 */ } }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { stopCamera(); return; }
    if (me && !$('app').hidden) { if ($('optCam').checked) startCamera(); keepAwake(); }
  });

  // ---------- 條碼槍（模擬鍵盤，和鏡頭同時能用） ----------
  let buf = '', lastKey = 0;
  document.addEventListener('keydown', (ev) => {
    if (!me || $('app').hidden) return;
    if (ev.target && /INPUT|TEXTAREA|SELECT/.test(ev.target.tagName)) return;
    if (document.querySelector('.sheet.on') || document.querySelector('dialog[open]')) return;
    const now = Date.now(); if (now - lastKey > 120) buf = ''; lastKey = now;
    if (ev.key === 'Enter') { if (buf.length >= 6) { ev.preventDefault(); onCode(buf, 'gun'); } buf = ''; return; }
    if (ev.key.length === 1) buf += ev.key;
  });

  // ---------- 網路狀態 ----------
  function net() { const on = navigator.onLine !== false; $('net').classList.toggle('off', !on); $('net').querySelector('.nt').textContent = on ? '連線中' : '沒有網路'; $('net').title = on ? '連線中' : '沒有網路'; }
  addEventListener('online', net); addEventListener('offline', net); net();

  // ---------- 畫面 ----------
  function setPanel(tone, html, countdown) {
    clearTimeout(resetTimer);
    const p = $('panel'); p.className = 'panel ' + tone; p.innerHTML = html;
    held = ['ok', 'warn', 'bad', 'pick', 'busy'].includes(tone);
    $('stage').classList.toggle('reading', held);
    if (!reduce && tone !== 'idle') { void p.offsetWidth; p.classList.add('flash'); }
    if (countdown) { p.insertAdjacentHTML('beforeend', `<div class="countdown" style="animation-duration:${countdown}ms"></div>`); resetTimer = setTimeout(idle, countdown); }
    p.scrollTop = 0;
  }
  function setGo(label, n, enabled, act) {
    const g = $('goBtn'); g.innerHTML = (n ? ic(n) : '') + e(label); g.disabled = !enabled;
    current = enabled ? Object.assign({ act: act || 'idle' }, current && current.d && act !== 'idle' ? { d: current.d } : {}) : null;
  }
  const nextGo = () => setGo('掃下一位', 'scan', true, 'idle');
  $('rescanBtn').addEventListener('click', () => idle());
  function idle() {
    current = null;
    setPanel('idle', `<div class="state">${ic('scan')}請掃 QR code 或學生證</div>
<p>同學訂單頁上的領取 QR code，或學生證背面的條碼（下單時有填學號才找得到）。都沒有的話，按「輸入」打訂單編號。</p>
${!standalone ? `<button class="install" type="button" id="installHint">${ic('plus')}<span><b>加到主畫面</b><small>之後從桌面打開就是全螢幕，不用再找網址。</small></span></button>` : ''}
${recent.length ? `<div class="recent"><h4>這台裝置最近的紀錄</h4><ul>${recent.slice(0, 6).map((r) => `<li><span class="t">${e(r.t)}</span><span class="d ${e(r.tone)}"></span><span>${e(r.text)}</span></li>`).join('')}</ul></div>` : ''}`);
    if ($('installHint')) $('installHint').addEventListener('click', install);
    setGo('等待掃描…', 'scan', false);
  }
  function log(tone, d, what) {
    const t = new Date().toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Taipei' });
    recent.unshift({ t, tone, text: (d && d.buyer_name ? d.buyer_name + ' ' : '') + what });
    recent = recent.slice(0, 20);
    try { localStorage.setItem(RECENT, JSON.stringify(recent)); } catch (er) { /* 無法存 */ }
  }
  const PAY = { transfer: '轉帳', cash: '付現金' };
  function head(d) {
    return `<div class="who">${e(d.buyer_name)}${d.is_test ? '<span class="tag">測試</span>' : ''}${d.is_gift ? '<span class="tag">贈送</span>' : ''}</div>
<div class="meta"><span>訂單 <span class="num">${e(d.order_no)}</span></span><span>${d.delivery === 'ship' ? '7-11 寄送' : '辦公室領取'}</span>${PAY[d.payment_method] ? `<span>${PAY[d.payment_method]}</span>` : ''}</div>`;
  }
  function qtyHtml(d, label) {
    const m = (d.items || []).filter((i) => i.is_member_price).length;
    return `<div class="qty"><span>${e(label)}${m ? `<small>其中 ${m} 條是${e(GS.pn('memberRow'))}</small>` : ''}</span><b>${Number(d.qty) || 0} 條</b></div>`;
  }
  const noteHtml = (d) => (d.internal_note ? `<div class="hint">${ic('note')}<span>備註：${e(d.internal_note)}</span></div>` : '');
  const sub = (n, t) => `<div class="sub">${ic(n)}${e(t)}</div>`;

  // 依訂單狀態決定顏色和下一步
  function show(d, paidNow) {
    current = { d };
    const st = d.status;
    if (st === 'cancelled' || st === 'refunded') {
      setPanel('bad', `<div class="state">${ic('ban')}這筆訂單${st === 'cancelled' ? '已取消' : '已退款'}</div>${head(d)}<div class="hint">${ic('info')}<span>不能領取。有疑問請找管理員。</span></div>${noteHtml(d)}`);
      nextGo(); feedback('bad'); log('bad', d, st === 'cancelled' ? '已取消' : '已退款'); return;
    }
    if (d.delivery === 'ship') {
      setPanel('warn', `<div class="state">${ic('truck')}這筆是 7-11 寄送</div>${head(d)}<div class="hint">${ic('info')}<span>${st === 'shipped' ? '已經寄出了，請他到 7-11 門市取貨。' : '不在辦公室領；寄出後他會收到 7-11 的取貨通知。'}</span></div>${noteHtml(d)}`);
      nextGo(); feedback('warn'); log('warn', d, '寄送訂單'); return;
    }
    if (st === 'picked_up') {
      const k = (d.pickups || []).slice(-1)[0];
      setPanel('warn', `<div class="state">${ic('alert')}已經領過了</div>${k ? sub('clock', GS.dt(k.at) + (k.by ? '・' + k.by : '') + (k.note ? '・' + k.note : '')) : ''}${head(d)}${qtyHtml(d, '已經交出')}<div class="hint alert">${ic('ban')}<span>不要再交一次。有疑問請找管理員看訂單紀錄。</span></div>${noteHtml(d)}`);
      nextGo(); feedback('warn'); log('warn', d, '重複領取'); return;
    }
    if (st === 'pending' || st === 'reported') {
      const bal = Number(d.balance) || 0, reported = st === 'reported';
      let html = `<div class="state">${ic('cash')}還沒付款</div>${reported ? sub('info', '他回報已經轉帳，還沒對到帳') : ''}${head(d)}${qtyHtml(d, '訂購')}`;
      if (!canCash()) {
        html += `<div class="hint alert">${ic('ban')}<span>還不能交領巾。${d.payment_method === 'cash' ? `要付現金 ${money(bal)}，請他找財務或管理員收款。` : reported ? '請他等付款確認信，或找財務。' : '請他先轉帳，或找財務收現金。'}</span></div>`;
        setPanel('warn', html + noteHtml(d)); nextGo(); feedback('warn'); log('warn', d, '還沒付款'); return;
      }
      if (reported) {
        html += `<div class="hint">${ic('info')}<span>他回報轉帳的末五碼是 <b class="num">${e(d.payer_last5 || '—')}</b>。確定他沒有轉帳再收現金，不然會收兩次。</span></div>${noteHtml(d)}<button type="button" class="alt" id="sc-cash-alt">${ic('cash')}他沒轉帳，改收現金 ${money(bal)}</button>`;
        setPanel('warn', html); $('sc-cash-alt').addEventListener('click', () => doCash(d, true));
        nextGo(); feedback('warn'); log('warn', d, '回報轉帳、還沒對到'); return;
      }
      html += `<div class="hint">${ic('cash')}<span>${d.payment_method === 'cash' ? '' : '他選的是轉帳；'}收現金 <b class="num">${money(bal)}</b>，點清楚再按下面的按鈕。</span></div>`;
      setPanel('warn', html + noteHtml(d));
      setGo(`確認收到現金 ${money(bal)}`, 'cash', true, 'cash'); feedback('warn'); return;
    }
    if (st === 'paid') {
      setPanel('ok', `<div class="state">${ic('ok')}可以領取</div>${sub('ok', paidNow ? paidNow + '・還沒領' : '已付款・還沒領')}${head(d)}${qtyHtml(d, '這次交給他')}
${d.arrived_at ? '' : `<div class="hint">${ic('info')}<span>後台還沒標「到貨」。領巾確定在手上再交。</span></div>`}${noteHtml(d)}
<label class="proxy"><span>別人代領的話，寫代領人姓名</span><input id="sc-proxy" autocomplete="off" maxlength="40" placeholder="本人領取就不用填" enterkeyhint="done"></label>`);
      $('sc-proxy').addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); $('goBtn').click(); } });
      setGo(`確認交出 ${Number(d.qty) || 0} 條`, 'box', true, 'pickup'); feedback('ok'); return;
    }
    setPanel('warn', `<div class="state">${ic('alert')}${e(d.status_label || st)}</div>${head(d)}<div class="hint">${ic('info')}<span>這個狀態不能在這裡處理，請到後台看訂單。</span></div>${noteHtml(d)}`);
    nextGo(); feedback('warn'); log('warn', d, d.status_label || st);
  }
  function notFound(reason, code) {
    current = null;
    const c = String(code || '').trim();
    setPanel('bad', `<div class="state">${ic('xc')}找不到訂單</div><div class="who" style="font-size:22px">${e(reason || '找不到這筆訂單')}</div>
<div class="meta"><span>掃到：<span class="num">${e(c.length > 24 ? c.slice(0, 24) + '…' : c)}</span></span></div>
<div class="hint">${ic('info')}<span>下單時沒填學號，掃學生證就找不到：請他打開訂單頁的領取 QR code，或按「輸入」打訂單編號。</span></div>`);
    setGo('改用輸入', 'keyboard', true, 'find'); feedback('bad'); log('bad', null, '找不到：…' + c.slice(-4));
  }
  function choose(r) {
    current = null;
    setPanel('pick', `<div class="state">${ic('list')}這個學號有 ${r.orders.length} 筆訂單</div><div class="meta"><span>學號末四碼 <span class="num">${e(r.sid4)}</span></span></div>
<ul class="choices">${r.orders.map((o) => `<li><button type="button" data-no="${e(o.order_no)}"><b>${e(o.buyer_name)}・${Number(o.qty) || 0} 條</b><small><span class="num">${e(o.order_no)}</span>${o.why === 'member' ? '・他是這筆訂單裡的繳會費同學' : ''}</small><span class="st">${e(o.status_label)}</span></button></li>`).join('')}</ul>`);
    $('panel').querySelectorAll('[data-no]').forEach((b) => b.addEventListener('click', () => open(b.dataset.no)));
    nextGo(); feedback('warn');
  }
  function showError(msg) {
    current = null;
    setPanel('bad', `<div class="state">${ic('wifioff')}沒有完成</div><div class="who" style="font-size:22px">${e(msg)}</div><div class="hint">${ic('info')}<span>確認網路後再掃一次；一直不行的話改用後台的「領取」頁。</span></div>`);
    setGo('再掃一次', 'scan', true, 'idle'); feedback('bad');
    if (/登入/.test(msg)) setTimeout(() => showLogin(msg), 1200);
  }
  function done(title, d, count, hint) {
    setPanel('done', `<div class="state">${ic('checks')}${e(title)}</div>${head(d)}<div class="donecount">${e(count)}</div>${hint ? `<div class="hint">${ic('info')}<span>${e(hint)}</span></div>` : ''}`, 5000);
    current = null; setGo('掃下一位', 'scan', true, 'idle'); feedback('ok');
  }
  function working(text) {
    setPanel('busy', `<div class="state">${ic('loader', 'spin')}${e(text)}</div>`);
    const g = $('goBtn'); g.disabled = true; g.innerHTML = ic('loader', 'spin') + '處理中…';
  }

  // ---------- 查詢 ----------
  function parse(raw) {
    const v = String(raw || '').trim().toUpperCase().replace(/\s/g, '');
    const gm = v.match(/GS-[2-9A-HJKMNP-Z]{6}/);
    if (gm) return { no: gm[0] };
    if (/^[2-9A-HJKMNP-Z]{6}$/.test(v)) return { no: 'GS-' + v };
    return { sid: v };
  }
  async function open(no) {
    if (busy) return;
    busy = true; working('查詢中…');
    try { show(await call('gs_admin_order_detail', { p_order_no: no })); } catch (er) { const m = friendly(er); if (/找不到/.test(m)) notFound(m, no); else showError(m); } finally { busy = false; }
  }
  async function onCode(raw, src) {
    const code = String(raw || '').trim();
    if (!code || busy || !me) return;
    const now = Date.now();
    if (src === 'cam' && code === lastCode && now - lastAt < 4000) return;
    lastCode = code; lastAt = now; closeSheets();
    const q = parse(code);
    if (q.no) { await open(q.no); return; }
    busy = true; working('用學號找訂單…');
    try {
      const r = await call('gs_admin_find_by_sid', { p_code: q.sid });
      busy = false;
      if (!r || !r.found) notFound(r && r.reason, code);
      else if (r.orders.length === 1) await open(r.orders[0].order_no);
      else choose(r);
    } catch (er) { busy = false; showError(friendly(er)); }
  }

  // ---------- 動作 ----------
  async function doPickup(d) {
    const who = (($('sc-proxy') || {}).value || '').trim();
    if (busy) return;
    busy = true; working('登記領取…');
    try {
      const r = await call('gs_admin_pickup', { p_order_no: d.order_no, p_note: who ? '代領：' + who : '本人領取' });
      log('done', r, `領取 ${r.qty} 條${who ? '（代領）' : ''}`);
      done('交出了', r, `${r.qty} 條${who ? '・代領：' + who : ''}`);
    } catch (er) { showError(friendly(er)); } finally { busy = false; }
  }
  async function doCash(d, confirmFirst) {
    const bal = Number(d.balance) || 0;
    if (confirmFirst && !(await GS.ask(`${d.buyer_name} 回報過已經轉帳。確定他沒有轉帳，要改收現金 ${money(bal)}？`, '確定收現金'))) return;
    if (busy) return;
    busy = true; working('登記收款…');
    try {
      const r = await call('gs_admin_cash_pay', { p_order_no: d.order_no, p_note: '掃描器收現金' });
      log('done', r, `收現金 ${money(bal)}`);
      busy = false;
      // 領巾已經到了：收完錢直接接著交領巾；還沒到：收款完成，請他到貨後再來
      if (r.status === 'paid' && r.delivery === 'pickup' && r.arrived_at) show(r, `已收現金 ${money(bal)}`);
      else done('收到現金了', r, money(bal), r.delivery === 'pickup' ? '領巾到貨後，請他帶訂單頁的 QR code 或學生證來領。' : '');
    } catch (er) { busy = false; showError(friendly(er)); }
  }
  $('goBtn').addEventListener('click', () => {
    if (!current) return;
    const a = current.act;
    if (a === 'idle') idle();
    else if (a === 'find') openSheet('findSheet');
    else if (a === 'pickup') doPickup(current.d);
    else if (a === 'cash') doCash(current.d);
  });

  // ---------- 抽屜 ----------
  function openSheet(id) {
    closeSheets(); $('scrim').classList.add('on'); $(id).classList.add('on');
    if (id === 'findSheet') setTimeout(() => { $('q').value = ''; $('q').focus(); }, 60);
  }
  function closeSheets() { document.querySelectorAll('.sheet.on').forEach((s) => s.classList.remove('on')); $('scrim').classList.remove('on'); }
  $('scrim').addEventListener('click', closeSheets);
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && document.querySelector('.sheet.on')) closeSheets(); });
  $('findBtn').addEventListener('click', () => openSheet('findSheet'));
  $('menuBtn').addEventListener('click', () => openSheet('menuSheet'));
  $('findForm').addEventListener('submit', (ev) => { ev.preventDefault(); const v = $('q').value.trim(); if (!v) return; closeSheets(); lastCode = ''; onCode(v, 'manual'); });
  $('iosOk').addEventListener('click', closeSheets);

  // ---------- 加到主畫面 ----------
  addEventListener('beforeinstallprompt', (ev) => { ev.preventDefault(); installEvt = ev; });
  async function install() {
    closeSheets();
    if (installEvt) { installEvt.prompt(); try { await installEvt.userChoice; } catch (er) { /* 取消 */ } installEvt = null; return; }
    if (isIOS) { openSheet('iosSheet'); return; }
    GS.say(standalone ? '已經是從主畫面打開的了。' : '在瀏覽器選單選「安裝應用程式」或「加到主畫面」。');
  }
  $('mInstall').addEventListener('click', install);

  // ---------- 開始 ----------
  (async () => {
    if (GS.api.isTest) { showLogin(); return; }
    if (!window.supabase || !C.supabase || !C.supabase.url) { showLogin('還沒設定正式環境的連線（assets/config.js）'); return; }
    // 和報帳系統、幹部入口共用登入狀態（說明見 assets/shared-login.js）
    sb = window.supabase.createClient(C.supabase.url, C.supabase.anonKey, { auth: GS.sharedAuth || { persistSession: true, autoRefreshToken: true } });
    sb.auth.onAuthStateChange((ev, s) => { GS.api.setToken(s ? s.access_token : null); if (ev === 'SIGNED_OUT' && me) showLogin(); });
    const { data } = await sb.auth.getSession();
    if (data.session) { GS.api.setToken(data.session.access_token); enter(); } else showLogin();
  })();
})();
