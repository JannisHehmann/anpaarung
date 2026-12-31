// Datenbestand: Einlesen aus der PC-Version, lokale Speicherung auf dem Gerät, Sichern und Wiederherstellen.
// „herde“ kommt aus der PC-Version und ändert sich nur beim Einlesen. „eigenes“ sind alle Eingaben auf dem iPhone.
import {istSqlite, tabellen} from "./sqlite.js";
import {ergaenzen, pruefen, heuteText} from "./kern.js";
import {MERKMALE} from "./katalog.js";
import {einarbeiten, vereinen} from "./mlp.js";
import {anwenden} from "./herdenliste.js";

const FELDER = ["kennung", "art", "name", "stallnr", "hbnr", "geburt", "vater", "mutter", "muttervater", "mmv", "laktation", "kalbung", "besamung", "abgang", "anbieter", "preis", "gesext", "notiz", "verfuegbar", "betrieb", "rasse", "status", "leistung"];
export const FORMAT = "anpaarung-iphone";
export const leer = () => ({einst: null, bestand: [], anpaarungen: [], tier: {}, sicherung: null, geaendert: null});

// ----- Einlesen -----
/** Sicherungsdatei der PC-Version → {herde, eigenes} */
export function ausPc(u) {
  const db = tabellen(u);
  if (!db.hat("tiere") || !db.hat("werte")) throw new Error("Das ist keine Datei des Anpaarungsprogramms.");
  const tiere = new Map(), staende = new Map();
  for (const z of db.zeilen("tiere")) {
    const t = {};
    for (const f of FELDER) if (z[f] != null && z[f] !== "") t[f] = z[f];
    if (t.leistung) try { t.leistung = JSON.parse(t.leistung) } catch { delete t.leistung }
    // sehr alte Datenbanken führen die Rasse nur in der Notiz
    const m = !t.rasse && /\bRasse ([A-Z]{2,3})\b/.exec(t.notiz || "");
    if (m) t.rasse = m[1];
    t.w = {};
    tiere.set(t.kennung, t);
  }
  for (const {kennung, merkmal, zahl, text, sicherheit, quelle, stand} of db.zeilen("werte")) {
    const t = tiere.get(kennung);
    if (!t || !MERKMALE[merkmal]) continue;
    t.w[merkmal] = zahl ?? text;
    if (merkmal === "RZG") { t.zw = quelle; t.si = sicherheit }
    if (stand && zahl != null && !merkmal.startsWith("EIN_")) { if (!staende.has(kennung)) staende.set(kennung, []); staende.get(kennung).push([merkmal, stand]) }
  }
  for (const [k, l] of staende) {     // häufigster Stand gilt für das Tier, nur Abweichungen einzeln
    const n = {}; for (const [, s] of l) n[s] = (n[s] || 0) + 1;
    const t = tiere.get(k), st = t.st = Object.keys(n).sort((a, b) => n[b] - n[a] || (a < b ? 1 : -1))[0], ab = l.filter(x => x[1] !== st);
    if (ab.length) t.stm = Object.fromEntries(ab);
  }
  const eigenes = leer(), g = db.zeilen("einstellungen").find(z => z.schluessel === "zuchtziel");
  if (g) eigenes.einst = pruefen(ergaenzen(JSON.parse(g.wert)));
  eigenes.bestand = db.zeilen("bestand").map(({id, bulle, sperma, portionen, charge, preis, notiz}) => ({id, bulle, sperma, portionen, charge, preis, notiz}));
  eigenes.anpaarungen = db.zeilen("anpaarungen").map(({id, kuh, bulle, datum, sperma, notiz}) => ({id, kuh, bulle, datum, sperma: sperma ?? null, notiz}));
  const herde = {tiere: [...tiere.values()], angebote: db.zeilen("angebote"), ereignisse: db.zeilen("ereignisse")};
  return pruefeStand({herde, eigenes});
}

/** Datei jeder Art → {herde, eigenes, art, zeit} */
export function lesen(u) {
  if (istSqlite(u)) return {...ausPc(u), art: "pc", zeit: null};
  let d;
  try { d = JSON.parse(new TextDecoder().decode(u)) } catch { throw new Error("Diese Datei kann die App nicht lesen. Gebraucht wird eine Sicherung aus dieser App (.json) oder aus der PC-Version (.db).") }
  if (d?.format !== FORMAT || !d.herde || !d.eigenes) throw new Error("Das ist keine Sicherung dieser App.");
  if (d.version > 1) throw new Error("Die Sicherung stammt aus einer neueren Fassung der App.");
  const eigenes = {...leer(), ...d.eigenes};
  if (eigenes.einst) eigenes.einst = pruefen(ergaenzen(eigenes.einst));
  return {...pruefeStand({herde: d.herde, eigenes}), art: d.art || "app", zeit: d.zeit};
}
export function pruefeStand(d) {
  const {herde: h, eigenes: e} = d, l = [h.tiere, h.angebote, h.ereignisse, e.bestand, e.anpaarungen];
  if (!l.every(Array.isArray) || !h.tiere.every(t => t && typeof t.kennung === "string" && t.w && typeof t.w === "object") || !e.bestand.every(x => Number.isInteger(x.portionen) && x.portionen >= 0)) throw new Error("Die Datei ist unvollständig. Es wurde nichts geändert.");
  if (!h.tiere.some(t => t.art === "kuh") || !h.tiere.some(t => t.art === "bulle")) throw new Error("In der Datei stehen keine Kühe oder keine Bullen. Es wurde nichts geändert.");
  return d;
}

/** Neue Herde aus der PC-Version, eigene Eingaben bleiben. Jüngere Kalbungen aus der Datei gehen vor. */
export function nurHerde(neu, eigenes) {
  const da = new Map([...Object.keys({...neu.mlp?.n, ...neu.liste?.t}).map(k => [k, {}]), ...neu.tiere.map(t => [t.kennung, t])]), e = structuredClone(eigenes), weg = {bestand: 0, anpaarungen: 0};
  for (const [k, x] of Object.entries(e.tier)) {
    const t = da.get(k);
    if (!t) { delete e.tier[k]; continue }
    if (t.kalbung && "kalbung" in x && (x.kalbung || "") <= t.kalbung) { delete x.kalbung; delete x.laktation }
    if (t.kalbung && x.besamung && x.besamung <= t.kalbung || t.besamung && (x.besamung || "") <= t.besamung) delete x.besamung;
    if (!Object.keys(x).length) delete e.tier[k];
  }
  // Einträge zu Bullen oder Kühen, die es in der neuen Datei nicht mehr gibt, können nicht zugeordnet werden
  const b = e.bestand.length, a = e.anpaarungen.length;
  e.bestand = e.bestand.filter(x => da.has(x.bulle)); weg.bestand = b - e.bestand.length;
  e.anpaarungen = e.anpaarungen.filter(x => da.has(x.bulle) && da.has(x.kuh)); weg.anpaarungen = a - e.anpaarungen.length;
  return {eigenes: e, weg};
}

/** Nummer für einen neuen Eintrag; zwei Geräte vergeben nie dieselbe */
export const neueId = () => Date.now() * 1000 + Math.floor(Math.random() * 1000);
/** Einträge ohne passendes Tier in der Herde lassen sich nicht zuordnen */
export function nurBekannte(herde, e) {
  const da = new Set([...herde.tiere.map(t => t.kennung), ...Object.keys({...herde.mlp?.n, ...herde.liste?.t})]);
  return {...e, bestand: e.bestand.filter(x => da.has(x.bulle)), anpaarungen: e.anpaarungen.filter(x => da.has(x.bulle) && da.has(x.kuh)), tier: Object.fromEntries(Object.entries(e.tier).filter(([k]) => da.has(k)))};
}

/** Milchkontrollen und Herdenliste zweier Stände zusammenlegen; die neuere Liste gilt. Liefert basis unverändert, wenn sie schon alles enthält */
export function zusammenlegen(basis, andere) {
  const mlp = vereinen(basis.mlp, andere?.mlp), liste = (andere?.liste?.stand || "") > (basis.liste?.stand || "") ? andere.liste : basis.liste, mehr = (mlp?.berichte.length || 0) > (basis.mlp?.berichte.length || 0);
  return mehr || liste !== basis.liste ? {...basis, ...(mlp ? {mlp} : {}), ...(liste ? {liste} : {})} : basis;
}

/** Arbeitsfassung: Tiere mit den Änderungen vom iPhone, Vorrat, Angebote und Besamungen je Tier */
export function aufbau({herde, eigenes}) {
  const tiere = new Map(), bestand = new Map(), angebote = new Map(), ereignisse = new Map(), rein = (m, k, x) => { if (!m.has(k)) m.set(k, []); m.get(k).push(x) };
  const nichts = Object.fromEntries(FELDER.map(f => [f, null]));
  for (const t of herde.tiere) tiere.set(t.kennung, {...nichts, verfuegbar: 1, ...t});
  for (const x of eigenes.bestand) rein(bestand, x.bulle, x);
  for (const x of herde.angebote) rein(angebote, x.bulle, x);
  for (const x of herde.ereignisse) rein(ereignisse, x.kennung, x);
  /* Festgehaltenes zählt als Besamung */
  for (const x of eigenes.anpaarungen) if (!(ereignisse.get(x.kuh) || []).some(y => y.datum === x.datum && y.art === "Besamung")) rein(ereignisse, x.kuh, {kennung: x.kuh, art: "Besamung", datum: x.datum, bulle: x.bulle, bemerkung: "hier festgehalten"});
  for (const l of ereignisse.values()) l.sort((a, b) => a.datum < b.datum ? 1 : a.datum > b.datum ? -1 : 0);
  anwenden(tiere, ereignisse, herde.liste, {...nichts, verfuegbar: 1});
  for (const t of tiere.values()) if (eigenes.tier[t.kennung]) Object.assign(t, eigenes.tier[t.kennung]);
  if (herde.mlp) {
    einarbeiten(tiere, ereignisse, herde.mlp, {...nichts, verfuegbar: 1}, herde.liste?.stand);
    for (const t of tiere.values()) if (t.nurMlp) Object.assign(t, eigenes.tier[t.kennung]);
  }
  return {tiere, bestand, angebote, ereignisse, einst: ergaenzen(eigenes.einst)};
}

export function sicherungstext(d, zeit = new Date().toISOString()) { return JSON.stringify({format: FORMAT, version: 1, zeit, herde: d.herde, eigenes: {...d.eigenes, sicherung: zeit}}) }
export const dateiname = () => `Anpaarung-Sicherung-${heuteText()}.json`;

// ----- Speicher im Gerät (IndexedDB) -----
let dbp;
const oeffnen = () => dbp ??= new Promise((ok, nein) => {
  const a = indexedDB.open("anpaarung", 1);
  a.onupgradeneeded = () => a.result.createObjectStore("daten");
  a.onsuccess = () => { a.result.onclose = a.result.onversionchange = () => { a.result.close(); dbp = null }; ok(a.result) };
  a.onerror = () => { dbp = null; nein(a.error) };
});
async function vorgang(modus, fn) {
  const db = await oeffnen();
  return new Promise((ok, nein) => {
    const t = db.transaction("daten", modus, {durability: "strict"}), erg = fn(t.objectStore("daten"));
    t.oncomplete = () => ok(erg?.result); t.onerror = t.onabort = () => nein(new Error("Speichern auf dem Gerät ist fehlgeschlagen" + (t.error?.name === "QuotaExceededError" ? ": Der Speicher ist voll." : ".")));
  });
}
export async function laden() {
  const [herde, eigenes] = [await vorgang("readonly", s => s.get("herde")), await vorgang("readonly", s => s.get("eigenes"))];
  return herde ? {herde, eigenes: {...leer(), ...eigenes}} : null;
}
/** erst wenn dies fertig ist, gilt eine Eingabe als gespeichert */
export const eigenesSpeichern = e => vorgang("readwrite", s => { s.put(e, "eigenes") });
/** ganzen Bestand ersetzen; der bisherige bleibt als „vorher“ für ein Zurück erhalten */
export const ersetzen = (d, vorher) => vorgang("readwrite", s => { s.put(d.herde, "herde"); s.put(d.eigenes, "eigenes"); if (vorher) s.put(vorher, "vorher") });
export const vorher = () => vorgang("readonly", s => s.get("vorher"));
// Verbindung zum Abgleich; der Schlüssel bleibt auf diesem Gerät und steht in keiner Sicherung
export const verbindung = () => vorgang("readonly", s => s.get("abgleich"));
export const verbindungSpeichern = v => vorgang("readwrite", s => { v ? s.put(v, "abgleich") : s.delete("abgleich") });
export const mitVerbindung = (d, v, herdeNeu) => vorgang("readwrite", s => { if (herdeNeu) s.put(d.herde, "herde"); s.put(d.eigenes, "eigenes"); s.put(v, "abgleich") });
