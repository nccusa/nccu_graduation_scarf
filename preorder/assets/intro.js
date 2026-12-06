// 開場動畫：學生會自己的 Blender 模型（v40 落台動畫）放進攝影棚重新渲染（v47）；
// 領巾從上方飄下來落到假人台上，鏡頭從背面繞到正面，再推近到軀幹。只有定案的款式：品牌藍底、白色刺繡、左邊英文圓形校徽、右邊直式書法校名。
// 畫面整面鋪滿（像照片當背景），不淡邊：寬畫面用橫幅那一套，手機和接近正方形的畫面用正中間裁出的直式那一套。
// 兩種播法：'scroll' 跟著捲動播（像畢業領巾實驗室），'auto' 自動播一次（約 3 秒，可以跳過）。
// 只有第一次進站的人會看到；看過、跳過，或系統設定「減少動態」的人直接看到最後一格。
(function () {
  const GS = (window.GS = window.GS || {});
  // 記號跟著動畫版本走：換了新動畫，看過舊版的人會再看到一次
  const KEY = 'gs_intro_v47', NF = 72;
  const SETS = { wide: { dir: 'intro/', w: 1920, h: 1080 }, tall: { dir: 'intro/m/', w: 1100, h: 1300 } };
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  // 瀏覽器不讓存資料時（部分無痕模式、內嵌頁面），改記在這個分頁裡；都不行就當作沒看過，照樣播
  const store = () => { for (const k of ['localStorage', 'sessionStorage']) { try { const s = window[k]; s.setItem('gs_t', '1'); s.removeItem('gs_t'); return s; } catch (e) { /* 換下一個 */ } } return null; };
  const seen = () => { const s = store(); return !!s && s.getItem(KEY) === '1'; };
  const markSeen = () => { const s = store(); if (s) s.setItem(KEY, '1'); };
  const forget = () => { for (const k of ['localStorage', 'sessionStorage']) { try { [KEY, 'gs_intro_v46', 'gs_intro_v45', 'gs_intro_v44', 'gs_intro_v1'].forEach((x) => window[k].removeItem(x)); } catch (e) { /* 無法存取 */ } } };
  function loadImg(src) { return new Promise((res) => { const im = new Image(); im.decoding = 'async'; im.onload = () => res(im); im.onerror = () => res(null); im.src = src; }); }
  // 寬於 5:4 用橫幅，否則用直式
  const pick = (w, h) => (w / Math.max(1, h) > 1.25 ? 'wide' : 'tall');

  // 一個畫布：給它進度 0～1，畫出那一格；畫面鋪滿外框（多出來的裁掉），對齊點 ay（0＝上、0.5＝中）
  function Film(box, base, opt) {
    const ay = (opt && opt.ay != null) ? opt.ay : 0.5;
    const cv = document.createElement('canvas');
    cv.setAttribute('aria-hidden', 'true');
    box.appendChild(cv);
    const cx = cv.getContext('2d');
    let set = null, frames = [], still = null, last = 1, mode = 'still', gen = 0, job = Promise.resolve();
    function size() {
      const r = box.getBoundingClientRect();
      // 大畫面限制總像素，避免捲動時卡頓
      const dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(4.2e6 / Math.max(1, r.width * r.height)));
      cv.width = Math.max(1, Math.round(r.width * dpr)); cv.height = Math.max(1, Math.round(r.height * dpr));
      const want = pick(r.width, r.height);
      if (want !== set) { set = want; frames = new Array(NF); still = null; gen++; job = mode === 'seq' ? fetchSeq() : fetchStill(); }
      draw(last);
    }
    if (window.ResizeObserver) new ResizeObserver(() => size()).observe(box);
    function frameAt(i) { for (let d = 0; d < NF; d++) { if (frames[i - d]) return frames[i - d]; if (frames[i + d]) return frames[i + d]; } return still; }
    function put(img) {
      if (!img || !set) return;
      const S = SETS[set], W = cv.width, H = cv.height, k = Math.max(W / S.w, H / S.h), w = S.w * k, h = S.h * k;
      cx.drawImage(img, (W - w) / 2, (H - h) * ay, w, h);
    }
    function draw(p) {
      last = p;
      // 最後一格換成高解析度的同一個畫面
      const img = p >= 0.999 && still ? still : frameAt(Math.round(p * (NF - 1)));
      if (img) put(img);
      return { stage: p < 0.55 ? 0 : p < 0.92 ? 1 : 2, turn: p };
    }
    const url = (name) => base + SETS[set].dir + name;
    async function fetchStill() { const g = gen; const im = await loadImg(url('front.webp')); if (g === gen) { still = im; draw(last); } }
    async function fetchSeq() {
      const g = gen;
      const first = loadImg(url('f00.webp')).then((im) => { if (g === gen) { frames[0] = im; draw(last); } });
      const st = loadImg(url('front.webp')).then((im) => { if (g === gen) { still = im; if (last >= 0.999) draw(last); } });
      await first;
      const order = [], have = new Set([0]);
      for (const step of [8, 4, 2, 1]) for (let i = 0; i < NF; i += step) if (!have.has(i)) { have.add(i); order.push(i); }
      let n = 0;
      const worker = async () => { while (n < order.length && g === gen) { const i = order[n++]; const im = await loadImg(url('f' + String(i).padStart(2, '0') + '.webp')); if (g === gen) frames[i] = im; } };
      await Promise.all([st, ...Array.from({ length: 6 }, worker)]);
    }
    return {
      cv, size, draw,
      still() { mode = 'still'; last = 1; if (!set) size(); else job = fetchStill(); return job; },
      load() { mode = 'seq'; last = 0; if (!set) size(); else job = fetchSeq(); return job; },
    };
  }

  GS.Intro = {
    seen, markSeen, forget, RM, Film,
    // 跟著捲動播：host 是很高的 section，裡面的 .pin 會黏在畫面上
    scroll({ host, box, base, onFrame, ay }) {
      const film = Film(box, base, { ay });
      if (RM || seen()) { host.classList.add('done'); film.still().then(() => onFrame && onFrame({ stage: 2, turn: 1 }, 1)); addEventListener('resize', film.size); return film; }
      host.classList.add('playing');
      film.load();
      let p = 0, target = 0, raf = 0;
      const coarse = matchMedia('(pointer:coarse)').matches;
      const read = () => { const span = host.offsetHeight - innerHeight; target = span > 0 ? clamp(-host.getBoundingClientRect().top / span, 0, 1) : 1; };
      const tick = () => {
        raf = 0;
        p += (target - p) * (coarse ? 0.5 : 0.18);
        if (Math.abs(target - p) < 0.001) p = target;
        const s = film.draw(p);
        if (onFrame) onFrame(s, p);
        if (p > 0.97) markSeen();
        if (p !== target) raf = requestAnimationFrame(tick);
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
