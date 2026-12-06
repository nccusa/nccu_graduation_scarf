// 開場動畫：學生會自己的 Blender 模型（v40 落台動畫），全白背景；領巾從上方飄下來落到假人台上，
// 鏡頭從背面跟著繞到正面。只有定案的款式：品牌藍底、白色刺繡、左邊英文圓形校徽、右邊直式書法校名。
// 兩種播法：'scroll' 跟著捲動播（像畢業領巾實驗室），'auto' 自動播一次（約 3.5 秒，可以跳過）。
// 只有第一次進站的人會看到；看過、跳過，或系統設定「減少動態」的人直接看到最後一格。
(function () {
  const GS = (window.GS = window.GS || {});
  // 記號跟著動畫版本走：換了新動畫，看過舊版的人會再看到一次
  const KEY = 'gs_intro_v45', NF = 72, FW = 1100, FH = 1300;
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  // 瀏覽器不讓存資料時（部分無痕模式、內嵌頁面），改記在這個分頁裡；都不行就當作沒看過，照樣播
  const store = () => { for (const k of ['localStorage', 'sessionStorage']) { try { const s = window[k]; s.setItem('gs_t', '1'); s.removeItem('gs_t'); return s; } catch (e) { /* 換下一個 */ } } return null; };
  const seen = () => { const s = store(); return !!s && s.getItem(KEY) === '1'; };
  const markSeen = () => { const s = store(); if (s) s.setItem(KEY, '1'); };
  const forget = () => { for (const k of ['localStorage', 'sessionStorage']) { try { window[k].removeItem(KEY); window[k].removeItem('gs_intro_v44'); window[k].removeItem('gs_intro_v1'); } catch (e) { /* 無法存取 */ } } };
  function loadImg(src) { return new Promise((res) => { const im = new Image(); im.decoding = 'async'; im.onload = () => res(im); im.onerror = () => res(null); im.src = src; }); }

  // 一個畫布：給它進度 0～1，畫出那一格
  function Film(box, base) {
    const cv = document.createElement('canvas');
    cv.setAttribute('aria-hidden', 'true');
    box.appendChild(cv);
    const cx = cv.getContext('2d');
    const frames = new Array(NF);
    let still = null, last = 1;
    function size() {
      const r = box.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
      cv.width = Math.max(1, Math.round(r.width * dpr)); cv.height = Math.max(1, Math.round(r.height * dpr));
      draw(last);
    }
    if (window.ResizeObserver) new ResizeObserver(() => size()).observe(box);
    function frameAt(i) { for (let d = 0; d < NF; d++) { if (frames[i - d]) return frames[i - d]; if (frames[i + d]) return frames[i + d]; } return still; }
    function put(img) {
      if (!img) return;
      const W = cv.width, H = cv.height, k = Math.min(W / FW, H / FH), w = FW * k, h = FH * k;
      cx.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
    }
    function draw(p) {
      last = p;
      cx.clearRect(0, 0, cv.width, cv.height);
      // 最後一格換成高解析度的同一個畫面
      put(p >= 0.999 && still ? still : frameAt(Math.round(p * (NF - 1))));
      return { stage: p < 0.55 ? 0 : p < 0.92 ? 1 : 2, turn: p };
    }
    return {
      cv, size, draw,
      async still() { still = await loadImg(base + 'intro/front.webp'); size(); draw(1); },
      async load() {
        const first = loadImg(base + 'intro/f00.webp').then((im) => { frames[0] = im; });
        const st = loadImg(base + 'intro/front.webp').then((im) => { still = im; });
        await first; size(); draw(0);
        const order = [], have = new Set([0]);
        for (const step of [8, 4, 2, 1]) for (let i = 0; i < NF; i += step) if (!have.has(i)) { have.add(i); order.push(i); }
        let n = 0;
        const worker = async () => { while (n < order.length) { const i = order[n++]; frames[i] = await loadImg(base + 'intro/f' + String(i).padStart(2, '0') + '.webp'); } };
        await Promise.all([st, ...Array.from({ length: 6 }, worker)]);
      },
    };
  }

  GS.Intro = {
    seen, markSeen, forget, RM, Film,
    // 跟著捲動播：host 是很高的 section，裡面的 .pin 會黏在畫面上
    scroll({ host, box, base, onFrame }) {
      const film = Film(box, base);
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
    auto({ overlay, box, base, onFrame, onDone, duration }) {
      if (RM || seen()) { overlay.remove(); if (onDone) onDone(true); return null; }
      const film = Film(box, base);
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
