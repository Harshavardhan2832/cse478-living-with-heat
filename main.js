// Living With Heat: Phoenix Sky Harbor, 1950–2025
// CSE 478 course project. All charts are built with D3.js v7.

const START = 1950, END = 2025, BASE = [1951, 1980], MIN_OBS = 350;
const SUMMER = [5, 6, 7, 8]; // JS months: June–September
const tip = d3.select("#tip");

// Shared state. The threshold, measure and selected year link the charts together.
const state = { measure: "tmax", thresh: 110, year: 2024 };
const listeners = [];
const update = () => listeners.forEach(f => f());

function showTip(ev, html) {
  tip.html(html).style("opacity", 1);
  const w = tip.node().offsetWidth, h = tip.node().offsetHeight;
  let x = ev.clientX + 14, y = ev.clientY + 14;
  if (x + w > innerWidth - 8) x = ev.clientX - w - 14;
  if (y + h > innerHeight - 8) y = ev.clientY - h - 14;
  tip.style("left", x + "px").style("top", y + "px");
}
const hideTip = () => tip.style("opacity", 0);
const fmt = d3.format(".1f"), sgn = d3.format("+.1f");
const fmtDate = d3.timeFormat("%b %-d, %Y"), fmtDay = d3.timeFormat("%b %-d");
const measureWord = () => state.measure === "tmax" ? "high" : "low";

d3.csv("data/daily.csv", d => ({
  date: d3.timeParse("%Y-%m-%d")(d.date),
  tmax: d.tmax === "" ? null : +d.tmax,
  tmin: d.tmin === "" ? null : +d.tmin
})).then(raw => {
  const daily = raw.filter(d => d.date.getFullYear() >= START && d.date.getFullYear() <= END);
  daily.forEach(d => {
    d.year = d.date.getFullYear();
    d.month = d.date.getMonth();
    d.doy = d3.timeDay.count(d3.timeYear(d.date), d.date);
  });
  const byYear = d3.group(daily, d => d.year);
  // Only years with enough observed days are used for year-to-year comparisons.
  const years = d3.range(START, END + 1).filter(y => (byYear.get(y) || []).filter(d => d.tmax != null).length >= MIN_OBS);

  const annual = years.map(y => {
    const ds = byYear.get(y);
    return { year: y, tmax: d3.mean(ds, d => d.tmax), tmin: d3.mean(ds, d => d.tmin) };
  });
  const base = annual.filter(a => a.year >= BASE[0] && a.year <= BASE[1]);
  const b = { tmax: d3.mean(base, d => d.tmax), tmin: d3.mean(base, d => d.tmin) };
  annual.forEach(a => { a.atmax = a.tmax - b.tmax; a.atmin = a.tmin - b.tmin; });

  const summerDays = daily.filter(d => SUMMER.includes(d.month));
  const summers = years.map(y => {
    const ds = summerDays.filter(d => d.year === y);
    return { year: y, hi: d3.mean(ds, d => d.tmax), lo: d3.mean(ds, d => d.tmin) };
  });

  const qualifies = d =>
  d[state.measure] != null &&
  Math.round(d[state.measure]) >= state.thresh;
  const counts = () => years.map(y => ({ year: y, n: byYear.get(y).filter(qualifies).length }));

  const line = lineChart(annual);
  line.setStage(3); // show both lines and the gap annotation
  barChart(years, counts);
  ridgeline(summerDays);
  scatter(summers);
  calendar("#calChart", byYear, years, qualifies, { selectable: true });
  calendar("#calCompare", byYear, years, qualifies, { fixedYear: 1980 });
  radial(byYear, years, qualifies);

  // Chapter 2 controls
  const thresh = d3.select("#thresh"), out = d3.select("#threshOut");
  const syncRange = () => {
    const [lo, hi] = state.measure === "tmax" ? [100, 118] : [80, 96];
    thresh.attr("min", lo).attr("max", hi).property("value", state.thresh);
    out.text(state.thresh + "°F");
  };
  thresh.on("input", e => { state.thresh = +e.target.value; out.text(state.thresh + "°F"); update(); });
  d3.select("#measure").on("change", e => {
    state.measure = e.target.value;
    state.thresh = state.measure === "tmax" ? 110 : 90;
    syncRange(); update();
  });
  syncRange();
  update();
});


/* ---------- Chapter 1: Anomaly line chart, revealed step by step ---------- */
function lineChart(annual) {
  const W = 920, H = 380, m = { t: 24, r: 120, b: 32, l: 52 };
  const svg = d3.select("#lineChart").append("svg").attr("viewBox", `0 0 ${W} ${H}`)
    .attr("role", "img").attr("aria-label", "Line chart of yearly temperature differences from the 1951 to 1980 average for daytime highs and overnight lows");
  const x = d3.scaleLinear([START, END], [m.l, W - m.r]);
  const y = d3.scaleLinear(d3.extent(annual.flatMap(d => [d.atmax, d.atmin])), [H - m.b, m.t]).nice();

  const band = svg.append("rect").attr("x", x(BASE[0])).attr("width", x(BASE[1]) - x(BASE[0]))
    .attr("y", m.t).attr("height", H - m.t - m.b).attr("fill", "var(--surface-2)");
  svg.append("g").attr("class", "gridline").attr("transform", `translate(${m.l},0)`)
    .call(d3.axisLeft(y).ticks(6).tickSize(-(W - m.l - m.r)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${H - m.b})`).call(d3.axisBottom(x).tickFormat(d3.format("d")));
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(6).tickFormat(d => sgn(d) + "°F"));
  svg.append("line").attr("x1", m.l).attr("x2", W - m.r).attr("y1", y(0)).attr("y2", y(0)).attr("stroke", "var(--ink-3)");
  const bandLabel = svg.append("text").attr("class", "lbl strong").attr("x", x(BASE[0]) + 8).attr("y", m.t + 16).text("1951–1980 baseline");
  svg.append("text").attr("class", "lbl").attr("x", m.l + 4).attr("y", y(0) - 6).text("0 = baseline average");

  const series = [
    { key: "atmax", name: "Daytime highs", color: "var(--highs)", on: true },
    { key: "atmin", name: "Overnight lows", color: "var(--lows)", on: true }
  ];
  const lineGen = k => d3.line().x(d => x(d.year)).y(d => y(d[k])).curve(d3.curveMonotoneX);
  // 11-year centered rolling average for the bold line; single years stay thin.
  const roll = k => annual.map(d => ({ year: d.year, [k]: d3.mean(annual.filter(e => Math.abs(e.year - d.year) <= 5), e => e[k]) }));
  const rolled = Object.fromEntries(series.map(s => [s.key, roll(s.key)]));

  const g = svg.selectAll(".s").data(series).join("g").attr("class", "s");
  g.append("path").attr("fill", "none").attr("stroke", d => d.color).attr("stroke-width", 1).attr("opacity", .35).attr("d", d => lineGen(d.key)(annual));
  g.append("path").attr("fill", "none").attr("stroke", d => d.color).attr("stroke-width", 2.5).attr("d", d => lineGen(d.key)(rolled[d.key]));
  g.append("text").attr("class", "lbl strong").attr("x", W - m.r + 8)
    .attr("y", d => y(rolled[d.key].at(-1)[d.key]) + 4).text(d => d.name);

  // Annotation for the final step: the gap between nights and days.
  const lastHi = rolled.atmax.at(-1).atmax, lastLo = rolled.atmin.at(-1).atmin;
  const recent = annual.filter(a => a.year >= 2016);
  const recHi = d3.mean(recent, d => d.atmax), recLo = d3.mean(recent, d => d.atmin);
  const gap = svg.append("g").attr("opacity", 0).style("transition", "opacity .6s");
  // Bracket inside the plot at 2016–2025, between the two average lines.
  const gx = x(2015), gHi = y(recHi), gLo = y(recLo);
  gap.append("path").attr("d", `M${gx + 6},${gHi}h-6V${gLo}h6`).attr("fill", "none").attr("stroke", "var(--ink)").attr("stroke-width", 1.5);
  gap.append("text").attr("class", "lbl ridge-label").attr("x", gx - 8).attr("y", (gHi + gLo) / 2 - 4).attr("text-anchor", "end").text("2016–2025: nights rose");
  gap.append("text").attr("class", "lbl strong ridge-label").attr("x", gx - 8).attr("y", (gHi + gLo) / 2 + 12).attr("text-anchor", "end")
    .text(`${sgn(recLo)}°F vs. ${sgn(recHi)}°F for days`);

  const buttons = d3.select("#lineControls").selectAll("button").data(series).join("button").attr("class", "toggle")
    .html(d => `<span class="swatch" style="background:${d.color}"></span>${d.name}`)
    .on("click", function (e, d) { d.on = !d.on; render(); });
  d3.select("#lineControls").append("span").attr("class", "note").text("Thin: each year · Bold: 11-year average");

  function render() {
    g.attr("opacity", d => d.on ? 1 : 0);
    buttons.classed("off", d => !d.on);
  }

  // Crosshair tooltip
  const cross = svg.append("line").attr("y1", m.t).attr("y2", H - m.b).attr("stroke", "var(--ink-3)").attr("stroke-dasharray", "3 3").attr("opacity", 0);
  const dots = svg.selectAll(".dot").data(series).join("circle").attr("r", 4).attr("fill", d => d.color).attr("stroke", "#fff").attr("stroke-width", 2).attr("opacity", 0);
  svg.append("rect").attr("x", m.l).attr("y", m.t).attr("width", W - m.l - m.r).attr("height", H - m.t - m.b).attr("fill", "transparent")
    .on("mousemove", ev => {
      const yr = Math.round(x.invert(d3.pointer(ev)[0])), d = annual.find(a => a.year === yr);
      if (!d) return;
      cross.attr("x1", x(yr)).attr("x2", x(yr)).attr("opacity", 1);
      dots.attr("cx", x(yr)).attr("cy", s => y(d[s.key])).attr("opacity", s => s.on ? 1 : 0);
      showTip(ev, `<b>${yr}</b><br>Avg high ${fmt(d.tmax)}°F (<b>${sgn(d.atmax)}°</b>)<br>Avg low ${fmt(d.tmin)}°F (<b>${sgn(d.atmin)}°</b>)`);
    })
    .on("mouseleave", () => { cross.attr("opacity", 0); dots.attr("opacity", 0); hideTip(); });

  // Each scroll step sets which layers are visible.
  function setStage(i) {
    series[0].on = i >= 1;
    series[1].on = i >= 2;
    band.attr("fill", i === 0 ? "#f6dcc9" : "var(--surface-2)");
    bandLabel.attr("opacity", 1);
    gap.attr("opacity", i >= 3 ? 1 : 0);
    render();
  }
  return { setStage };
}

/* ---------- Chapter 2: Bar chart of qualifying days ---------- */
function barChart(years, counts) {
  const W = 920, H = 320, m = { t: 24, r: 16, b: 32, l: 40 };
  const svg = d3.select("#barChart").append("svg").attr("viewBox", `0 0 ${W} ${H}`)
    .attr("role", "img").attr("aria-label", "Bar chart of days per year that met the temperature threshold");
  const x = d3.scaleBand(years, [m.l, W - m.r]).padding(0.15);
  const y = d3.scaleLinear().range([H - m.b, m.t]);
  const grid = svg.append("g").attr("class", "gridline").attr("transform", `translate(${m.l},0)`);
  const yAx = svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`);
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${H - m.b})`)
    .call(d3.axisBottom(x).tickValues(years.filter(y => y % 10 === 0)).tickFormat(d3.format("d")));
  const bars = svg.append("g");
  const dec = svg.append("g");
  const ann = svg.append("text").attr("class", "lbl strong");
  svg.append("text").attr("class", "lbl").attr("x", m.l + 4).attr("y", m.t - 8).text("Days per year · black lines show each decade's average");

  listeners.push(() => {
    const data = counts();
    y.domain([0, Math.max(10, d3.max(data, d => d.n))]).nice();
    grid.call(d3.axisLeft(y).ticks(5).tickSize(-(W - m.l - m.r)).tickFormat(""));
    yAx.call(d3.axisLeft(y).ticks(5));
    const fill = state.measure === "tmax" ? "var(--highs)" : "var(--lows)";
    bars.selectAll("path").data(data, d => d.year).join("path")
      .attr("d", d => roundTop(x(d.year), y(d.n), x.bandwidth(), y(0) - y(d.n), 2))
      .attr("fill", fill).attr("opacity", d => d.year === state.year ? 1 : .75)
      .attr("stroke", d => d.year === state.year ? "var(--ink)" : "none").attr("stroke-width", 1.5)
      .style("cursor", "pointer")
      .on("mousemove", (ev, d) => showTip(ev, `<b>${d.year}</b><br><b>${d.n}</b> days with a ${measureWord()} ≥ ${state.thresh}°F<br><span class="note">Click to open in the calendar</span>`))
      .on("mouseleave", hideTip)
      .on("click", (ev, d) => { state.year = d.year; update(); });
    const decs = d3.rollups(data, v => d3.mean(v, d => d.n), d => Math.floor(d.year / 10) * 10);
    dec.selectAll("line").data(decs).join("line")
      .attr("x1", d => x(Math.max(d[0], years[0]))).attr("x2", d => x(Math.min(d[0] + 9, years.at(-1))) + x.bandwidth())
      .attr("y1", d => y(d[1])).attr("y2", d => y(d[1])).attr("stroke", "var(--ink)").attr("stroke-width", 2);
    const max = data.reduce((a, b) => b.n > a.n ? b : a);
    ann.attr("x", x(max.year) - 6).attr("y", y(max.n) + 4).attr("text-anchor", "end").text(`Record: ${max.year}, ${max.n} days`);
  });
}
function roundTop(x, y, w, h, r) {
  if (h <= 0) return "";
  r = Math.min(r, h, w / 2);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}

/* ---------- Chapter 3: Ridgeline plot of summer temperatures by decade ---------- */
function ridgeline(summerDays) {
  const W = 920, H = 460, m = { t: 30, r: 20, b: 36, l: 70 };
  const decades = d3.range(1950, 2030, 10);
  const svg = d3.select("#ridgeChart").append("svg").attr("viewBox", `0 0 ${W} ${H}`)
    .attr("role", "img").attr("aria-label", "Ridgeline plot of summer temperature distributions by decade");
  const yBand = d3.scaleBand(decades, [m.t + 40, H - m.b]).paddingInner(0);
  const x = d3.scaleLinear().range([m.l, W - m.r]);
  const xAx = svg.append("g").attr("class", "axis").attr("transform", `translate(0,${H - m.b})`);
  const ridges = svg.append("g");
  const medianPath = svg.append("path").attr("fill", "none").attr("stroke", "var(--ink)").attr("stroke-width", 1).attr("stroke-dasharray", "3 3").attr("pointer-events", "none");
  const medians = svg.append("g").attr("pointer-events", "none");
  const threshLine = svg.append("g").attr("pointer-events", "none");
  svg.append("text").attr("class", "lbl").attr("x", W - m.r).attr("y", H - 4).attr("text-anchor", "end").text("Temperature (°F)");
  let key = "tmin";

  d3.select("#ridgeControls").selectAll("button")
    .data([{ k: "tmin", t: "Overnight lows" }, { k: "tmax", t: "Daytime highs" }]).join("button")
    .attr("class", "toggle").text(d => d.t)
    .on("click", (e, d) => { key = d.k; draw(); });
  d3.select("#ridgeControls").append("span").attr("class", "note").text("June–September · the vertical line is your Chapter 2 threshold when the measure matches");

  // Epanechnikov kernel density estimate
  const kde = (bw, xs) => v => xs.map(t => [t, d3.mean(v, s => { const u = (t - s) / bw; return Math.abs(u) <= 1 ? 0.75 * (1 - u * u) / bw : 0; })]);

  function draw() {
    d3.select("#ridgeControls").selectAll("button").classed("off", d => d.k !== key);
    const dom = key === "tmax" ? [80, 120] : [55, 100];
    x.domain(dom);
    xAx.call(d3.axisBottom(x).ticks(8).tickFormat(d => d + "°"));
    const xs = d3.range(dom[0], dom[1] + 0.5, 0.5);
    const dens = decades.map(dc => {
      const v = summerDays.filter(d => d.year >= dc && d.year < dc + 10 && d[key] != null).map(d => d[key]);
      return { dc, v, med: d3.median(v), curve: kde(2.2, xs)(v) };
    });
    const maxD = d3.max(dens, d => d3.max(d.curve, c => c[1]));
    const h = d3.scaleLinear([0, maxD], [0, yBand.step() * 2.1]);
    const shade = d3.scaleSequential(key === "tmax" ? d3.interpolateOranges : d3.interpolateBlues).domain([1930, 2040]);
    const area = d3.area().x(c => x(c[0])).y0(0).y1(c => -h(c[1])).curve(d3.curveBasis);

    ridges.selectAll("g.r").data(dens, d => d.dc).join(en => {
      const gg = en.append("g").attr("class", "r");
      gg.append("path").attr("class", "a");
      gg.append("text").attr("class", "lbl strong dl");
      return gg;
    })
      .attr("transform", d => `translate(0,${yBand(d.dc) + yBand.step()})`)
      .each(function (d) {
        const gg = d3.select(this);
        gg.select(".a").transition().duration(500).attr("d", area(d.curve))
          .attr("fill", shade(d.dc)).attr("fill-opacity", .9).attr("stroke", "var(--surface)").attr("stroke-width", 1.5);
        gg.select(".dl").attr("x", m.l - 10).attr("y", -4).attr("text-anchor", "end").text(d.dc + "s");
      })
      .on("mousemove", (ev, d) => {
        const above =  d.v.filter(v => Math.round(v) >= state.thresh).length / d.v.length;
        showTip(ev, `<b>${d.dc}s summers</b><br>Typical (median) ${key === "tmax" ? "high" : "low"}: <b>${fmt(d.med)}°F</b>` +
          (key === state.measure ? `<br>Days at or above ${state.thresh}°F: <b>${d3.format(".0%")(above)}</b>` : ""));
      })
      .on("mouseleave", hideTip);

    // Median markers sit on top of all ridges so the next ridge never hides them.
    medians.selectAll("g").data(dens, d => d.dc).join(en => {
      const gg = en.append("g");
      gg.append("circle").attr("r", 3.5).attr("fill", "var(--ink)").attr("stroke", "#fff").attr("stroke-width", 1.5);
      gg.append("text").attr("class", "lbl ridge-label").attr("x", 6).attr("y", -6).style("font-size", "11px");
      return gg;
    })
      .attr("transform", d => `translate(${x(d.med)},${yBand(d.dc) + yBand.step()})`)
      .select("text").text(d => `median ${fmt(d.med)}°`);
    // Connect the medians to show the drift across decades.
    medianPath.attr("d", d3.line().x(d => x(d.med)).y(d => yBand(d.dc) + yBand.step())(dens));

    const show = key === state.measure && state.thresh >= x.domain()[0] && state.thresh <= x.domain()[1];
    threshLine.selectAll("*").remove();
    if (show) {
      threshLine.append("line").attr("x1", x(state.thresh)).attr("x2", x(state.thresh)).attr("y1", m.t + 14).attr("y2", H - m.b)
        .attr("stroke", "var(--accent)").attr("stroke-width", 1.5);
      threshLine.append("text").attr("class", "lbl strong").attr("x", x(state.thresh) + 4).attr("y", m.t + 24).style("fill", "var(--accent)").text(`Threshold ${state.thresh}°F`);
    }
  }
  listeners.push(draw);
}

/* Chapter 4: Connected scatterplot of summers  */
function scatter(summers) {
  const W = 920, H = 520, m = { t: 20, r: 30, b: 48, l: 60 };
  const svg = d3.select("#scatterChart").append("svg").attr("viewBox", `0 0 ${W} ${H}`)
    .attr("role", "img").attr("aria-label", "Connected scatterplot of average summer high against average summer low for each year");
  const x = d3.scaleLinear(d3.extent(summers, d => d.hi), [m.l, W - m.r]).nice();
  const y = d3.scaleLinear(d3.extent(summers, d => d.lo), [H - m.b, m.t]).nice();
  const color = d3.scaleSequential(t => d3.interpolateYlOrRd(0.25 + t * 0.75)).domain([START, END]);

  svg.append("g").attr("class", "gridline").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(6).tickSize(-(W - m.l - m.r)).tickFormat(""));
  svg.append("g").attr("class", "gridline").attr("transform", `translate(0,${H - m.b})`).call(d3.axisBottom(x).ticks(8).tickSize(-(H - m.t - m.b)).tickFormat(""));
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${H - m.b})`).call(d3.axisBottom(x).ticks(8).tickFormat(d => d + "°"));
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(6).tickFormat(d => d + "°"));
  svg.append("text").attr("class", "lbl").attr("x", W - m.r).attr("y", H - 10).attr("text-anchor", "end").text("Average summer high (°F) → hotter days");
  svg.append("text").attr("class", "lbl").attr("transform", `translate(16,${m.t}) rotate(-90)`).attr("text-anchor", "end").text("Average summer low (°F) → warmer nights");

  // Reference: what equal warming of days and nights would look like, from the baseline summer.
  const bs = summers.filter(d => d.year >= BASE[0] && d.year <= BASE[1]);
  const x0 = d3.mean(bs, d => d.hi), y0 = d3.mean(bs, d => d.lo);
  // Line of slope 1 through the baseline point: y - y0 = x - x0, clipped to the plot area.
  const xs = Math.max(x.domain()[0], x0 + (y.domain()[0] - y0));
  const xe = Math.min(x.domain()[1], x0 + (y.domain()[1] - y0));
  svg.append("line").attr("x1", x(xs)).attr("y1", y(y0 + xs - x0)).attr("x2", x(xe)).attr("y2", y(y0 + xe - x0))
    .attr("stroke", "var(--ink-3)").attr("stroke-dasharray", "5 4");
  svg.append("text").attr("class", "lbl").attr("x", x(xe) - 6).attr("y", y(y0 + xe - x0) + 16).attr("text-anchor", "end")
    .text("If days and nights had warmed equally");
  svg.append("circle").attr("cx", x(x0)).attr("cy", y(y0)).attr("r", 6).attr("fill", "none").attr("stroke", "var(--ink)").attr("stroke-width", 1.5);
  svg.append("text").attr("class", "lbl").attr("x", x(x0) + 10).attr("y", y(y0) + 16).text("1951–1980 average summer");

  svg.append("path").datum(summers).attr("fill", "none").attr("stroke", "var(--ink-3)").attr("stroke-opacity", .45).attr("stroke-width", 1)
    .attr("d", d3.line().x(d => x(d.hi)).y(d => y(d.lo)).curve(d3.curveCatmullRom.alpha(0.5)));
  const dots = svg.append("g").selectAll("circle").data(summers).join("circle")
    .attr("cx", d => x(d.hi)).attr("cy", d => y(d.lo)).attr("r", 5.5).attr("fill", d => color(d.year))
    .attr("stroke", "#fff").attr("stroke-width", 1.5).style("cursor", "pointer")
    .on("mousemove", (ev, d) => showTip(ev, `<b>Summer ${d.year}</b><br>Avg high <b>${fmt(d.hi)}°F</b><br>Avg low <b>${fmt(d.lo)}°F</b>`))
    .on("mouseleave", hideTip)
    .on("click", (ev, d) => { state.year = d.year; update(); document.getElementById("ch5").scrollIntoView({ behavior: "smooth" }); });
  const labelled = [1950, 1980, 2000, 2024];
  svg.append("g").selectAll("text").data(summers.filter(d => labelled.includes(d.year))).join("text")
    .attr("class", "lbl strong").attr("x", d => x(d.hi) + 9).attr("y", d => y(d.lo) + 4).text(d => d.year);
  const sel = svg.append("circle").attr("r", 10).attr("fill", "none").attr("stroke", "var(--ink)").attr("stroke-width", 2).attr("pointer-events", "none");

  // Color legend for year
  const lg = svg.append("g").attr("transform", `translate(${m.l + 16},${m.t + 10})`);
  const gid = "yrgrad";
  const grad = svg.append("defs").append("linearGradient").attr("id", gid);
  d3.range(0, 1.01, .2).forEach(t => grad.append("stop").attr("offset", t).attr("stop-color", color(START + t * (END - START))));
  lg.append("rect").attr("width", 140).attr("height", 8).attr("rx", 2).attr("fill", `url(#${gid})`);
  lg.append("text").attr("class", "lbl").style("font-size", "10px").attr("y", 22).text(START);
  lg.append("text").attr("class", "lbl").style("font-size", "10px").attr("x", 140).attr("y", 22).attr("text-anchor", "end").text(END);

  listeners.push(() => {
    const d = summers.find(s => s.year === state.year);
    sel.attr("opacity", d ? 1 : 0);
    if (d) sel.attr("cx", x(d.hi)).attr("cy", y(d.lo));
    dots.attr("r", s => s.year === state.year ? 7 : 5.5);
  });
}

/* ---------- Chapter 5: Calendar heatmap (selected year, optional comparison year) ---------- */
function calendar(container, byYear, years, qualifies, opts) {
  const cell = 14, W = 53 * cell + 60, H = 7 * cell + 80;
  const wrap = d3.select(container);
  const svg = wrap.append("svg").attr("viewBox", `0 0 ${W} ${H}`)
    .attr("role", "img").attr("aria-label", "Calendar heatmap of daily high temperatures");
  const color = d3.scaleSequential(d3.interpolateOranges).domain([40, 118]);
  const title = svg.append("text").attr("class", "lbl strong").attr("x", 36).attr("y", 12).style("font-size", "13px");
  const g = svg.append("g").attr("transform", "translate(36,34)");
  ["Sun", "", "Tue", "", "Thu", "", "Sat"].forEach((d, i) => g.append("text").attr("class", "lbl").attr("x", -8).attr("y", i * cell + 10).attr("text-anchor", "end").style("font-size", "10px").text(d));
  const months = g.append("g");
  const cells = g.append("g");

  if (opts.selectable) {
    const sel = d3.select("#yearSel").on("change", e => { state.year = +e.target.value; update(); });
    sel.selectAll("option").data(years.slice().reverse()).join("option").attr("value", d => d).text(d => d);
    listeners.push(() => sel.property("value", state.year));
    const lg = svg.append("g").attr("transform", `translate(36,${H - 22})`);
    const stops = d3.range(40, 121, 10);
    lg.selectAll("rect").data(stops).join("rect").attr("x", (d, i) => i * 30).attr("width", 28).attr("height", 8).attr("fill", d => color(d));
    lg.selectAll("text").data(stops).join("text").attr("class", "lbl").style("font-size", "10px").attr("x", (d, i) => i * 30).attr("y", 20).text(d => d + "°");
    lg.append("rect").attr("x", 290).attr("width", 12).attr("height", 8).attr("fill", "var(--missing)");
    lg.append("text").attr("class", "lbl").style("font-size", "10px").attr("x", 306).attr("y", 8).text("Missing");
    lg.append("rect").attr("x", 360).attr("width", 12).attr("height", 8).attr("fill", "none").attr("stroke", "var(--ink)").attr("stroke-width", 1.5);
    lg.append("text").attr("class", "lbl").style("font-size", "10px").attr("x", 376).attr("y", 8).text("Met your threshold");
  } else {
    wrap.style("display", "none");
    d3.select("#cmp1980").on("click", function () {
      const on = wrap.style("display") === "none";
      wrap.style("display", on ? null : "none");
      d3.select(this).classed("off", !on).text(on ? "Hide 1980" : "Compare with 1980");
    }).classed("off", true);
  }

  listeners.push(() => {
    const yr = opts.fixedYear || state.year;
    const all = d3.timeDays(new Date(yr, 0, 1), new Date(yr + 1, 0, 1));
    const rows = byYear.get(yr) || [];
    const lookup = new Map(rows.map(d => [+d.date, d]));
    const n = rows.filter(qualifies).length;
    title.text(`${yr}: ${n} days with a ${measureWord()} at or above ${state.thresh}°F`);
    const wk = d => d3.timeWeek.count(d3.timeYear(d), d);
    cells.selectAll("rect").data(all, d => +d).join("rect")
      .attr("width", cell - 2).attr("height", cell - 2).attr("rx", 2)
      .attr("x", d => wk(d) * cell).attr("y", d => d.getDay() * cell)
      .attr("fill", d => { const r = lookup.get(+d); return r && r.tmax != null ? color(r.tmax) : "var(--missing)"; })
      .attr("stroke", d => { const r = lookup.get(+d); return r && qualifies(r) ? "var(--ink)" : "none"; }).attr("stroke-width", 1.5)
      .on("mousemove", (ev, d) => {
        const r = lookup.get(+d);
        showTip(ev, r && r.tmax != null ? `<b>${fmtDate(d)}</b><br>High <b>${r.tmax}°F</b> · Low <b>${r.tmin ?? "–"}°F</b>` : `<b>${fmtDate(d)}</b><br>No observation`);
      }).on("mouseleave", hideTip);
    months.selectAll("text").data(d3.timeMonths(new Date(yr, 0, 1), new Date(yr + 1, 0, 1))).join("text")
      .attr("class", "lbl").style("font-size", "10px").attr("x", d => wk(d) * cell).attr("y", -6).text(d3.timeFormat("%b"));
  });
}

/* ---------- Chapter 6: Heat Season Fingerprint (innovative radial view) ----------
   A custom radial layout: rings = years (radius), angle = day of year (cyclic),
   colored arcs = qualifying days (color = temperature), ticks = first/last qualifying day. */
function radial(byYear, years, qualifies) {
  const S = 640, R0 = 60, R1 = 290;
  const svg = d3.select("#radialChart").append("svg").attr("viewBox", `${-S / 2 - 80} ${-S / 2} ${S + 160} ${S}`).style("max-width", "760px").style("margin", "0 auto")
    .attr("role", "img").attr("aria-label", "Radial chart: one ring per year from 1950 at the center to 2025 at the edge, with extreme heat days marked around each ring");
  const allYears = d3.range(START, END + 1);
  const r = d3.scaleBand(allYears, [R0, R1]).paddingInner(0.12);
  const ang = d3.scaleLinear([0, 366], [0, 2 * Math.PI]);
  const color = d3.scaleSequential(d3.interpolateOranges).domain([96, 120]);
  const colorLow = d3.scaleSequential(d3.interpolateBlues).domain([84, 98]);
  let maxYear = END, timer = null;

  const mStarts = d3.timeMonths(new Date(2001, 0, 1), new Date(2002, 0, 1));
  const doy = d => d3.timeDay.count(d3.timeYear(d), d);
  svg.append("g").selectAll("line").data(mStarts).join("line")
    .attr("x1", d => R0 * Math.sin(ang(doy(d)))).attr("y1", d => -R0 * Math.cos(ang(doy(d))))
    .attr("x2", d => (R1 + 6) * Math.sin(ang(doy(d)))).attr("y2", d => -(R1 + 6) * Math.cos(ang(doy(d))))
    .attr("stroke", "var(--grid)");
  svg.append("g").selectAll("text").data(mStarts).join("text").attr("class", "lbl").attr("text-anchor", "middle")
    .attr("x", d => (R1 + 20) * Math.sin(ang(doy(d) + 15))).attr("y", d => -(R1 + 20) * Math.cos(ang(doy(d) + 15)) + 4)
    .text(d3.timeFormat("%b"));
  const arc = d3.arc();
  const ringPath = y => arc({ innerRadius: r(y), outerRadius: r(y) + r.bandwidth(), startAngle: 0, endAngle: 2 * Math.PI });
  const rings = svg.append("g").selectAll("path").data(allYears).join("path")
    .attr("d", ringPath).attr("fill", y => years.includes(y) ? "var(--surface-2)" : "var(--missing)");
  const segs = svg.append("g").attr("pointer-events", "none");
  const marks = svg.append("g").attr("pointer-events", "none");
  const hl = svg.append("path").attr("fill", "none").attr("stroke", "var(--ink)").attr("stroke-width", 1.5).attr("pointer-events", "none");
  svg.append("g").selectAll("text").data([1950, 1975, 2000, 2025]).join("text").attr("class", "lbl")
    .style("font-size", "10px").attr("x", -4).attr("y", y => -(r(y) + r.bandwidth() / 2) + 3).attr("text-anchor", "end").text(d => d);
  const center = svg.append("text").attr("class", "lbl strong").attr("text-anchor", "middle").attr("y", -4).style("font-size", "15px");
  const centerYr = svg.append("text").attr("class", "lbl").attr("text-anchor", "middle").attr("y", 16).style("font-size", "13px");

  rings.style("cursor", "pointer")
    .on("mousemove", (ev, y) => {
      if (!years.includes(y)) return showTip(ev, `<b>${y}</b><br>Too many missing days`);
      const q = byYear.get(y).filter(qualifies);
      const f = q[0], l = q.at(-1);
      showTip(ev, `<b>${y}</b><br><b>${q.length}</b> qualifying days` + (f ? `<br>First: ${fmtDay(f.date)}<br>Last: ${fmtDay(l.date)}<br>Season span: <b>${l.doy - f.doy + 1}</b> days` : ""));
      hl.attr("d", ringPath(y));
    })
    .on("mouseleave", () => { hideTip(); hl.attr("d", years.includes(state.year) ? ringPath(state.year) : null); })
    .on("click", (ev, y) => { if (years.includes(y)) { state.year = y; update(); } });

  function draw() {
    const c = state.measure === "tmax" ? color : colorLow;
    const q = years.filter(y => y <= maxYear).flatMap(y => byYear.get(y).filter(qualifies));
    segs.selectAll("path").data(q, d => +d.date).join("path")
      .attr("d", d => arc({ innerRadius: r(d.year), outerRadius: r(d.year) + r.bandwidth(), startAngle: ang(d.doy), endAngle: ang(d.doy + 1) + 0.002 }))
      .attr("fill", d => c(d[state.measure]));
    const fl = years.filter(y => y <= maxYear).map(y => { const v = byYear.get(y).filter(qualifies); return v.length ? [y, v[0].doy, v.at(-1).doy + 1] : null; }).filter(Boolean);
    marks.selectAll("g").data(fl, d => d[0]).join(en => { const g = en.append("g"); g.append("line").attr("class", "a"); g.append("line").attr("class", "b"); return g; })
      .each(function ([y, a, b]) {
        const tick = (sel, d) => sel.attr("x1", r(y) * Math.sin(ang(d))).attr("y1", -r(y) * Math.cos(ang(d)))
          .attr("x2", (r(y) + r.bandwidth()) * Math.sin(ang(d))).attr("y2", -(r(y) + r.bandwidth()) * Math.cos(ang(d)))
          .attr("stroke", "var(--ink)").attr("stroke-width", 1.2);
        tick(d3.select(this).select(".a"), a); tick(d3.select(this).select(".b"), b);
      });
    hl.attr("d", years.includes(state.year) ? ringPath(state.year) : null);
    center.text(`${state.measure === "tmax" ? "High" : "Low"} ≥ ${state.thresh}°F`);
    centerYr.text(maxYear < END ? `through ${maxYear}` : "1950–2025");
  }
  listeners.push(draw);

  // Play animation: reveal the rings year by year.
  const btn = d3.select("#play").on("click", () => {
    if (timer) { timer.stop(); timer = null; maxYear = END; draw(); btn.text("▶ Play 1950 → 2025"); return; }
    maxYear = START - 1; btn.text("■ Stop");
    timer = d3.interval(() => {
      maxYear++; draw();
      if (maxYear >= END) { timer.stop(); timer = null; btn.text("▶ Play 1950 → 2025"); }
    }, 90);
  });

  // Legend
  const lg = svg.append("g").attr("transform", `translate(${S / 2 - 10},${S / 2 - 70})`);
  lg.append("text").attr("class", "lbl").text("Day's temperature");
  const grad = svg.append("defs").append("linearGradient").attr("id", "rg");
  const stops = grad.selectAll("stop").data(d3.range(0, 1.01, .25)).join("stop").attr("offset", t => t);
  lg.append("rect").attr("y", 8).attr("width", 120).attr("height", 8).attr("fill", "url(#rg)");
  listeners.push(() => stops.attr("stop-color", t => (state.measure === "tmax" ? d3.interpolateOranges : d3.interpolateBlues)(0.15 + t * 0.85)));
  lg.append("text").attr("class", "lbl").style("font-size", "10px").attr("y", 30).text("At threshold");
  lg.append("text").attr("class", "lbl").style("font-size", "10px").attr("x", 120).attr("y", 30).attr("text-anchor", "end").text("Hotter");
}
