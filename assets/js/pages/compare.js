// Compare countries: the answers of every country question by question (dots, with collapsible sections, under a
// pinned row with each country's score across all areas), the distribution of area scores (ridgelines), de jure
// against de facto scores area by area (scatters), and where the answer is "I don't know" (bars). Countries can be
// limited to one World Bank region.
import { d3, loadMeta, loadGrid, params, setParams, pageUrl, segmented, tabs, fillSelect, responsive, onColours,
  esc, pct, num, plural, flagImg, flagUrl, dotSvg, dotLegend, scoreColor, darker, gradeChip, answerParts, htmlTips,
  svgButton, showError, SECTORS, cssVar, lpSeries, allSeries, lpColour, pal, isDark, withTip, sectorLabel, t, tx,
  loadAnswers, domainOf, tip, itemText, masked, onAnon, regionMenu, fontText } from "../core.js?v=5edd673058";
import { drawRidges } from "../charts/ridges.js?v=5edd673058";
import { drawLpScatters } from "../charts/scatter.js?v=5edd673058";

const $ = id => document.getElementById(id);
const CHEV = `<svg class="chev" viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

try {
  const meta = await loadMeta();
  const P = params();
  let sector = ["HRM", "PFM"].includes(P.get("s")) ? P.get("s") : "HRM";
  let year = meta.years.includes(+P.get("y")) ? +P.get("y") : meta.years[0];
  const regions = [...new Set(meta.withData.map(c => c.region).filter(Boolean))].sort();
  let region = regions.includes(P.get("r")) ? P.get("r") : "";
  let order = ["name", "score", "answered"].includes(P.get("o")) ? P.get("o") : "name";
  // question by question with scores (dots) or without (tiles with the answers' own words, nothing scored): from the
  // address (?u=1), else as last chosen in this browser
  const stored = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const store = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } };
  let unscored = P.has("u") ? P.get("u") === "1" : stored("pic-unscored") === "1";
  let tint = stored("pic-tile-tint") !== "0";      // identical answers share a light tint (unscored view)
  if (unscored && order === "score") order = "name";
  // in a country's version the other countries have no question-level scores, so there is no question-by-question
  // tab and no region filter (a region would point to a country)
  const VIEWS = meta.self ? ["dist", "lp", "missing"] : ["grid", "dist", "lp", "missing"];
  let view = VIEWS.includes(P.get("v")) ? P.get("v") : VIEWS[0];
  const distMode = { HRM: "all", PFM: "all" };   // all questions, or de jure and de facto
  let missView = P.get("m") === "bars" ? "bars" : "table";   // "I don't know" answers as a table or as bar charts
  // the size of the charts in the distribution, de jure against de facto and the bar charts of "I don't know": how many
  // side by side (1 to 6; two to start with, fewer when the window is too narrow for them) and how tall (the usual height
  // until the reader types another or drags the bar under the charts)
  const size = { dist: { cols: 2, h: null }, lp: { cols: 2, h: null }, missing: { cols: 2, h: null } };
  const H_LIM = { dist: [50, 400], lp: [180, 900], missing: [140, 700] };   // height limits, in pixels
  const MIN_W = { dist: 180, lp: 200, missing: 180 };                       // narrowest chart, in pixels
  const used = { dist: {}, lp: {}, missing: {} };                           // the height in use and the rows stacked
  const clampN = (v, a, b) => Math.max(a, Math.min(b, v));
  const fitCols = (k, el) => Math.max(1, Math.min(size[k].cols, Math.floor((el.clientWidth + 32) / MIN_W[k])));
  const REDRAW = { dist: () => drawDist(), lp: () => drawLp(), missing: () => drawMissing() };
  // after a chart is drawn: the height field shows the height in use
  const sized = k => r => {
    used[k] = r;
    const i = $(`${k}-size`).querySelector(".sp-h"), b = $(`${k}-size`).querySelector(".sp-reset");
    if (i && r.h && document.activeElement !== i) i.value = Math.round(r.h);
    if (b) b.hidden = size[k].h == null;
  };
  ["dist", "lp", "missing"].forEach(k => {
    const box = $(`${k}-size`);
    box.innerHTML = `<label title="${t("Charts side by side (1 to 6)")}">${t("Columns")} <input type="number" class="sp-cols" min="1" max="6" step="1" value="${size[k].cols}"></label>` +
      `<label title="${t("Height of each chart, in pixels")}">${t("Height")} <input type="number" class="sp-h" min="${H_LIM[k][0]}" max="${H_LIM[k][1]}" step="10"> px</label>` +
      `<button type="button" class="btn-quiet sp-reset" hidden>${t("Usual height")}</button>`;
    box.querySelector(".sp-cols").addEventListener("change", e => {
      const v = Math.round(+e.target.value);
      size[k].cols = clampN(Number.isFinite(v) && v > 0 ? v : 2, 1, 6);
      e.target.value = size[k].cols;
      REDRAW[k]();
    });
    box.querySelector(".sp-h").addEventListener("change", e => {
      const v = +e.target.value;
      size[k].h = Number.isFinite(v) && v > 0 ? clampN(Math.round(v), ...H_LIM[k]) : null;
      REDRAW[k]();
    });
    box.querySelector(".sp-reset").addEventListener("click", () => { size[k].h = null; REDRAW[k](); });
    // the bar under the charts: drag it (or use the arrow keys on it) to make every chart taller or shorter
    const grip = $(`${k}-grip`);
    grip.setAttribute("role", "separator");
    grip.setAttribute("aria-orientation", "horizontal");
    grip.tabIndex = 0;
    grip.title = t("Drag to make the charts taller or shorter");
    grip.innerHTML = `<span aria-hidden="true"></span>`;
    let start = null, raf = 0;
    const setH = h => {
      const v = Math.round(clampN(h, ...H_LIM[k]));
      if (v === size[k].h) return;
      size[k].h = v;
      if (!raf) raf = requestAnimationFrame(() => { raf = 0; REDRAW[k](); });
    };
    grip.addEventListener("pointerdown", e => {
      if (!used[k].h) return;
      start = { y: e.clientY, h: used[k].h, rows: Math.max(1, used[k].rows || 1) };
      grip.setPointerCapture(e.pointerId);
      grip.classList.add("is-drag");
      e.preventDefault();
    });
    grip.addEventListener("pointermove", e => { if (start) setH(start.h + (e.clientY - start.y) / start.rows); });
    const end = () => { start = null; grip.classList.remove("is-drag"); };
    grip.addEventListener("pointerup", end);
    grip.addEventListener("pointercancel", end);
    grip.addEventListener("keydown", e => {
      if (!used[k].h || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
      e.preventDefault();
      setH(used[k].h + (e.key === "ArrowDown" ? 10 : -10));
    });
  });
  // "I don't know": the share coloured with the five colours of the chosen palette (those of the answers' dots), read
  // the other way round: 80% or more in the lowest-answer colour, under 20% in the best-answer colour; the same in the
  // table and in the bar charts. (A smooth blend would turn the middle shares greyish, too close to "I don't know".)
  const idkColor = v => scoreColor(1 - v);
  // dark or white text, whichever reads better on a colour
  const inkOn = c => {
    const r = d3.rgb(c), f = u => { u /= 255; return u <= 0.03928 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(r.r) + 0.7152 * f(r.g) + 0.0722 * f(r.b) > 0.22 ? "#1b2430" : "#ffffff";
  };
  const idkLegend = () => {
    const stops = [0, 0.2, 0.4, 0.6, 0.8].map(v => `${idkColor(v + 0.1)} ${v * 100}% ${v * 100 + 20}%`).join(",");
    return `<span class="key">${t("Share of the area's points answered \"I don't know\":")}</span><span class="key">${pct(0)}<span class="ramp" style="background:linear-gradient(90deg,${stops})"></span>${pct(1)}</span>`;
  };
  const hl = meta.byIso.has(P.get("hl")) ? P.get("hl") : meta.self;
  const open = new Set();
  let grid = null;

  fillSelect($("year"), meta.years.map(y => ({ value: y, label: String(y) })), year);
  $("year").addEventListener("change", e => { year = +e.target.value; load(); });
  segmented($("sector"), [{ value: "HRM", html: sectorLabel("HRM") }, { value: "PFM", html: sectorLabel("PFM") }], sector, v => { sector = v; open.clear(); if (unscored) openAll(); load(); });
  fillSelect($("region"), [{ value: "", label: t("All regions") }, ...regions.map(r => ({ value: r, label: t(r) }))], region);
  $("region").addEventListener("change", e => { region = e.target.value; setParams({ r: region || null }); draw(); });
  regionMenu($("region"));
  // without scores, countries cannot be ordered by score
  const drawOrder = () => segmented($("order"), [{ value: "name", label: t("Name") }, ...(unscored && view === "grid" ? [] : [{ value: "score", label: t("Score") }]),
    { value: "answered", label: t("Share answered") }], order, v => { order = v; setParams({ o: v === "name" ? null : v }); draw(); });
  drawOrder();
  segmented($("grid-mode"), [{ value: "scored", label: t("Scored") }, { value: "unscored", label: t("Unscored") }], unscored ? "unscored" : "scored", v => {
    unscored = v === "unscored";
    store("pic-unscored", unscored ? "1" : "0");
    setParams({ u: unscored ? "1" : null });
    if (unscored && order === "score") { order = "name"; setParams({ o: null }); }
    if (unscored && !openedForTiles) { openAll(); openedForTiles = true; }
    drawOrder();
    drawGrid();
  });
  let openedForTiles = false;
  if (unscored && view === "grid") { openAll(); openedForTiles = true; }
  tabs($("tabs"), [{ value: "grid", label: t("Question by question") }, { value: "dist", label: t("Distribution of scores") },
    { value: "lp", label: t("De jure against de facto") }, { value: "missing", label: t("I don't know answers") }].filter(x => VIEWS.includes(x.value)), view, v => { view = v; showView(); });
  if (meta.self) { $("region").closest(".field").hidden = true; }

  function showView() {
    ["grid", "dist", "lp", "missing"].forEach(k => { $("view-" + k).hidden = k !== view; });
    setParams({ v: view === VIEWS[0] ? null : view });
    drawOrder();
    draw();
  }

  async function load() {
    grid = await loadGrid(year, sector);
    setParams({ s: sector === "HRM" ? null : sector, y: year === meta.years[0] ? null : year });
    draw();
  }

  /* ------------------------------------------------------------ which countries, in which order */
  function countries() {
    // in a country's version the question grid has that country only; the others come from the scores
    // with Anonymize on (header), each country comes as a stand-in: grey dot, "Country n" (core.js masked())
    const list = (meta.self ? meta.withData.map(c => c.iso3) : grid.countries).map(i => meta.byIso.get(i)).filter(c => c && c.runs[sector] && c.runs[sector].year === year)
      .map(c => masked(meta, c));
    const sel = region ? list.filter(c => c.region === region) : list;
    const total = c => (meta.scoreOf(c.iso3, sector, "Total", "all", year) || {}).score ?? -1;
    const answered = c => { const r = meta.countOf(c.iso3, sector, year); return r && (r.answered + r.idk) ? r.answered / (r.answered + r.idk) : -1; };
    const key = order === "score" ? total : order === "answered" ? answered : null;
    return key ? sel.sort((a, b) => key(b) - key(a) || a.name.localeCompare(b.name)) : sel.sort((a, b) => (a.anon === b.anon ? 0 : a.anon ? 1 : -1) || a.name.localeCompare(b.name, document.documentElement.lang || "en", { numeric: true }));
  }

  function draw() {
    if (!grid) return;
    if (view === "grid") drawGrid();
    if (view === "dist") drawDist();
    if (view === "lp") drawLp();
    if (view === "missing") drawMissing();
  }

  /* ------------------------------------------------------------ question by question */
  // average score of a set of questions in one country (weighted by the points each question carries)
  function avg(qs, iso) {
    let e = 0, p = 0;
    qs.forEach(q => { const cell = (grid.items[q.id] || {})[iso]; if (cell && cell[1] != null && q.points > 0) { e += q.points * cell[1]; p += q.points; } });
    return p ? e / p : null;
  }
  // the pinned top row: each country's score across all areas, as a larger dot with the score written inside (dark or
  // white figures, whichever reads better on the dot's colour)
  const totalDot = v => {
    if (v == null) return `<svg width="30" height="30" aria-hidden="true"><circle cx="15" cy="15" r="13" fill="none" stroke="var(--line-3)" stroke-dasharray="2 2"/></svg>`;
    const f = scoreColor(v), c = d3.rgb(f), lum = (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) / 255;
    return `<svg width="30" height="30" aria-hidden="true"><circle cx="15" cy="15" r="14" fill="${f}" stroke="${darker(f)}"/>` +
      `<text x="15" y="15" dy="0.35em" text-anchor="middle" font-size="${v >= 0.995 ? 10 : 11.5}" font-weight="700" fill="${lum > 0.58 ? "#13202e" : "#ffffff"}" style="font-variant-numeric:tabular-nums">${Math.round(v * 100)}</text></svg>`;
  };
  const avgDot = v => (v == null ? `<svg width="14" height="14" aria-hidden="true"><circle cx="7" cy="7" r="5.5" fill="none" stroke="var(--line-3)" stroke-dasharray="2 2"/></svg>`
    : `<svg width="16" height="16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="${scoreColor(v)}" stroke="${darker(scoreColor(v))}"/></svg>`);

  function drawGrid() {
    $("view-grid").classList.toggle("is-unscored", unscored);
    if (unscored) { drawTiles(); return; }
    unwiden();
    $("grid-legend").innerHTML = dotLegend();
    const st = meta.structure[sector], cs = countries();
    const cellOf = (q, iso) => { const x = (grid.items[q.id] || {})[iso]; return x ? { st: x[0], s: x[1], a: x[2], g: x[3] } : null; };
    let h = `<table class="dgrid"><thead><tr><th class="qcol">${t("Question")}</th>${cs.map(c => `<th class="${c.iso3 === hl ? "is-hl" : ""}"><div class="fl"><a href="${pageUrl("country.html", { c: c.iso3, s: sector })}" title="${esc(t("Open {name}'s profile", { name: c.name }))}">${flagImg(c, 24)}</a><span>${c.code || c.iso3}</span></div></th>`).join("")}</tr>`;
    const hlStyle = iso => (iso === hl ? ` style="box-shadow: inset 2px 0 0 var(--ink), inset -2px 0 0 var(--ink)"` : "");
    h += `<tr class="g-total"><th class="qcol">${t("All areas")}</th>${cs.map(c => `<th data-tip="total" data-c="${c.iso3}"${hlStyle(c.iso3)}>${totalDot((meta.scoreOf(c.iso3, sector, "Total", "all", year) || {}).score)}</th>`).join("")}</tr></thead><tbody>`;
    st.sections.forEach(sec => {
      const qs = st.questions.filter(q => q.sec === sec.id);
      const sOpen = open.has("s:" + sec.id);
      const num = sector === "HRM" ? sec.id : String(+sec.id);
      h += `<tr class="g-sec${sOpen ? " is-open" : ""}" data-k="s:${esc(sec.id)}"><td class="qcol">${CHEV}<span class="muted" style="font-family:var(--font-text);font-size:var(--fs-xs);margin-right:6px">${esc(num)}</span>${esc(sec.label)}</td>${cs.map(c => { const v = avg(qs, c.iso3); return `<td data-tip="sec" data-k="${esc(sec.id)}" data-c="${c.iso3}"${hlStyle(c.iso3)}>${avgDot(v)}</td>`; }).join("")}</tr>`;
      if (!sOpen) return;
      sec.subsections.forEach(sub => {
        const sq = qs.filter(q => q.sub === sub.id);
        const uOpen = open.has("u:" + sub.id);
        h += `<tr class="g-sub${uOpen ? " is-open" : ""}" data-k="u:${esc(sub.id)}"><td class="qcol">${CHEV}${esc(sub.label)}</td>${cs.map(c => `<td data-tip="sub" data-k="${esc(sub.id)}" data-c="${c.iso3}"${hlStyle(c.iso3)}>${avgDot(avg(sq, c.iso3))}</td>`).join("")}</tr>`;
        if (!uOpen) return;
        // a question asked item by item (a SurveyCTO field list): its prompt on a row of its own, with no dots, then
        // one row per item, starting with "…" (it continues the prompt above)
        let stem = null;
        sq.forEach(q => {
          const key = q.item ? `${q.n}|${q.text}` : null;
          if (key && key !== stem) {
            h += `<tr class="g-stem"><td class="qcol"><span class="qn">${esc(q.n)}</span>${esc(q.text)}</td>${cs.map(c => `<td${hlStyle(c.iso3)}></td>`).join("")}</tr>`;
          }
          stem = key;
          const label = q.item ? `<span class="ell">…</span>${esc(itemText(q.item))}` : `<span class="qn">${esc(q.n)}</span>${esc(q.text)}`;
          h += `<tr class="g-q${q.item ? " g-item" : ""}"><td class="qcol" title="${esc(q.item ? `${q.n || ""} ${q.text} … ${itemText(q.item)}`.trim() : q.text)}">${label}</td>${cs.map(c => `<td class="cell" data-tip="q" data-pin="1" data-q="${esc(q.id)}" data-c="${c.iso3}"${hlStyle(c.iso3)}>${dotSvg(cellOf(q, c.iso3), q, 13)}</td>`).join("")}</tr>`;
        });
      });
    });
    h += `</tbody></table>`;
    $("grid").innerHTML = cs.length ? h : `<div class="empty">${t("No country in this region has answers for this questionnaire yet.")}</div>`;
    // the "All areas" row sticks right under the row of flags
    const top = $("grid").querySelector("thead tr");
    if (top) $("grid").style.setProperty("--dg-h", top.offsetHeight + "px");
    $("grid-note").textContent = `${plural(cs.length, "country", "countries")}. ${t("Click a flag to open the country's profile.")}`;
    if ($("grid").querySelector("tr.g-q")) prefetch(cs.map(c => c.iso3));
  }


  /* ------------------------------------------------------------ question by question, without scores: tiles */
  // Every answer as a tile holding the chosen option in the questionnaire's own words (or the written answer), with no
  // score and no average anywhere: the rows follow the questionnaire, section by section, as on the country page. The
  // text of a row is set in one size, the largest at which every country's answer fits in three lines (14 to 11 px);
  // when even 11 px is not enough, the row switches to a bolder, slightly larger key part (the words before the
  // option's explanation, e.g. "Hybrid of political and administrative") followed by the rest in a smaller type, always
  // in full. Within a row, identical answers share a light tint from a set of colours of the same lightness, in no
  // order of value, so they read as "the same answer" and never as better or worse; "I don't know" is light grey.
  // Pointing at a tile outlines the other tiles of the row with the same answer.
  // a country's column: as wide as fits all countries next to the questions, between 96 and 132 pixels. When the
  // countries need more room than the page, the table widens into the page's margins, up to the window's width less
  // 24 pixels on each side (so on a laptop about eleven countries show at once and the table scrolls sideways for
  // the rest; on a wide screen all eighteen can fit)
  const TILE_MIN = 96, TILE_MAX = 132, QCOL_W = 240, EDGE = 24;
  let TILE_W = TILE_MAX;
  function sizeTiles(n) {
    const page = $("grid").parentElement.clientWidth, room = Math.max(page, document.documentElement.clientWidth - 2 * EDGE);
    TILE_W = Math.max(TILE_MIN, Math.min(TILE_MAX, Math.floor((room - QCOL_W - 4) / Math.max(1, n))));
    const need = QCOL_W + n * TILE_W + 4, w = Math.min(need, room);
    // centred on the page: the margins on both sides take the same share of the extra width
    $("grid").style.width = w > page ? `${w}px` : "";
    $("grid").style.marginLeft = w > page ? `${(page - w) / 2}px` : "";
  }
  const unwiden = () => { $("grid").style.width = ""; $("grid").style.marginLeft = ""; };
  const SIZES = [14, 13, 12, 11];                     // font sizes tried for a row, largest first
  const MAX_LINES = 3;                                // lines an answer may take before the row switches to key words
  const TEXT_LINES = 6;                               // a written answer (open question) is cut after this many lines
  // hues taken in this order, neighbours far apart; no strong blue or orange, the ends of the score palettes
  const TINT_HUES = [95, 195, 330, 150, 290, 60, 120, 0];
  const tintOf = i => (isDark() ? d3.hcl(TINT_HUES[i % 8], 14, 30) : d3.hcl(TINT_HUES[i % 8], 12, 93)).formatHex();
  const ctx2d = document.createElement("canvas").getContext("2d");
  const textW = (s, px, wt = 400) => { ctx2d.font = `${wt} ${px}px ${fontText()}`; return ctx2d.measureText(s).width; };
  // lines a text takes at a size in a box `w` wide, wrapped at spaces (a word longer than the box breaks)
  // lines a text takes at a font size in a width; a line may also break after a slash (tests/interviews). With
  // strict, a word wider than the tile counts as not fitting, so that a smaller size is tried before a word is
  // hyphenated; otherwise such a word counts the lines it takes once hyphenated
  // the pieces a line may end after: words, and the parts of a word after a slash or a hyphen (government-wide)
  const SPLIT = /(?<=\/|\p{L}-)(?=\p{L})/u;
  // a per cent sign stays with its number (French and Spanish write "100 %")
  const glueNums = s => String(s).replace(/(\d)[ \t]+%/g, "$1\u00A0%");
  const chunks = s => glueNums(s).split(/[ \t\n]+/).filter(Boolean).flatMap(x => x.split(SPLIT).map((c, i) => ({ c, glue: i > 0 })));
  function linesOf(s, px, w, wt = 400, strict = true) {
    const words = chunks(s);
    let n = words.length ? 1 : 0, cur = 0;
    const sp = textW(" ", px, wt);
    for (const { c, glue } of words) {
      const ww = textW(c, px, wt), gap = glue ? 0 : sp;
      if (ww > w) {
        if (strict) return 99;
        n += (cur ? 1 : 0) + Math.ceil(ww / w) - 1; cur = ww % w; continue;
      }
      if (cur && cur + gap + ww > w) { n++; cur = ww; } else cur = cur ? cur + gap + ww : ww;
    }
    return n;
  }
  // a word too long for the tile (Implementation, Improvement, administrativas) gets soft hyphens where it may break,
  // between syllables as near the tile's edge as possible (before a consonant that comes before a vowel: Implemen-
  // tation, Improve-ment); the browser shows the hyphen only where the line breaks. Done here rather than with CSS
  // hyphenation, which some browsers cannot do for every language
  const VOWEL = /[aeiouyàâäáéèêëíîïóôöúùûü]/i;
  function softHyphens(word, px, wt, w) {
    const out = [];
    let rest = word;
    while (rest.length > 6 && textW(rest, px, wt) > w) {
      let n = rest.length - 3;
      while (n > 3 && textW(rest.slice(0, n) + "-", px, wt) > w) n--;
      let b = n;
      for (let i = n; i >= Math.max(3, n - 5); i--) {
        const a = rest[i - 1], c = rest[i], d = rest[i + 1] || "";
        if (/\p{L}/u.test(a) && /\p{L}/u.test(c) && !VOWEL.test(c) && VOWEL.test(d) && (VOWEL.test(a) || VOWEL.test(rest[i - 2] || ""))) { b = i; break; }
      }
      out.push(rest.slice(0, b));
      rest = rest.slice(b);
    }
    out.push(rest);
    return out.join("\u00AD");
  }
  // tile text: a line may break after a slash (tests/ interviews) or a hyphen (government- wide), never inside a range
  // of numbers (10-50%)
  const brk = (s, px = 11, wt = 400) => glueNums(s).split(/([ \t\n]+)/).map(x => {
    if (!x.trim()) return x;
    const w = TILE_W - 20;
    return x.split(SPLIT).map(c => esc(textW(c, px, wt) > w ? softHyphens(c, px, wt, w) : c).replace(/(\d)-(\d)/g, "$1\u2011$2")).join("<wbr>");
  }).join("");
  // the key words of an option and the rest: split at the first " (", ", ", ": " or dash
  function keyRest(s) {
    s = String(s);
    const m = /\s\(|,\s|:\s|\s[–—-]\s/.exec(s.slice(2));
    if (!m) return [s, ""];
    const i = m.index + 2, sep = m[0];
    return sep.startsWith(" (") ? [s.slice(0, i), s.slice(i + 1)] : [s.slice(0, i + 1).trim(), s.slice(i + sep.length)];
  }
  // what a tile says, and the key that groups identical answers
  function tileOf(q, x) {
    if (!x) return { kind: "none", parts: [], key: "none" };
    const [st, , a] = x;
    if (st === "idk") return { kind: "idk", parts: [t("I don't know")], key: "idk" };
    if (st === "closed") return { kind: "closed", parts: [t("Not asked")], key: "closed" };
    if (st === "upload") return { kind: "closed", parts: [t("Not answerable from documents")], key: "upload" };
    const open = !(q.options || []).length || /^(text|integer|decimal)$/.test(q.type || "");
    const parts = open ? [String(a ?? "").trim()] : answerParts(a, q);
    const codes = open ? [] : String(a ?? "").split(/\n+|\s+(?=\d{1,3}:\s)/).map(z => (z.match(/^\s*(\d{1,3})\s*:/) || [])[1]).filter(Boolean);
    return { kind: open ? "text" : "answer", parts: parts.length ? parts : [String(a ?? "")], key: open ? "t:" + parts.join("|").toLowerCase() : "o:" + (codes.length ? codes.sort().join(",") : parts.join("|")), codes };
  }
  // one row's type: a size at which every answer fits, or key words and the rest ("split")
  // (an answer with several options ticked lists them one under the other: each may take two lines)
  function rowStyle(tiles) {
    const w = TILE_W - 20;
    // with strict, every word whole; otherwise long words hyphenated, with a line more allowed
    const fits = (px, strict) => tiles.every(tl => tl.kind !== "answer" || (tl.parts.length > 1
      ? tl.parts.every(p => linesOf(p, px, w, 400, strict) <= (strict ? 2 : 3))
      : linesOf(tl.parts[0] || "", px, w, 400, strict) <= MAX_LINES + (strict ? 0 : 1)));
    for (const px of SIZES) if (fits(px, true)) return { px, split: false };
    // no size keeps every word whole: the largest size at which the answers fit with the long words hyphenated
    for (const px of SIZES) if (fits(px, false)) return { px, split: false };
    return { px: 11, split: true };
  }
  // tints: each option keeps the same tint wherever it appears (its place in the questionnaire's list of options picks
  // the colour, and the colours are in no order of value); several options ticked, or written answers, take the
  // colours in the order they first appear in the row
  function tintsOf(q, tiles) {
    if (!tint) return new Map();
    const optIndex = new Map((q.options || []).map((o, i) => [(String(o).match(/^\s*(\d{1,3})\s*:/) || [])[1], i]));
    const keys = [...new Set(tiles.filter(tl => tl.kind === "answer" || tl.kind === "text").map(tl => tl.key))];
    if (!keys.length) return new Map();
    const shared = keys.some(k => tiles.filter(tl => tl.key === k).length > 1);
    if (tiles.some(tl => tl.kind === "text") && (!shared || keys.length > TINT_HUES.length)) return new Map();
    const single = k => { const c = k.startsWith("o:") ? k.slice(2).split(",") : []; return c.length === 1 && optIndex.has(c[0]) ? optIndex.get(c[0]) : null; };
    const used = new Set(keys.map(single).filter(i => i != null).map(i => i % TINT_HUES.length));
    let next = 0;
    return new Map(keys.map(k => {
      const i = single(k);
      if (i != null) return [k, tintOf(i)];
      while (used.has(next % TINT_HUES.length) && next < 64) next++;   // combinations take colours no single option of the row uses
      used.add(next % TINT_HUES.length);
      return [k, tintOf(next++)];
    }));
  }
  function tileHtml(tl, rs, bg) {
    const body = tl.parts.map(p => {
      if (rs.split && tl.kind === "answer") {
        const [k, r] = keyRest(p);
        // an option with no explanation to set apart stays in plain type
        return r ? `<span class="tl"><b class="tk">${brk(k, 12.5, 700)}</b> <span class="tr">${brk(r, 10.5)}</span></span>` : `<span class="tl tl-plain">${brk(k, 12)}</span>`;
      }
      return `<span class="tl">${brk(p, tl.kind === "answer" ? rs.px : 11)}</span>`;
    }).join("");
    return `<div class="tile t-${tl.kind}" data-key="${esc(tl.key)}"${bg ? ` style="background:${bg}"` : ""}>${body}</div>`;
  }
  const tileLegend = () => `<span class="key"><span class="tile-k" style="background:${tint ? tintOf(0) : "var(--panel)"}">${esc(t("Yes"))}</span>${t("Answer chosen, in the questionnaire's words")}</span>` +
    `<span class="key"><span class="tile-k t-idk">…</span>${t("I don't know")}</span>` +
    `<span class="key"><span class="tile-k t-closed"></span>${t("Not asked")}</span>` +
    `<label class="key tint-key"><input type="checkbox" id="g-tint"${tint ? " checked" : ""}>${t("Same answers share a tint")}</label>`;
  function openAll() { const st = meta.structure[sector]; st.sections.forEach(x => { open.add("s:" + x.id); x.subsections.forEach(u => open.add("u:" + u.id)); }); }

  function drawTiles() {
    const st = meta.structure[sector], cs = countries();
    $("grid-legend").innerHTML = tileLegend();
    const n = cs.length;
    sizeTiles(n);
    let h = `<table class="dgrid tgrid" style="--tw:${TILE_W}px;--qw:${QCOL_W}px"><thead><tr><th class="qcol">${t("Question")}</th>${cs.map(c => `<th class="${c.iso3 === hl ? "is-hl" : ""}"><div class="fl"><a href="${pageUrl("country.html", { c: c.iso3, s: sector })}" title="${esc(t("Open {name}'s profile", { name: c.name }))}">${flagImg(c, 24)}</a><span>${esc(c.code || c.iso3)}</span></div></th>`).join("")}</tr></thead><tbody>`;
    st.sections.forEach(sec => {
      const qs = st.questions.filter(q => q.sec === sec.id);
      const sOpen = open.has("s:" + sec.id);
      const nm = sector === "HRM" ? sec.id : String(+sec.id);
      h += `<tr class="g-sec${sOpen ? " is-open" : ""}" data-k="s:${esc(sec.id)}"><td class="qcol">${CHEV}<span class="muted" style="font-family:var(--font-text);font-size:var(--fs-xs);margin-right:6px">${esc(nm)}</span>${esc(sec.label)}</td><td colspan="${n}"></td></tr>`;
      if (!sOpen) return;
      sec.subsections.forEach(sub => {
        const sq = qs.filter(q => q.sub === sub.id);
        if (!sq.length) return;
        const uOpen = open.has("u:" + sub.id);
        h += `<tr class="g-sub${uOpen ? " is-open" : ""}" data-k="u:${esc(sub.id)}"><td class="qcol">${CHEV}${esc(sub.label)}</td><td colspan="${n}"></td></tr>`;
        if (!uOpen) return;
        let stem = null;
        // one font size per question: the items of a question with several parts (2.01.03 … academic qualifications,
        // … previous work experience) share the size that fits all of them
        const tilesOf = new Map(sq.map(q => [q.id, cs.map(c => tileOf(q, (grid.items[q.id] || {})[c.iso3]))]));
        const stemOf = q => q.item ? `${q.n}|${q.text}` : "q:" + q.id;
        const styleOf = new Map();
        sq.forEach(q => { const k = stemOf(q); if (!styleOf.has(k)) styleOf.set(k, rowStyle(sq.filter(x => stemOf(x) === k).flatMap(x => tilesOf.get(x.id)))); });
        sq.forEach(q => {
          const key = q.item ? `${q.n}|${q.text}` : null;
          if (key && key !== stem) h += `<tr class="g-stem"><td class="qcol"><span class="qn">${esc(q.n)}</span>${esc(q.text)}</td><td colspan="${n}"></td></tr>`;
          stem = key;
          const tiles = tilesOf.get(q.id);
          const rs = styleOf.get(stemOf(q)), tints = tintsOf(q, tiles);
          const label = q.item ? `<span class="ell">…</span>${esc(itemText(q.item))}` : `<span class="qn">${esc(q.n)}</span>${esc(q.text)}`;
          h += `<tr class="g-q t-row${q.item ? " g-item" : ""}${rs.split ? " t-split" : ""}${tiles.some(x => x.kind === "text") ? " t-open" : ""}" style="--tf:${rs.px}px"><td class="qcol" title="${esc(q.item ? `${q.n || ""} ${q.text} … ${itemText(q.item)}`.trim() : q.text)}">${label}</td>` +
            cs.map((c, i) => `<td class="cell tcell${c.iso3 === hl ? " is-hl" : ""}" data-tip="q" data-pin="1" data-q="${esc(q.id)}" data-c="${c.iso3}">${tileHtml(tiles[i], rs, tints.get(tiles[i].key))}</td>`).join("") + `</tr>`;
        });
      });
    });
    h += `</tbody></table>`;
    $("grid").innerHTML = cs.length ? h : `<div class="empty">${t("No country in this region has answers for this questionnaire yet.")}</div>`;
    $("grid-note").textContent = `${plural(cs.length, "country", "countries")}. ${t("Click a flag to open the country's profile.")}`;
    if ($("grid").querySelector("tr.g-q")) prefetch(cs.map(c => c.iso3));
  }
  // pointing at a tile outlines the tiles of its row with the same answer
  $("grid").addEventListener("mouseover", e => {
    const tl = e.target.closest(".tile");
    if (!tl || !unscored) return;
    const row = tl.closest("tr");
    if (row.classList.contains("t-hl") && row.dataset.hk === tl.dataset.key) return;
    $("grid").querySelectorAll("tr.t-hl").forEach(r => { r.classList.remove("t-hl"); r.querySelectorAll(".is-same").forEach(x => x.classList.remove("is-same")); });
    if (["none", "closed", "upload"].includes(tl.dataset.key)) return;
    row.classList.add("t-hl"); row.dataset.hk = tl.dataset.key;
    row.querySelectorAll(".tile").forEach(x => { if (x.dataset.key === tl.dataset.key) x.classList.add("is-same"); });
  });
  $("grid").addEventListener("mouseleave", () => { $("grid").querySelectorAll("tr.t-hl").forEach(r => { r.classList.remove("t-hl"); r.querySelectorAll(".is-same").forEach(x => x.classList.remove("is-same")); }); });
  $("grid-legend").addEventListener("change", e => { if (e.target.id !== "g-tint") return; tint = e.target.checked; store("pic-tile-tint", tint ? "1" : "0"); drawGrid(); });
  // a wider or narrower window: tiles are sized again
  let winW0 = document.documentElement.clientWidth, tileT;
  window.addEventListener("resize", () => {
    const w = document.documentElement.clientWidth;
    if (!unscored || view !== "grid" || !grid || Math.abs(w - winW0) < 8) return;
    winW0 = w; clearTimeout(tileT); tileT = setTimeout(drawGrid, 150);
  });

  /* ------------------------------------------------------------ one answer in full, on pointing at its dot */
  // each country's full answers (quote, sources, rationale) are loaded when first needed, one file per country
  const full = new Map(), ready = new Map();
  const keyOf = iso => `${iso}-${year}-${sector}`;
  const answersOf = iso => {
    const k = keyOf(iso);
    if (!full.has(k)) full.set(k, loadAnswers(iso, year, sector).catch(() => null).then(d => { ready.set(k, d); return d; }));
    return full.get(k);
  };
  // once questions are on screen, the visible countries' files are fetched one after another in the background
  let queue = Promise.resolve();
  const prefetch = isos => isos.forEach(iso => { if (!full.has(keyOf(iso))) queue = queue.then(() => answersOf(iso)); });
  // a long text cut at the end of a sentence near n characters
  const clip = (s, n) => {
    s = String(s || "").trim();
    if (s.length <= n) return s;
    const cut = s.slice(0, n), end = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf(".\n"), cut.lastIndexOf("; "));
    return (end > n * 0.5 ? cut.slice(0, end + 1) : cut.slice(0, cut.lastIndexOf(" "))) + " …";
  };
  const shortUrl = u => { try { const x = new URL(u); return decodeURIComponent((x.hostname.replace(/^www\./, "") + x.pathname).replace(/\/$/, "") + x.search).replace(/\+/g, " "); } catch (e) { return u; } };
  const block = (title, body) => `<div class="tt-block"><h5>${title}</h5>${body}</div>`;
  let tipTarget = null;
  function cellTip(td) {
    const c = masked(meta, meta.byIso.get(td.dataset.c)), st = meta.structure[sector], q = st.byId.get(td.dataset.q);
    const x = (grid.items[q.id] || {})[c.iso3];
    let h = `<div class="tt-head">${flagImg(c)}${esc(c.name)}</div>` +
      `<div class="tt-muted" style="font-size:var(--fs-xs)">${esc(q.n)} ${esc(q.item ? q.text + " … " + itemText(q.item) : q.text)}</div>`;
    if (!x) return `<div class="tt-wide">${h}<div class="tt-muted">${t("No answer in the file")}</div></div>`;
    const [s, sc, a, g] = x;
    const txt = s === "idk" ? t("I don't know") : s === "closed" ? t("Not asked (an earlier answer closes it)") : s === "upload" ? t("Not answerable from documents") : clip(answerParts(a, q).join("; "), 300);
    const showScore = !unscored && sc != null && q.points;
    h += `<div class="tt-ans">${unscored ? "" : dotSvg({ st: s, s: sc }, q, 12)}<span><b>${esc(txt)}</b></span></div>` +
      (g || showScore ? `<div style="margin-top:6px">${g ? `${gradeChip(g, { title: false })} <span class="tt-muted">${t("evidence grade")}</span>` : ""}` +
        `${showScore ? `${g ? "<br>" : ""}<span class="tt-muted">${t("Score of this answer: <b>{v}</b>", { v: pct(sc) })}</span>` : ""}</div>` : "");
    // an answer without a score (a hollow dot): why it is not scored
    if (!unscored && s === "answered" && sc == null) {
      const A = ready.has(keyOf(c.iso3)) && ready.get(keyOf(c.iso3)) ? ready.get(keyOf(c.iso3))._byId.get(q.id) : null;
      const noPoints = !(q.points > 0) || !Object.values(q.scores || {}).some(v => +v > 0);
      const why = noPoints ? t("Not scored: the scoring rules give no points to any answer to this question.")
        : A && A.nc ? t("Not scored: given the country's answer to the earlier question this one depends on, the questionnaire would not ask it. The AI answered it anyway, for review; in the score it counts as unanswered (0 points).")
        : A ? t("Not scored: the scoring rules give no score to this answer; in the totals it counts as 0 points.") : "";
      if (why) h += `<div class="tt-block tt-why">${why}</div>`;
    }
    if (s !== "closed" && s !== "upload") {
      const k = keyOf(c.iso3);
      if (!ready.has(k)) h += `<div class="tt-block tt-muted">${t("Loading the quote and rationale…")}</div>`;
      else {
        const d = ready.get(k), A = d && d._byId.get(q.id);
        if (A) {
          // the pipeline appends "SOURCE: <url>" lines to its quotes; the sources are listed once, below
          const quote = A.q ? A.q.replace(/^\s*(?:CITED:\s*)?SOURCE:\s*\S+\s*$/gim, "").trim() : "";
          if (quote) h += block(t("Quoted passage"), `<p class="tt-quote">${esc(clip(quote, 550))}</p>`);
          const srcs = [...new Set([A.qu, ...(A.src || [])].filter(Boolean))];
          if (srcs.length) h += block(srcs.length > 1 ? t("Sources") : t("Source"), `<p class="tt-src">${srcs.slice(0, 3).map(u => /^https?:\/\//i.test(u)
            ? `<a href="${esc(u)}" target="_blank" rel="noopener" title="${esc(u)}">${esc(shortUrl(u))}</a>` : `<span>${esc(u)}</span>`).join("")}` +
            `${srcs.length > 3 ? `<span class="tt-muted">${t("and {n} more", { n: srcs.length - 3 })}</span>` : ""}</p>`);
          if (A.r) h += block(t("Rationale"), `<p>${esc(clip(A.r, 750))}</p>`);
          else if (s === "idk" && A.iw) h += block(t("Why the answer is \"I don't know\""), `<p>${esc(clip(A.iw, 500))}</p>`);
        }
      }
    }
    h += `<div class="tt-hint">${unscored ? t("Click the tile to keep this open and use the links.") : t("Click the dot to keep this open and use the links.")}</div>` +
      `<div class="tt-foot"><a href="${pageUrl("country.html", { c: c.iso3, s: sector })}">${esc(t("Open {name}'s profile", { name: c.name }))}</a></div>`;
    return `<div class="tt-wide">${h}</div>`;
  }
  // the tooltip of a dot; if the country's file is not in yet, it is filled in once it arrives
  function qTip(td) {
    const k = keyOf(td.dataset.c);
    if (!ready.has(k)) answersOf(td.dataset.c).then(() => { if (tipTarget === td) tip.update(cellTip(td)); });
    return cellTip(td);
  }
  $("grid").addEventListener("click", ev => {
    const cell = ev.target.closest("td.cell");
    if (cell) { tipTarget = cell; tip.pin(qTip(cell), ev); return; }
    const tot = ev.target.closest("th[data-tip=total]");
    if (tot) { location.href = pageUrl("country.html", { c: tot.dataset.c, s: sector }); return; }
    const tr = ev.target.closest("tr.g-sec, tr.g-sub"); if (!tr) return;
    const k = tr.dataset.k;
    open.has(k) ? open.delete(k) : open.add(k);
    drawGrid();
  });
  $("g-open").addEventListener("click", () => { openAll(); drawGrid(); });
  $("g-close").addEventListener("click", () => { open.clear(); drawGrid(); });
  htmlTips($("grid"), el => {
    const c = masked(meta, meta.byIso.get(el.dataset.c)), st = meta.structure[sector];
    const head = `<div class="tt-head">${flagImg(c)}${esc(c.name)}</div>`;
    if (el.dataset.tip === "q") { if (!tip.pinned) tipTarget = el; return qTip(el); }
    if (el.dataset.tip === "total") {
      const r = meta.scoreOf(c.iso3, sector, "Total", "all", year) || {};
      return head + `<div class="tt-muted">${t("All areas")}</div>` +
        (r.score == null ? `<div>${t("No scored answer")}</div>` : `<div><span class="tt-val">${pct(r.score)}</span> <span class="tt-muted">${t("Score")}</span></div>`) +
        (r.idk != null ? `<div class="tt-muted">${t("I don't know: {v} of the points", { v: pct(r.idk) })}</div>` : "") +
        `<div class="tt-q">${t("Click to open the profile")}</div>`;
    }
    const qs = el.dataset.tip === "sec" ? st.questions.filter(q => q.sec === el.dataset.k) : st.questions.filter(q => q.sub === el.dataset.k);
    const v = avg(qs, c.iso3), cells = qs.map(q => (grid.items[q.id] || {})[c.iso3]).filter(Boolean);
    const label = el.dataset.tip === "sec" ? st.secById.get(el.dataset.k).label : st.subLabel.get(el.dataset.k);
    return head + `<div class="tt-muted">${esc(label)}</div>` +
      (v == null ? `<div>${t("No scored answer")}</div>` : `<div><span class="tt-val">${pct(v)}</span> <span class="tt-muted">${t("average score")}</span></div>`) +
      `<div class="tt-muted">${t("{a} answered, {b} \"I don't know\"", { a: cells.filter(x => x[0] === "answered").length, b: cells.filter(x => x[0] === "idk").length })}</div>`;
  });

  /* ------------------------------------------------------------ spread of the area scores */
  function drawDist() {
    const areas = ["Total", ...meta.structure[sector].areas], cs = countries();
    const lp = distMode[sector] === "lp";
    const series = lp ? lpSeries() : [allSeries()];
    const rows = areas.map(a => ({ area: a, label: a === "Total" ? t("All areas") : t(a),
      series: Object.fromEntries(series.map(s => [s.key, cs.map(c => { const r = meta.scoreOf(c.iso3, sector, a, s.key, year); return r && r.score != null ? { c, v: r.score, idk: r.idk } : null; }).filter(Boolean)])) }));
    $("dist-tools").innerHTML = `<span id="dmode"></span>`;
    segmented($("dmode"), [{ value: "all", label: t("All questions") }, { value: "lp", label: t("De jure and de facto") }], distMode[sector], v => { distMode[sector] = v; drawDist(); });
    svgButton($("dist-tools"), () => $("dist").querySelector("svg[role=img]"), () => `pic-${sector}-${year}-distribution-of-scores`);
    const sw = s => `<span class="key"><svg width="24" height="12" aria-hidden="true"><rect x="1" y="1" width="22" height="10" fill="${s.fill}" stroke="${s.color}" stroke-width="1.5"/></svg>${esc(t("{label} questions", { label: s.label }))}</span>`;
    $("dist-legend").innerHTML = (lp ? series.map(sw).join("") : "") + `<span class="key key-line">${t("Dashed vertical line = median")}</span>`;
    $("dist-sub").textContent = tx("Each curve is a smoothed outline of the {n}' scores in one area; the flags show where each country sits.",
      "Chaque courbe est un contour lissé des scores des {n} dans un domaine ; les drapeaux montrent la position de chaque pays.", { n: plural(cs.length, "country", "countries") }) +
      (lp ? tx(" For each area, the de jure questions (about the law) are on the upper row and the de facto questions (about practice) on the lower one.",
        " Pour chaque domaine, les questions de jure (sur le droit) sont sur la ligne du haut et les questions de facto (sur la pratique) sur celle du bas.") : "");
    const go = c => { location.href = pageUrl("country.html", { c: c.iso3, s: sector }); };
    drawRidges($("dist"), { rows, series, width: $("dist").clientWidth, highlight: hl, onClick: go, cols: fitCols("dist", $("dist")), rowH: size.dist.h, onSize: sized("dist") });
    $("dist-note").textContent = lp
      ? tx("The two curves of an area share one height scale; across areas, compare shape and position, not height. With so few countries, read the flags rather than the smooth outline.",
        "Les deux courbes d'un domaine partagent la même échelle de hauteur ; d'un domaine à l'autre, comparez la forme et la position, pas la hauteur. Avec si peu de pays, lisez les drapeaux plutôt que le contour lissé.")
      : tx("Curve heights are scaled within each row, so compare their shape and position, not their height. With so few countries, read the flags rather than the smooth outline.",
        "La hauteur des courbes est mise à l'échelle dans chaque ligne : comparez leur forme et leur position, pas leur hauteur. Avec si peu de pays, lisez les drapeaux plutôt que le contour lissé.");
  }

  /* ------------------------------------------------------------ de jure against de facto, area by area */
  function drawLp() {
    const areas = ["Total", ...meta.structure[sector].areas], cs = countries();
    const sc = (c, a, lp) => { const r = meta.scoreOf(c.iso3, sector, a, lp, year); return r && r.score != null ? r.score : null; };
    const all = areas.map(a => ({ key: a, label: a === "Total" ? t("All areas") : t(a),
      points: cs.map(c => ({ c, dj: sc(c, a, "de jure"), df: sc(c, a, "de facto") })).filter(d => d.dj != null && d.df != null) }));
    // an area without de jure or without de facto questions has no chart; the note names it
    const panels = all.filter(p => p.points.length || p.key === "Total"), none = all.filter(p => !p.points.length && p.key !== "Total");
    $("lp-sub").textContent = tx("Each flag is a country: its score on the de jure questions against its score on the de facto questions, first for all areas together, then area by area. Below the diagonal, the de facto score is lower than the de jure score.",
      "Chaque drapeau est un pays : son score sur les questions de jure face à son score sur les questions de facto, d'abord pour l'ensemble des domaines, puis domaine par domaine. Sous la diagonale, le score de facto est inférieur au score de jure.") +
      (sector === "PFM" ? tx(" For public finances (PFM), the de jure and de facto labels of the questions are still provisional.",
        " Pour les finances publiques (GFP), la classification de jure et de facto des questions est encore provisoire.") : "");
    $("lp-legend").innerHTML = `<span class="key"><svg width="24" height="14" aria-hidden="true"><path d="M1,13L23,1V13Z" fill="var(--neg-tint)" stroke="none"/><line x1="1" y1="13" x2="23" y2="1" stroke="var(--ink-2)" stroke-width="1.2"/></svg>${t("De facto below de jure")}</span>`;
    drawLpScatters($("lpchart"), { panels, highlight: hl, cols: fitCols("lp", $("lpchart")), height: size.lp.h, onSize: sized("lp"), onClick: c => { location.href = pageUrl("country.html", { c: c.iso3, s: sector }); } });
    $("lp-note").textContent = tx("Countries without both scores in an area are left out of its chart. Click a flag to open the country's profile.",
      "Les pays sans les deux scores dans un domaine n'apparaissent pas dans son graphique. Cliquez sur un drapeau pour ouvrir le profil du pays.") +
      (none.length ? " " + tx("No chart for {a}: no country has both a de jure and a de facto score there.", "Pas de graphique pour {a} : aucun pays n'y a à la fois un score de jure et un score de facto.",
        { a: none.map(p => p.label).join(", ") }) : "");
  }

  /* ------------------------------------------------------------ where the answer is "I don't know" */
  function drawMissing() {
    const areas = meta.structure[sector].areas, cs = countries();
    const m = (c, a) => meta.scoreOf(c.iso3, sector, a, "all", year) || {};
    $("miss-tools").innerHTML = `<span id="mview"></span>`;
    segmented($("mview"), [{ value: "table", label: t("Table") }, { value: "bars", label: t("Bar charts") }], missView, v => { missView = v; setParams({ m: v === "bars" ? "bars" : null }); drawMissing(); });
    $("missing-size").hidden = $("missing-grip").hidden = missView !== "bars";
    if (missView === "bars") return drawIdkBars(areas, cs, m);
    $("miss-legend").innerHTML = idkLegend();
    // countries in the order chosen above (name, score or share answered), as in the other tabs
    const rows = cs.map(c => ({ c, tot: m(c, "Total") }));
    const cell = r => r.idk == null ? `<span class="muted">–</span>` :
      `<div class="mbar" title="${tx("{v} of {n} points", "{v} de {n} points", { v: pct(r.idk), n: num(r.possible) })}"><span style="width:${100 * r.idk}%;background:${idkColor(r.idk)}"></span><b>${pct(r.idk)}</b></div>`;
    $("missing").innerHTML = `<div class="ds-wrap" style="border:0"><table class="area-list miss-table"><thead><tr><th>${t("Country")}</th><th>${t("All areas")}</th>${areas.map(a => `<th>${esc(t(a))}</th>`).join("")}</tr></thead>
      <tbody>${rows.map(r => `<tr${r.c.iso3 === hl ? ` class="is-hl"` : ""}><td style="white-space:nowrap"><a href="${pageUrl("country.html", { c: r.c.iso3, s: sector })}" style="color:var(--ink);text-decoration:none;display:inline-flex;align-items:center;gap:8px">${flagImg(r.c, 18)}${esc(r.c.name)}</a>
        <div class="muted" style="font-size:var(--fs-xs)">${r.tot.possible ? tx("{a} of {b} points", "{a} sur {b} points", { a: num(Math.round(r.tot.possible * r.tot.idk)), b: num(r.tot.possible) }) : ""}</div></td>
        <td>${cell(r.tot)}</td>${areas.map(a => `<td>${cell(m(r.c, a))}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    $("miss-note").textContent = t("Questions an earlier answer closes count as answered (zero points).");
  }

  // the same figures as bar charts: one small chart per country (in the order chosen above), a bar per area, shaded by the
  // share in the chosen palette, with the points answered "I don't know" over the points possible above each bar
  const SHORT = { "Performance evaluation": "Perf. evaluation", "Information systems": "Info. systems", "Reporting and audit": "Reporting" };
  function drawIdkBars(areas, cs, m) {
    const rows = cs.map(c => ({ c, tot: m(c, "Total") })).filter(r => r.tot.idk != null);
    const n = r => Math.round((r.possible || 0) * (r.idk || 0));
    $("miss-legend").innerHTML = idkLegend();
    const nc = fitCols("missing", $("missing"));
    $("missing").innerHTML = `<div class="idk-grid" style="--cols:${nc}">${rows.map(r => `<figure class="idk-card${r.c.iso3 === hl ? " is-hl" : ""}">
      <figcaption><a href="${pageUrl("country.html", { c: r.c.iso3, s: sector })}">${flagImg(r.c, 18)}${esc(r.c.name)}</a>
      <span>${tx("I don't know: {v} ({a} of {b} points)", "Je ne sais pas : {v} ({a} sur {b} points)", { v: pct(r.tot.idk), a: num(n(r.tot)), b: num(r.tot.possible) })}</span></figcaption><div class="idk-svg" data-c="${r.c.iso3}"></div></figure>`).join("")}</div>`;
    const W = Math.max(160, Math.round($("missing").querySelector(".idk-svg").clientWidth || 260)), H = size.missing.h || 220;
    sized("missing")({ h: H, rows: Math.ceil(rows.length / nc) });
    const M = { l: 34, r: 6, t: 20, b: 66 };
    const x = d3.scaleBand().domain(areas).range([M.l, W - M.r]).padding(0.22);
    const y = d3.scaleLinear().domain([0, 1]).range([H - M.b, M.t]);
    $("missing").querySelectorAll(".idk-svg").forEach(el => {
      const c = masked(meta, meta.byIso.get(el.dataset.c));
      const svg = d3.select(el).append("svg").attr("viewBox", `0 0 ${W} ${H}`).attr("width", "100%").attr("role", "img")
        .attr("aria-label", c.name + tx(": share of points answered I don't know, by area", " : part des points avec « Je ne sais pas », par domaine"));
      [0, 0.25, 0.5, 0.75, 1].forEach(t => {
        svg.append("line").attr("x1", M.l).attr("x2", W - M.r).attr("y1", y(t)).attr("y2", y(t)).attr("stroke", t === 0 ? "var(--line-3)" : "var(--line-2)");
        if (t % 0.5 === 0) svg.append("text").attr("x", M.l - 5).attr("y", y(t)).attr("dy", "0.32em").attr("text-anchor", "end").attr("font-size", 10).attr("fill", "var(--ink-3)").text(pct(t));
      });
      const d = areas.map(a => ({ a, r: m(c, a) })).filter(z => z.r.idk != null);
      const g = svg.append("g").selectAll("g").data(d).join("g");
      g.append("rect").attr("x", z => x(z.a)).attr("width", x.bandwidth()).attr("y", z => y(z.r.idk)).attr("height", z => Math.max(0, y(0) - y(z.r.idk)))
        .attr("fill", z => idkColor(z.r.idk));
      // labels: the points above the bar, the share inside it; each is made smaller until it fits its bar, and left
      // out when it still doesn't (the tooltip and the table keep every figure)
      const bw = x.bandwidth(), step = x.step();
      g.append("text").attr("class", "lab-n").attr("x", z => x(z.a) + bw / 2).attr("y", z => y(z.r.idk) - 4).attr("text-anchor", "middle").attr("font-size", 9.5).attr("fill", "var(--ink-3)")
        .text(z => `${n(z.r)}/${z.r.possible}`);
      g.filter(z => y(0) - y(z.r.idk) > 15).append("text").attr("class", "lab-p").attr("x", z => x(z.a) + bw / 2).attr("y", z => y(z.r.idk) + 12).attr("text-anchor", "middle")
        .attr("font-size", 10).attr("font-weight", 600).attr("fill", z => inkOn(idkColor(z.r.idk))).text(z => pct(z.r.idk));
      const fit = (sel, maxW, minFs) => sel.each(function () {
        let fs = +this.getAttribute("font-size");
        while (this.getComputedTextLength() > maxW && fs > minFs) { fs -= 0.5; this.setAttribute("font-size", fs); }
        if (this.getComputedTextLength() > maxW) this.remove();
      });
      fit(g.selectAll("text.lab-n"), step - 2, 7.5);
      fit(g.selectAll("text.lab-p"), bw - 3, 7.5);
      g.selectAll("text.lab-p").filter(function (z) { return y(0) - y(z.r.idk) < +this.getAttribute("font-size") + 5; }).remove();
      svg.append("g").selectAll("text").data(areas).join("text")
        .attr("transform", a => `translate(${x(a) + x.bandwidth() / 2},${y(0) + 8}) rotate(-40)`).attr("text-anchor", "end").attr("dy", "0.6em")
        .attr("font-size", 10).attr("fill", "var(--ink-2)").text(a => t(SHORT[a] || a));
      withTip(g, z => `<div class="tt-head">${flagImg(c)}${esc(c.name)}</div><div class="tt-muted">${esc(t(z.a))}</div><div>${tx("<b>{v}</b> \"I don't know\" ({a} of {b} points)", "<b>{v}</b> « Je ne sais pas » ({a} sur {b} points)", { v: pct(z.r.idk), a: num(n(z.r)), b: num(z.r.possible) })}</div>`);
    });
    $("miss-note").textContent = t("Questions an earlier answer closes count as answered (zero points).");
  }

  // the dots' legend only (the "section or subsection average" key was taken out on 7 Dec)
  const gridLegend = () => dotLegend();
  if (!unscored) $("grid-legend").innerHTML = gridLegend();
  onColours(() => { if (!unscored) $("grid-legend").innerHTML = gridLegend(); draw(); });
  onAnon(() => { tip.unpin(); tip.hide(); draw(); });
  responsive($("dist"), () => { if (view === "dist") drawDist(); });
  responsive($("missing"), () => { if (view === "missing" && missView === "bars") drawMissing(); });
  responsive($("lpchart"), () => { if (view === "lp") drawLp(); });
  showView();
  await load();
} catch (err) { showError(document.querySelector(".pic-page"), err); }
