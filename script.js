(() => {
  'use strict';

  const root = document.documentElement;
  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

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

  /* =========================================================
     Intro: doors open on scroll, photo flies to the About slot
     ========================================================= */
  const intro = $('#top');
  const stage = $('#stage');
  const spacer = $('#introSpacer');
  const doors = $('#doors');
  const about = $('#about');
  const flyer = $('#flyer');
  const seamAvatar = $('#seamAvatar');
  const portraitCircle = $('#portraitCircle');

  let introStart = 0;
  let introDist = 1;
  let progress = 0;

  // flight path: start box on the seam -> About portrait circle (stage-relative px)
  const fly = { sx: 0, sy: 0, sw: 100, ex: 0, ey: 0, ew: 280 };
  // live flyer geometry, read by the particle loop
  const flyState = { cx: 0, cy: 0, r: 50, t: 0 };

  const measure = () => {
    introStart = intro.offsetTop;
    introDist = Math.max(1, spacer.offsetHeight * 0.85);
    const st = stage.getBoundingClientRect();
    const a = seamAvatar.getBoundingClientRect();
    const p = portraitCircle.getBoundingClientRect();
    fly.sx = a.left - st.left;
    fly.sy = a.top - st.top;
    fly.sw = a.width || 100;
    fly.ex = p.left - st.left;
    fly.ey = p.top - st.top;
    fly.ew = p.width || 280;
    flyer.style.setProperty('--fs', `${fly.ew}px`);
  };

  const updateFlyer = () => {
    const t = ease(clamp(progress / 0.92, 0, 1));
    const size = lerp(fly.sw, fly.ew, t);
    const x = lerp(fly.sx, fly.ex, t);
    const y = lerp(fly.sy, fly.ey, t) - Math.sin(Math.PI * t) * 40; // slight arc
    flyer.style.setProperty('--fx', `${x.toFixed(1)}px`);
    flyer.style.setProperty('--fy', `${y.toFixed(1)}px`);
    flyer.style.setProperty('--fk', (size / fly.ew).toFixed(4));
    flyState.cx = x + size / 2;
    flyState.cy = y + size / 2;
    flyState.r = size / 2;
    flyState.t = t;
  };

  const updateDoors = () => {
    progress = clamp((window.scrollY - introStart) / introDist, 0, 1);
    intro.style.setProperty('--p', ease(progress).toFixed(4));
    const open = progress >= 1;
    doors.classList.toggle('is-open', open);
    intro.classList.toggle('is-landed', open);
    updateFlyer();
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
  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { measure(); sizeParticles(); onScroll(); }, 120);
  });
  document.addEventListener('visibilitychange', () => updateDoors());

  /* =========================================================
     Pixels orbiting / trailing the photo (canvas)
     ========================================================= */
  const pCanvas = $('#particles');
  const pCtx = pCanvas.getContext('2d');
  const BRAND = ['#8b7bff', '#34d399', '#b3a8ff', '#7fe0bd', '#ffffff'];
  let particles = [];
  let palette = BRAND.slice();
  let pW = 0;
  let pH = 0;
  let pRunning = false;
  let pLast = 0;

  function sizeParticles() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    pW = pCanvas.clientWidth;
    pH = pCanvas.clientHeight;
    pCanvas.width = Math.round(pW * dpr);
    pCanvas.height = Math.round(pH * dpr);
    pCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function samplePhotoColours() {
    const img = new Image();
    img.src = 'photo.jpg';
    const take = () => {
      try {
        const c = document.createElement('canvas');
        c.width = c.height = 40;
        const x = c.getContext('2d');
        const side = Math.min(img.naturalWidth, img.naturalHeight);
        x.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) * 0.22, side, side, 0, 0, 40, 40);
        const data = x.getImageData(0, 0, 40, 40).data;
        const cols = [];
        for (let i = 0; i < 90; i++) {
          const a = Math.random() * Math.PI * 2;
          const d = Math.random() * 19;
          const px = Math.round(20 + Math.cos(a) * d);
          const py = Math.round(20 + Math.sin(a) * d);
          const o = (py * 40 + px) * 4;
          cols.push(`rgb(${data[o]},${data[o + 1]},${data[o + 2]})`);
        }
        palette = cols;
        particles.forEach((p) => { if (!p.brand) p.col = palette[(Math.random() * palette.length) | 0]; });
      } catch (e) { /* canvas unreadable (e.g. file://): keep brand colours */ }
    };
    if (img.complete && img.naturalWidth) take(); else img.addEventListener('load', take);
  }

  function makeParticles() {
    const n = window.innerWidth < 821 ? 70 : 130;
    const small = window.innerWidth < 821;
    particles = Array.from({ length: n }, () => {
      const brand = Math.random() < 0.25;
      return {
        a: Math.random() * Math.PI * 2,
        w: (0.35 + Math.random() * 0.9) * (Math.random() < 0.5 ? -1 : 1),
        r0: Math.random(),
        s: small ? 1.5 + Math.random() * 3 : 2 + Math.random() * 4.5,
        k: 0.05 + Math.random() * 0.15,
        th: Math.random(),
        brand,
        col: brand ? BRAND[(Math.random() * BRAND.length) | 0] : palette[(Math.random() * palette.length) | 0],
        x: null,
        y: null,
      };
    });
  }

  // how many pixels are out: a few at rest, a swarm mid-flight, none once landed
  const intensity = (t) => {
    if (t >= 1) return 0;
    const base = 0.35 + 0.65 * Math.sin(Math.PI * t);
    return t > 0.8 ? base * (1 - t) / 0.2 : base;
  };

  function particleFrame(now) {
    if (!pRunning) return;
    const dt = Math.min(0.05, (now - (pLast || now)) / 1000);
    pLast = now;
    pCtx.clearRect(0, 0, pW, pH);
    const { cx, cy, r, t } = flyState;
    const I = intensity(t);
    const follow = Math.min(1, dt * 60);
    for (const p of particles) {
      p.a += p.w * dt * (1 + 2.5 * I);
      const dist = r + 5 + p.r0 * (10 + 55 * I);
      const tx = cx + Math.cos(p.a) * dist;
      const ty = cy + Math.sin(p.a) * dist * 0.92;
      if (p.x === null) { p.x = tx; p.y = ty; }
      // lagging follow = pixels trail behind the photo while it moves
      p.x += (tx - p.x) * p.k * follow;
      p.y += (ty - p.y) * p.k * follow;
      const alpha = clamp((I - p.th * 0.9) * 3, 0, 1);
      if (alpha <= 0.01) continue;
      pCtx.globalAlpha = alpha;
      pCtx.fillStyle = p.col;
      pCtx.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s);
    }
    pCtx.globalAlpha = 1;
    requestAnimationFrame(particleFrame);
  }

  function setParticles(on) {
    if (reduceMotion || on === pRunning) return;
    pRunning = on;
    if (on) {
      pLast = 0;
      requestAnimationFrame(particleFrame);
    } else {
      pCtx.clearRect(0, 0, pW, pH);
    }
  }

  /* =========================================================
     Frontend demo: neutral wireframe tested like Playwright would
     (load, fill, submit, visual snapshot, accessibility, mobile)
     ========================================================= */
  const browser = $('#browser');
  const devices = $('#devices');
  const phoneBtn = $('#phoneBtn');
  const phoneTag = $('#phoneTag');
  const cursor = $('#cursor');
  const wf = $('#wf');
  const wfInput = $('#wfInput');
  const wfBtn = $('#wfBtn');
  const wfOk = $('#wfOk');
  const wfScan = $('#wfScan');
  const toast = $('#toast');
  const steps = $$('#steps li');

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
  const showToast = (text) => { toast.textContent = text; toast.classList.add('is-show'); };
  const hideToast = () => toast.classList.remove('is-show');

  const resetUI = () => {
    wf.classList.remove('is-loaded', 'is-a11y');
    wfInput.classList.remove('is-focus');
    wfInput.style.setProperty('--w', '0%');
    wfBtn.classList.remove('is-done', 'is-press');
    wfOk.classList.remove('is-show');
    wfScan.classList.remove('is-run');
    hideToast();
    steps.forEach((s) => s.classList.remove('is-done'));
    phoneBtn.classList.remove('is-done', 'is-press');
    phoneBtn.textContent = '';
    phoneTag.classList.remove('is-done');
  };
  const finalUI = () => {
    wf.classList.add('is-loaded');
    wfInput.style.setProperty('--w', '70%');
    wfBtn.classList.add('is-done');
    wfOk.classList.add('is-show');
    showToast('✓ 6 passed');
    steps.forEach((s) => s.classList.add('is-done'));
    phoneBtn.classList.add('is-done');
    phoneBtn.textContent = '✓';
    phoneTag.classList.add('is-done');
  };

  async function uiLoop(id) {
    const alive = () => running && id === runId;
    while (alive()) {
      resetUI();
      cursor.style.setProperty('--cx', `${Math.round(browser.clientWidth * 0.45)}px`);
      cursor.style.setProperty('--cy', `${Math.round(browser.clientHeight * 0.9)}px`);
      await sleep(500); if (!alive()) return;

      // 1. page loads: blocks appear one by one
      wf.classList.add('is-loaded');
      await sleep(700); if (!alive()) return;
      steps[0].classList.add('is-done'); showToast('✓ page loaded');

      // 2. fill the text box
      moveTo(wfInput, 0.35); await sleep(800); if (!alive()) return;
      hideToast(); click(); wfInput.classList.add('is-focus');
      for (let w = 10; w <= 70; w += 10) {
        wfInput.style.setProperty('--w', `${w}%`);
        await sleep(90); if (!alive()) return;
      }
      wfInput.classList.remove('is-focus'); steps[1].classList.add('is-done');

      // 3. submit
      moveTo(wfBtn, 0.5); await sleep(800); if (!alive()) return;
      click(); wfBtn.classList.add('is-press');
      await sleep(160); wfBtn.classList.remove('is-press');
      wfBtn.classList.add('is-done'); wfOk.classList.add('is-show');
      steps[2].classList.add('is-done'); showToast('✓ form submitted');
      await sleep(800); if (!alive()) return;

      // 4. visual regression: scan line, zero pixel diff
      hideToast();
      wfScan.classList.remove('is-run'); void wfScan.offsetWidth; wfScan.classList.add('is-run');
      await sleep(1050); if (!alive()) return;
      steps[3].classList.add('is-done'); showToast('✓ toHaveScreenshot · 0px diff');
      await sleep(900); if (!alive()) return;

      // 5. accessibility: focus order badges + outlines
      hideToast(); wf.classList.add('is-a11y');
      await sleep(900); if (!alive()) return;
      steps[4].classList.add('is-done'); showToast('✓ axe · 0 violations');
      await sleep(900); if (!alive()) return;
      wf.classList.remove('is-a11y');

      // 6. same flow on a mobile viewport
      moveTo(phoneBtn, 0.55); await sleep(850); if (!alive()) return;
      click(); phoneBtn.classList.add('is-press');
      await sleep(160); phoneBtn.classList.remove('is-press');
      phoneBtn.classList.add('is-done'); phoneBtn.textContent = '✓';
      phoneTag.classList.add('is-done');
      if (steps[5]) steps[5].classList.add('is-done');
      showToast('✓ 6 passed · 1.9s');
      await sleep(3000);
    }
  }

  /* =========================================================
     Backend demo: terminal -> psql query -> database icons
     ========================================================= */
  const termLines = $$('#term p');
  const typed = $('#term .typed');
  const backendStack = $('#backendStack');
  const dbBody = $('#db');
  const sql = $('#sql');
  const dbRows = $$('#db thead, #db tbody tr, #db .db-foot');
  const stackedQuery = window.matchMedia('(max-width: 820px), (max-height: 820px)');
  const SQL_KW = /\b(SELECT|FROM|JOIN|ON|WHERE|AND|AS|ORDER|BY)\b/g;
  const highlightSql = (text) =>
    text
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(SQL_KW, '<span class="kw">$1</span>')
      .replace(/\b(\d+)\b/g, '<span class="num">$1</span>');

  const dbIcons = {};
  $$('#dbRow .dbi').forEach((el) => { dbIcons[el.dataset.db] = el; });
  const setDb = (name, state, text) => {
    const el = dbIcons[name];
    if (!el) return;
    el.classList.toggle('is-active', state === 'active');
    el.classList.toggle('is-done', state === 'done');
    $('small', el).textContent = text;
  };
  const DB_DONE = { postgres: '3 checks ✓', oracle: '0 issues', snowflake: 'synced ✓', kafka: 'in order' };

  const resetTerm = () => {
    termLines.forEach((l) => l.classList.remove('is-on'));
    typed.textContent = '';
    backendStack.classList.remove('show-db');
    sql.textContent = '';
    dbBody.classList.remove('is-done');
    dbRows.forEach((r) => r.classList.remove('is-on'));
    Object.keys(dbIcons).forEach((k) => setDb(k, 'idle', 'idle'));
  };
  const finalTerm = () => {
    typed.textContent = typed.dataset.text;
    termLines.forEach((l) => l.classList.add('is-on'));
    sql.innerHTML = highlightSql(sql.dataset.sql);
    dbBody.classList.add('is-done');
    dbRows.forEach((r) => r.classList.add('is-on'));
    Object.keys(dbIcons).forEach((k) => setDb(k, 'done', DB_DONE[k]));
  };

  async function dbRun(alive) {
    if (stackedQuery.matches) {
      await sleep(1400); if (!alive()) return;
      backendStack.classList.add('show-db');
      await sleep(450); if (!alive()) return;
    } else {
      await sleep(500); if (!alive()) return;
    }
    setDb('postgres', 'active', 'querying…');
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
    setDb('postgres', 'done', DB_DONE.postgres);
    await sleep(300); if (!alive()) return;
    setDb('snowflake', 'active', 'syncing…');
    await sleep(900); if (!alive()) return;
    setDb('snowflake', 'done', DB_DONE.snowflake);
  }

  async function termLoop(id) {
    const alive = () => running && id === runId;
    while (alive()) {
      resetTerm();
      await sleep(500); if (!alive()) return;
      termLines[0].classList.add('is-on');
      for (const ch of typed.dataset.text) {
        if (!alive()) return;
        typed.textContent += ch;
        await sleep(45 + Math.random() * 40);
      }
      await sleep(450); if (!alive()) return;
      for (let i = 1; i < termLines.length; i++) {
        // lines 5 (kafka) and 6 (data integrity) hit Kafka and Oracle: light their icons while "running"
        if (i === 5) setDb('kafka', 'active', 'consuming…');
        if (i === 6) setDb('oracle', 'active', 'querying…');
        await sleep(i === 5 || i === 6 ? 650 : i >= termLines.length - 2 ? 420 : 300);
        if (!alive()) return;
        termLines[i].classList.add('is-on');
        if (i === 5) setDb('kafka', 'done', DB_DONE.kafka);
        if (i === 6) setDb('oracle', 'done', DB_DONE.oracle);
      }
      await dbRun(alive); if (!alive()) return;
      await sleep(3400);
    }
  }

  /* =========================================================
     CI/CD pipeline bar
     ========================================================= */
  const cicd = $('#cicd');
  const ciStages = $$('#cicdStages li:not(.cicd-track)');
  const ciStatus = $('#cicdStatus');
  // commit, build, unit, pact, staging, api·db, e2e, prod
  const CI_TIME = [500, 900, 800, 800, 1100, 1000, 1300, 1000];

  const resetCi = () => {
    ciStages.forEach((s) => s.classList.remove('is-run', 'is-done'));
    cicd.style.setProperty('--ci', '0');
    ciStatus.textContent = 'queued';
    ciStatus.classList.remove('is-ok');
  };
  const finalCi = () => {
    ciStages.forEach((s) => s.classList.add('is-done'));
    cicd.style.setProperty('--ci', '1');
    ciStatus.textContent = '✓ released';
    ciStatus.classList.add('is-ok');
  };

  async function ciLoop(id) {
    const alive = () => running && id === runId;
    while (alive()) {
      resetCi();
      await sleep(700); if (!alive()) return;
      for (let i = 0; i < ciStages.length; i++) {
        const name = ciStages[i].textContent.trim();
        cicd.style.setProperty('--ci', (i / (ciStages.length - 1)).toFixed(3));
        ciStages[i].classList.add('is-run');
        ciStatus.textContent = `running ${name}…`;
        await sleep(CI_TIME[i] || 800); if (!alive()) return;
        ciStages[i].classList.remove('is-run');
        ciStages[i].classList.add('is-done');
      }
      ciStatus.textContent = '✓ released · 6m 40s';
      ciStatus.classList.add('is-ok');
      await sleep(3200);
    }
  }

  /* ---------- Start / stop all intro animations ---------- */
  function setDemoRunning(on) {
    setParticles(on);
    if (reduceMotion || on === running) return;
    running = on;
    runId += 1;
    if (on) {
      uiLoop(runId);
      termLoop(runId);
      ciLoop(runId);
    }
  }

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
    finalCi();
    cursor.style.display = 'none';
  }
  sizeParticles();
  makeParticles();
  samplePhotoColours();
  measure();
  updateDoors();
  updateActive();
  const remeasure = () => { measure(); sizeParticles(); onScroll(); };
  window.addEventListener('load', remeasure);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(remeasure);
})();
