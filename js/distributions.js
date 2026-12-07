/* Section 3 charts: "Squeezed against the ceiling" (time + distributions)
 * One value per course section: its average grade (GPA, 0–4.0), computed from its letter-grade counts.
 * Percentiles and smoothed densities are pre-computed by scripts/prepare_data.py.
 * Re-uses the helpers defined in charts.js (tooltip, hover, makeSvg, legends).
 */

const GPA_LETTER = { 2: "C", 3: "B", 4: "A" };
const gpa = v => (+v).toFixed(2);
const gpaTick = d => (GPA_LETTER[d] ? `${d.toFixed(1)} (${GPA_LETTER[d]})` : d.toFixed(1));
const range = (lo, hi) => `${gpa(lo)} – ${gpa(hi)}`;
const signed = v => `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(2)}`;

/* Density value at any GPA, read off the pre-computed grid by linear interpolation. */
function densityAt(grid, density, value) {
    const i = d3.bisectLeft(grid, value);
    if (i <= 0) return density[0];
    if (i >= grid.length) return density[density.length - 1];
    const t = (value - grid[i - 1]) / (grid[i] - grid[i - 1]);
    return density[i - 1] + t * (density[i] - density[i - 1]);
}

/* Vertical event markers shared by the time charts. */
function eventMarkers(svg, x, top, bottom) {
    [
        { at: 2020, text: "Pandemic", anchor: "end", dx: -4 },
        { at: 2022.92, text: "ChatGPT launch", anchor: "start", dx: 4 },
    ].forEach(n => {
        svg.append("line").attr("class", "annotation-line")
            .attr("x1", x(n.at)).attr("x2", x(n.at)).attr("y1", top - 6).attr("y2", bottom);
        svg.append("text").attr("class", "annotation").attr("x", x(n.at)).attr("dx", n.dx)
            .attr("y", top - 10).attr("text-anchor", n.anchor).text(n.text);
    });
}

/* ---------- Chart 1: Fan chart (median course GPA over time, with percentile bands) ---------- */

function drawFan(data) {
    const m = { top: 40, right: 56, bottom: 28, left: 64 };
    const width = 760, height = 380;
    const svg = makeSvg("#chart-fan", width, height,
        "Line chart: median course GPA per year from 2006 to 2025, with bands for the middle 50% and middle 80% of courses");

    const x = d3.scaleLinear().domain([2006, 2025]).range([m.left, width - m.right]);
    const y = d3.scaleLinear().domain([2.5, 4]).range([height - m.bottom, m.top]);

    svg.append("g").attr("class", "grid").attr("transform", `translate(${m.left},0)`)
        .call(d3.axisLeft(y).tickValues([2.5, 3, 3.5, 4]).tickSize(-(width - m.left - m.right)).tickFormat(gpaTick))
        .call(g => g.selectAll("text").attr("x", -6));
    svg.append("g").attr("class", "axis").attr("transform", `translate(0,${height - m.bottom})`)
        .call(d3.axisBottom(x).tickValues(d3.range(2006, 2026)).tickSize(0).tickPadding(8)
            .tickFormat(d => `’${String(d).slice(2)}`));

    const band = (lo, hi) => d3.area().x(d => x(d.year)).y0(d => y(d[lo])).y1(d => y(d[hi])).curve(d3.curveMonotoneX);
    svg.append("path").attr("class", "fan-outer").attr("d", band("p10", "p90")(data));
    svg.append("path").attr("class", "fan-inner").attr("d", band("p25", "p75")(data));

    eventMarkers(svg, x, m.top, height - m.bottom);

    svg.append("path").attr("class", "fan-median")
        .attr("d", d3.line().x(d => x(d.year)).y(d => y(d.p50)).curve(d3.curveMonotoneX)(data));

    // Selective direct labels: first and last median only.
    const first = data[0], last = data[data.length - 1];
    [first, last].forEach(d => {
        svg.append("circle").attr("class", "fan-end dot").attr("r", 5).attr("cx", x(d.year)).attr("cy", y(d.p50));
        svg.append("text").attr("class", "value-label").attr("x", x(d.year)).attr("y", y(d.p50))
            .attr("dx", d === last ? 10 : -10).attr("dy", "0.35em")
            .attr("text-anchor", d === last ? "start" : "end").text(gpa(d.p50));
    });

    // Hover: crosshair snapped to the nearest year.
    const cross = svg.append("g").attr("class", "crosshair-group").attr("display", "none");
    cross.append("line").attr("class", "crosshair").attr("y1", m.top).attr("y2", height - m.bottom);
    cross.append("circle").attr("class", "fan-end dot").attr("r", 5);

    svg.append("rect").attr("class", "hit")
        .attr("x", m.left).attr("width", width - m.left - m.right)
        .attr("y", m.top).attr("height", height - m.top - m.bottom)
        .on("mousemove", function (event) {
            const [px] = d3.pointer(event, svg.node());
            const yr = Math.max(2006, Math.min(2025, Math.round(x.invert(px))));
            const d = data.find(r => r.year === yr);
            cross.attr("display", null);
            cross.select("line").attr("x1", x(yr)).attr("x2", x(yr));
            cross.select("circle").attr("cx", x(yr)).attr("cy", y(d.p50));
            showTip(event, `<div class="tt-title">${yr}</div>` +
                ttRow("fan-median line", "Median course", gpa(d.p50)) +
                ttRow("fan-inner", "Middle 50% of courses", range(d.p25, d.p75)) +
                ttRow("fan-outer", "Middle 80% of courses", range(d.p10, d.p90)) +
                `<div class="tt-row">Courses<span class="tt-value">${d3.format(",")(d.n)}</span></div>`);
        })
        .on("mouseleave", () => { cross.attr("display", "none"); hideTip(); });
}

/* ---------- Chart 2 (extra): Ridgeline (distribution of course GPA, one ridge per year) ---------- */

function drawRidgeline(data) {
    // Start the axis at 2.0: only 0.2% of course averages fall below it.
    const start = data.grid.findIndex(g => g >= 2);
    const grid = data.grid.slice(start);
    const years = data.years.map(d => ({ ...d, density: d.density.slice(start) }));

    const m = { top: 48, right: 24, bottom: 28, left: 56 };
    const row = 24, width = 760, height = m.top + row * years.length + m.bottom;
    const svg = makeSvg("#chart-ridgeline", width, height,
        "Ridgeline plot: smoothed distribution of course GPA for each year from 2006 to 2025");

    const x = d3.scaleLinear().domain([grid[0], grid[grid.length - 1]]).range([m.left, width - m.right]);
    const h = d3.scaleLinear().domain([0, d3.max(years, d => d3.max(d.density))]).range([0, row * 2.2]);
    const base = i => m.top + (i + 1) * row;

    svg.append("g").attr("class", "grid").attr("transform", `translate(0,${height - m.bottom})`)
        .call(d3.axisBottom(x).tickValues([2, 2.5, 3, 3.5, 4]).tickSize(-(height - m.top - m.bottom)).tickFormat(gpaTick))
        .call(g => g.selectAll("text").attr("y", 10));

    const ridgeClass = yr => (yr === 2019 ? "fill-2019" : yr === 2025 ? "fill-2025" : "ridge-other");
    const area = d3.area().x((d, i) => x(grid[i])).y0(0).y1(d => -h(d)).curve(d3.curveBasis);

    // Earlier years first, so each later ridge sits in front of the one above it.
    const ridges = svg.append("g").selectAll("g").data(years).join("g")
        .attr("class", "mark")
        .attr("transform", (d, i) => `translate(0,${base(i)})`);

    ridges.append("path").attr("class", d => `ridge ${ridgeClass(d.year)}`).attr("d", d => area(d.density));
    ridges.append("line").attr("class", "ridge-median")
        .attr("x1", d => x(d.median)).attr("x2", d => x(d.median))
        .attr("y1", 0).attr("y2", d => -h(densityAt(grid, d.density, d.median)));
    ridges.append("text")
        .attr("class", d => (d.year === 2019 || d.year === 2025 ? "value-label" : null))
        .attr("x", m.left - 8).attr("dy", "-0.2em").attr("text-anchor", "end").text(d => d.year);

    // Hit rows on top of every ridge.
    svg.append("g").selectAll("rect").data(years).join("rect").attr("class", "hit")
        .attr("x", 0).attr("width", width).attr("y", (d, i) => base(i) - row).attr("height", row)
        .on("mouseenter", function (event, d) {
            hoverOn(svg, ridges.filter(r => r.year === d.year));
            showTip(event, `<div class="tt-title">${d.year}</div>` +
                ttRow(ridgeClass(d.year), "Median course", gpa(d.median)) +
                `<div class="tt-row">Middle 50% of courses<span class="tt-value">${range(d.q1, d.q3)}</span></div>` +
                `<div class="tt-row">Courses<span class="tt-value">${d3.format(",")(d.n)}</span></div>`);
        })
        .on("mousemove", moveTip)
        .on("mouseleave", () => hoverOff(svg));
}

/* ---------- Chart 3: Split violin (course level, 2019 vs 2025) ---------- */

function drawViolin({ grid, levels }) {
    const m = { top: 36, right: 8, bottom: 30, left: 64 };
    const width = 760, height = 420;
    const svg = makeSvg("#chart-violin", width, height,
        "Split violin plot: distribution of course GPA by course level, 2019 on the left and 2025 on the right of each violin");

    const x0 = d3.scaleBand().domain(levels.map(d => d.level)).range([m.left, width - m.right]).padding(0.12);
    const y = d3.scaleLinear().domain([grid[0], grid[grid.length - 1]]).range([height - m.bottom, m.top]);
    const maxD = d3.max(levels, l => d3.max(YEARS, yr => d3.max(l[yr].density)));
    const w = d3.scaleLinear().domain([0, maxD]).range([0, x0.bandwidth() / 2 - 2]);

    svg.append("g").attr("class", "grid").attr("transform", `translate(${m.left},0)`)
        .call(d3.axisLeft(y).tickValues([1.5, 2, 2.5, 3, 3.5, 4]).tickSize(-(width - m.left - m.right)).tickFormat(gpaTick))
        .call(g => g.selectAll("text").attr("x", -6));
    svg.append("g").attr("class", "axis").attr("transform", `translate(0,${height - m.bottom})`)
        .call(d3.axisBottom(x0).tickSize(0).tickPadding(10));

    const halves = levels.flatMap(l => YEARS.map(yr => ({
        level: l.level, year: yr, side: yr === "2019" ? -1 : 1,
        cx: x0(l.level) + x0.bandwidth() / 2, ...l[yr], other: l,
    })));

    const g = svg.append("g").selectAll("g").data(halves).join("g").attr("class", "mark");

    // Each half starts 1px from the centre: a 2px surface gap between the two years.
    g.append("path").attr("class", d => `fill-${d.year}`)
        .attr("d", d => d3.area().curve(d3.curveBasis)
            .y((v, i) => y(grid[i]))
            .x0(d.cx + d.side)
            .x1(v => d.cx + d.side * (1 + w(v)))(d.density));

    // Quartile lines (thin) and median line (thick), drawn across each half.
    const statLine = (sel, key, cls) => sel.append("line").attr("class", cls)
        .attr("x1", d => d.cx + d.side).attr("x2", d => d.cx + d.side * (1 + w(densityAt(grid, d.density, d[key]))))
        .attr("y1", d => y(d[key])).attr("y2", d => y(d[key]));
    statLine(g, "q1", "violin-quartile");
    statLine(g, "q3", "violin-quartile");
    statLine(g, "median", "violin-median");

    // Selective label: change in the median, above each violin.
    svg.append("g").selectAll("text").data(levels).join("text").attr("class", "value-label")
        .attr("x", d => x0(d.level) + x0.bandwidth() / 2).attr("y", m.top - 14).attr("text-anchor", "middle")
        .text(d => `median ${signed(d["2025"].median - d["2019"].median)}`);

    g.append("rect").attr("class", "hit")
        .attr("x", d => (d.side < 0 ? d.cx - x0.bandwidth() / 2 : d.cx)).attr("width", x0.bandwidth() / 2)
        .attr("y", m.top).attr("height", height - m.top - m.bottom);

    g.on("mouseenter", function (event, d) {
            hoverOn(svg, d3.select(this));
            showTip(event, `<div class="tt-title">${d.level}, ${d.year}</div>` +
                ttRow(`fill-${d.year}`, "Median course", gpa(d.median)) +
                `<div class="tt-row">Middle 50% of courses<span class="tt-value">${range(d.q1, d.q3)}</span></div>` +
                `<div class="tt-row">Courses<span class="tt-value">${d3.format(",")(d.n)}</span></div>`);
        })
        .on("mousemove", moveTip)
        .on("mouseleave", () => hoverOff(svg));
}

/* ---------- Chart 4: Box plot + jittered points (subject, latest year) ---------- */

function drawBoxJitter(data) {
    data = data.slice().sort((a, b) => b.median - a.median);
    const m = { top: 8, right: 24, bottom: 28, left: 196 };
    const row = 38, width = 760, height = m.top + m.bottom + row * data.length;
    const svg = makeSvg("#chart-boxplot", width, height,
        "Box plot with jittered points: GPA of every course section in twelve large subjects in 2025");

    const lo = Math.min(1.5, Math.floor(d3.min(data, d => d.points[0]) * 2) / 2);
    const x = d3.scaleLinear().domain([lo, 4]).range([m.left, width - m.right]);
    const y = d3.scaleBand().domain(data.map(d => d.subject)).range([m.top, height - m.bottom]);
    const half = 9; // half box height
    const jitter = d3.randomUniform.source(d3.randomLcg(0.42))(-y.bandwidth() * 0.34, y.bandwidth() * 0.34);

    svg.append("g").attr("class", "grid").attr("transform", `translate(0,${height - m.bottom})`)
        .call(d3.axisBottom(x).tickValues(d3.range(Math.ceil(lo * 2) / 2, 4.01, 0.5)).tickSize(-(height - m.top - m.bottom)).tickFormat(gpaTick))
        .call(g => g.selectAll("text").attr("y", 10));
    svg.append("g").attr("class", "axis").attr("transform", `translate(${m.left},0)`)
        .call(d3.axisLeft(y).tickSize(0).tickPadding(10));

    const rows = svg.append("g").selectAll("g").data(data).join("g").attr("class", "mark")
        .attr("transform", d => `translate(0,${y(d.subject) + y.bandwidth() / 2})`);

    rows.selectAll("circle").data(d => d.points).join("circle").attr("class", "jitter-dot")
        .attr("r", 2.5).attr("cx", v => x(v)).attr("cy", () => jitter());

    rows.append("line").attr("class", "whisker").attr("x1", d => x(d.low)).attr("x2", d => x(d.q1));
    rows.append("line").attr("class", "whisker").attr("x1", d => x(d.q3)).attr("x2", d => x(d.high));
    ["low", "high"].forEach(k => rows.append("line").attr("class", "whisker")
        .attr("x1", d => x(d[k])).attr("x2", d => x(d[k])).attr("y1", -half / 2).attr("y2", half / 2));
    rows.append("rect").attr("class", "box")
        .attr("x", d => x(d.q1)).attr("width", d => x(d.q3) - x(d.q1)).attr("y", -half).attr("height", half * 2).attr("rx", 2);
    rows.append("line").attr("class", "box-median")
        .attr("x1", d => x(d.median)).attr("x2", d => x(d.median)).attr("y1", -half).attr("y2", half);

    rows.append("rect").attr("class", "hit")
        .attr("x", m.left).attr("width", width - m.left).attr("y", -y.bandwidth() / 2).attr("height", y.bandwidth());

    rows.on("mouseenter", function (event, d) {
            hoverOn(svg, d3.select(this));
            showTip(event, `<div class="tt-title">${d.subject}, 2025</div>` +
                `<div class="tt-row">Median course<span class="tt-value">${gpa(d.median)}</span></div>` +
                `<div class="tt-row">Middle 50% (box)<span class="tt-value">${range(d.q1, d.q3)}</span></div>` +
                `<div class="tt-row">Whiskers<span class="tt-value">${range(d.low, d.high)}</span></div>` +
                `<div class="tt-row">Lowest course<span class="tt-value">${gpa(d.points[0])}</span></div>` +
                `<div class="tt-row">Courses<span class="tt-value">${d.n}</span></div>`);
        })
        .on("mousemove", moveTip)
        .on("mouseleave", () => hoverOff(svg));
}

/* ---------- Load data and draw ---------- */

Promise.all([
    d3.json("data/gpa_by_year.json"),
    d3.json("data/gpa_ridgeline.json"),
    d3.json("data/gpa_violin.json"),
    d3.json("data/gpa_by_subject.json"),
]).then(([byYear, ridgeline, violin, bySubject]) => {
    drawFan(byYear);
    drawRidgeline(ridgeline);
    drawViolin(violin);
    drawBoxJitter(bySubject);
}).catch(err => {
    console.error(err);
    d3.selectAll("#distributions .chart").append("p").attr("class", "chart-note")
        .text("The chart data could not be loaded. If you opened this file directly, serve the folder over HTTP instead.");
});
