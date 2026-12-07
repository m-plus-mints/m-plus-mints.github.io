# m-plus-mints.github.io

**How AI Is Changing the Value of Grades and Degrees**: Data Visualization project, team M+Mints (University of Genoa, 2026).

Live site: https://m-plus-mints.github.io/

## Structure

| Path | What it is |
|---|---|
| `index.html` | The page: homepage (title, subtitle, introduction, footer), section 2 and section 3 |
| `style.css` | All styling, including chart colours (SVG uses CSS classes only, no inline styles) |
| `js/charts.js` | Shared chart helpers (tooltip, hover, legends) + the section 2 charts, D3.js v7 |
| `js/distributions.js` | The section 3 charts |
| `data/*.json` | Small pre-aggregated data files the charts load |
| `scripts/prepare_data.py` | Builds `data/*.json` from the raw UIUC GPA dataset |

## Section 2 charts ("Comparing categories")

Waffle, 100% stacked bar, grouped bar, bar chart, heatmap (all mandatory) + dumbbell plot (extra).

## Section 3 charts ("Time + distributions")

Each course section is reduced to one number, its average grade (GPA on the 0-4.0 scale), giving about 5,000 values a year.

- **Fan chart** (time, mandatory): median course GPA per year 2006-2025, with bands for the middle 50% and middle 80% of courses.
- **Split violin plot** (distribution, mandatory): course GPA by course level, 2019 vs 2025.
- **Box plot + jitter** (distribution): every course section in 12 large subjects in 2025.
- **Ridgeline plot** (time + distribution, extra): one smoothed distribution per year.

The smoothed curves are Gaussian kernel density estimates (bandwidth 0.07 GPA points), reflected at the 4.0 ceiling so no density spills past it. They are computed in `scripts/prepare_data.py`.

## Rebuilding the data

The raw dataset (~12 MB, 110,326 rows) is not committed. The script downloads it into `data/raw/` (git-ignored):

```bash
pip install pandas
python scripts/prepare_data.py
```

## Previewing locally

The charts load JSON with `fetch`, so open the site through a local server, not by double-clicking the file:

```bash
python -m http.server 8000
```

Then open http://localhost:8000.
