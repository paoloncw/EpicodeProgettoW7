// SportsHub — Week Project Settimana VII (versione TypeScript, W11D3)
//
// Stesso comportamento della versione JavaScript: qui abbiamo solo aggiunto i TIPI.
// Un tipo dice a TypeScript che forma ha un dato (stringa, numero, oggetto...),
// così gli errori ci vengono segnalati PRIMA di aprire il browser.
//
// Endpoint base: https://www.thesportsdb.com/api/v1/json/123/


// === Tipi (interface e unioni) ===

// Un'interface descrive la forma di un oggetto: quali campi ha e di che tipo.
// Dati "grezzi" di una squadra, come arrivano dall'API.
// Il "?" significa campo opzionale: può mancare. "| null" significa che può valere null.
interface DatiSquadraAPI {
  idTeam: string;
  strTeam: string;
  strBadge?: string | null;
  strLeague?: string;
  strCountry?: string;
  strSport?: string;
}

// Dati "grezzi" di un evento (partita), come arrivano dall'API.
// I punteggi sono null se la partita non è stata ancora giocata.
interface DatiEventoAPI {
  idEvent: string;
  dateEvent?: string | null;
  strHomeTeam: string;
  strAwayTeam: string;
  intHomeScore?: string | null;
  intAwayScore?: string | null;
}

// Le tre risposte dell'API. Se non c'è nulla, l'API manda null al posto dell'array.
interface RispostaSquadre {
  teams: DatiSquadraAPI[] | null;
}
interface RispostaProssimi {
  events: DatiEventoAPI[] | null;
}
interface RispostaRisultati {
  results: DatiEventoAPI[] | null;
}

// Cosa restituisce caricaDettagli()
interface Dettagli {
  prossimi: Evento[];
  risultati: Evento[];
}

// Unioni di valori: la variabile può valere SOLO uno di questi testi.
type ModoCard = "risultato" | "preferita";
type AzioneFav = "aggiungi" | "rimuovi";


// === Classi ===

// Squadra: trasforma l'oggetto "grezzo" dell'API nei nomi scelti da noi
class Squadra {
  id: string;
  nome: string;
  logo: string;
  lega: string;
  paese: string;
  sport: string;

  // Partial<...> = tutti i campi diventano opzionali (serve per fromJSON, che passa {})
  constructor(dati: Partial<DatiSquadraAPI>) {
    this.id = dati.idTeam ?? "";         // ?? "" = se manca, usa la stringa vuota
    this.nome = dati.strTeam ?? "";
    this.logo = dati.strBadge ?? "";     // URL dell'immagine del logo
    this.lega = dati.strLeague ?? "";    // campionato
    this.paese = dati.strCountry ?? "";
    this.sport = dati.strSport ?? "";
  }

  // Ricostruisce una Squadra da un oggetto salvato in localStorage (nomi già nostri)
  static fromJSON(obj: Squadra): Squadra {
    const squadra = new Squadra({});
    Object.assign(squadra, obj);
    return squadra;
  }
}

// Evento: una partita (prossima o già giocata)
class Evento {
  id: string;
  data: string;
  casa: string;
  trasferta: string;
  punteggioCasa: string | null;        // string oppure null (se non giocata)
  punteggioTrasferta: string | null;

  constructor(dati: DatiEventoAPI) {
    this.id = dati.idEvent;
    this.data = dati.dateEvent ?? "";    // formato "2026-11-28"
    this.casa = dati.strHomeTeam;
    this.trasferta = dati.strAwayTeam;
    this.punteggioCasa = dati.intHomeScore ?? null;
    this.punteggioTrasferta = dati.intAwayScore ?? null;
  }

  // Data in formato leggibile, es. "28 nov 2026"  (": string" = tipo del valore restituito)
  dataFormattata(): string {
    if (!this.data) return "Data da definire";
    return new Intl.DateTimeFormat("it-IT", { dateStyle: "medium" }).format(new Date(this.data));
  }

  // Punteggio "2 - 1", oppure "-" se la partita non è ancora stata giocata
  punteggio(): string {
    if (this.punteggioCasa === null || this.punteggioTrasferta === null) return "-";
    return `${this.punteggioCasa} - ${this.punteggioTrasferta}`;
  }
}


// === API ===

const BASE_URL: string = "https://www.thesportsdb.com/api/v1/json/123/";

// Funzione di appoggio: fa la fetch, controlla lo status e restituisce il JSON.
// <T> è un generic: ogni chiamata decide il tipo del JSON che si aspetta.
// "signal?" è opzionale (AbortSignal serve per annullare la richiesta).
async function getJSON<T>(url: URL, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal });
  if (!response.ok) {
    throw new Error(`Errore HTTP ${response.status}`);
  }
  return await response.json();
}

// Cerca le squadre per nome e restituisce un array di oggetti Squadra
async function cercaSquadre(query: string, signal?: AbortSignal): Promise<Squadra[]> {
  const url = new URL(BASE_URL + "searchteams.php");
  url.searchParams.set("t", query);            // ?t=Arsenal
  const data = await getJSON<RispostaSquadre>(url, signal);
  if (data.teams === null) return [];          // nessuna squadra trovata
  return data.teams.map((t) => new Squadra(t));
}

// Carica in parallelo prossimi eventi e ultimi risultati di una squadra
async function caricaDettagli(idTeam: string): Promise<Dettagli> {
  const urlProssimi = new URL(BASE_URL + "eventsnext.php");
  urlProssimi.searchParams.set("id", idTeam);
  const urlRisultati = new URL(BASE_URL + "eventslast.php");
  urlRisultati.searchParams.set("id", idTeam);

  // Le due richieste partono insieme: aspettiamo che finiscano entrambe
  const [dataProssimi, dataRisultati] = await Promise.all([
    getJSON<RispostaProssimi>(urlProssimi),
    getJSON<RispostaRisultati>(urlRisultati),
  ]);

  // Se non ci sono eventi l'API manda null: usiamo [] per non rompere map()
  const prossimi = (dataProssimi.events || []).map((e) => new Evento(e));
  const risultati = (dataRisultati.results || []).map((e) => new Evento(e));
  return { prossimi, risultati };
}


// === Stato ===

const STORAGE_KEY: string = "sportshub-preferiti";

// getElementById può restituire null (se l'id non esiste): qui lo controlliamo una volta sola.
// <T extends HTMLElement> ci permette di dire che tipo di elemento ci aspettiamo.
function trovaElemento<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (el === null) throw new Error(`Elemento #${id} non trovato nella pagina`);
  return el as T;
}

// Riferimenti agli elementi della pagina (ognuno col suo tipo preciso)
const searchForm = trovaElemento<HTMLFormElement>("search-form");
const searchInput = trovaElemento<HTMLInputElement>("search-input"); // HTMLInputElement ha .value
const spinner = trovaElemento<HTMLDivElement>("spinner");
const erroreBox = trovaElemento<HTMLDivElement>("errore");
const listaSquadre = trovaElemento<HTMLDivElement>("lista-squadre");
const dettagliSection = trovaElemento<HTMLElement>("dettagli-section");
const preferitiSection = trovaElemento<HTMLElement>("preferiti-section");
const listaPreferiti = trovaElemento<HTMLDivElement>("lista-preferiti");

let squadreTrovate: Squadra[] = [];                // risultati dell'ultima ricerca
let preferiti: Squadra[] = caricaPreferiti();      // squadre salvate in localStorage
let squadraSelezionata: Squadra | null = null;     // squadra di cui stiamo vedendo i dettagli
let controller: AbortController | null = null;    // AbortController della ricerca in corso
let debounceTimer: number | undefined;             // timer del debounce

// --- localStorage ---
function caricaPreferiti(): Squadra[] {
  try {
    // getItem può dare null: in quel caso usiamo "[]" (lista vuota in formato JSON)
    const salvati: Squadra[] = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]") || [];
    return salvati.map((obj) => Squadra.fromJSON(obj));
  } catch (err) {
    return []; // JSON rovinato o localStorage non disponibile
  }
}

function salvaPreferiti(): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(preferiti));
}

function eInPreferiti(id: string): boolean {
  return preferiti.some((s) => s.id === id);
}

function aggiungiPreferita(squadra: Squadra): void {
  if (!eInPreferiti(squadra.id)) {
    preferiti.push(squadra);
    salvaPreferiti();
  }
}

function rimuoviPreferita(id: string): void {
  preferiti = preferiti.filter((s) => s.id !== id);
  salvaPreferiti();
}


// === Render ===

// Crea un elemento con classe e testo (textContent, mai innerHTML con dati dell'API).
// K è il nome del tag ("div", "img", "button"...): TypeScript capisce da solo
// che tipo di elemento viene restituito (es. "img" -> HTMLImageElement).
function creaElemento<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  classe?: string,
  testo?: string
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (classe) el.className = classe;
  if (testo !== undefined) el.textContent = testo;
  return el;
}

function mostraErrore(messaggio: string): void {
  erroreBox.textContent = messaggio;
  erroreBox.hidden = false;
}

// Card di una squadra. modo = "risultato" oppure "preferita"
function creaCard(squadra: Squadra, modo: ModoCard): HTMLElement {
  const card = creaElemento("article", "card");
  card.dataset.id = squadra.id;
  if (squadraSelezionata && squadraSelezionata.id === squadra.id) {
    card.classList.add("selezionata");
  }

  if (squadra.logo) {
    const img = creaElemento("img", "card-logo");
    img.src = squadra.logo;
    img.alt = `Logo ${squadra.nome}`;
    card.appendChild(img);
  }
  card.appendChild(creaElemento("h3", "card-nome", squadra.nome));
  card.appendChild(creaElemento("p", "card-info", squadra.lega));
  card.appendChild(creaElemento("p", "card-info", squadra.paese));

  const btn = creaElemento("button", "btn-fav");
  btn.type = "button";
  const azione: AzioneFav = modo === "preferita" || eInPreferiti(squadra.id) ? "rimuovi" : "aggiungi";
  if (azione === "rimuovi") {
    btn.textContent = modo === "preferita" ? "Rimuovi" : "Rimuovi dai preferiti";
  } else {
    btn.textContent = "★ Aggiungi ai preferiti";
  }
  btn.dataset.azione = azione;
  card.appendChild(btn);
  return card;
}

function renderSquadre(): void {
  listaSquadre.replaceChildren();
  const visibili = squadreTrovate;

  if (visibili.length === 0) {
    listaSquadre.appendChild(creaElemento("p", "vuoto", "Nessuna squadra trovata."));
    return;
  }
  const griglia = creaElemento("div", "griglia");
  visibili.forEach((s) => griglia.appendChild(creaCard(s, "risultato")));
  listaSquadre.appendChild(griglia);
}

function renderPreferiti(): void {
  listaPreferiti.replaceChildren();
  preferitiSection.hidden = preferiti.length === 0;
  const griglia = creaElemento("div", "griglia");
  preferiti.forEach((s) => griglia.appendChild(creaCard(s, "preferita")));
  listaPreferiti.appendChild(griglia);
}

// Lista di eventi (prossimi o risultati) della squadra selezionata
function creaListaEventi(titolo: string, eventi: Evento[], vuoto: string, squadra: Squadra): HTMLElement {
  const blocco = creaElemento("div", "blocco-eventi");
  blocco.appendChild(creaElemento("h3", "", titolo));

  if (eventi.length === 0) {
    blocco.appendChild(creaElemento("p", "vuoto", vuoto));
    return blocco;
  }
  const ul = creaElemento("ul", "eventi");
  eventi.forEach((ev) => {
    const li = creaElemento("li", "evento");

    // Casa o trasferta? Confrontiamo il nome della squadra con quello di casa
    const inCasa = ev.casa === squadra.nome;
    li.appendChild(creaElemento("span", "evento-data", ev.dataFormattata()));
    li.appendChild(creaElemento("span", "evento-partita", `${ev.casa} vs ${ev.trasferta}`));
    li.appendChild(creaElemento("span", inCasa ? "tag tag-casa" : "tag tag-trasferta", inCasa ? "Casa" : "Trasferta"));
    li.appendChild(creaElemento("span", "evento-punteggio", ev.punteggio()));
    ul.appendChild(li);
  });
  blocco.appendChild(ul);
  return blocco;
}

function renderDettagli(squadra: Squadra, prossimi: Evento[], risultati: Evento[]): void {
  dettagliSection.replaceChildren();
  dettagliSection.appendChild(creaElemento("h2", "", squadra.nome));
  const colonne = creaElemento("div", "colonne");
  colonne.appendChild(creaListaEventi("Prossimi eventi", prossimi, "Nessun evento in programma.", squadra));
  colonne.appendChild(creaListaEventi("Ultimi risultati", risultati, "Nessun risultato disponibile.", squadra));
  dettagliSection.appendChild(colonne);
  dettagliSection.hidden = false;
}

// === Azioni ===

async function eseguiRicerca(query: string): Promise<void> {
  if (controller) controller.abort();           // annulla la ricerca precedente
  controller = new AbortController();
  const mioController = controller;

  erroreBox.hidden = true;
  spinner.hidden = false;
  listaSquadre.replaceChildren();

  try {
    squadreTrovate = await cercaSquadre(query, mioController.signal);
    renderSquadre();
  } catch (err) {
    // In un catch "err" è di tipo unknown: prima controlliamo che tipo di errore è
    if (err instanceof DOMException && err.name === "AbortError") return; // annullata di proposito
    mostraErrore("Impossibile cercare le squadre. Riprova più tardi.");
    console.error(err);
  } finally {
    // Nascondiamo lo spinner solo se questa è ancora l'ultima ricerca
    if (controller === mioController) spinner.hidden = true;
  }
}

async function mostraDettagli(squadra: Squadra): Promise<void> {
  squadraSelezionata = squadra;
  erroreBox.hidden = true;
  dettagliSection.replaceChildren(creaElemento("p", "vuoto", "Caricamento..."));
  dettagliSection.hidden = false;
  renderSquadre();
  renderPreferiti();

  try {
    const { prossimi, risultati } = await caricaDettagli(squadra.id);
    if (squadraSelezionata !== squadra) return;  // nel frattempo ne hai scelta un'altra
    renderDettagli(squadra, prossimi, risultati);
  } catch (err) {
    dettagliSection.hidden = true;
    mostraErrore("Impossibile caricare i dettagli della squadra.");
    console.error(err);
  }
}

// Gestisce i click sulle card (event delegation) in entrambe le liste.
// MouseEvent = tipo dell'evento "click".
function gestisciClickCard(event: MouseEvent): void {
  // event.target può essere null o non essere un elemento: controlliamo
  if (!(event.target instanceof Element)) return;
  const card = event.target.closest<HTMLElement>(".card");
  if (!card) return;
  const id = card.dataset.id;
  const squadra = [...squadreTrovate, ...preferiti].find((s) => s.id === id);
  if (!squadra) return;

  const bottone = event.target.closest<HTMLElement>(".btn-fav");
  if (bottone) {
    if (bottone.dataset.azione === "aggiungi") aggiungiPreferita(squadra);
    else rimuoviPreferita(squadra.id);
    renderSquadre();
    renderPreferiti();
    return;
  }
  mostraDettagli(squadra);
}


// === Eventi ===

// Submit: ricerca immediata (SubmitEvent = tipo dell'evento "submit")
searchForm.addEventListener("submit", (event: SubmitEvent) => {
  event.preventDefault();
  clearTimeout(debounceTimer);
  const query = searchInput.value.trim();
  if (query) eseguiRicerca(query);
});

// Debounce: la ricerca parte dopo 400ms di pausa nella digitazione
searchInput.addEventListener("input", () => {
  clearTimeout(debounceTimer);
  const query = searchInput.value.trim();
  if (query.length < 2) return;
  debounceTimer = window.setTimeout(() => eseguiRicerca(query), 400);
});

listaSquadre.addEventListener("click", gestisciClickCard);
listaPreferiti.addEventListener("click", gestisciClickCard);

// === Avvio ===
renderPreferiti();
