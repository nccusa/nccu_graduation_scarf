// 畢業領巾預購：兩個頁面共用的小工具（格式、轉帳碼、須知文字）
(function () {
  const GS = (window.GS = window.GS || {});
  const C = window.GS_CONFIG;
  const TZ = 'Asia/Taipei';

  GS.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  GS.money = (n) => '$' + Number(n || 0).toLocaleString('zh-TW');
  GS.$ = (sel, root) => (root || document).querySelector(sel);
  GS.$$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  GS.pending = (v, label) => (v == null || v === '' ? `<span class="tbd">${GS.esc(label || '待補')}</span>` : GS.esc(v));
  GS.nz = (v) => v != null && v !== '';

  const WD = ['日', '一', '二', '三', '四', '五', '六'];
  function parts(d) {
    const f = new Intl.DateTimeFormat('zh-TW', { timeZone: TZ, year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, weekday: 'short' });
    const o = {};
    f.formatToParts(new Date(d)).forEach((p) => { o[p.type] = p.value; });
    const wd = new Date(new Date(d).toLocaleString('en-US', { timeZone: TZ })).getDay();
    return { y: o.year, m: o.month, d: o.day, hh: o.hour === '24' ? '00' : o.hour, mm: o.minute, w: WD[wd] };
  }
  // 2026/12/28（一）23:59
  GS.dt = (d) => { if (!d) return ''; const p = parts(d); return `${p.y}/${p.m}/${p.d}（${p.w}）${p.hh}:${p.mm}`; };
  GS.date = (d) => { if (!d) return ''; const p = parts(typeof d === 'string' && d.length === 10 ? d + 'T12:00:00+08:00' : d); return `${p.y} 年 ${p.m} 月 ${p.d} 日`; };
  GS.md = (d) => { if (!d) return ''; const p = parts(typeof d === 'string' && d.length === 10 ? d + 'T12:00:00+08:00' : d); return `${p.m}/${p.d}（${p.w}）`; };
  GS.time = (d) => { const p = parts(d); return `${p.hh}:${p.mm}`; };

  // 台灣 Pay／TWQR 轉帳碼：帶入轉入銀行、帳號、金額，備註帶訂單編號後 6 碼。
  // 格式來自網友整理、露天電影院實測過帳號會帶入；金額和備註是否帶入依各銀行 App 而定（規格 T1 還沒測）。
  GS.twqr = (pay, memo) => {
    if (!window.qrcode || !pay || !pay.account_no) return '';
    const raw = `TWQRP://${pay.bank_name || '轉帳'}/158/02/V1?D1=${pay.amount * 100}&D5=${pay.bank_code}&D6=${String(pay.account_no).padStart(16, '0')}&D9=${memo}&D10=901`;
    const q = window.qrcode(0, 'M');
    q.addData(encodeURIComponent(raw).replace(/%[0-9A-F]{2}/g, (m) => m.toLowerCase()));
    q.make();
    return q.createSvgTag({ cellSize: 5, margin: 2, scalable: true });
  };
  GS.qrSvg = (text) => { const q = window.qrcode(0, 'M'); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 6, margin: 2, scalable: true }); };

  // 純文字轉段落（後台寫的文字一律跳脫，空一行是新段落）
  // 成團進度條：達標後只寫「已達標」，不顯示超過門檻的條數
  GS.progress = (el, cat, opt) => {
    if (!el) return;
    if (!cat || cat.progress == null) { el.hidden = true; el.innerHTML = ''; return; }
    const th = Math.max(0, cat.threshold | 0), n = Math.min(cat.progress | 0, th), done = !!cat.progress_reached || n >= th;
    const pct = done || th === 0 ? 100 : Math.max(2, Math.round((n / th) * 100));
    el.innerHTML = `<div class="gprog${done ? ' done' : ''}"><div class="gp-top"><span>成團進度</span><b>${done ? '已達標' : `${n.toLocaleString('en-US')}<small> / ${th.toLocaleString('en-US')} 條</small>`}</b></div>`
      + `<div class="gp-bar" role="progressbar" aria-label="成團進度" aria-valuemin="0" aria-valuemax="${th}" aria-valuenow="${n}"><i style="width:${pct}%"></i></div>`
      + (opt && opt.note === false && !done ? '' : `<small class="gp-note">${done ? `滿 ${th} 條了，確定製作` : `滿 ${th} 條才製作`}</small>`) + '</div>';
    el.hidden = false;
  };
  GS.nl2p = (t) => String(t || '').split(/\n{2,}/).map((p) => `<p>${GS.esc(p).replace(/\n/g, '<br>')}</p>`).join('');

  // 後台改的頁面內容：商品、賣方、待補資訊、調查數字、圖片、標題、公告
  GS.applyContent = (cat) => {
    const ct = (cat && cat.content) || {};
    C.content = ct;
    ['product', 'seller', 'pending', 'survey'].forEach((k) => { if (ct[k] && typeof ct[k] === 'object') Object.assign(C[k], ct[k]); });
    const im = ct.images || {};
    GS.$$('img[data-img]').forEach((el) => { const u = im[el.dataset.img]; if (u && el.getAttribute('src') !== u) { el.src = u; el.removeAttribute('srcset'); } });
    GS.$$('[data-img-src]').forEach((el) => { const u = im[el.dataset.imgSrc]; if (u) el.dataset.src = u; });
    if (ct.title) GS.$$('[data-c="title"]').forEach((el) => { el.textContent = ct.title; });
    if (cat && cat.test_mode && GS.api && !GS.api.isTest) GS.trialStrip();
    GS.notice(ct.announcement);
    document.dispatchEvent(new CustomEvent('gs:content', { detail: cat }));
  };
  // 頁面最上方的公告（後台填了才出現）
  GS.notice = (text) => {
    let n = GS.$('#gs-notice');
    if (!text) { if (n) { n.remove(); GS.topPad(); } return; }
    if (!n) {
      n = document.createElement('div'); n.id = 'gs-notice'; n.className = 'noticebar'; n.setAttribute('role', 'status');
      const ts = GS.$('.teststrip'); if (ts) ts.after(n); else document.body.prepend(n);
    }
    n.innerHTML = `<div class="in">${GS.esc(text)}</div>`;
    GS.topPad();
  };
  GS.topPad = () => {
    const h = [GS.$('.teststrip'), GS.$('#gs-notice')].reduce((a, el) => a + (el ? el.offsetHeight : 0), 0);
    document.documentElement.style.setProperty('--tp', h + 'px');
  };

  GS.copy = async (text, btn) => {
    try { await navigator.clipboard.writeText(text); } catch (e) {
      const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); } catch (e2) { /* 無法複製 */ } t.remove();
    }
    if (btn) { const o = btn.textContent; btn.textContent = '已複製'; setTimeout(() => { btn.textContent = o; }, 1600); }
  };

  // ---------- 預購須知（法律相關文字，正本是「06 預購法律文字草稿」）----------
  GS.terms = (cat) => {
    const s = C.seller, p = C.product, pd = C.pending, e = GS.esc, T = GS.pending;
    const close = cat && cat.preorder_close_at ? GS.dt(cat.preorder_close_at) : null;
    const open = cat && cat.preorder_open_at ? GS.dt(cat.preorder_open_at) : null;
    const prov = (k) => (cat && cat.provisional && cat.provisional.includes(k) ? '<span class="tbd">（暫定）</span>' : '');
    const pickup = cat ? GS.date(cat.pickup_from) : '2027 年 2 月 15 日';
    const shipDl = cat && cat.ship_info_deadline ? GS.date(cat.ship_info_deadline) : null;
    const maxq = cat ? cat.max_qty_per_order : 10;
    return `
<section class="terms-sec" id="t-seller"><h3>賣方</h3>
<p>這次的畢業領巾由<strong>${e(s.name)}</strong>販售，不是代購。訂單、收款、交貨、退貨和退款都由學生會負責。</p>
<dl class="kv">
<dt>代表人</dt><dd>${T(s.representative)}</dd>
<dt>地址</dt><dd>${T(s.address, '待補（會辦搬遷中）')}</dd>
<dt>電子郵件</dt><dd><a href="mailto:${e(s.email)}">${e(s.email)}</a></dd>
<dt>Instagram</dt><dd><a href="${e(s.instagramUrl)}" target="_blank" rel="noopener">${e(s.instagram)}</a>（私訊）</dd>
<dt>電話</dt><dd>${T(s.phone)}</dd>
</dl></section>

<section class="terms-sec" id="t-product"><h3>商品和示意圖</h3>
<p>頁面上的商品名稱、價格、規格和說明，都是你和學生會之間契約的一部分。${e(p.imageNote)}如果實物和示意圖有明顯不同，我們會寄信通知已下單的人，你可以選擇取消，全額退款。</p></section>

<section class="terms-sec" id="t-price"><h3>價格和會員價</h3>
<ul>
<li>一般價 ${GS.money(cat ? cat.price_general : 390)}。</li>
<li>會員價 ${GS.money(cat ? cat.price_member : 340)}：本學期初有繳學生會會費的同學是會員，每個會員學號可以用會員價買 1 條，只適用到學生會辦公室領取的訂單，領取時會核對學生證。</li>
<li>選 7-11 寄送的訂單一律 ${GS.money(cat ? cat.price_general : 390)}，每筆訂單另加運費 ${GS.money(cat ? cat.shipping_fee : 65)}（一筆訂單一個包裹）。</li>
<li>一筆訂單最多 ${maxq} 條 ${prov('max_qty_per_order')}。</li>
<li>可以幫同學一起買：每一條都可以填一組會員的學號和姓名，系統比對成功、這個學號也還沒用過，那一條就是會員價。比對不到時是一般價，可以私訊學生會，人工確認後幫你改。</li>
<li>頁面上的金額是預估，實際金額以送出後訂單頁顯示的為準。</li>
</ul></section>

<section class="terms-sec" id="t-pay"><h3>付款</h3>
<ul>
<li><strong>轉帳</strong>到學生會郵局帳戶：送出訂單後 ${cat ? cat.transfer_hold_days : 3} 天內完成。訂單頁會給你轉帳碼和帳號，轉帳備註請填訂單編號後 6 碼。</li>
<li><strong>現金</strong>：在公布的繳費時段到學生會辦公室付款，預購截止前付清即可。繳費時段寫在訂單頁和學生會 IG。</li>
<li>學生會不收信用卡、LINE Pay 和其他電子支付。轉帳後我們會在 ${cat ? cat.confirm_workdays : 3} 個工作天內確認，確認後訂單頁會出現領取碼，並寄信通知你。</li>
<li>轉帳的訂單 ${cat ? cat.transfer_hold_days : 3} 天內沒有付款會自動取消，會員價的額度也會釋出；取消前我們會先核對郵局的入帳紀錄，避免取消到已經付款的人。</li>
</ul></section>

<section class="terms-sec" id="t-group"><h3>預購期間和成團</h3>
<ul>
<li>預購期間：${open && close ? `${open} 到 ${close}` : T(null)} ${prov('preorder_close_at')}。</li>
<li>預購<strong>滿 ${cat ? cat.threshold : 300} 條</strong>才會向廠商下單製作，以截止時已付款的條數計算。</li>
<li>預購截止後 ${T(pd.resultDays)} 天內，我們會在學生會 IG 和訂單頁公布結果，也會寄信通知。</li>
<li>沒有滿 ${cat ? cat.threshold : 300} 條：這次預購不成立，已付款的訂單全額退款（含運費），在公布後 15 天內退完；${e(pd.refundFeeNote)}。</li>
</ul></section>

<section class="terms-sec" id="t-delivery"><h3>領取和寄送</h3>
<p>下單時選一種，預購截止前都可以在訂單頁改（運費多退少補）：</p>
<ul>
<li><strong>到學生會辦公室領取</strong>（免運費）：預計 ${pickup}（下學期開學第一週）起開放。開學前大約一週開放預約時段，沒預約也可以來領；請出示訂單頁的領取碼，用會員價買的要帶學生證。</li>
<li><strong>7-11 店到店寄送</strong>（每筆 ${GS.money(cat ? cat.shipping_fee : 65)}）：到貨後在寒假寄出。收件人請填真實姓名，取件時要核對證件。寄送門市可以改到 ${shipDl ? e(shipDl) : T(null)}。門市保留 7 天，沒取件會退回學生會，我們會再聯絡你改成領取或重寄。</li>
</ul>
<p>以上是<strong>預計</strong>日期。廠商交期延後時，我們會盡早寄信通知並更新訂單頁。如果到 ${T(pd.latestDelivery)} 還沒辦法交貨，你可以取消訂單，全額退款。</p></section>

<section class="terms-sec" id="t-return"><h3>取消、退貨和退款</h3>
<dl class="steps">
<dt>付款前</dt><dd>可以隨時在訂單頁取消。</dd>
<dt>已付款、預購還沒截止</dt><dd>私訊或寄信給學生會申請取消，全額退款。</dd>
<dt>預購截止、向廠商下單後，收到領巾前</dt><dd>已經依訂單數量製作，這段期間不接受取消。</dd>
<dt>收到領巾後 7 天內</dt><dd>依消費者保護法第 19 條，你可以不說明理由退貨，不用負擔任何費用。
<ul>
<li>7 天從收到的隔天開始算，例如 2 月 16 日領取，可以在 2 月 23 日前提出。</li>
<li>寄信到 <a href="mailto:${e(s.email)}">${e(s.email)}</a> 或私訊學生會 IG，寫訂單編號和「我要退貨」。用 Email 或私訊提出都算數，7 天內送出就可以。</li>
<li>拿回學生會辦公室，或用 7-11 寄回（我們給你寄件編號，運費由學生會付）。</li>
<li>為了檢查拆開包裝、試戴都沒關係；領巾如果有弄髒、破損，依民法第 259 條，可能要依減少的價值償還一部分。</li>
<li>收到退回的領巾後 15 天內，退還你付的全部金額（含寄送訂單的運費）。</li>
</ul></dd>
<dt>收到瑕疵品</dt><dd>繡錯、破損、和商品說明不符，不受 7 天限制，發現後請盡快告訴我們，可以換新或退款。換貨方式：${T(pd.exchangeMethod)}。</dd>
</dl></section>

<section class="terms-sec" id="t-confirm"><h3>訂單確認和保存</h3>
<p>送出前，系統會列出數量、價格、運費、總金額、付款和領取方式，請確認後再送出。送出後會出現訂單頁，也會寄確認信；訂單頁和信裡都附這份須知，可以存檔或列印。訂單成立後，你和學生會都同意用網頁和電子郵件作為意思表示的方式。</p>
<p>這次預購不用註冊帳號。訂單頁的專屬連結等於這筆訂單的鑰匙，請不要轉給別人；連結外流或發現有人冒用，請馬上通知學生會，我們會暫停這筆訂單的變更。</p></section>

<section class="terms-sec" id="t-help"><h3>有問題怎麼辦</h3>
<p>私訊學生會 IG（${e(s.instagram)}）或寄信到 ${e(s.email)}，我們會在 3 個工作天內回覆。沒有得到妥善處理時，你也可以撥打行政院消費者服務專線 1950，或到行政院消費者保護會網站線上申訴。這份須知的條文有疑義時，以對你有利的方式解釋。</p></section>`;
  };


  // 預購須知拆成一節一節，收合時先看到一句重點
  const TSUM = {
    't-seller': '這次由政大學生會販售，不是代購',
    't-product': '圖片是示意圖；實物明顯不同可以取消、全額退款',
    't-price': '會員價只限辦公室領取、每個會員學號 1 條；寄送一律一般價',
    't-pay': '轉帳或到辦公室付現金，轉帳的請在期限內完成',
    't-group': '滿 300 條才製作，沒滿全額退款',
    't-delivery': '開學第一週起到辦公室領，或寒假 7-11 寄送',
    't-return': '收到後 7 天內可以不說明理由退貨，運費學生會付',
    't-confirm': '訂單頁和確認信都附這份須知，連結不要轉給別人',
    't-help': '私訊 IG 或寄信，3 個工作天內回覆',
  };
  GS.termsList = (cat) => {
    const box = document.createElement('div');
    box.innerHTML = GS.terms(cat);
    const list = Array.from(box.querySelectorAll('section.terms-sec')).map((sec) => {
      const h = sec.querySelector('h3'); const title = h ? h.textContent : ''; if (h) h.remove();
      let sum = TSUM[sec.id] || '';
      if (cat && sec.id === 't-group') sum = `滿 ${cat.threshold} 條才製作，沒滿全額退款`;
      return { id: sec.id, title, sum, html: sec.innerHTML };
    });
    // 後台改寫的節、加的節
    const ct = C.content || {}, ov = ct.terms_override || {};
    list.forEach((t) => { if (ov[t.id]) t.html = GS.nl2p(ov[t.id]); });
    (ct.terms_extra || []).forEach((x, i) => list.push({ id: 't-x' + (i + 1), title: x.title, sum: '', html: GS.nl2p(x.body) }));
    return list;
  };

  // ---------- 個資告知（個資法第 8 條）----------
  GS.privacy = () => {
    const s = C.seller, e = GS.esc, T = GS.pending;
    return `
<p>${e(s.name)}（以下稱「我們」）為了處理這次畢業領巾預購，會蒐集你的個人資料，依個人資料保護法第 8 條告知：</p>
<ol>
<li><strong>目的</strong>：處理訂單和會員價確認、付款對帳、領取和寄送、退貨和退款，以及和這筆訂單有關的通知。</li>
<li><strong>類別</strong>：訂購人的姓名、手機、Email；轉帳付款時的轉出帳號末五碼和銀行；選填的會員學號和姓名（只用來確認會員價，系統只保存無法還原的雜湊值，不保存原文）；選擇寄送時的收件人姓名、手機、7-11 門市；下單時的網路來源（只保存雜湊值，用來防止大量假訂單）。</li>
<li><strong>期間</strong>：從你下單起，到全部商品交付、退貨和退款都處理完後 ${T(C.pending.retentionDays, '待決定')} 天為止，期滿刪除；帳目只留下不含個人資料的統計數字。</li>
<li><strong>地區</strong>：台灣，以及我們使用的雲端服務所在地：資料庫 Supabase（主機在日本東京）、寄信 Google Gmail、人機驗證 Cloudflare Turnstile。</li>
<li><strong>對象和方式</strong>：學生會負責預購和財務的幹部，以電子方式處理。選擇寄送時，寄送資料會提供給統一超商（7-11 交貨便）寄件。雲端服務只替我們保存和傳送資料。我們不會把你的資料提供給製作廠商或其他第三方，也不會用在預購以外的用途。</li>
<li><strong>你的權利</strong>：你可以請求查詢、閱覽、製給複製本、補充或更正、停止蒐集處理利用，或刪除你的個人資料，請私訊學生會 IG（${e(s.instagram)}）或寄信到 ${e(s.email)}。已付款、還沒交貨的訂單，刪除前我們會先和你確認退款或交貨方式。</li>
<li><strong>不提供的影響</strong>：訂購人和寄送資料是完成訂單必須的，不提供就沒辦法下單。會員學號和姓名可以不填，不填的那一條以一般價計算。</li>
</ol>${C.content && C.content.privacy_extra ? GS.nl2p(C.content.privacy_extra) : ''}`;
  };

  // 頁內確認視窗（預覽頁的框架會擋掉 confirm／alert）
  GS.ask = (msg, okText, cancelText) => new Promise((res) => {
    const d = document.createElement('dialog');
    d.className = 'ask';
    d.innerHTML = `<p style="font-size:17px;line-height:1.7">${GS.esc(msg)}</p><div class="row"><button type="button" class="btn btn-ghost" data-r="0">${GS.esc(cancelText || '取消')}</button>${okText === null ? '' : `<button type="button" class="btn btn-primary" data-r="1">${GS.esc(okText || '確定')}</button>`}</div>`;
    document.body.appendChild(d);
    d.addEventListener('click', (ev) => { const b = ev.target.closest('button[data-r]'); if (b) { d.close(); d.remove(); res(b.dataset.r === '1'); } });
    d.addEventListener('cancel', () => { d.remove(); res(false); });
    d.showModal();
  });
  GS.say = (msg) => GS.ask(msg, null, '知道了');

  // 測試環境標記：頁面最上方一條細列（不蓋住任何按鈕），可以切換版本、重播開場、清空測試資料
  const VERS = [['index.html', 'A', '海報'], ['b.html', 'B', '一步一步'], ['c.html', 'C', '商品頁']];
  GS.testPill = (current) => {
    GS._ver = current;
    if (!GS.api || !GS.api.isTest) return;
    const w = document.createElement('div');
    w.className = 'teststrip';
    w.innerHTML = `<div class="in"><span class="dot" aria-hidden="true"></span><b>測試環境</b><span class="why">訂單只存在這台裝置，不會收錢</span>
<nav class="vers" aria-label="排版版本">${VERS.map(([href, k, n]) => `<a href="${href}"${k === current ? ' aria-current="page"' : ''}>${k}<span class="nm">　${n}</span></a>`).join('')}</nav>
<details class="more"><summary>說明</summary><div class="pop">
<p>收款帳號是假的。假會員：學號 <b>114ZU0001</b>、姓名 <b>王小明</b>（另有 113201002 陳大文）。訂單頁可以按「模擬付款」看付款後的畫面。</p>
<div class="acts"><a class="linkbtn" href="admin/index.html" style="display:inline-flex;align-items:center">開後台</a><button type="button" class="linkbtn" id="gs-replay">重播開場動畫</button><button type="button" class="linkbtn" id="gs-reset">清空測試訂單</button></div></div></details></div>`;
    document.body.prepend(w);
    GS.topPad();
    w.querySelector('#gs-replay').addEventListener('click', () => { if (GS.Intro) GS.Intro.forget(); location.reload(); });
    w.querySelector('#gs-reset').addEventListener('click', async () => {
      if (!(await GS.ask('清空這台裝置上的所有測試訂單？', '清空'))) return;
      await GS.api.resetTest();
      try { localStorage.removeItem('gs_tokens'); localStorage.removeItem('gs_draft_v2'); } catch (e) { /* 無法存取 */ }
      location.reload();
    });
  };

  // 正式網址的試營運：資料庫測試模式開著時，頁面最上方標示（訂單是測試訂單，試完會清掉）
  GS.trialStrip = () => {
    if (GS.$('.teststrip')) return;
    const cur = GS._ver;
    const w = document.createElement('div');
    w.className = 'teststrip';
    w.innerHTML = `<div class="in"><span class="dot" aria-hidden="true"></span><b>試營運</b><span class="why">現在的訂單都是測試訂單，不會真的收錢，試完會清掉</span>
${cur ? `<nav class="vers" aria-label="排版版本">${VERS.map(([href, k, n]) => `<a href="${href}"${k === cur ? ' aria-current="page"' : ''}>${k}<span class="nm">　${n}</span></a>`).join('')}</nav>` : ''}
<details class="more"><summary>說明</summary><div class="pop">
<p>訂單會存進學生會的資料庫，但標記為測試，不會收錢也不會寄東西。訂單頁可以按「模擬付款」看付款後的畫面。</p>
<div class="acts"><a class="linkbtn" href="admin/index.html" style="display:inline-flex;align-items:center">開後台</a><button type="button" class="linkbtn" id="gs-replay">重播開場動畫</button></div></div></details></div>`;
    document.body.prepend(w);
    GS.topPad();
    w.querySelector('#gs-replay').addEventListener('click', () => { if (GS.Intro) GS.Intro.forget(); location.reload(); });
  };

  // 這台裝置下過的訂單（只存查詢代碼，不存個資），方便從預購頁回到訂單
  GS.rememberToken = (t) => {
    try { const a = JSON.parse(localStorage.getItem('gs_tokens') || '[]').filter((x) => x !== t); a.unshift(t); localStorage.setItem('gs_tokens', JSON.stringify(a.slice(0, 10))); } catch (e) { /* 無痕模式等 */ }
  };
  GS.knownTokens = () => { try { return JSON.parse(localStorage.getItem('gs_tokens') || '[]'); } catch (e) { return []; } };

  // 字型載完才顯示頁面（最多等 2 秒），避免同一段字一半換了字型一半沒換
  GS.reveal = () => {
    const root = document.documentElement;
    if (!root.classList.contains('fonts-wait')) return Promise.resolve();
    const want = ['400 16px "GS Sans"', '700 16px "GS Sans"', '900 16px "GS Sans"', '800 16px "GS Grot"', '600 16px "GS Grot"'];
    const all = document.fonts ? Promise.all(want.map((f) => document.fonts.load(f))) : Promise.resolve();
    return Promise.race([all, new Promise((r) => setTimeout(r, 2000))]).then(() => root.classList.remove('fonts-wait'));
  };

  // IG 內建瀏覽器提示（調查網站在 iPhone IG 內建瀏覽器的完成率只有 28%）
  GS.inAppHint = () => {
    const ua = navigator.userAgent || '';
    if (!/Instagram|FBAN|FBAV|Line\//i.test(ua)) return;
    const n = document.createElement('p');
    n.className = 'inapp';
    n.textContent = '你正在 App 內建的瀏覽器裡。按鈕沒反應或畫面不完整的話，點右上角「⋯」選「用瀏覽器開啟」。';
    const box = GS.$('[data-inapp]') || GS.$('main');
    if (box) box.prepend(n);
  };
})();
