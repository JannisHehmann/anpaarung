// Abgleich zwischen Geräten über ein privates GitHub-Projekt des Benutzers. Ohne Einrichtung wird nichts übertragen.
// Zwei Dateien: herde.json (Stand vom PC, der jüngere gilt) und eigenes.json (Eingaben, werden zusammengeführt).
const API = "https://api.github.com/", PROJEKT = "anpaarung-daten";
export const PROJEKTNAME = PROJEKT;

// ----- Zusammenführen -----
const objekt = x => x !== null && typeof x === "object" && !Array.isArray(x);
export function gleich(a, b) {
  if (a === b) return true;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((x, i) => gleich(x, b[i]));
  if (!objekt(a) || !objekt(b)) return false;
  const k = Object.keys(a).filter(x => a[x] !== undefined), l = Object.keys(b).filter(x => b[x] !== undefined);
  return k.length === l.length && k.every(x => gleich(a[x], b[x]));
}
// Gewichte müssen zusammen 100 % ergeben und Skalen gehören zusammen, deshalb nur als Ganzes
const GANZ = new Set(["gewichte", "teile", "skala", "grenze"]);
const mitId = l => Array.isArray(l) && l.every(x => objekt(x) && "id" in x);
/** b: gemeinsamer Ausgangsstand, l: hier, f: anderes Gerät. Haben beide dasselbe Feld geändert, gilt die jüngere Seite. */
function drei(b, l, f, lokalJuenger, name = "") {
  if (gleich(l, f) || gleich(b, f)) return l;
  if (gleich(b, l)) return f;
  const jung = lokalJuenger ? l : f;
  if (l === undefined || f === undefined || GANZ.has(name)) return jung;
  if (name === "portionen" && [b, l, f].every(Number.isInteger)) return Math.max(0, l + f - b);    // Entnahmen beider Geräte zählen
  if (objekt(l) && objekt(f)) {
    const erg = {}, von = objekt(b) ? b : {};
    for (const k of new Set([...Object.keys(f), ...Object.keys(l)])) {
      const x = drei(von[k], l[k], f[k], lokalJuenger, name === "skalen" ? "skala" : name === "grenzen" ? "grenze" : k);
      if (x !== undefined) erg[k] = x;
    }
    return erg;
  }
  if (mitId(l) && mitId(f)) {
    const von = new Map((mitId(b) ? b : []).map(x => [x.id, x])), hier = new Map(l.map(x => [x.id, x])), dort = new Map(f.map(x => [x.id, x]));
    return [...new Set([...dort.keys(), ...hier.keys()])].map(i => drei(von.get(i), hier.get(i), dort.get(i), lokalJuenger)).filter(x => x !== undefined);
  }
  if ((name === "bevorzugt" || name === "gesperrt") && Array.isArray(l) && Array.isArray(f)) {
    const v = new Set(b || []);
    return [...new Set([...f, ...l])].filter(x => v.has(x) ? l.includes(x) && f.includes(x) : true);
  }
  return jung;
}
export function zusammen(basis, lokal, fern) {
  const l = (lokal.geaendert || "") >= (fern.geaendert || ""), e = drei(basis || {}, lokal, fern, l);
  e.geaendert = [lokal.geaendert, fern.geaendert].filter(Boolean).sort().pop() ?? null;
  e.sicherung = [lokal.sicherung, fern.sicherung].filter(Boolean).sort().pop() ?? null;
  return e;
}

// ----- Verbindung -----
export class Fehler extends Error { constructor(text, art) { super(text); this.art = art } }
async function ruf(z, pfad, {roh, ...o} = {}) {
  let a;
  try { a = await fetch(API + pfad, {...o, cache: "no-store", headers: {Authorization: "Bearer " + z.schluessel, Accept: roh ? "application/vnd.github.raw+json" : "application/vnd.github+json", ...(o.body ? {"Content-Type": "application/json"} : {})}}) }
  catch { throw new Fehler("Keine Verbindung. Der Abgleich wird nachgeholt, sobald du wieder Internet hast.", "netz") }
  if (a.ok) return roh ? a.text() : a.json();
  if (a.status === 401) throw new Fehler("GitHub nimmt den Schlüssel nicht an. Er ist abgelaufen oder wurde gelöscht. Bitte neu verbinden.", "schluessel");
  if (a.status === 404) throw new Fehler("Nicht gefunden", "fehlt");
  if (a.status === 409 || a.status === 422) throw new Fehler("Zwei Geräte haben gleichzeitig gespeichert.", "konflikt");
  if (a.status === 403 || a.status === 429) throw new Fehler("GitHub lehnt den Zugriff ab. Der Schlüssel braucht für das Projekt das Recht „Contents: Read and write“.", "recht");
  throw new Fehler(`GitHub ist gerade nicht erreichbar (${a.status}). Der Abgleich wird nachgeholt.`, "netz");
}
const base64 = t => { const u = new TextEncoder().encode(t); let s = ""; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s) };

/** Prüft Schlüssel und Projekt; ein öffentliches Projekt wird abgelehnt */
export async function pruefeZugang(schluessel) {
  const z = {schluessel: schluessel.trim()};
  if (!/^[\w-]{20,}$/.test(z.schluessel)) throw new Fehler("Das ist kein vollständiger Schlüssel. Er beginnt mit „github_pat_“.");
  z.ort = (await ruf(z, "user")).login + "/" + PROJEKT;
  let p;
  try { p = await ruf(z, "repos/" + z.ort) } catch (x) { throw x.art === "fehlt" ? new Fehler(`Der Schlüssel sieht das Projekt „${PROJEKT}“ nicht. Ist es angelegt und beim Schlüssel ausgewählt?`) : x }
  if (p.private !== true) throw new Fehler(`Das Projekt „${PROJEKT}“ ist öffentlich. Stell es auf GitHub zuerst auf privat, sonst könnte jeder deine Herde sehen.`);
  return z;
}
/** Kennungen der beiden Dateien im Projekt, leer solange noch nichts übertragen wurde */
export async function uebersicht(z) {
  try { return Object.fromEntries((await ruf(z, `repos/${z.ort}/contents`)).map(x => [x.name, x.sha])) }
  catch (x) { if (x.art !== "fehlt") throw x; await ruf(z, "repos/" + z.ort).catch(y => { throw y.art === "fehlt" ? new Fehler("Das Projekt für den Abgleich gibt es nicht mehr.", "schluessel") : y }); return {} }
}
export async function holen(z, sha) { const d = JSON.parse(await ruf(z, `repos/${z.ort}/git/blobs/${sha}`, {roh: true})); if (!objekt(d)) throw new Fehler("Die Datei im Abgleich ist beschädigt."); return d }
export async function ablegen(z, name, d, sha, text) {
  return (await ruf(z, `repos/${z.ort}/contents/${name}`, {method: "PUT", body: JSON.stringify({message: text, content: base64(JSON.stringify(d)), ...(sha ? {sha} : {})})})).content.sha;
}
