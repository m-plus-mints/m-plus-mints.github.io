/* Page behaviour: tabs, side panel, back-to-top button, chart entrances, legend filters, data tables.
 * Loaded before the chart files, which use whenTabOpens(), animate(), drawLegend() and addTable().
 */

/* ---------- Tabs: each section of the story is one tab, addressed by its #id ---------- */

const panels = Array.from(document.querySelectorAll("main > section"));
const tabLinks = Array.from(document.querySelectorAll(".tabs a"));
const siteTitle = document.title;
const waiting = new Map(); // section id -> functions to run the first time it opens
const opened = new Set();

/* Charts are only loaded and drawn when their tab is first opened. */
function whenTabOpens(id, fn) {
    if (opened.has(id)) fn().then(() => { if (landOn) landOn(); });
    else waiting.set(id, [...(waiting.get(id) || []), fn]);
}
function openCharts(id) {
    opened.add(id);
    const drawing = Promise.all((waiting.get(id) || []).map(fn => fn()));
    waiting.delete(id);
    return drawing;
}

const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
let currentPanel = null;

let picked = null; // the part a link was pressed for: it stays marked until the reader scrolls on
let landOn = null; // set while a link into a tab waits for the charts above it to be drawn

function showTab(moveFocus) {
    const target = document.getElementById(location.hash.slice(1));
    const panel = (target && target.closest("main > section")) || panels[0];

    panels.forEach(p => p.classList.toggle("is-active", p === panel));
    tabLinks.forEach(a => {
        if (a.hash === `#${panel.id}`) {
            a.setAttribute("aria-current", "page");
            const bar = a.parentElement;
            bar.scrollLeft = a.offsetLeft - bar.offsetLeft - (bar.clientWidth - a.offsetWidth) / 2;
            document.title = panel === panels[0] ? siteTitle : `${a.textContent} | ${siteTitle}`;
        } else {
            a.removeAttribute("aria-current");
        }
    });
    d3.select(".tooltip").classed("is-visible", false);
    const sameTab = panel === currentPanel;
    currentPanel = panel;
    const place = target && target !== panel ? target : panel;
    picked = place;
    if (moveFocus) {
        place.tabIndex = -1;
        place.focus({ preventScroll: true }); // screen readers continue from the new place
    }
    landOn = null;
    if (place === panel) {
        window.scrollTo(0, 0);
    } else {
        place.scrollIntoView({ behavior: sameTab && !calm.matches ? "smooth" : "auto" });
        // Charts drawn above the target push it down, so land on it again once they are in.
        if (!sameTab) landOn = () => { if (currentPanel === panel) place.scrollIntoView(); landOn = null; };
    }
    openCharts(panel.id).then(() => { if (landOn && opened.has(panel.id) && panel.querySelector(".chart svg")) landOn(); });
    updateSidePanel();
}

/* ---------- Side panel: "On this page", built from the data-nav labels in each tab ---------- */

const wide = window.matchMedia("(min-width: 1200px)");
const sidePanels = new Map(); // section -> { box, links, targets, fill }

panels.forEach(panel => {
    const targets = Array.from(panel.querySelectorAll("[data-nav]"));
    const nav = d3.select(panel).select(".section-body").insert("nav", ":first-child")
        .attr("class", "side-panel").attr("aria-label", "On this page");
    const box = nav.append("details");
    box.append("summary").text("On this page");
    const list = box.append("div").attr("class", "side-list");
    const fill = list.append("span").attr("class", "side-fill");
    const links = list.append("ol").selectAll("li").data(targets).join("li").append("a")
        .attr("href", d => `#${d.id}`).text(d => d.dataset.nav)
        .on("click", function (event) {
            if (!wide.matches) box.node().open = false;
            if (location.hash === this.hash) { event.preventDefault(); showTab(true); } // same link pressed twice
        });
    sidePanels.set(panel, { box: box.node(), links: links.nodes(), targets, fill: fill.node() });
});

function openSidePanels() { sidePanels.forEach(p => { p.box.open = wide.matches; }); }
wide.addEventListener("change", openSidePanels);
openSidePanels();

/* Mark the part being read. Two charts side by side share a row, so both are marked. */
["wheel", "touchmove", "keydown"].forEach(type =>
    window.addEventListener(type, () => { picked = null; }, { passive: true }));

function updateSidePanel() {
    if (!currentPanel) return;
    const { links, targets, fill } = sidePanels.get(currentPanel);
    const tops = targets.map(t => Math.round(t.getBoundingClientRect().top));
    const line = window.innerHeight * 0.35;
    const atEnd = window.scrollY > 0 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
    const reached = tops.filter(t => t <= line);
    const chosen = targets.indexOf(picked);
    const row = chosen >= 0 ? tops[chosen] : atEnd ? tops[tops.length - 1] : reached.length ? Math.max(...reached) : null;
    let last = null;
    links.forEach((a, i) => {
        const here = chosen >= 0 ? i === chosen : tops[i] === row;
        a.classList.toggle("is-here", here);
        if (here && !last) a.setAttribute("aria-current", "location");
        else a.removeAttribute("aria-current");
        if (here) last = a;
    });
    fill.style.height = last ? `${last.offsetTop + last.offsetHeight}px` : "0";
}

let queued = false;
function queueUpdate() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; updateSidePanel(); });
}
window.addEventListener("scroll", queueUpdate, { passive: true });
window.addEventListener("resize", queueUpdate);

/* ---------- Back to top ---------- */

document.getElementById("to-top").addEventListener("click", () => {
    picked = null;
    window.scrollTo({ top: 0, behavior: calm.matches ? "auto" : "smooth" });
    currentPanel.tabIndex = -1;
    currentPanel.focus({ preventScroll: true });
});

/* ---------- Chart entrances: each chart builds itself once, when it first comes into view ----------
 * animate() only tags marks; style.css holds the motion, and drops all of it for reduced motion.
 */

function animate(selection, kind, delay = () => 0) {
    return selection.classed(`enter-${kind}`, true).style("--delay", (d, i) => `${Math.round(delay(d, i))}ms`);
}

const entrance = new IntersectionObserver(entries => entries.forEach(e => {
    if (!e.isIntersecting) return;
    e.target.classList.add("is-in");
    entrance.unobserve(e.target);
}), { rootMargin: "0px 0px -15% 0px" });
document.querySelectorAll(".chart").forEach(c => entrance.observe(c));

window.addEventListener("hashchange", () => {
    if (location.hash !== "#content") showTab(true); // #content is the skip link
});
window.addEventListener("beforeprint", () => panels.forEach(p => openCharts(p.id)));

/* ---------- Legends: pressing an entry singles out its marks; pressing it again shows all ---------- */

function drawLegend(node, items) {
    const buttons = d3.select(node).selectAll("button").data(items).join("button")
        .attr("type", "button").attr("class", "legend-item").attr("aria-pressed", "false")
        .html(d => `<span class="swatch ${d.cls}${d.dot ? " dot" : ""}${d.line ? " line" : ""}"></span>${d.label}`);

    buttons.on("click", function (event, picked) {
        const release = this.getAttribute("aria-pressed") === "true";
        buttons.attr("aria-pressed", d => String(!release && d === picked));
        const svg = d3.select(node.closest("figure")).select(".chart svg");
        items.forEach(d => svg.selectAll(`.${d.cls}`).classed("is-dimmed", !release && d !== picked));
    });
}

/* ---------- Data tables: the numbers behind each chart, for reading without the picture ---------- */

function addTable(chart, header, rows) {
    const figure = d3.select(document.querySelector(chart).closest("figure"));
    const box = figure.append("details").attr("class", "data-table");
    box.append("summary").text("Show the numbers");
    const table = box.append("div").attr("class", "table-scroll").attr("tabindex", 0).append("table");
    table.append("thead").append("tr").selectAll("th").data(header).join("th").attr("scope", "col").text(d => d);
    table.append("tbody").selectAll("tr").data(rows).join("tr").each(function (row) {
        d3.select(this).selectAll("*").data(row).join((enter) => enter.append((d, i) => document.createElement(i ? "td" : "th")))
            .text(d => d);
    });
    table.selectAll("tbody th").attr("scope", "row");
}

/* ---------- Small screens: say so when a chart is wider than its card ---------- */

document.querySelectorAll(".chart").forEach(chart => {
    const hint = document.createElement("p");
    hint.className = "swipe-hint";
    hint.textContent = "Swipe the chart sideways to see all of it.";
    chart.after(hint);
    new ResizeObserver(() => hint.classList.toggle("is-needed", chart.scrollWidth > chart.clientWidth + 4)).observe(chart);
    new MutationObserver(() => hint.classList.toggle("is-needed", chart.scrollWidth > chart.clientWidth + 4)).observe(chart, { childList: true });
});

showTab(false);
