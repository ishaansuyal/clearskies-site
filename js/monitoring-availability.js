/* ── monitoring-availability.js ── The availability curve, on the homepage and on Data Insights. ──
   Every `.av[data-src]` block on a page becomes one chart. Both pages read the same reviewed file
   (assets/data/monitoring-availability.json), never Firebase. Colours live in data-insights.css.
   The markup already holds the finished figures, so without this script the card still reads correctly. */
(() => {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (n, a, b) => Math.min(Math.max(n, a), b);
  const svg = (tag, attrs, parent) => {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(el);
    return el;
  };

  document.querySelectorAll('.av[data-src]').forEach(card => {
    fetch(new URL(card.dataset.src, document.baseURI))
      .then(r => { if (!r.ok) throw new Error(`status ${r.status}`); return r.json(); })
      .then(data => chart(card, data))
      .catch(err => {
        card.classList.add('is-plain');
        console.warn('Availability chart unavailable, showing the text version.', err.message);
      });
  });

  function chart(card, { thresholdMinutes: T, percent: P }) {
    const box = card.querySelector('.av-chart'), slider = card.querySelector('.av-control input');
    const value = card.querySelector('.av-value'), minutes = card.querySelector('.av-minutes');
    const lo = T[0], hi = T[T.length - 1], FLOOR = 70;
    const M = { l: 34, r: 8, t: 24, b: 32 };
    let pick = Number(slider.value), counting = 0, W = 0, H = 0, parts = null;
    const X = t => M.l + (t - lo) / (hi - lo) * (W - M.l - M.r);
    const Y = v => M.t + (100 - v) / (100 - FLOOR) * (H - M.t - M.b);

    function draw() {
      W = box.clientWidth; H = box.clientHeight;
      if (!W || !H) return;
      const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true' }); // the slider speaks for the chart
      [70, 80, 90, 100].forEach(v => {
        svg('line', { class: 'ch-grid', x1: M.l, x2: W - M.r, y1: Y(v), y2: Y(v) }, s);
        svg('text', { class: 'ch-label', x: M.l - 7, y: Y(v) + 3.5, 'text-anchor': 'end' }, s).textContent = `${v}%`;
      });
      [10, 20, 30, 40, 50, 60].forEach(t => {
        svg('text', { class: 'ch-label', x: X(t), y: H - M.b + 15, 'text-anchor': t === hi ? 'end' : 'middle' }, s).textContent = t;
      });
      svg('text', { class: 'ch-label', x: (M.l + W - M.r) / 2, y: H - 3, 'text-anchor': 'middle' }, s).textContent = 'Interruption tolerance (minutes)';
      // Steps, not slopes: each value holds until the next whole minute.
      let d = `M${X(lo)} ${Y(P[0])}`;
      T.slice(1).forEach((t, i) => { d += `H${X(t).toFixed(2)}V${Y(P[i + 1]).toFixed(2)}`; });
      svg('path', { class: 'ch-area', d: `${d}V${Y(FLOOR)}H${X(lo)}Z` }, s);
      svg('path', { class: 'ch-line', d, pathLength: 1 }, s);
      const g = svg('g', { class: 'ch-pick' }, s);
      const rule = svg('line', { class: 'ch-rule', y1: M.t, y2: Y(FLOOR) }, g);
      const dot = svg('circle', { class: 'ch-dot', r: 5 }, g);
      const tip = svg('g', { class: 'ch-tip' }, g);
      svg('rect', { x: -57, y: -10, width: 114, height: 19, rx: 3 }, tip);
      const words = svg('text', { y: 3.5 }, tip);
      box.replaceChildren(s);
      parts = { rule, dot, tip, words };
      move();
      const at = e => {
        const r = s.getBoundingClientRect();
        set(Math.round(lo + (e.clientX - r.left - M.l) / (W - M.l - M.r) * (hi - lo)));
      };
      s.addEventListener('pointermove', at);
      s.addEventListener('pointerdown', at);
    }
    function move() {
      if (!parts) return;
      const v = P[pick - lo], x = X(pick);
      parts.rule.setAttribute('x1', x); parts.rule.setAttribute('x2', x);
      parts.dot.setAttribute('cx', x); parts.dot.setAttribute('cy', Y(v));
      parts.tip.setAttribute('transform', `translate(${clamp(x, M.l + 57, W - M.r - 57)} 10)`);
      parts.words.textContent = `${pick} min · ${v.toFixed(2)}%`;
    }
    function set(t) {
      cancelAnimationFrame(counting);
      pick = clamp(t, lo, hi);
      const v = P[pick - lo].toFixed(2);
      value.textContent = `${v}%`;
      minutes.textContent = `${pick} min`;
      slider.value = pick;
      slider.setAttribute('aria-valuetext', `${pick} minutes, ${v} percent estimated monitoring availability`);
      move();
    }
    slider.addEventListener('input', () => set(Number(slider.value)));
    draw();
    set(pick);
    new ResizeObserver(() => { if (box.clientWidth !== W || box.clientHeight !== H) { card.classList.remove('av-in'); draw(); } }).observe(box);

    // Draw it in once, and only for someone who is watching it arrive on the first screen
    const r = card.getBoundingClientRect();
    if (reduce.matches || r.bottom < 0 || r.top > window.innerHeight) return;
    card.classList.add('av-in');
    setTimeout(() => card.classList.remove('av-in'), 1600);
    const end = P[pick - lo], start = performance.now() + 200;
    const tick = now => {
      const k = clamp((now - start) / 1000, 0, 1);
      if (k >= 1 || reduce.matches) { value.textContent = `${end.toFixed(2)}%`; return; }
      value.textContent = `${(FLOOR + (end - FLOOR) * (1 - Math.pow(1 - k, 3))).toFixed(2)}%`;
      counting = requestAnimationFrame(tick);
    };
    counting = requestAnimationFrame(tick);
  }
})();
