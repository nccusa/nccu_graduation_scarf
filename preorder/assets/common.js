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
  // 價格的叫法（config.js 的 priceNames）
  GS.pn = (k) => ((C && C.priceNames) || {})[k] || ({ general: '一般價', member: '會費優惠價', memberRow: '會費優惠價' })[k];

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
  // ---------- Email 打錯偵測 ----------
  // 1. 常見的網域打錯（和伺服器的清單一樣，打到這些一定擋下來）
  // 2. 和常用信箱只差一兩個字的，提示「是不是 ○○」，按一下就改好
  // 3. 政大信箱的學號不是 9 碼時提醒
  // 4. 其他網域：問 Cloudflare 的公開 DNS 這個網域收不收得到信（只送 @ 後面的網域，不送整個 Email）；查不到就擋下來
  const MAIL_DOMAINS = ['gmail.com', 'g.nccu.edu.tw', 'nccu.edu.tw', 'yahoo.com.tw', 'yahoo.com', 'hotmail.com', 'hotmail.com.tw', 'outlook.com', 'icloud.com', 'msn.com', 'live.com', 'me.com', 'livemail.tw', 'proton.me', 'protonmail.com', 'pchome.com.tw', 'kimo.com'];
  const MAIL_BAD = { 'gmail.con': 'gmail.com', 'gmail.co': 'gmail.com', 'gmail.cm': 'gmail.com', 'gmail.om': 'gmail.com', 'gmail.cpm': 'gmail.com', 'gmail.cim': 'gmail.com', 'gmail.comm': 'gmail.com', 'gmail.com.tw': 'gmail.com', 'gamil.com': 'gmail.com', 'gmial.com': 'gmail.com', 'gmai.com': 'gmail.com', 'gmal.com': 'gmail.com', 'gnail.com': 'gmail.com', 'gmaill.com': 'gmail.com', 'gmail.coom': 'gmail.com', 'gmil.com': 'gmail.com',
    'nccu.g.edu.tw': 'g.nccu.edu.tw', 'g.ncc.edu.tw': 'g.nccu.edu.tw', 'g.nccu.wdu.tw': 'g.nccu.edu.tw', 'g.nccu.edu.com': 'g.nccu.edu.tw', 'g.nccu.edu': 'g.nccu.edu.tw', 'g.nccu.edu.t': 'g.nccu.edu.tw', 'gnccu.edu.tw': 'g.nccu.edu.tw', 'g.nccu.edu.tww': 'g.nccu.edu.tw', 'g.nccu.eud.tw': 'g.nccu.edu.tw', 'g.nccu.ed.tw': 'g.nccu.edu.tw', 'g.nccu.tw': 'g.nccu.edu.tw', 'nccu.edu.com': 'nccu.edu.tw',
    'yahoo.con': 'yahoo.com', 'yahoo.com.tww': 'yahoo.com.tw', 'yaho.com.tw': 'yahoo.com.tw', 'yahoo.com.t': 'yahoo.com.tw', 'hotmail.con': 'hotmail.com', 'hotmial.com': 'hotmail.com', 'outlook.con': 'outlook.com', 'icloud.con': 'icloud.com', 'iclould.com': 'icloud.com' };
  const deadDomains = new Set(), okDomains = new Set(MAIL_DOMAINS);
  function editDist(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i].concat(Array(b.length).fill(0)));
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[a.length][b.length];
  }
  GS.cleanEmail = (raw) => String(raw || '').normalize('NFKC').replace(/\s+/g, '').replace(/[。．]/g, '.');
  // 回傳 {block, warn, msg, fix}；block 代表一定要改才能送出
  GS.emailCheck = (raw) => {
    const v = GS.cleanEmail(raw);
    if (!v) return {};
    const at = v.lastIndexOf('@');
    if (at < 1 || v.indexOf('@') !== at) return { block: true, msg: 'Email 要有一個 @，例如 學號@g.nccu.edu.tw' };
    const local = v.slice(0, at), dom = v.slice(at + 1).toLowerCase();
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(dom)) return { block: true, msg: 'Email 的 @ 後面好像不完整，再看一次' };
    if (MAIL_BAD[dom]) return { block: true, fix: `${local}@${MAIL_BAD[dom]}`, msg: `@ 後面打錯了，應該是 ${MAIL_BAD[dom]}` };
    if (deadDomains.has(dom)) return { block: true, msg: `查不到「${dom}」這個信箱網域，寄不到信，請再檢查一次` };
    if (okDomains.has(dom)) {
      if (/nccu\.edu\.tw$/.test(dom) && /^\d+$/.test(local) && local.length !== 9) return { warn: true, msg: `政大學號是 9 碼，這裡是 ${local.length} 碼，再看一次？` };
      return { ok: true };
    }
    let best = '', bd = 9;
    MAIL_DOMAINS.forEach((d) => { const x = editDist(dom, d); if (x < bd) { bd = x; best = d; } });
    if (best && bd <= (best.length > 9 ? 2 : 1)) return { warn: true, fix: `${local}@${best}`, msg: `是不是 ${best}？` };
    return { ok: true, unknown: dom };
  };
  // 問公開 DNS：這個網域有沒有收信的設定（MX），沒有的話再看有沒有網站（A）；連不上就不擋
  GS.domainLive = async (dom) => {
    if (okDomains.has(dom)) return true;
    if (deadDomains.has(dom)) return false;
    const q = async (type) => {
      const ac = new AbortController(); const t = setTimeout(() => ac.abort(), 2500);
      try { const r = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(dom)}&type=${type}`, { headers: { accept: 'application/dns-json' }, signal: ac.signal }); return r.ok ? await r.json() : null; } finally { clearTimeout(t); }
    };
    try {
      const mx = await q('MX');
      if (!mx) return true;
      if (mx.Status === 3) { deadDomains.add(dom); return false; }
      if ((mx.Answer || []).some((a) => a.type === 15)) { okDomains.add(dom); return true; }
      const a = await q('A');
      if (a && a.Status === 0 && (a.Answer || []).length) { okDomains.add(dom); return true; }
      if (a) { deadDomains.add(dom); return false; }
      return true;
    } catch (x) { return true; }
  };
  // 把檢查接到一個 Email 欄位：打完（離開欄位）就提示，有建議的寫法可以按一下改好
  GS.watchEmail = (inp, tip, onFix) => {
    if (!inp || !tip) return;
    const show = (c) => {
      if (!c || (!c.msg)) { tip.hidden = true; tip.textContent = ''; tip.classList.remove('tip-warn'); return; }
      tip.hidden = false; tip.classList.add('tip-warn'); tip.classList.toggle('tip-bad', !!c.block);
      tip.innerHTML = GS.esc(c.msg) + (c.fix ? ` <button type="button" class="linkbtn small" data-fix>改成 ${GS.esc(c.fix)}</button>` : '');
      const b = tip.querySelector('[data-fix]');
      if (b) b.addEventListener('click', () => { inp.value = c.fix; if (onFix) onFix(c.fix); run(); inp.focus(); });
    };
    const run = async () => {
      const c = GS.emailCheck(inp.value);
      show(c.ok ? null : c);
      if (c.unknown) {
        const live = await GS.domainLive(c.unknown);
        if (!live && GS.cleanEmail(inp.value).toLowerCase().endsWith('@' + c.unknown)) show(GS.emailCheck(inp.value));
      }
    };
    inp._emailRun = run;
    inp.addEventListener('blur', run);
    inp.addEventListener('input', () => { if (!tip.hidden) run(); });
    if (inp.value) run();
  };

  // ---------- Google Analytics（後台填了評估 ID 才載入）----------
  // 只送頁面路徑（不含 # 後面的訂單連結和 ? 參數），不送姓名、手機、Email、訂單編號；關掉廣告相關功能。
  GS.ga = (id) => {
    if (GS._ga || !/^G-[A-Z0-9]{4,15}$/.test(id || '') || (GS.api && GS.api.isTest)) return;
    GS._ga = id;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', id, {
      page_location: location.origin + location.pathname, page_referrer: (document.referrer || '').split(/[?#]/)[0],
      allow_google_signals: false, allow_ad_personalization_signals: false,
    });
    const sc = document.createElement('script'); sc.async = true; sc.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(id);
    document.head.appendChild(sc);
  };
  GS.track = (name, params) => { if (GS._ga && window.gtag) window.gtag('event', name, params || {}); };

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
    if (ct.ga4_id) GS.ga(ct.ga4_id);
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

  // ---------- 預購須知 ----------
  // 12/8 會長：頁面上不用寫得那麼全面，和同類預購頁（授權紀念品店、College Collection 的退換貨說明）差不多完整就好。
  // 〈06 預購法律文字草稿〉是完整的法律整理，改這裡的文字時拿來對照，不要違規；頁面只放精簡版。
  // 賣方資料（代表人、地址、電話、Email、IG）在頁尾，這裡不重複。
  GS.terms = (cat) => {
    const s = C.seller, pd = C.pending, e = GS.esc;
    const open = cat && cat.preorder_open_at ? GS.dt(cat.preorder_open_at) : null;
    const close = cat && cat.preorder_close_at ? GS.dt(cat.preorder_close_at) : null;
    const prov = cat && cat.provisional && cat.provisional.includes('preorder_close_at') ? '（暫定）' : '';
    const maxq = cat ? cat.max_qty_per_order : null;
    const mem = !cat || cat.member_price_enabled !== false; // 後台關掉會費優惠價時，須知不提會費優惠價
    const gen = GS.money(cat ? cat.price_general : 390), fee = GS.money(cat ? cat.shipping_fee : 75);
    const thr = cat ? cat.threshold : 300, hold = cat ? cat.transfer_hold_days : 3;
    return `
<section class="terms-sec" id="t-price"><h3>價格和付款</h3>
<ul>
<li>${GS.pn('general')} ${gen}；7-11 寄送每筆加運費 ${fee}。${maxq ? `一筆最多 ${maxq} 條。` : ''}</li>
${mem ? `<li>會費優惠價 ${GS.money(cat ? cat.price_member : 340)}：有繳會費的同學每人 1 條，學號和姓名要對得上會費名單；到辦公室領或寄送都可以。</li>` : ''}
<li>送出後 ${hold} 天內轉帳到學生會郵局帳戶，或選一個時段到辦公室付現金。請用銀行或郵局帳戶轉帳，不要用街口、LINE Pay。期限內沒付款，訂單會取消。</li>
</ul></section>

<section class="terms-sec" id="t-group"><h3>成團和交貨</h3>
<ul>
<li>預購${open && close ? ` ${open} 到 ${close}${prov}` : '時間確定後公布'}。截止時已付款滿 ${thr} 條才製作；沒滿就全額退款（含運費）。</li>
<li>辦公室領取${e(GS.Info ? GS.Info.pickupText(cat) : '時間確定後公布')}；7-11 寄送${e(GS.Info ? GS.Info.shipText(cat) : '貨到後依序寄出')}。廠商延後交貨會寄信通知${pd.latestDelivery ? `；到 ${e(pd.latestDelivery)} 還沒交貨，可以取消、全額退款` : ''}。</li>
</ul></section>

<section class="terms-sec" id="t-return"><h3>取消和退貨</h3>
<ul>
<li>預購截止前可以取消，已付款的全額退款。截止、向廠商下單後就不能取消。</li>
<li>收到後 7 天內可以退貨，不用說明理由，請保持完整、沒有弄髒；寄回的運費由學生會付，收到退貨後 15 天內退款。</li>
<li>有瑕疵或和說明不符，請盡快告訴我們，換新或退款。</li>
<li>頁面上的圖是示意圖，顏色和光澤以實物為準。</li>
<li>有問題請私訊 IG ${e(s.instagram)} 或寄信到 <a href="mailto:${e(s.email)}">${e(s.email)}</a>。</li>
</ul></section>`;
  };

  // 預購須知拆成一節一節，收合時先看到一句重點
  const TSUM = {
    't-price': '轉帳或到辦公室付現金，期限內沒付款會取消',
    't-group': '滿 300 條才製作，沒滿全額退款',
    't-return': '截止前可以取消；收到後 7 天內可以退貨',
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

  // ---------- 個資告知（個資法第 8 條的項目，寫精簡版）----------
  GS.privacy = () => {
    const s = C.seller, e = GS.esc, days = C.pending.retentionDays;
    return `
<ul>
<li>用途：處理這次預購的訂單、會費優惠價確認、對帳、領取（可以掃學生證找訂單）和寄送、退款，以及這筆訂單的通知。</li>
<li>資料：姓名、手機、Email、轉帳末五碼；選填的訂購人學號、繳會費同學學號和姓名（只存無法還原的雜湊值）；寄送時的收件人和門市。</li>
<li>保存：全部交貨和退款處理完${days ? ` ${e(days)} 天後` : '後'}刪除。資料放在 Supabase、Gmail 和 Cloudflare 的雲端服務，只有負責的幹部看得到；寄送資料會給 7-11 寄件，不會給廠商或其他人。</li>
<li>你可以私訊 IG ${e(s.instagram)} 或寄信到 ${e(s.email)}，查詢、更正或刪除你的資料。必填的資料不填就沒辦法下單。</li>
</ul>${C.content && C.content.ga4_id ? '<p>網站用 Google Analytics 統計瀏覽人數，不會傳送你的姓名、手機、Email 或訂單編號。</p>' : ''}${C.content && C.content.privacy_extra ? GS.nl2p(C.content.privacy_extra) : ''}`;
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

  // 測試環境標記：頁面最上方一條細列（不蓋住任何按鈕），可以重播開場、清空測試資料
  // 12/7 會長選定 A 版，B、C 版不再放切換（檔案留在 site2 當紀錄，不放上正式網址）
  GS.testPill = (current) => {
    GS._ver = current;
    if (!GS.api || !GS.api.isTest) return;
    const w = document.createElement('div');
    w.className = 'teststrip';
    w.innerHTML = `<div class="in"><span class="dot" aria-hidden="true"></span><b>測試環境</b><span class="why">訂單只存在這台裝置，不會收錢</span>
<details class="more"><summary>說明</summary><div class="pop">
<p>收款帳號是假的。假的繳會費同學：學號 <b>114ZU0001</b>、姓名 <b>王小明</b>（另有 113201002 陳大文）。訂單頁可以按「模擬付款」看付款後的畫面。</p>
<div class="acts"><a class="linkbtn" href="admin/index.html" style="display:inline-flex;align-items:center">開後台</a><button type="button" class="linkbtn" id="gs-replay">重播開場動畫</button><button type="button" class="linkbtn" id="gs-reset">清空測試訂單</button></div></div></details></div>`;
    document.body.prepend(w);
    GS.topPad();
    w.querySelector('#gs-replay').addEventListener('click', () => { if (GS.Intro) GS.Intro.forget(); location.reload(); });
    w.querySelector('#gs-reset').addEventListener('click', async () => {
      if (!(await GS.ask('清空這台裝置上的所有測試訂單？', '清空'))) return;
      await GS.api.resetTest();
      try { localStorage.removeItem('gs_tokens'); localStorage.removeItem('gs_draft_v3'); } catch (e) { /* 無法存取 */ }
      location.reload();
    });
  };

  // 正式網址的試營運：資料庫測試模式開著時，頁面最上方標示（訂單是測試訂單，試完會清掉）
  GS.trialStrip = () => {
    if (GS.$('.teststrip')) return;
    const w = document.createElement('div');
    w.className = 'teststrip';
    w.innerHTML = `<div class="in"><span class="dot" aria-hidden="true"></span><b>試營運</b><span class="why">現在的訂單都是測試訂單，不會真的收錢，試完會清掉</span>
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

  // ---------- 加到主畫面（12/8 22:11 會長：前台、後台、掃描器都要可以裝成 web app） ----------
  // Android／電腦版 Chrome 用瀏覽器的安裝視窗；iPhone 沒有安裝視窗，說明怎麼用 Safari 加；App 內建瀏覽器請他先換瀏覽器
  let installEvt = null;
  addEventListener('beforeinstallprompt', (ev) => { ev.preventDefault(); installEvt = ev; });
  GS.standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  GS.install = async () => {
    const ua = navigator.userAgent || '';
    if (installEvt) { installEvt.prompt(); try { await installEvt.userChoice; } catch (e) { /* 取消 */ } installEvt = null; return; }
    if (/Instagram|FBAN|FBAV|Line\//i.test(ua)) { GS.say('App 內建的瀏覽器不能加到主畫面。請點右上角「⋯」選「用瀏覽器開啟」，再從瀏覽器加。'); return; }
    if (/iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
      GS.say('用 Safari 打開這一頁，點下方的「分享」，往下滑點「加入主畫面」，再按「新增」。之後從主畫面的「畢業領巾」打開就好。'); return;
    }
    GS.say('在瀏覽器的選單（右上角「⋮」）選「安裝應用程式」或「加到主畫面」。');
  };
  // 頁尾的「加到手機主畫面」（已經從主畫面打開就不顯示）
  GS.installLink = (el) => {
    if (!el || GS.standalone()) return;
    const p = document.createElement('p');
    p.innerHTML = '<button type="button" class="linkbtn">加到手機主畫面</button>，之後一鍵打開預購頁和你的訂單。';
    p.querySelector('button').addEventListener('click', GS.install);
    (el.querySelector('.in') || el).appendChild(p);
  };
  GS.registerSW = () => { if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js', { scope: './' }).catch(() => {}); };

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
