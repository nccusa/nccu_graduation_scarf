// 我的訂單：用專屬連結開，或用手機＋Email 查。顯示狀態、付款資訊或領取碼、改領取方式、取消、須知。
(function () {
  const C = window.GS_CONFIG, GS = window.GS, $ = GS.$, $$ = GS.$$, e = GS.esc, T = GS.pending;
  const view = $('#view');
  let cat = null;
  const S = C.seller;
  $('#foot').innerHTML = `<div class="in"><div class="sa"><img src="assets/sa-mark.svg" alt="" width="34" height="34"><span><strong>${e(S.name)}</strong>（賣方）</span></div><p>Email <a href="mailto:${e(S.email)}">${e(S.email)}</a>・IG <a href="${e(S.instagramUrl)}" target="_blank" rel="noopener">${e(S.instagram)}</a></p><p id="keynote" hidden>這一頁的網址等於這筆訂單的鑰匙，請不要轉給別人。</p></div>`;

  // 舊式 ?t= 連結：先把訂單鑰匙移到 # 後面（網址列和 GA 看得到的網址就不會有它）
  try {
    const q0 = new URLSearchParams(location.search), t0 = q0.get('t');
    if (t0) {
      q0.delete('t'); const h0 = new URLSearchParams(location.hash.replace(/^#/, '')); if (!h0.get('t')) h0.set('t', t0);
      history.replaceState(null, '', location.pathname + (q0.toString() ? '?' + q0 : '') + '#' + h0);
    }
  } catch (x) { /* 舊瀏覽器 */ }
  // GA：訂單頁做了什麼（只送動作代號）
  const act = async (name, pr) => { const r = await pr; GS.track('order_action', { action: name }); return r; };
  function tokenFromUrl() {
    const h = new URLSearchParams(location.hash.replace(/^#/, ''));
    const q = new URLSearchParams(location.search);
    return h.get('t') || q.get('t') || '';
  }
  const isNew = () => new URLSearchParams(location.hash.replace(/^#/, '')).get('new') === '1';

  // ---------- 查詢 ----------
  function lookupView(msg) {
    const known = GS.knownTokens();
    view.innerHTML = `
<section class="ohead"><p class="lbl">畢業領巾預購</p><h1 class="h1">查訂單</h1>
<p class="lede">輸入下單時填的手機和 Email。</p></section>
${msg ? `<p class="err box" role="alert">${e(msg)}</p>` : ''}
<form class="card lookup" id="lk" novalidate>
<div class="field"><label for="lk-phone">手機</label><input class="input" type="tel" id="lk-phone" autocomplete="tel" inputmode="tel" maxlength="16" placeholder="0912345678"></div>
<div class="field"><label for="lk-email">Email</label><input class="input" type="email" id="lk-email" autocomplete="email" maxlength="120" spellcheck="false"></div>
<p class="err" id="lk-err" role="alert" hidden></p>
<button class="btn btn-primary btn-block" type="submit">查詢</button>
</form>
<div id="lk-res"></div>
${known.length ? `<p class="small" style="margin-top:24px">這台裝置下過的訂單：${known.map((t, i) => `<a href="order.html#t=${e(t)}">第 ${i + 1} 筆</a>`).join('、')}</p>` : ''}`;
    GS.livePhone($('#lk-phone'));
    $('#lk').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const er = $('#lk-err'); er.hidden = true;
      if ($('#lk-phone')._live.bad('請填下單時填的手機')) { $('#lk-phone').focus(); return; }
      const btn = $('#lk button[type=submit]'); btn.disabled = true;
      try {
        const list = await GS.api.findOrders(GS.normPhone($('#lk-phone').value), GS.cleanEmail($('#lk-email').value));
        GS.track('order_lookup', { result: list.length ? 'found' : 'none' });
        $('#lk-res').innerHTML = list.length ? `<h2 class="h3" style="margin-top:28px">找到 ${list.length} 筆</h2><ul class="olist">${list.map((o) => `<li><a href="order.html#t=${e(o.token)}"><span><b class="num">${e(o.order_no)}</b>　${o.qty} 條・${o.delivery === 'ship' ? '寄送' : '辦公室領取'}<br><span class="muted small">${GS.dt(o.created_at)} 下單</span></span><span class="r">${e(o.status_label)}<br><b class="num">${GS.money(o.total)}</b></span></a></li>`).join('')}</ul>`
          : '<p class="note">找不到訂單。請確認手機和 Email 是下單時填的；還是找不到的話，私訊學生會 IG，告訴我們你的姓名和大約下單時間。</p>';
      } catch (err) { er.textContent = err.message; er.hidden = false; GS.track('order_lookup', { result: 'error' }); }
      btn.disabled = false;
    });
  }

  // ---------- 訂單 ----------
  // v4：像購物網站的訂單進度（確認訂單 → 已付款 → 製作中 → 待取貨），每一步寫時間。製作中、到貨由後台「開賣設定」標記
  const CHECK = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  function track(o) {
    const ship = o.delivery === 'ship', paid = !['pending', 'reported'].includes(o.status);
    const end = ['picked_up', 'shipped', 'returned'].includes(o.status);
    const t = (d) => (d ? `${GS.md(d).replace(/（.）/, '')} ${GS.time(d)}` : '');
    const st = [
      { n: '確認訂單', at: o.created_at, done: true },
      { n: '已付款', at: o.paid_at, done: paid, sub: paid ? '' : o.status === 'reported' ? '核對中' : '待付款' },
      { n: '製作中', at: o.producing_at, done: paid && !!o.arrived_at, now: paid && !!o.producing_at && !o.arrived_at },
      { n: end ? (ship ? '已寄出' : '已領取') : (ship ? '待寄出' : '待取貨'), at: end ? (ship ? o.shipped_at : o.picked_up_at) : o.arrived_at, done: end, now: paid && !!o.arrived_at && !end },
    ];
    if (!paid) st[1].now = true;
    let cur = 0; st.forEach((x, i) => { if (x.done || x.now) cur = i; });
    const close = cat && cat.preorder_close_at ? GS.dt(cat.preorder_close_at) : '預購截止';
    const msg = !paid ? (o.status === 'reported' ? `已收到你的轉帳回報，我們會在 ${cat ? cat.confirm_workdays : 3} 個工作天內確認。`
        : o.payment_method === 'cash' ? '請在你選的時段到學生會辦公室付現金，付款後這裡會更新。' : `請在 ${GS.dt(o.payment_deadline)} 前轉帳，付款確認後這裡會更新。`)
      : end ? (ship ? `已經寄出${o.shipment && o.shipment.tracking_code ? `，寄件編號 ${e(o.shipment.tracking_code)}` : ''}。` : '已經領取，謝謝你的支持！')
      : o.arrived_at ? (ship ? '領巾到貨了，寄送的訂單依序寄出中。' : `領巾到貨了！${GS.Info ? e(GS.Info.pickupText(cat)) + '，' : ''}帶下面的領取碼到學生會辦公室領取。`)
      : o.producing_at ? '學生會已經向廠商下單，領巾製作中，到貨會寄信通知你。'
      : `已收到款項。預購截止（${e(close)}）時滿 ${cat ? cat.threshold : 300} 條，就向廠商下單製作。`;
    return `<div class="track-wrap"><ol class="track" aria-label="訂單進度" style="--f:${(cur / 3).toFixed(3)}">${st.map((x) => `<li class="${x.done ? 'done' : x.now ? 'now' : ''}"${x.now ? ' aria-current="step"' : ''}><span class="dot">${x.done ? CHECK : ''}</span><span class="n">${x.n}</span><span class="at">${x.done && x.at ? t(x.at) : x.sub || ''}</span></li>`).join('')}</ol>
<p class="track-msg">${msg}</p></div>`;
  }
  function memberWhy(it) {
    const mn = GS.pn('member');
    return ({ matched: mn, used: '這個學號的會費優惠額度已經被別筆訂單用掉（可能是看摘要和送出之間被用掉），以' + GS.pn('general') + '計算。如果是本人，可以帶學生證到辦公室請財務把額度轉回來',
      not_found: '會費名單比對不到，以' + GS.pn('general') + '計算。確定有繳會費的話請私訊學生會，我們人工確認後幫你改', ship: '寄送訂單不適用' + mn + '（12/8 以前的規則）', manual: mn + '（學生會人工確認）',
      unverified: '送出時人機驗證沒有通過，這次沒有比對會費名單，以' + GS.pn('general') + '計算。確定有繳會費的話請私訊學生會，我們人工確認後幫你改',
      limited: '同一個網路一小時內比對太多次，這一位沒有比對，以' + GS.pn('general') + '計算。確定有繳會費的話請私訊學生會，我們人工確認後幫你改',
      transferred: '這個會費優惠額度已經轉給繳會費同學本人的訂單，這一條改以' + GS.pn('general') + '計算，差額在領取時補', none: '' })[it.member_check] || '';
  }

  function render(o) {
    const kn = $('#keynote'); if (kn) kn.hidden = false;
    const pending = ['pending', 'reported'].includes(o.status);
    const hold = cat ? cat.transfer_hold_days : 3;
    let html = `
<section class="ohead">
  ${isNew() ? '<p class="note"><b>訂單送出了。</b>這一頁就是你的訂單頁，請加入書籤或留著確認信，之後用它看進度和付款資訊。</p>' : ''}
  <p class="lbl">訂單編號</p>
  <h1 class="ono num">${e(o.order_no)}</h1>
  <p class="st"><span class="pill ${e(o.status)}">${e(o.status_label)}</span>${o.is_test ? ' <span class="muted small">測試訂單</span>' : ''}</p>
  ${['cancelled', 'refunded'].includes(o.status) ? `<p class="muted">${o.status === 'cancelled' ? `已在 ${GS.dt(o.cancelled_at)} 取消：${e(o.cancel_reason || '')}` : '已退款'}</p>` :
  track(o)}
</section>`;

    // 付款（轉帳）
    if (pending && o.payment_method === 'transfer' && o.pay) {
      const pay = o.pay, memo = o.memo_code;
      const qr = GS.twqr(pay, memo);
      html += `
<section class="card" aria-labelledby="h-pay">
  <h2 class="h3" id="h-pay">付款：轉帳</h2>
  <p class="amount num">${GS.money(pay.amount)}</p>
  <p>請在 <strong>${GS.dt(o.payment_deadline)}</strong> 前轉帳，轉帳備註填 <strong class="num">${e(memo)}</strong>（訂單編號後 6 碼）。超過期限沒付款，訂單會自動取消。</p>
  ${o.is_test ? '<p class="note"><b>測試環境：</b>下面的帳號是假的，請勿轉帳。要看付款後的畫面，按頁面下方的「模擬付款」。</p>' : ''}
  <div class="paygrid">
    ${qr ? `<div><div class="qrbox" aria-label="付款用轉帳碼">${qr}</div><p class="small muted" style="margin-top:6px">用銀行 App 掃描。有些銀行不會自動帶入金額或備註，轉帳前請核對。</p></div>` : ''}
    <table class="paytable">
      <tr><th scope="row">銀行</th><td>${e(pay.bank_name)}（${e(pay.bank_code)}）</td><td></td></tr>
      <tr><th scope="row">帳號</th><td>${pay.account_no ? e(pay.account_no) : '<span class="tbd">收款帳號尚未設定</span>'}</td><td>${pay.account_no ? `<button type="button" class="cbtn copy" data-copy="${e(pay.account_no)}">複製</button>` : ''}</td></tr>
      <tr><th scope="row">戶名</th><td>${e(pay.account_name || '')}</td><td></td></tr>
      <tr><th scope="row">金額</th><td>${GS.money(pay.amount)}</td><td><button type="button" class="cbtn copy" data-copy="${pay.amount}">複製</button></td></tr>
      <tr><th scope="row">備註</th><td>${e(memo)}</td><td><button type="button" class="cbtn copy" data-copy="${e(memo)}">複製</button></td></tr>
    </table>
  </div>
  <p class="small" style="margin-top:14px">我們會用「轉出帳號末五碼」和金額核對你的轉帳，目前登記的末五碼是 <strong class="num">${e(o.payer_last5 || '')}</strong>。轉帳後 ${cat ? cat.confirm_workdays : 3} 個工作天內確認，確認後這一頁會出現領取碼，也會寄信通知你。</p>
  <details class="acc no-print"><summary><span class="q">用別的帳戶轉帳？更新末五碼</span></summary><div class="body">
    <form id="rp" novalidate>
      <div class="field"><label for="rp-bank">轉出銀行<span class="opt">選填</span></label><input class="input" type="text" id="rp-bank" maxlength="30"></div>
      <div class="field"><label for="rp-last5">轉出帳號末五碼</label><input class="input" type="text" id="rp-last5" inputmode="numeric" maxlength="5"></div>
      <p class="err" id="rp-err" role="alert" hidden></p>
      <button class="btn btn-ghost" type="submit">更新末五碼</button>
    </form></div>
  </details>
</section>`;
    }
    // 付款（現金）：v4 同學選的時段，付款前可以改
    if (pending && o.payment_method === 'cash') {
      const sel = o.cash_session, opts = o.cash_sessions || [];
      const slot = (s) => `${GS.md(s.starts_at)} ${GS.time(s.starts_at)}–${GS.time(s.ends_at)}`;
      const okSel = sel && sel.active;
      html += `
<section class="card" aria-labelledby="h-cash">
  <h2 class="h3" id="h-cash">付款：到辦公室付現金</h2>
  <p class="amount num">${GS.money(o.balance)}</p>
  ${okSel ? `<p>請在 <strong>${e(slot(sel))}</strong> 到${e(sel.place)}付款，報訂單編號 <strong class="num">${e(o.order_no)}</strong>。預購截止（${GS.dt(o.payment_deadline)}）前沒付款，訂單會取消。</p>`
    : sel ? `<p class="note"><b>你選的時段（${e(slot(sel))}）已經取消或結束了。</b>請在下面重新選一個時段。</p>`
    : opts.length ? `<p>請選一個你會來付款的時段，報訂單編號 <strong class="num">${e(o.order_no)}</strong>。預購截止（${GS.dt(o.payment_deadline)}）前沒付款，訂單會取消。</p>` : ''}
  ${opts.length && o.can_change_cash_session ? `<form id="cs-form" class="no-print" novalidate style="margin-top:14px">
    <div class="field"><label for="cs-slot">${okSel ? '要改時段的話' : '選時段'}</label><select class="input" id="cs-slot">${okSel ? '' : '<option value="">請選擇</option>'}${[...new Set(opts.map((s) => GS.md(s.starts_at)))].map((d) => `<optgroup label="${e(d)}">${opts.filter((s) => GS.md(s.starts_at) === d).map((s) => `<option value="${e(s.id)}"${okSel && sel.id === s.id ? ' selected' : ''}>${e(slot(s))}・${e(s.place)}</option>`).join('')}</optgroup>`).join('')}</select></div>
    <p class="err" id="cs-err" role="alert" hidden></p>
    <button class="btn btn-ghost" type="submit">${okSel ? '改成這個時段' : '選這個時段'}</button>
  </form>` : ''}
  ${opts.length ? '' : '<p class="note">繳費時段待公布，公布後會寫在這裡和學生會 IG。</p>'}
</section>`;
    }
    // 領取碼
    if (o.pickup_code) {
      html += `
<section class="card" aria-labelledby="h-pick">
  <h2 class="h3" id="h-pick">領取碼</h2>
  <div class="pickup-code">
    <div class="qrbox">${GS.qrSvg(o.pickup_code)}</div>
    <p class="no num">${e(o.pickup_code)}</p>
    <p class="small muted">這是領取碼，不是付款碼。${e(GS.Info ? GS.Info.pickupText(cat) : '時間確定後公布')}到學生會辦公室出示這個畫面領取${o.has_sid ? '，或直接給幹部掃你的學生證' : ''}。可以截圖存起來。</p>
  </div>
</section>`;
    } else if (o.status === 'paid' && o.delivery === 'ship') {
      html += `<section class="card"><h2 class="h3">寄送</h2><p>付款已確認。${e(GS.Info ? GS.Info.shipText(cat) : '貨到後依序寄出')}，寄出時會寄信給你寄件編號。</p></section>`;
    }

    // 明細
    html += `
<section class="sec" aria-labelledby="h-items">
  <h2 class="h3" id="h-items">明細</h2>
  <ul class="items">
    ${o.items.map((it) => `<li><span>第 ${it.seq} 條${memberWhy(it) ? `<span class="why">${e(memberWhy(it))}</span>` : ''}</span><span class="num">${GS.money(it.unit_price)}</span></li>`).join('')}
    ${o.shipping_fee ? `<li><span>7-11 運費</span><span class="num">${GS.money(o.shipping_fee)}</span></li>` : ''}
    <li class="tot"><strong>合計</strong><strong class="num">${GS.money(o.total)}</strong></li>
    ${o.paid_amount ? `<li><span>已付款</span><span class="num">${GS.money(o.paid_amount)}</span></li>` : ''}
  </ul>
  <dl class="sum" style="margin-top:18px">
    <dt>訂購人</dt><dd>${e(o.buyer_name)}、${e(o.phone)}</dd>
    <dt>Email</dt><dd><span id="em-now">${e(o.email)}</span>${['pending', 'reported', 'paid'].includes(o.status) ? ` <button type="button" class="linkbtn small" id="em-edit">打錯了，改 Email</button>
      <form id="em-form" hidden novalidate style="margin-top:8px"><div class="field"><label for="em-in" class="vh">新的 Email</label><input class="input" id="em-in" type="email" autocomplete="email" maxlength="120" spellcheck="false" value="${e(o.email)}"><span class="hint" id="em-tip" hidden></span><span class="err" id="em-err" hidden></span></div>
      <div class="actrow"><button type="submit" class="btn btn-primary btn-sm">儲存</button><button type="button" class="btn btn-ghost btn-sm" id="em-cancel">不改了</button></div></form>` : ''}</dd>
    <dt>領取方式</dt><dd>${o.delivery === 'ship' && o.shipment ? `7-11 寄送：${e(o.shipment.store_name)}（${e(o.shipment.store_id)}），收件人 ${e(o.shipment.recipient_name)} ${e(o.shipment.recipient_phone)}` : '學生會辦公室領取'}</dd>
    <dt>付款方式</dt><dd>${o.payment_method === 'cash' ? '現金' : o.payment_method === 'transfer' ? '轉帳' : '不用付款'}</dd>
    <dt>下單時間</dt><dd>${GS.dt(o.created_at)}</dd>
  </dl>
</section>`;

    // 改領取方式／門市
    if (o.can_change_delivery || o.can_change_store) {
      const ship = o.delivery === 'ship', sh = o.shipment || {};
      html += `
<section class="sec no-print" aria-label="修改訂單">
  <details class="acc"><summary><span class="q">${o.can_change_delivery ? '改領取方式或寄送資料' : '改寄送門市或收件人'}</span><span class="s">預購截止前都可以改，運費多退少補</span></summary><div class="body">
  <form id="chg" novalidate>
    ${o.can_change_delivery ? `<fieldset class="tiles"><legend class="vh">領取方式</legend>
      <label class="tile"><input type="radio" name="dv" value="pickup" ${!ship ? 'checked' : ''}><span class="t">到學生會辦公室領</span><span class="p">免運費</span><span class="d">不用運費</span></label>
      <label class="tile"><input type="radio" name="dv" value="ship" ${ship ? 'checked' : ''}><span class="t">7-11 店到店寄送</span><span class="p">＋${GS.money(cat ? cat.shipping_fee : 75)}</span><span class="d">${e(GS.pn('member'))}照樣算，另加運費</span></label>
    </fieldset>` : '<input type="hidden" name="dv" value="ship">'}
    <div id="chg-ship" ${ship ? '' : 'hidden'} style="margin-top:16px">
      <div class="field"><label for="c-rn">收件人真實姓名</label><input class="input" type="text" id="c-rn" maxlength="30" value="${e(sh.recipient_name || '')}" autocomplete="shipping name"></div>
      <div class="field"><label for="c-rp">收件人手機</label><input class="input" type="tel" id="c-rp" maxlength="16" inputmode="tel" value="${e(sh.recipient_phone || '')}"></div>
      <div class="field"><label for="c-sid">7-11 門市店號</label><input class="input" type="text" id="c-sid" maxlength="6" inputmode="numeric" value="${e(sh.store_id || '')}"><span class="hint">不知道店號可以到<a href="${e(C.storeLookupUrl)}" target="_blank" rel="noopener">門市查詢</a>找</span></div>
      <div class="field"><label for="c-sn">門市名稱</label><input class="input" type="text" id="c-sn" maxlength="40" value="${e(sh.store_name || '')}"></div>
    </div>
    <p class="err" id="chg-err" role="alert" hidden></p>
    <button class="btn btn-ghost" type="submit" style="margin-top:12px">儲存變更</button>
  </form></div></details>
</section>`;
    }
    // 取消
    if (o.can_cancel) {
      html += `<section class="sec no-print"><button type="button" class="linkbtn" id="cancel">取消這筆訂單</button><span class="small muted">　付款前可以自己取消，${e(GS.pn('member'))}的額度會釋出。</span></section>`;
    }
    if (o.is_test && pending && GS.api.isTest) {
      html += `<section class="sec no-print"><button type="button" class="btn btn-ghost" id="testpay">模擬付款（測試用）</button></section>`;
    }
    // 須知：一節一節收起來
    html += `
<section class="sec" aria-labelledby="h-terms">
  <h2 class="h3" id="h-terms">預購須知</h2>
  <p class="small muted" style="margin-bottom:10px">下單時同意的版本。</p>
  <div>${GS.termsList(cat).map((t) => GS.Info.acc(t.id, e(t.title), e(t.sum), t.html)).join('')}${GS.Info.acc('t-privacy', '個人資料蒐集告知', '蒐集哪些資料、用在哪裡、存多久', GS.privacy())}</div>
  ${GS.api.isTest ? '' : '<p class="no-print" style="margin-top:16px"><button type="button" class="btn btn-ghost" onclick="window.print()">列印或另存 PDF</button></p>'}
</section>`;
    view.innerHTML = html;
    bind(o);
    document.title = `${o.order_no}｜我的訂單｜畢業領巾預購`;
  }

  function bind(o) {
    const token = o.lookup_token;
    $$('.copy').forEach((b) => b.addEventListener('click', () => GS.copy(b.dataset.copy, b)));
    const csf = $('#cs-form');
    if (csf) csf.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const v = $('#cs-slot').value, er = $('#cs-err');
      if (!v) { er.textContent = '請選一個時段'; er.hidden = false; return; }
      try { render(await act('cash_session', GS.api.updateCashSession(token, v))); } catch (err) { er.textContent = err.message; er.hidden = false; }
    });
    const rp = $('#rp');
    if (rp) rp.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      try { render(await act('report_transfer', GS.api.reportTransfer(token, { bank: $('#rp-bank').value, last5: $('#rp-last5').value }))); }
      catch (err) { const er = $('#rp-err'); er.textContent = err.message; er.hidden = false; }
    });
    const chg = $('#chg');
    if (chg) {
      $$('input[name=dv]', chg).forEach((r) => r.addEventListener('change', () => { $('#chg-ship').hidden = r.value !== 'ship' || !r.checked; }));
      GS.livePhone($('#c-rp')); GS.live($('#c-sid'), GS.digitsCheck(6, '7-11 店號'));
      chg.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const dv = ($('input[name=dv]:checked', chg) || $('input[name=dv]', chg)).value;
        const p = { delivery: dv };
        if (dv === 'ship') { const bad = ['#c-rp', '#c-sid'].find((id) => $(id)._live.bad(id === '#c-rp' ? '請填收件人手機' : '請填 7-11 門市店號')); if (bad) { $(bad).focus(); return; } }
        if (dv === 'ship') p.shipment = { recipient_name: $('#c-rn').value, recipient_phone: GS.normPhone($('#c-rp').value), store_id: $('#c-sid').value.normalize('NFKC').replace(/\s+/g, ''), store_name: $('#c-sn').value };
        try { render(await act('update_delivery', GS.api.updateDelivery(token, p))); }
        catch (err) { const er = $('#chg-err'); er.textContent = err.message; er.hidden = false; }
      });
    }
    const ee = $('#em-edit'), ef = $('#em-form');
    if (ee && ef) {
      ee.addEventListener('click', () => { ef.hidden = false; ee.hidden = true; $('#em-in').focus(); });
      $('#em-cancel').addEventListener('click', () => { ef.hidden = true; ee.hidden = false; });
      GS.watchEmail($('#em-in'), $('#em-tip'));
      ef.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const v = GS.cleanEmail($('#em-in').value), er = $('#em-err'); er.hidden = true;
        if ($('#em-in')._live.bad('請填 Email')) { $('#em-in').focus(); return; }
        try { render(await act('update_email', GS.api.updateEmail(token, v))); } catch (err) { er.textContent = err.message; er.hidden = false; }
      });
    }
    const cb = $('#cancel');
    if (cb) cb.addEventListener('click', async () => {
      if (!(await GS.ask(`確定要取消訂單 ${o.order_no}？取消後不能恢復，要買的話要重新下單。`, '取消訂單', '不取消'))) return;
      try { render(await act('cancel', GS.api.cancelOrder(token))); } catch (err) { GS.say(err.message); }
    });
    const tp = $('#testpay');
    if (tp) tp.addEventListener('click', async () => { try { render(await GS.api.testPay(token)); } catch (err) { GS.say(err.message); } });
  }

  async function load() {
    const t = tokenFromUrl();
    if (!t) { lookupView(); return; }
    try {
      const o = await GS.api.getOrder(t);
      if (!o) { lookupView('這個連結找不到訂單，可能網址不完整。可以用手機和 Email 查詢。'); GS.track('order_view', { status: 'not_found' }); return; }
      GS.rememberToken(t);
      render(o);
      GS.track('order_view', { status: o.status, is_new: isNew() ? 1 : 0 });
    } catch (err) { view.innerHTML = `<p class="err box" role="alert" style="margin-top:24px">抱歉，現在讀不到訂單（${e(err.message)}）。請重新整理頁面；一直不行的話請私訊學生會 IG。</p>`; }
  }

  GS.reveal(); GS.testPill('');
  window.addEventListener('hashchange', load);
  GS.api.catalog().then((c) => { cat = c; if (GS.applyContent) GS.applyContent(c); }).catch(() => {}).finally(load);
})();
