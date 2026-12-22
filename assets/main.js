(() => {
  // In-page links leave "#contact" etc. in the address, and a refresh then jumps to that section
  // wherever you were. Drop the hash once it has done its job, so a refresh returns you to your place.
  const cleanHash = () => { if (location.hash) history.replaceState(null, '', location.pathname + location.search); };
  document.addEventListener('click', (e) => { if (e.target.closest('a[href^="#"]')) setTimeout(cleanHash, 0); });
  window.addEventListener('load', () => setTimeout(cleanHash, 1500));
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const rtl = document.documentElement.dir === 'rtl';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const desktop = matchMedia('(min-width: 901px)');
  const hasGsap = !!(window.gsap && window.ScrollTrigger);
  const motion = hasGsap && !reduce;

  /* ----- audience state (business / individuals), shared by hero, tabs and intake ----- */
  const setAud = (a) => {
    document.body.dataset.aud = a;
    $$('.chip[data-topic].on').forEach((c) => c.classList.remove('on'));
    if (hasGsap) ScrollTrigger.refresh();
  };
  $$('[data-set-aud]').forEach((el) => el.addEventListener('click', () => setAud(el.dataset.setAud)));
  $$('.pane').forEach((p) => p.addEventListener('click', (e) => {
    if (e.target.closest('a')) return;
    setAud(p.dataset.pane);
    $('#practice').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
  }));

  /* ----- accordion ----- */
  $$('.area__head').forEach((h) => h.addEventListener('click', () => {
    const open = h.getAttribute('aria-expanded') === 'true';
    $$('.area__head', h.closest('.areas')).forEach((o) => o.setAttribute('aria-expanded', 'false'));
    h.setAttribute('aria-expanded', String(!open));
    if (hasGsap) setTimeout(() => ScrollTrigger.refresh(), 650);
  }));

  /* ----- intake: compose a WhatsApp or email message from the visitor's choices ----- */
  const form = $('.form');
  $$('.chip[data-topic]').forEach((c) => c.addEventListener('click', () => c.classList.toggle('on')));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const via = e.submitter?.dataset.via || 'wa';
    const who = $(`.chip[data-set-aud="${document.body.dataset.aud}"]`, form).textContent;
    const topics = $$('.chip[data-topic].on', form).map((c) => c.textContent).join('، ');
    const text = [form.dataset.intro, who, topics, form.message.value.trim(), form.name.value.trim()].filter(Boolean).join('\n');
    const url = via === 'wa'
      ? `https://wa.me/${form.dataset.wa}?text=${encodeURIComponent(text)}`
      : `mailto:${form.dataset.mail}?subject=${encodeURIComponent(topics || who)}&body=${encodeURIComponent(text)}`;
    window.open(url, via === 'wa' ? '_blank' : '_self', 'noopener');
  });

  /* ----- mobile menu ----- */
  const burger = $('.nav__burger'), menu = $('#menu');
  const toggleMenu = (open) => { menu.classList.toggle('open', open); burger.setAttribute('aria-expanded', String(open)); };
  burger.addEventListener('click', () => toggleMenu(!menu.classList.contains('open')));
  $$('a', menu).forEach((a) => a.addEventListener('click', () => toggleMenu(false)));

  $('[data-year]').textContent = new Date().getFullYear();

  /* ----- nav: hide on scroll down, show on scroll up ----- */
  const nav = $('.nav');
  let lastY = 0;
  const onScroll = () => {
    const y = scrollY;
    nav.classList.toggle('solid', y > innerHeight * 0.7);
    nav.classList.toggle('hide', y > lastY && y > innerHeight && !menu.classList.contains('open'));
    lastY = y;
    const max = document.documentElement.scrollHeight - innerHeight;
    $('.spine').style.setProperty('--p', max > 0 ? y / max : 0);
  };
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ----- process steps: activate by position (works without GSAP) ----- */
  const steps = $$('.step'), rail = $('.steps__rail i'), stepsBox = $('.steps');
  const onSteps = () => {
    const r = stepsBox.getBoundingClientRect();
    const p = Math.min(1, Math.max(0, (innerHeight * 0.6 - r.top) / r.height));
    rail.style.setProperty('--p', p);
    steps.forEach((s) => s.classList.toggle('on', s.getBoundingClientRect().top < innerHeight * 0.62));
  };
  addEventListener('scroll', onSteps, { passive: true });
  onSteps();

  if (!motion) return; // everything below is enhancement; content is fully visible without it
  document.documentElement.classList.add('js');
  gsap.registerPlugin(ScrollTrigger);

  /* ----- smooth scroll on one clock with ScrollTrigger ----- */
  if (window.Lenis) {
    const lenis = new Lenis({ anchors: true });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }

  /* ----- loader: the logo's line draws, then the page opens from it ----- */
  const hero = $('.hero');
  const intro = gsap.timeline({ defaults: { ease: 'expo.out' } });
  intro
    .to('.loader__line', { scaleY: 1, duration: 0.9, ease: 'power3.inOut' })
    .fromTo('.loader__logo', { opacity: 0, scale: 0.9 }, { opacity: 1, scale: 1, duration: 0.9 }, '-=0.35')
    .to('.loader__logo', { opacity: 0, scale: 1.04, duration: 0.45 }, '+=0.5')
    .to('.loader__h', { xPercent: (i) => (i ? 101 : -101), duration: 1.2, ease: 'expo.inOut' }, '-=0.1')
    .to('.loader__line', { opacity: 0, duration: 0.3 }, '<0.5')
    .to('.pane .ln__i', { y: 0, duration: 1.2, stagger: 0.09 }, '<-0.1')
    .from('.pane__label, .pane__sub, .pane .btn, .hero__eyebrow, .hero__scroll, .hero__knob', { opacity: 0, y: 18, duration: 0.9, stagger: 0.05 }, '<0.25')
    .from('.pane__glyph', { opacity: 0, scale: 1.12, duration: 1.8 }, '<-0.4')
    .set('.loader', { display: 'none' });

  /* ----- hero: the dividing line follows the pointer; each side leans in when chosen ----- */
  const split = { v: 50 };
  const xTo = (v) => gsap.to(split, { v, duration: 0.9, ease: 'power3.out', overwrite: true, onUpdate: () => {
    hero.style.setProperty('--x', split.v + '%');
    hero.style.setProperty('--dx', split.v - 50);   // content travels with the line so it is never cut
  } });
  hero.addEventListener('pointermove', (e) => {
    if (!desktop.matches) return;
    const f = e.clientX / innerWidth;                       // 0 left .. 1 right
    const onBiz = rtl ? f > 0.5 : f < 0.5;
    hero.dataset.focus = onBiz ? 'biz' : 'ind';
    // the side under the pointer gains room: the line moves away from the pointer, 44%..56%
    xTo(50 + (f < 0.5 ? 1 : -1) * Math.min(6, Math.abs(f - 0.5) * 20));
    gsap.to('.pane__glyph', { x: (f - 0.5) * -40, duration: 1.2, overwrite: 'auto' });
  });
  hero.addEventListener('pointerleave', () => { delete hero.dataset.focus; xTo(50); });

  /* ----- hero scroll-out: the hero holds, dims and its monogram letters part as the page rises over it ----- */
  gsap.matchMedia().add('(min-width: 901px)', () => {
    const st = { trigger: '.marquee', start: 'top bottom', end: 'top top', scrub: true };
    gsap.to(hero, { '--dim': 0.75, ease: 'none', scrollTrigger: st });
    gsap.to('.pane__glyph', { scale: 1.25, ease: 'none', scrollTrigger: st });
    gsap.to('.hero__line', { scaleY: 0, transformOrigin: 'top', ease: 'none', scrollTrigger: st });
  });

  /* ----- headings rise line by line from masks (Arabic is split by line, never by letter) ----- */
  if (window.SplitText) {
    gsap.registerPlugin(SplitText);
    document.fonts.ready.then(() => {
      $$('.h2[data-reveal], .h3[data-reveal], .lead[data-reveal]').forEach((el) => {
        el.removeAttribute('data-reveal');
        SplitText.create(el, {
          type: 'lines', mask: 'lines', linesClass: 'sl', autoSplit: true,
          onSplit: (self) => gsap.from(self.lines, { yPercent: 115, duration: 1.2, ease: 'expo.out', stagger: 0.1,
            scrollTrigger: { trigger: el, start: 'top 90%', once: true } }),
        });
      });
      ScrollTrigger.refresh();
    });
  }

  /* ----- marquees ride the scroll: speed, direction and lean follow scroll velocity ----- */
  const dirX = rtl ? 1 : -1;
  const loops = [
    gsap.to('.marquee__t', { xPercent: 50 * dirX, repeat: -1, duration: 42, ease: 'none' }),
    gsap.to('.giant__t', { xPercent: 50 * dirX, repeat: -1, duration: 60, ease: 'none' }),
  ];
  const lean = gsap.quickTo('.marquee__g, .giant__t span', 'skewX', { duration: 0.5, ease: 'power3' });
  ScrollTrigger.create({
    onUpdate: (self) => {
      const v = self.getVelocity(), d = v < 0 ? -1 : 1;
      lean(gsap.utils.clamp(-14, 14, v / -160) * (rtl ? -1 : 1));
      loops.forEach((tw) => gsap.to(tw, { timeScale: d * (1 + Math.min(7, Math.abs(v) / 250)), duration: 0.25, overwrite: true,
        onComplete: () => { lean(0); gsap.to(tw, { timeScale: d, duration: 1.2 }); } }));
    },
  });

  /* ----- image band opens from the centre line, like the logo ----- */
  $$('.band').forEach((b) => {
    gsap.to(b, { clipPath: 'inset(0 0% 0 0%)', ease: 'none', scrollTrigger: { trigger: b, start: 'top 90%', end: 'top 35%', scrub: true } });
    gsap.to($('img', b), { scale: 1, ease: 'none', scrollTrigger: { trigger: b, start: 'top bottom', end: 'bottom top', scrub: true } });
  });

  /* ----- approach photos unveil upward, one after another, then drift ----- */
  ScrollTrigger.batch('.shot', {
    start: 'top 88%', once: true,
    onEnter: (els) => gsap.to(els, { clipPath: 'inset(0% 0 0 0)', duration: 1.3, ease: 'expo.out', stagger: 0.12 }),
  });
  $$('.shot img').forEach((im) => gsap.fromTo(im, { yPercent: -6, scale: 1.14 }, { yPercent: 6, scale: 1.14, ease: 'none',
    scrollTrigger: { trigger: im.parentElement, start: 'top bottom', end: 'bottom top', scrub: true } }));
  $$('.approach li').forEach((li, i) => gsap.from($$('h3, p, .dia', li), { opacity: 0, y: 20, duration: 0.9, delay: 0.25 + i * 0.12, ease: 'expo.out',
    scrollTrigger: { trigger: li, start: 'top 85%', once: true } }));
  if ($('.impact__img')) gsap.fromTo('.impact__img', { yPercent: -8 }, { yPercent: 8, ease: 'none', scrollTrigger: { trigger: '.impact', start: 'top bottom', end: 'bottom top', scrub: true } });

  /* ----- impact titles fill as they pass ----- */
  $$('.impact__list h3').forEach((h) => {
    gsap.to(h, { '--fill': '100%', ease: 'none', scrollTrigger: { trigger: h, start: 'top 85%', end: 'top 45%', scrub: true } });
  });

  /* ----- process: each step's title swells into place ----- */
  $$('.step h3').forEach((h) => {
    gsap.from(h, { scale: 0.72, ease: 'none', scrollTrigger: { trigger: h, start: 'top 95%', end: 'top 55%', scrub: true } });
  });

  /* ----- contact photo drifts; footer logo settles ----- */
  if ($('.contact__img')) gsap.fromTo('.contact__img', { yPercent: -10, scale: 1.2 }, { yPercent: 10, scale: 1.2, ease: 'none', scrollTrigger: { trigger: '.contact', start: 'top bottom', end: 'bottom top', scrub: true } });
  gsap.from('.footer__logo', { scale: 0.7, opacity: 0, ease: 'none', scrollTrigger: { trigger: '.footer', start: 'top 95%', end: 'top 40%', scrub: true } });

  /* ----- scroll reveals ----- */
  ScrollTrigger.batch('[data-reveal]', {
    start: 'top 88%', once: true,
    onEnter: (els) => gsap.to(els, { opacity: 1, y: 0, duration: 1.1, ease: 'expo.out', stagger: 0.09 }),
  });
  $$('[data-words]').forEach((el) => {
    gsap.to($$('.w', el), { opacity: 1, stagger: 0.1, ease: 'none', scrollTrigger: { trigger: el, start: 'top 82%', end: 'bottom 55%', scrub: true } });
  });

  /* ----- cursor + magnetic buttons (fine pointers only) ----- */
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
    const cur = $('.cursor');
    const cx = gsap.quickTo(cur, 'x', { duration: 0.35, ease: 'power3' });
    const cy = gsap.quickTo(cur, 'y', { duration: 0.35, ease: 'power3' });
    addEventListener('pointermove', (e) => { cur.classList.add('on'); cx(e.clientX); cy(e.clientY); });
    document.addEventListener('pointerover', (e) => cur.classList.toggle('big', !!e.target.closest('a, button, .pane')));
    /* a photo follows the pointer along the practice list */
    const peek = $('.peek'), peekImg = $('img', peek);
    const px = gsap.quickTo(peek, 'x', { duration: 0.6, ease: 'power3' });
    const py = gsap.quickTo(peek, 'y', { duration: 0.6, ease: 'power3' });
    $$('.area__head').forEach((h) => {
      h.addEventListener('pointerenter', () => { peekImg.src = peek.dataset.base + h.dataset.peek + '.jpg'; peek.classList.add('on'); });
      h.addEventListener('pointermove', (e) => { px(e.clientX); py(e.clientY); });
      h.addEventListener('pointerleave', () => peek.classList.remove('on'));
    });
    $$('.card').forEach((c) => {
      c.addEventListener('pointermove', (e) => {
        const r = c.getBoundingClientRect(), px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
        c.style.setProperty('--mx', px * 100 + '%'); c.style.setProperty('--my', py * 100 + '%');
        gsap.to(c, { rotateY: (px - 0.5) * 10, rotateX: (0.5 - py) * 10, transformPerspective: 900, duration: 0.5, ease: 'power3' });
      });
      c.addEventListener('pointerleave', () => gsap.to(c, { rotateX: 0, rotateY: 0, duration: 0.9, ease: 'elastic.out(1, 0.5)' }));
    });
    $$('.btn, .fab, .area__x').forEach((b) => {
      b.addEventListener('pointermove', (e) => {
        const r = b.getBoundingClientRect();
        gsap.to(b, { x: (e.clientX - r.left - r.width / 2) * 0.25, y: (e.clientY - r.top - r.height / 2) * 0.35, duration: 0.5 });
      });
      b.addEventListener('pointerleave', () => gsap.to(b, { x: 0, y: 0, duration: 0.8, ease: 'elastic.out(1, 0.4)' }));
    });
  }
})();
