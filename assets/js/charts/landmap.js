// The world map on the home page, drawn plain: the land in one grey, as land masses, with no borders between countries
// and no colour for the pilot countries; disputed areas (Western Sahara, Kashmir and the others of prep/make_world_map.R)
// in the same grey, so nothing marks a border (to shade them, give --land-disputed-2 in pic.scss another colour).
// Each pilot country's round flag sits at its geographic centre: the centre of its area on the map
// (an equal-area projection, so the centre on the map is the centre on the ground); where that falls outside the
// country, as for Malaysia or the Philippines, the centre of its largest part. Flags that would overlap are moved apart
// just enough, with a thin line back to the centre. Zoom as on the hexagon map: + and − buttons, Ctrl or ⌘ + scroll, a
// pinch or two fingers; flags keep their size, from 9 pixels across the radius where countries crowd to 14 where there is
// room (R_MIN, R_MAX and ROOM below). Same data, projection and frame as the hexagon map (hexmap.js), which is
// kept and comes back with ?map=hex (see landing.js).
import { d3, getJSON, svgFlag, withTip, t, tx } from "../core.js?v=5edd673058";

const LAND = [58, 14, 934, 442]; // the part of the map shown at first: all land but Antarctica (x0, y0, x1, y1)
const KMAX = 24;                 // largest zoom
const FINE_FROM = 2.5;           // detailed outlines from this zoom on
const R0 = 10;                   // flags are drawn at this radius and scaled to their size on screen
const R_MIN = 9, R_MAX = 14;     // flag radius in screen pixels: larger where there is room (Brazil, Colombia), the
const ROOM = 0.42;               // smallest where countries crowd (Côte d'Ivoire and Ghana): this share of the distance
                                 // to the nearest flag, within those bounds; zooming in gives the crowded ones room too
const GAP = 2;                   // least space between two flags, in screen pixels
const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// outlines come as whole numbers in steps of 1/q, each point as the difference from the one before
function decode(rings, q) {
  return rings.map(rs => (rs && rs.length ? rs.map(r => {
    const a = new Float64Array(r.length);
    let x = 0, y = 0;
    for (let i = 0; i < r.length; i += 2) { x += r[i]; y += r[i + 1]; a[i] = x / q; a[i + 1] = y / q; }
    return a;
  }) : null));
}
// SVG path data of a list of rings, rounded to 0.01 map units
function pathOf(ringsList) {
  const out = [];
  for (const rs of ringsList) {
    if (!rs) continue;
    for (const a of rs) {
      if (a.length < 6) continue;
      let s = `M${a[0].toFixed(2)},${a[1].toFixed(2)}`;
      for (let i = 2; i < a.length; i += 2) s += `L${a[i].toFixed(2)},${a[i + 1].toFixed(2)}`;
      out.push(s + "Z");
    }
  }
  return out.join("");
}
// signed area and centre of one part (its outline and holes)
function partCentre(rs) {
  let A = 0, X = 0, Y = 0, sign = 0;
  for (const a of rs) {
    let ar = 0, cx = 0, cy = 0;
    for (let i = 0, j = a.length - 2; i < a.length; j = i, i += 2) {
      const f = a[j] * a[i + 1] - a[i] * a[j + 1];
      ar += f; cx += (a[j] + a[i]) * f; cy += (a[j + 1] + a[i + 1]) * f;
    }
    if (!sign) sign = Math.sign(ar) || 1;       // the outline first: holes come with the other sign
    A += ar * sign; X += cx * sign; Y += cy * sign;
  }
  return A ? { a: A / 2, x: X / (3 * A), y: Y / (3 * A) } : null;
}
function inside(rs, x, y) {
  let c = false;
  for (const a of rs) {
    for (let i = 0, j = a.length - 2; i < a.length; j = i, i += 2) {
      const yi = a[i + 1], yj = a[j + 1];
      if ((yi > y) !== (yj > y) && x < (a[j] - a[i]) * (y - yi) / (yj - yi) + a[i]) c = !c;
    }
  }
  return c;
}

/**
 * Draws the map into root. marks: the countries with a flag, each { iso3, c (for the flag), tip(m), click(m) or null }.
 * Returns { focus(iso3s) } to zoom onto some countries.
 */
export async function landMap(root, { marks, label }) {
  const geo = await getJSON("assets/geo/world-map.json");
  const W = geo.w, H = geo.h, C = geo.countries, P = geo.parts;   // part: [country, area, x, y, x0, y0, x1, y1]
  const coarse = decode(geo.rings, geo.q);
  const disC = (geo.disputed || []).map(g => (g.r && g.r.length ? decode([g.r], geo.q)[0] : null));
  const ciOf = new Map(C.map((c, i) => [c[0], i]));

  // each country's geographic centre, from the detailed outlines when they are in (else the simplified ones)
  function centres(rings) {
    const out = new Map();
    for (const m of marks) {
      const ci = ciOf.get(m.iso3);
      if (ci == null) continue;
      let A = 0, X = 0, Y = 0, big = null;
      const mine = [];
      P.forEach((p, k) => {
        if (p[0] !== ci || !rings[k]) return;
        const c = partCentre(rings[k]);
        if (!c || c.a <= 0) return;
        mine.push(rings[k]);
        A += c.a; X += c.x * c.a; Y += c.y * c.a;
        if (!big || c.a > big.a) big = { ...c, rs: rings[k] };
      });
      let x = A ? X / A : C[ci][3], y = A ? Y / A : C[ci][4];
      if (A && !mine.some(rs => inside(rs, x, y))) {
        // the centre of the area is at sea (several islands, or two parts): the centre of the largest part
        if (big && inside(big.rs, big.x, big.y)) { x = big.x; y = big.y; } else { x = C[ci][3]; y = C[ci][4]; }
      }
      out.set(m.iso3, { x, y });
    }
    return out;
  }
  let at = centres(coarse);

  root.innerHTML = "";
  root.classList.add("hexmap", "landmap");
  const svg = d3.select(root).append("svg").attr("role", "img").attr("aria-label", label);
  let VB, pxu = 1;
  function sizeBox() {
    const cw = root.clientWidth || 960, lw = LAND[2] - LAND[0], lh = LAND[3] - LAND[1];
    const h = Math.min(cw * lh / lw, Math.max(320, innerHeight * 0.8));
    const w = Math.max(lw, lh * cw / h);
    VB = { x: (LAND[0] + LAND[2]) / 2 - w / 2, y: LAND[1], w, h: lh };
    svg.attr("viewBox", `${VB.x} ${VB.y} ${VB.w} ${VB.h}`);
    pxu = cw / VB.w;
  }
  sizeBox();
  const gz = svg.append("g");
  const pLand = gz.append("path").attr("class", "land-mass");
  const pDis = gz.append("path").attr("class", "land-disputed");
  const gl = svg.append("g").attr("class", "leaders");
  const gf = svg.append("g").attr("class", "flags");
  pLand.attr("d", pathOf(coarse));
  pDis.attr("d", pathOf(disC.map(r => r)));
  let fine = null;

  const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  const ui = document.createElement("div");
  ui.className = "map-zoom";
  const globe = `<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><circle cx="10" cy="10" r="7.5" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M2.5 10h15M10 2.5c-2.6 2.8-2.6 12.2 0 15M10 2.5c2.6 2.8 2.6 12.2 0 15" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>`;
  ui.innerHTML = [["in", "+", t("Zoom in")], ["out", "−", t("Zoom out")], ["home", globe, t("Whole world")]]
    .map(([k, s, l]) => `<button type="button" data-z="${k}" aria-label="${l}" title="${l}">${s}</button>`).join("");
  const hint = document.createElement("div");
  hint.className = "map-hint";
  hint.setAttribute("aria-hidden", "true");
  hint.textContent = mac ? tx("Hold ⌘ and scroll to zoom, or use the buttons", "Maintenez ⌘ et faites défiler pour zoomer, ou utilisez les boutons")
    : tx("Hold Ctrl and scroll to zoom, or use the buttons", "Maintenez Ctrl et faites défiler pour zoomer, ou utilisez les boutons");
  root.append(ui, hint);

  /* ---------------------------------------------------------------- the flags */
  let T = d3.zoomIdentity;
  const ms = marks.filter(m => at.has(m.iso3)).map(m => ({ ...m, dx: 0, dy: 0, r: R_MIN }));
  const fl = gf.selectAll("g.flag").data(ms, m => m.iso3).join("g").attr("class", "flag")
    .attr("tabindex", m => (m.click ? 0 : null)).attr("role", m => (m.click ? "link" : null))
    .attr("aria-label", m => m.c.name);
  fl.each(function (m) { svgFlag(d3.select(this), m.c, R0, { ring: "var(--panel)", ringWidth: 1.6, edge: true }); });
  withTip(fl, m => m.tip(m)).style("cursor", m => (m.click ? "pointer" : "default")).on("click", (ev, m) => { if (m.click) m.click(m); })
    .on("keydown", (ev, m) => { if ((ev.key === "Enter" || ev.key === " ") && m.click) { ev.preventDefault(); m.click(m); } });

  // flags apart: in screen pixels, each pushed away from its neighbours until they no longer overlap
  function layout() {
    const pts = ms.map(m => { const [x, y] = T.apply([at.get(m.iso3).x, at.get(m.iso3).y]); return { m, x0: x * pxu, y0: y * pxu, x: x * pxu, y: y * pxu }; });
    // each flag's size from the room around its country: a share of the distance to the nearest other flag
    pts.forEach(p => {
      const near = d3.min(pts.filter(q => q !== p), q => Math.hypot(q.x0 - p.x0, q.y0 - p.y0));
      p.m.r = Math.max(R_MIN, Math.min(R_MAX, near == null ? R_MAX : ROOM * near));
    });
    for (let it = 0; it < 80; it++) {
      let moved = false;
      for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
        const a = pts[i], b = pts[j];
        const need = (a.m.r + b.m.r) * 1.16 + GAP;     // with the rings around the flags
        let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
        if (d >= need) continue;
        if (d < 0.01) { dx = 1; dy = 0; d = 1; }
        const push = (need - d) / 2 + 0.01;
        a.x -= dx / d * push; a.y -= dy / d * push; b.x += dx / d * push; b.y += dy / d * push;
        moved = true;
      }
      // a little pull back to the centre, so flags move no further than needed
      pts.forEach(p => { p.x += (p.x0 - p.x) * 0.02; p.y += (p.y0 - p.y) * 0.02; });
      if (!moved) break;
    }
    pts.forEach(p => { p.m.dx = (p.x - p.x0) / pxu; p.m.dy = (p.y - p.y0) / pxu; });
  }
  function place() {
    const k = 1 / pxu;     // screen pixels -> map units of the view box
    fl.attr("transform", m => { const [x, y] = T.apply([at.get(m.iso3).x, at.get(m.iso3).y]); return `translate(${x + m.dx},${y + m.dy}) scale(${k * m.r / R0})`; });
    const moved = ms.filter(m => Math.hypot(m.dx, m.dy) * pxu > m.r * 0.7);
    gl.selectAll("g.ld").data(moved, m => m.iso3).join(e => { const g = e.append("g").attr("class", "ld"); g.append("line"); g.append("circle"); return g; })
      .each(function (m) {
        const [x, y] = T.apply([at.get(m.iso3).x, at.get(m.iso3).y]);
        const g = d3.select(this);
        g.select("line").attr("x1", x).attr("y1", y).attr("x2", x + m.dx).attr("y2", y + m.dy).style("stroke-width", 0.8 / pxu);
        g.select("circle").attr("cx", x).attr("cy", y).attr("r", 1.6 / pxu);
      });
  }

  /* ---------------------------------------------------------------- zoom */
  const zoom = d3.zoom().scaleExtent([1, KMAX]).translateExtent([[0, 0], [W, H]])
    .filter(ev => (ev.type === "wheel" ? ev.ctrlKey || ev.metaKey : ev.type === "touchstart" ? ev.touches.length > 1 : !ev.button && !ev.ctrlKey))
    .wheelDelta(ev => -ev.deltaY * (ev.deltaMode === 1 ? 0.05 : ev.deltaMode ? 1 : 0.003) * (ev.deltaMode === 0 && Math.abs(ev.deltaY) < 25 ? 3 : 1))
    .on("zoom", ev => {
      T = ev.transform;
      gz.attr("transform", T);
      svg.classed("zoomed", T.k > 1.01);
      layout(); place();
    })
    .on("end", () => {
      if (T.k >= FINE_FROM && !fine) {
        fine = getJSON("assets/geo/world-map-fine.json").then(f => {
          const rings = decode(f.rings, f.q);
          pLand.attr("d", pathOf(rings));
          pDis.attr("d", pathOf((f.disputed || []).map(r => (r && r.length ? decode([r], f.q)[0] : null))));
        }).catch(() => {});
      }
      layout(); place();
    });
  svg.call(zoom).style("touch-action", "pan-x pan-y");
  ui.addEventListener("click", e => {
    const b = e.target.closest("button");
    if (!b) return;
    const go = svg.transition().duration(reduce ? 0 : 450);
    if (b.dataset.z === "home") go.call(zoom.transform, d3.zoomIdentity);
    else go.call(zoom.scaleBy, b.dataset.z === "in" ? 2 : 0.5);
  });
  let hintT;
  svg.on("wheel.hint", ev => {
    if (ev.ctrlKey || ev.metaKey) return;
    hint.classList.add("on");
    clearTimeout(hintT);
    hintT = setTimeout(() => hint.classList.remove("on"), 1500);
  });
  let rsT;
  addEventListener("resize", () => { clearTimeout(rsT); rsT = setTimeout(() => { sizeBox(); layout(); place(); }, 150); });
  layout(); place();

  function focus(iso3s, dur = 600) {
    const set = new Set(iso3s.map(x => ciOf.get(x)));
    const ps = P.filter(q => set.has(q[0]) && q[1] > 0.01);
    if (!ps.length) return;
    const bx0 = d3.min(ps, q => q[4]), by0 = d3.min(ps, q => q[5]), bx1 = d3.max(ps, q => q[6]), by1 = d3.max(ps, q => q[7]);
    const k = Math.min(KMAX, 0.85 / Math.max((bx1 - bx0) / VB.w, (by1 - by0) / VB.h));
    const tt = d3.zoomIdentity.translate(VB.x + VB.w / 2, VB.y + VB.h / 2).scale(k).translate(-(bx0 + bx1) / 2, -(by0 + by1) / 2);
    svg.transition().duration(reduce ? 0 : dur).call(zoom.transform, tt);
  }
  const api = { focus, zoom, svg, centres: () => at };
  root.__map = api;
  return api;
}
