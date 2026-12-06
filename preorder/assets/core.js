// 下單的核心：數量、會員價、領取方式、聯絡、付款、確認和送出。
// 三個版本都用這一份，只是把各區塊（data-block）放在不同位置：
// qty 數量、members 每一條的會員價、delivery 領取方式、contact 聯絡、pay 付款、total 金額、confirm 確認。
(function () {
  const C = window.GS_CONFIG, GS = window.GS, $ = GS.$, $$ = GS.$$, e = GS.esc;
  const DRAFT = 'gs_draft_v2';
  const st = { items: [{ sid: '', name: '' }], delivery: 'pickup', pay: 'transfer', f: {} };
  const FIELDS = ['b-name', 'b-phone', 'b-email', 'b-last5', 'r-name', 'r-phone', 'r-store', 'r-store-name'];
  const subs = [];
  let cat = null;
  const g = (k, d) => (cat && cat[k] != null ? cat[k] : d);
  const blocks = (name) => $$(`[data-block="${name}"]`);
  const fv = (id) => (st.f[id] || '').trim();

  // ---------- 金額（只是預估；實際由伺服器計算）----------
  const memberOn = () => g('member_price_enabled', true) !== false;
  // 後台關掉某種領取或付款方式時，改選還開著的那一種
  function fixChoice() {
    if (!cat) return;
    if (st.delivery === 'pickup' && cat.pickup_enabled === false) st.delivery = 'ship';
    if (st.delivery === 'ship' && cat.ship_enabled === false) st.delivery = 'pickup';
    if (st.pay === 'transfer' && cat.transfer_enabled === false) st.pay = 'cash';
    if (st.pay === 'cash' && cat.cash_enabled === false) st.pay = 'transfer';
  }
  function estimate() {
    const gp = g('price_general', 390), mp = g('price_member', 340), fee = g('shipping_fee', 65);
    const ship = st.delivery === 'ship', seen = new Set();
    const prices = st.items.map((it) => {
      const sid = it.sid.trim().toUpperCase();
      if (memberOn() && !ship && sid && it.name.trim() && !seen.has(sid)) { seen.add(sid); return { p: mp, member: true }; }
      return { p: gp, member: false };
    });
    const sub = prices.reduce((a, b) => a + b.p, 0);
    const nMem = prices.filter((x) => x.member).length;
    const parts = [];
    if (nMem) parts.push(`會員價 ${GS.money(mp)} × ${nMem}`);
    if (prices.length - nMem) parts.push(`一般價 ${GS.money(gp)} × ${prices.length - nMem}`);
    if (ship) parts.push(`運費 ${GS.money(fee)}`);
    return { prices, sub, fee: ship ? fee : 0, total: sub + (ship ? fee : 0), qty: prices.length, nMem, text: parts.join('・') };
  }

  // ---------- 各區塊 ----------
  const R = {
    qty(el) {
      const max = g('max_qty_per_order', 10);
      el.innerHTML = `<div class="qty-row"><div class="stepper" role="group" aria-label="數量"><button type="button" data-q="-1" aria-label="少一條">−</button><output aria-live="polite">${st.items.length}</output><button type="button" data-q="1" aria-label="多一條">＋</button></div><span class="small muted">一筆最多 ${max} 條</span></div>`;
      el.querySelector('[data-q="-1"]').disabled = st.items.length <= 1;
      el.querySelector('[data-q="1"]').disabled = st.items.length >= max;
      el.querySelectorAll('[data-q]').forEach((b) => b.addEventListener('click', () => setQty(st.items.length + Number(b.dataset.q))));
    },
    members(el) {
      if (!memberOn()) { el.innerHTML = `<p class="small muted">這次不提供會員價，每條 ${GS.money(g('price_general', 390))}。</p>`; return; }
      if (st.delivery === 'ship') { el.innerHTML = `<p class="small muted">選 7-11 寄送的訂單不適用會員價，${st.items.length} 條都是 ${GS.money(g('price_general', 390))}。</p>`; return; }
      const est = estimate();
      el.innerHTML = `<p class="small muted" style="margin-bottom:6px">有繳會費的話，填會員學號和姓名，那一條就是 ${GS.money(g('price_member', 340))}；沒填就是 ${GS.money(g('price_general', 390))}。</p>` + st.items.map((it, i) => `
<div class="scarf"><div class="scarf-h"><b>第 ${i + 1} 條</b><span class="pr" id="pr-${i}">${est.prices[i].member ? GS.money(est.prices[i].p) + '（會員價）' : GS.money(est.prices[i].p)}</span></div>
<div class="row2"><div class="field"><label for="m-sid-${i}">會員學號<span class="opt">選填</span></label><input class="input" id="m-sid-${i}" data-i="${i}" data-k="sid" maxlength="12" autocapitalize="characters" autocomplete="off" spellcheck="false" value="${e(it.sid)}"></div>
<div class="field"><label for="m-name-${i}">會員姓名<span class="opt">選填</span></label><input class="input" id="m-name-${i}" data-i="${i}" data-k="name" maxlength="20" autocomplete="off" value="${e(it.name)}"></div></div></div>`).join('');
      el.querySelectorAll('input').forEach((inp) => inp.addEventListener('input', () => {
        st.items[+inp.dataset.i][inp.dataset.k] = inp.value; err(inp, null);
        const x = estimate(); x.prices.forEach((p, i) => { const s = $('#pr-' + i); if (s) s.textContent = p.member ? GS.money(p.p) + '（會員價）' : GS.money(p.p); });
        changed(false);
      }));
    },
    delivery(el) {
      const fee = g('shipping_fee', 65), ct = C.content || {};
      const pk = ct.pickup_info || `預計 ${cat ? GS.md(cat.pickup_from) : '2/15（一）'}起（下學期開學第一週），帶訂單頁的領取碼來拿。${memberOn() ? '會員價只限這個方式。' : ''}`;
      const sp = ct.ship_info || `到貨後寒假寄出，一筆訂單一個包裹。${memberOn() ? '寄送一律一般價。' : ''}`;
      el.innerHTML = `<fieldset class="tiles"><legend class="vh">怎麼拿到領巾</legend>
${g('pickup_enabled', true) === false ? '' : `<label class="tile"><input type="radio" name="delivery" value="pickup"${st.delivery === 'pickup' ? ' checked' : ''}><span class="t">到學生會辦公室領</span><span class="p">免運費</span><span class="d">${e(pk)}</span></label>`}
${g('ship_enabled', true) === false ? '' : `<label class="tile"><input type="radio" name="delivery" value="ship"${st.delivery === 'ship' ? ' checked' : ''}><span class="t">7-11 店到店寄送</span><span class="p">＋${GS.money(fee)}</span><span class="d">${e(sp)}</span></label>`}</fieldset>
<div class="shipbox"${st.delivery === 'ship' ? '' : ' hidden'}>
<div class="row2" style="margin-top:16px"><div class="field"><label for="r-name">收件人真實姓名</label><input class="input" id="r-name" autocomplete="shipping name" maxlength="30"><span class="hint">取件時要核對證件</span></div>
<div class="field"><label for="r-phone">收件人手機</label><input class="input" id="r-phone" type="tel" inputmode="numeric" autocomplete="shipping tel" maxlength="12" placeholder="0912345678"></div></div>
<div class="row2"><div class="field"><label for="r-store">7-11 門市店號</label><input class="input" id="r-store" inputmode="numeric" maxlength="6" placeholder="6 個數字"><span class="hint">不知道店號可以到<a href="${e(C.storeLookupUrl)}" target="_blank" rel="noopener">門市查詢</a>找</span></div>
<div class="field"><label for="r-store-name">門市名稱</label><input class="input" id="r-store-name" maxlength="40" placeholder="例如 政大門市"></div></div></div>`;
      el.querySelectorAll('input[name=delivery]').forEach((r) => r.addEventListener('change', () => { st.delivery = r.value; el.querySelector('.shipbox').hidden = st.delivery !== 'ship'; blocks('members').forEach(R.members); changed(true); }));
      bindFields(el);
    },
    contact(el) {
      el.innerHTML = `<div class="field"><label for="b-name">訂購人姓名</label><input class="input" id="b-name" autocomplete="name" maxlength="30"></div>
<div class="field"><label for="b-phone">手機</label><input class="input" id="b-phone" type="tel" inputmode="numeric" autocomplete="tel" maxlength="12" placeholder="0912345678"><span class="hint">查訂單時要用</span></div>
<div class="field"><label for="b-email">Email</label><input class="input" id="b-email" type="email" autocomplete="email" maxlength="120" spellcheck="false" placeholder="學號@g.nccu.edu.tw"><span class="hint">確認信和到貨通知會寄到這裡</span></div>`;
      bindFields(el);
    },
    pay(el) {
      const cs = cat && cat.cash_sessions ? cat.cash_sessions : [];
      const cash = cs.length ? cs.slice(0, 2).map((s) => `${GS.md(s.starts_at)} ${GS.time(s.starts_at)}–${GS.time(s.ends_at)}`).join('、') + (cs.length > 2 ? ' 等' : '') : '時段公布在學生會 IG';
      el.innerHTML = `<fieldset class="tiles"><legend class="vh">付款方式</legend>
${g('transfer_enabled', true) === false ? '' : `<label class="tile"><input type="radio" name="pay" value="transfer"${st.pay === 'transfer' ? ' checked' : ''}><span class="t">轉帳</span><span class="p"></span><span class="d">送出後 ${g('transfer_hold_days', 3)} 天內，轉到學生會郵局帳戶。訂單頁會有轉帳碼。</span></label>`}
${g('cash_enabled', true) === false ? '' : `<label class="tile"><input type="radio" name="pay" value="cash"${st.pay === 'cash' ? ' checked' : ''}><span class="t">到辦公室付現金</span><span class="p"></span><span class="d">${e(cash)}，預購截止前付清。</span></label>`}</fieldset>
<div class="field last5"${st.pay === 'transfer' ? '' : ' hidden'} style="margin-top:16px"><label for="b-last5">轉出帳號末五碼</label><input class="input" id="b-last5" inputmode="numeric" maxlength="5" autocomplete="off" placeholder="5 個數字"><span class="hint">我們用末五碼和金額對帳。之後換帳戶轉，可以在訂單頁改。</span></div>`;
      el.querySelectorAll('input[name=pay]').forEach((r) => r.addEventListener('change', () => { st.pay = r.value; el.querySelector('.last5').hidden = st.pay !== 'transfer'; changed(true); }));
      bindFields(el);
    },
    total(el) {
      const x = estimate();
      el.innerHTML = `<div class="total"><span><span class="lab">預估金額</span><br><span class="small muted">${e(x.text)}</span></span><span class="amt">${GS.money(x.total)}</span></div>`;
    },
  };
  function bindFields(el) {
    el.querySelectorAll('input.input[id]').forEach((inp) => {
      if (!FIELDS.includes(inp.id)) return;
      if (st.f[inp.id] != null) inp.value = st.f[inp.id];
      inp.addEventListener('input', () => { st.f[inp.id] = inp.value; err(inp, null); changed(false); });
    });
  }
  function setQty(n) {
    const max = g('max_qty_per_order', 10);
    n = Math.max(1, Math.min(max, n));
    while (st.items.length < n) st.items.push({ sid: '', name: '' });
    while (st.items.length > n) st.items.pop();
    blocks('qty').forEach(R.qty); blocks('members').forEach(R.members); changed(true);
  }
  function changed(full) {
    blocks('total').forEach(R.total);
    save();
    subs.forEach((fn) => fn(estimate(), full));
  }

  // ---------- 錯誤訊息：寫在欄位下方，說怎麼改 ----------
  function err(inp, msg) {
    const box = inp.closest('.field') || inp.parentElement;
    let el = box.querySelector('.err');
    if (!msg) { inp.removeAttribute('aria-invalid'); if (el) el.remove(); return; }
    inp.setAttribute('aria-invalid', 'true');
    if (!el) { el = document.createElement('span'); el.className = 'err'; el.id = inp.id + '-err'; box.appendChild(el); inp.setAttribute('aria-describedby', el.id); }
    el.textContent = msg;
  }
  const phoneOk = (x) => /^09\d{8}$/.test(x.replace(/[\s-]/g, ''));
  function validate(groups) {
    const want = (k) => !groups || groups.includes(k);
    let first = null;
    const chk = (id, ok, msg) => { const inp = $('#' + id); if (!inp) return; const x = inp.value.trim(); const m = !x ? msg[0] : (ok(x) ? null : msg[1]); err(inp, m); if (m && !first) first = inp; };
    if (want('members') && st.delivery !== 'ship' && memberOn()) st.items.forEach((it, i) => {
      const a = $('#m-sid-' + i), b = $('#m-name-' + i); if (!a) return;
      const sid = a.value.trim(), nm = b.value.trim();
      if (sid && !nm) { err(b, '填了學號，也要填會員姓名'); first = first || b; } else err(b, null);
      if (nm && !sid) { err(a, '填了姓名，也要填會員學號'); first = first || a; } else if (sid && !/^[0-9A-Za-z]{7,12}$/.test(sid)) { err(a, '學號是英文和數字，7～12 碼'); first = first || a; } else err(a, null);
    });
    if (want('delivery') && st.delivery === 'ship') {
      chk('r-name', () => true, ['請填收件人真實姓名', '']);
      chk('r-phone', phoneOk, ['請填收件人手機', '手機是 09 開頭的 10 碼數字']);
      chk('r-store', (x) => /^\d{6}$/.test(x), ['請填 7-11 門市店號', '店號是 6 個數字']);
      chk('r-store-name', () => true, ['請填門市名稱', '']);
    }
    if (want('contact')) {
      chk('b-name', (x) => x.length <= 30, ['請填訂購人姓名', '姓名太長了']);
      chk('b-phone', phoneOk, ['請填手機號碼', '手機是 09 開頭的 10 碼數字，例如 0912345678']);
      chk('b-email', (x) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x), ['請填 Email', 'Email 格式不對，請再檢查一次']);
    }
    if (want('pay') && st.pay === 'transfer') chk('b-last5', (x) => /^\d{5}$/.test(x), ['請填轉出帳號末五碼', '末五碼是 5 個數字']);
    return first;
  }

  function payload() {
    const ship = st.delivery === 'ship';
    return {
      buyer_name: fv('b-name'), phone: fv('b-phone'), email: fv('b-email'),
      delivery: st.delivery, payment_method: st.pay, payer_last5: st.pay === 'transfer' ? fv('b-last5') : null,
      items: st.items.map((it) => (ship || !memberOn() ? {} : { member_sid: it.sid.trim(), member_name: it.name.trim() })),
      shipment: ship ? { recipient_name: fv('r-name'), recipient_phone: fv('r-phone'), store_id: fv('r-store'), store_name: fv('r-store-name') } : null,
    };
  }

  // ---------- 草稿：填到一半的資料只存在這台裝置 24 小時，不經過伺服器 ----------
  function save() { try { localStorage.setItem(DRAFT, JSON.stringify({ t: Date.now(), items: st.items, delivery: st.delivery, pay: st.pay, f: st.f })); } catch (x) { /* 無痕模式 */ } }
  function restore() {
    try {
      const d = JSON.parse(localStorage.getItem(DRAFT) || 'null');
      if (!d || Date.now() - d.t > 86400000) { localStorage.removeItem(DRAFT); return; }
      if (d.items && d.items.length) st.items = d.items;
      st.delivery = d.delivery === 'ship' ? 'ship' : 'pickup'; st.pay = d.pay === 'cash' ? 'cash' : 'transfer'; st.f = d.f || {};
    } catch (x) { /* 草稿壞掉就略過 */ }
  }

  // ---------- 確認：摘要＋四項勾選＋送出 ----------
  function confirmHtml(opts) {
    const p = payload(), x = estimate();
    const pickup = cat ? GS.date(cat.pickup_from) : '2027 年 2 月 15 日', th = g('threshold', 300);
    const edit = (step, label) => (opts && opts.edit ? ` <button type="button" class="linkbtn small" data-edit="${step}">改${label}</button>` : '');
    return `<dl class="sum">
<dt>數量</dt><dd>${p.items.length} 條${edit('qty', '數量')}</dd>
<dt>預估金額</dt><dd><b class="num" style="font-size:20px">${GS.money(x.total)}</b>　<span class="small muted">${e(x.text)}</span></dd>
<dt>怎麼拿</dt><dd>${p.delivery === 'ship' ? `7-11 寄送：${e(p.shipment.store_name)}（${e(p.shipment.store_id)}），收件人 ${e(p.shipment.recipient_name)}` : `到學生會辦公室領，預計 ${pickup}起`}${edit('delivery', '領取方式')}</dd>
<dt>付款</dt><dd>${p.payment_method === 'transfer' ? `轉帳，送出後 ${g('transfer_hold_days', 3)} 天內（末五碼 ${e(p.payer_last5)}）` : '到辦公室付現金，預購截止前付清'}${edit('pay', '付款')}</dd>
<dt>訂購人</dt><dd>${e(p.buyer_name)}・${e(p.phone)}<br>${e(p.email)}${edit('contact', '聯絡資料')}</dd>
<dt>截止</dt><dd>${cat && cat.preorder_close_at ? GS.dt(cat.preorder_close_at) : T(null)}</dd></dl>
<div class="checks" style="margin-top:18px">${[
      `這是預購：滿 ${th} 條才製作，沒滿全額退款。辦公室領取預計 ${pickup}起，寄送的寒假寄出。`,
      '領巾圖片是示意圖，結單前會公布廠商打樣的實物照片。',
      '預購截止、學生會向廠商下單後，到拿到領巾前不能取消；拿到後 7 天內可以不說明理由退貨。',
      '我看過也同意<button type="button" class="linkbtn" data-term="t-group">預購須知</button>和<button type="button" class="linkbtn" data-term="t-privacy">個人資料蒐集告知</button>。',
    ].map((t, i) => `<label class="check"><input type="checkbox" id="ck${i}"><span>${t}</span></label>`).join('')}</div>
<p class="err" id="send-err" role="alert" hidden style="margin-top:10px"></p>`;
  }
  const T = GS.pending;
  let sending = false;
  async function submit(btn) {
    if (sending) return;
    const er = $('#send-err');
    if (!$$('.checks input').every((c) => c.checked)) { er.textContent = '請先勾選上面四項，確認後才能送出。'; er.hidden = false; return; }
    sending = true; er.hidden = true;
    const label = btn.innerHTML; btn.disabled = true; btn.textContent = '送出中…';
    try {
      const p = payload(); p.agree_rules = true; p.agree_privacy = true;
      const token = window.turnstile && C.turnstileSiteKey ? window.turnstile.getResponse() : '';
      const r = await GS.api.createOrder(p, token);
      GS.rememberToken(r.lookup_token);
      try { localStorage.removeItem(DRAFT); } catch (x) { /* 無痕模式 */ }
      location.href = 'order.html#t=' + r.lookup_token + '&new=1';
    } catch (x) {
      er.textContent = '抱歉，訂單沒有送出：' + (x && x.message ? x.message : '連線有問題') + '。你填的資料都還在，可以改好再送一次；一直不行的話請私訊學生會 IG。';
      er.hidden = false; btn.disabled = false; btn.innerHTML = label; sending = false;
    }
  }

  GS.Order = {
    get cat() { return cat; }, st, estimate, validate, payload, confirmHtml, submit, setQty,
    render(root) { Object.keys(R).forEach((k) => $$(`[data-block="${k}"]`, root).forEach(R[k])); },
    onChange(fn) { subs.push(fn); },
    // 讀規則；回傳 catalog（讀不到時丟錯）
    init() {
      restore();
      GS.Order.render();
      GS.Order.ready = GS.api.catalog().then((c) => { cat = c; if (GS.applyContent) GS.applyContent(c); fixChoice(); GS.Order.render(); changed(true); return c; });
      return GS.Order.ready;
    },
    ready: Promise.resolve(null),
    closedText() {
      if (!cat || cat.is_open) return '';
      if (cat.paused) return cat.pause_message || '預購暫停接單中，請稍後再來。下過訂單的人可以查訂單看進度。';
      return cat.closed ? '預購已經截止。下過訂單的人可以查訂單看進度。' : `預計 ${GS.dt(cat.preorder_open_at)} 開放預購。`;
    },
    loadTurnstile(el) {
      if (!(C.turnstileSiteKey && C.backend === 'supabase') || !el) return;
      const s = document.createElement('script'); s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js'; s.async = true; document.head.appendChild(s);
      el.innerHTML = `<div class="cf-turnstile" data-sitekey="${e(C.turnstileSiteKey)}" data-language="zh-tw"></div>`;
    },
  };
})();
