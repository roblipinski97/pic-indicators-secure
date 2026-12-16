// Libraries: every document and web page gathered or read for a country, cited in an answer or not, and the documents
// added by hand (data/library/<ISO3>.json, written by prep/prepare_library.R). One table with columns to show or hide
// (kept in this browser), a filter under each heading (tick boxes for the columns with set values, a text box for
// names, steps for the counts), sorting by any heading, pages, and a CSV download of the rows that pass the filters.
import { loadMeta, getJSON, params, setParams, countryMenu, regionMenu, segmented, fillSelect, esc, num, plural,
  flagImg, showError, sectorLabel, t, tx, lang } from "../core.js?v=1cbe9207a7";

const $ = id => document.getElementById(id);
const ALL = "ALL";
const COLS_KEY = "pic-lib-cols", SIZE_KEY = "pic-lib-size";

// the set values of the category columns, in the order they are listed
const TYPE = {
  government: "Government (national)", legislature: "Parliament", oversight: "Audit office, oversight body or court",
  subnational: "Subnational government", international: "International organization", foreign: "Another country's government",
  academic: "Academic or research", civil_society: "Think tank or civil society", news: "News or media",
  commercial: "Business or professional", other: "Other or not classified"
};
const ORIGIN = {
  keyword: "Keyword web search", anchor: "Search for core documents", dnr: "World Bank Documents & Reports",
  library: "Document library", reviewer: "Cited by a reviewer", targeted: "Targeted search during the run",
  live: "Web search for an answer", chatbot: "Page cited by a web chatbot", manual: "Added by the PIC team",
  peer_reviewer: "Suggested by a peer reviewer", country_team: "Suggested by a country team",
  government_provided: "Provided by the government", oneoff: "Added by hand"
};
const ORIGIN_HELP = {
  keyword: "Found by the keyword searches that built the country's first library.",
  anchor: "Found by the search for the core documents every country should have (such as the civil service law, the budget law or the latest PEFA assessment).",
  dnr: "Found in the World Bank's Documents and Reports.",
  library: "In the library the answers were read from; the run files do not say how it was first found.",
  reviewer: "Cited by a reviewer of the AI answers, then fetched for the library.",
  targeted: "Found by a search for a named document while answering a question, and added to the library.",
  live: "Read by the web search the pipeline makes when the documents have no answer.",
  chatbot: "Cited by a web chatbot asked the same question; the pipeline read the page.",
  manual: "Added to the library by the PIC team.", peer_reviewer: "Suggested by a peer reviewer.",
  country_team: "Suggested by a World Bank country team.", government_provided: "Provided by the government.",
  oneoff: "Added by hand during a run."
};
const OPENS = { web: "Web page", pdf: "PDF file", word: "Word file", excel: "Excel file", slides: "PowerPoint file",
  archive: "Compressed file (zip)", file: "File download" };
const CONN = { https: "Encrypted (https)", http: "Not encrypted (http)" };
const SECTOR_OF = { H: "HRM", P: "PFM", HP: "both" };
// origins whose documents sit in the library: how often they were shown is known only from the run logs (VDI)
const LIBRARY_ORIGINS = new Set(["keyword", "anchor", "dnr", "library", "reviewer", "targeted", "manual", "peer_reviewer",
  "country_team", "government_provided", "oneoff"]);

const NUM_STEPS = {
  cited: [["", "Any"], ["0", "0"], ["1", "1 or more"], ["5", "5 or more"], ["10", "10 or more"]],
  shown: [["", "Any"], ["0", "0"], ["1", "1 or more"], ["5", "5 or more"], ["10", "10 or more"], ["na", "Not known yet"]],
  year: [["", "Any"], ["2024", "2024 or later"], ["2020", "2020 or later"], ["2015", "2015 or later"], ["old", "Before 2015"], ["na", "Not known"]]
};

try {
  const meta = await loadMeta();
  const P = params();
  let index;
  try { index = await getJSON("data/library/index.json"); } catch (e) { index = null; }
  if (!index || !(index.countries || []).length) {
    document.querySelector(".panel-main").innerHTML = `<div class="empty">${tx("The libraries are not built yet: render the dashboard (prep/prepare_library.R makes them).",
      "Les bibliothèques ne sont pas encore construites : lancez le rendu du tableau de bord (prep/prepare_library.R les crée).")}</div>`;
    throw null;
  }
  const inIndex = new Map(index.countries.map(c => [c.iso3, c]));
  const countries = meta.withData.filter(c => !c.anon && inIndex.has(c.iso3));
  const ALLC = { iso3: ALL, name: t("All countries") };
  const one = !!meta.self || countries.length === 1;
  let iso = P.get("c") === ALL && !one ? ALL : countries.some(c => c.iso3 === P.get("c")) ? P.get("c") : (countries.find(c => c.iso3 === "COL") || countries[0]).iso3;
  let sector = ["HRM", "PFM"].includes(P.get("s")) ? P.get("s") : "all";
  let region = "";
  let rows = [], known = true;
  const langName = (() => { try { const d = new Intl.DisplayNames([lang()], { type: "language" }); return c => { try { return c ? d.of(c) : ""; } catch (e) { return c; } }; } catch (e) { return c => c; } })();

  /* ------------------------------------------------------------ columns */
  const COLS = [
    { k: "doc", label: "Document", kind: "text", fixed: true },
    { k: "country", label: "Country", kind: "cat" },
    { k: "src", label: "Source", kind: "text" },
    { k: "type", label: "Type", kind: "cat", order: Object.keys(TYPE) },
    { k: "q", label: "Questionnaire", kind: "cat", order: ["HRM", "PFM", "both"] },
    { k: "origin", label: "Origin", kind: "cat", order: Object.keys(ORIGIN) },
    { k: "cited", label: "Cited in answers", kind: "num" },
    { k: "shown", label: "Shown to the models", kind: "num" },
    { k: "opens", label: "Link opens", kind: "cat", order: Object.keys(OPENS) },
    { k: "year", label: "Year", kind: "num", hidden: true },
    { k: "lang", label: "Language", kind: "cat", hidden: true },
    { k: "site", label: "Website", kind: "text", hidden: true },
    { k: "conn", label: "Connection", kind: "cat", hidden: true, order: ["https", "http"] }
  ];
  const byK = new Map(COLS.map(c => [c.k, c]));
  let shownCols = (() => { try { const s = JSON.parse(localStorage.getItem(COLS_KEY) || "null"); if (Array.isArray(s)) return new Set(s); } catch (e) { /* none kept */ } return new Set(COLS.filter(c => !c.hidden).map(c => c.k)); })();
  shownCols.add("doc");
  const visible = () => COLS.filter(c => shownCols.has(c.k) && (c.k !== "country" || iso === ALL));
  const catLabel = (k, v) => k === "type" ? t(TYPE[v] || v) : k === "origin" ? t(ORIGIN[v] || v) : k === "opens" ? t(OPENS[v] || v)
    : k === "conn" ? t(CONN[v] || v) : k === "q" ? (v === "both" ? t("Both") : t(v)) : k === "lang" ? (v ? langName(v) : t("Not known")) : v;

  // a row's value in each column: what is filtered, sorted and written to the CSV
  const val = (r, k) => {
    switch (k) {
      case "doc": return r.t;
      case "country": return r._cn;
      case "src": return r.s || r.h;
      case "type": return r.ty;
      case "q": return SECTOR_OF[r.q] || "both";
      case "origin": return r.o;
      case "cited": return r.c || 0;
      case "shown": return r._shk ? (r.sh || 0) : null;
      case "opens": return r.op;
      case "year": return r.y || null;
      case "lang": return r.l || "";
      case "site": return r.h;
      case "conn": return r.x ? "http" : "https";
    }
    return "";
  };

  /* ------------------------------------------------------------ filters, sort, page */
  const filt = {};          // text: string; cat: Set of the values kept (no entry: all); num: a step of NUM_STEPS
  let term = "", sortBy = null, sortDir = -1, page = 0;
  let size = (() => { try { const v = localStorage.getItem(SIZE_KEY); return v === "all" ? Infinity : +v || 50; } catch (e) { return 50; } })();
  const passNum = (k, v, step) => {
    if (!step) return true;
    if (step === "na") return v == null;
    if (v == null) return false;
    if (k === "year") return step === "old" ? v < 2015 : v >= +step;
    return step === "0" ? v === 0 : v >= +step;
  };
  function filtered() {
    const q = term.toLowerCase();
    let out = rows.filter(r => {
      if (sector !== "all" && !(r.q || "").includes(sector[0])) return false;
      if (q && !r._s.includes(q)) return false;
      for (const c of COLS) {
        const f = filt[c.k];
        if (f == null || f === "") continue;
        if (c.k === "country" && iso !== ALL) continue;
        const v = val(r, c.k);
        if (c.kind === "text" && !String(v || "").toLowerCase().includes(f.toLowerCase())) return false;
        if (c.kind === "cat" && f instanceof Set && !f.has(String(v ?? ""))) return false;
        if (c.kind === "num" && !passNum(c.k, v, f)) return false;
      }
      return true;
    });
    if (sortBy) {
      const c = byK.get(sortBy), loc = lang();
      const key = r => { const v = val(r, sortBy); return c.kind === "cat" ? catLabel(sortBy, String(v ?? "")) : v; };
      out = out.slice().sort((a, b) => {
        const x = key(a), y = key(b);
        if (x == null && y == null) return 0;
        if (x == null) return 1;
        if (y == null) return -1;
        return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), loc, { numeric: true })) * sortDir;
      });
    }
    return out;
  }

  /* ------------------------------------------------------------ the choices above the table */
  const regions = [...new Set(countries.map(c => c.region).filter(Boolean))].sort();
  if (one) $("region-field").hidden = true;
  fillSelect($("region"), [{ value: "", label: t("All regions") }, ...regions.map(r => ({ value: r, label: t(r) }))], region);
  if (!one) regionMenu($("region"));
  const menuItems = list => (one ? list : [ALLC, ...list]);
  const picker = countryMenu($("country"), menuItems(countries), iso, v => { iso = v; load(); });
  $("country").querySelector("button").setAttribute("aria-labelledby", "country-label");
  $("region").addEventListener("change", e => {
    region = e.target.value;
    const list = region ? countries.filter(c => c.region === region) : countries;
    picker.setItems(menuItems(list));
    if (iso !== ALL && !list.some(c => c.iso3 === iso)) { iso = ALL; picker.value = iso; }
    load();
  });
  segmented($("sector"), [{ value: "all", label: t("Both questionnaires") }, { value: "HRM", html: sectorLabel("HRM") }, { value: "PFM", html: sectorLabel("PFM") }],
    sector, v => { sector = v; page = 0; setParams({ s: v === "all" ? null : v }); drawHead(); drawBody(); });
  let searchT;
  $("lib-search").addEventListener("input", e => { clearTimeout(searchT); searchT = setTimeout(() => { term = e.target.value.trim(); page = 0; drawBody(); }, 150); });
  $("lib-clear").addEventListener("click", () => {
    Object.keys(filt).forEach(k => delete filt[k]);
    term = ""; $("lib-search").value = ""; sortBy = null; page = 0;
    drawTable();
  });

  // the date of the check of the websites, in the notes
  const checked = index.reviewed ? new Date(index.reviewed + "T12:00:00").toLocaleDateString(lang() === "en" ? "en-GB" : lang(), { day: "numeric", month: "long", year: "numeric" }) : null;
  const left = index.blocked || 0;
  const checkText = checked ? tx("Every website in the libraries was checked on {d}, against a list of warning signs (bare server addresses, link shorteners, gambling or adult content, program files, throw-away domains) and by reading the full list of websites; {n} that were unsafe or unrelated were left out. New websites are checked before each update. This is not a scan for malicious software.",
    "Chaque site des bibliothèques a été vérifié le {d}, au regard d'une liste de signaux d'alerte (adresses de serveur nues, raccourcisseurs de liens, jeux d'argent ou contenus pour adultes, fichiers de programmes, domaines jetables) et par la lecture de la liste complète des sites ; {n} adresses dangereuses ou sans rapport ont été écartées. Les nouveaux sites sont vérifiés avant chaque mise à jour. Il ne s'agit pas d'une recherche de logiciels malveillants.",
    { d: checked, n: num(left) }) : "";
  ["en", "fr", "es"].forEach(l => { const el = $(`lib-check-${l}`); if (el) el.textContent = l === lang() ? checkText : ""; });

  /* ------------------------------------------------------------ loading a country (or all of them) */
  async function load() {
    setParams({ c: iso });
    $("lib").innerHTML = `<tbody><tr><td class="lib-empty">${t("Loading…")}</td></tr></tbody>`;
    const list = iso === ALL ? (region ? countries.filter(c => c.region === region) : countries) : [meta.byIso.get(iso)];
    const files = await Promise.all(list.map(c => getJSON(`data/library/${c.iso3}.json`).then(d => ({ c, d })).catch(() => ({ c, d: null }))));
    rows = []; known = true;
    for (const { c, d } of files) {
      if (!d) continue;
      if (!d.shown_known) known = false;
      for (const r of d.docs) {
        r._iso = c.iso3; r._cn = c.name;
        r._shk = !!d.shown_known || (r.sh > 0) || !LIBRARY_ORIGINS.has(r.o);
        r._lb = !d.shown_known && LIBRARY_ORIGINS.has(r.o) && r.sh > 0;   // a lower bound: web pages only, the library's passages not yet counted
        r._s = [r.t, r.to, r.s, r.h, r.od, c.name].filter(Boolean).join(" ").toLowerCase();
        rows.push(r);
      }
    }
    // several countries: the most cited documents first, whatever their country
    if (list.length > 1) rows.sort((a, b) => (b.c || 0) - (a.c || 0) || (b.sh || 0) - (a.sh || 0) || a.t.localeCompare(b.t));
    page = 0;
    drawTable();
  }

  /* ------------------------------------------------------------ the table */
  function drawHead() {
    const head = $("lib-head");
    const fs = filtered();
    const n = rows.filter(r => sector === "all" || (r.q || "").includes(sector[0])).length;
    const cited = rows.filter(r => (sector === "all" || (r.q || "").includes(sector[0])) && r.c > 0).length;
    const added = rows.filter(r => ["manual", "peer_reviewer", "country_team", "government_provided"].includes(r.o)).length;
    const c = iso === ALL ? null : meta.byIso.get(iso);
    head.innerHTML = `<div class="lib-title">${c ? flagImg(c, 28) : ""}<h2>${esc(c ? c.name : region ? `${t("All countries")}: ${t(region)}` : t("All countries"))}</h2></div>` +
      `<p class="lib-counts">${tx("{n} documents and web pages, {c} of them cited in answers", "{n} documents et pages web, dont {c} cités dans les réponses", { n: num(n), c: num(cited) })}` +
      `${added ? `; ${tx("{a} added by hand", "{a} ajoutés à la main", { a: num(added) })}` : ""}.` +
      `${fs.length !== n ? ` <span class="lib-shown">${tx("Shown with the filters: {m}.", "Affichés avec les filtres : {m}.", { m: num(fs.length) })}</span>` : ""}</p>`;
  }

  function filterCell(c) {
    const f = filt[c.k];
    if (c.kind === "text") return `<input type="search" class="lib-f" data-k="${c.k}" value="${esc(f || "")}" placeholder="${esc(t("Filter"))}" aria-label="${esc(t("Filter {col}", { col: t(c.label) }))}">`;
    if (c.kind === "num") return `<select class="lib-f" data-k="${c.k}" aria-label="${esc(t("Filter {col}", { col: t(c.label) }))}">${NUM_STEPS[c.k].map(([v, l]) => `<option value="${v}"${(f || "") === v ? " selected" : ""}>${esc(t(l))}</option>`).join("")}</select>`;
    const on = f instanceof Set;
    return `<button type="button" class="lib-fbtn${on ? " is-on" : ""}" data-k="${c.k}" aria-haspopup="true" aria-label="${esc(t("Filter {col}", { col: t(c.label) }))}">${on ? esc(t("{n} chosen", { n: num(f.size) })) : esc(t("All"))}<svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true"><path d="M2 4.5 6 8.5l4-4" fill="none" stroke="currentColor" stroke-width="1.6"/></svg></button>`;
  }
  function drawTable() {
    const cols = visible();
    const arrow = k => (sortBy === k ? (sortDir > 0 ? " ↑" : " ↓") : "");
    $("lib").innerHTML = `<thead><tr>${cols.map(c => `<th class="lib-${c.kind} col-${c.k}" scope="col"><button type="button" class="lib-sort" data-k="${c.k}" aria-sort="${sortBy === c.k ? (sortDir > 0 ? "ascending" : "descending") : "none"}">${esc(t(c.label))}${arrow(c.k)}</button></th>`).join("")}</tr>` +
      `<tr class="lib-frow">${cols.map(c => `<th class="col-${c.k}">${filterCell(c)}</th>`).join("")}</tr></thead><tbody></tbody>`;
    const r1 = $("lib").querySelector("thead tr");
    if (r1) $("lib").style.setProperty("--lib-h1", r1.offsetHeight + "px");
    drawHead();
    drawBody();
  }

  const qList = cq => {
    const by = { H: [], P: [] };
    (cq || []).forEach(x => { const [s, n] = String(x).split(":"); (by[s] || (by[s] = [])).push(n); });
    return [["H", "HRM"], ["P", "PFM"]].filter(([s]) => by[s].length).map(([s, k]) => `${t(k)}: ${by[s].join(", ")}`).join("\n");
  };
  function cell(r, c) {
    switch (c.k) {
      case "doc": {
        const tip = r.tu ? `${t("No title recorded: the name comes from the web address.")}\n${r.u}` : r.u;
        return `<a class="lib-t${r.tu ? " lib-untitled" : ""}" href="${esc(r.u)}" target="_blank" rel="noopener noreferrer nofollow" title="${esc(tip)}">${esc(r.t)}</a>` +
          (r.to ? `<div class="lib-orig">${esc(r.to)}</div>` : "");
      }
      case "country": return `<span class="lib-c">${flagImg(meta.byIso.get(r._iso), 16)}${esc(r._cn)}</span>`;
      case "src": return `<span title="${esc(r.h)}">${esc(r.s || r.h)}</span>`;
      case "type": return esc(catLabel("type", r.ty));
      case "q": return esc(catLabel("q", val(r, "q")));
      case "origin": {
        const help = [t(ORIGIN_HELP[r.o] || ""), r.od ? (["keyword", "live", "targeted"].includes(r.o) ? `${t("Search words")}: ${r.od}` : r.od) : "",
          r.oa ? `${t("Also found by")}: ${r.oa.split(" ").map(o => t(ORIGIN[o] || o)).join("; ")}` : ""].filter(Boolean).join("\n");
        return `<span class="lib-has-tip" title="${esc(help)}">${esc(catLabel("origin", r.o))}</span>`;
      }
      case "cited": return r.c ? `<span class="lib-has-tip" title="${esc(qList(r.cq))}">${num(r.c)}</span>` : `<span class="lib-zero">0</span>`;
      case "shown": return !r._shk ? `<span class="lib-zero" title="${esc(t("Not known yet: it comes from the run logs."))}">\u2013</span>`
        : r._lb ? `<span class="lib-has-tip" title="${esc(t("At least this many: counted from the web pages read during the run. The passages read from the library come from the run logs, not added yet."))}">${num(r.sh)}+</span>`
        : r.sh ? num(r.sh) : `<span class="lib-zero">0</span>`;
      case "opens": return esc(catLabel("opens", r.op));
      case "year": return r.y ? String(r.y) : "";
      case "lang": return esc(r.l ? langName(r.l) : "");
      case "site": return esc(r.h);
      case "conn": return r.x ? `<span class="lib-http">${esc(t(CONN.http))}</span>` : esc(t(CONN.https));
    }
    return "";
  }
  function drawBody() {
    const fs = filtered(), cols = visible();
    const pages = Number.isFinite(size) ? Math.max(1, Math.ceil(fs.length / size)) : 1;
    page = Math.min(page, pages - 1);
    const from = Number.isFinite(size) ? page * size : 0, to = Number.isFinite(size) ? Math.min(fs.length, from + size) : fs.length;
    const tb = $("lib").querySelector("tbody");
    tb.innerHTML = fs.length ? fs.slice(from, to).map(r => `<tr>${cols.map(c => `<td class="lib-${c.kind} col-${c.k}">${cell(r, c)}</td>`).join("")}</tr>`).join("")
      : `<tr><td class="lib-empty" colspan="${cols.length}">${t("No document matches these filters.")}</td></tr>`;
    drawHead();
    const sizes = [25, 50, 100, 250, Infinity];
    $("lib-pager").innerHTML = `<span>${fs.length ? tx("{a}–{b} of {n}", "{a}–{b} sur {n}", { a: num(from + 1), b: num(to), n: num(fs.length) }) : ""}</span>` +
      `<label>${t("Rows per page")} <select id="lib-size">${sizes.map(s => `<option value="${Number.isFinite(s) ? s : "all"}"${s === size ? " selected" : ""}>${Number.isFinite(s) ? s : t("All")}</option>`).join("")}</select></label>` +
      `<span class="lib-nav"><button type="button" class="btn-quiet" data-p="-1"${page <= 0 ? " disabled" : ""}>${t("Previous")}</button>` +
      `<span>${tx("Page {p} of {n}", "Page {p} sur {n}", { p: num(page + 1), n: num(pages) })}</span>` +
      `<button type="button" class="btn-quiet" data-p="1"${page >= pages - 1 ? " disabled" : ""}>${t("Next")}</button></span>`;
  }

  /* ------------------------------------------------------------ events of the table */
  $("lib").addEventListener("click", e => {
    const s = e.target.closest(".lib-sort");
    if (s) {
      const k = s.dataset.k;
      if (sortBy === k) { if (sortDir === (byK.get(k).kind === "num" ? -1 : 1)) sortDir = -sortDir; else { sortBy = null; } }
      else { sortBy = k; sortDir = byK.get(k).kind === "num" ? -1 : 1; }
      page = 0;
      drawTable();
      return;
    }
    const b = e.target.closest(".lib-fbtn");
    if (b) openCat(b);
  });
  let fT;
  $("lib").addEventListener("input", e => {
    const el = e.target.closest(".lib-f");
    if (!el || el.tagName !== "INPUT") return;
    clearTimeout(fT);
    fT = setTimeout(() => { filt[el.dataset.k] = el.value.trim(); page = 0; drawBody(); }, 150);
  });
  $("lib").addEventListener("change", e => {
    const el = e.target.closest("select.lib-f");
    if (!el) return;
    filt[el.dataset.k] = el.value; page = 0; drawBody();
  });
  $("lib-pager").addEventListener("click", e => { const b = e.target.closest("button[data-p]"); if (!b) return; page += +b.dataset.p; drawBody(); $("lib-wrap").scrollTop = 0; });
  $("lib-pager").addEventListener("change", e => {
    if (e.target.id !== "lib-size") return;
    size = e.target.value === "all" ? Infinity : +e.target.value;
    try { localStorage.setItem(SIZE_KEY, e.target.value); } catch (err) { /* private mode */ }
    page = 0; drawBody();
  });

  /* ------------------------------------------------------------ pop-up lists: the columns, the values of a column */
  let pop = null;
  const closePop = () => { if (pop) { pop.el.remove(); pop.btn.setAttribute("aria-expanded", "false"); pop = null; } };
  document.addEventListener("click", e => { if (pop && !pop.el.contains(e.target) && !pop.btn.contains(e.target)) closePop(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && pop) { const b = pop.btn; closePop(); b.focus(); } });
  function openPop(btn, html, onChange) {
    if (pop && pop.btn === btn) { closePop(); return; }
    closePop();
    const el = document.createElement("div");
    el.className = "lib-pop";
    el.innerHTML = html;
    document.body.appendChild(el);
    const r = btn.getBoundingClientRect();
    el.style.top = `${r.bottom + scrollY + 4}px`;
    el.style.left = `${Math.max(8, Math.min(r.left + scrollX, scrollX + innerWidth - el.offsetWidth - 8))}px`;
    el.addEventListener("change", onChange);
    el.addEventListener("click", e => { const a = e.target.closest("[data-all]"); if (a) { onChange(e, a.dataset.all); } });
    btn.setAttribute("aria-expanded", "true");
    pop = { el, btn };
    const first = el.querySelector("input, button");
    if (first) first.focus();
  }
  function openCat(btn) {
    const k = btn.dataset.k, c = byK.get(k), f = filt[k];
    const counts = new Map();
    rows.filter(r => sector === "all" || (r.q || "").includes(sector[0])).forEach(r => { const v = String(val(r, k) ?? ""); counts.set(v, (counts.get(v) || 0) + 1); });
    let vals = [...counts.keys()];
    vals = c.order ? vals.sort((a, b) => (c.order.indexOf(a) + 1 || 99) - (c.order.indexOf(b) + 1 || 99)) : vals.sort((a, b) => catLabel(k, a).localeCompare(catLabel(k, b), lang()));
    const html = `<div class="lib-pop-head"><button type="button" class="lib-link" data-all="1">${t("All")}</button><button type="button" class="lib-link" data-all="0">${t("None")}</button></div>` +
      `<div class="lib-pop-list">${vals.map(v => `<label><input type="checkbox" value="${esc(v)}"${!f || f.has(v) ? " checked" : ""}><span>${esc(catLabel(k, v))}</span><span class="lib-n">${num(counts.get(v))}</span></label>`).join("")}</div>`;
    openPop(btn, html, (e, all) => {
      const boxes = [...pop.el.querySelectorAll("input[type=checkbox]")];
      if (all != null) boxes.forEach(b => { b.checked = all === "1"; });
      const on = boxes.filter(b => b.checked).map(b => b.value);
      if (on.length === boxes.length) delete filt[k]; else filt[k] = new Set(on);
      btn.classList.toggle("is-on", filt[k] instanceof Set);
      btn.firstChild.textContent = filt[k] instanceof Set ? t("{n} chosen", { n: num(filt[k].size) }) : t("All");
      page = 0;
      drawBody();
    });
  }
  $("lib-cols-btn").addEventListener("click", e => {
    e.stopPropagation();
    const html = `<div class="lib-pop-list">${COLS.filter(c => c.k !== "country" || iso === ALL).map(c => `<label><input type="checkbox" value="${c.k}"${shownCols.has(c.k) ? " checked" : ""}${c.fixed ? " disabled" : ""}><span>${esc(t(c.label))}</span></label>`).join("")}</div>` +
      `<div class="lib-pop-head"><button type="button" class="lib-link" data-all="usual">${t("Usual columns")}</button></div>`;
    openPop($("lib-cols-btn"), html, (ev, all) => {
      if (all === "usual") shownCols = new Set(COLS.filter(c => !c.hidden).map(c => c.k));
      else shownCols = new Set(["doc", ...[...pop.el.querySelectorAll("input:checked")].map(b => b.value)]);
      if (iso !== ALL) shownCols.add("country");   // the country column belongs to the "all countries" view
      if (all === "usual") pop.el.querySelectorAll("input").forEach(b => { b.checked = shownCols.has(b.value); });
      try { localStorage.setItem(COLS_KEY, JSON.stringify([...shownCols])); } catch (err) { /* private mode */ }
      drawTable();
    });
  });

  /* ------------------------------------------------------------ CSV of the rows that pass the filters */
  $("lib-csv").addEventListener("click", () => {
    const cols = visible(), fs = filtered();
    const q = s => `"${String(s ?? "").replace(/"/g, '""')}"`;
    const text = r => cols.map(c => c.k === "doc" ? [r.t, r.to || ""] : c.kind === "cat" ? catLabel(c.k, String(val(r, c.k) ?? "")) : c.k === "shown" && !r._shk ? "" : val(r, c.k));
    const head = cols.flatMap(c => (c.k === "doc" ? [t("Document"), t("Original title")] : [t(c.label)])).concat(t("Web address"));
    const lines = [head.map(q).join(","), ...fs.map(r => text(r).flat().concat(r.u).map(q).join(","))];
    const name = `PIC_library_${iso === ALL ? "all_countries" : (meta.byIso.get(iso).name_en || meta.byIso.get(iso).name).replace(/[^A-Za-z0-9]+/g, "_")}_${new Date().toISOString().slice(0, 10)}.csv`;
    const url = URL.createObjectURL(new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: name });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  });

  load();
} catch (err) {
  if (err) showError(document.querySelector(".panel-main") || document.body, err);
}
