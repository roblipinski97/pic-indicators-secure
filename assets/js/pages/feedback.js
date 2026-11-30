// Feedback: country teams, officials and reviewers say, question by question, whether they agree with the
// pre-filled answer and, where they don't, give their own answer with a link or a document; they can also add general
// comments and attach supporting documents once, at the top.
// In a country's version the country is fixed by the link; elsewhere a menu chooses it, with "Overall" on top.
// What is typed is kept in this browser as a draft as it is typed (attached files are not: they are attached again)
// until it is sent. Sending needs a storage service, set in assets/feedback-config.json ("endpoint"); until one is
// set, the page keeps the draft and says that sending is not switched on yet.
import { loadMeta, loadAnswers, getJSON, params, setParams, segmented, countryMenu, flagImg, esc, t, tx, isFr,
  SECTORS, sectorLabel, answerParts, gradeChip, domainOf, showError, HERE } from "../core.js";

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
  const P = params();
  const own = meta.self;
  const ALL = { iso3: "ALL", name: tx("Overall (not about one country)", "Général (pas sur un pays en particulier)"), runs: {} };
  const choices = own ? [meta.byIso.get(own)] : [ALL, ...meta.withData];
  let iso = own || (choices.some(c => c.iso3 === P.get("c")) ? P.get("c") : "ALL");
  let sector = ["HRM", "PFM"].includes(P.get("s")) ? P.get("s") : "HRM";
  let order = "form", term = "";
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
      <div class="fb-tools"><div id="fb-order"></div><input id="fb-search" type="search" placeholder="${tx("Search the questions", "Rechercher dans les questions")}" aria-label="${tx("Search the questions", "Rechercher dans les questions")}"></div>
      <p class="fb-summary" id="fb-summary"></p>
      <div id="fb-qs"></div>
    </section>
    <div class="fb-send">
      <button id="fb-submit" type="button" class="btn-solid">${tx("Send feedback", "Envoyer les commentaires")}</button>
      <p id="fb-status" role="status"></p>
      <p class="note" id="fb-saved"></p>
    </div>`;

  // the country: fixed by the link in a country's version; a menu elsewhere
  if (own) { const c = meta.byIso.get(own); $("fb-country").innerHTML = `<div class="fb-fixed">${flagImg(c, 22)}<b>${esc(c.name)}</b></div>`; }
  else countryMenu($("fb-country"), choices, iso, v => { iso = v; setParams({ c: v === "ALL" ? null : v }); openDraft(); fill(); drawQuestions(); });
  segmented($("fb-sector"), ["HRM", "PFM"].map(s => ({ value: s, html: sectorLabel(s, { h: 18 }) })), sector, v => { sector = v; setParams({ s: v === "HRM" ? null : v }); drawQuestions(); });
  segmented($("fb-order"), [{ value: "form", label: tx("Questionnaire order", "Ordre du questionnaire") },
    { value: "gaps", label: tx("\"I don't know\" and lower scores first", "« Je ne sais pas » et scores plus bas d'abord") }], order, v => { order = v; drawQuestions(); });
  $("fb-search").addEventListener("input", e => { term = e.target.value.trim().toLowerCase(); drawQuestions(); });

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
    $("fb-qs").innerHTML = qs.length ? qs.map(q => card(q, answers._byId.get(q.id))).join("") : `<p class="muted">${tx("No question matches the search.", "Aucune question ne correspond à la recherche.")}</p>`;
    summary();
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
    const vs = Object.values(draft.q[sector]).map(d => d.v).filter(Boolean);
    const n = k => vs.filter(v => v === k).length;
    $("fb-summary").textContent = vs.length ? tx("So far: {a} agree, {d} disagree, {u} not sure.", "Pour l'instant : {a} d'accord, {d} pas d'accord, {u} pas sûr.", { a: n("agree"), d: n("disagree"), u: n("unsure") }) : "";
  }

  /* ---------------------------------------------- sending */
  $("fb-submit").addEventListener("click", async () => {
    const status = $("fb-status");
    const email = person.email.trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { status.textContent = tx("The email address does not look right.", "L'adresse électronique ne semble pas correcte."); return; }
    const missing = draft.docs.filter(d => !files.docs.some(x => x.id === d.id));
    if (missing.length) { status.textContent = tx("Attach these documents again first, or remove them: {f}", "Joignez d'abord de nouveau ces documents, ou retirez-les : {f}", { f: missing.map(d => d.name).join(", ") }); return; }
    const anything = draft.general.trim() || Object.values(draft.q).some(s => Object.keys(s).length) || draft.docs.length;
    if (!anything) { status.textContent = tx("There is nothing to send yet.", "Il n'y a encore rien à envoyer."); return; }
    if (!config.endpoint) {
      status.textContent = tx("Sending is not switched on yet. Your feedback is kept on this device; please come back to send it.",
        "L'envoi n'est pas encore activé. Vos commentaires sont gardés sur cet appareil ; revenez pour les envoyer.");
      return;
    }
    // what is sent: the draft, with the pre-filled answer each judgement refers to (answers change between runs)
    const q = {};
    for (const s of ["HRM", "PFM"]) {
      const ids = Object.keys(draft.q[s]); if (!ids.length) continue;
      const A = (await loadAnswers(iso, year, s))._byId;
      q[s] = ids.map(id => ({ id, n: meta.structure[s].byId.get(id).n, ...draft.q[s][id],
        ai: { st: A.get(id) && A.get(id).st, a: A.get(id) && A.get(id).a, s: A.get(id) && A.get(id).s, run: answers && answers.run } }));
    }
    const payload = { v: 1, country: iso, year, person, general: draft.general, docs: draft.docs, questions: q, lang: document.documentElement.dataset.lang || "en" };
    const form = new FormData();
    form.append("payload", JSON.stringify(payload));
    files.docs.forEach(d => form.append(`doc:${d.id}`, d.file, d.file.name));
    Object.entries(files.q).forEach(([id, f]) => form.append(`q:${id}`, f, f.name));
    $("fb-submit").disabled = true; status.textContent = tx("Sending…", "Envoi…");
    try {
      const r = await fetch(config.endpoint, { method: "POST", body: form, headers: meta.view && meta.view.feedback_key ? { "X-PIC-Key": meta.view.feedback_key } : {} });
      if (!r.ok) throw new Error(String(r.status));
      localStorage.removeItem(KEY(iso));
      openDraft(); fill(); drawQuestions();
      status.textContent = tx("Thank you. Your feedback has been received.", "Merci. Vos commentaires ont bien été reçus.");
    } catch (e) {
      status.textContent = tx("Sending did not work ({e}). Your feedback is still kept on this device; please try again later.", "L'envoi n'a pas fonctionné ({e}). Vos commentaires restent gardés sur cet appareil ; réessayez plus tard.", { e: e.message });
    } finally { $("fb-submit").disabled = false; }
  });

  openDraft(); fill(); drawQuestions();
} catch (err) { showError(document.querySelector(".pic-page") || document.body, err); }
