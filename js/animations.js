/* ── animations.js ── Scroll reveals, one count-up, and the ambient-motion switch. ──
   Loaded after main.js on public pages. Sensor panel, atmosphere scroll, carousel and
   form logic stay in main.js. If this file is missing or throws, every page is still
   complete: nothing is hidden until setup below has succeeded. */
(() => {
  const root = document.documentElement;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
  const DURATION = 620;
  const STEP = 80;        // ms between neighbours
  const MAX_SPREAD = 350; // cap on a whole group's stagger

  const REVEAL = [
    '.section > .container > .section-label',
    '.hw-pin > .container > .section-label',
    '.section > .container > .section-title',
    '.hw-pin > .container > .section-title',
    '.section > .container > .section-sub',
    '.hw-pin > .container > .section-sub',
    '.stat-grid > .stat-card',
    '.press-grid > .press-card',
    '.award-grid > .award-card',
    '.team-grid > .team-card',
    '.problem-strip',
    '.photo-carousel',
    '.contact-form',
    '.contact-aside',
    '.cta-block',
  ].join(',');

  const pending = new Set();
  let observer = null;

  function show(el, delay, animate) {
    if (!pending.delete(el)) return;
    if (observer) observer.unobserve(el);
    el.classList.remove('reveal-pending');
    if (!animate) return;
    // Web Animations leave nothing behind when done, so hover transforms keep working.
    el.animate(
      [{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }],
      { duration: DURATION, delay, easing: EASE, fill: 'backwards' }
    );
    el.querySelectorAll('[data-count-to]').forEach(n => countUp(n, delay));
  }

  function showAll() {
    [...pending].forEach(el => show(el, 0, false));
  }

  function initReveals() {
    if (!('IntersectionObserver' in window) || !Element.prototype.animate) return;

    observer = new IntersectionObserver(entries => {
      // Stagger only peers that arrive together, in document order.
      const groups = new Map();
      entries.filter(e => e.isIntersecting).forEach(e => {
        const key = e.target.parentElement;
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(e.target);
      });
      groups.forEach(els => {
        const step = Math.min(STEP, MAX_SPREAD / Math.max(els.length - 1, 1));
        els.forEach((el, i) => show(el, i * step, true));
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0 });

    // If the page has already been painted, never pull visible content away again.
    const painted = performance.getEntriesByType('paint').length > 0;
    const targets = [...document.querySelectorAll(REVEAL)];
    const onScreen = targets.map(el => {
      const r = el.getBoundingClientRect();
      return r.top < window.innerHeight && r.bottom > 0;
    });
    targets.forEach((el, i) => {
      if (painted && onScreen[i]) return;
      pending.add(el);
      el.classList.add('reveal-pending');
      observer.observe(el);
    });

    // Keyboard focus and in-page links must never land on something invisible.
    document.addEventListener('focusin', e => {
      const el = e.target.closest('.reveal-pending');
      if (el) show(el, 0, false);
    });
    const showHash = () => {
      const id = decodeURIComponent(location.hash.slice(1));
      const target = id && document.getElementById(id);
      if (!target) return;
      pending.forEach(el => { if (el.contains(target) || target.contains(el)) show(el, 0, false); });
    };
    window.addEventListener('hashchange', showHash);
    showHash();
    window.addEventListener('beforeprint', showAll);
  }

  /* Opt-in through data-count-to only. The markup keeps the real figure; screen readers
     get it throughout, and the original text is put back untouched at the end. */
  function countUp(el, delay) {
    const target = Number(el.dataset.countTo);
    const prefix = el.dataset.countPrefix || '';
    const finalText = el.textContent;
    if (!Number.isFinite(target)) return;

    const visual = document.createElement('span');
    visual.setAttribute('aria-hidden', 'true');
    const spoken = document.createElement('span');
    spoken.className = 'sr-only';
    spoken.textContent = finalText;
    visual.textContent = prefix + '0';
    el.replaceChildren(visual, spoken);

    const start = performance.now() + delay;
    const tick = now => {
      const p = Math.min(Math.max((now - start) / 1200, 0), 1);
      if (p >= 1 || reduce.matches) { el.textContent = finalText; return; }
      const eased = 1 - Math.pow(1 - p, 3);
      visual.textContent = prefix + Math.round(target * eased).toLocaleString('en-US');
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  /* ── Pause control for the looping background motion (WCAG 2.2.2) ── */
  const KEY = 'clearskies-motion';
  const store = {
    get() { try { return localStorage.getItem(KEY); } catch { return null; } },
    set(v) { try { localStorage.setItem(KEY, v); } catch { /* private mode: lasts for this page */ } },
  };

  function initToggle() {
    const home = document.querySelector('.footer-brand');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'motion-toggle';
    const apply = paused => {
      root.classList.toggle('motion-paused', paused);
      btn.textContent = paused ? 'Resume background motion' : 'Pause background motion';
    };
    btn.addEventListener('click', () => {
      const paused = !root.classList.contains('motion-paused');
      apply(paused);
      store.set(paused ? 'paused' : 'on');
    });
    apply(store.get() === 'paused');
    btn.hidden = reduce.matches;
    if (home) home.appendChild(btn);
    return Boolean(home) && btn;
  }

  function init() {
    try {
      const btn = initToggle();
      if (btn && !reduce.matches) root.classList.add('motion-on');
      if (!reduce.matches) initReveals();
      reduce.addEventListener('change', () => {
        if (reduce.matches) showAll();
        root.classList.toggle('motion-on', Boolean(btn) && !reduce.matches);
        if (btn) btn.hidden = reduce.matches;
      });
    } catch (err) {
      root.classList.remove('motion-on');
      showAll();
      console.error('ClearSkies motion disabled:', err);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
