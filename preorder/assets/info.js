// 預購頁的說明內容：常見問題、時程、商品規格、預購須知、個資告知、頁尾。三個版本共用，只是放的位置不同。
(function () {
  const C = window.GS_CONFIG, GS = window.GS, e = GS.esc, T = GS.pending;
  const money = (n) => GS.money(n);
  const v = (cat, k, d) => (cat && cat[k] != null ? cat[k] : d);

  function acc(id, q, s, body, open) {
    return `<details class="acc"${id ? ` id="${id}"` : ''}${open ? ' open' : ''}><summary><span class="q">${q}</span>${s ? `<span class="s">${s}</span>` : ''}</summary><div class="body">${body}</div></details>`;
  }

  function faqItems(cat) {
    const m = v(cat, 'price_member', 340), g = v(cat, 'price_general', 390), f = v(cat, 'shipping_fee', 65), th = v(cat, 'threshold', 300);
    const S = C.seller, sv = C.survey;
    return [
      ['只有這一款嗎？', `對，第一批只做這一款：品牌藍底、白色刺繡，左邊英文圓形校徽，右邊直式書法校名。畢業領巾實驗室 ${sv.responses.toLocaleString('en-US')} 份問卷裡，${sv.navyPct}% 選了品牌藍。`],
      ['會員價怎麼算？', `這學期有繳學生會會費的同學是會員，每個會員學號可以用 ${money(m)} 買 1 條，第 2 條起 ${money(g)}。會員價只限到辦公室領取，領的時候會看學生證；選寄送的一律 ${money(g)}。`],
      ['可以幫同學一起買嗎？', '可以。每一條都能填一組會員學號和姓名，比對成功、這個學號也還沒用過，那一條就是會員價。比對不到會先算一般價，私訊學生會，我們確認後幫你改。'],
      ['怎麼付款？', `轉帳到學生會郵局帳戶，或到辦公室付現金。轉帳的話，送出後訂單頁就有轉帳碼和帳號，備註填訂單編號後 6 碼；我們 ${v(cat, 'confirm_workdays', 3)} 個工作天內對帳，對完訂單頁會出現領取碼。不收信用卡和 LINE Pay。`],
      ['什麼時候拿得到？', `到辦公室領取預計 ${cat ? GS.date(cat.pickup_from) : '2027 年 2 月 15 日'}（下學期開學第一週）起；選 7-11 寄送的，到貨後寒假寄出，每筆運費 ${money(f)}。時間有變會先寄信通知。`],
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
    faqDefaults: faqItems,
    timeline(el, cat) {
      const ov = C.content && C.content.timeline;
      if (ov && ov.length) { el.innerHTML = `<ol class="tl">${ov.map((x) => `<li><span class="w">${e(x.when)}</span><span>${e(x.what)}</span></li>`).join('')}</ol>`; return; }
      const rows = [];
      const prov = (k) => (cat && cat.provisional && cat.provisional.includes(k) ? '<span class="tbd">（暫定）</span>' : '');
      if (cat && cat.preorder_open_at) rows.push([GS.md(cat.preorder_open_at), '開放預購' + prov('preorder_open_at')]);
      if (cat && cat.preorder_close_at) rows.push([GS.md(cat.preorder_close_at), `${GS.time(cat.preorder_close_at)} 預購截止` + prov('preorder_close_at')]);
      rows.push(['截止後', `公布有沒有滿 ${v(cat, 'threshold', 300)} 條，滿了就向廠商下單`]);
      rows.push(['寒假', '到貨，寄出 7-11 寄送的訂單']);
      rows.push([(cat ? GS.md(cat.pickup_from) : '2/15') + ' 起', '學生會辦公室開放領取']);
      el.innerHTML = `<ol class="tl">${rows.map(([a, b]) => `<li><span class="w">${a}</span><span>${b}</span></li>`).join('')}</ol>`;
    },
    specs(el) {
      const P = C.product;
      el.innerHTML = `<dl class="spec">${[
        ['款式', '品牌藍底、白色刺繡'], ['左側', '英文圓形校徽'], ['右側', '直式書法校名「國立政治大學」'],
        ['尺寸', e(P.size)], ['材質', T(P.material, '打樣後公布')], ['刺繡', T(P.embroidery, '打樣後公布')],
        ['產地', T(P.origin, '打樣後公布')], ['保養', T(P.care, '打樣後公布')], ['校徽', e(P.license)],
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
<p>${C.content && C.content.image_disclosure ? e(C.content.image_disclosure) : '政大校徽和校名依學校授權使用。頁面上的領巾圖是示意圖：平面圖沿用畢業領巾實驗室的設計稿，3D 圖是學生會用 Blender 建模、打光後渲染，過程中請 AI 助理 Claude 協助操作，會長逐版審閱。'}</p>${C.content && C.content.footer_note ? `<p>${e(C.content.footer_note)}</p>` : ''}</div>`;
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
