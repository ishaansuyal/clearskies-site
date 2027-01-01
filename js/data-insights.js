/* ── data-insights.js ── The dashboard on data-insights.html. ──
   Reads reviewed, static totals from assets/data/. It never touches Firebase. Plain SVG and HTML, no charting
   library; colours live in data-insights.css. The markup holds the same figures as text and tables, so if this
   script or a data file is unavailable the page still says what matters.
   Everything behind "See additional statistics" is in data-explorer.js, which loads on request. */
(() => {
  const page = document.querySelector('.di-page');
  if (!page) return;

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const $ = id => document.getElementById(id);
  const clamp = (n, a, b) => Math.min(Math.max(n, a), b);
  const num = n => n.toLocaleString('en-US');
  const share = (n, all) => `${(100 * n / all).toFixed(2)}%`;
  const NS = 'http://www.w3.org/2000/svg';
  const svg = (tag, attrs, parent, text) => {
    const el = document.createElementNS(NS, tag);
    for (const k in attrs) el.setAttribute(k, attrs[k]);
    if (text !== undefined) el.textContent = text;
    if (parent) parent.appendChild(el);
    return el;
  };
  const html = (tag, cls, parent, text) => {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined) el.textContent = text;
    if (parent) parent.appendChild(el);
    return el;
  };

  /* ══════════════ Shared: tooltip, arrow keys, entrance ══════════════ */
  const tip = html('div', 'di-tip', document.body);
  tip.setAttribute('aria-hidden', 'true'); // each mark carries the same words in its own label
  let tipFor = null;
  function showTip(el, lines) {
    tipFor = el;
    const home = el.closest('dialog') || document.body; // an open pop-up covers everything outside it
    if (tip.parentNode !== home) home.append(tip);
    tip.replaceChildren();
    lines.filter(Boolean).forEach((t, i) => html(i ? 'span' : 'strong', '', tip, t));
    const a = (el.querySelector('i, .hit, circle') || el).getBoundingClientRect();
    const w = tip.offsetWidth, h = tip.offsetHeight, edge = 8;
    const x = clamp(a.left + a.width / 2 - w / 2, edge, document.documentElement.clientWidth - w - edge);
    const above = a.top - h - 10;
    const y = above > 62 + edge ? above : Math.min(a.bottom + 10, window.innerHeight - h - edge);
    tip.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    tip.classList.add('is-on');
  }
  function hideTip() { tipFor = null; tip.classList.remove('is-on'); }
  window.addEventListener('scroll', () => { if (tipFor) hideTip(); }, { passive: true, capture: true });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') hideTip(); });
  document.addEventListener('pointerdown', e => { if (tipFor && !tipFor.contains(e.target)) hideTip(); });

  /* One tab stop per chart. `step(key, index)` says where an arrow key leads. */
  function marks(els, words, step) {
    els.forEach((el, i) => {
      el.tabIndex = i ? -1 : 0;
      const open = () => showTip(el, words(i));
      el.addEventListener('pointerenter', open);
      el.addEventListener('click', open);
      el.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') hideTip(); });
      el.addEventListener('focus', () => {
        els.forEach(q => { q.tabIndex = q === el ? 0 : -1; });
        requestAnimationFrame(() => { if (document.activeElement === el) open(); }); // after any scrolling into view
      });
      el.addEventListener('blur', hideTip);
      el.addEventListener('keydown', e => {
        const to = e.key === 'Home' ? 0 : e.key === 'End' ? els.length - 1 : step(e.key, i);
        if (to === undefined) return;
        e.preventDefault();
        if (els[to]) els[to].focus();
      });
    });
  }
  const line = (key, i) => ({ ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1 }[key]);

  function enter(el, ms) {
    el.classList.add('is-drawn');
    if (reduce.matches || !('IntersectionObserver' in window) || el.closest('dialog')) return;
    el.classList.add('di-wait');
    const go = animate => {
      seen.disconnect();
      if (!el.classList.replace('di-wait', 'di-in')) return;
      if (animate) setTimeout(() => el.classList.remove('di-in'), ms); else el.classList.remove('di-in');
    };
    const seen = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) go(true); }, { rootMargin: '0px 0px -5% 0px' });
    seen.observe(el);
    el.addEventListener('focusin', () => go(false), { once: true });
    window.addEventListener('beforeprint', () => go(false), { once: true });
  }

  /* Small "i" buttons: the words live in the markup, so screen readers get them without the pop-up */
  document.querySelectorAll('.di-i').forEach(b => {
    const note = $(b.getAttribute('aria-describedby'));
    const open = () => showTip(b, [b.dataset.title, ...note.textContent.split('\n').map(s => s.trim())]);
    b.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') open(); });
    b.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && document.activeElement !== b) hideTip(); });
    b.addEventListener('focus', open);
    b.addEventListener('click', open);
    b.addEventListener('blur', hideTip);
  });

  /* A row of buttons where one is chosen */
  function choice(parent, label, names, onPick, start = 0) {
    const row = html('div', 'di-modes', parent);
    row.setAttribute('role', 'group'); row.setAttribute('aria-label', label);
    const buttons = names.map((n, i) => {
      const b = html('button', '', row, n);
      b.type = 'button';
      b.addEventListener('click', () => pick(i));
      return b;
    });
    function pick(i) {
      hideTip();
      buttons.forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
      onPick(i);
    }
    pick(start);
    return row;
  }
  /* A row of independent on/off buttons, each with a line sample that doubles as the legend */
  function toggles(parent, label, items, onChange) {
    const row = html('div', 'di-toggles', parent), on = {};
    row.setAttribute('role', 'group'); row.setAttribute('aria-label', label);
    items.forEach(([key, name, start = true]) => {
      on[key] = start;
      const b = html('button', '', row);
      b.type = 'button';
      html('i', `k-${key}`, b); b.append(name);
      b.setAttribute('aria-pressed', String(start));
      b.addEventListener('click', () => { on[key] = !on[key]; b.setAttribute('aria-pressed', String(on[key])); hideTip(); onChange(); });
    });
    return on;
  }
  /* An SVG that is drawn at its real size and redrawn when that changes.
     `draw(s, W, H)` may return { els, words } to make parts of it inspectable. */
  function canvas(parent, H, label, draw) {
    const box = html('div', 'di-canvas', parent);
    if (H) box.style.height = `${H}px`; // otherwise the card's own layout sets the height
    const fixed = H;
    let W = 0;
    function render() {
      W = box.clientWidth; H = fixed || box.clientHeight;
      if (!W || !H) return;
      const s = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'group', 'aria-label': label });
      const m = draw(s, W, H);
      box.replaceChildren(s);
      if (m) marks(m.els, m.words, line);
    }
    new ResizeObserver(() => { if (box.clientWidth !== W || (!fixed && box.clientHeight !== H)) { hideTip(); render(); } }).observe(box);
    render();
    return render;
  }
  const rows = (s, ticks, Y, x1, x2, fmt) => ticks.forEach(v => {
    svg('line', { class: 'ch-grid', x1, x2, y1: Y(v), y2: Y(v) }, s);
    svg('text', { class: 'ch-label', x: x1 - 7, y: Y(v) + 3.5, 'text-anchor': 'end' }, s, fmt(v));
  });
  const niceTop = v => { const p = 10 ** Math.floor(Math.log10(v)); return [1, 1.5, 2, 3, 4, 5, 6, 8, 10].find(k => k * p >= v) * p; };
  const band = v => `c-${v < 1 ? 1 : v < 2 ? 2 : v < 4 ? 3 : v < 8 ? 4 : v < 12 ? 5 : 6}`; // concentration colour class

  
  /* ══════════════ Files ══════════════ */
  const load = name => fetch(new URL(`${page.dataset.src}${name}`, document.baseURI)).then(r => { if (!r.ok) throw new Error(`status ${r.status}`); return r.text(); });
  const texts = {};
  const csvText = name => (texts[name] ||= load(`analysis/${name}.csv`));
  /* Our own files: a header row, commas, quotes only where needed. Numbers become numbers. */
  async function csv(name) {
    const [head, ...body] = (await csvText(name)).trim().split('\n').map(l => [...l.matchAll(/("(?:[^"]|"")*"|[^,]*)(?:,|$)/g)].slice(0, -1).map(m => m[1].replace(/^"|"$/g, '').replace(/""/g, '"')));
    return body.map(r => Object.fromEntries(head.map((h, i) => [h, r[i] !== '' && !Number.isNaN(Number(r[i])) ? Number(r[i]) : r[i] ?? ''])));
  }

  /* ══════════════ Calendar ══════════════ */
  function calendar(C) {
    const root = document.getElementById('di-calendar');
    const grid = root.querySelector('.di-grid'), legend = root.querySelector('.di-legend');
    const modesEl = root.querySelector('.di-modes'), caption = $('i-cal');
    const DAY = 864e5;
    const parse = s => Date.parse(`${s}T00:00:00Z`); // whole dates, so no time-zone drift
    const iso = t => new Date(t).toISOString().slice(0, 10);
    const say = (t, o) => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...o }).format(t);
    const first = parse(C.firstDay), last = parse(C.lastDay);
    const from = parse(C.display[0]), to = parse(C.display[1]), legacyEnd = parse(C.legacyPeriod[1]);
    const origin = from - new Date(from).getUTCDay() * DAY; // the Sunday the first column starts on
    const weeks = Math.floor((to - origin) / (7 * DAY)) + 1;
    const range = ([a, b], unit) => `${a}–${b}${unit}`;

    const days = [];
    for (let t = from; t <= to; t += DAY) {
      const i = Math.round((t - first) / DAY), inside = t >= first && t <= last;
      const volume = inside ? C.dailyVolumeBand[i] : 0;
      const week = iso(t - new Date(t).getUTCDay() * DAY);
      days.push({
        t, col: Math.floor((t - origin) / (7 * DAY)), row: new Date(t).getUTCDay(), volume,
        kind: !inside ? 'outside' : volume ? 'data' : 'missing',
        legacy: inside && t <= legacyEnd,
        coverage: C.weeklyCoverageBand[week] || 0,
      });
    }
    const outside = d => (d.t > last ? 'After this data export ended' : 'Before records began');

    const MODES = [
      { name: 'Activity', tone: 'activity', caption: 'Days with at least one record, not a full set. The first 30 days are an earlier, legacy format.',
        level: () => 'lv-4',
        words: () => ['Activity recorded', 'Historical monitoring data'],
        keys: [['lv-4', 'Data recorded']] },
      { name: 'Volume', tone: 'activity', caption: 'Records per day. The periods reported at different rates, and more records does not mean better monitoring or more radon.',
        level: d => `lv-${[0, 1, 2, 4][d.volume]}`,
        words: d => [`${range(C.volumeBands[d.volume - 1], '')} records`, d.legacy ? 'Legacy reporting period' : 'Standard reporting period'],
        keys: C.volumeBands.map((b, i) => [`lv-${[1, 2, 4][i]}`, `${range(b, '')} records`]) },
      { name: 'Coverage', tone: 'coverage', caption: 'Share of expected 10-minute windows with a valid reading, one shade per week. Legacy records are not included.',
        level: d => (d.legacy ? 'lv-legacy' : `lv-${d.coverage}`),
        words: d => (d.legacy ? ['Data recorded', 'Legacy records are not part of coverage'] : [`${range(C.coverageBands[d.coverage - 1], '%')} coverage this week`, 'All standard streams together']),
        keys: [...C.coverageBands.map((b, i) => [`lv-${i + 1}`, range(b, '%')]), ['lv-legacy', 'Legacy, not included']] },
    ];
    const COMMON = [['lv-missing', 'No recorded data'], ['lv-outside', 'Outside the period']];
    let mode = MODES[0];
    const words = d => (d.kind === 'outside' ? [outside(d)] : d.kind === 'missing' ? ['No recorded data'] : mode.words(d));
    const date = d => say(d.t, { month: 'long', day: 'numeric', year: 'numeric' });

    // Labels, then seven weekday rows of cells. The same cells stay in place in every view.
    grid.style.setProperty('--weeks', weeks);
    grid.setAttribute('role', 'grid');
    grid.setAttribute('aria-label', 'Monitoring activity calendar. Use the arrow keys to move between days.');
    for (let t = from; t <= to; t = Date.UTC(new Date(t).getUTCFullYear(), new Date(t).getUTCMonth() + 1, 1)) {
      const col = Math.floor((t - origin) / (7 * DAY)); // the week holding the 1st
      const m = html('div', 'di-month', grid, say(t, { month: 'short' }));
      m.setAttribute('aria-hidden', 'true');
      m.style.gridArea = `1 / ${col + 2} / 2 / span 3`;
    }
    const at = {};
    ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].forEach((name, r) => {
      const row = html('div', 'di-row', grid);
      row.setAttribute('role', 'row');
      const h = html('div', 'di-weekday', row, r % 2 ? name : '');
      h.setAttribute('role', 'rowheader'); h.setAttribute('aria-label', name);
      h.style.gridArea = `${r + 2} / 1`;
      days.filter(d => d.row === r).forEach(d => {
        d.el = html('div', '', row);
        d.el.setAttribute('role', 'gridcell');
        d.el.style.gridArea = `${r + 2} / ${d.col + 2}`;
        d.el.style.setProperty('--w', d.col);
        at[`${d.col},${r}`] = d;
      });
    });
    const colOf = t => Math.floor((t - origin) / (7 * DAY)) + 2;
    [[first, legacyEnd, 'Legacy', ' di-span-line'], [parse(C.standardPeriod[0]), last, 'Standard 10-minute reporting', '']].forEach(([a, b, text, cls]) => {
      const s = html('div', `di-span${cls}`, grid, text);
      s.setAttribute('aria-hidden', 'true');
      s.style.gridArea = `9 / ${colOf(a)} / 10 / ${colOf(b) + 1}`;
    });

    function paint() {
      root.dataset.tone = mode.tone;
      days.forEach(d => {
        d.el.className = `di-cell ${d.kind === 'data' ? mode.level(d) : `lv-${d.kind}`}`;
        d.el.setAttribute('aria-label', `${date(d)}: ${words(d).join('. ')}`);
      });
      caption.textContent = `${mode.caption}\nAll dates use US Central time.`;
      legend.replaceChildren();
      [...mode.keys, ...COMMON].forEach(([cls, text]) => { const k = html('span', 'di-key', legend); html('i', cls, k); k.append(text); });
      buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(MODES[i] === mode)));
    }
    const buttons = [];
    function addMode(m) {
      if (!MODES.includes(m)) MODES.push(m);
      const b = html('button', '', modesEl, m.name);
      b.type = 'button';
      b.addEventListener('click', () => { mode = m; hideTip(); paint(); });
      buttons.push(b);
    }
    [...MODES].forEach(addMode);
    modesEl.hidden = false;
    paint();
    marks(days.map(d => d.el), i => [date(days[i]), ...words(days[i])], (key, i) => {
      const n = { ArrowRight: i + 7, ArrowLeft: i - 7, ArrowDown: i + 1, ArrowUp: i - 1 }[key];
      return n;
    });
    days.forEach(d => { d.el.tabIndex = d.t === first ? 0 : -1; }); // start on the first recorded day
    if (C.datedLevels) datedModes({ addMode, paint, iso }).catch(err => console.warn('Dated levels unavailable.', err.message));
    enter(root, 900);
  }

  /* Radon levels by date, from analysis/historical-aggregates.csv. "datedLevels": false in activity-calendar.json turns
     these views and the "Concentration trends" category off. */
  async function datedModes({ addMode, paint, iso }) {
    const days = Object.fromEntries((await csv('historical-aggregates')).filter(r => r.grouping === 'day').map(r => [r.start, r]));
    const steps = e => v => `lv-${e.filter(x => v >= x).length + 1}`, level = v => `cc ${band(v)}`;
    const RANGES = [['cc c-1', 'Under 1'], ['cc c-2', '1\u20132'], ['cc c-3', '2\u20134'], ['cc c-4', '4\u20138'], ['cc c-5', '8\u201312'], ['cc c-6', '12+ pCi/L']];
    const add = (name, key, caption, keys, cls, unit = ' pCi/L') => addMode({
      name, tone: 'spread', caption: `${caption}\nBefore September 27, every value comes from a single device.`,
      level: d => (d.legacy ? 'lv-legacy' : cls(days[iso(d.t)][key])),
      words: d => { const r = days[iso(d.t)]; return d.legacy ? ['Data recorded', 'Legacy format, no comparable level'] : [`${name}: ${r[key]}${unit}`, `${r.devices === 1 ? 'One device' : 'Two devices'}, ${r.readings} readings`]; },
      keys: [...keys, ['lv-legacy', 'Legacy']],
    });
    add('Average', 'average', 'Average of the day\u2019s valid readings.', RANGES.slice(0, 5), level);
    add('Peak', 'peak', 'Highest single reading of the day.', RANGES, level);
    add('4 or more', 'percent_4_or_more', 'Share of the day\u2019s readings at 4 pCi/L or more.', [['lv-none', 'None'], ['lv-1', 'Under 10%'], ['lv-2', '10\u201325%'], ['lv-3', '25\u201350%'], ['lv-4', '50%+']], v => (v ? steps([10, 25, 50])(v) : 'lv-none'), '%');
    add('Range', 'range', 'Highest minus lowest reading of the day.', [['lv-1', 'Under 1'], ['lv-2', '1\u20132'], ['lv-3', '2\u20134'], ['lv-4', '4+ pCi/L']], steps([1, 2, 4]));
    add('Std. dev.', 'standard_deviation', 'Sample standard deviation of the day\u2019s readings.', [['lv-1', 'Under 0.25'], ['lv-2', '0.25\u20130.5'], ['lv-3', '0.5\u20131'], ['lv-4', '1+ pCi/L']], steps([0.25, 0.5, 1]));
    paint();
  }

  /* ══════════════ Lollipops ══════════════ */
  function lollipops(root, cats, counts, noun, scales) {
    const plot = root.querySelector('.di-plot') || root;
    const total = counts.reduce((a, b) => a + b, 0), most = Math.max(...counts);
    const list = html('ul', 'di-lolli', plot);
    const items = counts.map((n, i) => {
      const li = html('li', '', list);
      li.setAttribute('aria-label', `${cats[i]}: ${num(n)} ${noun}, ${share(n, total)}`);
      li.style.setProperty('--w', i);
      html('span', '', li, cats[i].replace(' minutes', ''));
      const stem = html('div', 'di-stem', li);
      html('b', '', stem);
      const end = html('u', '', stem);
      html('i', '', end); html('span', '', end, num(n));
      return li;
    });
    const size = f => items.forEach((li, i) => li.style.setProperty('--x', f(counts[i]).toFixed(4)));
    size(n => n / most);
    if (scales) choice(scales, 'Chart scale', ['Linear', 'Log'], i => size(i ? n => Math.log10(n) / Math.log10(most) : n => n / most));
    marks(items, i => [cats[i], `${num(counts[i])} ${noun}`, `${share(counts[i], total)} of all ${noun}`], line);
    enter(root, 900);
  }

  /* ══════════════ Column chart used by the distributions ══════════════ */
  function columns(s, W, H, { cats, values, cls, fmt, tick, axis, words, refs = [], edges, end }) {
    const M = { l: 34, r: 4, t: refs.length ? 20 : 16, b: axis ? 32 : 18 }, top = niceTop(Math.max(...values));
    const step = (W - M.l - M.r) / cats.length, gap = Math.min(step * 0.22, 14);
    const Y = v => M.t + (1 - v / top) * (H - M.t - M.b);
    rows(s, [0, top / 2, top], Y, M.l, W - M.r, tick);
    if (axis) svg('text', { class: 'ch-label', x: M.l + (W - M.l - M.r) / 2, y: H - 3, 'text-anchor': 'middle' }, s, axis);
    const els = cats.map((c, i) => {
      const g = svg('g', { class: `di-col ${cls(i)}`, role: 'img', 'aria-label': words(i).join(', '), style: `--w:${i}` }, s), x = M.l + i * step;
      svg('rect', { class: 'zone', x, y: M.t, width: step, height: H - M.t - M.b + 16, rx: 3 }, g);
      svg('rect', { class: 'hit', x: x + gap / 2, y: Math.min(Y(values[i]), Y(0) - 1.5), width: step - gap, height: Math.max(Y(0) - Y(values[i]), 1.5), rx: 2 }, g);
      svg('text', { class: 'ch-label ch-num', x: x + step / 2, y: Y(values[i]) - 5, 'text-anchor': 'middle' }, g, fmt(values[i]));
      svg('text', { class: 'ch-label', x: x + step / 2, y: H - M.b + 13, 'text-anchor': 'middle' }, g, c);
      return g;
    });
    refs.forEach(([key, v]) => { // the columns are ranges, so a line sits part-way across the range that holds it
      const i = edges.findIndex((e, k) => v >= e && (k === cats.length - 1 || v < edges[k + 1]));
      const hi = i === cats.length - 1 ? end : edges[i + 1], x = M.l + (i + (v - edges[i]) / (hi - edges[i])) * step;
      svg('line', { class: `ch-ref k-${key}`, x1: x, x2: x, y1: M.t - 10, y2: Y(0) }, s);
    });
    return { els, words };
  }

  /* ══════════════ The chosen level, shared by three cards ══════════════ */
  function concentration(D) {
    const N = D.readings, E = D.exceedance, END = 18, watchers = [];
    const one = n => n.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    let T = 4;
    const now = () => { const i = E.threshold.indexOf(T), n = E.readings[i]; return { n, percent: 100 * n / N, hours: n / 6, adjacent: E.adjacentHours[i] }; };

    { // Distribution
      const root = $('di-dist'), plot = root.querySelector('.di-plot'), edges = D.binEdges;
      const name = i => (edges[i + 1] === null ? `${edges[i]} or more` : `${edges[i]}\u2013${edges[i + 1]}`);
      const cats = D.binCounts.map((_, i) => (edges[i + 1] === null ? `${edges[i]}+` : name(i)));
      const words = i => [`${name(i)} pCi/L`, `${num(D.binCounts[i])} readings`, `${share(D.binCounts[i], N)} of all readings`];
      let view = 0, render = () => {};
      choice(root.querySelector('.di-tools'), 'Chart view', ['Count', '%', 'Scale'], i => { view = i; render(); });
      render = canvas(plot, 0, 'Radon readings by concentration range. Use the arrow keys to move between ranges.', (s, W, H) => {
        if (view < 2) {
          return columns(s, W, H, { cats, values: D.binCounts.map(n => (view ? 100 * n / N : n)), cls: i => band(edges[i]), words, refs: [['pick', T]], edges, end: END,
            fmt: v => (view ? `${v.toFixed(v < 1 ? 2 : 1)}%` : num(v)), tick: v => (view ? `${v}%` : v ? `${v / 1000}k` : '0'), axis: 'pCi/L (ranges widen to the right)' });
        }
        const M = { l: 34, r: 4, t: 20, b: 32 }, top = 0.8;
        const X = v => M.l + v / END * (W - M.l - M.r), Y = v => M.t + (1 - v / top) * (H - M.t - M.b);
        rows(s, [0, 0.4, 0.8], Y, M.l, W - M.r, v => `${Math.round(v * 100)}%`);
        [0, 2, 4, 6, 8, 12, 16].forEach(v => svg('text', { class: 'ch-label', x: X(v), y: H - M.b + 13, 'text-anchor': 'middle' }, s, v));
        svg('text', { class: 'ch-label', x: M.l + (W - M.l - M.r) / 2, y: H - 3, 'text-anchor': 'middle' }, s, 'pCi/L (share of readings per pCi/L)');
        const els = D.binCounts.map((n, i) => {
          const a = edges[i], b = edges[i + 1] ?? END, d = n / N / (b - a);
          const g = svg('g', { class: `di-col ${band(a)}`, role: 'img', 'aria-label': words(i).join(', ') }, s);
          svg('rect', { class: 'zone', x: X(a), y: M.t, width: X(b) - X(a), height: Y(0) - M.t }, g);
          svg('rect', { class: 'hit', x: X(a) + 0.5, y: Math.min(Y(d), Y(0) - 1.5), width: X(b) - X(a) - 1, height: Math.max(Y(0) - Y(d), 1.5) }, g);
          return g;
        });
        svg('path', { class: 'ch-density', d: D.density.perUnit.map((v, i) => `${i ? 'L' : 'M'}${X(i * D.density.step).toFixed(1)} ${Y(v).toFixed(1)}`).join('') }, s);
        svg('line', { class: 'ch-ref k-pick', x1: X(T), x2: X(T), y1: M.t - 10, y2: Y(0) }, s);
        return { els, words };
      });
      watchers.push(render);
      enter(root, 900);
    }

    { // Beyond the percentage
      const root = $('di-beyond'), out = k => root.querySelector(`[data-out="${k}"]`), grid = root.querySelector('.di-hoursgrid'), strip = root.querySelector('.di-strip i');
      const cells = Array.from({ length: 120 }, () => html('i', '', grid));
      watchers.push(() => {
        const v = now(), days = v.hours > 120, units = days ? v.hours / 24 : v.hours;
        out('percent').textContent = `${v.percent.toFixed(2)}%`;
        out('count').textContent = `${num(v.n)} of ${num(N)} readings at or above ${T} pCi/L`;
        out('hours').textContent = `${one(v.hours)} h`;
        out('key').textContent = days ? `One square = one day. ${one(units)} days.` : `One square = one hour. ${one(v.hours / 24)} days in all.`;
        out('adjacent').textContent = `${v.adjacent.toFixed(2)} hours`;
        root.dataset.band = band(T);
        strip.style.setProperty('--f', v.n / N);
        cells.forEach((c, k) => c.style.setProperty('--f', clamp(units - k, 0, 1).toFixed(3)));
      });
      root.classList.add('is-drawn');
    }

    { // The slider that drives all three
      const root = $('di-exceed'), slider = root.querySelector('input'), out = k => root.querySelector(`[data-out="${k}"]`);
      const presets = [...root.querySelectorAll('[data-level]')];
      const set = t => {
        T = clamp(t, 1, 10);
        const v = now();
        slider.value = T;
        slider.setAttribute('aria-valuetext', `${T} picocuries per liter: ${num(v.n)} readings, ${v.percent.toFixed(2)} percent, ${one(v.hours)} hours of equivalent reporting time`);
        out('level').textContent = `${T} pCi/L`;
        out('count').textContent = num(v.n);
        out('percent').textContent = `${v.percent.toFixed(2)}%`;
        out('hours').textContent = `${one(v.hours)} h`;
        presets.forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.level) === T)));
        watchers.forEach(f => f());
      };
      slider.addEventListener('input', () => set(Number(slider.value)));
      presets.forEach(b => b.addEventListener('click', () => set(Number(b.dataset.level))));
      root.classList.add('is-drawn');
      set(4);
    }
  }

  /* ══════════════ Hour of day ══════════════ */
  function hourOfDay({ hours: R }) {
    const root = $('di-hours'), plot = root.querySelector('.di-plot'), note = $('i-hours');
    const clock = h => `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`;
    const p = v => `${v.toFixed(2)} pCi/L`;
    const MODES = [
      { name: 'Median', key: r => r.median, top: 1.5, ticks: [0.5, 1, 1.5], f: p, tone: 'median', text: 'The middle value for each hour. It changes little through the day.' },
      { name: 'Average', key: r => r.average, top: 1.5, ticks: [0.5, 1, 1.5], f: p, tone: 'average', text: 'The average for each hour. It sits above the median because a few high readings pull it up.' },
      { name: 'Spread', key: r => r.p75 - r.p25, top: 1.8, ticks: [0.6, 1.2, 1.8], f: p, tone: 'spread', text: 'The gap between the 25th and 75th percentile for each hour. It mostly reflects differences between days and devices.' },
      { name: '4 or more', key: r => r.elevatedPercent, top: 6, ticks: [2, 4, 6], f: v => `${v.toFixed(1)}%`, tone: 'high', text: 'The share of readings in each hour that were 4 pCi/L or more.' },
      { name: 'Data', key: r => r.sensorDays, top: 180, ticks: [60, 120, 180], f: v => `${v} sensor-days`, tone: 'data', text: 'How many sensor-days contribute to each hour.' },
    ];
    let m = MODES[0], draw = () => {};
    const base = note.textContent.trim();
    choice(root.querySelector('.di-tools'), 'Measure', MODES.map(q => q.name), i => { m = MODES[i]; note.textContent = `${m.text}\n${base}`; draw(); });
    draw = canvas(plot, 0, 'A 24-hour clock of radon readings. Use the arrow keys to move between hours.', (s, W, H) => {
      const cx = W / 2, cy = H / 2, R1 = Math.min(W / 2 - 40, H / 2 - 16), R0 = R1 * 0.36;
      const rad = v => R0 + v / m.top * (R1 - R0), pt = (r, a) => [cx + r * Math.sin(a), cy - r * Math.cos(a)], STEP = Math.PI / 12;
      const words = i => [`${clock(i)} to ${clock((i + 1) % 24)}`, `${m.name === 'Data' ? '' : `${m.name}: `}${m.f(m.key(R[i]))}`, m.name === 'Data' ? null : `${R[i].sensorDays} sensor-days`];
      s.classList.add(`hr-${m.tone}`);
      const els = R.map((r, i) => {
        const a = i * STEP + 0.022, b = (i + 1) * STEP - 0.022, o = rad(m.key(r)), arc = (q, rev) => { const [x, y] = pt(q, rev ? a : b); return `A${q} ${q} 0 0 ${rev ? 0 : 1} ${x.toFixed(1)} ${y.toFixed(1)}`; };
        const wedge = q => `M${pt(R0, a).map(n => n.toFixed(1))}L${pt(q, a).map(n => n.toFixed(1))}${arc(q)}L${pt(R0, b).map(n => n.toFixed(1))}${arc(R0, 1)}Z`;
        const g = svg('g', { class: 'hr', role: 'img', 'aria-label': words(i).filter(Boolean).join(', '), style: `--w:${i}` }, s);
        svg('path', { class: 'zone', d: wedge(R1) }, g);
        svg('path', { class: 'hit', d: wedge(o) }, g);
        return g;
      });
      m.ticks.forEach(v => svg('circle', { class: 'ch-grid hr-ring', cx, cy, r: rad(v) }, s));
      [0, 6, 12, 18].forEach(h => { const [x, y] = pt(R1 + 10, h * STEP); svg('text', { class: 'ch-label', x, y: y + 3.5, 'text-anchor': h === 6 ? 'start' : h === 18 ? 'end' : 'middle', dx: h === 6 ? -6 : h === 18 ? 6 : 0 }, s, clock(h)); });
const [rx, ry] = pt(R1 + 5, STEP * 3); // what the outer ring stands for
      svg('text', { class: 'ch-label', x: rx, y: ry }, s, `${m.top}${{ high: '%', data: ' days' }[m.tone] || ' pCi/L'}`);
      svg('text', { class: 'ch-label', x: cx, y: cy + 3.5, 'text-anchor': 'middle' }, s, m.name);
      return { els, words };
    });
    enter(root, 900);
  }

  /* ══════════════ Coverage ring ══════════════ */
  function coverage({ reportingCoverage: R }) {
    const root = $('di-coverage'), plot = root.querySelector('.di-ring'), r = 42, len = 2 * Math.PI * r;
    const s = svg('svg', { viewBox: '0 0 110 110', 'aria-hidden': 'true' }, plot); // the list beside it carries the figures
    svg('circle', { class: 'rg-rest', cx: 55, cy: 55, r }, s);
    svg('circle', { class: 'rg-part', cx: 55, cy: 55, r, 'stroke-dasharray': `${(len * R.withReading / R.expectedWindows).toFixed(2)} ${len.toFixed(2)}`, transform: 'rotate(-90 55 55)' }, s);
    svg('text', { class: 'rg-value', x: 55, y: 60, 'text-anchor': 'middle' }, s, `${R.percent}%`);
    enter(root, 900);
  }

  /* ══════════════ Pop-ups ══════════════ */
  function dialog(d, opener) {
    d.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => d.close()));
    d.addEventListener('click', e => { if (e.target === d) d.close(); }); // the backdrop
    d.addEventListener('close', () => { hideTip(); document.documentElement.classList.remove('di-locked'); });
    opener.addEventListener('click', () => { hideTip(); d.showModal(); document.documentElement.classList.add('di-locked'); });
    opener.hidden = false;
  }
  dialog($('di-raw'), $('di-raw-open'));

  // Additional statistics: its script, charts and files load only when someone asks for them
  const more = $('di-more-open'), panel = $('di-more');
  let explorer = null;
  dialog(panel, more);
  more.addEventListener('click', () => {
    if (explorer) return;
    explorer = new Promise((ok, no) => {
      const s = document.createElement('script');
      s.src = page.dataset.explorer; s.onload = ok; s.onerror = no;
      document.body.append(s);
    }).catch(() => { explorer = null; panel.querySelector('.dx-view').textContent = 'This could not be loaded. Please close it and try again.'; });
  });

  /* ══════════════ Start ══════════════ */
  const run = (name, ...draws) => load(`${name}.json`).then(t => { const d = JSON.parse(t); draws.forEach(f => f(d)); return d; })
    .catch(err => console.warn(`${name}: showing the text version.`, err.message || err));
  const calendarFile = run('activity-calendar', calendar);
  run('historical-summary', coverage, d => {
    const root = $('di-gaps');
    lollipops(root, d.reportingIntervals.map(g => g.category), d.reportingIntervals.map(g => g.count), 'observed intervals', root.querySelector('.di-tools'));
  });
  run('concentration-distribution', concentration);
  run('hour-of-day', hourOfDay);
  window.ClearSkiesCharts = { svg, html, marks, line, hideTip, choice, toggles, canvas, rows, band, columns, lollipops, num, share, clamp, csv, csvText, enter, calendarFile };
})();
