'use strict';
// Dati del menu drink, condivisi da menu-drink.html e officina-menu.html.
// Il menu viene salvato nella memoria del browser e copiato sul PC (dati/menu.json).
//
// Menu (versione 2): { versione: 2, aggiornato, drink: [...], pagine: [...] }
//   drink:  { id, nome, descrizione, prezzo, foto, esempio, nascosto }
//     fotoOriginale: la foto come caricata; fotoRitaglio: la stessa senza sfondo (fatta sul PC). Se foto === fotoRitaglio
//     il menu la mostra senza sfondo, con le ombre a penna. fotoStili: { acquerello, dipinto, matita } = la foto senza sfondo
//     ridisegnata dall'AI sul PC (_disegno/stile.py); se foto è una di queste vale lo stesso.
//   pagina: { id, colore, modello, foto, fotoPagina, voci: [{ drink: id, dx, dy }] }
//     modello: colonna | due-colonne | centrato
//     foto:    piccole (una per drink) | grande (una per la pagina, in fotoPagina) | nessuna
//     dx, dy:  spostamento del drink fatto con le versioni di prima (frazioni della pagina); ora si usa off.tutto
//   voce, scelte per il singolo drink (se mancano vale il modello della pagina):
//     foto:    sinistra | destra | sopra | nessuna
//     allinea: sinistra | centro | destra
//     prezzo:  accanto (al nome) | sotto (al nome) | fine (dopo la descrizione)
//     off:     { tutto, foto, nome, descrizione, prezzo: { x, y } } spostamenti in "passi":
//              1 passo = 1% della larghezza della pagina (x verso destra, y verso il basso)
//     forma:   { tutto, foto, nome, descrizione, prezzo: { s, r } } grandezza (s: 1 = normale, da 0.5 a 2)
//              e rotazione (r: gradi, positivo = in senso orario). Restano anche se cambia la disposizione.
//     misure:  { tutto, foto, nome, descrizione, prezzo: { lar, lun, spes } } (se mancano: come il modello)
//              foto: lar/lun larghezza e altezza in passi, spes cornice in px;
//              testi: lar larghezza del testo in passi, lun interlinea (es. 1.4), spes spessore lettere da -1 a 4;
//              tutto: lar larghezza del blocco in %, lun altezza minima in passi, spes spessore di tutti i testi
//   pagina.titolo: scritta piccola in alto a sinistra; se manca vale "Drink", stringa vuota = nessun titolo
//   pagina.separatore: nessuno | linea | rombo | puntini (tra un drink e l'altro, solo con una colonna)
//   pagina.sfondoAnimato: no | leggero | vivace (se manca: no). Piccoli disegni (OGGETTI_SFONDO) che fluttuano
//     dietro ai drink, scelti dagli ingredienti dei drink della pagina (oggettiDellaPagina)
//   pagina.decori: aggiunte libere alla pagina, ognuna { id, tipo, x, y, r, colore, ... }
//     x, y: centro dell'aggiunta in passi dall'angolo in alto a sinistra della pagina; r: rotazione in gradi;
//     colore: null = come il testo della pagina
//     linea:     lun (passi), spessore (px), stile (continua | tratteggiata | puntini | doppia)
//     riquadro:  lar, alt (passi), spessore (px), stile, angoli (passi di arrotondamento), riempito (sì/no)
//     testo:     testo, stileTesto (titolo | corsivo | maiuscolo | semplice), g (grandezza in passi),
//                lar (larghezza del testo, passi), interlinea, peso (spessore lettere da -1 a 4)
//     ornamento: forma (rombo | stella | fiore | ricciolo | rametto | puntini), g (larghezza in passi),
//                sx, sy (allargato / allungato, 1 = normale), spessore (px del tratto; se manca come il disegno)
//     tratto:    disegno libero ammorbidito (dalla penna magica): punti [[x, y], ...] in passi rispetto al centro,
//                chiuso (sì/no), spigoli (sì = segmenti dritti con spigoli vivi, no = curva morbida),
//                scala (1 = come disegnato), sx, sy, spessore (px)
// copertina: { mostra, sopra, sotto } (vedi COPERTINA più sotto)
// Un drink sta al massimo in una pagina. Se non è in nessuna pagina, non compare nel menu.

// Niente funzioni del browser (insieme alle regole CSS di ogni pagina): zoom con due dita o doppio tocco,
// menu che compare tenendo premuto. Nei campi in cui si scrive resta tutto normale.
(function bloccaGestiDelBrowser() {
  const scrittura = e => e.target && e.target.closest && e.target.closest('input, textarea, [contenteditable="true"]');
  const blocca = e => e.preventDefault();
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(t => document.addEventListener(t, blocca, { passive: false }));
  document.addEventListener('touchmove', e => { if (e.touches.length > 1) e.preventDefault(); }, { passive: false });
  document.addEventListener('dblclick', e => { if (!scrittura(e)) e.preventDefault(); }, { passive: false });
  document.addEventListener('contextmenu', e => { if (!scrittura(e)) e.preventDefault(); });
})();

const CHIAVE = 'menuDrink.v1'; // nome storico della memoria: resta uguale per non perdere i dati
// Tavolozza elegante (dal 8/12): verde bottiglia, bordeaux, blu notte, ambra whisky, ottanio, rosso Negroni,
// prugna, avorio. In quest'ordine due pagine vicine non si somigliano. Il colore del testo lo sceglie coloreTesto.
const COLORI = ['#1F4D3A', '#6B1E2E', '#1C2A44', '#B7782E', '#155E63', '#A8432B', '#4A2545', '#EFE6D2'];
const ESEMPI = [
  { nome: 'Spritz', descrizione: 'Aperol, prosecco e un tocco di soda. Fresco e leggermente amaro, con una fetta d\'arancia.' },
  { nome: 'Negroni', descrizione: 'Gin, vermouth rosso e bitter in parti uguali. Deciso e rotondo, con scorza d\'arancia.' },
  { nome: 'Moscow Mule', descrizione: 'Vodka, ginger beer e lime, nella sua tazza di rame. Frizzante e speziato.' },
  { nome: 'Gin Tonic', descrizione: 'Gin, acqua tonica e una scorza di limone. Semplice, pulito, dissetante.' }
];

// Impostazioni di pagina (il primo valore di ogni elenco è quello normale)
const MODELLI = [
  { v: 'colonna', t: 'Colonna' },
  { v: 'due-colonne', t: 'Due colonne' },
  { v: 'centrato', t: 'Centrato' }
];
const TIPI_FOTO = [
  { v: 'piccole', t: 'Piccola per ogni drink' },
  { v: 'grande', t: 'Una grande per la pagina' },
  { v: 'nessuna', t: 'Nessuna foto' }
];
// Scelte per il singolo drink (v: null = come il modello della pagina)
const POSIZIONI_FOTO = [
  { v: null, t: 'Come la pagina' }, { v: 'sinistra', t: 'A sinistra' }, { v: 'destra', t: 'A destra' },
  { v: 'sopra', t: 'Sopra' }, { v: 'nessuna', t: 'Nessuna' }
];
const ALLINEAMENTI_TESTO = [
  { v: null, t: 'Come la pagina' }, { v: 'sinistra', t: 'A sinistra' }, { v: 'centro', t: 'Al centro' },
  { v: 'destra', t: 'A destra' }
];
const POSIZIONI_PREZZO = [
  { v: null, t: 'Come la pagina' }, { v: 'accanto', t: 'Accanto al nome' }, { v: 'sotto', t: 'Sotto il nome' },
  { v: 'fine', t: 'Dopo la descrizione' }
];
const PARTI_DRINK = [
  { v: 'tutto', t: 'Tutto il drink' }, { v: 'foto', t: 'Foto' }, { v: 'nome', t: 'Nome' },
  { v: 'descrizione', t: 'Descrizione' }, { v: 'prezzo', t: 'Prezzo' }
];

// ---------- Aggiunte alla pagina (decori) ----------
const TIPI_DECORO = [
  { v: 'linea', t: 'Linea' }, { v: 'riquadro', t: 'Riquadro' }, { v: 'testo', t: 'Scritta' }, { v: 'ornamento', t: 'Abbellimento' },
  { v: 'tratto', t: 'Disegno libero' }
];
const STILI_LINEA = [
  { v: 'continua', t: 'Continua' }, { v: 'tratteggiata', t: 'Tratteggiata' }, { v: 'puntini', t: 'A puntini' }, { v: 'doppia', t: 'Doppia' }
];
const STILI_TESTO = [
  { v: 'titolo', t: 'Titolo' }, { v: 'corsivo', t: 'Corsivo' }, { v: 'maiuscolo', t: 'Maiuscolo spaziato' }, { v: 'semplice', t: 'Semplice' }
];
const SEPARATORI = [
  { v: 'nessuno', t: 'Nessuno' }, { v: 'linea', t: 'Linea' }, { v: 'rombo', t: 'Linea con rombo' }, { v: 'puntini', t: 'Puntini' }
];
// Sfondo animato della pagina: piccoli disegni a linea (fatti per il progetto) che fluttuano dietro ai drink
const SFONDI_ANIMATI = [{ v: 'no', t: 'No' }, { v: 'leggero', t: 'Leggero' }, { v: 'vivace', t: 'Vivace' }];
const _tratto = 'fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"';
const OGGETTI_SFONDO = {
  ghiaccio: `<svg viewBox="0 0 48 48" ${_tratto}><path d="M24 8L40 16V32L24 40L8 32V16Z"/><path d="M8 16L24 24L40 16M24 24V40"/><path d="M14 22L18 24"/></svg>`,
  shaker: `<svg viewBox="0 0 48 48" ${_tratto}><path d="M20 4H28V9H20Z"/><path d="M18 9H30L31 15H17Z"/><path d="M17 15H31L28 44H20Z"/><path d="M18 22H30"/></svg>`,
  cannuccia: `<svg viewBox="0 0 48 48" ${_tratto}><path d="M30 4L36 6L20 44L16 43Z"/><path d="M30 4L24 2"/><path d="M26 14L32 16M22 24L28 26M19 33L24 35"/></svg>`,
  ciliegina: `<svg viewBox="0 0 48 48" ${_tratto}><circle cx="20" cy="34" r="8"/><path d="M22 26C24 16 28 10 36 6"/><path d="M36 6C32 6 30 9 30 11C33 11 36 9 36 6Z"/><path d="M16 31C17 29 18 29 19 29"/></svg>`,
  agrume: `<svg viewBox="0 0 48 48" ${_tratto}><circle cx="24" cy="24" r="17"/><circle cx="24" cy="24" r="13"/><path d="M24 11V37M11 24H37M15 15L33 33M33 15L15 33"/></svg>`,
  spicchio: `<svg viewBox="0 0 48 48" ${_tratto}><path d="M6 18A18 18 0 0 0 42 18Z"/><path d="M10 20A14 14 0 0 0 38 20"/><path d="M24 18V32M15 18L18 28M33 18L30 28"/></svg>`,
  foglia: `<svg viewBox="0 0 48 48" ${_tratto}><path d="M8 40C8 20 20 8 40 8C40 28 28 40 8 40Z"/><path d="M8 40L32 16"/><path d="M18 30L16 22M24 24L22 16M18 30L26 32M24 24L32 26"/></svg>`,
  caffe: `<svg viewBox="0 0 48 48" ${_tratto}><ellipse cx="24" cy="24" rx="12" ry="17" transform="rotate(30 24 24)"/><path d="M17 12C26 18 22 30 31 36"/></svg>`,
  oliva: `<svg viewBox="0 0 48 48" ${_tratto}><path d="M8 40L40 8"/><ellipse cx="22" cy="26" rx="7" ry="9" transform="rotate(-45 22 26)"/><circle cx="20" cy="28" r="2"/><path d="M40 8L42 4M40 8L44 6"/></svg>`,
  bacche: `<svg viewBox="0 0 48 48" ${_tratto}><circle cx="18" cy="28" r="7"/><circle cx="30" cy="30" r="7"/><circle cx="24" cy="38" r="6"/><path d="M24 22C24 14 28 10 34 8M24 22C22 16 18 14 14 14"/></svg>`,
  bollicine: `<svg viewBox="0 0 48 48" ${_tratto}><circle cx="16" cy="34" r="6"/><circle cx="30" cy="22" r="4.5"/><circle cx="22" cy="12" r="3"/><circle cx="36" cy="38" r="2.5"/></svg>`,
  calice: `<svg viewBox="0 0 48 48" ${_tratto}><path d="M14 4H34C34 18 30 24 24 24C18 24 14 18 14 4Z"/><path d="M24 24V40M16 44H32M15 12H33"/></svg>`,
  coppa: `<svg viewBox="0 0 48 48" ${_tratto}><path d="M6 8H42L24 26Z"/><path d="M24 26V42M16 44H32M12 14H36"/><circle cx="32" cy="12" r="3"/></svg>`,
  tumbler: `<svg viewBox="0 0 48 48" ${_tratto}><path d="M10 12H38L35 42H13Z"/><path d="M12 22H36"/><path d="M17 26L23 28L21 34L15 32Z"/><path d="M26 25L32 26L31 32L25 31Z"/></svg>`,
  bottiglia: `<svg viewBox="0 0 48 48" ${_tratto}><path d="M21 4H27V14C27 16 33 18 33 24V44H15V24C15 18 21 16 21 14Z"/><path d="M15 28H33V38H15"/></svg>`
};
// Ingrediente, guarnizione, bicchiere o testo del drink → disegno (parole inglesi IBA e italiane)
const PAROLE_OGGETTI = [
  [/orange|arancia|aperol|campari|triple sec|cointreau|curaçao|curacao/i, 'agrume'],
  [/lemon|limone|grapefruit|pompelmo/i, 'agrume'],
  [/lime/i, 'spicchio'],
  [/mint|menta|basil|basilico|foglia/i, 'foglia'],
  [/coffee|espresso|caff/i, 'caffe'],
  [/olive|oliva/i, 'oliva'],
  [/cherry|ciliegi|maraschino|amarena/i, 'ciliegina'],
  [/raspberr|blackberr|cranberr|berr|mûre|cassis|lampone|mirtill|more\b|fragol/i, 'bacche'],
  [/soda|tonic|tonica|prosecco|champagne|sparkling|spumante|ginger beer|ginger ale|cola/i, 'bollicine'],
  [/wine glass|flute|calice/i, 'calice'],
  [/cocktail glass|martini|coupe|coppa/i, 'coppa'],
  [/old fashioned|rocks|tumbler|highball|collins|mule cup/i, 'tumbler']
];
const OGGETTI_DA_BAR = ['ghiaccio', 'shaker', 'cannuccia', 'bottiglia'];

// Disegni dello sfondo animato per una pagina: prima quelli presi dai drink, poi gli oggetti da bar
function oggettiDellaPagina(drinks) {
  const trovati = [];
  drinks.forEach(d => {
    if (!d) return;
    const r = d.ricetta || {};
    const testo = [d.nome, d.descrizione, r.guarnizione, r.bicchiere, ...(r.ingredienti || []).map(x => x[1])].join(' ');
    PAROLE_OGGETTI.forEach(([re, o]) => { if (re.test(testo) && !trovati.includes(o)) trovati.push(o); });
  });
  return [...trovati, ...OGGETTI_DA_BAR.filter(o => !trovati.includes(o))];
}

// null = stesso colore del testo della pagina
const COLORI_DECORO =[null, '#24201c', '#f6f1ea', '#b08d57', '#8a3b3b', '#2F3B36', '#5b7d8c'];

// Disegni degli abbellimenti (fatti per questo progetto, nessuna licenza esterna). Usano il colore del testo.
const ORNAMENTI = {
  rombo: { t: 'Filetto con rombo', svg: '<svg viewBox="0 0 120 20"><path d="M2 10H50M70 10H118" stroke="currentColor" stroke-width="1.3" fill="none"/><path d="M60 2L68 10L60 18L52 10Z" fill="currentColor"/></svg>' },
  stella: { t: 'Stella', svg: '<svg viewBox="0 0 100 100"><path d="M50 2C54 38 62 46 98 50C62 54 54 62 50 98C46 62 38 54 2 50C38 46 46 38 50 2Z" fill="currentColor"/></svg>' },
  fiore: { t: 'Fiore', svg: '<svg viewBox="0 0 100 100"><g fill="currentColor"><ellipse cx="50" cy="25" rx="11" ry="21"/><ellipse cx="50" cy="75" rx="11" ry="21"/><ellipse cx="25" cy="50" rx="21" ry="11"/><ellipse cx="75" cy="50" rx="21" ry="11"/></g></svg>' },
  ricciolo: { t: 'Ricciolo', svg: '<svg viewBox="0 0 120 30"><path d="M4 15C22 15 30 5 44 8C54 10 54 23 46 23C39 23 40 13 49 13C56 13 58 15 60 15C62 15 64 13 71 13C80 13 81 23 74 23C66 23 66 10 76 8C90 5 98 15 116 15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>' },
  rametto: { t: 'Rametto', svg: '<svg viewBox="0 0 120 30"><path d="M8 15H112" stroke="currentColor" stroke-width="1.2"/><g fill="currentColor"><path d="M28 15C32 6 40 4 46 6C42 12 36 15 28 15Z"/><path d="M28 15C32 24 40 26 46 24C42 18 36 15 28 15Z"/><path d="M92 15C88 6 80 4 74 6C78 12 84 15 92 15Z"/><path d="M92 15C88 24 80 26 74 24C78 18 84 15 92 15Z"/><circle cx="60" cy="15" r="3.5"/></g></svg>' },
  puntini: { t: 'Tre puntini', svg: '<svg viewBox="0 0 60 12"><g fill="currentColor"><circle cx="10" cy="6" r="3"/><circle cx="30" cy="6" r="3"/><circle cx="50" cy="6" r="3"/></g></svg>' }
};

// Un'aggiunta nuova, al centro della pagina in larghezza; y = posizione verticale in passi
function nuovoDecoro(tipo, y) {
  const base = { id: nuovoId('k'), tipo, x: 50, y: y || 40, r: 0, colore: null };
  if (tipo === 'linea') return { ...base, lun: 40, spessore: 1, stile: 'continua' };
  if (tipo === 'riquadro') return { ...base, lar: 70, alt: 40, spessore: 1, stile: 'continua', angoli: 0, riempito: false };
  if (tipo === 'testo') return { ...base, testo: 'Scritta', stileTesto: 'titolo', g: 7 };
  return { ...base, forma: 'rombo', g: 30 };
}

function nomeDecoro(d) {
  if (d.tipo === 'testo') return '“' + (d.testo || '').slice(0, 16) + ((d.testo || '').length > 16 ? '…' : '') + '”';
  if (d.tipo === 'ornamento') return (ORNAMENTI[d.forma] || ORNAMENTI.rombo).t;
  return (TIPI_DECORO.find(t => t.v === d.tipo) || {}).t || d.tipo;
}

const DRINK_CONSIGLIATI = 6; // oltre questo numero sul telefono la pagina potrebbe dover scorrere

// Impostazioni predefinite (stato.predefinite): valgono per le pagine nuove, i drink nuovi
// e per "Rifai tutte le pagine". colore: 'alternati' (uno diverso per pagina) oppure un colore fisso.
const PREDEFINITE = { perPagina: 4, modello: 'colonna', foto: 'piccole', colore: 'alternati' };
const MODELLI_PRONTI = [
  { t: '1 drink per pagina, con foto', perPagina: 1, modello: 'centrato', foto: 'piccole' },
  { t: '3 drink, ognuno con foto', perPagina: 3, modello: 'colonna', foto: 'piccole' },
  { t: '4 drink in due colonne, con foto', perPagina: 4, modello: 'due-colonne', foto: 'piccole' },
  { t: '4 drink centrati, una foto grande', perPagina: 4, modello: 'centrato', foto: 'grande' },
  { t: '6 drink, solo testo', perPagina: 6, modello: 'colonna', foto: 'nessuna' }
];

function predefinite(stato) {
  return { ...PREDEFINITE, ...(stato && stato.predefinite) };
}

// Copertina (stato.copertina, dal 8/12): { mostra, sopra, sotto }. Prima pagina del menu dei clienti (non nella prova):
// pelle nera con cucitura, "sopra" in stampatello e "sotto" in corsivo in prospettiva, in oro. Non si traduce.
// Se il campo manca: mostra sì, "AUTENTICO", "Bistrot". mostra: false = niente copertina.
const COPERTINA = { mostra: true, sopra: 'AUTENTICO', sotto: 'Bistrot' };
function copertina(stato) {
  return { ...COPERTINA, ...(stato && stato.copertina) };
}

// Titolo della pagina: se il campo manca (pagine fatte prima) vale "Drink"; stringa vuota = nessun titolo
function titoloPagina(pg) {
  return pg && typeof pg.titolo === 'string' ? pg.titolo : 'Drink';
}

// ---------- Lingue del menu dei clienti ----------
// L'officina è sempre in italiano. Il menu dei clienti si legge in italiano, inglese, francese, spagnolo, tedesco.
// Si traducono descrizioni dei drink, titoli delle pagine e scritte (tranne quelle con nonTradurre: true);
// nomi dei drink e prezzi mai. Le traduzioni le fa Claude sul PC (traduci-claude.mjs) e stanno nel menu:
//   stato.traduzioni = { "<testo italiano>": { en, fr, es, de, mano: { en: true } } }
// (mano = corretta a mano nell'officina). Se una traduzione manca si vede l'italiano.
const LINGUE = [
  { v: 'it', t: 'Italiano', b: 'IT' }, { v: 'en', t: 'English', b: 'EN' }, { v: 'fr', t: 'Français', b: 'FR' },
  { v: 'es', t: 'Español', b: 'ES' }, { v: 'de', t: 'Deutsch', b: 'DE' }
];
const LINGUE_TRADOTTE = ['en', 'fr', 'es', 'de'];

function tradotto(stato, testo, lingua) {
  if (!testo || !lingua || lingua === 'it') return testo;
  const t = stato && stato.traduzioni && stato.traduzioni[String(testo).trim()];
  return (t && t[lingua]) || testo;
}

// Testi da tradurre presi da drink e pagine: [{ testo, tipo: 'descrizione' | 'titolo' | 'scritta', nomi }]
function testiDaTradurre(drink, pagine) {
  const nomi = drink.map(d => d.nome).filter(Boolean);
  const fuori = new Map();
  const metti = (testo, tipo) => { const t = String(testo || '').trim(); if (t && !fuori.has(t)) fuori.set(t, { testo: t, tipo, nomi }); };
  drink.forEach(d => metti(d.descrizione, 'descrizione'));
  pagine.forEach(p => {
    metti(titoloPagina(p), 'titolo');
    (p.decori || []).forEach(x => { if (x.tipo === 'testo' && !x.nonTradurre) metti(x.testo, 'scritta'); });
  });
  return [...fuori.values()];
}

// Scritte fisse del menu dei clienti
const TESTI_MENU = {
  'Menu in preparazione': { en: 'Menu coming soon', fr: 'Carte en préparation', es: 'Carta en preparación', de: 'Karte in Vorbereitung' },
  'Esempio': { en: 'Example', fr: 'Exemple', es: 'Ejemplo', de: 'Beispiel' },
  'Foto del drink': { en: 'Photo of the drink', fr: 'Photo de la boisson', es: 'Foto de la bebida', de: 'Foto des Getränks' },
  'Lingua': { en: 'Language', fr: 'Langue', es: 'Idioma', de: 'Sprache' },
  'Pagina precedente': { en: 'Previous page', fr: 'Page précédente', es: 'Página anterior', de: 'Vorherige Seite' },
  'Pagina successiva': { en: 'Next page', fr: 'Page suivante', es: 'Página siguiente', de: 'Nächste Seite' }
};
const testoMenu = (testo, lingua) => (TESTI_MENU[testo] && TESTI_MENU[testo][lingua]) || testo;

function nuovoId(prefisso) {
  return (prefisso || 'd') + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

function nuovoDrink() {
  return { id: nuovoId('d'), nome: '', descrizione: '', prezzo: '', foto: null, esempio: false };
}

// n = numero di pagine già presenti (serve per alternare i colori)
function nuovaPagina(n, pred) {
  pred = pred || PREDEFINITE;
  const colore = pred.colore && pred.colore !== 'alternati' ? pred.colore : COLORI[n % COLORI.length];
  return { id: nuovoId('p'), colore, modello: pred.modello, foto: pred.foto, fotoPagina: null, voci: [] };
}

function menuDiEsempio() {
  const drink = ESEMPI.map(e => ({ ...nuovoDrink(), nome: e.nome, descrizione: e.descrizione, esempio: true }));
  const pagina = nuovaPagina(0);
  pagina.voci = drink.map(d => ({ drink: d.id, dx: 0, dy: 0 }));
  return { versione: 2, drink, pagine: [pagina] }; // senza "aggiornato": una copia vera sul PC vince sempre
}

// Converte i menu della versione 1 (una pagina per drink) nella versione 2: 4 drink per pagina,
// colore della pagina preso dal primo drink.
function migra(s) {
  if (s.versione >= 2) return s;
  const drink = s.drink.map(d => ({
    id: d.id, nome: d.nome || '', descrizione: d.descrizione || '', prezzo: d.prezzo || '',
    foto: d.foto || null, esempio: !!d.esempio, ...(d.nascosto ? { nascosto: true } : {})
  }));
  const pagine = [];
  for (let i = 0; i < s.drink.length; i += 4) {
    const p = nuovaPagina(pagine.length);
    p.colore = s.drink[i].colore || p.colore;
    p.voci = s.drink.slice(i, i + 4).map(d => ({ drink: d.id, dx: 0, dy: 0 }));
    pagine.push(p);
  }
  return { versione: 2, ...(s.aggiornato ? { aggiornato: s.aggiornato } : {}), drink, pagine };
}

function menuValido(s) {
  return !!s && Array.isArray(s.drink) && s.drink.length > 0 && (!(s.versione >= 2) || Array.isArray(s.pagine));
}

function caricaMenu() {
  try {
    const s = JSON.parse(localStorage.getItem(CHIAVE));
    if (menuValido(s)) return migra(s);
  } catch (e) { /* dati non leggibili: si riparte dagli esempi */ }
  return menuDiEsempio();
}

function trovaDrinkIn(stato, id) { return stato.drink.find(d => d.id === id); }

function paginaDi(stato, idDrink) {
  return stato.pagine.find(p => p.voci.some(v => v.drink === idDrink)) || null;
}

// Voci che i clienti vedono (il drink esiste, non è nascosto e non è finito nel turno: vedi turno.html)
function vociVisibili(stato, pagina) {
  return pagina.voci.filter(v => { const d = trovaDrinkIn(stato, v.drink); return d && !d.nascosto && !d.finito; });
}

// Pagine che i clienti vedono: almeno un drink visibile, oppure la foto grande
function pagineVisibili(stato) {
  return stato.pagine.filter(p => vociVisibili(stato, p).length || (p.foto === 'grande' && p.fotoPagina));
}

// Salva sul telefono e (poco dopo) anche sul PC. Restituisce false se la memoria del browser è piena.
function scriviMenu(stato) {
  stato.aggiornato = Date.now();
  programmaInvioPC(stato);
  try { localStorage.setItem(CHIAVE, JSON.stringify(stato)); return true; }
  catch (e) { return false; }
}

// ---------- Copia del menu sul PC (dati/menu.json, tramite server-menu.mjs) ----------
// Avvisa la pagina con l'evento "menu-pc": { ok: true/false, quando }

let timerPC = null;
let statoDaInviare = null;
function programmaInvioPC(stato) {
  statoDaInviare = stato;
  clearTimeout(timerPC);
  timerPC = setTimeout(inviaAlPC, 1200);
}

function avvisaPC(ok) {
  window.dispatchEvent(new CustomEvent('menu-pc', { detail: { ok, quando: Date.now() } }));
}

async function inviaAlPC() {
  if (!statoDaInviare) return;
  const stato = statoDaInviare;
  try {
    const r = await fetch('/api/menu', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(stato)
    });
    if (!r.ok) throw new Error('risposta ' + r.status);
    if (statoDaInviare === stato) statoDaInviare = null;
    avvisaPC(true);
  } catch (e) {
    avvisaPC(false);
    clearTimeout(timerPC);
    timerPC = setTimeout(inviaAlPC, 30000); // riprova tra 30 secondi
  }
}

// Manda subito il menu al PC e aspetta la fine (prima di chiedere qualcosa a Claude)
async function inviaOraAlPC(stato) {
  statoDaInviare = stato;
  clearTimeout(timerPC);
  await inviaAlPC();
}

// All'apertura confronta telefono e PC: vince la copia modificata più di recente.
// Se vince il PC chiama alCambio(statoDelPC).
async function sincronizzaConPC(stato, alCambio) {
  let pc = null;
  try {
    const r = await fetch('/api/menu', { cache: 'no-store' });
    if (!r.ok) throw new Error('risposta ' + r.status);
    pc = await r.json();
  } catch (e) { avvisaPC(false); return; }
  if (pc && !menuValido(pc)) pc = null;
  if (pc) pc = migra(pc);
  const qui = stato.aggiornato || 0;
  if (pc && (pc.aggiornato || 0) > qui) {
    try { localStorage.setItem(CHIAVE, JSON.stringify(pc)); } catch (e) { /* memoria piena: resta in uso la copia del PC */ }
    avvisaPC(true);
    alCambio(pc);
  } else if (!pc || qui > (pc.aggiornato || 0)) {
    if (!stato.aggiornato) stato.aggiornato = Date.now();
    statoDaInviare = stato;
    inviaAlPC();
  } else {
    avvisaPC(true);
  }
}

// Colori del testo abbinati allo sfondo (dal 8/12): testo = descrizioni, ricetta, ombre, aggiunte;
// spicco = nome, prezzo e titolo della pagina. Per i colori della tavolozza gli abbinamenti sono scelti a mano;
// per gli altri si calcolano: crema o scuro con una punta del colore dello sfondo.
const ABBINAMENTI_TESTO = {
  '#1F4D3A': { testo: '#F1E9D6', spicco: '#D9B66C' }, // verde bottiglia: crema, oro
  '#6B1E2E': { testo: '#F3E3DC', spicco: '#E2B48A' }, // bordeaux: crema rosata, oro rosa
  '#1C2A44': { testo: '#E9E6DD', spicco: '#D4AF6A' }, // blu notte: avorio freddo, oro
  '#B7782E': { testo: '#2A1A0C', spicco: '#4A2410' }, // ambra whisky: marrone scuro, cioccolato
  '#155E63': { testo: '#E8F0EC', spicco: '#E0C27A' }, // ottanio: bianco verdino, ottone
  '#A8432B': { testo: '#FBEDE2', spicco: '#F2CF9A' }, // rosso Negroni: crema calda, pesca chiaro
  '#4A2545': { testo: '#F0E4EC', spicco: '#D9B27C' }, // prugna: crema rosata, oro
  '#EFE6D2': { testo: '#2B2622', spicco: '#6B1E2E' }  // avorio: quasi nero, bordeaux
};
function luminanza(hex) {
  const n = parseInt(String(hex).slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => {
    v /= 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function sfondoScuro(hex) { return luminanza(hex) <= 0.22; }
function mescola(a, b, quanto) { // quanto di b dentro a (0..1)
  const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16);
  const c = [16, 8, 0].map(s => Math.round(((x >> s) & 255) * (1 - quanto) + ((y >> s) & 255) * quanto));
  return '#' + c.map(v => v.toString(16).padStart(2, '0')).join('');
}
function abbinamentoTesto(hex) {
  const h = String(hex || '').toUpperCase();
  if (ABBINAMENTI_TESTO[h]) return ABBINAMENTI_TESTO[h];
  if (!/^#[0-9A-F]{6}$/.test(h)) return { testo: '#24201c', spicco: '#24201c' };
  return sfondoScuro(h)
    ? { testo: mescola('#f6f1ea', h, .10), spicco: mescola('#f6f1ea', h, .22) }
    : { testo: mescola('#24201c', h, .15), spicco: mescola('#24201c', h, .28) };
}
// Colore del testo per uno sfondo (usato da menu, officina e aggiunte)
function coloreTesto(hex) { return abbinamentoTesto(hex).testo; }
function coloreSpicco(hex) { return abbinamentoTesto(hex).spicco; }

// ---------- Foto sul PC (dati/foto/) ----------
// Nel menu una foto è un percorso tipo "foto/abc123.jpg". Se il PC non risponde, la foto resta
// per il momento dentro i dati (testo "data:...") e viene spostata sul PC più tardi.

const fotoSulTelefono = f => typeof f === 'string' && f.startsWith('data:');

async function mandaFotoAlPC(dataURL) {
  const blob = await (await fetch(dataURL)).blob();
  const r = await fetch('/api/foto', { method: 'POST', headers: { 'Content-Type': blob.type }, body: blob });
  if (!r.ok) throw new Error('risposta ' + r.status);
  return (await r.json()).percorso;
}

// Da file scelto a foto pronta per il menu: rimpicciolisce e prova a salvarla sul PC.
// Restituisce { foto, sulPC }.
async function fotoDaFile(file, max) {
  const dataURL = await preparaFoto(file, max);
  try { return { foto: await mandaFotoAlPC(dataURL), sulPC: true }; }
  catch (e) { return { foto: dataURL, sulPC: false }; }
}

// Sposta sul PC le foto rimaste nei dati. Restituisce quante ne ha spostate.
async function spostaFotoSulPC(stato) {
  let spostate = 0;
  const elementi = [...stato.drink.map(d => [d, 'foto']), ...stato.pagine.map(p => [p, 'fotoPagina'])];
  for (const [o, campo] of elementi) {
    if (!fotoSulTelefono(o[campo])) continue;
    try {
      const prima = o[campo];
      o[campo] = await mandaFotoAlPC(prima); spostate++;
      if (o.fotoOriginale === prima) o.fotoOriginale = o[campo]; // la foto originale (prima di togliere lo sfondo)
    }
    catch (e) { break; } // PC non raggiungibile: si riprova la prossima volta
  }
  return spostate;
}

// Rimpicciolisce la foto per non riempire la memoria del telefono
function preparaFoto(file, max) {
  max = max || 1000;
  return new Promise((ok, errore) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scala = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scala);
      c.height = Math.round(img.height * scala);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      ok(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); errore(new Error('immagine non leggibile')); };
    img.src = url;
  });
}
