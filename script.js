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
    trackFlyer(x, y, size, t);
  };

  /* ---------- Code glyphs trailing the flying photo (canvas) ---------- */
  const trail = $('#codeTrail');
  const tCtx = trail.getContext('2d');
  // keywords from the stack, coloured per language so they read on both halves
  const GLYPH_SETS = [
    { col: '#f59e0b', words: ['public', 'void', '@Test', 'class', 'import', 'static', 'final', 'new', 'assertEquals()', '@BeforeEach', 'List<>', 'throws'] }, // Java
    { col: '#10b981', words: ['given()', '.when()', '.then()', '.statusCode(200)', '.body()', '.get()', '.post()', '.log().all()', 'contentType(JSON)', '.extract()', 'baseURI'] }, // REST Assured
    { col: '#60a5fa', words: ['const', 'async', 'await', 'interface', 'type', 'readonly', '=>', 'Promise<>', 'test()', 'expect()', 'page.goto()', 'locator()'] }, // TypeScript
  ];
  const MAX_GLYPHS = 90;
  const fl = { cx: 0, cy: 0, r: 50, t: 0, px: null, py: null }; // live photo geometry
  let glyphs = [];
  let tW = 0;
  let tH = 0;
  let tRunning = false;
  let tLast = 0;
  let spawnAcc = 0;

  function sizeTrail() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    tW = trail.clientWidth;
    tH = trail.clientHeight;
    trail.width = Math.round(tW * dpr);
    trail.height = Math.round(tH * dpr);
    tCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    tCtx.textAlign = 'center';
    tCtx.textBaseline = 'middle';
  }

  function trackFlyer(x, y, size, t) {
    fl.cx = x + size / 2;
    fl.cy = y + size / 2;
    fl.r = size / 2;
    fl.t = t;
  }

  function spawnGlyph(dx, dy, moving) {
    // emerge from the back edge of the photo when moving, anywhere around it at rest
    const back = Math.atan2(-dy, -dx);
    // moderate fan behind the photo (~115°) with a short drift, so keywords stay close
    const ang = moving ? back + (Math.random() - 0.5) * 2 : Math.random() * Math.PI * 2;
    const rad = fl.r + 4 + Math.random() * 12;
    const speed = moving ? 22 + Math.random() * 38 : 10 + Math.random() * 16;
    const small = window.innerWidth < 821;
    const set = GLYPH_SETS[(Math.random() * GLYPH_SETS.length) | 0];
    glyphs.push({
      x: fl.cx + Math.cos(ang) * rad,
      y: fl.cy + Math.sin(ang) * rad,
      vx: Math.cos(ang) * speed,
      vy: Math.sin(ang) * speed - 10,
      life: moving ? 1.1 + Math.random() * 0.7 : 1.6 + Math.random() * 0.8,
      age: 0,
      size: (small ? 7.5 : 9) + Math.random() * (small ? 2 : 3),
      text: set.words[(Math.random() * set.words.length) | 0],
      col: set.col,
    });
    if (glyphs.length > MAX_GLYPHS) glyphs.shift();
  }

  function trailFrame(now) {
    if (!tRunning) return;
    const dt = Math.min(0.05, (now - (tLast || now)) / 1000);
    tLast = now;
    const dx = fl.px === null ? 0 : fl.cx - fl.px;
    const dy = fl.py === null ? 0 : fl.cy - fl.py;
    fl.px = fl.cx;
    fl.py = fl.cy;
    const moved = Math.hypot(dx, dy);
    const landing = fl.t >= 0.97;

    if (!landing) {
      // a gentle trickle at rest, a stream proportional to how far the photo moved
      spawnAcc += dt * 2.5 + Math.min(moved, 60) * 0.18;
      while (spawnAcc >= 1) { spawnAcc -= 1; spawnGlyph(dx, dy, moved > 0.5); }
    } else {
      spawnAcc = 0;
    }

    tCtx.clearRect(0, 0, tW, tH);
    glyphs = glyphs.filter((g) => (g.age += dt) < g.life);
    for (const g of glyphs) {
      g.x += g.vx * dt;
      g.y += g.vy * dt;
      g.vx *= 0.985;
      g.vy *= 0.985;
      const k = g.age / g.life;
      tCtx.globalAlpha = Math.min(1, g.age / 0.12) * (1 - k) * 0.9;
      tCtx.fillStyle = g.col;
      tCtx.font = `600 ${g.size.toFixed(1)}px "JetBrains Mono", ui-monospace, monospace`;
      tCtx.fillText(g.text, g.x, g.y);
    }
    tCtx.globalAlpha = 1;
    requestAnimationFrame(trailFrame);
  }

  function setTrail(on) {
    if (reduceMotion || on === tRunning) return;
    tRunning = on;
    if (on) {
      tLast = 0;
      fl.px = null;
      requestAnimationFrame(trailFrame);
    } else {
      glyphs = [];
      tCtx.clearRect(0, 0, tW, tH);
    }
  }

  // Door progress follows scroll through a smoother: it eases towards the
  // scroll target and is speed-capped, so even a fast flick opens gently.
  const DOOR_EASE = 0.22;   // seconds to cover ~63% of the remaining distance
  const DOOR_MAX_SPEED = 1.1; // max progress per second (full open >= ~0.9s)
  let doorTarget = 0;
  let doorShown = 0;
  let doorRaf = 0;
  let doorLast = 0;

  const doorStep = (now) => {
    const dt = Math.min(0.05, (now - (doorLast || now)) / 1000) || 0.016;
    doorLast = now;
    const diff = doorTarget - doorShown;
    const cap = DOOR_MAX_SPEED * dt;
    doorShown += clamp(diff * (1 - Math.exp(-dt / DOOR_EASE)), -cap, cap);
    if (Math.abs(doorTarget - doorShown) < 0.0008) doorShown = doorTarget;
    applyDoors();
    if (doorShown !== doorTarget) doorRaf = requestAnimationFrame(doorStep);
    else { doorRaf = 0; doorLast = 0; }
  };

  const updateDoors = () => {
    doorTarget = clamp((window.scrollY - introStart) / introDist, 0, 1);
    if (reduceMotion || !doorStarted) {
      doorShown = doorTarget;
      applyDoors();
      return;
    }
    if (!doorRaf) doorRaf = requestAnimationFrame(doorStep);
  };
  let doorStarted = false;

  // Countdown on the seam, mapped to how far the doors have parted
  const countdownEl = $('#countdown');
  const CD_STEPS = [[0.02, '3…'], [0.09, '2…'], [0.16, '1…'], [0.23, '✓ deploy']];
  let cdText = '';
  const updateCountdown = (p) => {
    if (!countdownEl || reduceMotion) return;
    let idx = -1;
    CD_STEPS.forEach(([from], i) => { if (p >= from) idx = i; });
    if (idx < 0 || p >= 0.5) { countdownEl.style.setProperty('--co', '0'); return; }
    const [from, text] = CD_STEPS[idx];
    const to = idx < CD_STEPS.length - 1 ? CD_STEPS[idx + 1][0] : 0.42;
    const local = clamp((p - from) / (to - from), 0, 1);
    if (text !== cdText) { cdText = text; countdownEl.textContent = text; }
    countdownEl.classList.toggle('is-go', idx === CD_STEPS.length - 1);
    const fade = p > 0.42 ? 1 - (p - 0.42) / 0.08 : 1;
    countdownEl.style.setProperty('--co', clamp(fade, 0, 1).toFixed(3));
    countdownEl.style.setProperty('--cs', (1.25 - 0.25 * Math.min(1, local * 3)).toFixed(3));
  };

  const applyDoors = () => {
    progress = doorShown;
    intro.style.setProperty('--p', ease(progress).toFixed(4));
    updateCountdown(progress);
    const open = progress >= 1;
    doors.classList.toggle('is-open', open);
    intro.classList.toggle('is-landed', open);
    if (open) landWatch(); // defined later; only called after init
    updateFlyer();
    setDemoRunning(!open && !document.hidden);
  };

  // Clicking (or Enter/Space on) the photo on the seam opens both halves
  const openDoors = () => {
    window.scrollTo({ top: introStart + introDist + 4, behavior: reduceMotion ? 'auto' : 'smooth' });
  };
  flyer.addEventListener('click', () => { if (!intro.classList.contains('is-landed')) openDoors(); });
  flyer.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && !intro.classList.contains('is-landed')) { e.preventDefault(); openDoors(); }
  });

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

  /* ---------- Smooth wheel scrolling (mouse / trackpad) ----------
     The wheel sets a target; the page glides towards it, so big wheel
     jumps and fast flicks scroll the sections gently. Touch, keyboard,
     scrollbar and anchor jumps stay native. */
  const SCROLL_EASE = 0.14;   // seconds to cover ~63% of the remaining distance
  const WHEEL_SPEED = 0.7;    // fraction of the native wheel distance
  let sTarget = window.scrollY;
  let sCur = window.scrollY;
  let sRaf = 0;
  let sLast = 0;
  let sSelf = false;
  const maxScroll = () => document.documentElement.scrollHeight - window.innerHeight;
  const smoothStep = (now) => {
    const dt = Math.min(0.05, (now - (sLast || now)) / 1000) || 0.016;
    sLast = now;
    sCur += (sTarget - sCur) * (1 - Math.exp(-dt / SCROLL_EASE));
    if (Math.abs(sTarget - sCur) < 0.5) sCur = sTarget;
    sSelf = true;
    window.scrollTo({ top: sCur, behavior: 'instant' });
    if (sCur !== sTarget) sRaf = requestAnimationFrame(smoothStep);
    else { sRaf = 0; sLast = 0; }
  };
  if (!reduceMotion && window.matchMedia('(pointer: fine)').matches) {
    window.addEventListener('wheel', (e) => {
      if (e.ctrlKey || e.defaultPrevented || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      if (navLinks && navLinks.classList.contains('open')) return;
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerHeight : 1;
      if (!sRaf) sCur = window.scrollY;
      sTarget = clamp(sTarget + e.deltaY * unit * WHEEL_SPEED, 0, maxScroll());
      if (!sRaf) sRaf = requestAnimationFrame(smoothStep);
    }, { passive: false });
    window.addEventListener('scroll', () => {
      // keep in sync when something else scrolls (keyboard, scrollbar, links)
      if (sSelf) { sSelf = false; return; }
      if (!sRaf) { sTarget = window.scrollY; sCur = sTarget; }
    }, { passive: true });
  }

  /* ---------- Scroll loop ---------- */
  let ticking = false;
  const onScroll = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => {
      updateDoors();
      updateActive();
      updateTimelines();
      landWatch();
      ticking = false;
    });
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  let resizeTimer = 0;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { measure(); sizeTrail(); onScroll(); }, 120);
  });
  document.addEventListener('visibilitychange', () => updateDoors());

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
    setTrail(on);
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

  /* =========================================================
     Scroll animations below the intro
     ========================================================= */
  const whenSeen = (els, fn, opts = { threshold: 0.35 }) => {
    if (!els.length) return;
    if (!('IntersectionObserver' in window) || reduceMotion) { els.forEach((el) => fn(el, true)); return; }
    const obs = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting) { obs.unobserve(e.target); fn(e.target, false); } });
    }, opts);
    els.forEach((el) => obs.observe(el));
  };

  // 1. Section headings: type a shell command, then reveal the real title
  const cmdHeads = $$('h2[data-cmd]');
  cmdHeads.forEach((h) => {
    const text = h.textContent;
    h.setAttribute('aria-label', text);
    h.innerHTML = '';
    const cmd = document.createElement('span');
    cmd.className = 'h-cmd';
    cmd.setAttribute('aria-hidden', 'true');
    cmd.innerHTML = '<b></b><i class="caret"></i>';
    const t = document.createElement('span');
    t.className = 'h-text';
    t.textContent = text;
    h.append(cmd, t);
  });
  whenSeen(cmdHeads, async (h, instant) => {
    if (instant) return;
    const out = $('.h-cmd b', h);
    const full = h.dataset.cmd;
    h.classList.add('is-typing');
    for (let i = 1; i <= full.length; i++) { out.textContent = full.slice(0, i); await sleep(42); }
    await sleep(450);
    h.classList.remove('is-typing');
    h.classList.add('is-typed');
  }, { threshold: 0.6 });

  // 2. Project cards: a "running" tag that flips to passed once the strip fills
  const projects = $$('.project');
  projects.forEach((card, i) => {
    const top = $('.project-top', card);
    const layer = $('.layer', card);
    if (!top || !layer) return;
    const tag = document.createElement('span');
    tag.className = 'run-tag';
    tag.dataset.time = `${(0.8 + ((i * 7) % 10) / 10 + i * 0.3).toFixed(1)}s`;
    tag.textContent = reduceMotion ? `passed · ${tag.dataset.time}` : 'running';
    if (reduceMotion) tag.classList.add('is-pass');
    layer.after(tag);
  });
  whenSeen(projects, (card, instant) => {
    const tag = $('.run-tag', card);
    if (!tag || instant) return;
    setTimeout(() => { tag.classList.add('is-pass'); tag.textContent = `passed · ${tag.dataset.time}`; }, 1450);
  }, { threshold: 0.3 });

  // 3. Experience timeline fills with scroll; each role ticks when the fill reaches it
  const timelines = $$('.timeline').map((tl) => {
    const fill = document.createElement('span');
    fill.className = 'tl-fill';
    fill.setAttribute('aria-hidden', 'true');
    tl.prepend(fill);
    return { tl, roles: $$('.role', tl) };
  });
  const updateTimelines = () => {
    const mark = window.innerHeight * 0.62;
    timelines.forEach(({ tl, roles }) => {
      const r = tl.getBoundingClientRect();
      const p = reduceMotion ? 1 : clamp((mark - r.top) / Math.max(1, r.height), 0, 1);
      tl.style.setProperty('--tl', p.toFixed(3));
      const reach = r.top + 8 + (r.height - 16) * p;
      roles.forEach((role) => {
        role.classList.toggle('is-passed', role.getBoundingClientRect().top + 35 <= reach + 1);
      });
    });
  };

  // 4. Skills: chips pop in one by one; a count of tools ticks up per group
  const countUp = (el, to, suffix = '', ms = 900) => {
    if (reduceMotion) { el.textContent = `${to}${suffix}`; return; }
    const start = performance.now();
    const step = (now) => {
      const k = clamp((now - start) / ms, 0, 1);
      el.textContent = `${Math.round(to * ease(k))}${suffix}`;
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  const groups = $$('.skill-group');
  groups.forEach((g) => {
    const chips = $$('.chips li', g);
    chips.forEach((li, i) => li.style.setProperty('--i', i));
    const h = $('h3', g);
    if (!h) return;
    const c = document.createElement('span');
    c.className = 'sg-count';
    c.dataset.n = chips.length;
    c.textContent = reduceMotion ? `${chips.length} tools` : '0 tools';
    h.append(c);
  });
  whenSeen(groups, (g, instant) => {
    const c = $('.sg-count', g);
    if (c && !instant) countUp(c, Number(c.dataset.n), ' tools', 700);
  }, { threshold: 0.3 });

  // About stats: count up once the photo has landed
  const statNums = $$('.stats strong[data-count]');
  let statsDone = false;
  const runStats = () => {
    if (statsDone) return;
    statsDone = true;
    statNums.forEach((el) => countUp(el, Number(el.dataset.count), el.dataset.suffix || '', 1100));
  };
  if (!reduceMotion) statNums.forEach((el) => { el.textContent = `0${el.dataset.suffix || ''}`; });
  const introEl = $('#top');
  const landWatch = () => { if (introEl && introEl.classList.contains('is-landed')) runStats(); };
  if (reduceMotion) runStats();

  // 5. Footer: type the test summary
  const summary = $('#testSummary');
  if (summary) {
    const full = summary.textContent.replace('✓', '').trim();
    whenSeen([summary], async (el, instant) => {
      if (instant) return;
      el.innerHTML = '<span></span><i class="caret"></i>';
      const out = el.firstChild;
      for (let i = 1; i <= full.length; i++) { out.textContent = full.slice(0, i); await sleep(28); }
      await sleep(250);
      el.innerHTML = `${full} <span class="ok">✓</span>`;
    }, { threshold: 1 });
  }

  // 6. Magnetic buttons on mouse/trackpad devices
  if (!reduceMotion && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    $$('.btn, .contact-link').forEach((el) => {
      el.classList.add('magnetic');
      const pull = el.classList.contains('contact-link') ? 0.12 : 0.28;
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        const x = clamp((e.clientX - (r.left + r.width / 2)) * pull, -10, 10);
        const y = clamp((e.clientY - (r.top + r.height / 2)) * pull * 1.2, -8, 8);
        el.style.setProperty('--mx', `${x.toFixed(1)}px`);
        el.style.setProperty('--my', `${y.toFixed(1)}px`);
      });
      el.addEventListener('pointerleave', () => {
        el.style.setProperty('--mx', '0px');
        el.style.setProperty('--my', '0px');
      });
    });
  }

  /* =========================================================
     Opening-screen extras
     ========================================================= */
  // Faint scrolling log behind the backend half (content doubled for a seamless loop)
  const logCol = $('#logCol');
  if (logCol) {
    const LOGS = [
      'INFO  GET  /health            200  4ms', 'INFO  POST /api/v1/items      201  38ms', 'DEBUG schema check            ok',
      'INFO  pact verify             12/12', 'INFO  kafka consumer          lag=0', 'WARN  retry 1/3               timeout',
      'INFO  retry ok                200', 'INFO  db pool                 8/20', 'INFO  GET  /api/v1/items/42   200  11ms',
      'DEBUG auth token              valid', 'INFO  e2e suite               passed', 'INFO  PUT  /api/v1/items/42   204  19ms',
      'INFO  contract                verified', 'DEBUG not_null                0 rows', 'INFO  DELETE /api/v1/items/9  204  9ms',
      'INFO  snowflake sync          done', 'INFO  build #1842             green', 'DEBUG 401 path                handled',
    ];
    const t0 = 9 * 3600 + 41 * 60;
    const lines = [];
    for (let i = 0; i < 48; i++) {
      const t = t0 + i * 7;
      const hh = String(Math.floor(t / 3600)).padStart(2, '0');
      const mm = String(Math.floor((t % 3600) / 60)).padStart(2, '0');
      const ss = String(t % 60).padStart(2, '0');
      lines.push(`${hh}:${mm}:${ss}  ${LOGS[(i * 5) % LOGS.length]}`);
    }
    logCol.textContent = `${lines.join('\n')}\n${lines.join('\n')}`;
  }

  // Demo cursor briefly glances towards the visitor's mouse over the frontend half
  const doorUi = $('.door-ui');
  if (doorUi && !reduceMotion && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    let glanceTimer = 0;
    const resetGlance = () => { cursor.style.setProperty('--gx', '0px'); cursor.style.setProperty('--gy', '0px'); };
    doorUi.addEventListener('pointermove', (e) => {
      const r = cursor.getBoundingClientRect();
      const dx = e.clientX - r.left;
      const dy = e.clientY - r.top;
      const d = Math.hypot(dx, dy) || 1;
      const pull = Math.min(34, d * 0.12);
      cursor.style.setProperty('--gx', `${((dx / d) * pull).toFixed(1)}px`);
      cursor.style.setProperty('--gy', `${((dy / d) * pull).toFixed(1)}px`);
      clearTimeout(glanceTimer);
      glanceTimer = setTimeout(resetGlance, 900);
    });
    doorUi.addEventListener('pointerleave', () => { clearTimeout(glanceTimer); resetGlance(); });
  }

  // Entrance: halves slide in from the edges, then the name pill types itself
  const pill = $('.name-pill');
  const typeInto = async (el, text, ms) => {
    const caret = document.createElement('i');
    caret.className = 'caret';
    el.textContent = '';
    el.append(caret);
    for (let i = 1; i <= text.length; i++) {
      el.textContent = text.slice(0, i);
      el.append(caret);
      await sleep(ms);
    }
    caret.remove();
  };
  const runEntrance = async () => {
    const root = document.documentElement;
    if (reduceMotion || window.scrollY > introStart + 10) { root.classList.remove('pre-enter'); return; }
    intro.classList.add('is-entering');
    root.classList.remove('pre-enter');
    const parts = pill ? [$('strong', pill), $('span', pill)].filter(Boolean) : [];
    const texts = parts.map((el) => el.textContent);
    parts.forEach((el) => { el.textContent = ''; });
    void intro.offsetWidth; // commit the off-screen start position
    await sleep(60);
    intro.classList.remove('is-entering');
    await sleep(850);
    for (let i = 0; i < parts.length; i++) await typeInto(parts[i], texts[i], 55);
  };

  /* ---------- Init ---------- */
  if (reduceMotion) {
    finalUI();
    finalTerm();
    finalCi();
    cursor.style.display = 'none';
  }
  sizeTrail();
  measure();
  updateDoors();
  doorStarted = true;
  updateActive();
  updateTimelines();
  landWatch();
  runEntrance();
  const remeasure = () => { measure(); sizeTrail(); onScroll(); };
  window.addEventListener('load', remeasure);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(remeasure);
})();
