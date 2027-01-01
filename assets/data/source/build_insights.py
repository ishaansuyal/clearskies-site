"""Turn a private ClearSkies Firebase export into the public files in assets/data/.

    python3 build_insights.py /private/path/to/export.json ..
    python3 build_insights.py /private/path/to/export.json .. --dated-levels

Standard library only. Keep the export OUTSIDE this repository: it holds every reading and the device names.
This script writes, and prints, aggregates only: no device names, record keys or exact times.
--dated-levels also publishes daily and weekly radon summaries. Without it, nothing ties a radon level to a date.
The method is described in ../README.md.
"""
import argparse, csv, json, math, re, sys
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta
from pathlib import Path
from statistics import mean, median, stdev
from zoneinfo import ZoneInfo

ZONE = ZoneInfo('America/Chicago')
WINDOW = 600                                    # seconds: the standard streams report every 10 minutes
FULL_DAY = 72                                   # valid readings a sensor-day needs to be analysed
LEVEL = 4                                       # pCi/L: EPA action level, used for "elevated"
GAP_EDGES = [0, 10, 20, 30, 40, 50, 60, None]   # minutes
VOLUME_BANDS = [(1, 150), (151, 300), (301, 450)]          # records per day, all streams together
COVERAGE_BANDS = [(70, 75), (75, 80), (80, 85), (85, 90)]  # percent per week, all standard streams together
BINS = [0, 1, 2, 3, 4, 6, 8, 12, None]          # pCi/L
RANGE_BINS = [0, .5, 1, 2, 4, 8, None]
SD_BINS = [0, .25, .5, 1, 2, 4]
EPISODE_BINS = [1, 2, 3, 6, 12, 24, None]
PUSH = '-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz'

# Figures reviewed for the 12 November 2026 export. A new export will differ: review, then update these.
EXPECTED = dict(
    records=29445, days=138, streak=108, missing=66, valid=16846, gaps=[12726, 3116, 728, 197, 48, 14, 15],
    windows=22055, filled=16837, months=[3145, 9441, 0, 417, 3609, 3804, 6624, 2405],
    bins=[8280, 5466, 1997, 434, 338, 172, 118, 41],
    stats=[1.348, 1.027, 1.458, .459, 1.730, 2.541, 3.405, 7.786, 17.459],
    exceed=[8566, 3100, 1103, 669, 464, 331, 202, 159, 124, 75, 41, 20, 2], adjacent=[402.03, 94.10, 21.14, 9.00],
    sensorDays=150, split=[131, 15, 4], range=[7, 55, 55, 22, 10, 1], sd=[72, 54, 16, 6, 2],
    rangeStats=[.324, .811, 1.203, 1.892, 3.143, 14.568, 1.680], sdStats=[.075, .177, .257, .395, .666, 3.684, .379],
    episodes=[5, 3, 1, 8, 5, 4])


def push_time(key):
    """Creation time stored in the first 8 characters of a Firebase push ID, in seconds."""
    n = 0
    for c in key[:8]:
        n = n * 64 + PUSH.index(c)
    return n / 1000


def day(t):
    return datetime.fromtimestamp(t, ZONE).date()


def valid(r):
    v = r.get('value')
    return r.get('variable') == 'radon' and isinstance(v, (int, float)) and math.isfinite(v) and v >= 0


def pct(values, p):
    """Percentile with linear interpolation, as in NumPy and Excel."""
    s = sorted(values); k = (len(s) - 1) * p / 100; i = int(k)
    return s[i] + (s[min(i + 1, len(s) - 1)] - s[i]) * (k - i)


def count(values, edges):
    return [sum(1 for v in values if v >= a and (b is None or v < b)) for a, b in zip(edges, edges[1:])]


def band(value, bands):
    for i, (lo, hi) in enumerate(bands, 1):
        if lo <= value <= hi:
            return i
    raise ValueError('a value falls outside the published bands; review the bands')


def load(source):
    db = json.load(open(source))
    streams = [list(d['readings'].values()) for d in db['devices'].values() if d.get('readings')]
    series = [sorted({r['timestamp']: r['value'] for r in s if valid(r)}.items()) for s in streams]
    legacy = [day(push_time(k)) for k in db['radon']['home']]
    standard = [day(r['timestamp']) for s in streams for r in s]
    return series, legacy, standard


def main(source, folder, dated=False):
    series, legacy, standard = load(source)          # streams are never mixed when measuring gaps or episodes
    values = [v for s in series for _, v in s]

    # ── Reliability ──
    gaps = [(b[0] - a[0]) / 60 for s in series for a, b in zip(s, s[1:])]
    elapsed = sum(gaps)
    thresholds = list(range(10, 61))
    availability = [round(100 * (1 - sum(g - 10 for g in gaps if g > T) / elapsed), 3) for T in thresholds]
    gap_counts = [sum(1 for g in gaps if g > lo and (hi is None or g <= hi)) for lo, hi in zip(GAP_EDGES, GAP_EDGES[1:])]
    expected, filled = Counter(), Counter()
    for s in series:                                 # fixed windows between a stream's own first and last reading
        seen = {int(t // WINDOW) for t, _ in s}
        for w in range(min(seen), max(seen) + 1):
            d = day(w * WINDOW)
            week = d - timedelta((d.weekday() + 1) % 7)  # weeks start on Sunday
            expected[week] += 1
            filled[week] += w in seen

    # ── Activity ──
    per_day = Counter(legacy) + Counter(standard)
    first, last = min(per_day), max(per_day)
    span = [first + timedelta(i) for i in range((last - first).days + 1)]
    valid_days = {day(t) for s in series for t, _ in s}
    streak = best = 0
    for d in span:
        streak = streak + 1 if d in valid_days else 0
        best = max(best, streak)
    months = Counter((d.year, d.month) for d in legacy + standard)
    month_list = [(first.year, m) for m in range(first.month, last.month + 1)]

    # ── Concentration, pooled and undated ──
    n = len(values)
    exceed = lambda T: sum(1 for v in values if v >= T)
    adjacent = lambda T: sum(b[0] - a[0] for s in series for a, b in zip(s, s[1:])
                             if a[1] >= T and b[1] >= T and b[0] - a[0] <= 660) / 3600
    steps = [1 + i / 4 for i in range(65)]           # 1 to 17 pCi/L
    # Density curve: Gaussian kernel on the readings themselves, reflected at zero so none of it falls below zero
    h = 0.12
    hist = Counter(round(v / .01) for v in values)
    kern = lambda x: math.exp(-x * x / 2)
    grid = [i / 10 for i in range(181)]
    curve = [round(sum(c * (kern((x - k * .01) / h) + kern((x + k * .01) / h)) for k, c in hist.items()
                       if abs(x - k * .01) < 6 * h or x + k * .01 < 6 * h) / (n * h * math.sqrt(2 * math.pi)), 5) for x in grid]
    stats = lambda q, ps: [round(x, 3) for x in ps(q)]
    overall = stats(values, lambda q: [mean(q), median(q), stdev(q), *(pct(q, p) for p in (25, 75, 90, 95, 99)), max(q)])
    summary = lambda q: stats(q, lambda q: [min(q), *(pct(q, p) for p in (25, 50, 75, 90)), max(q), mean(q)])

    # ── Sensor-days: one device on one local calendar day ──
    days = defaultdict(list)
    for i, s in enumerate(series):
        for t, v in s:
            days[i, day(t)].append(v)
    days = [v for v in days.values() if len(v) >= FULL_DAY]
    pairs = [(mean(v), max(v)) for v in days]
    split = [sum(a < LEVEL and p < LEVEL for a, p in pairs), sum(a < LEVEL <= p for a, p in pairs), sum(a >= LEVEL for a, _ in pairs)]
    edges = [0, 1, 2, 4, None]
    cell = lambda x: sum(x >= e for e in edges[1:-1])
    matrix = [[0] * 4 for _ in range(4)]             # wide cells, so no cell holds fewer than three sensor-days
    for a, p in pairs:
        matrix[cell(a)][cell(p)] += 1
    assert all(c == 0 or c >= 3 for row in matrix for c in row), 'a cell is too sparse to publish'
    ranges, sds = [max(v) - min(v) for v in days], [stdev(v) for v in days]

    # ── Episodes: runs at or above LEVEL in one stream, ended by a lower reading or a gap over 30 minutes ──
    sizes = []
    for s in series:
        run, before = 0, None
        for t, v in s:
            if v >= LEVEL and run and t - before <= 1800: run += 1
            else:
                if run: sizes.append(run)
                run = int(v >= LEVEL)
            before = t if v >= LEVEL else None
        if run: sizes.append(run)

    # ── Hour of day: average each sensor-day-hour first, so a busy hour cannot outweigh a sparse one ──
    cells, raw = defaultdict(list), defaultdict(list)
    for i, s in enumerate(series):
        for t, v in s:
            d = datetime.fromtimestamp(t, ZONE)
            cells[i, d.date(), d.hour].append(v); raw[d.hour].append(v)
    hours = []
    for hr in range(24):
        q = [mean(v) for k, v in cells.items() if k[2] == hr and len(v) >= 3]
        hours.append(dict(hour=hr, median=round(median(q), 2), average=round(mean(q), 2), p25=round(pct(q, 25), 2), p75=round(pct(q, 75), 2),
                          elevatedPercent=round(100 * sum(v >= LEVEL for v in raw[hr]) / len(raw[hr]), 1), sensorDays=len(q)))

    got = dict(records=len(legacy) + len(standard), days=len(per_day), streak=best, missing=len(span) - len(per_day), valid=n,
               gaps=gap_counts, windows=sum(expected.values()), filled=sum(filled.values()), months=[months[m] for m in month_list],
               bins=count(values, BINS), stats=overall, exceed=[exceed(T) for T in (1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 17)],
               adjacent=[round(adjacent(T), 2) for T in (2, 4, 8, 10)], sensorDays=len(days), split=split,
               range=count(ranges, RANGE_BINS), sd=count(sds, SD_BINS), rangeStats=summary(ranges), sdStats=summary(sds),
               episodes=count(sizes, EPISODE_BINS))
    bad = [k for k in got if got[k] != EXPECTED[k]]
    for k, v in got.items():
        print(f'{k:10} {v}', f'  DIFFERS from the reviewed figure {EXPECTED[k]}' if k in bad else '')
    if bad:
        sys.exit('Nothing written. Look into the differences first.')

    def month_note(y, m):
        if (y, m) == (first.year, first.month): return f'Records begin {first:%B} {first.day}'
        if (y, m) == (last.year, last.month): return f'Export ends {last:%B} {last.day}'
        if (y, m) == (max(legacy).year, max(legacy).month): return f'Legacy records end {max(legacy):%B} {max(legacy).day}'
        if (y, m) == (min(standard).year, min(standard).month): return f'Standard reporting begins {min(standard):%B} {min(standard).day}'
        return None

    periods = {'legacyPeriod': [str(min(legacy)), str(max(legacy))], 'standardPeriod': [str(min(standard)), str(max(standard))]}
    note = 'Static, precomputed historical totals. Not live. See README.md.'
    names = ['minimum', 'p25', 'median', 'p75', 'p90', 'maximum', 'mean']
    files = {
        'historical-summary.json': {
            'about': note, 'firstDay': str(first), 'exportCutoff': str(last), 'timeZone': 'America/Chicago',
            'standardReportingIntervalMinutes': 10, **periods,
            'totalRecords': got['records'], 'recordedDays': got['days'], 'consecutiveRecordedDays': best, 'validStandardReadings': n,
            'reportingCoverage': {'expectedWindows': got['windows'], 'withReading': got['filled'], 'withoutReading': got['windows'] - got['filled'],
                                  'percent': round(100 * got['filled'] / got['windows'], 2)},
            'reportingIntervals': [{'category': 'Over 60 minutes' if hi is None else f'{"Over " if lo else ""}{lo}\u2013{hi} minutes', 'count': c}
                                   for lo, hi, c in zip(GAP_EDGES, GAP_EDGES[1:], gap_counts)]},
        'monitoring-availability.json': {'about': note, 'thresholdMinutes': thresholds, 'percent': availability},
        'activity-calendar.json': {
            'about': note, 'datedLevels': dated, 'firstDay': str(first), 'lastDay': str(last), **periods,
            'display': [str(first.replace(day=1)), str((last.replace(day=28) + timedelta(4)).replace(day=1) - timedelta(1))],
            'volumeBands': VOLUME_BANDS, 'coverageBands': COVERAGE_BANDS,
            'dailyVolumeBand': [band(per_day[d], VOLUME_BANDS) if d in per_day else 0 for d in span],
            'weeklyCoverageBand': {str(w): band(100 * filled[w] / expected[w], COVERAGE_BANDS) for w in sorted(expected)}},
        'concentration-distribution.json': {
            'about': note, 'unit': 'pCi/L', 'readings': n, 'binEdges': BINS, 'binCounts': got['bins'],
            'density': {'step': 0.1, 'bandwidth': h, 'perUnit': curve},
            'exceedance': {'threshold': steps, 'readings': [exceed(T) for T in steps], 'adjacentHours': [round(adjacent(T), 2) for T in steps]}},
        'hour-of-day.json': {'about': note, 'unit': 'pCi/L', 'hours': hours},
    }
    for name, content in files.items():
        text = json.dumps(content, indent=1, ensure_ascii=False)
        text = re.sub(r'\[[\s\d.,\-]+(?:null\s*)?\]', lambda m: re.sub(r'\s+', ' ', m[0]).replace('[ ', '[').replace(' ]', ']'), text)
        (Path(folder) / name).write_text(text + '\n', encoding='utf-8')
        print('wrote', name)

    # ── CSV files behind "Additional statistics", also offered as downloads ──
    label = lambda e, i: f'{e[i]:g} or more' if e[i + 1] is None else f'{e[i]:g} to {e[i + 1]:g}'
    lengths = ['1 reading', '2 readings', '3 to 5 readings', '6 to 11 readings', '12 to 23 readings', '24+ readings']
    stat_names = ['Minimum', '25th percentile', 'Median', '75th percentile', '90th percentile', 'Maximum', 'Mean']
    def spread(measure, edges_, counts, st):
        return [(measure, 'sensor-days', label(edges_, i), c) for i, c in enumerate(counts)] + [(measure, 'statistic (pCi/L)', k, v) for k, v in zip(stat_names, st)]
    tables = {
        'concentration-summary.csv': (['statistic', 'value', 'unit'], [(k, f'{v:.3f}', 'pCi/L') for k, v in zip(
            ['Mean', 'Median', 'Sample standard deviation', '25th percentile', '75th percentile', '90th percentile', '95th percentile', '99th percentile', 'Maximum'], overall)]
            + [('Sample count', n, 'readings')]),
        'daily-variability.csv': (['measure', 'type', 'label', 'value'],
            spread('Daily range', RANGE_BINS, got['range'], got['rangeStats']) + spread('Daily standard deviation', SD_BINS, got['sd'], got['sdStats'])),
        'average-vs-peak.csv': (['daily_average_pci_l', 'daily_peak_pci_l', 'sensor_days'],
            [(label(edges, a), label(edges, p), matrix[a][p]) for a in range(4) for p in range(a, 4)]),
        'episode-distribution.csv': (['length', 'episodes', 'percent'], [(k, c, f'{100 * c / len(sizes):.2f}') for k, c in zip(lengths, got['episodes'])]),
        'monthly-collection.csv': (['month', 'records', 'period', 'note'],
            [(f'{y}-{m:02}', months[(y, m)], 'legacy' if date(y, m, 1) <= max(legacy) else ('standard' if months[(y, m)] else 'none'), month_note(y, m) or '') for y, m in month_list]),
        'threshold-exceedance.csv': (['level_pci_l', 'readings', 'percent', 'equivalent_reporting_hours', 'back_to_back_hours'],
            [(f'{T:g}', exceed(T), f'{100 * exceed(T) / n:.2f}', f'{exceed(T) / 6:.2f}', f'{adjacent(T):.2f}') for T in steps]),
        'availability-curve.csv': (['tolerance_minutes', 'estimated_availability_percent'], [(T, f'{v:.3f}') for T, v in zip(thresholds, availability)]),
    }
    def save(path, head, rows_):
        path.parent.mkdir(parents=True, exist_ok=True)
        with open(path, 'w', newline='', encoding='utf-8') as f:
            w = csv.writer(f, lineterminator='\n'); w.writerow(head); w.writerows(rows_)
        print('wrote', path.name)
    for name, (head, rows_) in tables.items():
        save(Path(folder) / 'analysis' / name, head, rows_)

    if dated:
        rows_ = []
        for grouping, start in (('day', lambda d: d), ('week', lambda d: d - timedelta((d.weekday() + 1) % 7))):
            groups = defaultdict(lambda: defaultdict(list))
            for i, s in enumerate(series):
                for t, v in s:
                    groups[start(day(t))][i].append(v)
            for k in sorted(groups):
                q = [v for d in groups[k].values() for v in d]
                each = list(groups[k].values())      # range and spread within one device; the larger where two reported
                rows_.append((grouping, k, len(each), len(q), *(f'{x:.2f}' for x in (mean(q), median(q), pct(q, 25), pct(q, 75), pct(q, 95), max(q),
                              100 * sum(v >= LEVEL for v in q) / len(q), max(max(v) - min(v) for v in each), max(stdev(v) for v in each if len(v) > 1)))))
        save(Path(folder) / 'analysis' / 'historical-aggregates.csv', ['grouping', 'start', 'devices', 'readings', 'average', 'median', 'p25', 'p75', 'p95', 'peak',
                                                      'percent_4_or_more', 'range', 'standard_deviation'], rows_)


if __name__ == '__main__':
    args = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    args.add_argument('export'); args.add_argument('folder'); args.add_argument('--dated-levels', action='store_true')
    a = args.parse_args()
    main(a.export, a.folder, a.dated_levels)
