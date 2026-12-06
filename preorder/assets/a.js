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
    $('#cc-ix').textContent = `${sv.responses.toLocaleString('en-US')} 份問卷選出`;
    $('#cc-pt').textContent = `${sv.navyPct}% 選品牌藍・${sv.calliPct}% 選書法校名`;
  };
  paint(); document.addEventListener('gs:content', paint);

  // ---------- 開場：跟著捲動，領巾落到假人台上 ----------
  const hero = $('#hero'), cc = $('#cc'), hpT = $('#hp-t'), hpF = $('#hp-fill');
  const CAPS = ['往下滑，領巾會落到假人台上', '左邊英文圓形校徽，右邊書法校名', '往下預購'];
  let lastStage = -1;
  GS.Intro.scroll({
    host: hero, box: $('#film'), base: 'assets/',
    onFrame(s, p) {
      if (s.stage !== lastStage) { lastStage = s.stage; hpT.textContent = CAPS[s.stage]; }
      hpF.style.transform = `scaleX(${p.toFixed(4)})`;
      if (innerWidth < 900) { const on = s.stage === 1 && !hero.classList.contains('done'); $('#m-cap-t').hidden = on; $('#m-cap-c').hidden = !on; if (on) $('#m-cap-c').textContent = `${sv.responses.toLocaleString('en-US')} 份問卷，${sv.navyPct}% 選品牌藍`; }
      cc.style.opacity = innerWidth < 900 || hero.classList.contains('done') ? '0' : String(Math.max(0, Math.min(1, (p - 0.58) / 0.06)) * (1 - Math.max(0, Math.min(1, (p - 0.92) / 0.05))));
    },
  });
  $('#cta').addEventListener('click', () => GS.Intro.markSeen());
  // 領巾放在上方大數字和下方文字之間的空位
  const pinIn = $('.pin-in'), top = $('.toprow'), bot = $('#botrow');
  // 文字實際佔到的左右範圍（區塊本身會撐滿欄寬，要量文字）
  const extent = (els) => {
    let l = Infinity, r = -Infinity, tp = Infinity;
    els.forEach((el) => { const rg = document.createRange(); rg.selectNodeContents(el); [...rg.getClientRects()].forEach((q) => { if (q.width) { l = Math.min(l, q.left); r = Math.max(r, q.right); tp = Math.min(tp, q.top); } }); });
    return { l, r, t: tp };
  };
  const fit = () => {
    const pr = pinIn.getBoundingClientRect(), t = top.getBoundingClientRect().bottom - pr.top + 8;
    hero.style.setProperty('--t', Math.round(t) + 'px');
    // 一般：領巾放在大數字和下方文字之間
    const below = bot.getBoundingClientRect().top - pr.top - 8;
    let region = below - t, fw = 0;
    // 寬螢幕：領巾可以往下伸到進度條上方，夾在左邊標題和右邊價格中間，
    // 寬度要讓開兩邊的字（v45 最後推近到軀幹，領巾大約佔中線左右各 19%，留一點餘裕算 20%）；哪一種放得比較大就用哪一種
    if (innerWidth >= 900) {
      const cx = pr.width / 2, L = extent([...$('.hleft').children]), M = extent([...$('.meta').children]);
      const w = Math.min((cx - (L.r - pr.left) - 20) / 0.2, ((M.l - pr.left) - cx - 20) / 0.2);
      // 看過開場之後進度條會隱藏，改用畫面底部
      const hp = $('#hprog'), deep = (hp.offsetParent ? hp.getBoundingClientRect().top - pr.top - 12 : pr.height - 28) - t;
      if (Math.min(deep, w / 0.846) > region) { region = deep; fw = w; }
    }
    hero.style.setProperty('--region', Math.max(180, Math.round(region)) + 'px');
    if (fw) hero.style.setProperty('--fw', Math.round(fw) + 'px'); else hero.style.removeProperty('--fw');
  };
  fit(); addEventListener('resize', fit); if (document.fonts) document.fonts.ready.then(fit);

  // ---------- 下單 ----------
  O.onChange((x) => { $('#mb-amt').textContent = GS.money(x.total); $('#mb-note').textContent = `預估・${x.qty} 條`; });
  O.init().then((cat) => {
    $('#h-close').textContent = cat.preorder_close_at ? GS.dt(cat.preorder_close_at) : '待公布';
    $('#h-close-m').textContent = cat.preorder_close_at ? GS.md(cat.preorder_close_at) + ' ' + GS.time(cat.preorder_close_at) : '待公布';
    $('#m-mem').textContent = $('#mp-mem').textContent = GS.money(cat.price_member); $('#m-gen').textContent = $('#mp-gen').textContent = GS.money(cat.price_general);
    $('#m-pick').textContent = GS.md(cat.pickup_from).replace(/（.）/, '') + ' 起';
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
  $('#mine').innerHTML = mine.length ? `這台裝置下過訂單：<a href="order.html#t=${e(mine[0])}">看我的訂單</a>` : '按下後會先看到訂單摘要，勾選確認才會送出。';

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
