// 版本 C：商品頁＋側邊填寫面板
(function () {
  const C = window.GS_CONFIG, GS = window.GS, $ = GS.$, $$ = GS.$$, O = GS.Order;
  GS.reveal(); GS.testPill('C'); GS.inAppHint();
  const sv = C.survey;

  // ---------- 開場（和版本 B 同一段）----------
  const CAPS = ['', '左邊英文圓形校徽，右邊書法校名', `${sv.responses.toLocaleString('en-US')} 份問卷選出的這一條，開放預購`];
  GS.Intro.auto({
    overlay: $('#intro'), box: $('#ifilm'), base: 'assets/',
    onFrame(s, p) {
      $('#icap').textContent = CAPS[s.stage];
      $('#ibar').style.transform = `scaleX(${p.toFixed(3)})`;
    },
  });

  // ---------- 圖片 ----------
  $$('.thumbs button').forEach((b) => b.addEventListener('click', () => {
    $$('.thumbs button').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
    const img = $('#gimg'); img.src = b.dataset.src; img.alt = b.dataset.alt; $('#gcap').textContent = b.dataset.cap;
    $('#gmain').classList.toggle('dark', !!b.dataset.dark);
  }));

  // ---------- 商品介紹：調查結果 ----------
  const paint = () => {
    GS.Info.footer($('#foot')); GS.Info.specs($('#specs'));
    const n = sv.responses.toLocaleString('en-US'), ct = C.content || {};
    $('#intro-p').textContent = ct.lede || `畢業領巾實驗室在 11 月收了 ${n} 份問卷，這條領巾的每個選項都是票數最高的那一個。校徽和校名用的是政大官方標誌，已經取得學校授權。`;
    $('#votes').innerHTML = [['品牌藍底色', sv.navyPct], ['白色刺繡', sv.whitePct], ['英文圓形校徽', sv.circEnPct], ['直式書法校名', sv.calliPct]]
      .map(([k, v]) => `<li><span>${k}</span><span class="pct">${v}%</span><span class="track" aria-hidden="true"><i style="width:${v}%"></i></span></li>`).join('');
  };
  paint(); document.addEventListener('gs:content', paint);

  // ---------- 分頁 ----------
  function tab(name, scroll) {
    $$('.tabbar [data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === name)));
    $$('.tabs-area [data-pane]').forEach((p) => { p.hidden = p.dataset.pane !== name; });
    if (scroll) $('.tabs-area').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }
  $$('.tabbar [data-tab]').forEach((b) => b.addEventListener('click', () => tab(b.dataset.tab)));
  $$('[data-goto]').forEach((b) => b.addEventListener('click', () => tab(b.dataset.goto, true)));

  // ---------- 填寫面板 ----------
  const dlg = $('#checkout');
  let step = 'form';
  function view(v) {
    step = v;
    $('#k-form').hidden = v !== 'form'; $('#k-confirm').hidden = v !== 'confirm';
    $('#k-title').textContent = v === 'form' ? '填寫訂單' : '確認訂單';
    $('#k-back').hidden = v !== 'confirm';
    $('#k-next').textContent = v === 'form' ? '看訂單摘要' : '送出訂單';
    $('#k-err').hidden = true;
    dlg.querySelector('.sheet-b').scrollTop = 0;
  }
  const open = () => { if (O.cat && !O.cat.is_open) return; view('form'); dlg.showModal(); };
  $('#buy').addEventListener('click', open); $('#mb-buy').addEventListener('click', open);
  dlg.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => dlg.close()));
  $('#k-back').addEventListener('click', () => view('form'));
  $('#k-next').addEventListener('click', async (ev) => {
    if (step === 'confirm') { O.submit(ev.currentTarget); return; }
    try { await O.ready; } catch (x) { return; }
    const bad = O.validate();
    if (bad) { const er = $('#k-err'); er.textContent = '有幾個地方還沒填好，請看紅字。'; er.hidden = false; bad.focus(); return; }
    $('#k-confirm').innerHTML = O.confirmHtml();
    GS.Info.bind($('#k-confirm'));
    view('confirm');
  });
  GS.Info.onTerm = (id) => { if (dlg.open) dlg.close(); tab('terms', true); GS.Info.openTerm(id); };

  O.onChange((x) => {
    $('#buy').textContent = `預購 ${x.qty} 條領巾`;
    $('#mb-amt').textContent = GS.money(x.total); $('#mb-note').textContent = `預估・${x.qty} 條`;
  });

  // ---------- 讀規則 ----------
  GS.Info.faq($('#faq'), null); GS.Info.timeline($('#timeline'), null); GS.Info.terms($('#terms'), null);
  O.init().then((cat) => {
    $('#deadline').textContent = cat.preorder_close_at ? `${GS.dt(cat.preorder_close_at)} 截止` : '截止時間待公布';
    $('#p-mem').textContent = GS.money(cat.price_member); $('#p-gen').textContent = GS.money(cat.price_general);
    $('#r-pick').textContent = `預計 ${GS.md(cat.pickup_from)}起到學生會辦公室，免運費`;
    $('#r-ship').textContent = `寒假 7-11 店到店，每筆 ＋${GS.money(cat.shipping_fee)}，一律一般價`;
    $('#r-th').textContent = `滿 ${cat.threshold} 條才製作，沒滿全額退款`;
    GS.progress($('#g-prog'), cat);
    GS.Info.faq($('#faq'), cat); GS.Info.timeline($('#timeline'), cat); GS.Info.terms($('#terms'), cat);
    if (!cat.is_open) { const c = $('#closed'); c.textContent = O.closedText(); c.hidden = false; $('#buy').disabled = true; $('#buy').textContent = cat.closed ? '預購已截止' : '預購還沒開始'; }
  }).catch((x) => {
    const c = $('#closed'); c.textContent = '抱歉，現在讀不到預購資料（' + (x.message || '連線問題') + '）。請重新整理；一直不行的話請私訊學生會 IG。'; c.hidden = false;
    $('#buy').disabled = true; $('#deadline').textContent = '讀不到截止時間';
  });
  O.loadTurnstile($('#captcha'));
  const mine = GS.knownTokens();
  if (mine.length) $('#mine').href = 'order.html#t=' + mine[0];

  // ---------- 手機底部列：購買卡不在畫面上時出現 ----------
  const bar = $('#mbar');
  new IntersectionObserver(([x]) => {
    const show = !x.isIntersecting && x.boundingClientRect.top < 0;
    bar.classList.toggle('show', show);
    document.body.style.setProperty('--bar', show && innerWidth < 900 ? '72px' : '0px');
  }).observe($('#buy'));
})();
