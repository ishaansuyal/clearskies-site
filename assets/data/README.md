# Data Insights files

These files hold the reviewed totals behind the homepage's availability card and `data-insights.html`. They come from one Firebase
export, cut off November 12, 2026. The charts never connect to the live database.

**Never add the export itself to this repository.** It contains every reading and the device names.

| File | Used for |
|---|---|
| `historical-summary.json` | Headline figures, reporting intervals, coverage |
| `monitoring-availability.json` | Availability curve on both pages |
| `activity-calendar.json` | Calendar |
| `concentration-distribution.json` | Distribution, smoothed curve, level slider |
| `hour-of-day.json` | Time-of-day dial |
| `analysis/*.csv` | Charts, tables and downloads under "See additional statistics" |

## How the files are made

`source/build_insights.py` reads the private export and writes all of them. It needs only Python 3.9 or later:

    python3 source/build_insights.py /private/path/to/export.json . --dated-levels

It compares its totals with the reviewed figures and writes nothing if any differ.

## Radon levels by date

`analysis/historical-aggregates.csv` holds daily and weekly summaries. Before September 27 only one device was reporting, so those
figures describe a single home, though nothing here says which. To take them off the page, run the script without `--dated-levels`
and delete the CSV. Anything already published stays in the repository's history.

## Method

1. **Standard streams** (`devices/*/readings`): keeps `radon` entries with a finite value of zero or more, and uses their own
   timestamps. Sorted within each stream; repeated timestamps are dropped (this export has none).
2. **Legacy stream** (`radon/home`): a different variable with no timestamps. Dates come from the creation time inside each Firebase
   push ID, so they are approximate. Used only for record counts and recorded days.
3. **Dates and hours** use America/Chicago.
4. **Gaps and availability**: gaps are measured between consecutive valid readings in the same stream, never between streams.
   Availability(T) = 100 x [1 - sum(gap - 10 min, for gaps longer than T) / sum(all gaps)], streams added together.
5. **Coverage**: fixed 600-second windows aligned to the Unix clock, between each stream's own first and last reading.
6. **Sensor-day**: one device on one calendar date with at least 72 valid readings. Standard deviations are sample values (n - 1).
7. **Episode**: consecutive readings at or above 4 pCi/L in one stream, ended by a lower reading or a gap over 30 minutes.
8. **Equivalent reporting time**: readings x 10 minutes. **Back-to-back time**: elapsed time between neighbouring readings that are
   both at or above the level and no more than 11 minutes apart. Neither is a confirmed exposure.
9. **Hour of day**: readings are averaged within each device, date and hour first (three readings minimum). The share at 4 pCi/L or
   more uses all readings in that hour.
10. **Smooth curve**: Gaussian kernel, bandwidth 0.12 pCi/L, reflected at zero, computed from the readings.

## What is left out on purpose

Device names, locations, record keys, exact times, and anything per device. Daily record counts are published only as the ranges 1-150, 151-300 and 301-450, and coverage only
by week in 5-point ranges. In the average-versus-peak grid, no cell holds fewer than three sensor-days.
