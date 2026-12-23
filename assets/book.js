/* Firm profile book viewer: opens from the cover, turns pages, zooms, switches edition. */
(() => {
  const dataEl = document.getElementById('book-data');
  if (!dataEl) return;
  const D = JSON.parse(dataEl.textContent), T = D.t, ED = D.editions;
  const gsap = window.gsap;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const motion = !!gsap && !reduce;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const pad = (n) => String(n).padStart(2, '0');
  const src = (e, p, size) => `${D.base}assets/book/${e}/${spread ? 's/' : ''}${pad(p)}-${size}.webp?v=${D.v}`  // wide screens show the facing-spread design;
  const RATIO = 595 / 842, MAX_ZOOM = 4;
  const root = document.documentElement;
  const coverImg = () => $('.dl__cover img');

  // one tween helper: animated with GSAP, instant without it or with reduced motion
  const tw = (o, to, dur, ease, upd, done) => {
    if (motion && dur > 0) return gsap.to(o, { ...to, duration: dur, ease, onUpdate: upd, onComplete: done });
    Object.assign(o, to); if (upd) upd(); if (done) done(); return null;
  };

  const ICON = {
    close: '<path d="M5 5l14 14M19 5L5 19"/>',
    dl: '<path d="M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 19.5h14"/>',
    fs: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    grid: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/>',
    l: '<path d="M14.5 5l-7 7 7 7"/>',
    r: '<path d="M9.5 5l7 7-7 7"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
  };
  const svg = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[n]}</svg>`;

  let el, stage, zoomEl, bookEl, thumbsEl, range, count, pct, dl, hint, navL, navR;
  let ed, N, rtl, spread, leaves = [], k = 0, maxK = 0, pageW = 0, pageH = 0, W = 0, H = 0;
  let flip = null, isOpen = false, lastFocus = null, thumbsFor = null, hintTimer = 0;
  const S = { s: 1, x: 0, y: 0 }, shift = { x: 0 };

  /* ---------- markup ---------- */
  function create() {
    el = document.createElement('div');
    el.className = 'bk'; el.hidden = true;
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', T.title);
    el.innerHTML = `<div class="bk__bg"></div>
<header class="bk__top">
  <div class="bk__title"><span class="bk__mark" dir="ltr">AL</span><span>${T.title}</span></div>
  <div class="bk__eds" role="group" aria-label="${T.editions}">${Object.keys(ED).map((e) => `<button type="button" data-ed="${e}" lang="${ED[e].lang}">${ED[e].name}</button>`).join('')}</div>
  <div class="bk__acts">
    <a class="bk__btn bk__dl" download>${svg('dl')}<span>${T.download}</span></a>
    <button type="button" class="bk__ic" data-act="fs" aria-label="${T.fullscreen}">${svg('fs')}</button>
    <button type="button" class="bk__ic" data-act="close" aria-label="${T.close}">${svg('close')}</button>
  </div>
</header>
<div class="bk__stage">
  <div class="bk__zoom"><div class="bk__book"></div></div>
  <button type="button" class="bk__nav bk__nav--l" data-act="left">${svg('l')}</button>
  <button type="button" class="bk__nav bk__nav--r" data-act="right">${svg('r')}</button>
  <div class="bk__thumbs" hidden></div>
  <p class="bk__hint" aria-hidden="true"></p>
</div>
<footer class="bk__bar">
  <button type="button" class="bk__ic" data-act="thumbs" aria-label="${T.thumbs}" aria-expanded="false">${svg('grid')}</button>
  <input type="range" class="bk__range" min="1" step="1" aria-label="${T.page}">
  <output class="bk__count" dir="ltr"></output>
  <div class="bk__zoomctl">
    <button type="button" data-act="zout" aria-label="${T.zoomOut}">${svg('minus')}</button>
    <button type="button" class="bk__pct" data-act="zreset" aria-label="${T.reset}">100%</button>
    <button type="button" data-act="zin" aria-label="${T.zoomIn}">${svg('plus')}</button>
  </div>
</footer>`;
    document.body.appendChild(el);
    stage = $('.bk__stage', el); zoomEl = $('.bk__zoom', el); bookEl = $('.bk__book', el);
    thumbsEl = $('.bk__thumbs', el); range = $('.bk__range', el); count = $('.bk__count', el);
    pct = $('.bk__pct', el); dl = $('.bk__dl', el); hint = $('.bk__hint', el);
    navL = $('.bk__nav--l', el); navR = $('.bk__nav--r', el);
    if (!el.requestFullscreen) $('[data-act="fs"]', el).hidden = true;
    bind();
  }

  /* ---------- geometry ---------- */
  const pageOf = (kk) => (spread ? (kk === 0 ? 1 : Math.min(N, kk * 2)) : kk + 1);
  const kOf = (p) => clamp(spread ? Math.floor(p / 2) : p - 1, 0, maxK);
  const shiftFor = (kk) => {
    if (!spread) return 0;
    if (kk === 0) return (rtl ? 1 : -1) * pageW / 2;          // front cover sits alone: centre it
    if (kk === maxK && N % 2 === 0) return (rtl ? -1 : 1) * pageW / 2; // so does the back cover
    return 0;
  };
  const applyShift = () => { bookEl.style.transform = `translateX(${shift.x}px)`; };

  function measure() {
    const r = stage.getBoundingClientRect();
    W = r.width; H = r.height;
    const m = W < 760 ? 10 : 30;
    const wide = W / H > 1.2 && W >= 760;
    pageH = Math.min(H - m * 2, (W - m * 2) / (wide ? 2 : 1) / RATIO);
    pageW = pageH * RATIO;
    bookEl.style.width = `${pageW * (wide ? 2 : 1)}px`; bookEl.style.height = `${pageH}px`;
    return wide;
  }

  function face(p, side) {
    const f = document.createElement('div');
    f.className = `bk__face bk__face--${side}`;
    f.dataset.p = p;
    f.style.backgroundImage = `url(${src(ed, p, 't')})`;
    // rows of the contents page jump to their page
    const hot = (ED[ed].links[spread ? 's' : 'p'][p] || []).map(([x, y, w, h, t]) => `<span class="bk__hot" data-go="${t}" style="left:${x * 100}%;top:${y * 100}%;width:${w * 100}%;height:${h * 100}%"></span>`).join('');
    f.innerHTML = `<img alt="" draggable="false" decoding="async">${hot}<i class="bk__shade"></i>`;
    return f;
  }

  function build(page) {
    if (flip) flip.finish();
    spread = measure();
    el.classList.toggle('bk--spread', spread); el.classList.toggle('bk--single', !spread);
    bookEl.textContent = ''; leaves = [];
    const L = spread ? Math.ceil(N / 2) : N;
    maxK = spread ? (N % 2 ? L - 1 : L) : N - 1;
    for (let i = 0; i < L; i++) {
      const leaf = document.createElement('div');
      leaf.className = 'bk__leaf';
      const f = spread ? i * 2 + 1 : i + 1;
      leaf.appendChild(face(f, 'front'));
      if (spread && f + 1 <= N) leaf.appendChild(face(f + 1, 'back'));
      bookEl.appendChild(leaf); leaves.push(leaf);
    }
    k = kOf(page);
    shift.x = shiftFor(k); applyShift();
    resetZoom(false);
    settle();
  }

  // p: 0 = lying on the unread side, 1 = turned over
  function pose(i, p, lifted) {
    const leaf = leaves[i]; if (!leaf) return;
    const ang = (spread ? 180 : 108) * p * (rtl ? 1 : -1);
    leaf.style.transform = `perspective(${Math.round(pageW * 4.6)}px) rotateY(${ang}deg)`;
    leaf.classList.toggle('is-over', spread && p >= 0.5);
    leaf.style.zIndex = lifted ? 999 : (p ? i + 1 : leaves.length - i);
    leaf.style.opacity = spread ? '' : (p > 0.75 ? String(Math.max(0, 1 - (p - 0.75) / 0.25)) : '');
    // the shade is its own layer, so changing it never repaints the page image
    const sh = (Math.sin(p * Math.PI) * 0.24).toFixed(3);
    if (leaf._sh !== sh) { leaf._sh = sh; (leaf._shades || (leaf._shades = $$('.bk__shade', leaf))).forEach((n) => { n.style.opacity = sh; }); }
  }

  function loadFace(f, hi) {
    const img = f.firstChild, want = hi ? 'l' : 'm';
    if (img.dataset.q === 'l' || img.dataset.q === want || img.dataset.w === want) return;
    img.dataset.w = want;
    const pre = new Image();
    // decode off the main thread first, so a page never decodes in the middle of a turn
    const put = () => { if (img.dataset.q !== 'l') { img.src = pre.src; img.dataset.q = want; if (img.decode) img.decode().catch(() => {}); } };
    pre.onload = () => (pre.decode ? pre.decode().then(put, put) : put());
    pre.src = src(ed, +f.dataset.p, want);
  }

  // which sides of the open book hold pages once k leaves are turned
  const shadows = (kk) => { bookEl.classList.toggle('sh-l', rtl ? kk < maxK : kk > 0); bookEl.classList.toggle('sh-r', rtl ? kk > 0 : kk < maxK); };

  function settle() {
    shadows(k);
    leaves.forEach((leaf, i) => {
      const near = i >= k - 2 && i <= k + 1;
      leaf.style.display = near ? '' : 'none';
      leaf.style.visibility = !spread && i < k ? 'hidden' : '';
      if (near) pose(i, i < k ? 1 : 0);
      if (i >= k - 3 && i <= k + 2) $$('.bk__face', leaf).forEach((f) => loadFace(f, false));
    });
    const p = pageOf(k), two = spread && k > 0 && p < N;
    range.value = p;
    count.textContent = `${two ? `${p}–${p + 1}` : p} / ${N}`;
    range.setAttribute('aria-valuetext', count.textContent);
    const atStart = k === 0, atEnd = k === maxK;
    (rtl ? navR : navL).disabled = atStart; (rtl ? navL : navR).disabled = atEnd;
    $$('button', thumbsEl).forEach((b) => b.setAttribute('aria-current', String(+b.dataset.p === p || (two && +b.dataset.p === p + 1))));
    if (S.s > 1.25) sharpen();
  }

  const shown = () => [leaves[k - 1], leaves[k]].filter(Boolean)
    .flatMap((leaf, j) => $$('.bk__face', leaf).filter((f) => (spread ? f.classList.contains(leaf === leaves[k] ? 'bk__face--front' : 'bk__face--back') : leaf === leaves[k])));
  const sharpen = () => shown().forEach((f) => loadFace(f, true));

  /* ---------- turning ---------- */
  function animateLeaf(i, from, to, after) {
    const o = { p: from };
    const done = () => { flip = null; after(); };
    const t = tw(o, { p: to }, 0.2 + 0.75 * Math.abs(to - from), 'power2.inOut', () => pose(i, o.p, true), done);
    flip = t ? { finish() { t.kill(); done(); } } : null;
  }

  function go(dir, from) {
    if (flip) flip.finish();
    const t = k + dir;
    if (t < 0 || t > maxK) return false;
    const i = dir > 0 ? k : k - 1;
    leaves[i].style.visibility = '';
    shadows(t);
    tw(shift, { x: shiftFor(t) }, 0.8, 'power2.inOut', applyShift);
    animateLeaf(i, from == null ? (dir > 0 ? 0 : 1) : from, dir > 0 ? 1 : 0, () => { k = t; settle(); });
    return true;
  }

  function goToPage(p) {
    const t = kOf(clamp(p, 1, N));
    if (t === k) return;
    if (Math.abs(t - k) === 1) { go(t - k); return; }
    if (flip) flip.finish();
    k = t; shift.x = shiftFor(k); applyShift(); settle();
    if (motion) gsap.fromTo(bookEl, { opacity: 0.25 }, { opacity: 1, duration: 0.35, ease: 'power1.out', clearProps: 'opacity' });
  }
  const side = (physical) => go((physical === 'left') === rtl ? 1 : -1); // which way a left/right action reads

  /* ---------- zoom ---------- */
  const clampPan = (t) => { t.x = clamp(t.x, W - W * t.s, 0); t.y = clamp(t.y, H - H * t.s, 0); };
  function applyZoom() {
    zoomEl.style.transform = `translate(${S.x}px,${S.y}px) scale(${S.s})`;
    pct.textContent = `${Math.round(S.s * 100)}%`;
    el.classList.toggle('bk--zoomed', S.s > 1.01);
    if (S.s > 1.25) sharpen();
  }
  function zoomTo(s, px, py, animate) {
    s = clamp(s, 1, MAX_ZOOM);
    const t = { s, x: px - (px - S.x) * (s / S.s), y: py - (py - S.y) * (s / S.s) };
    if (s <= 1.01) { t.s = 1; t.x = 0; t.y = 0; } else clampPan(t);
    if (animate) tw(S, t, 0.38, 'power2.out', applyZoom); else { Object.assign(S, t); applyZoom(); }
  }
  function resetZoom(animate) { zoomTo(1, W / 2, H / 2, animate); }
  const zoomed = () => S.s > 1.01;

  /* ---------- editions ---------- */
  function mapPage(from, to, p) {
    if (!from || from === to) return p || 1;
    if (p <= 1) return 1;
    if (p >= ED[from].n) return ED[to].n;
    return clamp(p, 1, ED[to].n);                                  // editions share one page order
  }
  function setEdition(e, page) {
    const prev = ed;
    ed = e; N = ED[e].n; rtl = ED[e].rtl;
    el.classList.toggle('bk--rtl', rtl);
    dl.href = ED[e].pdf;
    range.max = N; range.dir = rtl ? 'rtl' : 'ltr';
    $$('.bk__eds button', el).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.ed === e)));
    navL.setAttribute('aria-label', rtl ? T.next : T.prev); navR.setAttribute('aria-label', rtl ? T.prev : T.next);
    showThumbs(false); thumbsFor = null;
    build(page == null ? mapPage(prev, e, prev ? pageOf(k) : 1) : page);
    if (prev && motion) gsap.fromTo(bookEl, { opacity: 0 }, { opacity: 1, duration: 0.45, ease: 'power1.out', clearProps: 'opacity' });
  }

  function showThumbs(on) {
    if (!thumbsEl) return;
    if (on && thumbsFor !== ed + spread) {
      thumbsEl.dir = rtl ? 'rtl' : 'ltr';
      thumbsEl.innerHTML = Array.from({ length: N }, (_, i) => `<button type="button" data-p="${i + 1}"><img loading="lazy" alt="" src="${src(ed, i + 1, 't')}" width="240" height="340"><span>${i + 1}</span></button>`).join('');
      thumbsFor = ed + spread; settle();
    }
    thumbsEl.hidden = !on;
    $('[data-act="thumbs"]', el).setAttribute('aria-expanded', String(on));
    if (on) { const cur = $('[aria-current="true"]', thumbsEl); if (cur) cur.scrollIntoView({ block: 'center' }); }
  }

  /* ---------- input ---------- */
  function bind() {
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act],[data-ed],.bk__thumbs [data-p]');
      if (!b) return;
      if (b.dataset.ed) { if (b.dataset.ed !== ed) setEdition(b.dataset.ed); return; }
      if (b.dataset.p) { showThumbs(false); goToPage(+b.dataset.p); return; }
      const a = b.dataset.act;
      if (a === 'close') close();
      else if (a === 'left' || a === 'right') side(a);
      else if (a === 'thumbs') showThumbs(thumbsEl.hidden);
      else if (a === 'zin') zoomTo(S.s * 1.5, W / 2, H / 2, true);
      else if (a === 'zout') zoomTo(S.s / 1.5, W / 2, H / 2, true);
      else if (a === 'zreset') resetZoom(true);
      else if (a === 'fs') { if (document.fullscreenElement) document.exitFullscreen(); else el.requestFullscreen().catch(() => {}); }
    });
    range.addEventListener('input', () => goToPage(+range.value));

    // pointers: one finger turns (or pans when zoomed), two fingers pinch, double tap zooms
    const pts = new Map();
    let g = null, lastTap = 0, lastX = 0, lastY = 0;
    const local = (e) => { const r = stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const pinchInfo = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
    const dropTurn = () => { if (g && g.type === 'turn') animateLeaf(g.i, g.p, g.dir > 0 ? 0 : 1, settle); };

    stage.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button,a,input,.bk__thumbs') || (e.pointerType === 'mouse' && e.button !== 0)) return;
      try { stage.setPointerCapture(e.pointerId); } catch (_) { /* older engines */ }
      const p = local(e); pts.set(e.pointerId, p);
      if (pts.size === 2) { dropTurn(); const i = pinchInfo(); g = { type: 'pinch', d0: i.d, s0: S.s }; }
      else if (pts.size === 1) g = { type: zoomed() ? 'pan' : 'idle', x0: p.x, y0: p.y, sx: S.x, sy: S.y, t: performance.now(), moved: false };
    });
    stage.addEventListener('pointermove', (e) => {
      if (!pts.has(e.pointerId) || !g) return;
      const p = local(e); pts.set(e.pointerId, p);
      if (g.type === 'pinch') { if (pts.size < 2) return; const i = pinchInfo(); zoomTo(g.s0 * i.d / g.d0, i.x, i.y, false); return; }
      const dx = p.x - g.x0, dy = p.y - g.y0;
      if (Math.hypot(dx, dy) > 8) g.moved = true;
      if (g.type === 'pan') { S.x = g.sx + dx; S.y = g.sy + dy; clampPan(S); applyZoom(); }
      else if (g.type === 'idle' && Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
        const dir = dx * (rtl ? 1 : -1) > 0 ? 1 : -1;
        if (k + dir < 0 || k + dir > maxK) { g.type = 'none'; return; }
        if (flip) flip.finish();
        g.type = 'turn'; g.dir = dir; g.i = dir > 0 ? k : k - 1; g.p = dir > 0 ? 0 : 1;
        leaves[g.i].style.visibility = '';
      }
      if (g.type === 'turn') {
        const along = Math.max(0, dx * (rtl ? 1 : -1) * g.dir);
        const prog = clamp(along / (pageW * (spread ? 1.5 : 0.85)), 0, 1);
        g.prog = prog; g.p = g.dir > 0 ? prog : 1 - prog;
        pose(g.i, g.p, true);
      }
    });
    const up = (e) => {
      if (!pts.has(e.pointerId)) return;
      const p = pts.get(e.pointerId); pts.delete(e.pointerId);
      if (!g) return;
      if (g.type === 'pinch') { g = pts.size ? { type: 'none' } : null; if (S.s < 1.05) resetZoom(true); return; }
      if (g.type === 'turn') { if (g.prog > 0.22) go(g.dir, g.p); else dropTurn(); g = null; return; }
      const quick = !g.moved && performance.now() - g.t < 350;
      g = null;
      if (!quick || e.type === 'pointercancel') return;
      const hit = document.elementFromPoint(e.clientX, e.clientY);
      const hot = hit && hit.closest('.bk__hot');
      if (hot) { lastTap = 0; resetZoom(false); goToPage(+hot.dataset.go); return; }
      const now = performance.now();
      if (now - lastTap < 330 && Math.hypot(p.x - lastX, p.y - lastY) < 40) { lastTap = 0; zoomTo(zoomed() ? 1 : 2.6, p.x, p.y, true); return; }
      if (!zoomed() && (p.x < W * 0.16 || p.x > W * 0.84)) { lastTap = 0; side(p.x < W / 2 ? 'left' : 'right'); return; }
      lastTap = now; lastX = p.x; lastY = p.y;
    };
    stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);

    // one scroll gesture turns one page: a trackpad keeps sending events while it coasts, so stay
    // locked until the stream pauses, or until a clearly stronger push shows a new swipe has begun
    let acc = 0, locked = false, lastEvt = 0, lastMag = 0, turnedAt = 0;
    stage.addEventListener('wheel', (e) => {
      if (e.target.closest('.bk__thumbs')) return;
      e.preventDefault();
      const p = local(e);
      if (e.ctrlKey || e.metaKey) { zoomTo(S.s * Math.exp(-e.deltaY * 0.012), p.x, p.y, false); return; }
      if (zoomed()) { S.x -= e.deltaX; S.y -= e.deltaY; clampPan(S); applyZoom(); return; }
      const horiz = Math.abs(e.deltaX) > Math.abs(e.deltaY);
      const d = (horiz ? e.deltaX * (rtl ? -1 : 1) : e.deltaY) * (e.deltaMode === 1 ? 30 : 1), mag = Math.abs(d), now = performance.now();
      if (now - lastEvt > 180) { locked = false; acc = 0; }
      else if (locked && now - turnedAt > 450 && mag > 14 && mag > lastMag * 2) { locked = false; acc = 0; }
      lastEvt = now; lastMag = mag;
      if (locked) return;
      acc += d;
      if (Math.abs(acc) > 40) { go(acc > 0 ? 1 : -1); locked = true; turnedAt = now; acc = 0; }
    }, { passive: false });
    // Safari trackpad pinch
    let gs = 1;
    stage.addEventListener('gesturestart', (e) => { e.preventDefault(); gs = S.s; });
    stage.addEventListener('gesturechange', (e) => { e.preventDefault(); const r = stage.getBoundingClientRect(); zoomTo(gs * e.scale, e.clientX - r.left, e.clientY - r.top, false); });

    document.addEventListener('keydown', (e) => {
      if (!isOpen) return;
      const key = e.key;
      if (key === 'Tab') {
        const f = $$('button:not([hidden]):not(:disabled),a[href],input', el).filter((n) => n.offsetParent !== null);
        const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
        return;
      }
      if (key === 'Escape') { e.preventDefault(); if (!thumbsEl.hidden) showThumbs(false); else if (zoomed()) resetZoom(true); else close(); return; }
      if (e.target === range || e.altKey || e.ctrlKey || e.metaKey) return;
      const act = { ArrowLeft: () => side('left'), ArrowRight: () => side('right'), PageDown: () => go(1), PageUp: () => go(-1), ' ': () => go(1), Home: () => goToPage(1), End: () => goToPage(N), '+': () => zoomTo(S.s * 1.5, W / 2, H / 2, true), '=': () => zoomTo(S.s * 1.5, W / 2, H / 2, true), '-': () => zoomTo(S.s / 1.5, W / 2, H / 2, true), 0: () => resetZoom(true) }[key];
      if (act && !(key === ' ' && e.target.closest('button,a'))) { e.preventDefault(); act(); }
    });

    let rt = 0;
    addEventListener('resize', () => { if (!isOpen) return; clearTimeout(rt); rt = setTimeout(() => build(pageOf(k)), 120); });
    addEventListener('popstate', () => { if (isOpen) close(true); });
  }

  /* ---------- open / close ---------- */
  const inView = (r) => r.width > 0 && r.bottom > 0 && r.top < innerHeight;
  function fly(from, to, rot0, rot1, done) {
    const c = document.createElement('img');
    c.className = 'bk__fly'; c.alt = ''; c.src = src(D.lang, 1, 'm');
    document.body.appendChild(c);
    gsap.fromTo(c, { left: from.left, top: from.top, width: from.width, height: from.height, rotate: rot0 },
      { left: to.left, top: to.top, width: to.width, height: to.height, rotate: rot1, duration: 0.95, ease: 'power3.inOut', onComplete: () => { c.remove(); done(); } });
  }
  const chrome = () => $$('.bk__top,.bk__bar,.bk__nav', el);
  const tilt = () => (document.dir === 'rtl' ? -3 : 3);

  let solidTimer = 0;
  function open(e) {
    if (e) e.preventDefault();
    if (isOpen) return;
    if (!el) create();
    isOpen = true; lastFocus = document.activeElement;
    clearTimeout(solidTimer); solidTimer = setTimeout(() => root.classList.add('bk-solid'), 1300); // then the page behind stops painting
    el.hidden = false; root.classList.add('bk-open');
    if (window.__lenis) window.__lenis.stop();
    ed = null; setEdition(D.lang, 1);
    try { history.pushState({ bk: 1 }, ''); } catch (_) { /* sandboxed frames */ }
    $('[data-act="close"]', el).focus({ preventScroll: true });
    hint.textContent = matchMedia('(pointer: coarse)').matches ? T.hintTouch : T.hintMouse;
    clearTimeout(hintTimer);
    const showHint = () => { hint.classList.add('is-on'); hintTimer = setTimeout(() => hint.classList.remove('is-on'), 4200); };

    const img = coverImg(), r0 = img ? img.getBoundingClientRect() : null;
    if (motion && r0 && inView(r0)) {
      const to = leaves[0].getBoundingClientRect();
      bookEl.style.visibility = 'hidden'; img.style.visibility = 'hidden';
      gsap.fromTo($('.bk__bg', el), { opacity: 0 }, { opacity: 1, duration: 0.7, ease: 'power1.out' });
      gsap.fromTo(chrome(), { opacity: 0 }, { opacity: 1, duration: 0.5, delay: 0.55, ease: 'power1.out', clearProps: 'opacity' });
      fly(r0, to, tilt(), 0, () => { bookEl.style.visibility = ''; showHint(); });
    } else {
      if (motion) gsap.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.4, clearProps: 'opacity' });
      showHint();
    }
  }

  function close(fromHistory) {
    if (!isOpen) return;
    isOpen = false;
    clearTimeout(solidTimer); root.classList.remove('bk-solid');
    if (flip) flip.finish();
    clearTimeout(hintTimer); hint.classList.remove('is-on');
    if (document.fullscreenElement) document.exitFullscreen();
    if (fromHistory !== true && history.state && history.state.bk) history.back();
    const img = coverImg();
    const finish = () => {
      el.hidden = true; root.classList.remove('bk-open');
      if (img) img.style.visibility = '';
      if (motion) gsap.set([el, $('.bk__bg', el), bookEl, ...chrome()], { clearProps: 'opacity,visibility' });
      if (window.__lenis) window.__lenis.start();
      if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
    };
    const r0 = img ? img.getBoundingClientRect() : null;
    if (motion && r0 && inView(r0) && k === 0 && ed === D.lang && !zoomed()) {
      const from = leaves[0].getBoundingClientRect();
      bookEl.style.visibility = 'hidden';
      gsap.to([$('.bk__bg', el), ...chrome()], { opacity: 0, duration: 0.6, ease: 'power1.in' });
      fly(from, r0, 0, tilt(), finish);
    } else if (motion) gsap.to(el, { opacity: 0, duration: 0.3, ease: 'power1.in', onComplete: finish });
    else finish();
  }

  $$('[data-book-open]').forEach((a) => a.addEventListener('click', open));
  // warm the first pages once the section is near, so the book opens without a wait
  const sec = $('#profile');
  if (sec && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver((en) => {
      if (!en.some((x) => x.isIntersecting)) return;
      io.disconnect();
      if (!isOpen) spread = innerWidth >= 760 && innerWidth / innerHeight > 1.2;   // the design this screen will open in
      [1, 2, 3].forEach((p) => { new Image().src = src(D.lang, p, 'm'); });
    }, { rootMargin: '300px' });
    io.observe(sec);
  }
})();
