// Guided tour of the page: the "Tour" button in the menu opens a small window that goes through the page step by
// step, outlining the part it describes and saying what it is for and how to use it. Move with the arrows (or the
// left and right arrow keys), close with x or Esc; it can be opened again at any time. Each page has its own steps,
// and a country's protected version has its own wording: there the other pilot countries are anonymous ("Country 1",
// "Country 2", grey markers), which the tour explains.
// A step: { sel: the element to outline (none: the window stands in the middle of the page), title, text (English,
// French and Spanish; {c} is the country of the version), before: what to do first (open a tab or a section) }.
// A step whose element is not on the page (hidden, or not in this version) is skipped.
import { loadMeta } from "./core.js?v=5edd673058";
import { t, lang } from "./i18n.js?v=5edd673058";

const T = (en, fr, es) => ({ en, fr, es });
// the text in the reader's language, with the country's name ("Philippines'" rather than "Philippines's")
const say = (o, ctx) => {
  const v = typeof o === "function" ? o(ctx) : o, c = ctx.cname || "";
  return String(v[lang()] || v.en).replace(/\{c\}'s/g, /s$/.test(c) ? c + "'" : c + "'s").replace(/\{c\}/g, c);
};
const $1 = s => document.querySelector(s);
const shown = el => !!el && el.getClientRects().length > 0 && el.getBoundingClientRect().height > 2;
const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------------------------------------------------------------------------------------------- the steps, page by page */

const NAV = { sel: ".navbar .navbar-nav", title: T("The pages", "Les pages", "Las páginas"),
  text: ctx => ctx.self
    ? T("Home is this overview. Country profiles shows {c}'s answers in full; Compare countries shows {c} next to the other pilot countries, which are anonymous here; Libraries lists the documents and web pages gathered for {c}; Ask the data answers questions typed in plain words; Feedback is where you tell us what is right or wrong.",
        "Accueil est cette vue d'ensemble. Profils de pays montre toutes les réponses du pays ({c}) ; Comparer les pays le place à côté des autres pays pilotes, anonymes ici ; Bibliothèques liste les documents et pages web réunis pour le pays ; Interroger les données répond aux questions posées avec vos mots ; Commentaires sert à nous dire ce qui est juste ou faux.",
        "Inicio es esta vista general. Perfiles de país muestra todas las respuestas de {c}; Comparar países muestra a {c} junto a los demás países piloto, que aquí son anónimos; Bibliotecas lista los documentos y páginas web reunidos para {c}; Consultar los datos responde preguntas escritas con sus propias palabras; Comentarios es donde nos dice qué es correcto o no.")
    : T("Home is this overview. Country profiles shows one country's answers in full; Compare countries puts all countries side by side; Libraries lists the documents and web pages gathered for each country; Ask the data answers questions typed in plain words; Feedback is where you tell us what is right or wrong.",
        "Accueil est cette vue d'ensemble. Profils de pays montre toutes les réponses d'un pays ; Comparer les pays place tous les pays côte à côte ; Bibliothèques liste les documents et pages web réunis pour chaque pays ; Interroger les données répond aux questions posées avec vos mots ; Commentaires sert à nous dire ce qui est juste ou faux.",
        "Inicio es esta vista general. Perfiles de país muestra todas las respuestas de un país; Comparar países pone todos los países uno al lado de otro; Bibliotecas lista los documentos y páginas web reunidos para cada país; Consultar los datos responde preguntas escritas con sus propias palabras; Comentarios es donde nos dice qué es correcto o no.") };
const LOOK = { sel: ".look .theme-switch, .look", title: T("Display", "Affichage", "Visualización"),
  text: T("A light or dark background, the colours of the answers (the best answer is always at the blue, green, teal or olive end) and the language: English, French or Spanish. Your choice stays as you move between pages.",
    "Un fond clair ou sombre, les couleurs des réponses (la meilleure réponse est toujours du côté bleu, vert, sarcelle ou olive) et la langue : anglais, français ou espagnol. Votre choix est conservé d'une page à l'autre.",
    "Fondo claro u oscuro, los colores de las respuestas (la mejor respuesta está siempre en el extremo azul, verde, turquesa u oliva) y el idioma: inglés, francés o español. Su elección se mantiene al cambiar de página.") };
const END = { sel: ".tour-btn", title: T("This tour", "Cette visite", "Este recorrido"),
  text: T("Open it again at any time with this button. Each page has its own tour.",
    "Rouvrez-la à tout moment avec ce bouton. Chaque page a sa propre visite.",
    "Vuelva a abrirlo cuando quiera con este botón. Cada página tiene su propio recorrido.") };
const MOVE = T(" Move with the arrows below, or the ← and → keys; close with × or Esc.",
  " Avancez avec les flèches ci-dessous, ou les touches ← et → ; fermez avec × ou Échap.",
  " Avance con las flechas de abajo, o las teclas ← y →; cierre con × o Esc.");
const join = (a, b) => T(a.en + b.en, a.fr + b.fr, a.es + b.es);

// the questionnaire chosen on the page, and the section and subsection of its first question asked item by item
const sectorOnPage = () => ($1('#sector button[aria-pressed="true"]') || {}).dataset?.v || "HRM";
function firstStacked(ctx) {
  const st = ctx.meta && ctx.meta.structure[sectorOnPage()];
  const q = st && st.questions.find(x => x.item);
  return q ? { sec: q.sec, sub: q.sub } : null;
}
// a question asked item by item, outlined with its items
const withItems = (isItem, max = 99) => el => {
  const out = [el];
  for (let n = el.nextElementSibling; n && isItem(n) && out.length <= max; n = n.nextElementSibling) out.push(n);
  return out;
};
// compare: show a tab (and remember the one the reader was on, to go back to it at the end)
const tab = v => () => { const b = $1(`#tabs button[data-v="${v}"]`); if (b && b.getAttribute("aria-selected") !== "true") b.click(); };
// compare: open the section and subsection of the first question asked item by item
function openStackedGrid(ctx) {
  tab("grid")();
  const f = firstStacked(ctx);
  if (!f) return;
  const row = k => $1(`#grid tr[data-k="${k}"]`);
  let r = row("s:" + f.sec);
  if (r && !r.classList.contains("is-open")) r.querySelector("td").click();
  r = row("u:" + f.sub);
  if (r && !r.classList.contains("is-open")) r.querySelector("td").click();
}
// country profile: the same in the list of questions
function openStackedList(ctx) {
  const f = firstStacked(ctx);
  if (!f) return;
  const s = $1(`#qtable details[data-k="s:${f.sec}"]`), u = $1(`#qtable details[data-k="u:${f.sub}"]`);
  if (s && !s.open) s.open = true;
  if (u && !u.open) u.open = true;
}

const STEPS = {
  home: ctx => [
    { title: T("Welcome", "Bienvenue", "Bienvenido"),
      text: ctx.self
        ? join(T("This is the version of the dashboard prepared for {c}. It shows {c}'s answers in full. The other pilot countries appear only as \"Country 1\", \"Country 2\" and so on, with grey markers and their overall and area scores, so that you can see where {c} stands without seeing who the others are. This tour shows what each part of the page is for.",
          "Cette version du tableau de bord porte sur un seul pays : {c}. Elle montre toutes ses réponses. Les autres pays pilotes n'apparaissent que comme « Pays 1 », « Pays 2 », etc., avec des marqueurs gris et leurs scores d'ensemble et par domaine : vous voyez où il se situe sans savoir qui sont les autres. Cette visite montre à quoi sert chaque partie de la page.",
          "Esta es la versión del tablero preparada para {c}. Muestra todas las respuestas de {c}. Los demás países piloto aparecen solo como «País 1», «País 2», etc., con marcadores grises y sus puntajes generales y por área, para que vea dónde se sitúa {c} sin saber quiénes son los demás. Este recorrido muestra para qué sirve cada parte de la página."), MOVE)
        : join(T("This tour shows what each part of the page is for and how to use it.", "Cette visite montre à quoi sert chaque partie de la page et comment l'utiliser.",
          "Este recorrido muestra para qué sirve cada parte de la página y cómo usarla."), MOVE) },
    NAV, LOOK,
    { sel: "#hero-stats", title: T("Key figures", "Chiffres clés", "Cifras clave"),
      text: T("The number of pilot countries and of questions in the two questionnaires, and what the AI pipeline costs compared with collecting the same data by hand.",
        "Le nombre de pays pilotes et de questions des deux questionnaires, et ce que coûte le pipeline d'IA par rapport à une collecte manuelle des mêmes données.",
        "El número de países piloto y de preguntas de los dos cuestionarios, y lo que cuesta el pipeline de IA frente a recopilar los mismos datos a mano.") },
    { sel: ".hero-actions .jump", title: T("Go to a country", "Aller à un pays", "Ir a un país"),
      text: ctx.self ? T("Open {c}'s profile from here.", "Ouvrez d'ici le profil du pays ({c}).", "Abra el perfil de {c} desde aquí.")
        : T("Choose a country here, or type its name, to open its profile.", "Choisissez ici un pays, ou tapez son nom, pour ouvrir son profil.", "Elija aquí un país, o escriba su nombre, para abrir su perfil.") },
    { sel: "#where", title: T("Pilot countries", "Pays pilotes", "Países piloto"),
      text: ctx.self
        ? T("Only {c} is marked on the map. The other pilot countries are not named in this version, so they are not shown; the text gives how many there are and in how many World Bank regions.",
          "Seul le pays de cette version ({c}) est marqué sur la carte. Les autres pays pilotes ne sont pas nommés dans cette version, ils n'y figurent donc pas ; le texte indique combien ils sont et dans combien de régions de la Banque mondiale.",
          "Solo {c} está marcado en el mapa. Los demás países piloto no se nombran en esta versión, por eso no aparecen; el texto indica cuántos son y en cuántas regiones del Banco Mundial.")
        : T("The pilot countries, on the map and by World Bank region. Point at a flag for the country's name and click it to open its profile; zoom in to see small countries.",
          "Les pays pilotes, sur la carte et par région de la Banque mondiale. Pointez un drapeau pour le nom du pays et cliquez dessus pour ouvrir son profil ; zoomez pour voir les petits pays.",
          "Los países piloto, en el mapa y por región del Banco Mundial. Señale una bandera para ver el nombre del país y haga clic para abrir su perfil; acerque el mapa para ver los países pequeños.") },
    { sel: "#questionnaires", title: T("What the questionnaires ask", "Ce que demandent les questionnaires", "Qué preguntan los cuestionarios"),
      text: T("The two questionnaires, on public employment (HRM) and on public finances (PFM), and the areas each one covers.",
        "Les deux questionnaires, sur l'emploi public (GRH) et sur les finances publiques (GFP), et les domaines que chacun couvre.",
        "Los dos cuestionarios, sobre el empleo público (GRH) y las finanzas públicas (GFP), y las áreas que cubre cada uno.") },
    { sel: "#methodology", title: T("How the answers are found", "Comment les réponses sont trouvées", "Cómo se encuentran las respuestas"),
      text: T("The AI pipeline, stage by stage: how documents are found, read, used to answer, and checked. Scroll through it, or click a stage in the figure.",
        "Le pipeline d'IA, étape par étape : comment les documents sont trouvés, lus, utilisés pour répondre, puis vérifiés. Faites défiler, ou cliquez sur une étape de la figure.",
        "El pipeline de IA, etapa por etapa: cómo se encuentran, leen y usan los documentos para responder, y cómo se verifican. Desplácese, o haga clic en una etapa de la figura.") },
    { sel: "#video", title: T("The pipeline at work", "Le pipeline à l'œuvre", "El pipeline en acción"),
      text: ctx.self ? T("A short video of the pipeline answering {c}'s questionnaire.", "Une courte vidéo du pipeline qui remplit le questionnaire du pays ({c}).", "Un breve vídeo del pipeline respondiendo el cuestionario de {c}.")
        : T("A short video of the pipeline answering a questionnaire.", "Une courte vidéo du pipeline qui remplit un questionnaire.", "Un breve vídeo del pipeline respondiendo un cuestionario.") },
    { sel: "#scores", title: T("How to read the results", "Comment lire les résultats", "Cómo leer los resultados"),
      text: T("What the scores mean, what the evidence grades A to D say, and how \"I don't know\" answers are treated: they are left out of the scores and shown separately. Worth reading before the numbers.",
        "Ce que signifient les scores, ce que disent les notes des preuves de A à D, et comment sont traitées les réponses « Je ne sais pas » : elles sont exclues des scores et montrées à part. À lire avant les chiffres.",
        "Qué significan los puntajes, qué dicen las calificaciones de la evidencia de A a D y cómo se tratan las respuestas «No sé»: quedan fuera de los puntajes y se muestran aparte. Conviene leerlo antes de ver las cifras.") },
    { sel: "#story", title: T("Gaps, law and practice", "Lacunes, droit et pratique", "Vacíos, ley y práctica"),
      text: T("A second story, told as you scroll: where the pipeline could not find an answer, and how scores on the law (de jure) compare with scores on practice (de facto).",
        "Un second récit, au fil du défilement : où le pipeline n'a pas trouvé de réponse, et comment les scores sur le droit (de jure) se comparent aux scores sur la pratique (de facto).",
        "Una segunda historia, que avanza al desplazarse: dónde el pipeline no encontró respuesta y cómo se comparan los puntajes sobre la ley (de jure) con los de la práctica (de facto).") },
    { sel: "#datasets", title: T("Other measures", "Autres mesures", "Otras medidas"),
      text: T("How PIC compares with the main datasets on public administration and public finances: where their data come from, what they cover and how often.",
        "Comment PIC se compare aux principales bases de données sur l'administration et les finances publiques : d'où viennent leurs données, ce qu'elles couvrent et à quelle fréquence.",
        "Cómo se compara PIC con las principales bases de datos sobre administración y finanzas públicas: de dónde vienen sus datos, qué cubren y con qué frecuencia.") },
    { sel: "#downloads", title: T("Downloads", "Téléchargements", "Descargas"),
      text: ctx.self
        ? T("The two questionnaires, and {c}'s answers as Excel files, with each answer's grade, quote, sources and rationale.",
          "Les deux questionnaires, et les réponses du pays ({c}) en fichiers Excel, avec la note, la citation, les sources et la justification de chaque réponse.",
          "Los dos cuestionarios y las respuestas de {c} en archivos Excel, con la calificación, la cita, las fuentes y la justificación de cada respuesta.")
        : T("The two questionnaires, each country's answers as an Excel file (with each answer's grade, quote, sources and rationale), and all countries in one CSV file.",
          "Les deux questionnaires, les réponses de chaque pays en fichier Excel (avec la note, la citation, les sources et la justification de chaque réponse), et tous les pays dans un seul fichier CSV.",
          "Los dos cuestionarios, las respuestas de cada país en un archivo Excel (con la calificación, la cita, las fuentes y la justificación de cada respuesta) y todos los países en un solo archivo CSV.") },
    END
  ],

  country: ctx => [
    { title: T("Country profiles", "Profils de pays", "Perfiles de país"),
      text: join(ctx.self
        ? T("{c}'s answers in full: its scores by area, then every question with its answer, the evidence it rests on and the rationale.",
          "Toutes les réponses du pays ({c}) : ses scores par domaine, puis chaque question avec sa réponse, les preuves sur lesquelles elle repose et la justification.",
          "Todas las respuestas de {c}: sus puntajes por área y luego cada pregunta con su respuesta, la evidencia en que se basa y la justificación.")
        : T("One country's answers in full: its scores by area, then every question with its answer, the evidence it rests on and the rationale.",
          "Toutes les réponses d'un pays : ses scores par domaine, puis chaque question avec sa réponse, les preuves sur lesquelles elle repose et la justification.",
          "Todas las respuestas de un país: sus puntajes por área y luego cada pregunta con su respuesta, la evidencia en que se basa y la justificación."), MOVE) },
    { sel: ".toolbar", title: T("Choose what to show", "Choisir ce qui est montré", "Elegir qué mostrar"),
      text: ctx.self
        ? T("This version shows {c} only. Choose the year of the run and the questionnaire: public employment (HRM) or public finances (PFM).",
          "Cette version ne montre qu'un pays : {c}. Choisissez l'année de collecte et le questionnaire : emploi public (GRH) ou finances publiques (GFP).",
          "Esta versión muestra solo a {c}. Elija el año de la ejecución y el cuestionario: empleo público (GRH) o finanzas públicas (GFP).")
        : T("Pick a World Bank region and a country (you can type its name), the year of the run, and the questionnaire: public employment (HRM) or public finances (PFM).",
          "Choisissez une région de la Banque mondiale et un pays (vous pouvez taper son nom), l'année de collecte, et le questionnaire : emploi public (GRH) ou finances publiques (GFP).",
          "Elija una región del Banco Mundial y un país (puede escribir su nombre), el año de la ejecución y el cuestionario: empleo público (GRH) o finanzas públicas (GFP).") },
    { sel: ".profile-head", title: T("At a glance", "En bref", "De un vistazo"),
      text: ctx.self
        ? T("How many questions were answered, answered \"I don't know\", or not asked (an earlier answer made them unnecessary). \"Compare with other countries\" shows {c} next to the anonymous countries; the other button saves the chart as an image.",
          "Combien de questions ont reçu une réponse, la réponse « Je ne sais pas », ou n'ont pas été posées (une réponse précédente les rendait inutiles). « Comparer avec d'autres pays » le montre à côté des pays anonymes ; l'autre bouton enregistre le graphique en image.",
          "Cuántas preguntas se respondieron, se respondieron «No sé» o no se hicieron (una respuesta anterior las hacía innecesarias). «Comparar con otros países» muestra a {c} junto a los países anónimos; el otro botón guarda el gráfico como imagen.")
        : T("How many questions were answered, answered \"I don't know\", or not asked (an earlier answer made them unnecessary). \"Compare with other countries\" opens the comparison with this country highlighted; the other button saves the chart as an image.",
          "Combien de questions ont reçu une réponse, la réponse « Je ne sais pas », ou n'ont pas été posées (une réponse précédente les rendait inutiles). « Comparer avec d'autres pays » ouvre la comparaison avec ce pays mis en évidence ; l'autre bouton enregistre le graphique en image.",
          "Cuántas preguntas se respondieron, se respondieron «No sé» o no se hicieron (una respuesta anterior las hacía innecesarias). «Comparar con otros países» abre la comparación con este país resaltado; el otro botón guarda el gráfico como imagen.") },
    { sel: "#radar", title: T("Score by area", "Score par domaine", "Puntaje por área"),
      text: T("The score in each area, from 0 at the centre to 100% at the edge. The buttons above switch to the scores on the law (de jure) and on practice (de facto), and to bars or pies.",
        "Le score de chaque domaine, de 0 au centre à 100 % au bord. Les boutons au-dessus passent aux scores sur le droit (de jure) et sur la pratique (de facto), et à des barres ou des secteurs.",
        "El puntaje de cada área, de 0 en el centro a 100 % en el borde. Los botones de arriba cambian a los puntajes sobre la ley (de jure) y sobre la práctica (de facto), y a barras o sectores.") },
    { sel: "#areas", title: T("The figures", "Les chiffres", "Las cifras"),
      text: T("The same scores as numbers, with the de jure and de facto scores and the share of \"I don't know\". \"I don't know\" answers are left out of the score, so a high share means a score resting on fewer questions.",
        "Les mêmes scores en chiffres, avec les scores de jure et de facto et la part de « Je ne sais pas ». Les réponses « Je ne sais pas » sont exclues du score : une part élevée signifie un score qui repose sur moins de questions.",
        "Los mismos puntajes en cifras, con los puntajes de jure y de facto y la proporción de «No sé». Las respuestas «No sé» quedan fuera del puntaje, así que una proporción alta significa un puntaje basado en menos preguntas.") },
    { sel: ".q-bar", title: T("Filter and search", "Filtrer et chercher", "Filtrar y buscar"),
      text: T("The colours run from the worst to the best answer. Tick a box to leave out the questions answered \"I don't know\", not scored or not asked, or the de jure or de facto ones; or search the questions and answers.",
        "Les couleurs vont de la moins bonne à la meilleure réponse. Cochez une case pour retirer les questions « Je ne sais pas », non notées ou non posées, ou celles de jure ou de facto ; ou cherchez dans les questions et les réponses.",
        "Los colores van de la peor a la mejor respuesta. Marque una casilla para quitar las preguntas «No sé», sin puntaje o no hechas, o las de jure o de facto; o busque en las preguntas y respuestas.") },
    { sel: "#qtable details.sec > summary", title: T("Sections", "Sections", "Secciones"),
      text: T("The questions, by section and subsection: click a heading to open or close it, or use Open all and Close all. The counts on the right say how the questions were answered.",
        "Les questions, par section et sous-section : cliquez sur un titre pour l'ouvrir ou le fermer, ou utilisez Tout ouvrir et Tout fermer. Les nombres à droite disent comment les questions ont été remplies.",
        "Las preguntas, por sección y subsección: haga clic en un título para abrirlo o cerrarlo, o use Abrir todo y Cerrar todo. Las cifras de la derecha dicen cómo se respondieron las preguntas.") },
    { sel: "#qtable .stem", before: openStackedList, group: withItems(n => n.classList.contains("qrow") && !!n.querySelector(".c-q.item"), 2), title: T("Questions asked item by item", "Questions posées point par point", "Preguntas hechas punto por punto"),
      text: T("A question asked item by item shows its prompt once; the rows below it, each starting with \"…\", are its items.",
        "Une question posée point par point montre son énoncé une fois ; les lignes en dessous, qui commencent par « … », en sont les points.",
        "Una pregunta hecha punto por punto muestra su enunciado una vez; las filas de abajo, que empiezan con «…», son sus puntos.") },
    { sel: "#qtable .stem + .qrow, #qtable .qrow", title: T("One answer", "Une réponse", "Una respuesta"),
      text: T("Each row: the answer and its dot, the evidence grade (A strongest, D no answer), whether the quote was found word for word in its source, the source and the rationale. Click the row, or \"See more\", for the quoted passage, the options and their scores, and the routing.",
        "Chaque ligne : la réponse et son point, la note des preuves (A la plus solide, D pas de réponse), si la citation a été trouvée mot pour mot dans sa source, la source et la justification. Cliquez sur la ligne, ou « Voir plus », pour le passage cité, les options et leurs scores, et le filtrage.",
        "Cada fila: la respuesta y su punto, la calificación de la evidencia (A la más sólida, D sin respuesta), si la cita se encontró palabra por palabra en su fuente, la fuente y la justificación. Haga clic en la fila, o en «Ver más», para el pasaje citado, las opciones y sus puntajes, y el filtro de preguntas.") },
    END
  ],

  compare: ctx => ctx.self ? [
    { title: T("Compare countries", "Comparer les pays", "Comparar países"),
      text: join(T("{c} next to the other pilot countries. In this version the others are anonymous: they appear as \"Country 1\", \"Country 2\" and so on, with grey markers, and only their overall and area scores are shown, not their answers. That is why there is no question-by-question view here.",
        "Le pays de cette version ({c}) à côté des autres pays pilotes. Dans cette version, les autres sont anonymes : ils apparaissent comme « Pays 1 », « Pays 2 », etc., avec des marqueurs gris, et seuls leurs scores d'ensemble et par domaine sont montrés, pas leurs réponses. C'est pourquoi il n'y a pas de vue question par question ici.",
        "{c} junto a los demás países piloto. En esta versión los demás son anónimos: aparecen como «País 1», «País 2», etc., con marcadores grises, y solo se muestran sus puntajes generales y por área, no sus respuestas. Por eso aquí no hay vista pregunta por pregunta."), MOVE) },
    { sel: ".toolbar", title: T("Choose what to show", "Choisir ce qui est montré", "Elegir qué mostrar"),
      text: T("The year of the run, the questionnaire (HRM or PFM), and the order of the countries: by name, by score, or by the share of questions answered.",
        "L'année de collecte, le questionnaire (GRH ou GFP), et l'ordre des pays : par nom, par score, ou par part des questions remplies.",
        "El año de la ejecución, el cuestionario (GRH o GFP) y el orden de los países: por nombre, por puntaje o por proporción de preguntas respondidas.") },
    { sel: "#tabs", title: T("Three views", "Trois vues", "Tres vistas"),
      text: T("The spread of the scores in each area, the law against practice, and where the answer is \"I don't know\". The next steps open each one.",
        "La répartition des scores dans chaque domaine, le droit face à la pratique, et les réponses « Je ne sais pas ». Les étapes suivantes ouvrent chacune.",
        "La distribución de los puntajes en cada área, la ley frente a la práctica y dónde la respuesta es «No sé». Los pasos siguientes abren cada una.") },
    { sel: "#dist", before: tab("dist"), title: T("Distribution of scores", "Distribution des scores", "Distribución de los puntajes"),
      text: T("One row per area. {c}'s flag shows where it stands; the grey circles are the other countries, anonymous. Point at a marker for its score.",
        "Une ligne par domaine. Le drapeau du pays ({c}) montre sa position ; les cercles gris sont les autres pays, anonymes. Pointez un marqueur pour son score.",
        "Una fila por área. La bandera de {c} muestra dónde se sitúa; los círculos grises son los demás países, anónimos. Señale un marcador para ver su puntaje.") },
    { sel: "#lpchart", before: tab("lp"), title: T("De jure against de facto", "De jure face à de facto", "De jure frente a de facto"),
      text: T("Each marker is a country: its score on the questions about the law (across) against its score on the questions about practice (up), first for all areas, then area by area. Below the diagonal, practice lags behind the law.",
        "Chaque marqueur est un pays : son score sur les questions de droit (en abscisse) face à son score sur les questions de pratique (en ordonnée), d'abord pour l'ensemble, puis domaine par domaine. Sous la diagonale, la pratique est en retard sur le droit.",
        "Cada marcador es un país: su puntaje en las preguntas sobre la ley (horizontal) frente a su puntaje en las preguntas sobre la práctica (vertical), primero para todas las áreas y luego área por área. Bajo la diagonal, la práctica va por detrás de la ley.") },
    { sel: "#missing", before: tab("missing"), title: T("\"I don't know\" answers", "Réponses « Je ne sais pas »", "Respuestas «No sé»"),
      text: T("The share of each area's points on questions answered \"I don't know\": where no evidence was found. These questions are left out of the scores, so a high share means a score that rests on fewer questions.",
        "La part des points de chaque domaine sur des questions « Je ne sais pas » : là où aucune preuve n'a été trouvée. Ces questions sont exclues des scores : une part élevée signifie un score qui repose sur moins de questions.",
        "La proporción de los puntos de cada área en preguntas respondidas «No sé»: donde no se encontró evidencia. Estas preguntas quedan fuera de los puntajes, así que una proporción alta significa un puntaje basado en menos preguntas.") },
    { sel: ".anon-btn", title: T("Anonymize, for screenshots", "Anonymiser, pour les captures d'écran", "Anonimizar, para capturas de pantalla"),
      text: T("Press Anonymize before taking screenshots: in this page's table and charts every country becomes a light grey dot named \"Country 1\", \"Country 2\" and so on. Press it again to bring the flags and names back. The map, the country profiles and the downloads are not affected.",
        "Appuyez sur Anonymiser avant de faire des captures d'écran : dans le tableau et les graphiques de cette page, chaque pays devient un point gris clair nommé « Pays 1 », « Pays 2 », etc. Appuyez de nouveau pour retrouver les drapeaux et les noms. La carte, les profils de pays et les téléchargements ne changent pas.",
        "Pulse Anonimizar antes de hacer capturas de pantalla: en la tabla y los gráficos de esta página cada país se convierte en un punto gris claro llamado «País 1», «País 2», etc. Púlselo de nuevo para recuperar las banderas y los nombres. El mapa, los perfiles de país y las descargas no cambian.") },
    END
  ] : [
    { title: T("Compare countries", "Comparer les pays", "Comparar países"),
      text: join(T("All countries side by side: every answer, question by question, the spread of the scores in each area, the law against practice, and where the answer is \"I don't know\".",
        "Tous les pays côte à côte : chaque réponse, question par question, la répartition des scores dans chaque domaine, le droit face à la pratique, et les réponses « Je ne sais pas ».",
        "Todos los países uno al lado de otro: cada respuesta, pregunta por pregunta, la distribución de los puntajes en cada área, la ley frente a la práctica y dónde la respuesta es «No sé»."), MOVE) },
    { sel: ".toolbar", title: T("Choose what to show", "Choisir ce qui est montré", "Elegir qué mostrar"),
      text: T("The year of the run, the questionnaire (HRM or PFM), a World Bank region, and the order of the countries: by name, by score, or by the share of questions answered.",
        "L'année de collecte, le questionnaire (GRH ou GFP), une région de la Banque mondiale, et l'ordre des pays : par nom, par score, ou par part des questions remplies.",
        "El año de la ejecución, el cuestionario (GRH o GFP), una región del Banco Mundial y el orden de los países: por nombre, por puntaje o por proporción de preguntas respondidas.") },
    { sel: "#tabs", title: T("Four views", "Quatre vues", "Cuatro vistas"),
      text: T("Question by question (the table below); the distribution of scores in each area; de jure against de facto (the law against practice, country by country); and where the answer is \"I don't know\".",
        "Question par question (le tableau ci-dessous) ; la distribution des scores dans chaque domaine ; de jure face à de facto (le droit face à la pratique, pays par pays) ; et les réponses « Je ne sais pas ».",
        "Pregunta por pregunta (la tabla de abajo); la distribución de los puntajes en cada área; de jure frente a de facto (la ley frente a la práctica, país por país); y dónde la respuesta es «No sé».") },
    { sel: "#grid-mode-bar", before: tab("grid"), title: T("Scored or unscored", "Avec ou sans scores", "Con o sin puntajes"),
      text: T("Scored shows each answer as a dot coloured by its score, with averages for sections and areas. Unscored shows the answer itself, in the questionnaire's words, on a tile, with no score or average anywhere: tiles with the same answer share a light tint that means nothing about better or worse, and pointing at a tile outlines the countries with the same answer.",
        "Avec scores montre chaque réponse par un point coloré selon son score, avec des moyennes par section et par domaine. Sans scores montre la réponse elle-même, dans les mots du questionnaire, sur une tuile, sans aucun score ni moyenne : les tuiles portant la même réponse partagent une teinte légère qui ne dit rien de meilleur ou de moins bon, et pointer une tuile entoure les pays ayant la même réponse.",
        "Con puntajes muestra cada respuesta como un punto coloreado según su puntaje, con promedios por sección y área. Sin puntajes muestra la respuesta misma, con las palabras del cuestionario, en un mosaico, sin puntaje ni promedio: los mosaicos con la misma respuesta comparten un tono claro que no indica mejor ni peor, y al señalar un mosaico se resaltan los países con la misma respuesta.") },
    { sel: "#grid-legend", before: tab("grid"), title: T("Reading the dots", "Lire les points", "Cómo leer los puntos"),
      text: T("The colours run from the worst to the best answer. Grey: \"I don't know\". Hollow: answered but not scored (the scoring rules give it no points, or the questionnaire would not ask it after an earlier answer). Dash: not asked. Larger dots on section rows are averages.",
        "Les couleurs vont de la moins bonne à la meilleure réponse. Gris : « Je ne sais pas ». Creux : réponse non notée (les règles de notation ne lui donnent pas de points, ou le questionnaire ne poserait pas la question après une réponse précédente). Tiret : non posée. Les points plus grands des lignes de section sont des moyennes.",
        "Los colores van de la peor a la mejor respuesta. Gris: «No sé». Hueco: respondida pero sin puntaje (las reglas de puntuación no le dan puntos, o el cuestionario no la haría tras una respuesta anterior). Guion: no se hizo. Los puntos más grandes de las filas de sección son promedios.") },
    { sel: "#grid thead", title: T("Countries and their scores", "Les pays et leurs scores", "Los países y sus puntajes"),
      text: T("One column per country. The top row gives each country's score across all areas; click a flag or that score to open the country's profile.",
        "Une colonne par pays. La première ligne donne le score de chaque pays sur l'ensemble des domaines ; cliquez sur un drapeau ou sur ce score pour ouvrir le profil du pays.",
        "Una columna por país. La primera fila da el puntaje de cada país en todas las áreas; haga clic en una bandera o en ese puntaje para abrir el perfil del país.") },
    { sel: "#grid tr.g-sec", title: T("Sections", "Sections", "Secciones"),
      text: T("Click a section, then a subsection, to open its questions; their dots are average scores. Open all and Close all, above the table, do it for every section at once.",
        "Cliquez sur une section, puis une sous-section, pour ouvrir ses questions ; leurs points sont des scores moyens. Tout ouvrir et Tout fermer, au-dessus du tableau, le font pour toutes les sections.",
        "Haga clic en una sección y luego en una subsección para abrir sus preguntas; sus puntos son puntajes promedio. Abrir todo y Cerrar todo, encima de la tabla, lo hacen para todas las secciones a la vez.") },
    { sel: "#grid tr.g-stem", before: openStackedGrid, group: withItems(n => n.classList.contains("g-item")), title: T("Questions asked item by item", "Questions posées point par point", "Preguntas hechas punto por punto"),
      text: T("A question asked item by item has its prompt on a row of its own, with no dots; the rows below it, each starting with \"…\", are its items.",
        "Une question posée point par point a son énoncé sur une ligne à part, sans points ; les lignes en dessous, qui commencent par « … », en sont les points.",
        "Una pregunta hecha punto por punto tiene su enunciado en una fila propia, sin puntos; las filas de abajo, que empiezan con «…», son sus puntos.") },
    { sel: "#grid tr.g-stem + tr.g-q, #grid tr.g-q", title: T("One dot, one answer", "Un point, une réponse", "Un punto, una respuesta"),
      text: T("Point at a dot for the country's answer, its evidence grade, the quoted passage, the source and the rationale (or, for a hollow dot, why it is not scored). Click the dot to keep the box open and use its links.",
        "Pointez un point pour la réponse du pays, la note des preuves, le passage cité, la source et la justification (ou, pour un point creux, pourquoi il n'est pas noté). Cliquez sur le point pour garder la fenêtre ouverte et utiliser ses liens.",
        "Señale un punto para ver la respuesta del país, la calificación de la evidencia, el pasaje citado, la fuente y la justificación (o, para un punto hueco, por qué no tiene puntaje). Haga clic en el punto para mantener el recuadro abierto y usar sus enlaces.") },
    { sel: ".anon-btn", title: T("Anonymize, for screenshots", "Anonymiser, pour les captures d'écran", "Anonimizar, para capturas de pantalla"),
      text: T("Press Anonymize before taking screenshots: in this page's table and charts every country becomes a light grey dot named \"Country 1\", \"Country 2\" and so on. Press it again to bring the flags and names back. The map, the country profiles and the downloads are not affected.",
        "Appuyez sur Anonymiser avant de faire des captures d'écran : dans le tableau et les graphiques de cette page, chaque pays devient un point gris clair nommé « Pays 1 », « Pays 2 », etc. Appuyez de nouveau pour retrouver les drapeaux et les noms. La carte, les profils de pays et les téléchargements ne changent pas.",
        "Pulse Anonimizar antes de hacer capturas de pantalla: en la tabla y los gráficos de esta página cada país se convierte en un punto gris claro llamado «País 1», «País 2», etc. Púlselo de nuevo para recuperar las banderas y los nombres. El mapa, los perfiles de país y las descargas no cambian.") },
    END
  ],

  library: ctx => [
    { title: T("Libraries", "Bibliothèques", "Bibliotecas"),
      text: join(T("Every document and web page gathered or read for a country, whether an answer cites it or not, and the documents added by hand.",
        "Tous les documents et pages web réunis ou lus pour un pays, qu'une réponse les cite ou non, et les documents ajoutés à la main.",
        "Todos los documentos y páginas web reunidos o leídos para un país, los cite o no una respuesta, y los documentos añadidos a mano."), MOVE) },
    { sel: ".toolbar", title: T("Choose a library", "Choisir une bibliothèque", "Elegir una biblioteca"),
      text: ctx.self ? T("The questionnaire: public employment, public finances, or both.", "Le questionnaire : emploi public, finances publiques, ou les deux.", "El cuestionario: empleo público, finanzas públicas o ambos.")
        : T("A World Bank region, a country (or all countries at once), and the questionnaire: public employment, public finances, or both.",
          "Une région de la Banque mondiale, un pays (ou tous les pays à la fois), et le questionnaire : emploi public, finances publiques, ou les deux.",
          "Una región del Banco Mundial, un país (o todos a la vez) y el cuestionario: empleo público, finanzas públicas o ambos.") },
    { sel: "#lib-about", title: T("What the table shows", "Ce que montre le tableau", "Qué muestra la tabla"),
      text: T("What each column means, and a word of caution: the links lead to other websites, and some download files straight away.",
        "Ce que veut dire chaque colonne, et une mise en garde : les liens mènent à d'autres sites, et certains téléchargent directement des fichiers.",
        "Qué significa cada columna, y una advertencia: los enlaces llevan a otros sitios, y algunos descargan archivos de inmediato.") },
    { sel: ".lib-bar", title: T("Search, columns, download", "Rechercher, colonnes, télécharger", "Buscar, columnas, descargar"),
      text: T("Search titles, sources and websites; show or hide columns; clear every filter; and download the rows shown as a CSV file.",
        "Cherchez dans les titres, sources et sites ; affichez ou masquez des colonnes ; effacez tous les filtres ; et téléchargez les lignes affichées dans un fichier CSV.",
        "Busque en títulos, fuentes y sitios; muestre u oculte columnas; borre todos los filtros; y descargue las filas mostradas en un archivo CSV.") },
    { sel: "#lib thead", title: T("Sort and filter", "Trier et filtrer", "Ordenar y filtrar"),
      text: T("Click a heading to sort by it. Under each heading, a filter: tick boxes for types, origins and what a link opens; a text box for names; steps for the counts.",
        "Cliquez un en-tête pour trier. Sous chaque en-tête, un filtre : des cases à cocher pour les types, origines et ce qu'ouvre un lien ; une zone de texte pour les noms ; des paliers pour les nombres.",
        "Haga clic en un encabezado para ordenar. Bajo cada encabezado, un filtro: casillas para tipos, orígenes y lo que abre un enlace; un cuadro de texto para los nombres; tramos para los recuentos.") },
    END
  ],

  ask: ctx => [
    { title: T("Ask the data", "Interroger les données", "Consultar los datos"),
      text: join(T("Type a question in plain words and get the answer straight from the data, with a chart and a link to the full view.",
        "Posez une question avec vos mots et obtenez la réponse directement à partir des données, avec un graphique et un lien vers la vue complète.",
        "Escriba una pregunta con sus palabras y obtenga la respuesta directamente de los datos, con un gráfico y un enlace a la vista completa."), MOVE) },
    { sel: "#chips", title: T("Examples", "Exemples", "Ejemplos"),
      text: T("Click an example to see the kind of question it can answer.", "Cliquez sur un exemple pour voir le genre de questions auxquelles il sait répondre.", "Haga clic en un ejemplo para ver qué tipo de preguntas puede responder.") },
    { sel: ".ask-form", title: T("Your question", "Votre question", "Su pregunta"),
      text: ctx.self
        ? T("Ask about an area (such as recruitment or budget execution), de jure or de facto scores, \"I don't know\" answers, evidence grades, or a single question. Answers to single questions are given for {c} only. It works from the words you use and doesn't make up numbers.",
          "Interrogez sur un domaine (comme le recrutement ou l'exécution du budget), les scores de jure ou de facto, les réponses « Je ne sais pas », les notes des preuves, ou une question précise. Les réponses aux questions précises ne sont données que pour le pays de cette version ({c}). L'outil part des mots que vous employez et n'invente aucun chiffre.",
          "Pregunte por un área (como el reclutamiento o la ejecución presupuestaria), los puntajes de jure o de facto, las respuestas «No sé», las calificaciones de la evidencia o una pregunta concreta. Las respuestas a preguntas concretas se dan solo para {c}. La herramienta parte de las palabras que usa y no inventa cifras.")
        : T("Ask about a country, an area (such as recruitment or budget execution), de jure or de facto scores, \"I don't know\" answers, evidence grades, or a single question. It works from the words you use and doesn't make up numbers.",
          "Interrogez sur un pays, un domaine (comme le recrutement ou l'exécution du budget), les scores de jure ou de facto, les réponses « Je ne sais pas », les notes des preuves, ou une question précise. L'outil part des mots que vous employez et n'invente aucun chiffre.",
          "Pregunte por un país, un área (como el reclutamiento o la ejecución presupuestaria), los puntajes de jure o de facto, las respuestas «No sé», las calificaciones de la evidencia o una pregunta concreta. La herramienta parte de las palabras que usa y no inventa cifras.") },
    { sel: "#log", title: T("The answers", "Les réponses", "Las respuestas"),
      text: T("Answers appear here, the newest at the bottom, each with a chart and a link to the page that shows it in full.",
        "Les réponses apparaissent ici, la plus récente en bas, chacune avec un graphique et un lien vers la page qui la montre en entier.",
        "Las respuestas aparecen aquí, la más reciente abajo, cada una con un gráfico y un enlace a la página que la muestra completa.") },
    END
  ],

  feedback: ctx => [
    { title: T("Feedback", "Commentaires", "Comentarios"),
      text: join(T("Tell us where the pre-filled answers are right or wrong, and point us to the documents that show it. Only the PIC team sees what you send.",
        "Dites-nous où les réponses préremplies sont justes ou fausses, et indiquez-nous les documents qui le montrent. Seule l'équipe PIC voit ce que vous envoyez.",
        "Indíquenos dónde las respuestas precargadas son correctas o no, y señálenos los documentos que lo muestran. Solo el equipo de PIC ve lo que envía."), MOVE) },
    { sel: ".fb-controls", title: T("Country and questionnaire", "Pays et questionnaire", "País y cuestionario"),
      text: ctx.self
        ? T("This version is for {c}, so the country is set. Choose the questionnaire: public employment (HRM) or public finances (PFM).",
          "Cette version porte sur un seul pays ({c}) : il est déjà choisi. Choisissez le questionnaire : emploi public (GRH) ou finances publiques (GFP).",
          "Esta versión es la de {c}, así que el país está fijado. Elija el cuestionario: empleo público (GRH) o finanzas públicas (GFP).")
        : T("Choose the country (or \"Overall\" for comments that are not about one country) and the questionnaire. Once a country is chosen, its questions are listed one by one further down.",
          "Choisissez le pays (ou « Général » pour des commentaires qui ne portent pas sur un pays) et le questionnaire. Une fois un pays choisi, ses questions sont listées une à une plus bas.",
          "Elija el país (o «General» para comentarios que no tratan de un país) y el cuestionario. Una vez elegido un país, sus preguntas aparecen una a una más abajo.") },
    { sel: ".fb-person", title: T("About you (optional)", "Vous (facultatif)", "Sobre usted (opcional)"),
      text: T("So that we can contact you about your feedback. Seen only by the PIC team, never published.",
        "Pour que nous puissions vous contacter au sujet de vos commentaires. Vus seulement par l'équipe PIC, jamais publiés.",
        "Para que podamos contactarle sobre sus comentarios. Solo los ve el equipo de PIC; nunca se publican.") },
    { sel: "#fb-general", title: T("General feedback", "Commentaires généraux", "Comentarios generales"),
      text: T("Anything you would like us to know, in any language.", "Tout ce que vous souhaitez nous dire, dans la langue de votre choix.", "Todo lo que quiera decirnos, en cualquier idioma.") },
    { sel: ".fb-file", title: T("Supporting documents", "Documents justificatifs", "Documentos de respaldo"),
      text: T("Attach the documents that support your answers once, here. Then, at each question, say which document and which page or article supports your answer.",
        "Joignez ici, une seule fois, les documents qui appuient vos réponses. Puis, pour chaque question, indiquez quel document et quelle page ou quel article appuie votre réponse.",
        "Adjunte aquí, una sola vez, los documentos que respaldan sus respuestas. Luego, en cada pregunta, indique qué documento y qué página o artículo respalda su respuesta.") },
    { sel: "#fb-qbox", title: T("Question by question", "Question par question", "Pregunta por pregunta"),
      text: T("For each question, say whether you agree with the pre-filled answer; where you don't, give your answer and what it rests on. List the questions in the questionnaire's order or with \"I don't know\" and lower scores first, and open or close the sections. Blank questions are fine.",
        "Pour chaque question, dites si vous êtes d'accord avec la réponse préremplie ; sinon, donnez votre réponse et ce sur quoi elle repose. Rangez les questions dans l'ordre du questionnaire ou avec « Je ne sais pas » et les scores plus bas d'abord, et ouvrez ou fermez les sections. Vous pouvez laisser des questions vides.",
        "En cada pregunta, diga si está de acuerdo con la respuesta precargada; si no, dé su respuesta y en qué se basa. Ordene las preguntas según el cuestionario o con «No sé» y los puntajes más bajos primero, y abra o cierre las secciones. Puede dejar preguntas en blanco.") },
    { sel: ".fb-send", title: T("Save or send", "Enregistrer ou envoyer", "Guardar o enviar"),
      text: () => $1("#fb-submit")
        ? T("Send feedback delivers your answers and documents to the PIC team. You can also download them as an Excel file, or email that file. What you type is kept on this device as a draft, so you can come back later.",
          "« Envoyer les commentaires » transmet vos réponses et vos documents à l'équipe PIC. Vous pouvez aussi les télécharger dans un fichier Excel, ou envoyer ce fichier par courriel. Ce que vous tapez est gardé sur cet appareil comme brouillon : vous pouvez reprendre plus tard.",
          "«Enviar comentarios» entrega sus respuestas y documentos al equipo de PIC. También puede descargarlos en un archivo Excel, o enviar ese archivo por correo. Lo que escribe se guarda en este dispositivo como borrador, para que pueda volver más tarde.")
        : T("Download your feedback as an Excel file (in a .zip with your documents), or Send by email: the file is saved and a message to the PIC team opens, to attach it to. What you type is kept on this device as a draft, so you can come back later.",
          "Téléchargez vos commentaires dans un fichier Excel (dans un .zip avec vos documents), ou « Envoyer par courriel » : le fichier est enregistré et un message à l'équipe PIC s'ouvre, pour l'y joindre. Ce que vous tapez est gardé sur cet appareil comme brouillon : vous pouvez reprendre plus tard.",
          "Descargue sus comentarios en un archivo Excel (en un .zip con sus documentos), o «Enviar por correo»: el archivo se guarda y se abre un mensaje al equipo de PIC para adjuntarlo. Lo que escribe se guarda en este dispositivo como borrador, para que pueda volver más tarde.") },
    END
  ]
};

const PAGES = { "": "home", "index.html": "home", "country.html": "country", "compare.html": "compare", "library.html": "library", "ask.html": "ask", "feedback.html": "feedback" };
const pageKey = () => PAGES[location.pathname.split("/").pop()] || "home";

/* ---------------------------------------------------------------------------------------------- the window */

let S = null;

export async function startTour(button) {
  if (S) return;
  let meta = null;
  try { meta = await loadMeta(); } catch (e) { meta = null; }
  const self = meta && meta.self;
  const ctx = { meta, self, cname: self && meta.byIso.get(self) ? meta.byIso.get(self).name : "" };
  const steps = (STEPS[pageKey()] || STEPS.home)(ctx);
  const startTab = ($1('#tabs button[aria-selected="true"]') || {}).dataset?.v;

  const dim = document.createElement("div"); dim.className = "tour-dim";
  const spot = document.createElement("div"); spot.className = "tour-spot";
  const pop = document.createElement("div"); pop.className = "tour-pop";
  pop.setAttribute("role", "dialog"); pop.setAttribute("aria-modal", "false"); pop.setAttribute("aria-labelledby", "tour-title");
  document.body.append(dim, spot, pop);

  S = { steps, ctx, i: -1, el: null, dim, spot, pop, button, startTab, raf: 0 };
  const onKey = ev => {
    if (!S) return;
    if (ev.key === "Escape") { ev.preventDefault(); close(); return; }
    const typing = ev.target.closest && ev.target.closest("input, textarea, select, [contenteditable]") && !pop.contains(ev.target);
    if (typing) return;
    if (ev.key === "ArrowRight") { ev.preventDefault(); go(S.i + 1, 1); }
    if (ev.key === "ArrowLeft") { ev.preventDefault(); go(S.i - 1, -1); }
  };
  const onMove = () => { if (S && !S.raf) S.raf = requestAnimationFrame(() => { S.raf = 0; place(); }); };
  S.off = () => { removeEventListener("keydown", onKey, true); removeEventListener("scroll", onMove); removeEventListener("resize", onMove); };
  addEventListener("keydown", onKey, true);
  addEventListener("scroll", onMove, { passive: true });
  addEventListener("resize", onMove);
  dim.addEventListener("click", close);
  go(0, 1);
}

function target(step) {
  if (!step.sel) return null;
  // the first element of the selector list that is on the page and visible
  for (const s of step.sel.split(/,\s*/)) {
    const el = [...document.querySelectorAll(s)].find(shown);
    if (el) return el;
  }
  return undefined;   // asked for an element, none to show: the step is skipped
}

function go(i, dir) {
  if (!S) return;
  const { steps } = S;
  while (i >= 0 && i < steps.length) {
    const st = steps[i];
    if (st.before) { try { st.before(S.ctx); } catch (e) { /* the step falls back to what is there */ } }
    const el = target(st);
    if (el !== undefined) { show(i, el); return; }
    i += dir;
  }
  if (i >= steps.length) close();
}

function show(i, el) {
  const st = S.steps[i];
  S.i = i; S.el = el; S.els = el ? (st.group ? st.group(el) : [el]) : [];
  const n = S.steps.length, last = i === n - 1;
  S.pop.innerHTML =
    `<div class="tour-top"><span class="tour-count">${t("{i} of {n}", { i: i + 1, n })}</span>` +
    `<button type="button" class="tour-x" aria-label="${t("Close the tour")}" title="${t("Close the tour")}">×</button></div>` +
    `<h3 id="tour-title">${say(st.title, S.ctx)}</h3><p>${say(st.text, S.ctx)}</p>` +
    `<div class="tour-nav"><button type="button" class="btn-quiet tour-prev"${i === 0 ? " disabled" : ""}>← ${t("Back")}</button>` +
    `<span class="tour-dots" aria-hidden="true">${S.steps.map((s, k) => `<i${k === i ? ' class="on"' : ""}></i>`).join("")}</span>` +
    `<button type="button" class="btn-solid tour-next">${last ? t("Done") : `${t("Next")} →`}</button></div>`;
  S.pop.querySelector(".tour-x").addEventListener("click", close);
  S.pop.querySelector(".tour-prev").addEventListener("click", () => go(S.i - 1, -1));
  S.pop.querySelector(".tour-next").addEventListener("click", () => (last ? close() : go(S.i + 1, 1)));
  S.dim.classList.toggle("on", !el);
  S.spot.classList.toggle("on", !!el);
  if (el && !el.closest("#quarto-header, .navbar")) scrollTo(boxOf(S.els));
  place();
  // once the page has stopped moving, place the window again
  setTimeout(place, reduce ? 0 : 420);
  S.pop.querySelector(".tour-next").focus({ preventScroll: true });
}

// bring the element into view under the menu: a short one in the upper part of the screen (room for the window
// below it), a tall one with its top just under the menu
function scrollTo(r) {
  // the menu, and the column headings that stay at the top of the list of questions
  const inList = S.els[0] && S.els[0].closest("#qtable");
  const navH = ((document.getElementById("quarto-header") || {}).offsetHeight || 64) + (inList ? (($1("#qtable .qhead") || {}).offsetHeight || 0) : 0);
  const room = innerHeight - navH;
  const popH = Math.min(S.pop.offsetHeight || 220, 320);
  const h = r.bottom - r.top;
  let y = h + popH + 40 < room ? r.top - navH - Math.max(16, (room - h - popH - 24) / 2) : r.top - navH - 16;
  if (Math.abs(y) < 8) return;
  window.scrollTo({ top: Math.max(0, scrollY + y), behavior: reduce ? "auto" : "smooth" });
}

// the part of the elements that can be seen: their boxes put together, cut to the scrolling boxes around them (the
// table of the comparison scrolls sideways inside its frame)
function boxOf(els) {
  let top = Infinity, left = Infinity, bottom = -Infinity, right = -Infinity;
  for (const el of els) {
    const r = el.getBoundingClientRect();
    let t = r.top, l = r.left, b = r.bottom, rt = r.right;
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (/(auto|scroll|hidden|clip)/.test(cs.overflowX + " " + cs.overflowY)) {
        const q = p.getBoundingClientRect();
        t = Math.max(t, q.top); l = Math.max(l, q.left); b = Math.min(b, q.bottom); rt = Math.min(rt, q.right);
      }
    }
    top = Math.min(top, t); left = Math.min(left, l); bottom = Math.max(bottom, b); right = Math.max(right, rt);
  }
  return { top, left, bottom, right };
}

function place() {
  if (!S) return;
  const pop = S.pop, el = S.el, M = 12, W = pop.offsetWidth, H = pop.offsetHeight;
  if (!el) {
    pop.style.left = `${Math.round((innerWidth - W) / 2)}px`;
    pop.style.top = `${Math.round(Math.max(M, (innerHeight - H) / 2))}px`;
    return;
  }
  const r = boxOf(S.els), pad = 6;
  // the outline, kept inside the window
  const top = Math.max(r.top - pad, 2), bottom = Math.min(r.bottom + pad, innerHeight - 2);
  const left = Math.max(r.left - pad, 2), right = Math.min(r.right + pad, innerWidth - 2);
  Object.assign(S.spot.style, { top: `${top}px`, left: `${left}px`, width: `${Math.max(0, right - left)}px`, height: `${Math.max(0, bottom - top)}px` });
  // the window: below the element, else above it, else at the bottom of the screen
  // (the part outlined fills the screen: the window goes to the bottom right corner, over it)
  let y, x = Math.min(Math.max(M, left), innerWidth - W - M);
  if (bottom + M + H <= innerHeight - M) y = bottom + M;
  else if (top - M - H >= M) y = top - M - H;
  else { y = innerHeight - H - M; x = innerWidth - W - M; }
  pop.style.left = `${Math.round(x)}px`;
  pop.style.top = `${Math.round(Math.max(M, y))}px`;
}

function close() {
  if (!S) return;
  const s = S;
  S = null;
  s.off();
  if (s.raf) cancelAnimationFrame(s.raf);
  s.dim.remove(); s.spot.remove(); s.pop.remove();
  // compare: back to the tab the reader was on
  const b = s.startTab && $1(`#tabs button[data-v="${s.startTab}"]`);
  if (b && b.getAttribute("aria-selected") !== "true") b.click();
  if (s.button) s.button.focus({ preventScroll: true });
}
