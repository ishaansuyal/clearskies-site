/* ── data-explorer.js ── "Additional statistics" on data-insights.html. Loaded on request. ──
   Each category draws its chart and its table from the same CSV file the visitor can download.
   Uses the drawing helpers that data-insights.js shares as window.ClearSkiesCharts. */
(async () => {
  const { svg, html, marks, line, hideTip, choice, toggles, canvas, rows, band, columns, lollipops, num, share, clamp, csv, csvText, calendarFile } = window.ClearSkiesCharts;
  const panel = document.getElementById('di-more'), nav = panel.querySelector('.dx-nav'), view = panel.querySelector('.dx-view');
  const nice = s => String(s).replace(/(\d) to (\d)/g, '$1\u2013$2');

  function months(plot, R) {
    const name = (r, o) => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', ...o }).format(Date.parse(`${r.month}-01T00:00:00Z`));
    const PERIOD = { legacy: 'Legacy reporting period', standard: 'Standard reporting period', none: null };
    const words = i => [name(R[i], { month: 'long', year: 'numeric' }), R[i].records ? `${num(R[i].records)} records` : 'No recorded data',
      PERIOD[R[i].period], R[i].note && `Partial month. ${R[i].note}.`];
    canvas(plot, 272, 'Records logged each month. Use the arrow keys to move between months.', (s, W, H) => {
      const M = { l: 34, r: 14, t: 30, b: 44 }, TOP = 10000;
      const X = i => M.l + 14 + i / (R.length - 1) * (W - M.l - M.r - 28), Y = v => M.t + (1 - v / TOP) * (H - M.t - M.b);
      s.classList.add('di-months-svg');
      [0, 5000, 10000].forEach(v => {
        svg('line', { class: 'ch-grid', x1: M.l, x2: W - M.r, y1: Y(v), y2: Y(v) }, s);
        svg('text', { class: 'ch-label', x: M.l - 7, y: Y(v) + 3.5, 'text-anchor': 'end' }, s).textContent = v ? `${v / 1000}k` : '0';
      });
      R.slice(1).forEach((r, i) => {
        const a = R[i], kind = a.period === r.period ? (r.period === 'legacy' ? 'mo-legacy' : '') : 'mo-join';
        svg('line', { class: `ch-line mo-line ${kind}`, x1: X(i), y1: Y(a.records), x2: X(i + 1), y2: Y(r.records), style: `--w:${i}` }, s);
      });
      const points = R.map((r, i) => {
        const cls = r.period === 'none' ? 'is-none' : `is-${r.period}${r.note ? ' is-partial' : ''}`;
        const g = svg('g', { class: `mo-point ${cls}`, role: 'img', 'aria-label': words(i).filter(Boolean).join('. '), style: `--w:${i}` }, s);
        const half = (W - M.l - M.r) / R.length / 2;
        svg('rect', { x: X(i) - half, y: M.t - 22, width: half * 2, height: H - M.t - M.b + 40, rx: 3 }, g);
        svg('circle', { cx: X(i), cy: Y(r.records), r: 4.5 }, g);
        // Label under the point when a line climbs away from it, unless the axis is in the way
        const under = r.records > 1500 && Math.max(...[R[i - 1], R[i + 1]].map(q => (q ? q.records : 0))) > r.records + 1000;
        svg('text', { class: 'ch-label', x: X(i), y: Y(r.records) + (under ? 20 : -11), 'text-anchor': 'middle' }, g).textContent = num(r.records);
        svg('text', { class: 'ch-label', x: X(i), y: H - M.b + 17, 'text-anchor': 'middle' }, g).textContent = name(r, { month: 'short' });
        return g;
      });
      const y = H - 8, last = R.filter(r => r.period === 'legacy').length - 1;
      svg('text', { class: 'ch-label', x: (X(0) + X(last)) / 2, y, 'text-anchor': 'middle' }, s).textContent = 'Legacy';
      svg('text', { class: 'ch-label', x: (X(last + 2) + X(R.length - 1)) / 2, y, 'text-anchor': 'middle' }, s).textContent = 'Standard reporting';
      return { els: points, words };
    });
    const key = html('div', 'di-legend', plot);
    [['is-standard', 'Full month'], ['is-standard is-partial', 'Part of the month only']].forEach(([cls, text]) => {
      const k = html('span', 'di-key', key), i = svg('svg', { width: 12, height: 12, 'aria-hidden': 'true' }, k);
      svg('circle', { cx: 6, cy: 6, r: 4 }, svg('g', { class: `mo-point ${cls}` }, i)); k.append(text);
    });
  }

  function averagePeak(plot, A) {
    const N = A.split.reduce((a, b) => a + b, 0);
    plot = html('div', 'dx-peak', plot);
    const names = ['0\u20131', '1\u20132', '2\u20134', '4 or more'], short = ['0\u20131', '1\u20132', '2\u20134', '4+'];
    const kind = ['Average and peak both under 4', 'Average under 4, peak at 4 or more', 'Average at 4 or more'];

    const left = html('div', 'di-waffle-wrap', plot);
    const waffle = html('div', 'di-waffle', left);
    waffle.setAttribute('role', 'img');
    waffle.setAttribute('aria-label', A.split.map((n, i) => `${kind[i]}: ${n} sensor-days`).join('. '));
    A.split.forEach((n, i) => { for (let k = 0; k < n; k++) html('i', `w-${i}`, waffle); });
    [...waffle.children].forEach((c, i) => c.style.setProperty('--w', Math.floor(i / 15)));
    const key = html('ul', 'di-split', left);
    A.split.forEach((n, i) => {
      const li = html('li', '', key);
      html('i', `w-${i}`, li); html('strong', '', li, n); html('span', '', li, `${kind[i]} (${(100 * n / N).toFixed(1)}%)`);
    });

    const right = html('div', 'di-matrix-wrap', plot);
    canvas(right, 300, 'Sensor-days by daily average and daily peak. Use the arrow keys to move between cells.', (s, W, H) => {
      const M = { l: 58, r: 6, t: 24, b: 46 }, w = (W - M.l - M.r) / 4, h = (H - M.t - M.b) / 4, most = Math.max(...A.averageByPeak.flat());
      const list = [];
      A.averageByPeak.forEach((row, a) => row.forEach((n, p) => { if (p >= a) list.push({ a, p, n }); })); // a peak is never below its average
      const words = i => { const c = list[i]; return [`${c.n} sensor-days`, `Average ${names[c.a]} pCi/L`, `Peak ${names[c.p]} pCi/L`]; };
      const els = list.map((c, i) => {
        const x = M.l + c.a * w, y = M.t + (3 - c.p) * h;
        const g = svg('g', { class: `di-cellbox${c.p === 3 && c.a < 3 ? ' is-hidden-peak' : ''}`, role: 'img', 'aria-label': words(i).join(', '), style: `--w:${c.a + c.p};--k:${(c.n ? 0.16 + 0.74 * Math.sqrt(c.n / most) : 0).toFixed(2)}` }, s);
        svg('rect', { class: 'hit', x: x + 2, y: y + 2, width: w - 4, height: h - 4, rx: 3 }, g);
        svg('text', { x: x + w / 2, y: y + h / 2 + 5, 'text-anchor': 'middle' }, g, c.n || '');
        return g;
      });
      svg('line', { class: 'ch-ref k-pick', x1: M.l + 3 * w, x2: M.l + 3 * w, y1: M.t - 6, y2: H - M.b + 4 }, s);
      svg('line', { class: 'ch-ref k-pick', x1: M.l - 4, x2: W - M.r, y1: M.t + h, y2: M.t + h }, s);
      svg('text', { class: 'ch-label ch-strong', x: M.l + 1.5 * w, y: M.t - 9, 'text-anchor': 'middle' }, s, 'Peak hidden by the average');
      short.forEach((n, i) => {
        svg('text', { class: 'ch-label', x: M.l + (i + 0.5) * w, y: H - M.b + 17, 'text-anchor': 'middle' }, s, n);
        svg('text', { class: 'ch-label', x: M.l - 9, y: M.t + (3.5 - i) * h + 3.5, 'text-anchor': 'end' }, s, n);
      });
      svg('text', { class: 'ch-label', x: M.l + 2 * w, y: H - 4, 'text-anchor': 'middle' }, s, 'Daily average (pCi/L)');
      svg('text', { class: 'ch-label', 'text-anchor': 'middle', transform: `translate(11 ${M.t + 2 * h}) rotate(-90)` }, s, 'Daily peak (pCi/L)');
      return { els, words };
    });
  }


  /* Distribution of one within-day measure, with its box plot */
  function variability(plot, R) {
    const of = (m, t) => R.filter(r => r.measure === m && r.type.startsWith(t));
    const MODES = ['Daily range', 'Daily standard deviation'].map(m => {
      const S = Object.fromEntries(of(m, 'statistic').map(r => [r.label, r.value]));
      return { unit: `${m} (pCi/L)`, bins: of(m, 'sensor-days').map(r => ({ label: nice(r.label).replace(' or more', '+'), n: r.value })), S };
    });
    let m = MODES[0], drawCols = () => {}, drawBox = () => {};
    choice(html('div', 'di-controls', plot), 'Measure', ['Daily range', 'Standard deviation'], i => { m = MODES[i]; drawCols(); drawBox(); });
    const pair = html('div', 'di-split-plot', plot), a = html('div', '', pair), b = html('div', '', pair);
    drawCols = canvas(a, 250, 'Number of sensor-days in each range. Use the arrow keys to move between ranges.', (s, W, H) => {
      const total = m.bins.reduce((t, x) => t + x.n, 0);
      return columns(s, W, H, { cats: m.bins.map(x => x.label), values: m.bins.map(x => x.n), cls: () => 'c-vary', fmt: num, tick: v => v, axis: m.unit,
        words: i => [`${m.bins[i].label} pCi/L`, `${m.bins[i].n} sensor-days`, `${share(m.bins[i].n, total)} of ${total}`] });
    });
    drawBox = canvas(b, 250, 'Summary of the sensor-days. Use the arrow keys to move between values.', (s, W, H) => {
      const S = m.S, M = { l: 14, r: 14 }, lo = 0.05, hi = 20, y = 104, h = 26;
      const X = v => M.l + Math.log(v / lo) / Math.log(hi / lo) * (W - M.l - M.r);
      [0.1, 0.3, 1, 3, 10].forEach(v => {
        svg('line', { class: 'ch-grid', x1: X(v), x2: X(v), y1: 30, y2: 188 }, s);
        svg('text', { class: 'ch-label', x: X(v), y: 206, 'text-anchor': 'middle' }, s, v);
      });
      svg('text', { class: 'ch-label', x: W / 2, y: H - 20, 'text-anchor': 'middle' }, s, 'pCi/L. Log scale');
      svg('text', { class: 'ch-label', x: W / 2, y: H - 4, 'text-anchor': 'middle' }, s, 'Whiskers run from minimum to maximum');
      svg('line', { class: 'bx-whisker', x1: X(S.Minimum), x2: X(S.Maximum), y1: y, y2: y }, s);
      svg('rect', { class: 'bx-box', x: X(S['25th percentile']), y: y - h, width: X(S['75th percentile']) - X(S['25th percentile']), height: h * 2, rx: 3 }, s);
      const list = [['Minimum', 'Min', 14, 40], ['25th percentile', '', h, 0], ['Median', 'Median', h, -h - 30], ['Mean', 'Mean', 7, h + 18], ['75th percentile', '', h, 0], ['90th percentile', '90th', 10, -h - 12], ['Maximum', 'Max', 14, 40]];
      const words = i => [list[i][0], `${S[list[i][0]]} pCi/L`];
      const els = list.map(([name, short, r, dy]) => {
        const x = X(S[name]), g = svg('g', { class: `bx bx-${name.toLowerCase().replace(/\W+/g, '-')}`, role: 'img', 'aria-label': words(list.findIndex(q => q[0] === name)).join(': ') }, s);
        svg('rect', { class: 'zone', x: x - 9, y: y - h - 6, width: 18, height: h * 2 + 12 }, g);
        if (name === 'Mean') svg('circle', { class: 'hit', cx: x, cy: y, r: 5 }, g);
        else svg('line', { class: 'hit', x1: x, x2: x, y1: y - r, y2: y + r }, g);
        if (dy) svg('text', { class: 'ch-label', x: clamp(x, 26, W - 26), y: y + dy, 'text-anchor': 'middle' }, g, `${short} ${S[name]}`);
        return g;
      });
      return { els, words };
    });
  }

  /* How many readings reached each level: the falling staircase */
  function exceedance(plot, R) {
    let log = false, draw = () => {};
    choice(html('div', 'di-controls', plot), 'Vertical scale', ['Linear', 'Log'], i => { log = Boolean(i); draw(); });
    draw = canvas(plot, 250, 'Share of readings at or above each level. Use the arrow keys to move between levels.', (s, W, H) => {
      const M = { l: 48, r: 10, t: 12, b: 40 }, lo = R[0].level_pci_l, hi = R.at(-1).level_pci_l, top = 60, floor = 0.01, base = H - M.b;
      const X = v => M.l + (v - lo) / (hi - lo) * (W - M.l - M.r);
      const Y = v => (log ? base - Math.log10(v / floor) / Math.log10(100 / floor) * (base - M.t) : base - v / top * (base - M.t));
      rows(s, log ? [0.01, 0.1, 1, 10, 100] : [0, 20, 40, 60], Y, M.l, W - M.r, v => `${v}%`);
      [1, 2, 4, 6, 8, 10, 12, 14, 17].forEach(v => svg('text', { class: 'ch-label', x: X(v), y: base + 15, 'text-anchor': v === hi ? 'end' : 'middle' }, s, v));
      svg('text', { class: 'ch-label', x: M.l + (W - M.l - M.r) / 2, y: H - 4, 'text-anchor': 'middle' }, s, `Level (pCi/L)${log ? '. Log scale' : ''}`);
      let d = `M${X(lo)} ${Y(R[0].percent)}`;
      R.slice(1).forEach(r => { d += `H${X(r.level_pci_l).toFixed(1)}V${Y(r.percent).toFixed(1)}`; });
      svg('path', { class: 'ch-area', d: `${d}V${base}H${X(lo)}Z` }, s);
      svg('path', { class: 'ch-line', d }, s);
      const words = i => [`${R[i].level_pci_l} pCi/L or more`, `${num(R[i].readings)} readings, ${R[i].percent.toFixed(2)}%`, `${R[i].equivalent_reporting_hours} equivalent reporting hours`];
      const w = (W - M.l - M.r) / R.length;
      const els = R.map((r, i) => { const g = svg('g', { class: 'dx-point', role: 'img', 'aria-label': words(i).join(', ') }, s); svg('rect', { class: 'zone', x: X(r.level_pci_l) - w / 2, y: M.t, width: w, height: base - M.t }, g); svg('circle', { class: 'hit', cx: X(r.level_pci_l), cy: Y(r.percent), r: 4 }, g); return g; });
      return { els, words };
    });
  }

  /* Levels by date. Listed when activity-calendar.json says "datedLevels": true. */
  function timeline(plot, R) {
    const DAY = 864e5, at = s => Date.parse(`${s}T00:00:00Z`), iso = t => new Date(t).toISOString().slice(0, 10);
    const daily = R.filter(r => r.grouping === 'day'), weekly = R.filter(r => r.grouping === 'week');
    const FIRST = at(daily[0].start), LAST = at(daily.at(-1).start), JOIN = at(daily.find(d => d.devices === 2).start);
    const say = t => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric' }).format(t);
    let set = daily, step = DAY, from = FIRST, to = LAST, draw = () => {};
    const bar = html('div', 'di-controls', plot);
    choice(bar, 'Grouping', ['Daily', 'Weekly'], i => { set = i ? weekly : daily; step = i ? 7 * DAY : DAY; draw(); });
    const on = toggles(bar, 'Series', [['median', 'Median'], ['mean', 'Average'], ['band', '25th\u201375th'], ['p95', '95th', false], ['max', 'Peak'], ['pick', '4 pCi/L']], () => draw());
    const zoom = html('div', 'di-controls', plot);
    const field = (name, v) => { const l = html('label', 'dx-date', zoom, `${name} `), i = html('input', '', l); i.type = 'date'; i.min = iso(FIRST); i.max = iso(LAST); i.value = v; i.addEventListener('change', () => range(at(a.value), at(b.value))); return i; };
    const a = field('From', iso(FIRST)), b = field('To', iso(LAST));
    const reset = html('button', 'di-link', zoom, 'Reset'); reset.type = 'button';
    reset.addEventListener('click', () => range(FIRST, LAST));
    function range(x, y) { if (!(y - x >= 2 * DAY)) return; from = Math.max(x, FIRST); to = Math.min(y, LAST); a.value = iso(from); b.value = iso(to); hideTip(); draw(); }
    const key = { median: 'median', mean: 'average', p95: 'p95', max: 'peak' };
    draw = canvas(plot, 260, 'Radon over time. Use the arrow keys to move between points.', (s, W, H) => {
      const M = { l: 30, r: 8, t: 10, b: 24 }, shown = set.filter(d => at(d.start) + step - DAY >= from && at(d.start) <= to);
      const top = Math.max(5, ...shown.map(d => (on.max ? d.peak : on.p95 ? d.p95 : d.p75))) * 1.06;
      const X = t => M.l + (Math.max(t, from) - from) / (to - from) * (W - M.l - M.r), Y = v => M.t + (1 - v / top) * (H - M.t - M.b);
      if (JOIN <= to) svg('rect', { class: 'dx-two', x: X(JOIN), y: M.t, width: W - M.r - X(JOIN), height: H - M.t - M.b }, s);
      rows(s, (top > 10 ? [0, 4, 8, 12, 16] : [0, 2, 4, 6, 8]).filter(v => v < top), Y, M.l, W - M.r, v => v);
      const n = Math.max(2, Math.min(8, Math.floor(W / 90)));
      for (let i = 0; i <= n; i++) { const t = from + Math.round((to - from) / DAY * i / n) * DAY; svg('text', { class: 'ch-label', x: X(t), y: H - 6, 'text-anchor': i === 0 ? 'start' : i === n ? 'end' : 'middle' }, s, say(t)); }
      const runs = []; // a new line starts after any missing day or week
      shown.forEach((d, i) => { if (!i || at(d.start) - at(shown[i - 1].start) > step) runs.push([]); runs.at(-1).push(d); });
      const path = (r, k) => r.map((d, i) => `${i ? 'L' : 'M'}${X(at(d.start)).toFixed(1)} ${Y(d[k]).toFixed(1)}`).join('');
      if (on.band) runs.forEach(r => svg('path', { class: 'dx-band', d: `${path(r, 'p75')}L${[...r].reverse().map(d => `${X(at(d.start)).toFixed(1)} ${Y(d.p25).toFixed(1)}`).join('L')}Z` }, s));
      ['max', 'p95', 'mean', 'median'].filter(k => on[k]).forEach(k => runs.forEach(r => svg('path', { class: `dx-line k-${k}`, d: path(r, key[k]) }, s)));
      if (on.pick && top > 4) svg('line', { class: 'ch-ref k-pick', x1: M.l, x2: W - M.r, y1: Y(4), y2: Y(4) }, s);
      const w = Math.max((W - M.l - M.r) / shown.length, 3);
      const words = i => { const d = shown[i]; return [`${step > DAY ? 'Week of ' : ''}${say(at(d.start))}, 2026`, `Median ${d.median}, average ${d.average}, peak ${d.peak} pCi/L`, `Middle half ${d.p25}\u2013${d.p75}, 95th percentile ${d.p95}`, `${d.devices === 1 ? 'One device' : 'Two devices'}, ${num(d.readings)} readings`]; };
      const els = shown.map((d, i) => { const g = svg('g', { class: 'dx-point', role: 'img', 'aria-label': words(i).join('. ') }, s); svg('rect', { class: 'zone', x: X(at(d.start)) - w / 2, y: M.t, width: w, height: H - M.t - M.b }, g); svg('circle', { class: 'hit', cx: X(at(d.start)), cy: Y(d.median), r: 4 }, g); return g; });
      return shown.length ? { els, words } : null;
    });
  }

  /* ══════════════ Categories ══════════════ */
  const CATS = [
    { name: 'Concentration trends', title: 'Radon changes over time', files: ['historical-aggregates'], dated: true, draw: (p, [r]) => timeline(p, r),
      notes: ['The band holds the middle half of readings. It is not a confidence interval.', 'Shaded: two devices reporting. Before September 27, every value comes from a single device.'] },
    { name: 'Average vs. peak', title: 'What averages can conceal', files: ['average-vs-peak'], heads: ['Daily average (pCi/L)', 'Daily peak (pCi/L)', 'Sensor-days'],
      draw: (p, [r]) => {
        const at = s => ['0', '1', '2', '4'].indexOf(String(s)[0]), m = [0, 1, 2, 3].map(() => [0, 0, 0, 0]);
        r.forEach(x => { m[at(x.daily_average_pci_l)][at(x.daily_peak_pci_l)] = x.sensor_days; });
        averagePeak(p, { averageByPeak: m, split: [m.slice(0, 3).flatMap(q => q.slice(0, 3)).reduce((a, b) => a + b, 0), m[0][3] + m[1][3] + m[2][3], m[3][3]] });
      },
      notes: ['A sensor-day is one device on one calendar day with at least 72 valid readings, which is half a day at one every 10 minutes.', 'The EPA action level of 4 pCi/L applies to longer-term averages, so a short peak above it is not the same thing. This does not show that a standard multi-day test would have missed these days.'] },
    { name: 'Daily variability', title: 'How much radon moves within a day', files: ['daily-variability'], heads: ['Measure', 'Type', 'Label', 'Value'], draw: (p, [r]) => variability(p, r),
      notes: ['Range is the highest reading minus the lowest. Standard deviation is how far readings typically sit from that day\u2019s mean. Both are sizes of change, not radon levels.', 'Covers 150 sensor-days. On 22% of them, readings moved by 2 pCi/L or more. On 7.33%, by 4 or more.'] },
    { name: 'Elevated episodes', title: 'Elevated readings occur in episodes', files: ['episode-distribution'], heads: ['Length', 'Episodes', 'Percent'], draw: (p, [r]) => { p.classList.add('dx-episodes'); lollipops(p, r.map(x => nice(x.length)), r.map(x => x.episodes), 'episodes'); },
      notes: ['An episode is a run of readings at 4 pCi/L or more on one device. It ends when a reading drops below 4, or when more than 30 minutes pass without one. 18 of the 26 had at least three readings.', 'A run of high readings does not prove the level stayed high throughout. One long episode accounts for about half of all readings at 4 or more.'] },
    { name: 'Monthly collection', title: 'Records logged each month', files: ['monthly-collection'], heads: ['Month', 'Records', 'Period', 'Note'], draw: (p, [r]) => months(p, r),
      notes: ['The legacy and standard periods reported at different rates, so their totals can\u2019t be compared. Record counts say nothing about radon levels, homes monitored, or uptime.', 'The lines only join monthly totals.'] },
    { name: 'Statistical summaries', title: 'Readings at or above each level', files: ['threshold-exceedance', 'concentration-summary'], tables: [1, 0], heads: { 1: ['Statistic', 'Value', 'Unit'], 0: ['Level (pCi/L)', 'Readings', 'Percent', 'Equivalent hours', 'Back-to-back hours'] }, draw: (p, [r]) => exceedance(p, r),
      notes: ['Figures pool two devices. The standard deviation includes differences between them as well as changes over time.', 'Equivalent hours are readings \u00d7 10 minutes. Back-to-back hours add up gaps of 11 minutes or less between two readings that were both at or above the level. Neither is a confirmed exposure.'] },
    { name: 'Methodology', title: 'How we calculated this', files: ['availability-curve'], heads: ['Tolerance (minutes)', 'Estimated availability (%)'], method: true, notes: [] },
  ];

  const { datedLevels } = (await calendarFile) || {};
  let request = 0;
  async function open(c) {
    const mine = ++request;
    hideTip();
    [...nav.children].forEach(b => b.setAttribute('aria-pressed', String(b.textContent === c.name)));
    view.replaceChildren(html('p', 'di-note', null, 'Loading\u2026'));
    let data;
    try { data = await Promise.all(c.files.map(csv)); } catch { if (mine === request) view.replaceChildren(html('p', 'di-note', null, 'This data could not be loaded.')); return; }
    if (mine !== request) return; // another category was picked meanwhile

    const top = html('div', 'dx-top'), title = html('h3', '', top, c.title), tools = html('div', 'dx-tools', top);
    const chart = html('div', 'dx-chart di-plot'), stats = html('div', 'dx-stats'), notes = html('div', 'dx-notes');
    view.replaceChildren(top, chart, stats, notes);
    view.scrollTop = 0;
    let drawn = false;
    const show = i => {
      chart.hidden = Boolean(i); stats.hidden = !i;
      if (!i && !drawn) { drawn = true; if (c.method) chart.append(document.getElementById('dx-method').content.cloneNode(true)); else c.draw(chart, data); }
    };
    choice(tools, 'View', c.method ? ['Method', 'Statistics'] : ['Visualization', 'Statistics'], show);
    for (const f of c.files) {
      const a = html('a', 'di-link', tools, c.files.length > 1 ? `CSV: ${f.replace(/-/g, ' ')}` : 'Download CSV');
      a.download = `clearskies-${f}.csv`;
      a.href = URL.createObjectURL(new Blob([await csvText(f)], { type: 'text/csv' }));
    }
    (c.tables || c.files.map((_, i) => i)).forEach(i => {
      const r = data[i], keys = Object.keys(r[0]), heads = (Array.isArray(c.heads) ? c.heads : c.heads?.[i]) || keys.map(k => k.replace(/_/g, ' '));
      const t = html('table', 'dx-table', html('div', 'dx-scroll', stats));
      const tr = html('tr', '', html('thead', '', t)), body = html('tbody', '', t);
      heads.forEach(h => { html('th', '', tr, h).scope = 'col'; });
      r.forEach(x => { const row = html('tr', '', body); keys.forEach(k => html('td', typeof x[k] === 'number' ? 'n' : '', row, typeof x[k] === 'number' ? (Math.abs(x[k]) >= 1000 ? num(x[k]) : x[k]) : nice(x[k]))); });
    });
    c.notes.forEach(n => html('p', '', notes, n));
    title.tabIndex = -1;
  }
  nav.replaceChildren();
  const list = CATS.filter(c => !c.dated || datedLevels);
  list.forEach(c => { const b = html('button', '', nav, c.name); b.type = 'button'; b.addEventListener('click', () => open(c)); });
  open(list[0]);
})();
