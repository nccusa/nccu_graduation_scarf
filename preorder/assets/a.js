// 版本 A：海報＋兩欄下單
(function () {
  const C = window.GS_CONFIG, GS = window.GS, $ = GS.$, O = GS.Order, e = GS.esc;
  GS.reveal(); GS.testPill('A'); GS.inAppHint();
  const sv = C.survey;
  // 會跟著後台內容更新的部分
  const paint = () => {
    GS.Info.footer($('#foot')); GS.Info.specs($('#specs'));
    const ct = C.content || {};
    $('#h-lede').textContent = ct.lede || `${sv.responses.toLocaleString('en-US')} 份問卷選出來的這一條：品牌藍底、白色刺繡，左邊英文圓形校徽，右邊書法校名。`;
  };
  paint(); document.addEventListener('gs:content', paint);

  // ---------- 開場：整面攝影棚，跟著捲動，領巾落到假人台上 ----------
  const hero = $('#hero'), pin = $('.pin'), bot = $('#botrow');
  GS.Intro.scroll({ host: hero, box: $('#film'), base: 'assets/' });
  $('#cta').addEventListener('click', () => GS.Intro.markSeen());
  // 直式排版（手機、接近正方形的視窗）：攝影棚只佔上面，下緣停在標題上方
  const stacked = matchMedia('(max-width:899px),(max-aspect-ratio:13/10)');
  const fit = () => {
    if (!stacked.matches) { hero.style.removeProperty('--fb'); return; }
    hero.style.setProperty('--fb', Math.max(0, Math.round(pin.getBoundingClientRect().bottom - bot.getBoundingClientRect().top - 40)) + 'px');
  };
  fit(); addEventListener('resize', fit); if (document.fonts) document.fonts.ready.then(fit);

  // ---------- 商品圖庫：正面、兩側近看、攝影棚 ----------
  GS.$$('.thumbs button').forEach((b) => b.addEventListener('click', () => {
    GS.$$('.thumbs button').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
    const img = $('#gimg'); img.src = b.dataset.src; img.alt = b.dataset.alt; $('#gcap').textContent = b.dataset.cap;
  }));
  $('#cta2').addEventListener('click', () => GS.Intro.markSeen());

  // ---------- 下單 ----------
  O.onChange((x) => { $('#mb-amt').textContent = GS.money(x.total); $('#mb-note').textContent = `預估・${x.qty} 條`; });
  O.init().then((cat) => {
    $('#h-close').textContent = cat.preorder_close_at ? GS.dt(cat.preorder_close_at) : '待公布';
    $('#h-close-m').textContent = cat.preorder_close_at ? GS.md(cat.preorder_close_at) + ' ' + GS.time(cat.preorder_close_at) : '待公布';
    $('#m-mem').textContent = $('#mp-mem').textContent = GS.money(cat.price_member); $('#m-gen').textContent = $('#mp-gen').textContent = GS.money(cat.price_general);
    $('#m-pick').textContent = GS.md(cat.pickup_from).replace(/（.）/, '') + ' 起';
    $('#pp-mem').textContent = GS.money(cat.price_member); $('#pp-gen').textContent = GS.money(cat.price_general); $('#pp-fee').textContent = GS.money(cat.shipping_fee);
    $('#p-close').textContent = cat.preorder_close_at ? `預購到 ${GS.dt(cat.preorder_close_at)}` : '預購中';
    if (cat.member_price_enabled === false) GS.$$('.member-only').forEach((x) => { x.hidden = true; });
    $('#m-ship').innerHTML = '+' + GS.money(cat.shipping_fee) + '<small>每筆</small>';
    GS.Info.faq($('#faq'), cat); GS.Info.timeline($('#timeline'), cat); GS.Info.terms($('#terms'), cat);
    GS.progress($('#m-prog'), cat); GS.progress($('#h-prog'), cat); fit();
    if (!cat.is_open) { const n = $('#closed'); n.textContent = O.closedText(); n.hidden = false; $('#go').disabled = true; $('#go').textContent = cat.closed ? '預購已截止' : '預購還沒開始'; }
  }).catch((x) => {
    const fe = $('#form-err'); fe.textContent = '抱歉，現在讀不到預購資料（' + (x.message || '連線問題') + '）。請重新整理；一直不行的話請私訊學生會 IG。'; fe.hidden = false;
    $('#go').disabled = true; $('#h-close').textContent = '讀不到';
  });
  GS.Info.faq($('#faq'), null); GS.Info.timeline($('#timeline'), null); GS.Info.terms($('#terms'), null);
  O.loadTurnstile($('#captcha'));
  const mine = GS.knownTokens();
  $('#mine').innerHTML = mine.length ? `這台裝置下過訂單：<a href="order.html#t=${e(mine[0])}">看我的訂單</a>` : '';

  // ---------- 確認 ----------
  const dlg = $('#confirm');
  GS.Info.onTerm = (id) => { if (dlg.open) dlg.close(); GS.Info.openTerm(id); };
  $('#form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    try { await O.ready; } catch (x) { return; }
    const bad = O.validate();
    const fe = $('#form-err');
    if (bad) { fe.textContent = '有幾個地方還沒填好，請看紅字。'; fe.hidden = false; bad.focus(); return; }
    fe.hidden = true;
    $('#c-body').innerHTML = O.confirmHtml();
    GS.Info.bind($('#c-body'));
    dlg.showModal();
  });
  dlg.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => dlg.close()));
  $('#send').addEventListener('click', (ev) => O.submit(ev.currentTarget));

  // ---------- 手機底部列：海報和表單都不在畫面上時才出現 ----------
  const bar = $('#mbar'), seen = new Map();
  const io = new IntersectionObserver((ents) => {
    ents.forEach((x) => seen.set(x.target, x.isIntersecting));
    const show = ![...seen.values()].some(Boolean);
    bar.classList.toggle('show', show);
    document.body.style.setProperty('--bar', show && innerWidth < 900 ? '72px' : '0px');
  });
  [$('#botrow'), $('#form')].forEach((el) => io.observe(el));
})();
