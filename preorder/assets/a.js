// 版本 A：海報＋兩欄下單
(function () {
  const C = window.GS_CONFIG, GS = window.GS, $ = GS.$, O = GS.Order, e = GS.esc;
  GS.$$('[data-pn]').forEach((x) => { x.textContent = GS.pn(x.dataset.pn); });
  GS.reveal(); GS.testPill('A'); GS.inAppHint();
  // 會跟著後台內容更新的部分
  const paint = () => {
    GS.Info.footer($('#foot')); GS.Info.specs($('#specs'));
    const ct = C.content || {};
    $('#h-lede').textContent = ct.lede || `畢業領巾實驗室問卷最高票的那一款，品牌藍底、白色刺繡。`;
    // 第一屏兩側的年份大字（1927／2027）：12/8 20:44 會長說拿掉，不再顯示（後台的 hero_mark 設定不再使用）
  };
  paint(); document.addEventListener('gs:content', paint);

  // ---------- 開場：整面攝影棚，跟著捲動，領巾落到假人台上 ----------
  const hero = $('#hero'), pin = $('.pin'), bot = $('#botrow');
  // 12/8 21:07 會長：跟著捲動播、轉慢一點（捲動距離加長），捲到快結束時可以按「重播」回到開頭
  GS.Intro.scroll({ host: hero, box: $('#film'), base: 'assets/', replay: $('#replay'), cue: $('#cue') });
  $('#cta').addEventListener('click', () => { GS.Intro.markSeen(); GS.track('cta_click', { where: 'hero' }); });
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
  $('#cta2').addEventListener('click', () => { GS.Intro.markSeen(); GS.track('cta_click', { where: 'gallery' }); });

  // ---------- 下單 ----------
  O.onChange((x) => {
    $('#mb-amt').textContent = GS.money(x.total);
    $('#mb-note').textContent = x.nMem ? `預估・${GS.pn('member')} ${x.nMem} 條${x.qty - x.nMem ? `・${GS.pn('general')} ${x.qty - x.nMem} 條` : ''}` : `預估・${x.qty} 條`;
    $('#mb-detail').innerHTML = `<ul>${x.lines.map(([a, b]) => `<li><span>${e(a)}</span><span class="num">${e(b)}</span></li>`).join('')}<li class="tot"><span>預估合計</span><span class="num">${GS.money(x.total)}</span></li></ul>${x.note ? `<p>${e(x.note)}</p>` : ''}`;
  });
  O.init().then((cat) => {
    // 12/9：資料載好才顯示截止時間（之前先出現「—」或寫死的日期）
    $('#h-close').textContent = cat.preorder_close_at ? GS.dt(cat.preorder_close_at) : '待公布'; $('#h-close-cap').hidden = false;
    $('#h-close-m').textContent = cat.preorder_close_at ? GS.md(cat.preorder_close_at) + ' ' + GS.time(cat.preorder_close_at) : '待公布'; $('#m-close').hidden = false;
    $('#m-mem').textContent = $('#mp-mem').textContent = GS.money(cat.price_member); $('#m-gen').textContent = $('#mp-gen').textContent = GS.money(cat.price_general);
    // 12/9 會長同意 GPT 的建議：成團條件和領取時間放在價格旁（領取時間跨年寫年份；在後台「開賣設定」改）
    $('#m-pick').innerHTML = GS.Info.pickupShort(cat);
    $("#m-thr").textContent = `滿 ${cat.threshold} 條`; $('#m-terms-d').hidden = false;
    $('#m-terms').innerHTML = [`滿 ${cat.threshold} 條才製作`, `辦公室領取${GS.Info.pickupText(cat)}`, '沒成團全額退款'].map((t, i, a) => `<span>${GS.esc(t)}${i < a.length - 1 ? '｜' : ''}</span>`).join(''); $('#m-terms').hidden = false;
    $('#pp-mem').textContent = GS.money(cat.price_member); $('#pp-gen').textContent = GS.money(cat.price_general);
    $('#p-close').textContent = cat.preorder_close_at ? `預購到 ${GS.dt(cat.preorder_close_at)}` : '預購中';
    if (cat.member_price_enabled === false) GS.$$('.member-only').forEach((x) => { x.hidden = true; });
    // 市價（config.js 的 texts.marketPrice，後台「頁面內容」可以改；要有查得到的依據）
    const mk = GS.tx('marketPrice', cat).trim();
    if (mk) { $('#pp-mkt-v').innerHTML = /^(是|yes|true|1)$/i.test(String(C.texts.marketStrike || '').trim()) ? `<s>${e(mk)}</s>` : e(mk); $('#pp-mkt-n').textContent = GS.tx('marketNote', cat); $('#pp-mkt').hidden = false; } else $('#pp-mkt').hidden = true;
    const hn = GS.tx('heroMemberNote', cat); $('#mp-n').textContent = hn ? `（${hn}）` : '';
    $('#m-ship').innerHTML = '+' + GS.money(cat.shipping_fee) + '<small>每筆</small>';
    GS.Info.faq($('#faq'), cat); GS.Info.timeline($('#timeline'), cat); GS.Info.terms($('#terms'), cat);
    GS.progress($('#m-prog'), cat); GS.progress($('#h-prog'), cat); fit();
    if (!cat.is_open) { const n = $('#closed'); n.textContent = O.closedText(); n.hidden = false; $('#go').disabled = true; $('#go').textContent = cat.closed ? '預購已截止' : '預購還沒開始'; }
  }).catch((x) => {
    const fe = $('#form-err'); fe.textContent = '抱歉，現在讀不到預購資料（' + (x.message || '連線問題') + '）。請重新整理；一直不行的話請私訊學生會 IG。'; fe.hidden = false;
    $('#go').disabled = true; $('#h-close').textContent = '讀不到'; $('#h-close-cap').hidden = false;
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
    if (bad) {
      fe.textContent = '有幾個地方還沒填好，請看紅字。'; fe.hidden = false; bad.focus();
      // GA：哪個欄位最常填錯（只送欄位代號，例如 b-phone、m-sid，不送填的內容）
      GS.track('form_error', { field: String(bad.id || bad.name || 'unknown').replace(/-\d+$/, ''), count: GS.$$('#form [aria-invalid="true"]').length });
      return;
    }
    fe.hidden = true;
    // 有填會員：先請伺服器比對（要過人機驗證），摘要上逐位顯示結果、金額照比對結果算
    const go = $('#go'), lab = go.textContent;
    if (O.estimate().filled) {
      go.disabled = true; go.textContent = '比對會費名單中…';
      try {
        const pc = await O.precheck();
        // GA：會費名單比對結果（只送結果和人數，不送學號姓名）
        if (pc) GS.track('member_check', { result: pc.unverified ? 'unverified' : pc.limited ? 'limited' : pc.matched === pc.members ? 'all_matched' : pc.matched ? 'some_matched' : 'none_matched', members: pc.members || 0, matched: pc.matched || 0 });
      }
      catch (x) { fe.textContent = '會費名單沒有比對成功：' + (x.message || '連線問題') + '。'; fe.hidden = false; go.disabled = false; go.textContent = lab; GS.track('member_check', { result: 'error', reason: O.errCode(x) }); return; }
      go.disabled = false; go.textContent = lab;
    }
    $('#c-body').innerHTML = O.confirmHtml();
    GS.Info.bind($('#c-body'));
    dlg.showModal();
    GS.track('view_summary', { delivery: O.st.delivery, payment_type: O.st.pay, quantity: O.st.qty });
  });
  dlg.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => dlg.close()));
  $('#send').addEventListener('click', (ev) => O.submit(ev.currentTarget));

  // ---------- 手機底部列：離開海報後一直在，填表時顯示預估金額和「明細」（12/8 會長選的方案）----------
  // 表單最下面的金額區在畫面上時、正在打字（手機鍵盤開著）時先收起來
  const bar = $('#mbar'), det = $('#mb-detail'), more = $('#mb-more'), cta = $('#mb-cta'), seen = new Map();
  const heroRow = $('#botrow'), form = $('#form'), tot = $('#form .pay-total');
  let typing = false;
  const upd = () => {
    const inForm = !!seen.get(form), show = !seen.get(heroRow) && !seen.get(tot) && !typing;
    bar.classList.toggle('show', show); bar.setAttribute('aria-hidden', String(!show));
    cta.hidden = inForm; more.hidden = !inForm;
    if (!show || !inForm) { det.hidden = true; more.setAttribute('aria-expanded', 'false'); }
    document.body.style.setProperty('--bar', show && innerWidth < 900 ? '72px' : '0px');
  };
  const io = new IntersectionObserver((ents) => { ents.forEach((x) => seen.set(x.target, x.isIntersecting)); upd(); });
  cta.addEventListener('click', () => GS.track('cta_click', { where: 'mobile_bar' }));
  // GA：開始填表（第一次點到表單裡的欄位）
  const startForm = () => { form.removeEventListener('focusin', startForm); form.removeEventListener('change', startForm); GS.track('begin_checkout', { currency: 'TWD' }); };
  form.addEventListener('focusin', startForm); form.addEventListener('change', startForm);
  [heroRow, form, tot].forEach((el) => el && io.observe(el));
  more.addEventListener('click', () => { det.hidden = !det.hidden; more.setAttribute('aria-expanded', String(!det.hidden)); more.textContent = det.hidden ? '明細' : '收起'; });
  const isText = (t) => t && (t.tagName === 'TEXTAREA' || (t.tagName === 'INPUT' && !['radio', 'checkbox', 'button'].includes(t.type)));
  form.addEventListener('focusin', (ev) => { if (isText(ev.target) && innerWidth < 900) { typing = true; upd(); } });
  form.addEventListener('focusout', (ev) => { if (isText(ev.target)) { typing = false; setTimeout(upd, 120); } });
})();
