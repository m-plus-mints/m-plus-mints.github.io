# m-plus-mints.github.io

**How AI Is Changing the Value of Grades and Degrees**: Data Visualization project, team M+Mints (University of Genoa, 2026).

This repository holds the course assignments. The final project is a separate website: [grades-after-ai](https://github.com/m-plus-mints/grades-after-ai).

Live site: https://m-plus-mints.github.io/

Data sources: [University of Illinois GPA dataset](https://github.com/wadefagen/datasets/tree/main/gpa) (Wade Fagen-Ulmschneider, from University of Illinois public releases) and U.S. Census Bureau American Community Survey 2024 1-year estimates, [table B15003](https://data.census.gov/table/ACSDT1Y2024.B15003), retrieved via Census Reporter. The website's Methodology section documents cleaning, assumptions, processing and limitations.

## Structure

| Path | What it is |
|---|---|
| `index.html` | The page: header with tabs, hero, introduction, sections 2–4, conclusion/verdict, methodology, footer |
| `style.css` | All styling, including chart colours (SVG uses CSS classes only, no inline styles) |
| `js/ui.js` | Page behaviour: tabs, side panel, back-to-top button, chart entrances, legend filters, data tables |
| `js/hero.js` | The 100-square picture on the home tab, with its year slider |
| `js/charts.js` | Shared chart helpers (tooltip, hover, legend entries) + the section 2 charts, D3.js v7 |
| `js/distributions.js` | The section 3 charts |
| `js/map.js` | The section 4 choropleth map (Albers USA projection) |
| `js/verdict.js` | The three small summary pictures in section 5 |
| `scripts/prepare_map_data.py` | Builds `data/degree_by_state.json` from ACS table B15003 |
| `data/*.json` | Small pre-aggregated data files the charts load |
| `scripts/prepare_data.py` | Builds the grade/distribution `data/*.json` files from the raw UIUC GPA dataset |
| `requirements.txt` | Python packages needed to rebuild the data (`pandas`, `numpy`) |

## Design

- **Tabs:** each course assignment has its own tab (Assignment 1: Comparing categories, Assignment 2: Time + distributions, Displaying maps), between Home and Verdict / Methodology. A tab is a normal `#section` link, so it can be bookmarked and the Back button works. Without JavaScript the page is one long scroll.
- **Side panel:** "On this page" lists the parts of the open tab and marks the one being read; on phones it is a closed list at the top of the tab. It is built from the `data-nav` labels in `index.html`. The idea of a side panel and of charts that build themselves comes from a classmates' project, [Rucos](https://github.com/Faasol/DV-website); the code here is our own.
- **Colour:** purple and yellow-orange (near-opposites on the colour wheel, and free of the "correct" or "forest" meaning green would carry), defined once as tokens at the top of `style.css`. Purple shades mean the share of A grades, yellow-orange vs purple means 2019 vs 2025, and yellow-orange shades mean the share of degree holders on the map. The 2019/2025 pair and the four grade shades were checked for colour-blind separation and contrast.
- **Typography:** Roboto Slab for headings, Fira Sans for text; body text 17px, at most about 70 characters a line.
- **Interaction:** tooltips on every chart, legend entries that single out one group when pressed, a year slider on the home tab, and a "Show the numbers" table under every chart.
- **Performance and motion:** a tab's data is loaded and its charts drawn only when the tab is first opened. Each chart builds itself once, when it first scrolls into view, in the order it should be read (year by year, 2019 before 2025, lowest state to highest). Animations are off for readers who ask their device for reduced motion.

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

Install the Python dependencies, then run both preprocessing scripts from the repository root:

```bash
pip install -r requirements.txt
python scripts/prepare_data.py
python scripts/prepare_map_data.py
```

`prepare_data.py` downloads the raw UIUC GPA dataset (~12 MB, 110,326 rows) into `data/raw/` (git-ignored) if it is not already there, then writes the small pre-aggregated JSON files the charts load. `prepare_map_data.py` downloads ACS table B15003 through the Census Reporter API using `curl` (which must be installed and on your `PATH`) and writes `data/degree_by_state.json`. No values are imputed: both scripts aggregate the published counts/estimates as reported.

## Previewing locally

The charts load JSON with `fetch`, so open the site through a local server, not by double-clicking the file:

```bash
python -m http.server 8000
```

Then open http://localhost:8000.

## Section 4 map ("Where a degree is common, and where it is rare")

Choropleth map of the share of adults aged 25+ with a bachelor's degree or
higher, by U.S. state, 2024. Illinois is outlined to connect with sections
2–3. Stronger yellow-orange (map-0 … map-5; a different hue
from the purple A-grade share, because it is a different measure) means more graduates: Massachusetts 48.3%, Illinois 39.2%, West Virginia
24.4% (District of Columbia 65.5%, a city, not compared with states).

- **Projection:** Albers USA (`d3.geoAlbersUsa`), an equal-area conic
  projection standard for U.S. choropleths: states keep true relative
  areas, Alaska/Hawaii are insets.
- **Data:** U.S. Census Bureau, American Community Survey 2024 1-year,
  table B15003 (educational attainment, population 25+), retrieved via the
  Census Reporter API. Bachelor's or higher = B15003_022E+_023E+_024E+_025E
  over _001E, with 90% margins of error derived from the published ones.
  Rebuild with `python scripts/prepare_map_data.py`.
- **Shapes:** U.S. Census Bureau cartographic boundaries via the
  [us-atlas](https://cdn.jsdelivr.net/npm/us-atlas@3/states-10m.json)
  package (CDN), decoded with topojson-client (CDN).
