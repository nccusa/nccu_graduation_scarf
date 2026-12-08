// 預購頁的說明內容：常見問題、時程、商品規格、預購須知、個資告知、頁尾。三個版本共用，只是放的位置不同。
(function () {
  const C = window.GS_CONFIG, GS = window.GS, e = GS.esc, T = GS.pending;
  const money = (n) => GS.money(n);
  const v = (cat, k, d) => (cat && cat[k] != null ? cat[k] : d);

  function acc(id, q, s, body, open) {
    return `<details class="acc"${id ? ` id="${id}"` : ''}${open ? ' open' : ''}><summary><span class="q">${q}</span>${s ? `<span class="s">${s}</span>` : ''}</summary><div class="body">${body}</div></details>`;
  }

  // 領取、寄送的時間：後台的時程決定；還沒定的標「暫定」（12/8 交辦：12/28 截止來不及 2/15 開始領取和寒假寄送）
  const prov = (cat, k) => !cat || (cat.provisional && cat.provisional.includes(k));
  function pickupText(cat) {
    const ct = C.content || {};
    if (ct.pickup_when) return ct.pickup_when;
    if (!cat || !cat.pickup_from) return '時間確定後公布';
    return `預計 ${GS.md(cat.pickup_from)}起${prov(cat, 'pickup_from') ? '（暫定）' : ''}`;
  }
  function shipText() {
    const ct = C.content || {};
    return ct.ship_when || '貨到後依序寄出（時間暫定）';
  }
  // 會員資格的說明（哪一學期、在哪裡繳的會費、大約多少錢）：會長提供後在後台填
  const memberInfo = () => (C.content && C.content.member_info) || '';
  function faqItems(cat) {
    const m = v(cat, 'price_member', 340), g = v(cat, 'price_general', 390), f = v(cat, 'shipping_fee', 65), th = v(cat, 'threshold', 300);
    const S = C.seller, sv = C.survey;
    return [
      ['只有這一款嗎？', `對，第一批只做這一款：品牌藍底、白色刺繡，左邊英文圓形校徽，右邊直式書法校名。畢業領巾實驗室 ${sv.responses.toLocaleString('en-US')} 份問卷裡，${sv.navyPct}% 選了品牌藍。`],
      ['會員價怎麼算？', `有繳學生會會費的同學是會員（${memberInfo() ? e(memberInfo()) : '哪一學期、在哪裡繳的會費：' + T(null, '待公布')}）。每個會員學號可以用 ${money(m)} 買 1 條，其他的都是 ${money(g)}。會員價只限到辦公室領取；選寄送的一律 ${money(g)}。`],
      ['會員價那一條要怎麼領？', `要<b>會員本人來領，或帶那位會員的學生證</b>。兩樣都做不到，現場補 ${money(g - m)} 差額，那一條改算一般價；補了之後才證明是本人，差額不退。`],
      ['不確定自己是不是會員？', '照填就好。看訂單摘要時會告訴你有沒有比對到；比對不到就算一般價，不會多收。確定是會員卻比對不到，可以私訊學生會，我們人工確認後幫你改。'],
      ['可以幫同學一起買嗎？', `可以，一筆要買幾條都行。有繳會費的同學，每多填一位會員的學號和姓名，就多一條會員價（同一個學號只能用一次，一筆最多填 ${v(cat, 'max_members_per_order', 10)} 位）。會員價那幾條，要本人來領或帶他的學生證。`],
      ['怎麼付款？', `轉帳到學生會郵局帳戶，或到辦公室付現金。請用銀行或郵局帳戶轉帳（網路銀行、手機銀行、ATM 都可以），不要用街口、LINE Pay 這類電子支付，我們會對不到帳。送出後訂單頁就有帳號和轉帳碼，備註填訂單編號後 6 碼；我們 ${v(cat, 'confirm_workdays', 3)} 個工作天內對帳，對完訂單頁會出現領取碼。`],
      ['什麼時候拿得到？', `到辦公室領取${pickupText(cat)}；選 7-11 寄送的${shipText()}，每筆運費 ${money(f)}。時間確定或有變，會更新在這裡和訂單頁，也會寄信通知。`],
      [`沒有滿 ${th} 條會怎樣？`, '這次預購就不成立，已付款的全額退款（含運費），結果會公布在學生會 IG 和訂單頁。'],
      ['可以退貨嗎？', '收到領巾後 7 天內，可以不說明理由退貨，運費學生會付，做法寫在<button type="button" class="linkbtn" data-term="t-return">預購須知・取消和退貨</button>。預購截止、向廠商下單之後，到拿到領巾前不能取消。'],
      ['校友或不是學生可以買嗎？', '可以，不用填學號，用手機和 Email 下單、查訂單。人在國外的話，可以填台灣親友當收件人，我們只寄台灣的 7-11。'],
      ['還有問題要問誰？', `私訊學生會 IG（${e(S.instagram)}）或寄信到 ${e(S.email)}。`],
    ];
  }

  GS.Info = {
    faq(el, cat) {
      const ov = C.content && C.content.faq;
      el.innerHTML = (ov && ov.length ? ov.map((x) => acc('', e(x.q), '', GS.nl2p(x.a))) : faqItems(cat).map(([q, a]) => acc('', e(q), '', `<p>${a}</p>`))).join('');
      GS.Info.bind(el);
    },
    faqDefaults: faqItems, pickupText, shipText, memberInfo,
    timeline(el, cat) {
      const ov = C.content && C.content.timeline;
      if (ov && ov.length) { el.innerHTML = `<ol class="tl">${ov.map((x) => `<li><span class="w">${e(x.when)}</span><span>${e(x.what)}</span></li>`).join('')}</ol>`; return; }
      const rows = [];
      const pv = (k) => (cat && cat.provisional && cat.provisional.includes(k) ? '<span class="tbd">（暫定）</span>' : '');
      if (cat && cat.preorder_open_at) rows.push([GS.md(cat.preorder_open_at), '開放預購' + pv('preorder_open_at')]);
      if (cat && cat.preorder_close_at) rows.push([GS.md(cat.preorder_close_at), `${GS.time(cat.preorder_close_at)} 預購截止` + pv('preorder_close_at')]);
      rows.push(['截止後', `公布有沒有滿 ${v(cat, 'threshold', 300)} 條，滿了就向廠商下單`]);
      rows.push(['到貨後', '寄出 7-11 寄送的訂單<span class="tbd">（時間暫定）</span>']);
      rows.push([(cat ? GS.md(cat.pickup_from) : '開學後') + ' 起', '學生會辦公室開放領取' + pv('pickup_from')]);
      el.innerHTML = `<ol class="tl">${rows.map(([a, b]) => `<li><span class="w">${a}</span><span>${b}</span></li>`).join('')}</ol>`;
    },
    specs(el) {
      const P = C.product;
      // 材質、刺繡、產地、保養：資料到了才分開列；還沒到的合成一行，不要整排「打樣後公布」
      const later = [['材質', P.material], ['刺繡', P.embroidery], ['產地', P.origin], ['保養', P.care]];
      const known = later.filter(([, x]) => x), missing = later.filter(([, x]) => !x).map(([k]) => k);
      el.innerHTML = `<dl class="spec">${[
        ['款式', '品牌藍底、白色刺繡'], ['左側', '英文圓形校徽'], ['右側', '直式書法校名「國立政治大學」'],
        ['尺寸', e(P.size)], ...known.map(([k, x]) => [k, e(x)]),
        ...(missing.length ? [[missing.join('、'), '廠商打樣後一起公布']] : []), ['校徽', e(P.license)],
      ].map(([k, x]) => `<dt>${k}</dt><dd>${x}</dd>`).join('')}</dl>`;
    },
    terms(el, cat, opts) {
      const list = GS.termsList(cat);
      el.innerHTML = list.map((t) => acc(t.id, e(t.title), e(t.sum), t.html)).join('') +
        (opts && opts.noPrivacy ? '' : acc('t-privacy', '個人資料蒐集告知', '蒐集哪些資料、用在哪裡、存多久', GS.privacy()));
      GS.Info.bind(el);
    },
    privacy(el) { el.innerHTML = acc('t-privacy', '個人資料蒐集告知', '蒐集哪些資料、用在哪裡、存多久', GS.privacy()); },
    footer(el) {
      const S = C.seller;
      el.innerHTML = `<div class="in">
<div class="sa"><img src="assets/sa-mark.svg" alt="" width="34" height="34"><span><strong>${e(S.name)}</strong>（賣方）</span></div>
<p>代表人 ${T(S.representative)}・地址 ${T(S.address, '會辦搬遷中，確定後公布')}・電話 ${T(S.phone)}<br>Email <a href="mailto:${e(S.email)}">${e(S.email)}</a>・IG <a href="${e(S.instagramUrl)}" target="_blank" rel="noopener">${e(S.instagram)}</a></p>
<p>${C.content && C.content.image_disclosure ? e(C.content.image_disclosure) : '政大校徽和校名依學校授權使用；頁面上的領巾圖都是示意圖。'}</p>${C.content && C.content.footer_note ? `<p>${e(C.content.footer_note)}</p>` : ''}</div>`;
    },
    // 「預購須知・某一節」的連結：打開那一節並捲過去
    openTerm(id) {
      const d = document.getElementById(id);
      if (!d) return false;
      d.open = true;
      const host = d.closest('dialog');
      if (host && !host.open) host.showModal ? host.showModal() : null;
      requestAnimationFrame(() => d.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }));
      return true;
    },
    bind(root) {
      root.querySelectorAll('[data-term]').forEach((b) => b.addEventListener('click', (ev) => { ev.preventDefault(); if (GS.Info.onTerm) GS.Info.onTerm(b.dataset.term); else GS.Info.openTerm(b.dataset.term); }));
    },
    acc,
  };
})();
