// Feedback: country teams, officials and reviewers say, question by question, whether they agree with the
// pre-filled answer and, where they don't, give their own answer with a link or a document; they can also add general
// comments and attach supporting documents once, at the top.
// In a country's version the country is fixed by the link; elsewhere a menu chooses it, with "Overall" on top.
// What is typed is kept in this browser as a draft as it is typed (attached files are not: they are attached again).
// Three ways to hand it over:
//   Download my feedback  an Excel file (feedback.xlsx), in a .zip with the attached documents if there are any
//   Send by email         the same file is saved, then the visitor's email program opens with a message to the PIC
//                         team (address: "email" in assets/feedback-config.json); the file is attached by hand
//   Send feedback         automatic: the file, the same data as JSON and the documents go to a web address that stores
//                         them (a Power Automate flow, for example). The address comes from the version's encrypted
//                         data (private/feedback_endpoint.txt, see prep/make_views.R), or from "endpoint" in
//                         assets/feedback-config.json on the unprotected site; with no address the button is not shown.
import { loadMeta, loadAnswers, getJSON, params, setParams, segmented, countryMenu, flagImg, esc, t, tx, isFr,
  SECTORS, sectorLabel, answerParts, gradeChip, domainOf, showError, HERE } from "../core.js?v=24f7967968";
import { xlsx, zip, base64, saveFile } from "../filekit.js?v=24f7967968";

const $ = id => document.getElementById(id);
const MAX_MB = 20;
const TYPES = [".pdf", ".doc", ".docx", ".xls", ".xlsx", ".odt", ".ods", ".jpg", ".jpeg", ".png"];
const okFile = f => TYPES.some(x => f.name.toLowerCase().endsWith(x)) && f.size <= MAX_MB * 1048576;
const codesOf = a => [...String(a || "").matchAll(/(?:^|\n)\s*(\d{1,3})\s*:/g)].map(m => +m[1]);
const optsOf = q => (q.options || []).filter(o => /^\s*\d+\s*:/.test(o) && !/text-based open/i.test(o))
  .map(o => ({ code: +o.match(/^\s*(\d+)/)[1], label: o.replace(/^\s*\d+\s*:\s*/, "") }));
const num = v => (v == null ? "–" : (Math.round(v * 100) / 100).toLocaleString(isFr() ? "fr" : "en"));
const size = b => (b < 1048576 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1048576).toFixed(1)} MB`);

try {
  const meta = await loadMeta();
  const year = meta.years[0];
  let config = {};
  try { config = await getJSON("assets/feedback-config.json"); } catch (e) { config = {}; }
  const endpoint = (meta.view && meta.view.feedback_endpoint) || config.endpoint || "";
  const mailTo = config.email || "";
  const MAX_SEND_MB = 40;   // larger submissions are downloaded and shared another way
  const P = params();
  const own = meta.self;
  const ALL = { iso3: "ALL", name: tx("Overall (not about one country)", "Général (pas sur un pays en particulier)"), runs: {} };
  const choices = own ? [meta.byIso.get(own)] : [ALL, ...meta.withData];
  let iso = own || (choices.some(c => c.iso3 === P.get("c")) ? P.get("c") : "ALL");
  let sector = ["HRM", "PFM"].includes(P.get("s")) ? P.get("s") : "HRM";
  let order = "form", term = "";
  const openState = new Map();   // which groups the reader opened or closed, per questionnaire
  const CHEV = `<svg class="chev" viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const files = { docs: [], q: {} };   // attached files, kept in memory only (a draft cannot hold them)
  let draft, answers = null;

  /* ---------------------------------------------- drafts, in this browser */
  const where = new URL(HERE).pathname;
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  };
  const KEY = c => `pic-fb:${where}:${c}`, PERSON = `pic-fb-person:${where}`;
  const empty = () => ({ general: "", docs: [], q: { HRM: {}, PFM: {} }, saved: null });
  const person = Object.assign({ name: "", role: "", email: "" }, store.get(PERSON) || {});
  const openDraft = () => { draft = Object.assign(empty(), store.get(KEY(iso)) || {}); draft.q = Object.assign({ HRM: {}, PFM: {} }, draft.q); };
  let timer = null;
  const save = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      draft.saved = new Date().toISOString();
      const ok = store.set(KEY(iso), draft) && store.set(PERSON, person);
      $("fb-saved").textContent = ok ? savedText() : tx("This browser does not keep drafts (private mode): send your feedback before closing the page.",
        "Ce navigateur ne garde pas les brouillons (navigation privée) : envoyez vos commentaires avant de fermer la page.");
    }, 400);
  };
  const savedText = () => draft.saved ? tx("Draft saved on this device at {t}. You can close the page and continue later.",
    "Brouillon enregistré sur cet appareil à {t}. Vous pouvez fermer la page et reprendre plus tard.",
    { t: new Date(draft.saved).toLocaleTimeString(isFr() ? "fr" : "en", { hour: "2-digit", minute: "2-digit" }) }) : "";

  /* ---------------------------------------------- the page */
  $("fb").innerHTML = `
    <div class="fb-controls">
      <div class="field"><label id="fb-country-l">${t("Country")}</label><div id="fb-country"></div></div>
      <div class="field" id="fb-sector-f"><label>${tx("Questionnaire", "Questionnaire")}</label><div id="fb-sector"></div></div>
    </div>
    <section class="fb-box"><h2>${tx("About you", "Vous")} <small>${tx("(optional)", "(facultatif)")}</small></h2>
      <div class="fb-person">
        <label>${tx("Name", "Nom")}<input id="fb-name" type="text" autocomplete="name" maxlength="120"></label>
        <label>${tx("Role or institution", "Fonction ou institution")}<input id="fb-role" type="text" autocomplete="organization-title" maxlength="200"></label>
        <label>${tx("Email", "Courriel")}<input id="fb-email" type="email" autocomplete="email" maxlength="200"></label>
      </div>
      <p class="note">${tx("We use these details only to contact you about your feedback. They are seen by the PIC team at the World Bank and by no one else, and are not published.",
        "Nous utilisons ces informations uniquement pour vous contacter au sujet de vos commentaires. Seule l'équipe PIC de la Banque mondiale les voit ; elles ne sont pas publiées.")}</p>
    </section>
    <section class="fb-box"><h2>${tx("General feedback", "Commentaires généraux")}</h2>
      <p class="note">${tx("Anything you would like us to know, in any language.", "Tout ce que vous souhaitez nous dire, dans la langue de votre choix.")}</p>
      <textarea id="fb-general" rows="5"></textarea>
    </section>
    <section class="fb-box"><h2>${tx("Supporting documents", "Documents justificatifs")}</h2>
      <p class="note">${tx("Attach the documents that support your answers here, once (PDF, Word, Excel or images, up to {n} MB each). Then, at each question, say which document and which page or article supports your answer.",
        "Joignez ici, une seule fois, les documents qui appuient vos réponses (PDF, Word, Excel ou images, jusqu'à {n} Mo chacun). Puis, pour chaque question, indiquez quel document et quelle page ou quel article appuie votre réponse.", { n: MAX_MB })}</p>
      <label class="fb-file"><input id="fb-docs" type="file" multiple accept="${TYPES.join(",")}"><span>${tx("Attach documents", "Joindre des documents")}</span></label>
      <ul class="fb-doclist" id="fb-doclist"></ul>
    </section>
    <section class="fb-box" id="fb-qbox"><h2>${tx("Question by question", "Question par question")}</h2>
      <p class="note">${tx("For each question, say whether you agree with the pre-filled answer. Where you don't, give your own answer and what it rests on. Questions you leave blank are fine.",
        "Pour chaque question, dites si vous êtes d'accord avec la réponse préremplie. Sinon, donnez votre réponse et ce sur quoi elle repose. Vous pouvez laisser des questions sans réponse.")}</p>
      <div class="fb-tools"><div id="fb-order"></div><span class="panel-tools"><button type="button" class="btn-quiet" id="fb-open">${tx("Open all", "Tout ouvrir")}</button><button type="button" class="btn-quiet" id="fb-close">${tx("Close all", "Tout fermer")}</button></span><input id="fb-search" type="search" placeholder="${tx("Search the questions", "Rechercher dans les questions")}" aria-label="${tx("Search the questions", "Rechercher dans les questions")}"></div>
      <p class="fb-summary" id="fb-summary"></p>
      <div id="fb-qs"></div>
    </section>
    <div class="fb-send" role="region" aria-label="${tx("Save or send your feedback", "Enregistrer ou envoyer vos commentaires")}">
      <div class="fb-actions">
        ${endpoint ? `<button id="fb-submit" type="button" class="btn-solid">${tx("Send feedback", "Envoyer les commentaires")}</button>` : ""}
        <button id="fb-download" type="button" class="${endpoint ? "btn-quiet fb-btn2" : "btn-solid"}">${tx("Download my feedback", "Télécharger mes commentaires")}</button>
        ${mailTo ? `<a id="fb-mail" class="btn-quiet fb-btn2" href="mailto:${esc(mailTo)}">${tx("Send by email", "Envoyer par courriel")}</a>` : ""}
      </div>
      <p id="fb-status" role="status"></p>
      <p class="note fb-how">${endpoint
        ? tx("Send feedback delivers your answers and documents to the PIC team. You can also download them as an Excel file, or email that file.",
             "« Envoyer les commentaires » transmet vos réponses et vos documents à l'équipe PIC. Vous pouvez aussi les télécharger dans un fichier Excel, ou envoyer ce fichier par courriel.")
        : tx("Download saves your feedback as an Excel file (in a .zip with your documents). Send by email also opens a message to the PIC team: attach that file to it.",
             "« Télécharger » enregistre vos commentaires dans un fichier Excel (dans un .zip avec vos documents). « Envoyer par courriel » ouvre aussi un message à l'équipe PIC : joignez-y ce fichier.")}</p>
      <p class="note" id="fb-saved"></p>
    </div>`;

  // the country: fixed by the link in a country's version; a menu elsewhere
  if (own) { const c = meta.byIso.get(own); $("fb-country").innerHTML = `<div class="fb-fixed">${flagImg(c, 22)}<b>${esc(c.name)}</b></div>`; }
  else countryMenu($("fb-country"), choices, iso, v => { iso = v; setParams({ c: v === "ALL" ? null : v }); openDraft(); fill(); drawQuestions(); });
  segmented($("fb-sector"), ["HRM", "PFM"].map(s => ({ value: s, html: sectorLabel(s, { h: 18 }) })), sector, v => { sector = v; setParams({ s: v === "HRM" ? null : v }); drawQuestions(); });
  segmented($("fb-order"), [{ value: "form", label: tx("Questionnaire order", "Ordre du questionnaire") },
    { value: "gaps", label: tx("\"I don't know\" and lower scores first", "« Je ne sais pas » et scores plus bas d'abord") }], order, v => { order = v; drawQuestions(); });
  $("fb-search").addEventListener("input", e => { term = e.target.value.trim().toLowerCase(); drawQuestions(); });
  const setAll = on => { document.querySelectorAll("#fb-qs details.fb-grp").forEach(d => { d.open = on; openState.set(sector + d.dataset.k, on); }); };
  $("fb-open").addEventListener("click", () => setAll(true));
  $("fb-close").addEventListener("click", () => setAll(false));

  // about you, general feedback
  ["name", "role", "email"].forEach(k => $(`fb-${k}`).addEventListener("input", e => { person[k] = e.target.value; save(); }));
  $("fb-general").addEventListener("input", e => { draft.general = e.target.value; save(); });
  function fill() {
    ["name", "role", "email"].forEach(k => { $(`fb-${k}`).value = person[k] || ""; });
    $("fb-general").value = draft.general || "";
    files.docs = []; files.q = {};
    drawDocs();
    $("fb-saved").textContent = savedText();
    $("fb-status").textContent = "";
  }

  // the documents attached once at the top: D1, D2 ... (the draft keeps their names, not the files)
  $("fb-docs").addEventListener("change", e => {
    const bad = [];
    for (const f of e.target.files) {
      if (!okFile(f)) { bad.push(f.name); continue; }
      const id = "D" + (Math.max(0, ...draft.docs.map(d => +d.id.slice(1))) + 1);
      draft.docs.push({ id, name: f.name, size: f.size });
      files.docs.push({ id, file: f });
    }
    e.target.value = "";
    if (bad.length) $("fb-status").textContent = tx("Not attached (only PDF, Word, Excel or images up to {n} MB): {f}", "Non joint (seulement PDF, Word, Excel ou images jusqu'à {n} Mo) : {f}", { n: MAX_MB, f: bad.join(", ") });
    save(); drawDocs(); refreshDocSelects();
  });
  function drawDocs() {
    $("fb-doclist").innerHTML = draft.docs.map(d => {
      const here = files.docs.some(x => x.id === d.id);
      return `<li data-id="${esc(d.id)}"><b>${esc(d.id)}</b> ${esc(d.name)} <span class="muted">${size(d.size)}</span>` +
        (here ? "" : ` <span class="fb-warn">${tx("attach again before sending", "à joindre de nouveau avant l'envoi")}</span>`) +
        ` <button type="button" class="btn-quiet fb-rm">${tx("Remove", "Retirer")}</button></li>`;
    }).join("");
  }
  $("fb-doclist").addEventListener("click", e => {
    const b = e.target.closest(".fb-rm"); if (!b) return;
    const id = b.closest("li").dataset.id;
    draft.docs = draft.docs.filter(d => d.id !== id); files.docs = files.docs.filter(d => d.id !== id);
    save(); drawDocs(); refreshDocSelects();
  });
  const docOptions = cur => `<option value="">${tx("None", "Aucun")}</option>` +
    draft.docs.map(d => `<option value="${esc(d.id)}"${d.id === cur ? " selected" : ""}>${esc(d.id)}: ${esc(d.name)}</option>`).join("");
  const refreshDocSelects = () => document.querySelectorAll(".fbq select.fb-doc").forEach(s => {
    const id = s.closest(".fbq").dataset.id; s.innerHTML = docOptions((draft.q[sector][id] || {}).doc || "");
  });

  /* ---------------------------------------------- question by question */
  async function drawQuestions() {
    const box = $("fb-qbox");
    if (iso === "ALL") { box.hidden = true; $("fb-sector-f").hidden = true; return; }
    box.hidden = false; $("fb-sector-f").hidden = false;
    const c = meta.byIso.get(iso);
    if (!c.runs[sector]) { $("fb-qs").innerHTML = `<p class="muted">${tx("No pre-filled answers for this questionnaire yet.", "Pas encore de réponses préremplies pour ce questionnaire.")}</p>`; $("fb-summary").textContent = ""; return; }
    answers = await loadAnswers(iso, year, sector);
    const st = meta.structure[sector];
    let qs = st.questions.filter(q => { const a = answers._byId.get(q.id); return a && (a.st === "answered" || a.st === "idk"); });
    if (term) qs = qs.filter(q => `${q.n} ${q.text} ${q.item || ""}`.toLowerCase().includes(term));
    if (order === "gaps") {
      const rank = q => { const a = answers._byId.get(q.id); return a.st === "idk" ? 0 : q.points > 0 && a.s != null && a.s < q.points ? 1 : 2; };
      qs = qs.map((q, i) => [q, i]).sort((x, y) => rank(x[0]) - rank(y[0]) || x[1] - y[1]).map(x => x[0]);
    }
    if (!qs.length) { $("fb-qs").innerHTML = `<p class="muted">${tx("No question matches the search.", "Aucune question ne correspond à la recherche.")}</p>`; summary(); return; }
    const A = answers._byId, groups = [];
    if (order === "gaps") {
      const kinds = [["idk", tx("\"I don't know\" answers", "Réponses « Je ne sais pas »")], ["low", tx("Below the full score", "En dessous du score maximal")], ["rest", tx("Full score, or not scored", "Score maximal, ou non noté")]];
      const kindOf = q => { const a = A.get(q.id); return a.st === "idk" ? "idk" : q.points > 0 && a.s != null && a.s < q.points ? "low" : "rest"; };
      kinds.forEach(([k, label]) => { const list = qs.filter(q => kindOf(q) === k); if (list.length) groups.push({ key: "g:" + k, label, subs: [{ key: null, list }] }); });
    } else {
      st.sections.forEach(sec => {
        const inSec = qs.filter(q => q.sec === sec.id);
        if (!inSec.length) return;
        groups.push({ key: "s:" + sec.id, num: sector === "HRM" ? sec.id : String(+sec.id), label: sec.label,
          subs: sec.subsections.map(sub => ({ key: "u:" + sub.id, label: sub.label, list: inSec.filter(q => q.sub === sub.id) })).filter(x => x.list.length) });
      });
    }
    const isOpen = (k, dflt) => term ? true : openState.has(sector + k) ? openState.get(sector + k) : dflt;
    const ids = list => esc(list.map(q => q.id).join(" "));
    $("fb-qs").innerHTML = groups.map(g => {
      const all = g.subs.flatMap(x => x.list);
      return `<details class="sec fb-grp" data-k="${esc(g.key)}" data-ids="${ids(all)}"${isOpen(g.key, order !== "gaps" || g.key === "g:idk") ? " open" : ""}><summary>${CHEV}<span class="sec-title">${g.num ? `<small>${esc(g.num)}</small>` : ""}${esc(g.label)}</span><span class="sec-meta fb-tally"></span></summary>` +
        g.subs.map(x => x.key
          ? `<details class="sub fb-grp" data-k="${esc(x.key)}" data-ids="${ids(x.list)}"${isOpen(x.key, false) ? " open" : ""}><summary>${CHEV}<span class="sub-title">${esc(x.label)}</span><span class="sec-meta fb-tally"></span></summary><div class="fb-sublist">${x.list.map(q => card(q, A.get(q.id))).join("")}</div></details>`
          : `<div class="fb-sublist">${x.list.map(q => card(q, A.get(q.id))).join("")}</div>`).join("") + `</details>`;
    }).join("");
    $("fb-qs").querySelectorAll("details.fb-grp").forEach(d => d.addEventListener("toggle", () => { if (!term) openState.set(sector + d.dataset.k, d.open); }));
    summary();
  }
  // how many of a group's questions have a judgement: shown on the group's line, kept up to date
  function tallies() {
    document.querySelectorAll("#fb-qs .fb-grp").forEach(g => {
      const ids = g.dataset.ids.split(" ").filter(Boolean);
      const done = ids.filter(id => (draft.q[sector][id] || {}).v).length;
      g.querySelector(":scope > summary .fb-tally").textContent = tx("{a} of {b} reviewed", "{a} sur {b} examinées", { a: done, b: ids.length });
      g.classList.toggle("fb-done", done === ids.length);
    });
  }
  function aiText(q, a) {
    if (a.st === "idk") return `<span class="muted">${t("I don't know")}</span>`;
    const parts = answerParts(a.a, q);
    return parts.length > 1 ? `<ul>${parts.map(p => `<li>${esc(p)}</li>`).join("")}</ul>` : esc(parts[0] || "");
  }
  function card(q, a) {
    const d = draft.q[sector][q.id] || {};
    const opts = optsOf(q), chosen = new Set(codesOf(a.a)), scores = q.scores || {};
    const v = d.v || "";
    const name = `v-${q.id}`;
    const ownField = q.type === "select_one" || q.type === "select_multiple"
      ? `<fieldset class="fb-own"><legend>${tx("Your answer", "Votre réponse")}</legend>${opts.map(o => `<label><input type="${q.type === "select_one" ? "radio" : "checkbox"}" name="o-${esc(q.id)}" value="${o.code}"${(d.ans || []).includes(o.code) ? " checked" : ""}> ${esc(o.label)}</label>`).join("")}</fieldset>`
      : `<label class="fb-own">${tx("Your answer", "Votre réponse")}<textarea class="fb-text" rows="2">${esc(d.text || "")}</textarea></label>`;
    const qText = a.q ? a.q.replace(/^\s*(?:CITED:\s*)?SOURCE:\s*\S+\s*$/gim, "").trim() : "";
    const srcs = [...new Set([a.qu, ...(a.src || [])].filter(Boolean))];
    return `<div class="fbq" data-id="${esc(q.id)}">
      <div class="fbq-q"><span class="qn">${esc(q.n)}</span><div>${esc(q.text)}${q.item ? `<div class="fbq-item">${esc(q.item)}</div>` : ""}</div></div>
      <div class="fbq-ai">
        ${opts.length ? `<ul class="fbq-opts">${opts.map(o => { const sc = scores[o.code] ?? scores[String(o.code)]; return `<li class="${chosen.has(o.code) ? "on" : ""}">${esc(o.label)}${q.points && sc != null ? ` <span class="pts">(${sc})</span>` : ""}</li>`; }).join("")}</ul>` : ""}
        <div class="fbq-pic"><span class="lbl">${tx("Pre-filled answer", "Réponse préremplie")}</span><div>${aiText(q, a)}</div>
          <span class="lbl">${tx("Score", "Score")}</span><div>${a.st === "idk" ? "–" : a.s == null ? `<span class="muted">${tx("Not scored", "Non noté")}</span>` : num(a.s)}${a.g ? ` ${gradeChip(a.g)}` : ""}</div></div>
        ${qText || srcs.length || a.r ? `<details class="fbq-more"><summary>${tx("Quote, source and rationale", "Citation, source et justification")}</summary>
          ${qText ? `<blockquote>${esc(qText)}</blockquote>` : ""}
          ${srcs.length ? `<p>${srcs.map(u => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(domainOf(u))}</a>`).join(" · ")}</p>` : ""}
          ${a.r ? `<p class="muted">${esc(a.r)}</p>` : ""}</details>` : ""}
      </div>
      <div class="fbq-v" role="radiogroup" aria-label="${tx("Do you agree with the pre-filled answer?", "Êtes-vous d'accord avec la réponse préremplie ?")}">
        ${[["agree", tx("Agree", "D'accord")], ["disagree", tx("Disagree", "Pas d'accord")], ["unsure", tx("Not sure", "Pas sûr")]]
          .map(([k, l]) => `<label class="fb-v fb-v-${k}"><input type="radio" name="${esc(name)}" value="${k}"${v === k ? " checked" : ""}><span>${l}</span></label>`).join("")}
        ${v ? `<button type="button" class="btn-quiet fb-clear">${tx("Clear", "Effacer")}</button>` : ""}
      </div>
      <div class="fbq-yours"${v === "disagree" ? "" : " hidden"}>
        ${ownField}
        <label><span>${tx("Comment", "Commentaire")} <span class="muted">${tx("(optional)", "(facultatif)")}</span></span><textarea class="fb-comment" rows="2">${esc(d.comment || "")}</textarea></label>
        <div class="fb-src">
          <label>${tx("Link to the source", "Lien vers la source")}<input class="fb-link" type="url" placeholder="https://" value="${esc(d.link || "")}"></label>
          <label>${tx("Document attached above", "Document joint plus haut")}<select class="fb-doc">${docOptions(d.doc || "")}</select></label>
          <label>${tx("Page or article", "Page ou article")}<input class="fb-page" type="text" maxlength="80" value="${esc(d.page || "")}"></label>
          <label class="fb-file fb-file-q"><input class="fb-qfile" type="file" accept="${TYPES.join(",")}"><span>${files.q[q.id] ? esc(files.q[q.id].name) : d.file ? `${esc(d.file)} <span class="fb-warn">${tx("attach again", "à joindre de nouveau")}</span>` : tx("Or attach a file for this question", "Ou joindre un fichier pour cette question")}</span></label>
        </div>
      </div>
    </div>`;
  }
  // one listener for all the cards: every change goes into the draft
  const qd = el => { const id = el.closest(".fbq").dataset.id; return (draft.q[sector][id] = draft.q[sector][id] || {}); };
  $("fb-qs").addEventListener("change", e => {
    const el = e.target, cardEl = el.closest(".fbq"); if (!cardEl) return;
    const d = qd(el), id = cardEl.dataset.id;
    if (el.name && el.name.startsWith("v-")) {
      d.v = el.value;
      cardEl.querySelector(".fbq-yours").hidden = el.value !== "disagree";
      if (!cardEl.querySelector(".fb-clear")) cardEl.querySelector(".fbq-v").insertAdjacentHTML("beforeend", `<button type="button" class="btn-quiet fb-clear">${tx("Clear", "Effacer")}</button>`);
    } else if (el.name && el.name.startsWith("o-")) {
      d.ans = [...cardEl.querySelectorAll(`input[name="${CSS.escape(el.name)}"]:checked`)].map(x => +x.value);
    } else if (el.classList.contains("fb-doc")) d.doc = el.value;
    else if (el.classList.contains("fb-qfile")) {
      const f = el.files[0];
      if (f && !okFile(f)) { $("fb-status").textContent = tx("Not attached (only PDF, Word, Excel or images up to {n} MB): {f}", "Non joint (seulement PDF, Word, Excel ou images jusqu'à {n} Mo) : {f}", { n: MAX_MB, f: f.name }); el.value = ""; return; }
      if (f) { files.q[id] = f; d.file = f.name; el.nextElementSibling.textContent = f.name; }
    }
    save(); summary();
  });
  $("fb-qs").addEventListener("input", e => {
    const el = e.target; if (!el.closest(".fbq")) return;
    const d = qd(el);
    if (el.classList.contains("fb-text")) d.text = el.value;
    else if (el.classList.contains("fb-comment")) d.comment = el.value;
    else if (el.classList.contains("fb-link")) d.link = el.value.trim();
    else if (el.classList.contains("fb-page")) d.page = el.value;
    else return;
    save();
  });
  $("fb-qs").addEventListener("click", e => {
    const b = e.target.closest(".fb-clear"); if (!b) return;
    const cardEl = b.closest(".fbq"), id = cardEl.dataset.id;
    delete draft.q[sector][id]; delete files.q[id];
    cardEl.outerHTML = card(meta.structure[sector].byId.get(id), answers._byId.get(id));
    save(); summary();
  });
  function summary() {
    tallies();
    const vs = Object.values(draft.q[sector]).map(d => d.v).filter(Boolean);
    const n = k => vs.filter(v => v === k).length;
    $("fb-summary").textContent = vs.length ? tx("So far: {a} agree, {d} disagree, {u} not sure.", "Pour l'instant : {a} d'accord, {d} pas d'accord, {u} pas sûr.", { a: n("agree"), d: n("disagree"), u: n("unsure") }) : "";
  }

  /* ---------------------------------------------- handing it over: download, email, send */
  const plainName = x => String(x).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9]+/g, "_").replace(/^_|_$/g, "");
  const safeName = x => String(x).replace(/[\\/:*?"<>|#%]+/g, "_").replace(/\s+/g, " ").trim().slice(0, 120) || "file";
  const stamp = () => { const d = new Date(), z = n => String(n).padStart(2, "0"); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; };
  const countryName = () => iso === "ALL" ? "Overall" : meta.byIso.get(iso).name;

  // everything the visitor wrote, checked; null (with a message) if it cannot be handed over yet
  function ready() {
    const status = $("fb-status");
    const email = person.email.trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { status.textContent = tx("The email address does not look right.", "L'adresse électronique ne semble pas correcte."); return false; }
    const missing = draft.docs.filter(d => !files.docs.some(x => x.id === d.id));
    if (missing.length) { status.textContent = tx("Attach these documents again first, or remove them: {f}", "Joignez d'abord de nouveau ces documents, ou retirez-les : {f}", { f: missing.map(d => d.name).join(", ") }); return false; }
    const anything = draft.general.trim() || Object.values(draft.q).some(x => Object.keys(x).length) || draft.docs.length;
    if (!anything) { status.textContent = tx("There is nothing to send yet.", "Il n'y a encore rien à envoyer."); return false; }
    return true;
  }

  // the question-by-question judgements, with the pre-filled answer each refers to (answers change between runs)
  async function judgements() {
    const out = {};
    for (const s of ["HRM", "PFM"]) {
      const ids = Object.keys(draft.q[s]).filter(id => Object.keys(draft.q[s][id]).length);
      if (!ids.length || iso === "ALL" || !meta.byIso.get(iso).runs[s]) continue;
      const raw = await loadAnswers(iso, year, s), A = raw._byId, st = meta.structure[s];
      out[s] = ids.filter(id => st.byId.get(id)).map(id => ({ q: st.byId.get(id), a: A.get(id) || {}, d: draft.q[s][id], run: raw.run }))
        .sort((x, y) => st.questions.indexOf(x.q) - st.questions.indexOf(y.q));
    }
    return out;
  }

  // the Excel file, the same data as JSON, and the attached documents, under the names they get in the package
  async function build() {
    const J = await judgements();
    const VIEW = { agree: "Agree", disagree: "Disagree", unsure: "Not sure" };
    const docName = id => { const d = draft.docs.find(x => x.id === id); return d ? `${d.id}: ${d.name}` : ""; };
    const rows = [];
    for (const s of Object.keys(J)) for (const { q, a, d } of J[s]) {
      const labels = new Map(optsOf(q).map(o => [o.code, o.label]));
      rows.push([s, q.n, q.text + (q.item ? `\n${q.item}` : ""),
        a.st === "idk" ? "I don't know" : answerParts(a.a, q).join("\n"), a.st === "idk" || a.s == null ? "" : a.s,
        VIEW[d.v] || "", (d.ans || []).map(c => labels.get(c) || String(c)).join("\n") || d.text || "",
        d.comment || "", d.link || "", docName(d.doc), d.page || "", d.file || "", q.id]);
    }
    const about = [["Country", countryName()], ["Version", own || "Team version"], ["Date", new Date().toISOString().slice(0, 16).replace("T", " ") + " UTC"],
      ["Name", person.name], ["Role or institution", person.role], ["Email", person.email], ["General feedback", draft.general],
      ...draft.docs.map(d => ["Supporting document " + d.id, `${d.name} (${size(d.size)})`])];
    const base = `PIC_feedback_${plainName(countryName())}_${stamp()}`;
    const book = xlsx([
      { name: "Question by question", columns: [{ title: "Questionnaire", width: 9 }, { title: "No.", width: 8 }, { title: "Question", width: 55 },
        { title: "Pre-filled answer", width: 40 }, { title: "Pre-filled score", width: 9 }, { title: "Your view", width: 11 }, { title: "Your answer", width: 40 },
        { title: "Comment", width: 40 }, { title: "Link", width: 30 }, { title: "Document", width: 25 }, { title: "Page or article", width: 12 },
        { title: "File for this question", width: 25 }, { title: "Question ID", width: 20 }], rows },
      { name: "About", columns: [{ title: "About this feedback", width: 24 }, { title: "", width: 90 }], rows: about }]);
    const data = { v: 2, version: own || "MAIN", country: iso, countryName: countryName(), year, submitted: new Date().toISOString(),
      lang: document.documentElement.dataset.lang || "en", person, general: draft.general, docs: draft.docs,
      questions: Object.fromEntries(Object.entries(J).map(([s, list]) => [s, list.map(({ q, a, d, run }) => ({ id: q.id, n: q.n, ...d,
        prefilled: { state: a.st, answer: a.a, score: a.s, run } }))])) };
    const docs = [
      ...files.docs.map(x => ({ name: safeName(`${x.id} - ${x.file.name}`), file: x.file })),
      ...Object.entries(files.q).map(([id, f]) => { const q = (meta.structure.HRM.byId.get(id) || meta.structure.PFM.byId.get(id)); return { name: safeName(`Question ${q ? q.n : id} - ${f.name}`), file: f }; })
    ];
    return { base, book, data, docs };
  }

  // one file to save: the Excel file alone, or a .zip with the Excel file and the documents
  async function packageFile(b) {
    if (!b.docs.length) return { blob: b.book, name: b.base + ".xlsx" };
    const parts = [{ name: b.base + ".xlsx", data: new Uint8Array(await b.book.arrayBuffer()) }];
    for (const d of b.docs) parts.push({ name: "documents/" + d.name, data: new Uint8Array(await d.file.arrayBuffer()) });
    return { blob: zip(parts), name: b.base + ".zip" };
  }

  async function download(quiet) {
    if (!quiet && !ready()) return null;
    const f = await packageFile(await build());
    saveFile(f.blob, f.name);
    if (!quiet) $("fb-status").textContent = tx("Saved as {f} (in your Downloads folder). Your draft is still kept on this device.", "Enregistré sous {f} (dans votre dossier Téléchargements). Votre brouillon reste gardé sur cet appareil.", { f: f.name });
    return f;
  }
  $("fb-download").addEventListener("click", () => download().catch(e => { $("fb-status").textContent = String(e.message || e); }));

  // the email button is a mailto: link, so that the click itself opens the email program (browsers refuse to open
  // it from a script after a delay); the click also saves the file to attach
  if (mailTo) $("fb-mail").addEventListener("click", e => {
    if (!ready()) { e.preventDefault(); return; }
    const name = `PIC_feedback_${plainName(countryName())}_${stamp()}.${files.docs.length || Object.keys(files.q).length ? "zip" : "xlsx"}`;
    const subject = `PIC feedback - ${countryName()}`;
    const body = `Dear PIC team,\n\nPlease find attached my feedback on the pre-filled PIC answers for ${countryName()} (file ${name}).\n\n` +
      [person.name, person.role].filter(Boolean).join("\n");
    e.currentTarget.href = `mailto:${mailTo}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    $("fb-status").textContent = tx("Saved as {f} (in your Downloads folder). A message to {m} should open in your email program: attach that file to it and send. If no message opens, write to {m} yourself and attach the file.",
      "Enregistré sous {f} (dans votre dossier Téléchargements). Un message à {m} devrait s'ouvrir dans votre messagerie : joignez-y ce fichier et envoyez-le. Si aucun message ne s'ouvre, écrivez vous-même à {m} en joignant le fichier.", { f: name, m: mailTo });
    download(true).catch(err => { $("fb-status").textContent = String(err.message || err); });
  });

  // automatic sending: one JSON message (sent as plain text, which browsers send to another site without asking it
  // first); the files inside it are base64 text. The storage answers {"ok": true}.
  let lastSent = null;
  if (endpoint) $("fb-submit").addEventListener("click", async () => {
    const status = $("fb-status");
    if (!ready()) return;
    const btn = $("fb-submit");
    btn.disabled = true; status.textContent = tx("Sending…", "Envoi…");
    try {
      const b = await build();
      const total = b.book.size + b.docs.reduce((n, d) => n + d.file.size, 0);
      if (total > MAX_SEND_MB * 1048576) {
        status.textContent = tx("Your documents are too large to send this way (more than {n} MB together). Use Download my feedback and share the file another way.",
          "Vos documents sont trop volumineux pour cet envoi (plus de {n} Mo au total). Utilisez « Télécharger mes commentaires » et transmettez le fichier autrement.", { n: MAX_SEND_MB });
        return;
      }
      const id = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19) + "-" + Math.random().toString(36).slice(2, 8);
      const enc = new TextEncoder();
      const message = { v: 2, id, version: own || "MAIN", country: plainName(countryName()), code: (meta.view && meta.view.feedback_code) || "",
        submitted: new Date().toISOString(), files: [
          { name: b.base + ".xlsx", data: await base64(b.book) },
          { name: b.base + ".json", data: await base64(new Blob([enc.encode(JSON.stringify(b.data, null, 1))])) },
          ...await Promise.all(b.docs.map(async d => ({ name: d.name, data: await base64(d.file) })))
        ] };
      let r;
      try { r = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "text/plain;charset=UTF-8" }, body: JSON.stringify(message) }); }
      catch (e) { throw new Error(tx("no answer from the storage", "pas de réponse du service de stockage")); }
      if (!r.ok) throw new Error(String(r.status));
      lastSent = await packageFile(b);
      localStorage.removeItem(KEY(iso));
      openDraft(); fill(); drawQuestions();
      status.innerHTML = esc(tx("Thank you. Your feedback has been received (reference {id}).", "Merci. Vos commentaires ont bien été reçus (référence {id}).", { id })) +
        ` <button type="button" class="btn-quiet" id="fb-copy">${tx("Download a copy", "Télécharger une copie")}</button>`;
      $("fb-copy").addEventListener("click", () => saveFile(lastSent.blob, lastSent.name));
    } catch (e) {
      status.textContent = tx("Sending did not work ({e}). Your feedback is still kept on this device. Try again later, or use Download my feedback.",
        "L'envoi n'a pas fonctionné ({e}). Vos commentaires restent gardés sur cet appareil. Réessayez plus tard, ou utilisez « Télécharger mes commentaires ».", { e: e.message });
    } finally { btn.disabled = false; }
  });

  openDraft(); fill(); drawQuestions();
} catch (err) { showError(document.querySelector(".pic-page") || document.body, err); }
