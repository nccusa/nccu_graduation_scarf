// 下單的核心：數量、會費優惠價、領取方式、聯絡、付款、確認和送出。
// 三個版本都用這一份，只是把各區塊（data-block）放在不同位置：
// qty 數量、members 會費優惠價、delivery 領取方式、contact 聯絡、pay 付款、total 金額、confirm 確認。
// 數量不設上限（後台可以另外設；伺服器另有每筆 200 條的保險上限）。會費優惠價：每位繳會費同學 1 條（12/8 22:10 會長：7-11 寄送也可以用，不限到辦公室領）。
// v3（12/8）：會費名單比對在「看訂單摘要」時由伺服器做（要過人機驗證），預估金額照比對結果算，不先假設會員都是 340。
(function () {
  const C = window.GS_CONFIG, GS = window.GS, $ = GS.$, $$ = GS.$$, e = GS.esc;
  const DRAFT = 'gs_draft_v3';
  const HARD_MAX = 200;
  // memUse：有沒有勾「要用會費優惠價」（12/9 會長同意 GPT 的建議：先勾才展開學號姓名欄）；rSame：收件人就是訂購人
  const st = { qty: 1, members: [{ sid: '', name: '' }], memUse: false, rSame: true, delivery: 'pickup', pay: 'transfer', f: {}, pc: null, pcKey: '' };
  const FIELDS = ['b-name', 'b-phone', 'b-email', 'b-sid', 'b-last5', 'r-name', 'r-phone', 'r-store', 'r-store-name'];
  const subs = [];
  let cat = null;
  const g = (k, d) => (cat && cat[k] != null ? cat[k] : d);
  const blocks = (name) => $$(`[data-block="${name}"]`);
  const fv = (id) => (st.f[id] || '').trim();

  // ---------- 金額（只是預估；實際由伺服器計算）----------
  const memberOn = () => g('member_price_enabled', true) !== false;
  const memberUse = () => memberOn() && st.memUse;   // 後台開著，而且同學勾了要用
  // 後台關掉某種領取或付款方式時，改選還開著的那一種
  function fixChoice() {
    if (!cat) return;
    if (st.delivery === 'pickup' && cat.pickup_enabled === false) st.delivery = 'ship';
    if (st.delivery === 'ship' && cat.ship_enabled === false) st.delivery = 'pickup';
    if (st.pay === 'transfer' && cat.transfer_enabled === false) st.pay = 'cash';
    if (st.pay === 'cash' && cat.cash_enabled === false) st.pay = 'transfer';
  }
  const maxQty = () => g('max_qty_per_order', null) || HARD_MAX;
  // 填了學號和姓名的會員（同一個學號只算一次）
  function memberList() {
    const seen = new Set();
    return st.members.filter((m) => {
      const sid = m.sid.trim().toUpperCase();
      if (!sid || !m.name.trim() || seen.has(sid)) return false;
      seen.add(sid); return true;
    });
  }
  // 伺服器比對結果只對「同一份訂單內容」有效；改了數量、會員或領取方式就要重新比對
  const pcKeyNow = () => JSON.stringify([st.qty, st.delivery, memberUse() ? memberList().map((m) => [m.sid.trim().toUpperCase(), m.name.trim()]) : []]);
  const pcValid = () => st.pc && st.pcKey === pcKeyNow();
  function estimate() {
    const gp = g('price_general', 390), mp = g('price_member', 340), fee = g('shipping_fee', 75);
    const ship = st.delivery === 'ship';
    const filled = memberUse() ? Math.min(memberList().length, st.qty) : 0;
    // 12/8 會長選「手機下方常駐金額列」：還沒比對時，先假設填的會員都符合（預估），看訂單摘要時才真的比對
    const pending = filled > 0 && !pcValid();
    const nMem = pcValid() ? st.pc.matched : filled;
    const sub = nMem * mp + (st.qty - nMem) * gp;
    const lines = [];
    if (nMem) lines.push([`${GS.pn('member')} ${GS.money(mp)} × ${nMem}`, GS.money(nMem * mp)]);
    if (st.qty - nMem) lines.push([`${GS.pn('general')} ${GS.money(gp)} × ${st.qty - nMem}`, GS.money((st.qty - nMem) * gp)]);
    if (ship) lines.push(['7-11 運費', GS.money(fee)]);
    const note = pending ? `${GS.pn('member')}在按「看訂單摘要」時比對，比對不到的那條算${GS.pn('general')}（每條多 ${GS.money(gp - mp)}）` : '';
    return { sub, fee: ship ? fee : 0, total: sub + (ship ? fee : 0), qty: st.qty, nMem, filled, pending, lines, note,
      text: lines.map((l) => l[0]).join('・') + (note ? '。' + note : '') };
  }

  // ---------- 各區塊 ----------
  const R = {
    qty(el) {
      el.innerHTML = `<div class="qty-row"><div class="stepper" role="group" aria-label="數量"><button type="button" data-q="-1" aria-label="少一條">−</button><input class="qty-in" type="number" inputmode="numeric" min="1" max="${maxQty()}" value="${st.qty}" aria-label="條數"><button type="button" data-q="1" aria-label="多一條">＋</button></div></div>`;
      el.querySelector('[data-q="-1"]').disabled = st.qty <= 1;
      el.querySelector('[data-q="1"]').disabled = st.qty >= maxQty();
      el.querySelectorAll('[data-q]').forEach((b) => b.addEventListener('click', () => setQty(st.qty + Number(b.dataset.q))));
      const qi = el.querySelector('.qty-in');
      qi.addEventListener('change', () => setQty(parseInt(qi.value, 10) || 1));
      qi.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); qi.blur(); } });
    },
    // 會費優惠價：一列一位繳會費同學（學號＋姓名）。每位繳會費同學 1 條；幫別的會員一起買就再加一列。
    members(el) {
      const mp = GS.money(g('price_member', 340)), gp = GS.money(g('price_general', 390));
      if (!memberOn()) { const t = GS.tx('formNoMember', cat); el.innerHTML = t ? `<p class="small muted">${e(t)}</p>` : ''; return; }
      const room = Math.min(st.qty, 50);
      while (st.members.length > Math.max(1, room)) st.members.pop();
      const info = GS.Info && GS.Info.memberInfo();
      const save1 = g('price_general', 390) - g('price_member', 340);
      const use = `<label class="check mem-use"><input type="checkbox" id="m-use"${st.memUse ? ' checked' : ''}><span><b>我有繳會費，要用${e(GS.pn('member'))}</b>${save1 > 0 ? `<small>（每條少 ${GS.money(save1)}）</small>` : ''}</span></label>`;
      if (!st.memUse) {
        el.innerHTML = use;
        el.querySelector('#m-use').addEventListener('change', (ev) => { st.memUse = ev.target.checked; blocks('members').forEach(R.members); changed(true); if (st.memUse) { const n = $('#m-sid-0'); if (n) n.focus(); } });
        return;
      }
      el.innerHTML = use + `<div class="mem"><p class="mem-h"><b>${e(GS.pn('member'))} ${mp}</b>　${e(GS.tx('formMember', cat))}</p>
<ul class="mem-rules small">${GS.tx('formMemberInfoLabel', cat) || info ? `<li>${e(GS.tx('formMemberInfoLabel', cat))}${info ? e(info) : GS.pending(null, '哪一學期、在哪裡繳的會費，待公布')}</li>` : ''}${GS.tx('formMemberRule', cat) ? `<li>${e(GS.tx('formMemberRule', cat))}</li>` : ''}</ul>
${st.members.map((m, i) => `<div class="row2 mem-row"><div class="field"><label for="m-sid-${i}">${i ? `第 ${i + 1} 位繳會費同學的學號` : '繳會費同學的學號'}</label><input class="input" id="m-sid-${i}" data-i="${i}" data-k="sid" maxlength="12" autocapitalize="characters" autocomplete="off" spellcheck="false" value="${e(m.sid)}"></div>
<div class="field"><label for="m-name-${i}">繳會費同學的姓名</label><input class="input" id="m-name-${i}" data-i="${i}" data-k="name" maxlength="20" autocomplete="off" value="${e(m.name)}">${i ? `<button type="button" class="linkbtn small mem-del" data-del="${i}">拿掉這位</button>` : ''}</div></div>`).join('')}
${st.members.length < room ? `<button type="button" class="linkbtn small" data-add>＋幫其他繳會費的同學一起買，再加一位</button>` : ''}</div>`;
      el.querySelector('#m-use').addEventListener('change', (ev) => { st.memUse = ev.target.checked; blocks('members').forEach(R.members); changed(true); });
      el.querySelectorAll('.mem input[data-k=sid]').forEach((inp) => GS.liveSid(inp, (v) => { st.members[+inp.dataset.i].sid = v; save(); }));
      el.querySelectorAll('.mem input').forEach((inp) => inp.addEventListener('input', () => {
        st.members[+inp.dataset.i][inp.dataset.k] = inp.value; err(inp, null);
        blocks('delivery').forEach(R.delivery); changed(false);
      }));
      const add = el.querySelector('[data-add]');
      if (add) add.addEventListener('click', () => { st.members.push({ sid: '', name: '' }); blocks('members').forEach(R.members); const n = $('#m-sid-' + (st.members.length - 1)); if (n) n.focus(); save(); });
      el.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => { st.members.splice(+b.dataset.del, 1); blocks('members').forEach(R.members); changed(true); }));
    },
    delivery(el) {
      const fee = g('shipping_fee', 75), ct = C.content || {};
      const pk = ct.pickup_info || `${GS.Info ? GS.Info.pickupText(cat) : ''}，帶領取碼來拿。`;
      const sp = ct.ship_info || (GS.Info ? GS.Info.shipText(cat) : '貨到後依序寄出') + '。';
      const spNote = '';  // v6：寄送也可以用會費優惠價，不用再提醒
      el.innerHTML = `<fieldset class="tiles"><legend class="vh">怎麼拿到領巾</legend>
${g('pickup_enabled', true) === false ? '' : `<label class="tile"><input type="radio" name="delivery" value="pickup"${st.delivery === 'pickup' ? ' checked' : ''}><span class="t">到學生會辦公室領</span><span class="p">免運費</span><span class="d">${e(pk)}</span></label>`}
${g('ship_enabled', true) === false ? '' : `<label class="tile"><input type="radio" name="delivery" value="ship"${st.delivery === 'ship' ? ' checked' : ''}><span class="t">7-11 店到店寄送</span><span class="p">＋${GS.money(fee)}</span><span class="d">${e(sp)}${spNote ? `<b class="d-warn">${e(spNote)}</b>` : ''}</span></label>`}</fieldset>
<div class="shipbox"${st.delivery === 'ship' ? '' : ' hidden'}>
<label class="check r-same" style="margin-top:12px"><input type="checkbox" id="r-same"${st.rSame ? ' checked' : ''}><span>收件人就是訂購人（用下面「聯絡資料」填的姓名和手機；取件時店員會看證件，姓名要和證件一樣）</span></label>
<div class="row2 r-who"${st.rSame ? ' hidden' : ''} style="margin-top:8px"><div class="field"><label for="r-name">收件人姓名</label><input class="input" id="r-name" autocomplete="shipping name" maxlength="30"><span class="hint">要和證件上的一樣，取件時要給店員看證件</span></div>
<div class="field"><label for="r-phone">收件人手機</label><input class="input" id="r-phone" type="tel" inputmode="tel" autocomplete="shipping tel" maxlength="16" placeholder="0912345678"></div></div>
<div class="row2"><div class="field"><label for="r-store">7-11 門市店號</label><input class="input" id="r-store" inputmode="numeric" maxlength="6" placeholder="6 個數字"><span class="hint">不知道店號可以到<a href="${e(C.storeLookupUrl)}" target="_blank" rel="noopener">門市查詢</a>找</span></div>
<div class="field"><label for="r-store-name">門市名稱</label><input class="input" id="r-store-name" maxlength="40" placeholder="例如 政大門市"></div></div></div>`;
      const rs = el.querySelector('#r-same');
      GS.livePhone(el.querySelector('#r-phone'), set('r-phone'));
      GS.live(el.querySelector('#r-store'), GS.digitsCheck(6, '7-11 店號'), { format: (v) => v.normalize('NFKC').replace(/\s+/g, ''), onChange: set('r-store') });
      if (rs) rs.addEventListener('change', () => { st.rSame = rs.checked; el.querySelector('.r-who').hidden = st.rSame; if (!st.rSame) { const n = $('#r-name'); if (n) n.focus(); } save(); changed(false); });
      el.querySelectorAll('input[name=delivery]').forEach((r) => r.addEventListener('change', () => { st.delivery = r.value; blocks('delivery').forEach(R.delivery); blocks('members').forEach(R.members); GS.$$('.sidf').forEach((x) => { x.hidden = st.delivery !== 'pickup'; }); const em = $('#b-email'); if (em && em._live && em.value.trim()) em._live.run('sid'); mailSug(); changed(true); }));
      bindFields(el);
    },
    contact(el) {
      el.innerHTML = `<div class="field"><label for="b-name">訂購人姓名</label><input class="input" id="b-name" autocomplete="name" maxlength="30"></div>
<div class="field"><label for="b-phone">手機</label><input class="input" id="b-phone" type="tel" inputmode="tel" autocomplete="tel" maxlength="16" placeholder="0912345678"><span class="hint">領取或寄送有狀況時會打這支，請填自己的手機。</span></div>${sidOn() ? `
<div class="field sidf"${st.delivery === 'pickup' ? '' : ' hidden'}><label for="b-sid">學號<span class="opt">選填</span></label><input class="input" id="b-sid" maxlength="12" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="例如 112103046"><span class="hint">選填。填了之後，到辦公室領取時可以直接掃學生證；請對照學生證填，打錯就掃不到。</span></div>` : ''}
<div class="field"><label for="b-email">Email</label><input class="input" id="b-email" type="email" autocomplete="email" maxlength="120" spellcheck="false" autocapitalize="off" placeholder="學號@g.nccu.edu.tw"><span class="hint">確認信和到貨通知會寄到這裡。</span><span class="hint mail-sug" id="b-email-sug" hidden></span></div>`;
      bindFields(el);
      liveContact(el);
    },
    pay(el) {
      const cs = cat && cat.cash_sessions ? cat.cash_sessions : [];
      const ct = C.content || {};
      const slots = cs.length ? cs.slice(0, 2).map(slotText).join('、') + (cs.length > 2 ? ' 等' : '') : '時段公布在學生會 IG';
      // 後台可以整段改寫；{時段} 會換成最近的繳費時段
      const cash = ct.cash_info ? ct.cash_info.replace(/\{時段\}/g, slots) : cs.length ? '選一個時段到學生會辦公室付款，預購截止前付清。' : `${slots}，預購截止前付清。`;
      // v4：付現金的人選一個時段（後台看每個時段會有誰來，好安排人力）
      if (st.cashSession && !cs.some((s) => s.id === st.cashSession)) st.cashSession = null;
      // 12/8 會長：現場繳費開好幾天時，先選哪一天、再選時段（一天只有一個時段或只開一天，就直接列時段）
      const days = [...new Set(cs.map(dayOf))];
      const cur = cashSlot0();
      if (cur) st.cashDay = dayOf(cur);
      if (days.length === 1) st.cashDay = days[0];
      if (st.cashDay && !days.includes(st.cashDay)) st.cashDay = null;
      const multi = days.length > 1, shown = multi ? cs.filter((s) => dayOf(s) === st.cashDay) : cs;
      const slotTile = (s) => `<label class="tile"><input type="radio" name="cash-slot" value="${e(s.id)}"${st.cashSession === s.id ? ' checked' : ''}><span class="t">${e(multi ? timeOf(s) : slotText(s))}</span><span class="p"></span><span class="d">${e(s.place)}${s.note ? '・' + e(s.note) : ''}</span></label>`;
      const pick = !cs.length ? '' : multi ? `<span class="lab-q" id="cash-q">哪一天來付現金</span>
<fieldset class="tiles slots days" aria-labelledby="cash-q">${days.map((d) => `<label class="tile"><input type="radio" name="cash-day" value="${e(d)}"${st.cashDay === d ? ' checked' : ''}><span class="t">${e(d)}</span><span class="p"></span><span class="d">${cs.filter((s) => dayOf(s) === d).length} 個時段</span></label>`).join('')}</fieldset>
${st.cashDay ? `<span class="lab-q" id="cash-q2" style="margin-top:14px">${e(st.cashDay)} 幾點來</span>
<fieldset class="tiles slots" aria-labelledby="cash-q2">${shown.map(slotTile).join('')}</fieldset>` : ''}` : `<span class="lab-q" id="cash-q">哪個時段來付現金</span>
<fieldset class="tiles slots" aria-labelledby="cash-q">${shown.map(slotTile).join('')}</fieldset>`;
      el.innerHTML = `<fieldset class="tiles"><legend class="vh">付款方式</legend>
${g('transfer_enabled', true) === false ? '' : `<label class="tile"><input type="radio" name="pay" value="transfer"${st.pay === 'transfer' ? ' checked' : ''}><span class="t">轉帳</span><span class="p"></span><span class="d">送出後 ${g('transfer_hold_days', 3)} 天內轉帳到學生會郵局帳戶。</span></label>`}
${g('cash_enabled', true) === false ? '' : `<label class="tile"><input type="radio" name="pay" value="cash"${st.pay === 'cash' ? ' checked' : ''}><span class="t">到辦公室付現金</span><span class="p"></span><span class="d">${e(cash)}</span></label>`}</fieldset>
<div class="field last5"${st.pay === 'transfer' ? '' : ' hidden'} style="margin-top:16px"><label for="b-last5">轉帳帳戶的帳號後五碼</label><input class="input" id="b-last5" inputmode="numeric" maxlength="5" autocomplete="off" placeholder="5 個數字"><span class="hint">你等一下要用來轉帳的帳戶，帳號的最後 5 碼，開頭是 0 也要填；我們用它和金額對帳。請用銀行或郵局帳戶轉，不要用街口、LINE Pay；一筆訂單轉一次，不要和別人合併轉帳。不記得帳號？可以先打開銀行 App 的「帳戶」頁查看，回來時已經填的資料都還在。郵局帳戶填存簿帳號（14 碼）的最後 5 碼。</span></div>
${cs.length ? `<div class="field cashpick"${st.pay === 'cash' ? '' : ' hidden'} style="margin-top:16px">${pick}
<span class="hint">送出後還可以在訂單頁改時段。</span></div>` : ''}`;
      el.querySelectorAll('input[name=pay]').forEach((r) => r.addEventListener('change', () => {
        st.pay = r.value; el.querySelector('.last5').hidden = st.pay !== 'transfer';
        const cp = el.querySelector('.cashpick'); if (cp) cp.hidden = st.pay !== 'cash';
        changed(true);
      }));
      el.querySelectorAll('input[name=cash-slot]').forEach((r) => r.addEventListener('change', () => { st.cashSession = r.value; err(el.querySelector('input[name=cash-slot]'), null); changed(false); }));
      el.querySelectorAll('input[name=cash-day]').forEach((r) => r.addEventListener('change', () => {
        st.cashDay = r.value; if (cashSlot0() && dayOf(cashSlot0()) !== st.cashDay) st.cashSession = null;
        blocks('pay').forEach(R.pay); changed(false);
        const f = $('input[name=cash-slot]'); if (f) f.focus();
      }));
      bindFields(el);
      GS.live(el.querySelector('#b-last5'), GS.digitsCheck(5, '帳號後五碼'), { format: (v) => v.normalize('NFKC').replace(/\s+/g, ''), onChange: set('b-last5') });
    },
    total(el) {
      const x = estimate();
      el.innerHTML = `<div class="total"><span><span class="lab">預估金額</span><br><span class="small muted">${e(x.text)}</span></span><span class="amt">${GS.money(x.total)}</span></div>`;
    },
    // 送出按鈕前的三句重點（詳細的在「注意事項」）
    know3(el) {
      el.innerHTML = `<ul class="know3">
<li>滿 <b>${g('threshold', 300)} 條</b>才製作，沒滿全額退款</li>
<li>辦公室領取${e(GS.Info ? GS.Info.pickupText(cat) : '時間待公布')}；寄送${e(GS.Info ? GS.Info.shipText(cat) : '貨到後寄出')}</li>
<li>結單、向廠商下單後就不能取消</li></ul>`;
    },
  };
  // ---------- 即時檢查（12/9 會長：學號、Email、手機都要即時回饋，參考露天電影院遇過的錯）----------
  const set = (id) => (v) => { st.f[id] = v; changed(false); };
  const sidShown = () => { const si = $('#b-sid'); return si && !si.closest('.sidf').hidden ? si : null; };
  const buyerSid = () => { const si = sidShown(); return si && GS.sidCheck(si.value).ok ? GS.normSid(si.value) : ''; };
  // 有填學號、Email 還空著：提示可以直接用學校信箱
  function mailSug() {
    const box = $('#b-email-sug'), em = $('#b-email'); if (!box || !em) return;
    const sid = buyerSid();
    if (!sid || em.value.trim()) { box.hidden = true; box.innerHTML = ''; return; }
    const m = `${sid.toLowerCase()}@g.nccu.edu.tw`;
    box.innerHTML = `用學校信箱？<button type="button" class="linkbtn small" data-mail="${e(m)}">填入 ${e(m)}</button>`; box.hidden = false;
  }
  function liveContact(el) {
    GS.livePhone($('#b-phone', el), set('b-phone'));
    const si = $('#b-sid', el), em = $('#b-email', el);
    GS.watchEmail(em, null, set('b-email'), {
      ctx: () => ({ sid: buyerSid() }),
      onAlt: (a) => { const x = sidShown(); if (x) { x.value = a.sid; st.f['b-sid'] = a.sid; if (x._live) x._live.run('fix'); changed(false); } },
    });
    if (si) {
      GS.liveSid(si, set('b-sid'));
      // 學號改了，Email 的比對跟著更新
      const again = () => { if (em.value.trim() && em._live) em._live.run('sid'); mailSug(); };
      si.addEventListener('input', again); si.addEventListener('blur', again);
    }
    em.addEventListener('input', mailSug);
    const sug = $('#b-email-sug', el);
    if (sug) sug.addEventListener('click', (ev) => { const b = ev.target.closest('[data-mail]'); if (!b) return; em.value = b.dataset.mail; st.f['b-email'] = em.value; em._live.run('fix'); mailSug(); changed(false); });
    mailSug();
  }
  function bindFields(el) {
    el.querySelectorAll('input.input[id]').forEach((inp) => {
      if (!FIELDS.includes(inp.id)) return;
      if (st.f[inp.id] != null) inp.value = st.f[inp.id];
      inp.addEventListener('input', () => { st.f[inp.id] = inp.value; err(inp, null); changed(false); });
    });
  }
  function setQty(n) {
    st.qty = Math.max(1, Math.min(maxQty(), Math.floor(n) || 1));
    blocks('qty').forEach(R.qty); blocks('members').forEach(R.members); blocks('delivery').forEach(R.delivery); changed(true);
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
  const slotText = (s) => `${GS.md(s.starts_at)} ${GS.time(s.starts_at)}–${GS.time(s.ends_at)}`;
  // v5：在校生填學號，領取時可以掃學生證（金鑰設定好、開放到辦公室領才有）
  const sidOn = () => !!(cat && cat.sid_pickup);
  const cashSlot0 = () => (st.cashSession && cat && cat.cash_sessions ? cat.cash_sessions.find((s) => s.id === st.cashSession) : null);
  const cashSlot = () => (st.pay === 'cash' ? cashSlot0() : null);
  const dayOf = (s) => GS.md(s.starts_at), timeOf = (s) => `${GS.time(s.starts_at)}–${GS.time(s.ends_at)}`;
  function validate(groups) {
    const want = (k) => !groups || groups.includes(k);
    let first = null;
    const lb = (id, req) => { const inp = $('#' + id); if (inp && inp._live && inp._live.bad(req) && !first) first = inp; };
    const chk = (id, ok, msg) => { const inp = $('#' + id); if (!inp) return; const x = inp.value.trim(); const m = !x ? msg[0] : (ok(x) ? null : msg[1]); err(inp, m); if (m && !first) first = inp; };
    if (want('members') && memberUse()) st.members.forEach((it, i) => {
      const a = $('#m-sid-' + i), b = $('#m-name-' + i); if (!a) return;
      const sid = a.value.trim(), nm = b.value.trim();
      if (sid && !nm) { err(b, '填了學號，也要填姓名'); first = first || b; } else err(b, null);
      if (nm && !sid) { err(a, '填了姓名，也要填學號'); first = first || a; } else { err(a, null); if (sid && a._live && a._live.bad()) first = first || a; }
    });
    if (want('delivery') && st.delivery === 'ship') {
      if (!st.rSame) {
        chk('r-name', () => true, ['請填收件人真實姓名', '']);
        lb('r-phone', '請填收件人手機');
      }
      lb('r-store', '請填 7-11 門市店號');
      chk('r-store-name', () => true, ['請填門市名稱', '']);
    }
    if (want('contact')) {
      chk('b-name', (x) => x.length <= 30, ['請填訂購人姓名', '姓名太長了']);
      lb('b-phone', '請填手機號碼');
      if (sidShown()) lb('b-sid', null);
      // 打錯的說明（和「改成…」「沒錯，就是這個」按鈕）顯示在欄位下方
      lb('b-email', '請填 Email');
    }
    if (want('pay') && st.pay === 'transfer') lb('b-last5', '請填轉帳帳戶的帳號後五碼');
    if (want('pay') && st.pay === 'cash' && cat && cat.cash_sessions && cat.cash_sessions.length) {
      const r = $('input[name=cash-slot]') || $('input[name=cash-day]');
      if (r) { const m = cashSlot() ? null : r.name === 'cash-day' ? '請先選哪一天來付現金，再選時段' : '請選一個你會來付現金的時段'; err(r, m); if (m && !first) first = r; }
    }
    return first;
  }

  function payload() {
    const ship = st.delivery === 'ship';
    return {
      buyer_name: fv('b-name'), phone: GS.normPhone(fv('b-phone')), email: GS.cleanEmail(fv('b-email')),
      delivery: st.delivery, payment_method: st.pay, payer_last5: st.pay === 'transfer' ? fv('b-last5').normalize('NFKC').replace(/\s+/g, '') : null,
      cash_session: cashSlot() ? cashSlot().id : null,
      buyer_sid: sidOn() && !ship ? (GS.normSid(fv('b-sid')) || null) : null,
      items: Array.from({ length: st.qty }, (_, i) => {
        const m = memberUse() ? memberList()[i] : null;
        return m ? { member_sid: GS.normSid(m.sid), member_name: m.name.trim() } : {};
      }),
      shipment: ship ? { recipient_name: st.rSame ? fv('b-name') : fv('r-name'), recipient_phone: GS.normPhone(st.rSame ? fv('b-phone') : fv('r-phone')), store_id: fv('r-store'), store_name: fv('r-store-name') } : null,
      ref: GS.ref || undefined,   // v8：從哪個連結進來（common.js 記在這台裝置 30 天）
    };
  }

  // ---------- 草稿：填到一半的資料只存在這台裝置 24 小時，不經過伺服器 ----------
  function save() { try { localStorage.setItem(DRAFT, JSON.stringify({ t: Date.now(), qty: st.qty, members: st.members, memUse: st.memUse, rSame: st.rSame, delivery: st.delivery, pay: st.pay, cashSession: st.cashSession || null, f: st.f })); } catch (x) { /* 無痕模式 */ } }
  function restore() {
    try {
      const d = JSON.parse(localStorage.getItem(DRAFT) || 'null');
      if (!d || Date.now() - d.t > 86400000) { localStorage.removeItem(DRAFT); return; }
      if (d.qty > 0) st.qty = Math.floor(d.qty);
      if (Array.isArray(d.members) && d.members.length) st.members = d.members.map((m) => ({ sid: String(m.sid || ''), name: String(m.name || '') }));
      st.memUse = d.memUse === true || (d.memUse === undefined && st.members.some((m) => m.sid.trim() && m.name.trim()));
      st.rSame = d.rSame !== false;
      st.delivery = d.delivery === 'ship' ? 'ship' : 'pickup'; st.pay = d.pay === 'cash' ? 'cash' : 'transfer'; st.cashSession = typeof d.cashSession === 'string' ? d.cashSession : null; st.f = d.f || {};
    } catch (x) { /* 草稿壞掉就略過 */ }
  }

  // ---------- 人機驗證（Turnstile）：每次比對、送出都要一個新的驗證碼 ----------
  async function captchaToken() {
    if (!(window.turnstile && C.turnstileSiteKey && C.backend === 'supabase')) return '';
    for (let i = 0; i < 40; i++) { const t = window.turnstile.getResponse(); if (t) return t; await new Promise((r) => setTimeout(r, 250)); }
    return '';
  }
  function captchaReset() { try { if (window.turnstile) window.turnstile.reset(); } catch (x) { /* 沒有載入 */ } }

  // ---------- 看訂單摘要時的會費名單比對 ----------
  async function precheck() {
    const filled = memberUse() ? memberList().length : 0;
    if (!filled) { st.pc = null; st.pcKey = ''; return null; }
    if (pcValid()) return st.pc;
    const key = pcKeyNow();
    const r = await GS.api.precheck(payload(), await captchaToken());
    captchaReset();
    st.pc = r; st.pcKey = key; changed(false);
    return r;
  }
  function memberResultHtml() {
    if (!pcValid()) return '';
    const pc = st.pc, list = memberList(), gp = GS.money(g('price_general', 390));
    if (pc.unverified) return `<p class="pc-note">人機驗證沒有通過，這次沒有比對會費名單，填的 ${list.length} 位都先以${GS.pn('general')} ${gp} 計算。可以關掉摘要重新整理再試；確定有繳會費的話，送出後私訊學生會，我們人工確認後幫你改。</p>`;
    const rows = pc.items.filter((it) => it.state !== 'none');
    if (!pc.reveal) return `<p class="pc-note">你填的 ${pc.members} 位繳會費同學裡，<b>${pc.matched} 位</b>符合${e(GS.pn('member'))}。${pc.limited ? '有幾位因為這個網路比對太多次，這次沒有比對，先以' + GS.pn('general') + '計算。' : ''}</p>`;
    return `<ul class="pc-list">${rows.map((it) => {
      const m = list[it.seq - 1]; const who = m ? `${e(m.name.trim())}（學號末四碼 ${e(m.sid.trim().slice(-4).toUpperCase())}）` : `第 ${it.seq} 條`;
      const t = it.state === 'match' ? `<b class="ok">${e(GS.pn('member'))} ✓</b>` : it.state === 'limited' ? `這個網路比對太多次，先以${GS.pn('general')} ${gp} 計算` : `比對不到，以${GS.pn('general')} ${gp} 計算`;
      return `<li><span>${who}</span><span>${t}</span></li>`;
    }).join('')}</ul>${pc.limited ? '<p class="small muted">同一個網路一小時內能比對的人數有限制，可以晚一點再試，或改用手機網路。</p>' : ''}${rows.some((it) => it.state === 'nomatch') ? '<p class="small muted">比對不到可能是學號或姓名打錯，可以關掉摘要改好再看一次；確定有繳會費的話，送出後私訊學生會，我們人工確認。</p>' : ''}`;
  }

  // ---------- 確認：摘要＋四項勾選＋送出 ----------
  function confirmHtml(opts) {
    const p = payload(), x = estimate();
    const th = g('threshold', 300);
    const pickupT = GS.Info ? GS.Info.pickupText(cat) : '';
    const edit = (step, label) => (opts && opts.edit ? ` <button type="button" class="linkbtn small" data-edit="${step}">改${label}</button>` : '');
    return `<dl class="sum">
<dt>數量</dt><dd>${p.items.length} 條${x.nMem ? `（${e(GS.pn('member'))} ${x.nMem} 條）` : ''}${edit('qty', '數量')}</dd>
${pcValid() ? `<dt>會費名單比對</dt><dd>${memberResultHtml()}</dd>` : ''}
<dt>預估金額</dt><dd><b class="num" style="font-size:20px">${GS.money(x.total)}</b>　<span class="small muted">${e(x.text)}</span></dd>
<dt>怎麼拿</dt><dd>${p.delivery === 'ship' ? `7-11 寄送：${e(p.shipment.store_name)}（${e(p.shipment.store_id)}），收件人 ${e(p.shipment.recipient_name)}` : `到學生會辦公室領，${e(pickupT)}`}${edit('delivery', '領取方式')}</dd>
<dt>付款</dt><dd>${p.payment_method === 'transfer' ? `轉帳，送出後 ${g('transfer_hold_days', 3)} 天內（帳號後五碼 ${e(p.payer_last5)}）` : cashSlot() ? `到${e(cashSlot().place)}付現金，<b>${e(slotText(cashSlot()))}</b>` : '到辦公室付現金，預購截止前付清'}${edit('pay', '付款')}</dd>
<dt>訂購人</dt><dd>${e(p.buyer_name)}${edit('contact', '聯絡資料')}</dd>
<dt>手機</dt><dd><b class="num sum-big">${e(GS.phoneShow(p.phone))}</b><br><span class="small muted">領取或寄送有狀況時會打這支，請再看一次有沒有打錯。</span></dd>
${p.buyer_sid ? `<dt>學號</dt><dd><b class="num sum-big">${e(p.buyer_sid)}</b><br><span class="small muted">領取時掃學生證要對得上，請對照學生證再看一次。</span></dd>` : ''}
<dt>Email</dt><dd><b class="sum-mail">${e(p.email)}</b><br><span class="small muted">確認信和到貨通知寄到這裡，請再看一次有沒有打錯。</span></dd>
<dt>截止</dt><dd>${cat && cat.preorder_close_at ? GS.dt(cat.preorder_close_at) : T(null)}</dd></dl>
<div class="checks" style="margin-top:18px">${[
      `這是預購：滿 ${th} 條才製作，沒滿全額退款。辦公室領取${e(pickupT)}，寄送的${e(GS.Info ? GS.Info.shipText(cat) : '貨到後寄出')}。`,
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
      const token = await captchaToken();
      const r = await GS.api.createOrder(p, token);
      captchaReset();
      GS.rememberToken(r.lookup_token);
      try { localStorage.removeItem(DRAFT); } catch (x) { /* 無痕模式 */ }
      const x = estimate();
      // GA 的 purchase＝送出訂單（還沒付款）；實際收款看後台
      GS.track('purchase', { currency: 'TWD', value: x.total, delivery: st.delivery, payment_type: st.pay, member_qty: x.nMem || 0,
        items: [{ item_name: '政大美式畢業領巾', quantity: x.qty }] });
      setTimeout(() => { location.href = 'order.html#t=' + r.lookup_token + '&new=1'; }, GS._ga ? 300 : 0);
    } catch (x) {
      er.textContent = '抱歉，訂單沒有送出：' + (x && x.message ? x.message : '連線有問題') + '。你填的資料都還在，可以改好再送一次；一直不行的話請私訊學生會 IG。';
      GS.track('submit_error', { reason: GS.Order.errCode(x) });
      captchaReset();
      er.hidden = false; btn.disabled = false; btn.innerHTML = label; sending = false;
    }
  }

  // GA 用：錯誤分類成固定代號（不送錯誤訊息原文，裡面可能有同學填的東西）
  const errCode = (x) => {
    const m = String((x && x.message) || '');
    if (!m || /Failed to fetch|NetworkError|Load failed|連線/.test(m)) return 'network';
    if (/截止|還沒開始|暫停/.test(m)) return 'sales_closed';
    if (/1 小時|太多/.test(m)) return 'rate_limit';
    if (/人機|驗證/.test(m)) return 'captcha';
    if (/信箱網域|Email/.test(m)) return 'email';
    if (/手機/.test(m)) return 'phone';
    if (/學號|姓名|會費/.test(m)) return 'member';
    if (/門市|收件人|寄送/.test(m)) return 'shipment';
    if (/時段|現金/.test(m)) return 'cash_slot';
    if (/末五碼|轉帳/.test(m)) return 'transfer';
    if (/名額|數量|條/.test(m)) return 'quantity';
    if (/重新整理/.test(m)) return 'reload';
    return 'other';
  };

  GS.Order = {
    get cat() { return cat; }, st, estimate, memberList, validate, payload, confirmHtml, submit, setQty, precheck, errCode,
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
