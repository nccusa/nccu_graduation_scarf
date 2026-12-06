// 版本 B：一步一步
(function () {
  const C = window.GS_CONFIG, GS = window.GS, $ = GS.$, $$ = GS.$$, O = GS.Order;
  GS.reveal(); GS.testPill('B'); GS.inAppHint();
  const sv = C.survey;
  const paint = () => {
    GS.Info.footer($('#foot')); GS.Info.specs($('#specs'));
    const ct = C.content || {};
    $('#f-style').textContent = ct.lede || `品牌藍底、白色刺繡，左邊英文圓形校徽、右邊書法校名。${sv.responses.toLocaleString('en-US')} 份問卷裡 ${sv.navyPct}% 選了品牌藍。`;
  };
  paint(); document.addEventListener('gs:content', paint);

  // ---------- 開場（自動播一次）----------
  const CAPS = ['', '左邊英文圓形校徽，右邊書法校名', `${sv.responses.toLocaleString('en-US')} 份問卷選出的這一條，開放預購`];
  GS.Intro.auto({
    overlay: $('#intro'), box: $('#ifilm'), base: 'assets/',
    onFrame(s, p) {
      $('#icap').textContent = CAPS[s.stage];
      $('#ibar').style.transform = `scaleX(${p.toFixed(3)})`;
    },
    onDone() { const h = $('#start'); if (h && !location.hash) h.focus({ preventScroll: true }); },
  });

  // ---------- 步驟 ----------
  const screens = $$('.screen');
  const initStep = /step-(\d)/.exec(location.hash);
  const NEXT = { 1: '下一步：怎麼拿', 2: '下一步：聯絡和付款', 3: '看訂單摘要', 4: '送出訂單' };
  const GROUPS = { 1: ['members'], 2: ['delivery'], 3: ['contact', 'pay'] };
  let cur = 0;
  const nav = $('#nav'), next = $('#next');
  function show(n, push) {
    n = Math.max(0, Math.min(4, n | 0));
    if (n === 4) { $('#confirm').innerHTML = O.confirmHtml({ edit: true }); GS.Info.bind($('#confirm')); $$('#confirm [data-edit]').forEach((b) => b.addEventListener('click', () => go({ qty: 1, delivery: 2, pay: 3, contact: 3 }[b.dataset.edit]))); }
    screens.forEach((s) => { const on = +s.dataset.step === n; s.hidden = !on; s.classList.toggle('in', on && n !== cur); });
    cur = n;
    nav.classList.toggle('show', n > 0);
    document.body.style.setProperty('--bar', n > 0 ? '76px' : '0px');
    next.textContent = NEXT[n] || '';
    next.disabled = false;
    if (push) { if (n === 0) history.pushState(null, '', location.pathname); else location.hash = 'step-' + n; }
    window.scrollTo(0, 0);
    const h = screens[n].querySelector('h1,h2'); if (h && push) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
  }
  function go(n) { show(n, true); }
  addEventListener('hashchange', () => { const m = /step-(\d)/.exec(location.hash); show(m ? +m[1] : 0, false); });
  $('#start').addEventListener('click', () => go(1));
  $$('[data-go]').forEach((b) => b.addEventListener('click', () => { if (+b.dataset.go === 0) { history.back(); } else go(+b.dataset.go); }));
  next.addEventListener('click', async () => {
    if (cur === 4) { O.submit(next); return; }
    if (cur === 3) { try { await O.ready; } catch (x) { return; } }
    const bad = O.validate(GROUPS[cur]);
    if (bad) { bad.focus(); return; }
    go(cur + 1);
  });
  O.onChange((x) => { $('#n-amt').textContent = GS.money(x.total); $('#n-note').textContent = `預估・${x.qty} 條${x.fee ? '含運費' : ''}`; });

  // ---------- 須知面板 ----------
  const info = $('#info');
  function tab(name) { $$('#info [data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === name))); $$('#info [data-pane]').forEach((p) => { p.hidden = p.dataset.pane !== name; }); }
  $$('#info [data-tab]').forEach((b) => b.addEventListener('click', () => tab(b.dataset.tab)));
  const openInfo = (name) => { tab(name || 'terms'); if (!info.open) info.showModal(); };
  $('#open-info').addEventListener('click', () => openInfo('terms'));
  $$('[data-info]').forEach((b) => b.addEventListener('click', () => openInfo(b.dataset.info)));
  info.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => info.close()));
  GS.Info.onTerm = (id) => { openInfo('terms'); GS.Info.openTerm(id); };

  // ---------- 讀規則 ----------
  GS.Info.faq($('#faq'), null); GS.Info.timeline($('#timeline'), null); GS.Info.terms($('#terms'), null);
  O.init().then((cat) => {
    $('#close-line').textContent = cat.preorder_close_at ? `${GS.dt(cat.preorder_close_at)} 截止` : '截止時間待公布';
    $('#p-mem').firstChild.textContent = GS.money(cat.price_member);
    $('#p-gen').firstChild.textContent = GS.money(cat.price_general);
    $('#f-pick').textContent = `預計 ${GS.md(cat.pickup_from)}起到學生會辦公室領，或寒假 7-11 寄送（每筆 ＋${GS.money(cat.shipping_fee)}）`;
    $('#f-th').textContent = `滿 ${cat.threshold} 條才製作，沒滿全額退款`;
    GS.progress($('#g-prog'), cat);
    GS.Info.faq($('#faq'), cat); GS.Info.timeline($('#timeline'), cat); GS.Info.terms($('#terms'), cat);
    if (!cat.is_open) { const n = $('#closed'); n.textContent = O.closedText(); n.hidden = false; $('#start').disabled = true; $('#start').textContent = cat.closed ? '預購已截止' : '預購還沒開始'; }
    if (initStep && cat.is_open && cur === 0) show(1, false);
  }).catch((x) => {
    const n = $('#closed'); n.textContent = '抱歉，現在讀不到預購資料（' + (x.message || '連線問題') + '）。請重新整理；一直不行的話請私訊學生會 IG。'; n.hidden = false;
    $('#start').disabled = true; $('#close-line').textContent = '讀不到截止時間';
  });
  O.loadTurnstile($('#captcha'));
})();
