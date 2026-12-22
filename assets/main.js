// willyclayton.com: tabs, typewriter, theme, testimonials.
// Everything is plain DOM. With JavaScript off, every section still shows.
(() => {
  const root = document.documentElement;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------------- Tabs (hash routing) ---------------- */

  const TABS = ['home', 'work', 'projects', 'photos', 'about'];
  const TITLES = {
    home: 'Will Clayton',
    work: 'Work · Will Clayton',
    projects: 'Projects · Will Clayton',
    photos: 'Photography · Will Clayton',
    about: 'About · Will Clayton',
  };
  const panels = {};
  TABS.forEach((id) => { panels[id] = document.getElementById(id); });
  const nav = document.querySelector('.tabs');
  const tabLinks = Array.from(nav.querySelectorAll('a[data-tab]'));
  const ink = document.createElement('span');
  ink.className = 'ink';
  ink.setAttribute('aria-hidden', 'true');
  nav.prepend(ink);

  let current = null;

  // Browsers that support hidden="until-found" let Ctrl+F find text in closed tabs.
  const untilFound = 'onbeforematch' in document.body;

  function resolve(hash) {
    let id = '';
    try { id = decodeURIComponent((hash || '').replace(/^#/, '')); } catch (e) {}
    if (!id) return { tab: 'home', target: null };
    if (panels[id]) return { tab: id, target: null };
    const el = document.getElementById(id);
    if (!el) return { tab: 'home', target: null };
    const panel = el.closest('.panel');
    // Links outside the tabs (like "Skip to content") keep the current tab.
    if (!panel) return { tab: current || 'home', target: null, passthrough: true };
    return { tab: panel.id, target: el };
  }

  function setHidden(panel, hide) {
    if (!hide) panel.removeAttribute('hidden');
    else panel.setAttribute('hidden', untilFound ? 'until-found' : '');
  }

  function moveInk(instant) {
    const link = tabLinks.find((a) => a.dataset.tab === current);
    if (!link) return;
    if (instant) ink.style.transition = 'none';
    ink.style.width = link.offsetWidth + 'px';
    ink.style.transform = 'translateX(' + link.offsetLeft + 'px)';
    if (instant) {
      ink.getBoundingClientRect();
      ink.style.transition = '';
    }
  }

  // Tab change: children blur in one after another, and the title decodes.
  const GLYPHS = '01/\\_-=+*<>#';
  function scramble(el) {
    const text = el.dataset.text || (el.dataset.text = el.textContent);
    if (reduceMotion.matches) { el.textContent = text; return; }
    const start = performance.now();
    const dur = 420;
    const frame = (now) => {
      const p = Math.min(1, (now - start) / dur);
      const fixed = Math.floor(p * text.length);
      el.textContent = text.slice(0, fixed) + [...text.slice(fixed)].map((c) => (c === ' ' ? ' ' : GLYPHS[Math.floor(Math.random() * GLYPHS.length)])).join('');
      if (p < 1) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
  function stagger(panel) {
    Array.from(panel.children).forEach((child, i) => {
      child.style.setProperty('--i', Math.min(i, 10));
    });
    panel.classList.remove('entering');
    void panel.offsetWidth;
    panel.classList.add('entering');
    const t = panel.querySelector('.scr');
    if (t) scramble(t);
  }

  function show(hash, opts) {
    const o = opts || {};
    const { tab, target, passthrough } = resolve(hash);
    if (passthrough && !o.initial) return;
    const changed = tab !== current;
    const panel = panels[tab];
    const focusEl = target || panel.querySelector('h1, h2');
    // Find-in-page (Ctrl+F) opens a tab itself and scrolls to the match: don't fight it.
    const quiet = o.initial || o.fromFind;
    const useVT = false; // our own blur-in replaces the browser crossfade

    const swap = () => {
      TABS.forEach((id) => setHidden(panels[id], id !== tab));
      tabLinks.forEach((a) => {
        if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page');
        else a.removeAttribute('aria-current');
      });
      current = tab;
      document.title = TITLES[tab];
      // Inside a view transition the marker jumps and the transition animates it.
      moveInk(o.initial || useVT);
      if (target) target.scrollIntoView({ block: 'start' });
      else if (!quiet) window.scrollTo(0, 0);
      if (changed && !quiet) stagger(panel);
    };

    const settle = () => {
      if (!quiet && focusEl) {
        // Move focus to the new heading so keyboard and screen reader users land there.
        if (!focusEl.hasAttribute('tabindex')) focusEl.setAttribute('tabindex', '-1');
        focusEl.focus({ preventScroll: true });
      }
      if (tab === 'home') typer.resume();
      else typer.hold();
    };

    if (useVT) {
      document.startViewTransition(swap).updateCallbackDone.then(settle, settle);
    } else {
      swap();
      settle();
    }
  }

  if (untilFound) {
    TABS.forEach((id) => {
      panels[id].addEventListener('beforematch', () => {
        // Following a link into this tab also fires this event. The URL already
        // points here in that case, and the hashchange handler takes care of it.
        if (location.hash && resolve(location.hash).tab === id) return;
        // Otherwise it's a Ctrl+F match: show the tab without adding history.
        history.replaceState(null, '', '#' + id);
        show('#' + id, { fromFind: true });
      });
    });
  }

  /* ---------------- Typewriter ---------------- */

  const typer = (() => {
    const heading = document.querySelector('.type');
    const typedEl = heading.querySelector('.typed');
    const restEl = heading.querySelector('.rest');
    const toggle = document.querySelector('.type-toggle');
    const NAME = 'Will.';
    // Typed in order after the name, then it settles back on the name and stops.
    // Lines can wrap: the reserved height fits two lines on desktop and three on phones.
    const lines = [
      'a solutions engineer.',
      'based in Chicago.',
      'a photographer.',
      'a really really amateur photographer.',
      NAME,
    ];
    const scenes = ['engineer', 'chicago', 'camera', 'oops', 'name'];
    const hero = heading.closest('.hero');
    const BASE = 55;      // ms per character, plus up to JITTER of randomness
    const JITTER = 45;
    const PUNCT = 260;    // a beat after punctuation
    const ERASE = 30;
    const HOLD = 1300;    // how long each line stays up
    const FIRST = 1500;   // how long the name stays up before the first line

    let timer = 0;
    let pending = null;
    let started = false;
    let finished = false;
    let paused = false;
    let onHome = false;

    // [typed][caret][invisible rest]: the rest holds its space so lines never reflow.
    const afterEl = heading.querySelector('.after');
    function render(text, i) {
      typedEl.textContent = text.slice(0, i);
      if (afterEl) afterEl.textContent = '';
      restEl.textContent = text.slice(i);
    }
    // Caret in the middle of visible text, for edits like "a golfer." -> "an OK golfer."
    function renderMid(before, after) {
      typedEl.textContent = before;
      afterEl.textContent = after;
      restEl.textContent = '';
    }
    function setToggle(label, aria) {
      if (!toggle) return;
      toggle.textContent = label;
      toggle.setAttribute('aria-label', aria);
    }
    const blocked = () => paused || document.hidden || !onHome;
    // One pending step at a time; nothing runs while paused, hidden or on another tab.
    function at(ms, fn) {
      clearTimeout(timer);
      pending = fn;
      if (!blocked()) timer = setTimeout(() => { pending = null; fn(); }, ms);
    }
    const pace = (ch) => (/[.,!?]/.test(ch) ? PUNCT : BASE + Math.random() * JITTER);
    const common = (a, b) => { let k = 0; while (k < a.length && a[k] === b[k]) k += 1; return k; };

    function type(text, i, then) {
      render(text, i);
      heading.classList.add('typing');
      if (i < text.length) at(pace(text[i - 1] || ''), () => type(text, i + 1, then));
      else { heading.classList.remove('typing'); then(); }
    }
    function erase(text, i, stop, then) {
      render(text, i);
      heading.classList.add('typing');
      if (i > stop) at(ERASE, () => erase(text, i - 1, stop, then));
      else then();
    }
    function next(prev, n) {
      const text = lines[n];
      hero.dataset.scene = scenes[n];
      // Only delete back to what the two lines share ("a "), like a person would.
      const k = common(prev, text);
      const done = () => {
        if (n === lines.length - 1) finish();
        else at(HOLD, () => next(text, n + 1));
      };
      // If the new line is the old one with words added in the middle, move the
      // caret back and insert them instead of deleting ("a golfer." -> "an OK golfer.").
      let ik = k;
      let tail = prev.slice(ik);
      let insert = text.slice(ik, text.length - tail.length);
      // Insert before the existing space, not after it, so the new words never
      // run into the next one ("amateurphotographer.") and overflow on phones.
      if (insert.endsWith(' ') && prev[ik - 1] === ' ') {
        ik -= 1;
        tail = prev.slice(ik);
        insert = text.slice(ik, text.length - tail.length);
      }
      if (afterEl && tail && insert && text.endsWith(tail)) {
        const k = ik;
        heading.classList.add('typing');
        const back = (i) => {
          renderMid(prev.slice(0, i), prev.slice(i));
          if (i > k) at(45, () => back(i - 1));
          else at(250, () => ins(1));
        };
        const ins = (j) => {
          renderMid(text.slice(0, k + j), tail);
          if (j < insert.length) at(pace(insert[j - 1]), () => ins(j + 1));
          else { heading.classList.remove('typing'); render(text, text.length); done(); }
        };
        return back(prev.length);
      }
      erase(prev, prev.length, k, () => at(200, () => type(text, k, done)));
    }

    function finish() {
      if (finished) return;
      clearTimeout(timer);
      pending = null;
      finished = true;
      hero.dataset.scene = 'name';
      render(NAME, NAME.length);
      heading.classList.remove('typing');
      heading.classList.add('done');
      setToggle('replay', 'Replay the typing animation');
    }
    function start() {
      started = true;
      finished = false;
      paused = false;
      heading.classList.remove('done');
      render(NAME, NAME.length);
      setToggle('pause', 'Pause the typing animation');
      at(FIRST, () => next(NAME, 0));
    }

    if (toggle) {
      toggle.addEventListener('click', () => {
        if (finished) start();
        else if (paused) {
          paused = false;
          setToggle('pause', 'Pause the typing animation');
          if (pending) at(200, pending);
        } else {
          paused = true;
          clearTimeout(timer);
          heading.classList.remove('typing');
          setToggle('play', 'Resume the typing animation');
        }
      });
    }

    // Any tap, click or key press (other than on the pause button) finishes it at once.
    const skip = (e) => {
      if (!started || finished || (toggle && toggle.contains(e.target))) return;
      finish();
    };
    document.addEventListener('pointerdown', skip);
    document.addEventListener('keydown', skip);
    reduceMotion.addEventListener('change', (e) => { if (e.matches) finish(); });
    // Don't type in a background tab; pick up where it left off on return.
    document.addEventListener('visibilitychange', () => {
      if (finished) return;
      if (document.hidden) clearTimeout(timer);
      else if (pending) at(300, pending);
    });

    return {
      // Called whenever the Home tab is shown: play once per page load.
      resume() {
        onHome = true;
        if (reduceMotion.matches) return finish();
        if (!started) return start();
        if (finished) return;
        if (pending) at(250, pending);
      },
      // Called when another tab is shown.
      hold() {
        onHome = false;
        clearTimeout(timer);
      },
    };
  })();

  /* ---------------- Theme toggle ---------------- */

  const themeBtn = document.querySelector('.theme');
  const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
  const metaThemes = document.querySelectorAll('meta[name="theme-color"]');

  function effectiveTheme() {
    return root.dataset.theme || (darkQuery.matches ? 'dark' : 'light');
  }
  function syncThemeUI() {
    const t = effectiveTheme();
    themeBtn.setAttribute('aria-label', t === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
    metaThemes.forEach((m) => m.setAttribute('content', t === 'dark' ? '#0b0b0c' : '#ffffff'));
  }
  themeBtn.addEventListener('click', () => {
    const next = effectiveTheme() === 'dark' ? 'light' : 'dark';
    root.dataset.theme = next;
    try { localStorage.setItem('theme', next); } catch (e) {}
    syncThemeUI();
  });
  darkQuery.addEventListener('change', syncThemeUI);
  syncThemeUI();

  const clock = document.querySelector('.city time');
  const chicago = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Chicago', hourCycle: 'h23', hour: '2-digit', minute: '2-digit'
  });
  function tick() {
    const local = chicago.format(new Date());
    const hour = Number(local.slice(0, 2));
    clock.textContent = local;
    clock.parentElement.classList.toggle('after-dark', hour < 6 || hour >= 19);
  }
  tick();
  setInterval(tick, 15000);

  // Keep the preview in the empty margin, away from project descriptions.
  const preview = document.createElement('img');
  preview.className = 'peek';
  preview.alt = '';
  document.body.append(preview);
  const canPreview = matchMedia('(hover: hover) and (pointer: fine) and (min-width: 1100px) and (prefers-reduced-motion: no-preference)');
  const hidePreview = () => preview.classList.remove('visible');
  document.querySelectorAll('.proj > summary').forEach(summary => {
    const shot = summary.parentElement.querySelector('.shot img');
    if (!shot) return;
    summary.addEventListener('pointermove', e => {
      if (!canPreview.matches || summary.parentElement.open || e.pointerType === 'touch') return hidePreview();
      if (preview.src !== shot.src) preview.src = shot.src;
      const box = summary.getBoundingClientRect();
      const width = Math.min(310, box.left - 30, innerWidth - box.right - 30);
      if (width < 135) return hidePreview();
      preview.style.width = width + 'px';
      preview.style.left = (e.clientX < innerWidth / 2 ? box.right + 14 : box.left - width - 14) + 'px';
      preview.style.top = Math.max(8, Math.min(innerHeight - width * .625 - 12, e.clientY - width * .3125)) + 'px';
      preview.classList.add('visible');
    });
    summary.addEventListener('pointerleave', hidePreview);
    summary.addEventListener('click', hidePreview);
  });
  ['scroll', 'resize', 'hashchange', 'keydown', 'blur'].forEach(event => window.addEventListener(event, hidePreview));
  canPreview.addEventListener('change', hidePreview);
  preview.addEventListener('error', hidePreview);

  /* ---------------- Testimonials: one at a time ---------------- */

  const quotes = document.querySelector('.quotes');
  if (quotes) {
    const items = Array.from(quotes.querySelectorAll('.quote-list li'));
    const list = quotes.querySelector('.quote-list');
    const controls = document.createElement('div');
    controls.className = 'deck-controls';
    controls.innerHTML = '<button type="button">another one</button>';
    list.after(controls);
    list.setAttribute('aria-live', 'polite');
    let i = Math.floor(Math.random() * items.length);
    const render = () => {
      items.forEach((li, n) => li.classList.toggle('on', n === i));
    };
    controls.querySelector('button').addEventListener('click', () => {
      i = (i + 1) % items.length;
      render();
    });
    quotes.classList.add('deck');
    render();
  }

  /* ---------------- Start ---------------- */

  window.addEventListener('hashchange', () => show(location.hash));
  window.addEventListener('resize', () => moveInk(true));
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => moveInk(true));
  show(location.hash, { initial: true });
})();

// Georgia Tech rows: every click sends a yellow jacket floating up the screen.
(() => {
  // Swap assets/buzz.png for any image (same name) to change what flies up.
  const IMG = '<img src="/assets/buzz.png" alt="" width="64" height="64">';
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  document.querySelectorAll('summary[data-buzz]').forEach((s) => {
    s.addEventListener('click', (e) => {
      if (reduce.matches) return;
      const x = e.clientX || s.getBoundingClientRect().left + 40;
      const y = e.clientY || s.getBoundingClientRect().top + 20;
      const bee = document.createElement('span');
      bee.className = 'buzz';
      bee.innerHTML = IMG;
      bee.style.left = x + 'px';
      bee.style.top = y + 'px';
      bee.style.setProperty('--drift', (Math.random() * 160 - 80).toFixed(0) + 'px');
      bee.style.setProperty('--spin', (Math.random() * 40 - 20).toFixed(0) + 'deg');
      bee.style.setProperty('--dur', (1.6 + Math.random() * .8).toFixed(2) + 's');
      document.body.append(bee);
      bee.addEventListener('animationend', () => bee.remove());
    });
  });
})();

// About: "reach out" links appear one at a time when the line scrolls into view.
(() => {
  const reach = document.querySelector('.reach');
  if (!reach || !('IntersectionObserver' in window)) return;
  let split = null;
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting && split) split();
      reach.classList.toggle('shown', e.isIntersecting);
    });
  }, { threshold: 0.6 });
  io.observe(reach);

  // Split the highlighted sentence into one mark per rendered line, so the
  // highlighter sweeps line 1, lifts, then sweeps line 2, at a steady speed.
  const p = reach.querySelector('.hl') && reach.querySelector('.hl').parentElement;
  if (!p) return;
  const text = p.textContent.trim();
  const SPEED = 0.0055; // seconds per pixel (about 1.9s across a phone-width line)
  let lastW = 0;
  split = () => {
    const w = p.clientWidth;
    if (!w || w === lastW) return; // hidden tab: wait until it's on screen
    lastW = w;
    p.innerHTML = text.split(' ').map((t) => `<span>${t}</span>`).join(' ');
    const lines = [];
    let top = null;
    p.querySelectorAll('span').forEach((s) => {
      if (s.offsetTop !== top) { lines.push([]); top = s.offsetTop; }
      lines[lines.length - 1].push(s.textContent);
    });
    p.innerHTML = lines.map((l) => `<mark class="hl">${l.join(' ')}</mark>`).join(' ');
    let at = 0.4;
    p.querySelectorAll('.hl').forEach((m) => {
      const d = Math.max(0.7, m.getBoundingClientRect().width * SPEED);
      m.style.setProperty('--w', at.toFixed(2) + 's');
      m.style.setProperty('--d', d.toFixed(2) + 's');
      at += d + 0.25; // pen lift between lines
    });
    reach.style.setProperty('--links', (at + 0.2).toFixed(2) + 's');
  };
  split();
  let t;
  window.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(split, 150); });
  if (document.fonts) document.fonts.ready.then(() => { lastW = 0; split(); });
})();
