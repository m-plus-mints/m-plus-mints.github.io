/* Section 2 charts: "The A that means less"
 * All data is pre-aggregated by scripts/prepare_data.py into small JSON files in data/.
 * Colours come from CSS classes in style.css (no inline fill/stroke attributes).
 */

const BANDS = ["A", "B", "C", "D/F"];
const BAND_CLASS = { "A": "fill-A", "B": "fill-B", "C": "fill-C", "D/F": "fill-DF" };
const BAND_LABEL = { "A": "A range (A+, A, A−)", "B": "B range", "C": "C range", "D/F": "D or F" };
const YEARS = ["2019", "2025"];
const HEAT_BINS = [40, 50, 60, 70, 80]; // thresholds -> 6 classes heat-0 … heat-5

const pct = v => `${(+v).toFixed(1)}%`;
const pts = v => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(1)} pts`;

/* ---------- Shared helpers ---------- */

const tip = d3.select("body").append("div").attr("class", "tooltip").attr("role", "status");

function showTip(event, html) {
    tip.html(html).classed("is-visible", true);
    moveTip(event);
}
function moveTip(event) {
    const pad = 14;
    const node = tip.node();
    const maxX = window.scrollX + document.documentElement.clientWidth - 8;
    let x = event.pageX + pad;
    if (x + node.offsetWidth > maxX) x = event.pageX - node.offsetWidth - pad;
    tip.style("left", `${Math.max(8, x)}px`).style("top", `${event.pageY + pad}px`);
}
function hideTip() { tip.classed("is-visible", false); }

function ttRow(cls, label, value) {
    return `<div class="tt-row"><span class="swatch ${cls}"></span>${label}<span class="tt-value">${value}</span></div>`;
}

/* Hover: dim every mark except the active one(s). */
function hoverOn(svg, active) {
    svg.classed("is-hovering", true);
    active.classed("is-active", true);
}
function hoverOff(svg) {
    svg.classed("is-hovering", false);
    svg.selectAll(".is-active").classed("is-active", false);
    hideTip();
}

function makeSvg(id, width, height, label) {
    return d3.select(id).append("svg")
        .attr("viewBox", `0 0 ${width} ${height}`)
        .attr("role", "img")
        .attr("aria-label", label);
}

/* Horizontal bar, rounded (4px) at the data end, square at the baseline. */
function hBarPath(x0, x1, y, h, r = 4) {
    r = Math.min(r, (x1 - x0) / 2, h / 2);
    return `M${x0},${y}H${x1 - r}Q${x1},${y} ${x1},${y + r}V${y + h - r}Q${x1},${y + h} ${x1 - r},${y + h}H${x0}Z`;
}
/* Vertical bar, rounded at the top, square at the baseline (y0). */
function vBarPath(x, w, y0, y1, r = 4) {
    r = Math.min(r, w / 2, (y0 - y1) / 2);
    return `M${x},${y0}V${y1 + r}Q${x},${y1} ${x + r},${y1}H${x + w - r}Q${x + w},${y1} ${x + w},${y1 + r}V${y0}Z`;
}

/* Fill the HTML legends declared in index.html. */
function buildLegends() {
    const defs = {
        grades: BANDS.map(b => ({ cls: BAND_CLASS[b], label: BAND_LABEL[b] })),
        years: [
            { cls: "fill-2019", label: "2019 (before)", dot: true },
            { cls: "fill-2025", label: "2025 (after)", dot: true },
        ],
        heat: ["under 40%", "40–50%", "50–60%", "60–70%", "70–80%", "80% or more"]
            .map((label, i) => ({ cls: `heat-${i}`, label })),
        // Section 3
        fan: [
            { cls: "fan-median", label: "Median course", line: true },
            { cls: "fan-inner", label: "Middle 50% of courses" },
            { cls: "fan-outer", label: "Middle 80% of courses" },
        ],
        ridge: [
            { cls: "fill-2019", label: "2019 (before)" },
            { cls: "fill-2025", label: "2025 (after)" },
            { cls: "ridge-other", label: "Other years" },
        ],
        violin: [
            { cls: "fill-2019", label: "2019 (left half)" },
            { cls: "fill-2025", label: "2025 (right half)" },
        ],
    };
    d3.selectAll(".legend").each(function () {
        const items = defs[this.dataset.legend] || [];
        d3.select(this).selectAll(".legend-item").data(items).join("span")
            .attr("class", "legend-item")
            .html(d => `<span class="swatch ${d.cls}${d.dot ? " dot" : ""}${d.line ? " line" : ""}"></span>${d.label}`);
    });
}

/* ---------- Chart 1: Waffle (2019 vs 2025) ---------- */

function largestRemainder(row) {
    // Round shares to whole squares so each waffle has exactly 100.
    const parts = BANDS.map(b => ({ band: b, raw: row[b], n: Math.floor(row[b]) }));
    let left = 100 - d3.sum(parts, p => p.n);
    parts.slice().sort((a, b) => (b.raw - b.n) - (a.raw - a.n)).forEach(p => { if (left-- > 0) p.n += 1; });
    return parts;
}

function drawWaffle(data) {
    const cell = 18, gap = 3, size = 10 * cell + 9 * gap, panelGap = 70;
    const top = 30, width = size * 2 + panelGap, height = top + size + 34;
    const svg = makeSvg("#chart-waffle", width, height,
        "Waffle charts: share of grades by band in 2019 and 2025");

    data.forEach((row, i) => {
        const parts = largestRemainder(row);
        const cells = parts.flatMap(p => d3.range(p.n).map(() => ({ band: p.band, share: row[p.band], squares: p.n, year: row.year })));
        const g = svg.append("g").attr("transform", `translate(${i * (size + panelGap)},${top})`);

        g.append("text").attr("class", "panel-title").attr("x", 0).attr("y", -10).text(row.year);

        g.selectAll("rect").data(cells).join("rect")
            .attr("class", d => `mark ${BAND_CLASS[d.band]} band-${d.band.replace("/", "")}`)
            .attr("x", (d, k) => (k % 10) * (cell + gap))
            .attr("y", (d, k) => Math.floor(k / 10) * (cell + gap))
            .attr("width", cell).attr("height", cell).attr("rx", 3)
            .on("mouseenter", function (event, d) {
                hoverOn(svg, g.selectAll(`.band-${d.band.replace("/", "")}`));
                showTip(event, `<div class="tt-title">${d.year}</div>` +
                    ttRow(BAND_CLASS[d.band], BAND_LABEL[d.band], pct(d.share)));
            })
            .on("mousemove", moveTip)
            .on("mouseleave", () => hoverOff(svg));

        const a = parts.find(p => p.band === "A").n;
        g.append("text").attr("class", "value-label").attr("x", 0).attr("y", size + 24)
            .text(`${a} of 100 grades are an A`);
    });
}

/* ---------- Chart 2: 100% stacked bar (grades by year) ---------- */

function drawStacked(data) {
    const m = { top: 46, right: 8, bottom: 28, left: 44 };
    const width = 760, height = 380;
    const svg = makeSvg("#chart-stacked", width, height,
        "100% stacked bar chart: grade bands per year, 2006 to 2025");

    const x = d3.scaleBand().domain(data.map(d => d.year)).range([m.left, width - m.right]).padding(0.22);
    const y = d3.scaleLinear().domain([0, 100]).range([height - m.bottom, m.top]);
    const bw = Math.min(24, x.bandwidth());
    const off = (x.bandwidth() - bw) / 2;

    svg.append("g").attr("class", "grid").attr("transform", `translate(${m.left},0)`)
        .call(d3.axisLeft(y).tickValues([0, 25, 50, 75, 100]).tickSize(-(width - m.left - m.right)).tickFormat(d => `${d}%`))
        .call(g => g.selectAll("text").attr("x", -6));
    svg.append("g").attr("class", "axis").attr("transform", `translate(0,${height - m.bottom})`)
        .call(d3.axisBottom(x).tickSize(0).tickPadding(8).tickFormat(d => `’${String(d).slice(2)}`));

    // Annotations: pandemic and ChatGPT launch.
    const notes = [
        { year: 2020, text: "Pandemic" },
        { year: 2023, text: "ChatGPT era" },
    ];
    notes.forEach(n => {
        const cx = x(n.year) + x.bandwidth() / 2;
        svg.append("line").attr("class", "annotation-line")
            .attr("x1", cx).attr("x2", cx).attr("y1", m.top - 22).attr("y2", m.top - 4);
        svg.append("text").attr("class", "annotation").attr("x", cx)
            .attr("y", m.top - 28).attr("text-anchor", n.year === 2023 ? "start" : "middle")
            .attr("dx", n.year === 2023 ? -4 : 0).text(n.text);
    });

    const series = d3.stack().keys(BANDS)(data);
    const cols = svg.append("g").selectAll("g").data(data).join("g").attr("class", "mark");

    cols.each(function (d, i) {
        const g = d3.select(this);
        series.forEach((s, k) => {
            const [v0, v1] = s[i];
            const gapTop = k < BANDS.length - 1 ? 1 : 0;   // 2px surface gap between segments
            const gapBot = k > 0 ? 1 : 0;
            const yTop = y(v1) + gapTop, yBot = y(v0) - gapBot;
            const xx = x(d.year) + off;
            if (k === BANDS.length - 1) {
                g.append("path").attr("class", BAND_CLASS[s.key]).attr("d", vBarPath(xx, bw, yBot, yTop));
            } else {
                g.append("rect").attr("class", BAND_CLASS[s.key])
                    .attr("x", xx).attr("width", bw).attr("y", yTop).attr("height", Math.max(0, yBot - yTop));
            }
        });
        g.append("rect").attr("class", "hit")
            .attr("x", x(d.year)).attr("width", x.bandwidth()).attr("y", m.top).attr("height", height - m.top - m.bottom);
    });

    cols.on("mouseenter", function (event, d) {
            hoverOn(svg, d3.select(this));
            showTip(event, `<div class="tt-title">${d.year}</div>` +
                BANDS.slice().reverse().map(b => ttRow(BAND_CLASS[b], BAND_LABEL[b], pct(d[b]))).join(""));
        })
        .on("mousemove", moveTip)
        .on("mouseleave", () => hoverOff(svg));
}

/* ---------- Chart 3: Grouped bar (course level) ---------- */

function drawGrouped(data) {
    const m = { top: 12, right: 8, bottom: 30, left: 44 };
    const width = 760, height = 320;
    const svg = makeSvg("#chart-level", width, height,
        "Grouped bar chart: share of A grades by course level, 2019 vs 2025");

    const x0 = d3.scaleBand().domain(data.map(d => d.level)).range([m.left, width - m.right]).padding(0.3);
    const y = d3.scaleLinear().domain([0, 100]).range([height - m.bottom, m.top]);
    const bw = Math.min(24, (x0.bandwidth() - 2) / 2);
    const mid = x0.bandwidth() / 2;
    // The pair touches at the group centre with a 2px surface gap.
    const barX = yr => (yr === "2019" ? mid - 1 - bw : mid + 1);

    svg.append("g").attr("class", "grid").attr("transform", `translate(${m.left},0)`)
        .call(d3.axisLeft(y).tickValues([0, 25, 50, 75, 100]).tickSize(-(width - m.left - m.right)).tickFormat(d => `${d}%`))
        .call(g => g.selectAll("text").attr("x", -6));
    svg.append("g").attr("class", "axis").attr("transform", `translate(0,${height - m.bottom})`)
        .call(d3.axisBottom(x0).tickSize(0).tickPadding(10));

    const groups = svg.append("g").selectAll("g").data(data).join("g")
        .attr("transform", d => `translate(${x0(d.level)},0)`);

    groups.selectAll("path").data(d => YEARS.map(yr => ({ level: d.level, year: yr, value: d[yr], other: d }))).join("path")
        .attr("class", d => `mark fill-${d.year}`)
        .attr("d", d => vBarPath(barX(d.year), bw, y(0), y(d.value)))
        .on("mouseenter", function (event, d) {
            hoverOn(svg, d3.select(this));
            showTip(event, `<div class="tt-title">${d.level}</div>` +
                ttRow("fill-2019", "2019", pct(d.other["2019"])) +
                ttRow("fill-2025", "2025", pct(d.other["2025"])) +
                `<div class="tt-row">Change<span class="tt-value">${pts(d.other["2025"] - d.other["2019"])}</span></div>`);
        })
        .on("mousemove", moveTip)
        .on("mouseleave", () => hoverOff(svg));
}

/* ---------- Chart 4: Bar (course format) ---------- */

function drawBar(data) {
    data = data.slice().sort((a, b) => b.shareA - a.shareA);
    const m = { top: 8, right: 56, bottom: 28, left: 96 };
    const row = 40, width = 760, height = m.top + m.bottom + row * data.length;
    const svg = makeSvg("#chart-format", width, height,
        "Bar chart: share of A grades by course format in 2025");

    const y = d3.scaleBand().domain(data.map(d => d.format)).range([m.top, height - m.bottom]).padding(0.3);
    const x = d3.scaleLinear().domain([0, 100]).range([m.left, width - m.right]);
    const bh = Math.min(24, y.bandwidth());

    svg.append("g").attr("class", "grid").attr("transform", `translate(0,${height - m.bottom})`)
        .call(d3.axisBottom(x).tickValues([0, 25, 50, 75, 100]).tickSize(-(height - m.top - m.bottom)).tickFormat(d => `${d}%`))
        .call(g => g.selectAll("text").attr("y", 10));
    svg.append("g").attr("class", "axis").attr("transform", `translate(${m.left},0)`)
        .call(d3.axisLeft(y).tickSize(0).tickPadding(10));

    const bars = svg.append("g").selectAll("g").data(data).join("g").attr("class", "mark");
    bars.append("path").attr("class", "fill-bar")
        .attr("d", d => hBarPath(x(0), x(d.shareA), y(d.format) + (y.bandwidth() - bh) / 2, bh));
    bars.append("text").attr("class", "value-label")
        .attr("x", d => x(d.shareA) + 6).attr("y", d => y(d.format) + y.bandwidth() / 2)
        .attr("dy", "0.35em").text(d => pct(d.shareA));
    bars.append("rect").attr("class", "hit")
        .attr("x", m.left).attr("width", width - m.left - m.right)
        .attr("y", d => y(d.format)).attr("height", y.bandwidth());

    bars.on("mouseenter", function (event, d) {
            hoverOn(svg, d3.select(this));
            showTip(event, `<div class="tt-title">${d.format} courses, 2025</div>` +
                ttRow("fill-bar", "Share of A grades", pct(d.shareA)) +
                `<div class="tt-row">Letter grades given<span class="tt-value">${d3.format(",")(d.graded)}</span></div>`);
        })
        .on("mousemove", moveTip)
        .on("mouseleave", () => hoverOff(svg));
}

/* ---------- Chart 5: Heatmap (subject x year) ---------- */

function drawHeatmap(data) {
    const years = Array.from(new Set(data.map(d => d.year))).sort();
    const last = years[years.length - 1];
    const subjects = data.filter(d => d.year === last).sort((a, b) => b.shareA - a.shareA).map(d => d.subject);

    const m = { top: 8, right: 8, bottom: 28, left: 196 };
    const cellH = 24, width = 760, height = m.top + m.bottom + cellH * subjects.length;
    const svg = makeSvg("#chart-heatmap", width, height,
        "Heatmap: share of A grades by subject and year, 2006 to 2025");

    const x = d3.scaleBand().domain(years).range([m.left, width - m.right]);
    const y = d3.scaleBand().domain(subjects).range([m.top, height - m.bottom]);
    const bin = d3.scaleThreshold().domain(HEAT_BINS).range(d3.range(6));

    svg.append("g").attr("class", "axis").attr("transform", `translate(0,${height - m.bottom})`)
        .call(d3.axisBottom(x).tickSize(0).tickPadding(8).tickFormat(d => `’${String(d).slice(2)}`));
    svg.append("g").attr("class", "axis").attr("transform", `translate(${m.left},0)`)
        .call(d3.axisLeft(y).tickSize(0).tickPadding(8));

    svg.append("g").selectAll("rect").data(data).join("rect")
        .attr("class", d => `mark heat-${bin(d.shareA)}`)
        .attr("x", d => x(d.year) + 1).attr("y", d => y(d.subject) + 1)   // 2px surface gap between cells
        .attr("width", x.bandwidth() - 2).attr("height", y.bandwidth() - 2).attr("rx", 2)
        .on("mouseenter", function (event, d) {
            hoverOn(svg, d3.select(this));
            showTip(event, `<div class="tt-title">${d.subject}, ${d.year}</div>` +
                ttRow(`heat-${bin(d.shareA)}`, "Share of A grades", pct(d.shareA)));
        })
        .on("mousemove", moveTip)
        .on("mouseleave", () => hoverOff(svg));
}

/* ---------- Chart 6 (extra): Dumbbell (subject, 2019 vs 2025) ---------- */

function drawDumbbell(data) {
    data = data.map(d => ({ ...d, change: d["2025"] - d["2019"] })).sort((a, b) => b.change - a.change);
    const m = { top: 8, right: 70, bottom: 28, left: 196 };
    const row = 30, width = 760, height = m.top + m.bottom + row * data.length;
    const svg = makeSvg("#chart-dumbbell", width, height,
        "Dumbbell plot: share of A grades by subject, 2019 vs 2025");

    const y = d3.scaleBand().domain(data.map(d => d.subject)).range([m.top, height - m.bottom]);
    const x = d3.scaleLinear().domain([30, 90]).range([m.left, width - m.right]);

    svg.append("g").attr("class", "grid").attr("transform", `translate(0,${height - m.bottom})`)
        .call(d3.axisBottom(x).tickValues([30, 45, 60, 75, 90]).tickSize(-(height - m.top - m.bottom)).tickFormat(d => `${d}%`))
        .call(g => g.selectAll("text").attr("y", 10));
    svg.append("g").attr("class", "axis").attr("transform", `translate(${m.left},0)`)
        .call(d3.axisLeft(y).tickSize(0).tickPadding(10));

    const rows = svg.append("g").selectAll("g").data(data).join("g").attr("class", "mark")
        .attr("transform", d => `translate(0,${y(d.subject) + y.bandwidth() / 2})`);

    rows.append("line").attr("class", "dumbbell-link")
        .attr("x1", d => x(d["2019"])).attr("x2", d => x(d["2025"]));
    YEARS.forEach(yr => rows.append("circle").attr("class", `dot fill-${yr}`).attr("r", 6).attr("cx", d => x(d[yr])));
    rows.append("text").attr("class", "value-label")
        .attr("x", d => x(d["2025"]) + 12).attr("dy", "0.35em").text(d => pts(d.change));
    rows.append("rect").attr("class", "hit")
        .attr("x", m.left).attr("width", width - m.left).attr("y", -y.bandwidth() / 2).attr("height", y.bandwidth());

    rows.on("mouseenter", function (event, d) {
            hoverOn(svg, d3.select(this));
            showTip(event, `<div class="tt-title">${d.subject}</div>` +
                ttRow("fill-2019", "2019", pct(d["2019"])) +
                ttRow("fill-2025", "2025", pct(d["2025"])) +
                `<div class="tt-row">Change<span class="tt-value">${pts(d.change)}</span></div>`);
        })
        .on("mousemove", moveTip)
        .on("mouseleave", () => hoverOff(svg));
}

/* ---------- Load data and draw ---------- */

buildLegends();

Promise.all([
    d3.json("data/waffle.json"),
    d3.json("data/grades_by_year.json"),
    d3.json("data/a_by_level.json"),
    d3.json("data/a_by_format.json"),
    d3.json("data/a_heatmap.json"),
    d3.json("data/a_by_subject.json"),
]).then(([waffle, byYear, byLevel, byFormat, heat, bySubject]) => {
    drawWaffle(waffle);
    drawStacked(byYear);
    drawGrouped(byLevel);
    drawBar(byFormat);
    drawHeatmap(heat);
    drawDumbbell(bySubject);
}).catch(err => {
    console.error(err);
    d3.selectAll("#grades .chart").append("p").attr("class", "chart-note")
        .text("The chart data could not be loaded. If you opened this file directly, serve the folder over HTTP instead.");
});
