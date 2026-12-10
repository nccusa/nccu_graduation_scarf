// 開場動畫：學生會自己的 Blender 模型（v40 落台動畫）放進攝影棚重新渲染（v48，2026-12-08：第一格就有領巾、全解析度）；
// 領巾從上方飄下來落到假人台上，鏡頭從背面繞到正面，再推近到軀幹。只有定案的款式：品牌藍底、白色刺繡、左邊英文圓形校徽、右邊直式書法校名。
// 畫面整面鋪滿（像照片當背景），不淡邊：寬畫面用橫幅那一套，手機和接近正方形的畫面用正中間裁出的直式那一套。
// 播法：'scroll' 跟著捲動播（12/8 21:07 會長：要隨著捲動、轉慢一點，不是播影片）。每次進站都可以捲，往回捲就倒回去；
//   一開始右邊有「往下滑」的提示；捲到快結束時同一個位置換成「重播」，按了回到開頭再捲一次。系統設定「減少動態」的人直接看到最後一格。
// 'play' 一進來自動播完整段（12/8 20:58 試過，會長說不要）；'auto' 蓋住頁面自動播一次（b、c 版）。
(function () {
  const GS = (window.GS = window.GS || {});
  // 記號跟著動畫版本走：換了新動畫，看過舊版的人會再看到一次
  const KEY = 'gs_intro_v48x', NF = 214;  // 12/9 換成 214 格（v48x：72 格版每兩格之間多算 2 格，Mac 算的）  // 12/8 換成 Mac 算的 v48 正式渲染：換新 KEY，看過舊版的人會再播一次
  // 一般網路直接載高解析度那套（電腦 hd/ 1920×1080、手機 m/hd/ 1100×1300）；省流量模式或很慢的網路才用小圖
  const HD = (() => { const c = navigator.connection; return !(c && (c.saveData || /(^|-)2g|3g/.test(c.effectiveType || ''))); })();
  const V = '?v=48x';  // 換圖時改這裡，避免手機用到舊的快取
  // 一進來先自動播一小段（領巾往下掉），之後才跟著捲動；捲動從這一格接著播
  const AUTO_P = 0.16, AUTO_MS = 1100;
  const SETS = { wide: { dir: 'intro/', hd: 'intro/hd/', w: 1920, h: 1080 }, tall: { dir: 'intro/m/', hd: 'intro/m/hd/', w: 1100, h: 1300 } };
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  // 瀏覽器不讓存資料時（部分無痕模式、內嵌頁面），改記在這個分頁裡；都不行就當作沒看過，照樣播
  const store = () => { for (const k of ['localStorage', 'sessionStorage']) { try { const s = window[k]; s.setItem('gs_t', '1'); s.removeItem('gs_t'); return s; } catch (e) { /* 換下一個 */ } } return null; };
  const seen = () => { const s = store(); return !!s && s.getItem(KEY) === '1'; };
  const markSeen = () => { const s = store(); if (s) s.setItem(KEY, '1'); };
  const forget = () => { for (const k of ['localStorage', 'sessionStorage']) { try { [KEY, 'gs_intro_v48f', 'gs_intro_v48', 'gs_intro_v47', 'gs_intro_v46', 'gs_intro_v45', 'gs_intro_v44', 'gs_intro_v1'].forEach((x) => window[k].removeItem(x)); } catch (e) { /* 無法存取 */ } } };
  function loadImg(src) { return new Promise((res) => { const im = new Image(); im.decoding = 'async'; im.onload = () => res(im); im.onerror = () => res(null); im.src = src; }); }
  // 寬於 5:4 用橫幅，否則用直式
  const pick = (w, h) => (w / Math.max(1, h) > 1.25 ? 'wide' : 'tall');

  // 每一格先下載成壓縮檔（blob，一格幾十 KB），只把播放位置附近的幾格解碼成點陣圖（createImageBitmap，在背景解碼，捲動時不卡）；
  // 離開附近的就釋放，格數再多記憶體也固定。12/8 22:21 會長：動畫要非常流暢 → 之後會換成更多格（NF），這裡先把播放做順。
  const BITMAP = typeof createImageBitmap === 'function';
  const AHEAD = 12, BEHIND = 6, KEEP = 20;
  const fname = (i) => 'f' + String(i).padStart(NF > 100 ? 3 : 2, '0') + '.webp';
  async function getBlob(u) { try { const r = await fetch(u); return r.ok ? await r.blob() : null; } catch (e) { return null; } }

  // 一個畫布：給它進度 0～1，畫出那一格（兩格之間淡入下一格）；畫面鋪滿外框（多出來的裁掉），對齊點 ay（0＝上、0.5＝中）
  function Film(box, base, opt) {
    const ay = (opt && opt.ay != null) ? opt.ay : 0.5;
    const cv = document.createElement('canvas');
    cv.setAttribute('aria-hidden', 'true');
    box.appendChild(cv);
    const cx = cv.getContext('2d');
    let set = null, blobs = [], bms = [], pend = [], got = [], upto = -1, still = null, last = 1, mode = 'still', gen = 0, job = Promise.resolve(), cur = 0;
    const drop = (b) => { if (b && b.close) b.close(); };
    function reset() { bms.forEach(drop); blobs = new Array(NF); bms = new Array(NF); pend = new Array(NF); got = new Array(NF); upto = -1; still = null; gen++; }
    function size() {
      const r = box.getBoundingClientRect();
      // 大畫面限制總像素，避免播放時卡頓
      const dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(4.2e6 / Math.max(1, r.width * r.height)));
      cv.width = Math.max(1, Math.round(r.width * dpr)); cv.height = Math.max(1, Math.round(r.height * dpr));
      const want = pick(r.width, r.height);
      if (want !== set) { set = want; reset(); job = mode === 'seq' ? fetchSeq() : fetchStill(); }
      draw(last);
    }
    if (window.ResizeObserver) new ResizeObserver(() => size()).observe(box);
    function decode(i) {
      if (bms[i] || pend[i] || !blobs[i]) return;
      const g = gen;
      pend[i] = (BITMAP ? createImageBitmap(blobs[i]) : loadImg(URL.createObjectURL(blobs[i]))).then((b) => {
        pend[i] = null;
        if (!b || g !== gen || (BITMAP && Math.abs(i - cur) > KEEP)) { drop(b); return; }
        bms[i] = b;
        if (i === cur || i === cur + 1) draw(last);
      }, () => { pend[i] = null; });
    }
    function around(i) {
      cur = i;
      for (let k = Math.max(0, i - BEHIND); k <= Math.min(NF - 1, i + AHEAD); k++) decode(k);
      if (BITMAP) for (let k = 0; k < NF; k++) if (bms[k] && (k < i - KEEP || k > i + KEEP)) { drop(bms[k]); bms[k] = null; }
    }
    function frameAt(i) { for (let d = 1; d < NF; d++) { if (bms[i - d]) return bms[i - d]; if (bms[i + d]) return bms[i + d]; } return still; }
    function put(img, alpha) {
      if (!img || !set) return;
      const S = SETS[set], W = cv.width, H = cv.height, k = Math.max(W / S.w, H / S.h), w = S.w * k, h = S.h * k;
      cx.globalAlpha = alpha == null ? 1 : alpha;
      cx.drawImage(img, (W - w) / 2, (H - h) * ay, w, h);
      cx.globalAlpha = 1;
    }
    function draw(p) {
      last = p;
      if (p >= 0.999 && still) { around(NF - 1); put(still); return { stage: 2, turn: p }; }  // 最後一格換成品質最好的正面
      const x = p * (NF - 1), i = Math.min(NF - 1, Math.floor(x)), f = x - i;
      around(i);
      const a = bms[i], b = bms[i + 1];
      if (a) { put(a); if (f > 0.01 && b) put(b, f); } else put(frameAt(i));
      return { stage: p < 0.55 ? 0 : p < 0.92 ? 1 : 2, turn: p };
    }
    const url = (name) => base + SETS[set].dir + name + V;
    const furl = (name) => base + (HD ? SETS[set].hd : SETS[set].dir) + name + V;
    const mark = (i) => { got[i] = true; while (upto + 1 < NF && got[upto + 1]) upto++; };
    async function fetchStill() { const g = gen; const im = await loadImg(url('front.webp')); if (g === gen) { still = im; draw(last); } }
    // 依序下載（播放是從頭往後，先載前面的）；某一格載不到就跳過，不卡住
    async function fetchSeq() {
      const g = gen;
      const st = loadImg(url('front.webp')).then((im) => { if (g === gen) { still = im; if (last >= 0.999) draw(last); } });
      const first = await getBlob(furl(fname(0)));
      if (g !== gen) return;
      blobs[0] = first; mark(0); around(Math.min(cur, NF - 1));
      // 格數多的時候（v48x 214 格）先載每 3 格一張（＝舊的 72 格，整段很快就能播），再補中間的格
      // 12/9 會長說一開始怪怪的：開頭自動播那段只有每 3 格一張，看起來一頓一頓 → 開頭 HEAD 格先全部連續載好
      const HEAD = Math.min(NF - 1, Math.ceil(NF * (AUTO_P + 0.08)));
      const rank = (i) => (i <= HEAD ? 0 : i % 3 === 0 ? 1 : 2);
      const order = NF > 100 ? [...Array(NF).keys()].filter((i) => i > 0).sort((a, b) => rank(a) - rank(b) || a - b) : [...Array(NF).keys()].slice(1);
      let n = 0;
      const worker = async () => { while (n < order.length && g === gen) { const i = order[n++]; const b = await getBlob(furl(fname(i))); if (g === gen) { blobs[i] = b; mark(i); if (i >= cur - BEHIND && i <= cur + AHEAD) decode(i); } } };
      await Promise.all([st, ...Array.from({ length: 6 }, worker)]);
    }
    return {
      cv, size, draw,
      ready() { return upto < 0 ? -1 : upto / (NF - 1); },  // 從頭連續載好到哪裡（0～1）
      still() { mode = 'still'; last = 1; if (!set) size(); else job = fetchStill(); return job; },
      load() { mode = 'seq'; last = 0; if (!set) size(); else job = fetchSeq(); return job; },
    };
  }

  GS.Intro = {
    seen, markSeen, forget, RM, Film,
    // 一進來自動播完整段；replay 是「重播」按鈕（播完才出現）
    play({ host, box, base, ay, duration, replay }) {
      const film = Film(box, base, { ay });
      host.classList.add('done');
      addEventListener('resize', () => film.size());
      const D = duration || 8000;
      const ease = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
      let raf = 0, seq = false;
      const run = () => {
        if (!seq) { seq = true; film.load(); }
        cancelAnimationFrame(raf);
        if (replay) replay.hidden = true;
        let t = 0, prev = 0;
        const tick = (now) => {
          const dt = prev ? Math.min(now - prev, 100) : 0; prev = now;
          // 網路慢的時候等下一格載好再往下播，不跳到還沒載好的格
          if (film.ready() >= ease(clamp((t + dt) / D, 0, 1)) - 1e-6) t += dt;
          film.draw(ease(clamp(t / D, 0, 1)));
          if (t < D) raf = requestAnimationFrame(tick);
          else { film.draw(1); markSeen(); if (replay) replay.hidden = false; }
        };
        raf = requestAnimationFrame(tick);
      };
      if (replay) replay.addEventListener('click', run);
      if (RM) { film.still().then(() => { if (replay) replay.hidden = false; }); return film; }
      seq = true;
      const loading = film.load();
      // 等開頭幾格載好再開始（最多等 1.2 秒，之後邊播邊載）
      Promise.race([loading, new Promise((r) => setTimeout(r, 1200))]).then(run);
      return film;
    },
    // 跟著捲動播：host 是很高的 section，裡面的 .pin 會黏在畫面上
    scroll({ host, box, base, onFrame, ay, replay, cue }) {
      const film = Film(box, base, { ay });
      if (RM) { host.classList.add('done'); film.still().then(() => onFrame && onFrame({ stage: 2, turn: 1 }, 1)); addEventListener('resize', film.size); return film; }
      // 12/8 會長：要可以重播 → 不再「看過就只給最後一格」，每次都跟著捲動；「重播」回到開頭
      const top = () => Math.max(0, scrollY + host.getBoundingClientRect().top);
      if (replay) replay.addEventListener('click', () => { scrollTo({ top: top(), behavior: 'smooth' }); GS.track('intro_replay'); });
      // 12/8 22:21 會長：要提示大家往下滑。按了往下捲一段（動畫跟著播）
      if (cue) cue.addEventListener('click', () => { GS.track('intro_cue'); const span = host.offsetHeight - innerHeight; scrollTo({ top: top() + Math.min(span, Math.max(innerHeight * 0.8, span * 0.3)), behavior: 'smooth' }); });
      host.classList.add('playing');
      // GA：開場全部載完花多久、看到哪裡（25／50／75／100%）
      const tl = performance.now(), marks = [25, 50, 75, 100];
      const loading = film.load();
      loading.then(() => GS.track('intro_loaded', { load_ms: Math.round(performance.now() - tl), frames: NF, hd: HD ? 1 : 0 }));
      let p = 0, target = 0, f = 0, raf = 0, base0 = 0, prev = 0, autoDone = false;
      const coarse = matchMedia('(pointer:coarse)').matches;
      // 平滑：用時間算（不管螢幕 60 或 120Hz 都一樣），捲動一格一格跳的時候畫面還是連續地追上去
      const TAU = coarse ? 0.12 : 0.16;
      // 12/9 03:50 會長：最後一格到往下的內容之間要頓一下，不然一滑就過
      // 動畫播完後多留一段捲動距離（HOLD 個畫面高，畫面停在最後一格；a.css 的 .hero.playing 也加了同樣的長度）。
      // 12/9 12:30 會長說硬擋「怪怪的」→ 拿掉程式硬拉回，改成瀏覽器內建的吸附（scroll-snap proximity）：
      // 捲動快停下來時，如果停在最後一格附近，瀏覽器會自然滑到最後一格；手感和一般捲動一樣，不會跟手指搶
      const HOLD = matchMedia('(max-width:899px)').matches ? 0.55 : 0.7;
      const snap = document.createElement('div'); snap.className = 'snap-end'; snap.setAttribute('aria-hidden', 'true'); host.appendChild(snap);
      document.documentElement.classList.add('snap-intro');
      const read = () => {
        const span = host.offsetHeight - innerHeight * (1 + HOLD);
        snap.style.top = Math.max(0, span) + 'px';
        f = span > 0 ? clamp(-host.getBoundingClientRect().top / span, 0, 1) : 1; target = Math.max(base0 + (1 - base0) * f, f >= 1 ? 1 : 0);
      };
      // 自動播的時候同學自己開始滑，就停止自動播，交給捲動（不然畫面會比手指快）
      let autoStop = false;
      const takeOver = () => { autoStop = true; };
      addEventListener('wheel', takeOver, { passive: true, once: true }); addEventListener('touchmove', takeOver, { passive: true, once: true });
      // 自動播一小段：等前幾格載好就從第一格播到 AUTO_P，捲動從那裡接著
      Promise.race([loading, new Promise((r) => setTimeout(r, 900))]).then(() => {
        let t0 = 0;
        const step = (now) => { if (!t0) t0 = now; const k = autoStop ? 1 : clamp((now - t0) / AUTO_MS, 0, 1); if (!autoStop) base0 = AUTO_P * (1 - Math.pow(1 - k, 3)); kick(); if (k < 1) requestAnimationFrame(step); else { autoDone = true; kick(); } };
        requestAnimationFrame(step);
      });
      const tick = (now) => {
        raf = 0;
        const dt = prev ? Math.min((now - prev) / 1000, 0.1) : 1 / 60; prev = now;
        p += (target - p) * (1 - Math.exp(-dt / TAU));
        if (Math.abs(target - p) < 0.0004) p = target;
        const s = film.draw(p);
        if (onFrame) onFrame(s, p);
        if (cue) { const on = autoDone && f < 0.01; if (cue.classList.contains('on') !== on) { cue.classList.toggle('on', on); cue.tabIndex = on ? 0 : -1; } }
        if (replay) replay.hidden = p < 0.9;
        if (p > 0.985 && !host.classList.contains('ended')) host.classList.add('ended');
        if (p > 0.97) markSeen();
        while (marks.length && p >= (marks[0] === 100 ? 0.97 : marks[0] / 100)) GS.track('intro_progress', { percent: marks.shift() });
        if (p !== target) raf = requestAnimationFrame(tick); else prev = 0;
      };
      const kick = () => { read(); if (!raf) raf = requestAnimationFrame(tick); };
      addEventListener('scroll', kick, { passive: true });
      addEventListener('resize', () => { film.size(); kick(); });
      kick();
      return film;
    },
    // 自動播一次：overlay 蓋住頁面，播完或按跳過就淡出
    auto({ overlay, box, base, onFrame, onDone, duration, ay }) {
      if (RM || seen()) { overlay.remove(); if (onDone) onDone(true); return null; }
      const film = Film(box, base, { ay });
      document.documentElement.classList.add('intro-on');
      const skip = overlay.querySelector('[data-skip]');
      let stopped = false;
      const stop = () => {
        if (stopped) return; stopped = true; markSeen();
        document.documentElement.classList.remove('intro-on');
        overlay.classList.add('leaving');
        setTimeout(() => { overlay.remove(); if (onDone) onDone(); }, 520);
      };
      if (skip) skip.addEventListener('click', stop);
      addEventListener('keydown', function k(ev) { if (ev.key === 'Escape') { removeEventListener('keydown', k); stop(); } });
      addEventListener('resize', film.size);
      const D = duration || 3000;
      const loaded = film.load();
      Promise.race([loaded, new Promise((r) => setTimeout(r, 1500))]).then(() => {
        let t0 = 0;
        const tick = (now) => {
          if (stopped) return;
          if (!t0) t0 = now;
          const p = clamp((now - t0) / D, 0, 1);
          const s = film.draw(p);
          if (onFrame) onFrame(s, p);
          if (p < 1) requestAnimationFrame(tick); else setTimeout(stop, 700);
        };
        requestAnimationFrame(tick);
      });
      return film;
    },
  };
})();
