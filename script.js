(() => {
  'use strict';

  const root = document.documentElement;
  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /* ---------- Footer year ---------- */
  const year = $('#year');
  if (year) year.textContent = String(new Date().getFullYear());

  /* ---------- Theme ---------- */
  const themeBtn = $('#themeToggle');
  const metaTheme = $('meta[name="theme-color"]');
  const currentTheme = () =>
    root.getAttribute('data-theme') ||
    (window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
  const syncMeta = () => {
    if (metaTheme) metaTheme.setAttribute('content', currentTheme() === 'light' ? '#f6f7fa' : '#0b0d12');
  };
  syncMeta();
  themeBtn?.addEventListener('click', () => {
    const next = currentTheme() === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    try { localStorage.setItem('nk-theme', next); } catch (e) { /* storage unavailable */ }
    syncMeta();
  });

  /* ---------- Mobile nav ---------- */
  const navToggle = $('#navToggle');
  const navLinks = $('#navLinks');
  const closeMenu = () => {
    navLinks?.classList.remove('open');
    navToggle?.setAttribute('aria-expanded', 'false');
    navToggle?.setAttribute('aria-label', 'Open menu');
  };
  navToggle?.addEventListener('click', () => {
    const open = !navLinks.classList.contains('open');
    navLinks.classList.toggle('open', open);
    navToggle.setAttribute('aria-expanded', String(open));
    navToggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });

  /* ---------- Intro doors (scroll-linked) ---------- */
  const intro = $('#top');
  const spacer = $('#introSpacer');
  const doors = $('#doors');
  const about = $('#about');
  let introStart = 0;
  let introDist = 1;
  let progress = 0;

  const measure = () => {
    introStart = intro.offsetTop;
    introDist = Math.max(1, spacer.offsetHeight * 0.85);
  };
  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

  const updateDoors = () => {
    progress = clamp((window.scrollY - introStart) / introDist, 0, 1);
    intro.style.setProperty('--p', ease(progress).toFixed(4));
    const open = progress >= 1;
    doors.classList.toggle('is-open', open);
    // photo is fully dissolved by the time the doors are half open
    drawPixels(clamp(progress / 0.5, 0, 1));
    setDemoRunning(!open && !document.hidden);
  };

  // "About" links scroll to the point where the doors are fully open
  $$('a[href="#about"]').forEach((a) => {
    a.addEventListener('click', (e) => {
      e.preventDefault();
      closeMenu();
      window.scrollTo({ top: introStart + introDist + 4, behavior: reduceMotion ? 'auto' : 'smooth' });
      about.setAttribute('tabindex', '-1');
      about.focus({ preventScroll: true });
    });
  });
  $$('.nav-links a').forEach((a) => a.addEventListener('click', closeMenu));

  /* ---------- Active nav link ---------- */
  const navItems = $$('.nav-links a').map((a) => {
    const id = a.getAttribute('href').slice(1);
    return { a, el: id === 'about' ? intro : document.getElementById(id) };
  }).filter((x) => x.el);

  const updateActive = () => {
    const line = window.innerHeight * 0.35;
    const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
    let active = null;
    navItems.forEach((item) => {
      if (item.el.getBoundingClientRect().top <= line) active = item;
    });
    if (atBottom) active = navItems[navItems.length - 1];
    if (active && active.el === intro && progress < 0.6) active = null;
    navItems.forEach((item) => item.a.classList.toggle('active', item === active));
  };

  /* ---------- Scroll loop ---------- */
  let ticking = false;
  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      updateDoors();
      updateActive();
      ticking = false;
    });
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', () => { measure(); onScroll(); });
  document.addEventListener('visibilitychange', () => updateDoors());

  /* ---------- Frontend demo: Playwright-style UI test ---------- */
  const browser = $('#browser');
  const devices = $('#devices');
  const phoneBtn = $('#phoneBtn');
  const phoneTag = $('#phoneTag');
  const cursor = $('#cursor');
  const inUser = $('#inUser');
  const inPass = $('#inPass');
  const btn = $('#btnSignIn');
  const toast = $('#toast');
  const url = $('#browserUrl');
  const steps = $$('#steps li');

  /* ---------- Backend demo: terminal + pipeline ---------- */
  const termLines = $$('#term p');
  const typed = $('#term .typed');
  const stages = $$('#pipeline li');

  /* ---------- Backend demo: psql query + result table ---------- */
  const backendStack = $('#backendStack');
  const dbBody = $('#db');
  const sql = $('#sql');
  const dbRows = $$('#db thead, #db tbody tr, #db .db-foot');
  const stackedQuery = window.matchMedia('(max-width: 820px), (max-height: 760px)');
  const SQL_KW = /\b(SELECT|FROM|JOIN|ON|WHERE|AND|AS)\b/g;
  const highlightSql = (text) =>
    text
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(SQL_KW, '<span class="kw">$1</span>')
      .replace(/\b(\d+)\b/g, '<span class="num">$1</span>');

  let running = false;
  let runId = 0;

  const moveTo = (el, xFrac = 0.4) => {
    const b = devices.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    cursor.style.setProperty('--cx', `${Math.round(r.left - b.left + r.width * xFrac)}px`);
    cursor.style.setProperty('--cy', `${Math.round(r.top - b.top + r.height * 0.5)}px`);
  };
  const click = () => {
    cursor.classList.remove('is-click');
    void cursor.offsetWidth;
    cursor.classList.add('is-click');
  };

  const resetUI = () => {
    browser.classList.remove('is-dash');
    [inUser, inPass].forEach((i) => { i.classList.remove('is-focus'); $('b', i).textContent = ''; });
    btn.textContent = 'Sign in';
    toast.classList.remove('is-show');
    url.textContent = 'app.shop.test/login';
    steps.forEach((s) => s.classList.remove('is-done'));
    phoneBtn.classList.remove('is-done', 'is-press');
    phoneBtn.textContent = 'Pay now';
    phoneTag.classList.remove('is-done');
  };
  const finalUI = () => {
    $('b', inUser).textContent = 'qa_lead';
    $('b', inPass).textContent = '••••••••';
    browser.classList.add('is-dash');
    url.textContent = 'app.shop.test/dashboard';
    toast.classList.add('is-show');
    steps.forEach((s) => s.classList.add('is-done'));
    phoneBtn.classList.add('is-done');
    phoneBtn.textContent = 'Paid ✓';
    phoneTag.classList.add('is-done');
  };

  async function typeInto(el, text, alive) {
    const out = $('b', el);
    for (const ch of text) {
      if (!alive()) return;
      out.textContent += ch;
      await sleep(65 + Math.random() * 60);
    }
  }

  async function uiLoop(id) {
    const alive = () => running && id === runId;
    while (alive()) {
      resetUI();
      cursor.style.setProperty('--cx', `${Math.round(browser.clientWidth * 0.45)}px`);
      cursor.style.setProperty('--cy', `${Math.round(browser.clientHeight * 0.85)}px`);
      await sleep(600); if (!alive()) return;
      steps[0].classList.add('is-done');

      moveTo(inUser); await sleep(800); if (!alive()) return;
      click(); inUser.classList.add('is-focus');
      await typeInto(inUser, 'qa_lead', alive); if (!alive()) return;
      inUser.classList.remove('is-focus'); steps[1].classList.add('is-done');

      moveTo(inPass); await sleep(750); if (!alive()) return;
      click(); inPass.classList.add('is-focus');
      await typeInto(inPass, '••••••••', alive); if (!alive()) return;
      inPass.classList.remove('is-focus'); steps[2].classList.add('is-done');

      moveTo(btn); await sleep(800); if (!alive()) return;
      click(); btn.classList.add('is-press');
      await sleep(160); btn.classList.remove('is-press'); btn.textContent = 'Signing in…';
      await sleep(650); if (!alive()) return;
      url.textContent = 'app.shop.test/dashboard';
      browser.classList.add('is-dash'); steps[3].classList.add('is-done');
      await sleep(550); if (!alive()) return;
      toast.classList.add('is-show'); steps[4].classList.add('is-done');
      await sleep(700); if (!alive()) return;

      // same flow on the mobile device
      moveTo(phoneBtn, 0.55); await sleep(850); if (!alive()) return;
      click(); phoneBtn.classList.add('is-press');
      await sleep(160); phoneBtn.classList.remove('is-press');
      phoneBtn.classList.add('is-done'); phoneBtn.textContent = 'Paid ✓';
      phoneTag.classList.add('is-done');
      if (steps[5]) steps[5].classList.add('is-done');
      await sleep(3000);
    }
  }

  const resetTerm = () => {
    termLines.forEach((l) => l.classList.remove('is-on'));
    typed.textContent = '';
    stages.forEach((s) => s.classList.remove('is-done', 'is-run'));
    backendStack.classList.remove('show-db');
    sql.textContent = '';
    dbBody.classList.remove('is-done');
    dbRows.forEach((r) => r.classList.remove('is-on'));
  };
  const finalTerm = () => {
    typed.textContent = typed.dataset.text;
    termLines.forEach((l) => l.classList.add('is-on'));
    stages.forEach((s) => s.classList.add('is-done'));
    sql.innerHTML = highlightSql(sql.dataset.sql);
    dbBody.classList.add('is-done');
    dbRows.forEach((r) => r.classList.add('is-on'));
  };

  async function dbRun(alive) {
    if (stackedQuery.matches) {
      await sleep(1400); if (!alive()) return;
      backendStack.classList.add('show-db');
      await sleep(450); if (!alive()) return;
    } else {
      await sleep(500); if (!alive()) return;
    }
    const text = sql.dataset.sql;
    for (let i = 1; i <= text.length; i++) {
      if (!alive()) return;
      sql.innerHTML = highlightSql(text.slice(0, i));
      await sleep(text[i - 1] === '\n' ? 160 : 28 + Math.random() * 30);
    }
    dbBody.classList.add('is-done');
    for (const row of dbRows) {
      await sleep(260); if (!alive()) return;
      row.classList.add('is-on');
    }
  }
  const stage = (i, state) => {
    if (!stages[i]) return;
    stages[i].classList.remove('is-run', 'is-done');
    stages[i].classList.add(state === 'run' ? 'is-run' : 'is-done');
  };

  async function termLoop(id) {
    const alive = () => running && id === runId;
    // pipeline stage that finishes after a given output line: api, contract, e2e, deploy
    const doneAfter = { 3: 2, 4: 3, 6: 4, 8: 5 };
    while (alive()) {
      resetTerm();
      await sleep(500); if (!alive()) return;
      termLines[0].classList.add('is-on');
      stage(0, 'run');
      for (const ch of typed.dataset.text) {
        if (!alive()) return;
        typed.textContent += ch;
        await sleep(45 + Math.random() * 40);
      }
      stage(0, 'done'); stage(1, 'run');
      await sleep(450); if (!alive()) return;
      stage(1, 'done'); stage(2, 'run');
      for (let i = 1; i < termLines.length; i++) {
        await sleep(i >= termLines.length - 2 ? 420 : 300); if (!alive()) return;
        termLines[i].classList.add('is-on');
        if (doneAfter[i] !== undefined) {
          stage(doneAfter[i], 'done');
          stage(doneAfter[i] + 1, 'run');
        }
      }
      stage(5, 'done');
      await dbRun(alive); if (!alive()) return;
      await sleep(3400);
    }
  }

  function setDemoRunning(on) {
    if (reduceMotion || on === running) return;
    running = on;
    runId += 1;
    if (on) {
      uiLoop(runId);
      termLoop(runId);
    }
  }

  /* ---------- Centre photo: pixel dissolve on scroll ---------- */
  const seamAvatar = $('#seamAvatar');
  const pxCanvas = $('#pixelCanvas');
  const pxCtx = pxCanvas.getContext('2d');
  const SPREAD = 60; // css px the canvas extends past the photo on each side (matches CSS)
  let pxSrc = null;
  let pxCells = [];
  let pxLast = -1;

  const photo = new Image();
  photo.decoding = 'async';
  photo.src = 'photo.jpg';

  function buildPixels() {
    const av = seamAvatar.clientWidth;
    if (!av || !photo.complete || !photo.naturalWidth) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const size = Math.round(av * dpr);
    const full = Math.round((av + SPREAD * 2) * dpr);
    pxCanvas.width = full;
    pxCanvas.height = full;

    // circular, cover-cropped photo with a white rim, rendered once off-screen
    const off = document.createElement('canvas');
    off.width = off.height = size;
    const o = off.getContext('2d');
    const iw = photo.naturalWidth;
    const ih = photo.naturalHeight;
    const side = Math.min(iw, ih);
    o.save();
    o.beginPath();
    o.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
    o.clip();
    o.drawImage(photo, (iw - side) / 2, (ih - side) * 0.22, side, side, 0, 0, size, size);
    o.restore();
    o.beginPath();
    o.arc(size / 2, size / 2, size / 2 - 1.5 * dpr, 0, Math.PI * 2);
    o.lineWidth = 3 * dpr;
    o.strokeStyle = '#ffffff';
    o.stroke();
    pxSrc = off;

    // split into square "pixels"; outer ones tend to go first and fly outward
    const cell = Math.max(5, Math.round(av / 20)) * dpr;
    const r = size / 2;
    pxCells = [];
    for (let y = 0; y < size; y += cell) {
      for (let x = 0; x < size; x += cell) {
        const cx = x + cell / 2 - r;
        const cy = y + cell / 2 - r;
        const d = Math.hypot(cx, cy);
        if (d > r + cell) continue;
        const ang = Math.atan2(cy, cx) + (Math.random() - 0.5) * 0.9;
        pxCells.push({
          x, y,
          dx: Math.cos(ang),
          dy: Math.sin(ang) - 0.25,
          v: (0.35 + Math.random() * 0.65) * SPREAD * dpr,
          t: 0.72 * (0.55 * Math.random() + 0.45 * (1 - Math.min(1, d / r))),
          w: Math.min(cell, size - x),
          h: Math.min(cell, size - y),
        });
      }
    }
    pxLast = -1;
    drawPixels(clamp(progress / 0.5, 0, 1));
  }

  function drawPixels(q) {
    if (!pxSrc || q === pxLast) return;
    pxLast = q;
    const W = pxCanvas.width;
    const off = (W - pxSrc.width) / 2;
    pxCtx.clearRect(0, 0, W, W);
    if (q <= 0) { pxCtx.drawImage(pxSrc, off, off); return; }
    for (const c of pxCells) {
      const local = clamp((q - c.t) / 0.28, 0, 1);
      if (local >= 1) continue;
      const e = local * local;
      const s = 1 - local * 0.45;
      const w = c.w * s;
      const h = c.h * s;
      pxCtx.globalAlpha = 1 - local;
      pxCtx.drawImage(
        pxSrc, c.x, c.y, c.w, c.h,
        off + c.x + c.dx * c.v * e + (c.w - w) / 2,
        off + c.y + c.dy * c.v * e + (c.h - h) / 2,
        w, h
      );
    }
    pxCtx.globalAlpha = 1;
  }

  if (photo.complete) buildPixels(); else photo.addEventListener('load', buildPixels);
  let pxResize = 0;
  window.addEventListener('resize', () => {
    clearTimeout(pxResize);
    pxResize = setTimeout(buildPixels, 150);
  });

  /* ---------- Reveal on scroll ---------- */
  const reveals = $$('.reveal');
  if ('IntersectionObserver' in window && !reduceMotion) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-in');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    reveals.forEach((el, i) => {
      el.style.transitionDelay = `${(i % 4) * 70}ms`;
      io.observe(el);
    });
  } else {
    reveals.forEach((el) => el.classList.add('is-in'));
  }

  /* ---------- Init ---------- */
  if (reduceMotion) {
    finalUI();
    finalTerm();
    cursor.style.display = 'none';
  }
  measure();
  updateDoors();
  updateActive();
  window.addEventListener('load', () => { measure(); onScroll(); });
})();
