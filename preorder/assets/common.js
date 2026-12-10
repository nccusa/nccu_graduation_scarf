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
  // 價格的叫法（config.js 的 texts.general、texts.member，後台可以改）
  GS.pn = (k) => { const t = (C && C.texts) || {}; return (k === 'general' ? t.general : t.member) || (k === 'general' ? '一般價' : '會費優惠價'); };
  // 價格區和表單的文字（config.js 的 texts；後台「頁面內容」可以改）：{優惠價}、{會費優惠價}、{優惠價金額}、{會費優惠價金額}、{運費} 換成實際的叫法和金額
  GS.tx = (k, cat) => {
    const t = (C && C.texts) || {}, c = cat || GS._cat || {};
    const v = t[k] == null || String(t[k]).trim() === '無' ? '' : String(t[k]);
    // 12/9 390 的預設叫法改成「預購價」：{預購價}、{預購價金額} 和舊的 {優惠價}、{優惠價金額} 一樣
    const gp = GS.money(c.price_general != null ? c.price_general : 390);
    return v.replace(/\{(優惠價|預購價|會費優惠價|優惠價金額|預購價金額|會費優惠價金額|運費)\}/g, (_, x) => ({
      優惠價: GS.pn('general'), 預購價: GS.pn('general'), 會費優惠價: GS.pn('member'),
      優惠價金額: gp, 預購價金額: gp, 會費優惠價金額: GS.money(c.price_member != null ? c.price_member : 340),
      運費: GS.money(c.shipping_fee != null ? c.shipping_fee : 75) })[x]);
  };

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
  // ---------- 學號、手機（12/9 會長：學號、Email、手機都要即時檢查，不然信寄不出去、學生證掃不到、電話打不通）----------
  // 目前的學年度（8 月起算新學年）；學號前 3 碼是入學學年度
  GS.rocYear = (d = new Date()) => d.getFullYear() - 1911 - (d.getMonth() < 7 ? 1 : 0);
  const SID_RE = /^\d{3}[0-9A-Z]{6}$/;   // 9 碼；少數學程第 4、5 碼是英文字母（例如 114ZU0001）
  GS.normSid = (raw) => String(raw || '').normalize('NFKC').replace(/\s+/g, '').toUpperCase();
  // 回傳 {} 空白、{ok}、{block,msg}、{warn,msg}；short 代表還沒打完（打字時先不提示）、now 代表打字時就要提示
  GS.sidCheck = (raw) => {
    const v = GS.normSid(raw);
    if (!v) return {};
    if (/[^0-9A-Z]/.test(v)) return { block: true, now: true, msg: '學號只有數字和英文字母，不要加符號' };
    if (!/^\d{0,3}$/.test(v.slice(0, 3))) return { block: true, now: true, msg: '學號前 3 碼是入學學年度，都是數字，例如 112' };
    if (v.length < 9) return { block: true, short: true, msg: `政大學號是 9 碼，這裡是 ${v.length} 碼，少了 ${9 - v.length} 碼` };
    if (v.length > 9) return { block: true, now: true, msg: `政大學號是 9 碼，這裡是 ${v.length} 碼，多了 ${v.length - 9} 碼` };
    const y = +v.slice(0, 3), m = new Date().getMonth(), max = GS.rocYear() + (m === 5 || m === 6 ? 1 : 0);
    if (y > max) return { block: true, now: true, msg: `學號前 3 碼是入學學年度，${v.slice(0, 3)} 學年度還沒到，再對照學生證看一次` };
    if (y < 100) return { warn: true, msg: `學號前 3 碼是入學學年度，「${v.slice(0, 3)}」看起來不太對，再對照學生證看一次？` };
    return { ok: true, v };
  };
  GS.normPhone = (raw) => {
    let v = String(raw || '').normalize('NFKC').replace(/[\s\-–—‐().]/g, '');
    if (/^\+?886/.test(v)) v = '0' + v.replace(/^\+?886/, '').replace(/^0/, '');   // +886 912… → 0912…
    return v;
  };
  const FAKE_PHONE = ['0912345678', '0987654321', '0923456789', '0912341234', '0912312312', '0911222333'];
  GS.phoneCheck = (raw) => {
    const v = GS.normPhone(raw);
    if (!v) return {};
    if (/\D/.test(v)) return { block: true, now: true, msg: '手機只要填數字，例如 0912345678' };
    if (/^0[2-8]/.test(v)) return { block: true, now: true, msg: '這裡要填手機（09 開頭），不是市話。領取或寄送有狀況時要能打給你' };
    if (v !== '0' && !/^09/.test(v)) return { block: true, now: true, msg: '手機是 09 開頭的 10 碼數字，例如 0912345678' };
    if (v.length < 10) return { block: true, short: true, msg: `手機是 10 碼，這裡是 ${v.length} 碼，少了 ${10 - v.length} 碼` };
    if (v.length > 10) return { block: true, now: true, msg: `手機是 10 碼，這裡是 ${v.length} 碼，多了 ${v.length - 10} 碼` };
    if (/^09(\d)\1{7}$/.test(v) || FAKE_PHONE.includes(v)) return { warn: true, msg: '這看起來像範例號碼。請填你自己的手機，領取或寄送有狀況時會打這支' };
    return { ok: true, v };
  };
  // 固定位數的數字（帳號後五碼、7-11 店號）
  GS.digitsCheck = (n, what) => (raw) => {
    const v = String(raw || '').normalize('NFKC').replace(/\s+/g, '');
    if (!v) return {};
    if (/\D/.test(v)) return { block: true, now: true, msg: `${what}只有數字` };
    if (v.length < n) return { block: true, short: true, msg: `${what}是 ${n} 個數字，這裡是 ${v.length} 個，少了 ${n - v.length} 個` };
    if (v.length > n) return { block: true, now: true, msg: `${what}是 ${n} 個數字，這裡是 ${v.length} 個，多了 ${v.length - n} 個` };
    return { ok: true, v };
  };
  GS.phoneShow = (raw) => { const v = GS.normPhone(raw); return /^09\d{8}$/.test(v) ? `${v.slice(0, 4)} ${v.slice(4, 7)} ${v.slice(7)}` : String(raw || ''); };

  // 回傳 {block, warn, msg, fix}；block 代表一定要改才能送出，warn 要改掉或按「沒錯，就是這個」
  // ctx.sid：同一張表單填的學號（已經檢查過格式），拿來比對學校信箱
  // 露天電影院 11/27–11/29 退信 21 封：gmail.con、gamil.com、nccu.g.edu.tw、g.ncc.edu.tw、g.nccu.wdu.tw、m2.nccu.edu.tw、g.nccu.tc.edu.tw、
  // 學號@gmail.com、學校信箱帳號不是學號或少打一碼、Email 裡的學號和填的學號不一樣、學號本身打錯（學校信箱也跟著錯）
  const SCHOOL = ['g.nccu.edu.tw', 'nccu.edu.tw'];
  GS.emailCheck = (raw, ctx) => {
    const v = GS.cleanEmail(raw);
    if (!v) return {};
    const sid = ctx && ctx.sid && SID_RE.test(ctx.sid) ? ctx.sid : '';
    const at = v.lastIndexOf('@');
    if (at < 0) return { block: true, short: true, msg: 'Email 要有一個 @，例如 學號@g.nccu.edu.tw' };
    if (at < 1 || v.indexOf('@') !== at) return { block: true, now: at > 0, msg: 'Email 只能有一個 @，例如 學號@g.nccu.edu.tw' };
    if (/[^\x21-\x7e]/.test(v)) return { block: true, now: true, msg: 'Email 裡有中文或全形字，請用英文輸入法再打一次' };
    const local = v.slice(0, at), dom = v.slice(at + 1).toLowerCase(), L = local.toUpperCase();
    if (!/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(dom)) return { block: true, short: true, msg: 'Email 的 @ 後面好像不完整，再看一次' };
    const sidLike = SID_RE.test(L), school = SCHOOL.includes(dom);
    if (MAIL_BAD[dom]) { const d = MAIL_BAD[dom]; return { block: true, fix: `${d === 'g.nccu.edu.tw' && sid && !sidLike ? sid.toLowerCase() : local}@${d}`, msg: `@ 後面打錯了，應該是 ${d}` }; }
    // 學校信箱：帳號就是 9 碼學號
    if (dom === 'g.nccu.edu.tw' || (dom === 'nccu.edu.tw' && /^\d+$/.test(local))) {
      if (!sidLike) {
        const why = /^\d+$/.test(local) ? `學校信箱的帳號是 9 碼學號，這裡是 ${local.length} 碼` : '學校信箱（g.nccu.edu.tw）的帳號就是學號';
        return sid ? { warn: true, fix: `${sid.toLowerCase()}@${dom}`, msg: why } : { warn: true, msg: why + '，再看一次？' };
      }
      const yc = GS.sidCheck(L);
      if (yc.block || yc.warn) return { warn: true, fix: sid ? `${sid.toLowerCase()}@${dom}` : '', msg: `Email 裡的學號：${yc.msg}` };
      if (sid && L !== sid) return { warn: true, fix: `${sid.toLowerCase()}@${dom}`, fixLabel: 'Email 改成和學號一樣', alt: { sid: L, label: `學號改成 ${L}` }, msg: `Email 裡的學號（${L}）和上面填的學號（${sid}）不一樣，哪一個才對？` };
      return { ok: true };
    }
    // 學號當帳號的是學校信箱；學號@gmail.com 這種通常不存在
    if (sidLike && !school && !GS.sidCheck(L).block) return { warn: true, fix: `${local}@g.nccu.edu.tw`, msg: `用學號當帳號的通常是學校信箱，@ 後面是 g.nccu.edu.tw。${dom} 這個信箱真的是你的嗎？` };
    if (/ncc/.test(dom) && !school) return { warn: true, fix: `${sid ? sid.toLowerCase() : local}@g.nccu.edu.tw`, msg: '政大學校信箱的 @ 後面是 g.nccu.edu.tw' };
    if (deadDomains.has(dom)) return { block: true, msg: `查不到「${dom}」這個信箱網域，寄不到信，請再檢查一次` };
    if (okDomains.has(dom)) return { ok: true };
    let best = '', bd = 9;
    MAIL_DOMAINS.forEach((d) => { const x = editDist(dom, d); if (x < bd) { bd = x; best = d; } });
    if (best && bd <= (best.length > 9 ? 2 : 1)) return { warn: true, fix: `${local}@${best}`, msg: `@ 後面是不是 ${best}？` };
    const t = /\.(con|cpm|cim|cmo|vom|xom|comm|cm|om)$/.exec(dom);
    if (t) return { warn: true, fix: `${local}@${dom.slice(0, -t[0].length)}.com`, msg: 'Email 的結尾好像打錯了，應該是 .com？' };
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
  // ---------- 欄位即時檢查（12/9）----------
  // 離開欄位就檢查；已經標出問題的欄位邊打邊更新；明顯打錯（太長、有不該有的字）打字時就提示；填對了欄位右邊出現勾勾
  // check(v) 回傳上面那種結果；warn 要按「沒錯，就是這個」或改掉才算過
  // opts：tip（自己指定提示的元素）、norm（比對用的寫法）、format（離開欄位時整理成的寫法）、onChange(v)（程式改了欄位的值）、onAlt(alt)
  GS.live = (inp, check, opts = {}) => {
    if (!inp) return null;
    if (inp._live) return inp._live;
    const box = inp.closest('.field') || inp.parentElement;
    let tip = opts.tip || box.querySelector('.ftip');
    if (!tip) { tip = document.createElement('span'); tip.hidden = true; inp.insertAdjacentElement('afterend', tip); }
    tip.classList.add('ftip'); tip.id = tip.id || inp.id + '-tip'; tip.setAttribute('aria-live', 'polite');
    const desc = (inp.getAttribute('aria-describedby') || '').split(' ').filter((x) => x && x !== tip.id);
    inp.setAttribute('aria-describedby', [tip.id].concat(desc).join(' '));
    const norm = opts.norm || ((v) => String(v || '').trim());
    let okv = null, seq = 0, cur = {};
    const state = () => { const v = norm(inp.value); const c = v ? check(v) : {}; return c.warn && !c.block && okv === v ? { ok: true, v, confirmed: true } : c; };
    const paint = (c) => {
      cur = c || {};
      const bad = !!(cur.block || cur.warn), v = norm(inp.value);
      box.classList.toggle('ok', !!cur.ok && !!v);
      box.classList.toggle('is-warn', !!cur.warn && !cur.block);
      if (bad) inp.setAttribute('aria-invalid', 'true'); else inp.removeAttribute('aria-invalid');
      if (!bad) { tip.hidden = true; tip.innerHTML = ''; return; }
      const btn = (k, t) => `<button type="button" class="linkbtn small" data-${k}>${GS.esc(t)}</button>`;
      const acts = (cur.fix ? btn('fix', cur.fixLabel || '改成 ' + cur.fix) : '') + (cur.alt ? btn('alt', cur.alt.label) : '') + (cur.warn && !cur.block ? btn('ok', '沒錯，就是這個') : '');
      const html = `<span>${GS.esc(cur.msg || '')}</span>${acts ? `<span class="ftip-act">${acts}</span>` : ''}`;
      tip.className = 'ftip ' + (cur.block ? 'bad' : 'warn');
      if (tip.innerHTML !== html) tip.innerHTML = html;   // 內容一樣就不重畫，不然按鈕會在按下去的瞬間被換掉
      tip.hidden = false;
    };
    const run = async (when) => {
      const my = ++seq, v = norm(inp.value), c = state();
      if (when === 'input' && tip.hidden && !c.ok && !(c.block && c.now)) { box.classList.remove('ok'); return; }
      if (when === 'blur' && !v) { if (tip.hidden || !cur.req) paint({}); return; }
      paint(c);
      if (c.unknown && GS.domainLive) {
        const live = await GS.domainLive(c.unknown);
        if (my === seq && !live && norm(inp.value) === v) paint(state());
      }
    };
    // 按提示裡的按鈕時，不要讓欄位先失去焦點（失去焦點會重新檢查、重畫提示，按鈕就按不到）
    tip.addEventListener('mousedown', (ev) => { if (ev.target.closest('button')) ev.preventDefault(); });
    tip.addEventListener('click', (ev) => {
      const b = ev.target.closest('button'); if (!b) return;
      if (b.hasAttribute('data-fix') && cur.fix) { inp.value = cur.fix; okv = null; if (opts.onChange) opts.onChange(cur.fix); run('fix'); inp.focus(); }
      else if (b.hasAttribute('data-alt') && cur.alt && opts.onAlt) { opts.onAlt(cur.alt); run('fix'); }
      else if (b.hasAttribute('data-ok')) { okv = norm(inp.value); run('fix'); }
    });
    inp.addEventListener('input', () => run('input'));
    inp.addEventListener('blur', () => {
      if (opts.format) { const f = opts.format(inp.value); if (f !== inp.value) { inp.value = f; if (opts.onChange) opts.onChange(f); } }
      run('blur');
    });
    const api = {
      run, state,
      // 送出前檢查：空白的話標「請填…」（required 有給的話）；有問題就標出來，回傳 true 代表要改
      bad(required) {
        const v = norm(inp.value);
        if (!v) { if (required) { paint({ block: true, req: true, msg: required }); return true; } paint({}); return false; }
        const c = state(); paint(c); return !!(c.block || c.warn);
      },
      clear() { okv = null; paint({}); },
    };
    inp._live = api;
    if (norm(inp.value)) run('blur');
    return api;
  };
  // 舊的寫法（我的訂單頁改 Email 用）
  GS.watchEmail = (inp, tip, onFix, opts = {}) => GS.live(inp, (v) => GS.emailCheck(v, opts.ctx ? opts.ctx() : null), Object.assign({ tip, norm: GS.cleanEmail, format: GS.cleanEmail, onChange: onFix }, opts));
  GS.livePhone = (inp, onChange) => GS.live(inp, GS.phoneCheck, { norm: GS.normPhone, format: (v) => { const n = GS.normPhone(v); return /^09\d{8}$/.test(n) ? n : v; }, onChange });
  GS.liveSid = (inp, onChange) => GS.live(inp, GS.sidCheck, { norm: GS.normSid, format: (v) => GS.normSid(v), onChange });

  // ---------- 從哪個連結進來（v8，12/8 23:45 會長：「把來源標記跟著訂單一起存進資料庫」）----------
  // 有 UTM 標記（utm_source／utm_medium／utm_campaign）就記標記；沒有標記但從別的網站點進來，記那個網站的網域。
  // 記在這台裝置 30 天，以最後一次「有來源」的進站為準（直接打開、站內換頁不會蓋掉）；下單時跟著訂單送出。只留小寫英數和 . _ -
  GS.ref = (() => {
    if (/\/admin\//.test(location.pathname)) return null;
    const K = 'gs_ref', DAYS = 30;
    const clean = (v) => String(v || '').normalize('NFKC').trim().toLowerCase().replace(/[^a-z0-9._-]+/g, '_').slice(0, 40).replace(/^_+|_+$/g, '');
    let cur = null;
    try {
      const q = new URLSearchParams(location.search), s = clean(q.get('utm_source'));
      if (s) cur = { source: s, medium: clean(q.get('utm_medium')), campaign: clean(q.get('utm_campaign')) };
      else {
        const r = document.referrer ? new URL(document.referrer) : null;
        const base = location.pathname.replace(/[^/]*$/, '');               // 這個網站的資料夾（…/preorder/）
        if (r && /^https?:$/.test(r.protocol)) {
          if (r.host !== location.host) cur = { site: clean(r.hostname.replace(/^www\./, '')) };
          else if (!r.pathname.startsWith(base)) cur = { site: /\/preorder\/$/.test(base) && r.pathname.startsWith(base.replace(/preorder\/$/, '')) ? 'scarf-lab' : clean(r.hostname) };
        }
        if (!cur && q.get('fbclid')) cur = { site: 'meta' };                // FB／IG／Threads 的連結會自己加 fbclid，但不一定帶來源網站
      }
    } catch (x) { cur = null; }
    if (cur) Object.keys(cur).forEach((k) => { if (!cur[k]) delete cur[k]; });
    let st = null; try { st = window.localStorage; } catch (x) { st = null; }
    if (cur && Object.keys(cur).length) { try { st.setItem(K, JSON.stringify({ ...cur, t: Date.now() })); } catch (x) { /* 無痕模式 */ } return cur; }
    try {
      const v = JSON.parse(st.getItem(K) || 'null');
      if (v && Date.now() - v.t < DAYS * 864e5) { delete v.t; return v; }
    } catch (x) { /* 沒有或壞掉 */ }
    return null;
  })();

  // ---------- Google Analytics（後台填了 Google 代碼 ID 才載入）----------
  // 12/8 23:45 會長另開一組 GA：Google 現在給的安裝碼是 GTM- 開頭的 Google 代碼（gtm.js）；舊的 G- 評估 ID（gtag.js）也支援。
  // 只送頁面網址：# 後面（訂單連結）本來就不送，? 後面只留 utm_ 來源標記；不送姓名、手機、Email、訂單編號；關掉廣告相關功能。
  // 後台和掃描器不載入；測試環境不載入。GA 載入前的事件先排隊，載好再送；確定沒有 GA 就丟掉。
  const GAQ = []; let gaOff = false;
  const pageLoc = () => {
    const keep = new URLSearchParams();
    try { new URLSearchParams(location.search).forEach((v, k) => { if (/^utm_[a-z]+$/.test(k)) keep.append(k, v); }); } catch (x) { /* 沒有參數 */ }
    const q = keep.toString();
    return location.origin + location.pathname + (q ? '?' + q : '');
  };
  GS.gaOff = () => { if (!GS._ga) { gaOff = true; GAQ.length = 0; } };
  GS.ga = (raw) => {
    const id = String(raw || '').trim().toUpperCase();
    if (GS._ga || /\/admin\//.test(location.pathname)) return;
    if (!/^(G|GT|GTM)-[A-Z0-9]{4,15}$/.test(id) || (GS.api && GS.api.isTest)) { GS.gaOff(); return; }
    GS._ga = id; GS._gaReady = false; gaOff = false;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    const cfg = { page_location: pageLoc(), page_referrer: (document.referrer || '').split(/[?#]/)[0], allow_google_signals: false, allow_ad_personalization_signals: false };
    window.gtag('js', new Date());
    let src;
    if (id.startsWith('G-')) { window.gtag('config', id, cfg); src = 'https://www.googletagmanager.com/gtag/js?id='; }
    else { window.gtag('set', cfg); src = 'https://www.googletagmanager.com/gtm.js?id='; }
    // 網址上 utm_ 以外的參數（例如 FB 自己加的 fbclid）先從網址列拿掉：新式 Google 代碼自動送的第一筆瀏覽紀錄用的是網址列（12/9 實測）
    try { const clean = pageLoc() + location.hash; if (clean !== location.href) history.replaceState(history.state, '', clean); } catch (x) { /* 舊瀏覽器 */ }
    const sc = document.createElement('script'); sc.async = true; sc.src = src + encodeURIComponent(id);
    sc.onload = () => setTimeout(() => { GS._gaReady = true; GAQ.splice(0).forEach(([n, p]) => window.gtag('event', n, p)); }, 0);
    document.head.appendChild(sc);
  };
  // 事件名稱和參數只放固定的代號、數字（不放同學填的任何內容）
  GS.track = (name, params) => {
    const p = params || {};
    if (GS._ga && GS._gaReady && window.gtag) window.gtag('event', name, p);
    else if (!gaOff && GAQ.length < 60) GAQ.push([name, p]);
  };
  // 常見問題、預購須知展開了哪一題（題目是頁面上固定的文字）
  document.addEventListener('toggle', (ev) => {
    const d = ev.target;
    if (!(d && d.matches && d.matches('details.acc') && d.open)) return;
    const q = d.querySelector('summary .q');
    GS.track('faq_open', { question: ((q && q.textContent) || d.id || '').trim().slice(0, 80) });
  }, true);

  GS.applyContent = (cat) => {
    const ct = (cat && cat.content) || {};
    C.content = ct;
    if (cat) GS._cat = cat;
    ['product', 'seller', 'pending', 'survey', 'texts'].forEach((k) => { if (ct[k] && typeof ct[k] === 'object') Object.assign(C[k], ct[k]); });
    // 後台改過的價格叫法、價格區文字，馬上換到頁面上（data-pn：價格的叫法；data-tx：價格區和表單的文字）
    GS.$$('[data-pn]').forEach((x) => { x.textContent = GS.pn(x.dataset.pn); });
    GS.$$('[data-tx]').forEach((x) => { x.textContent = GS.tx(x.dataset.tx); });
    const im = ct.images || {};
    GS.$$('img[data-img]').forEach((el) => { const u = im[el.dataset.img]; if (u && el.getAttribute('src') !== u) { el.src = u; el.removeAttribute('srcset'); } });
    GS.$$('[data-img-src]').forEach((el) => { const u = im[el.dataset.imgSrc]; if (u) el.dataset.src = u; });
    if (ct.title) GS.$$('[data-c="title"]').forEach((el) => { el.textContent = ct.title; });
    if (cat && cat.test_mode && GS.api && !GS.api.isTest) GS.trialStrip();
    GS.notice(ct.announcement);
    if (ct.ga4_id) GS.ga(ct.ga4_id); else GS.gaOff();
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
    // 12/9 會長：之後可能不開放付現金 → 付款那句照後台「開賣設定 → 領取和付款方式」的開關寫
    const tr = !cat || cat.transfer_enabled !== false, cash = !cat || cat.cash_enabled !== false;
    const noApp = '請用銀行或郵局帳戶轉帳，不要用街口、LINE Pay。';
    const payLine = tr && cash ? `送出後 ${hold} 天內轉帳到學生會郵局帳戶，或選一個時段到辦公室付現金。${noApp}期限內沒付款，訂單會取消。`
      : tr ? `送出後 ${hold} 天內轉帳到學生會郵局帳戶。${noApp}期限內沒付款，訂單會取消。`
      : '送出時選一個時段，到辦公室付現金。預購截止前沒付款，訂單會取消。';
    return `
<section class="terms-sec" id="t-price"><h3>價格和付款</h3>
<ul>
<li>${GS.pn('general')} ${gen}；7-11 寄送每筆加運費 ${fee}。${maxq ? `一筆最多 ${maxq} 條。` : ''}</li>
${mem ? `<li>${e(GS.pn('member'))} ${GS.money(cat ? cat.price_member : 340)}：有繳會費的同學每人 1 條，學號和姓名要對得上會費名單；到辦公室領或寄送都可以。</li>` : ''}
<li>${payLine}</li>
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
      if (cat && sec.id === 't-price') sum = cat.cash_enabled === false ? '轉帳付款，期限內沒付款會取消' : cat.transfer_enabled === false ? '到辦公室付現金，截止前沒付款會取消' : TSUM['t-price'];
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
<li>資料：姓名、手機、Email、轉帳末五碼；選填的訂購人學號、繳會費同學學號和姓名（只存無法還原的雜湊值）；寄送時的收件人和門市；你是從哪個連結點進來的（例如 IG 或 LINE 的貼文，只用來統計宣傳效果）。</li>
<li>保存：全部交貨和退款處理完${days ? ` ${e(days)} 天後` : '後'}刪除。資料放在 Supabase、Gmail 和 Cloudflare 的雲端服務，只有負責的幹部看得到；寄送資料會給 7-11 寄件，不會給廠商或其他人。</li>
<li>你可以私訊 IG ${e(s.instagram)} 或寄信到 ${e(s.email)}，查詢、更正或刪除你的資料。必填的資料不填就沒辦法下單。</li>
</ul>${C.content && C.content.ga4_id ? '<p>網站用 Google Analytics 統計瀏覽人數和大家從哪裡點進來，不會傳送你的姓名、手機、Email 或訂單編號。</p>' : ''}${C.content && C.content.privacy_extra ? GS.nl2p(C.content.privacy_extra) : ''}`;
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

  // ---------- 加到主畫面（12/8 22:11 會長：前台、後台、掃描器都要可以裝成 web app）----------
  // 23:03 會長：前台頁面上不用放「加到手機主畫面」的連結；用瀏覽器自己的安裝或「加入主畫面」就好（manifest、圖示、Service Worker 都在）。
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
