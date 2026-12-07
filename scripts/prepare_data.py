"""Pre-aggregate the UIUC GPA dataset into small JSON files for the D3 charts.

The raw CSV (110,326 course-section rows, ~12 MB) is far too big to ship to the
browser, so we summarise it here and the website only loads the JSON in data/.

Usage (from the repository root):
    python scripts/prepare_data.py

Source: https://github.com/wadefagen/datasets/tree/main/gpa
"""
import json
import urllib.request
from pathlib import Path

import numpy as np
import pandas as pd

URL = "https://raw.githubusercontent.com/wadefagen/datasets/main/gpa/uiuc-gpa-dataset.csv"
ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw" / "uiuc-gpa-dataset.csv"
OUT = ROOT / "data"

# Letter grades only (W = withdrawal is not a grade, so it is left out).
GRADES = ["A+", "A", "A-", "B+", "B", "B-", "C+", "C", "C-", "D+", "D", "D-", "F"]
BANDS = {
    "A": ["A+", "A", "A-"],
    "B": ["B+", "B", "B-"],
    "C": ["C+", "C", "C-"],
    "D/F": ["D+", "D", "D-", "F"],
}
BEFORE, AFTER = 2019, 2025  # last full pre-pandemic year vs. latest full year
FIRST, LAST = 2006, 2025    # years with both a Spring and a Fall term

# Schedule-type codes grouped into the course formats a reader understands.
FORMATS = {
    "Lecture": ["LEC", "LCD"],
    "Discussion": ["DIS"],
    "Lab": ["LAB", "LBD"],
    "Online": ["ONL", "OLC", "OLB", "OD", "Onl"],
}

# Twelve of the largest subjects in 2025 that also exist in 2019.
SUBJECTS = {
    "CS": "Computer Science",
    "BADM": "Business Administration",
    "CHEM": "Chemistry",
    "MATH": "Mathematics",
    "ACCY": "Accountancy",
    "FIN": "Finance",
    "ECE": "Electrical & Computer Eng.",
    "STAT": "Statistics",
    "ECON": "Economics",
    "PSYC": "Psychology",
    "MCB": "Molecular & Cellular Biology",
    "PHYS": "Physics",
}


# Grade points on the UIUC 4.0 scale (A+ counts as 4.0, like A).
POINTS = [4.0, 4.0, 3.67, 3.33, 3.0, 2.67, 2.33, 2.0, 1.67, 1.33, 1.0, 0.67, 0.0]

# Section 3: smoothed distributions (kernel density estimates) are evaluated on this grid.
GRID = np.round(np.arange(1.5, 4.0001, 0.025), 3)
BANDWIDTH = 0.07  # GPA points; close to Silverman's rule for ~5,000 sections a year


def load() -> pd.DataFrame:
    if not RAW.exists():
        RAW.parent.mkdir(parents=True, exist_ok=True)
        print(f"Downloading {URL}")
        urllib.request.urlretrieve(URL, RAW)
    df = pd.read_csv(RAW, encoding="latin-1")
    # Spring + Fall only, so every year is comparable (summer/winter are small and irregular).
    df = df[df["Term"].isin(["Spring", "Fall"])].copy()
    df["graded"] = df[GRADES].sum(axis=1)
    # Band totals get a "band_" prefix so they never overwrite the raw "A"/"B"/"C" columns.
    for band, cols in BANDS.items():
        df[f"band_{band}"] = df[cols].sum(axis=1)
    # Average grade (GPA) of each course section, from its letter-grade counts.
    df["gpa"] = (df[GRADES] * POINTS).sum(axis=1) / df["graded"]
    return df


def kde(values) -> list:
    """Gaussian kernel density on GRID, reflected at the 4.0 ceiling so no density spills past it."""
    v = np.asarray(values)[:, None]
    k = lambda u: np.exp(-0.5 * (u / BANDWIDTH) ** 2)
    dens = (k(GRID - v) + k(GRID - (8.0 - v))).sum(axis=0)
    dens /= len(v) * BANDWIDTH * np.sqrt(2 * np.pi)
    return [round(float(x), 3) for x in dens]


def quartiles(values) -> dict:
    q1, med, q3 = np.percentile(values, [25, 50, 75])
    return {"n": int(len(values)), "q1": round(q1, 3), "median": round(med, 3), "q3": round(q3, 3)}


def share_a(frame: pd.DataFrame) -> float:
    return round(100 * frame["band_A"].sum() / frame["graded"].sum(), 1)


def level(number: int) -> str:
    if number >= 500:
        return "500+ (graduate)"
    return f"{number // 100}00-level"


def write(name: str, data) -> None:
    path = OUT / name
    path.write_text(json.dumps(data, indent=1))
    print(f"wrote {path.relative_to(ROOT)} ({path.stat().st_size / 1024:.1f} KB)")


def main() -> None:
    df = load()
    yrs = df[df["Year"].between(FIRST, LAST)]

    # 100% stacked bar: grade bands per year.
    by_year = yrs.groupby("Year")[[f"band_{b}" for b in BANDS] + ["graded"]].sum()
    write("grades_by_year.json", [
        {"year": int(y), "graded": int(r["graded"]),
         **{b: round(100 * r[f"band_{b}"] / r["graded"], 2) for b in BANDS}}
        for y, r in by_year.iterrows()
    ])

    # Waffle: grade bands, before vs. after.
    write("waffle.json", [
        {"year": y, **{b: round(100 * by_year.loc[y, f"band_{b}"] / by_year.loc[y, "graded"], 2) for b in BANDS}}
        for y in (BEFORE, AFTER)
    ])

    # Bar chart: share of A grades by course format, latest year.
    latest = df[df["Year"] == AFTER]
    write("a_by_format.json", [
        {"format": f, "shareA": share_a(latest[latest["Sched Type"].isin(codes)]),
         "graded": int(latest[latest["Sched Type"].isin(codes)]["graded"].sum())}
        for f, codes in FORMATS.items()
    ])

    # Grouped bar: share of A grades by course level, before vs. after.
    two = df[df["Year"].isin([BEFORE, AFTER])].copy()
    two["level"] = two["Number"].apply(level)
    write("a_by_level.json", [
        {"level": lv, **{str(y): share_a(g[g["Year"] == y]) for y in (BEFORE, AFTER)}}
        for lv, g in sorted(two.groupby("level"), key=lambda kv: kv[0])
    ])

    # Heatmap: share of A grades, subject x year.
    sub = yrs[yrs["Subject"].isin(SUBJECTS)]
    write("a_heatmap.json", [
        {"subject": SUBJECTS[s], "year": int(y), "shareA": share_a(g)}
        for (s, y), g in sub.groupby(["Subject", "Year"])
    ])

    # Dumbbell: share of A grades by subject, before vs. after.
    write("a_by_subject.json", [
        {"subject": SUBJECTS[s], **{str(y): share_a(g[g["Year"] == y]) for y in (BEFORE, AFTER)}}
        for s, g in two[two["Subject"].isin(SUBJECTS)].groupby("Subject")
    ])

    # ---------- Section 3: time + distributions (one value per course section: its GPA) ----------

    # Fan chart: percentiles of section GPA per year.
    write("gpa_by_year.json", [
        {"year": int(y), "n": int(len(g)),
         **{f"p{p}": round(float(np.percentile(g["gpa"], p)), 3) for p in (10, 25, 50, 75, 90)}}
        for y, g in yrs.groupby("Year")
    ])

    # Ridgeline: smoothed distribution of section GPA, one ridge per year.
    write("gpa_ridgeline.json", {
        "grid": [float(x) for x in GRID],
        "years": [{"year": int(y), **quartiles(g["gpa"]), "density": kde(g["gpa"])}
                  for y, g in yrs.groupby("Year")],
    })

    # Split violin: section GPA by course level, before vs. after.
    write("gpa_violin.json", {
        "grid": [float(x) for x in GRID],
        "levels": [
            {"level": lv, **{str(y): {**quartiles(g[g["Year"] == y]["gpa"]), "density": kde(g[g["Year"] == y]["gpa"])}
                             for y in (BEFORE, AFTER)}}
            for lv, g in sorted(two.groupby("level"), key=lambda kv: kv[0])
        ],
    })

    # Box plot + jitter: every section of twelve large subjects in the latest year.
    rows = []
    for s, g in latest[latest["Subject"].isin(SUBJECTS)].groupby("Subject"):
        v = g["gpa"].to_numpy()
        q = quartiles(v)
        iqr = q["q3"] - q["q1"]
        rows.append({
            "subject": SUBJECTS[s], **q,
            # Tukey whiskers: furthest data point within 1.5 x IQR of the box.
            "low": round(float(v[v >= q["q1"] - 1.5 * iqr].min()), 3),
            "high": round(float(v[v <= q["q3"] + 1.5 * iqr].max()), 3),
            "points": sorted(round(float(x), 2) for x in v),
        })
    write("gpa_by_subject.json", rows)


if __name__ == "__main__":
    main()
