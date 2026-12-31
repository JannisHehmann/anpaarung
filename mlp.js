// Milchkontrolle: Berichte sammeln, je Kuh auswerten und die Tiere einteilen (Zucht, Trägertier, Embryo/Fleischrasse, nur abmelken).
// Alles hängt an der Ohrmarke. Die genetische Rangfolge der Bullen wird hier nicht verändert.
import {rund, tage, monate} from "./kern.js";

export const leereMlp = () => ({stand: null, berichte: [], t: {}, l: {}, k: {}, b: {}, ab: {}, n: {}});
const nachDatum = (a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0;
const rein = (o, k, z, gleich) => { const l = o[k] ??= [], i = l.findIndex(x => gleich(x, z)); if (i >= 0) l[i] = z; else l.push(z); l.sort(nachDatum) };

/** Einen gelesenen Bericht aufnehmen. Derselbe Bericht zweimal ändert nichts, die Reihenfolge ist egal. */
export function aufnehmen(m, r) {
  const d = r.pruefung, neu = !m.berichte.includes(d);
  if (neu) { m.berichte.push(d); m.berichte.sort() }
  const juengster = !m.stand || d >= m.stand;
  if (juengster) { m.stand = d; m.n = {} }
  for (const [o, t] of Object.entries(r.tiere)) {
    if (t.milch != null) rein(m.t, o, [d, t.la ?? null, t.tage ?? null, t.milch, t.fett ?? null, t.eiweiss ?? null, t.zellen ?? null, t.harnstoff ?? null], (a, b) => a[0] === b[0]);
    const a = t.abg; if (a?.tage === 305) { const l = m.l[o] ??= []; const z = [a.la, a.tage, a.m, a.fp, a.fkg, a.ep, a.ekg, a.zz ?? null], i = l.findIndex(x => x[0] === a.la); if (i < 0) l.push(z); else if (juengster) l[i] = z; l.sort((x, y) => x[0] - y[0]) }
    const k = t.aktion;
    if (k?.datum && k.art === "K") rein(m.k, o, [k.datum, t.la, k.kalb ?? null, k.verlauf ?? null], (x, y) => x[0] === y[0]);
    if (k?.datum && k.art === "B") rein(m.b, o, [k.datum, k.bulle ?? null], (x, y) => x[0] === y[0]);
    if (t.abgang) { if (!m.ab[o] || m.ab[o][0] < t.abgang.datum) m.ab[o] = [t.abgang.datum, t.abgang.grund] }
    else if (juengster) m.n[o] = [t.stallnr ?? null, t.name ?? null, t.la ?? null, t.trocken ? 1 : 0];
  }
  return neu;
}
/** Zwei Sammlungen zusammenführen, die mit den jüngeren Berichten geht bei Unterschieden vor */
export function vereinen(a, b) {
  if (!a) return b; if (!b) return a;
  const [alt, neu] = (a.stand || "") <= (b.stand || "") ? [a, b] : [b, a], m = structuredClone(neu);
  m.berichte = [...new Set([...alt.berichte, ...neu.berichte])].sort();
  for (const [f, i] of [["t", 0], ["l", 0], ["k", 0], ["b", 0]]) for (const [o, l] of Object.entries(alt[f])) {
    const da = new Set((m[f][o] || []).map(z => z[i])), mehr = l.filter(z => !da.has(z[i]));
    if (mehr.length) m[f][o] = [...mehr, ...(m[f][o] || [])].sort(nachDatum);
  }
  for (const [o, x] of Object.entries(alt.ab)) if (!m.ab[o] || m.ab[o][0] < x[0]) m.ab[o] = x;
  return m;
}
/** Abgang laut MLP; eine Kuh, die danach wieder im Bericht steht, ist nicht weg */
export const abgangVon = (m, o) => { const x = m?.ab[o]; return x && !(o in m.n) && !(m.t[o] || []).some(z => z[0] > x[0]) ? {datum: x[0], grund: x[1]} : null };

/** Ergänzt die Arbeitsfassung der Herde: jüngere Kalbungen und Besamungen, Abgänge, frisch gekalbte Kühe, die in der Herdendatei noch fehlen */
export function einarbeiten(tiere, ereignisse, m, leerTier, listenstand = "") {   // eine Herdenliste, die jünger ist als der letzte Bericht, weiß besser, wer da ist
  if (!m?.stand) return;
  const erg = (k, art, datum, bulle) => { const l = ereignisse.get(k) || []; if (!l.some(x => x.datum === datum && (x.art === art || art === "Besamung" && x.art === "Natursprung"))) { l.push({kennung: k, art, datum, bulle: bulle || null, bemerkung: "MLP"}); l.sort((a, b) => a.datum < b.datum ? 1 : a.datum > b.datum ? -1 : 0); ereignisse.set(k, l) } };
  const spaeter = m.stand > listenstand; for (const [o, [nr, name, la]] of Object.entries(m.n)) {
    const t = tiere.get(o);
    if (la && (!t || t.art !== "kuh")) tiere.set(o, {...leerTier, w: {}, ...t, kennung: o, art: "kuh", stallnr: nr, name: t?.name ?? name, laktation: la, abgang: spaeter ? null : listenstand, nichtInListe: spaeter ? 0 : 1, nurMlp: 1});
  }
  const belegt = new Set([...tiere.values()].filter(t => t.art === "kuh" && !t.abgang && t.stallnr).map(t => String(t.stallnr)));
  for (const [o, t] of tiere) {
    if (t.art !== "kuh") continue;
    const nr = m.n[o]?.[0]; if (!t.stallnr && nr && !belegt.has(String(nr))) t.stallnr = nr;          // nur ergänzen, nie überschreiben
    for (const [d, , , ] of m.k[o] || []) erg(o, "Kalbung", d);
    for (const [d, b] of m.b[o] || []) erg(o, "Besamung", d, b);
    const k = (m.k[o] || []).at(-1);
    if (k && (!t.kalbung || k[0] > t.kalbung && tage(t.kalbung, k[0]) > 200)) { t.kalbung = k[0]; t.laktation = Math.max(k[1] || 1, t.laktation || 0) }
    const b = (m.b[o] || []).at(-1);
    if (b && b[0] > (t.kalbung || "") && b[0] > (t.besamung || "")) t.besamung = b[0];
    if (!t.abgang) { const a = abgangVon(m, o); if (a && t.inListe && a.datum <= listenstand) t.lkvAbgang = a.datum;   // die jüngere Herdenliste führt das Tier noch
      else if (a) { t.abgang = a.datum; t.abgangsgrund = a.grund } }
  }
}

// ----- Milchleistung im Vergleich zu gleich alten Kühen am gleichen Laktationstag -----
export const ecm = z => z[3] * (.38 * z[4] + .21 * z[5] + 1.05) / 3.28;
const klasse = la => Math.min(la, 3), zeit = d => Math.min(Math.max(d, 5), 400), form = d => { const t = zeit(d); return [1, Math.log(t), t, t * t / 1e4] };
function ausgleich(x, y) {                  // kleinste Quadrate mit vier Unbekannten
  const a = Array.from({length: 4}, () => Array(5).fill(0));
  x.forEach((z, i) => { for (let p = 0; p < 4; p++) { for (let q = 0; q < 4; q++) a[p][q] += z[p] * z[q]; a[p][4] += z[p] * y[i] } });
  for (let p = 0; p < 4; p++) {
    let s = p; for (let q = p; q < 4; q++) if (Math.abs(a[q][p]) > Math.abs(a[s][p])) s = q;
    [a[p], a[s]] = [a[s], a[p]]; if (Math.abs(a[p][p]) < 1e-9) return null;
    for (let q = 0; q < 4; q++) if (q !== p) { const f = a[q][p] / a[p][p]; for (let c = p; c < 5; c++) a[q][c] -= f * a[p][c] }
  }
  return a.map((z, p) => z[4] / z[p]);
}
const jahreZurueck = (d, n) => `${+d.slice(0, 4) - n}${d.slice(4)}`;
export const WIEDERHOLT = 1.17;             // Streuung innerhalb der Kuh zu Streuung zwischen Kühen, aus 15.800 eigenen Prüfungen bestimmt

/** Laktationskurven der eigenen Herde aus den letzten drei Jahren, dazu gute und schlechte Prüftage herausgerechnet */
export function kurven(m) {
  if (!m?.stand) return null;
  const ab = jahreZurueck(m.stand, 3), z = Object.values(m.t).flat().filter(x => x[0] > ab && x[1] && x[2] >= 5 && x[2] <= 305 && x[3] > 0 && x[4] > 0 && x[5] > 0);
  const y = z.map(x => Math.log(ecm(x))), f = z.map(x => form(x[2])), eff = new Map(z.map(x => [x[0], 0])), k = {};
  for (let i = 0; i < 6; i++) {
    for (const c of [1, 2, 3]) { const w = z.map((_, j) => j).filter(j => klasse(z[j][1]) === c); if (w.length < 60) return null; k[c] = ausgleich(w.map(j => f[j]), w.map(j => y[j] - eff.get(z[j][0]))); if (!k[c]) return null }
    const s = new Map(); let ges = 0;
    z.forEach((x, j) => { const a = s.get(x[0]) || [0, 0]; a[0] += y[j] - f[j].reduce((q, v, p) => q + v * k[klasse(x[1])][p], 0); a[1]++; s.set(x[0], a) });
    for (const [d, [a, n]] of s) { eff.set(d, a / n); ges += a / n }
    for (const d of eff.keys()) eff.set(d, eff.get(d) - ges / eff.size);
  }
  return {soll: (la, t) => Math.exp(form(t).reduce((q, v, p) => q + v * k[klasse(la)][p], 0)), eff, n: z.length};
}
/** Nur bis Tag 305: Danach bremst die neue Trächtigkeit die Milch, das ist keine schwache Leistung. */
/** Kennzahlen einer Kuh. milch: 100 = Herdenschnitt gleich alter Kühe; bei wenigen Prüfungen vorsichtig zum Schnitt hin gerechnet */
export function auswerten(m, kv, o, grenze = 200) {
  const t = m?.t[o] || [], e = {pruefungen: t.length, letzte: t.at(-1) || null, milch: null, milch_n: 0, zellen: [], hoch: 0, zellen_mittel: null, lakt: m?.l[o] || []};
  if (!t.length) return e;
  if (kv) {
    const la = t.at(-1)[1], v = t.filter(x => x[1] >= la - 1 && x[2] >= 5 && x[2] <= 305 && x[4] > 0 && x[5] > 0 && kv.eff.has(x[0])).slice(-12).map(x => Math.log(ecm(x) / kv.soll(x[1], x[2])) - kv.eff.get(x[0]));
    if (v.length) { e.milch_n = v.length; e.milch = rund(100 * Math.exp(v.reduce((a, b) => a + b, 0) / (v.length + WIEDERHOLT))) }
  }
  e.zellen = t.filter(x => x[6] != null && x[2] >= 5 && tage(x[0], m.stand) <= 400).slice(-6).map(x => [x[0], x[6]]);
  e.hoch = e.zellen.filter(x => x[1] > grenze).length;
  if (e.zellen.length) e.zellen_mittel = rund(Math.exp(e.zellen.reduce((a, x) => a + Math.log(Math.max(x[1], 5)), 0) / e.zellen.length));
  return e;
}

// ----- Einteilung -----
export const STUFE = {
  elite: {name: "Elite", text: "die besten Tiere, Kernzucht"},
  zucht: {name: "Zucht", text: "Regelzucht"},
  beobachten: {name: "Beobachten", text: "noch nicht entschieden oder schwächer"},
  abgang: {name: "Abgang", text: "zuchtuntauglich oder zum Verkauf"}
};
export const WOMIT = {
  milch: {name: "Milchbulle", text: "Kalb für die eigene Nachzucht, mit dem Bullen aus dem Herdenplan"},
  embryo: {name: "Embryo", text: "das Kalb zählt für Nachzucht oder Verkauf"},
  fleisch: {name: "Fleischrasse", text: "das Kalb geht weg und zählt nicht für die Nachzucht"},
  keine: {name: "Nicht belegen", text: "keine weitere Belegung"}
};
/** Eigene Festlegung; „einteilung“ ist die frühere Form mit nur einem Wert */
const FRUEHER = {zucht: {stufe: "zucht", womit: "milch"}, traeger: {womit: "embryo"}, fleisch: {womit: "fleisch"}, abmelken: {stufe: "abgang"}, verkauf: {stufe: "verkauf"}};
export function vonHand(t) {
  const f = FRUEHER[t.einteilung] || {}, s = t.stufe || f.stufe, w = t.womit || f.womit;
  return {stufe: STUFE[s] || s === "verkauf" ? s : null, womit: WOMIT[w] && !(s === "abgang" || s === "verkauf") ? w : null};
}
const dat = s => s.split("-").reverse().join("."), kom = x => String(x).replace(".", ",");

/** Untersucht tragend, sonst 60 Tage ohne neue Besamung */
const istTragend = (r, z) => z.tragend || !!z.belegt && tage(z.belegt, r.heute) >= 60;
/** Gründe gegen eine weitere Trächtigkeit. stufe 2: deutlich, reicht allein; stufe 1: mäßig, zwei davon reichen zusammen */
export function gruende(r, t, z, a) {
  const e = r.e.einteilung, g = [];
  if (t.zuchtstatus === "Bes.-Stopp") g.push({art: "liste", stufe: 2, text: "Besamungsstopp in deiner Herdenliste"});
  else if (t.zuchtstatus === "ZU") g.push({art: "liste", stufe: 2, text: "als ZU (zuchtuntauglich) in deiner Herdenliste"});
  if (!t.laktation) return g;
  const n = a.zellen.length, frisch = a.zellen.slice(-2).some(x => x[1] > e.zellen);
  const ztext = `Zellzahl bei ${a.hoch} von ${n} Prüfungen über ${e.zellen}.000`;
  if (a.hoch >= e.zellen_deutlich && frisch) g.push({art: "zellen", stufe: 2, text: ztext});
  else if (a.hoch >= e.zellen_maessig && a.zellen.at(-1)[1] > e.zellen)   // ist die letzte Prüfung wieder in Ordnung, ist es nicht dauerhaft
    g.push({art: "zellen", stufe: 1, text: ztext});
  if (a.milch != null && a.milch_n >= 3 && a.milch < e.milch_maessig) g.push({art: "milch", stufe: a.milch < e.milch_deutlich ? 2 : 1, text: `Milch ${100 - a.milch} % unter gleich alten Kühen (${a.milch_n} Prüfungen)`});
  const seit = z.belegt ? tage(z.belegt, r.heute) : null, haelt = istTragend(r, z);   // 60 Tage ohne neue Besamung: wahrscheinlich tragend
  if (!z.belegt && z.tage != null && z.tage > e.tage_maessig) g.push({art: "frucht", stufe: z.tage > e.tage_deutlich ? 2 : 1, text: `seit ${z.tage} Tagen gekalbt, keine Besamung eingetragen`});
  else if (z.besamungen >= e.bes_maessig) g.push({art: "frucht", stufe: z.besamungen >= e.bes_deutlich && !haelt ? 2 : 1, text: `${z.besamungen} Besamungen seit der Kalbung${z.tragend ? ", jetzt tragend" : haelt ? ", hält jetzt wahrscheinlich" : ""}`});
  return g;
}

/** Wie viele der vorhandenen Rinder in den nächsten zwei Jahren zum ersten Mal kalben. Ohne Belegung zählt das übliche Erstkalbealter der Herde */
export function aussicht(r, m, zustandVon) {
  const tag = 864e5, monat = 30.44 * tag, jetzt = Date.parse(r.heute), alter = [];
  for (const [o, l] of Object.entries(m?.k || {})) for (const [d, la] of l) { const g = r.tiere.get(o)?.geburt; if (la === 1 && g && jetzt - Date.parse(d) < 36 * monat) alter.push((Date.parse(d) - Date.parse(g)) / monat) }
  alter.sort((a, b) => a - b);
  const eka = alter.length >= 10 ? alter[alter.length >> 1] : 26, jahre = [0, 0];
  for (const t of r.aktive) {
    if (t.laktation || !t.geburt || r.gruppe(t) !== "Holstein" || ["ZU", "Bes.-Stopp"].includes(t.zuchtstatus)) continue;
    const g = Date.parse(t.geburt), z = zustandVon(t), k = z.belegt ? Date.parse(z.kalbt || z.belegt) + (z.kalbt ? 0 : 280) * tag : 0, wann = k > jetzt ? k : g + eka * monat;
    if (wann < jetzt && jetzt - g > 36 * monat) continue;                 // längst überfällig, damit ist nicht zu rechnen
    const i = Math.floor(Math.max(0, wann - jetzt) / (365.25 * tag)); if (i < 2) jahre[i]++;
  }
  const eigen = r.aktive.filter(t => t.laktation).length * r.e.wirtschaft.remontierung / 100;
  return {eka: rund(eka), eigen: rund(eigen), jahre: jahre.map(n => ({n, verkauf: rund(Math.max(0, n - eigen) / 12, 1)}))};
}

const MELKTAGE = [30, 60], SICHER = 60, plusTage = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
/** Index aus den Zuchtwerten der Eltern. Geeicht an den Tieren mit eigenen Werten: Dort zeigt sich, wie weit die Schätzung im Schnitt danebenliegt */
function schaetzer(r) {
  const roh = (t, w) => { const x = r.ergaenzt({...t, w})[0]; return r.abdeckung(x) >= 70 ? r.index(x) : null }, ab = [];
  for (const t of r.aktive) if (r.gruppe(t) === "Holstein" && r.abdeckung(t.w) >= 70) { const s = roh(t, {}); if (s != null) ab.push(s - r.index(t.w)) }
  const fehler = ab.length >= 20 ? ab.reduce((a, x) => a + x, 0) / ab.length : 0;
  return t => { const s = roh(t, t.w); return s == null ? null : rund(s - fehler, 1) };
}
/** Tragende Rinder und frische Färsen: Die besten nach Index, ersatzweise nach der Schätzung aus den Eltern, bleiben für den eigenen Bedarf dieses Zeitraums, von den übrigen gehen
 *  höchstens so viele in den Verkauf, wie gewünscht sind. Tiere ohne beides bleiben. Setzt x.gruppe */
function verkaufsplan(r, erg, eigen) {
  const ziel = r.e.einteilung.verkauf, jahre = (MELKTAGE[1] + 280 - SICHER) / 365.25, ende = plusTage(r.heute, 280 - SICHER), pool = []; let unsicher = 0;
  for (const x of erg) {
    const t = r.tiere.get(x.kennung), z = x.z;
    if (r.gruppe(t) !== "Holstein") continue;
    if (t.laktation === 1 && t.kalbung && z.tage >= 0 && z.tage <= MELKTAGE[1]) x.kalbt = t.kalbung;
    else if (!t.laktation && z.belegt) { const her = tage(z.belegt, r.heute); if (!istTragend(r, z)) unsicher++; else if (her <= 310) x.kalbt = z.kalbt || plusTage(z.belegt, 280) }
    if (x.kalbt > ende) x.kalbt = null;
    if (x.kalbt) pool.push(x);
  }
  const noetig = Math.ceil(eigen * jahre), wert = x => x.index ?? x.schaetz, frei = pool.filter(x => !x.hand.stufe && !x.hand.womit && !x.klaeren && wert(x) != null && x.gruppe !== "abmelken").sort((a, b) => wert(a) - wert(b) || (a.kennung < b.kennung ? -1 : 1));
  const hand = pool.filter(x => x.gruppe === "verkauf").length, n = Math.max(0, Math.min(pool.length - noetig, Math.round(ziel * 12 * jahre)) - hand);
  if (ziel) for (const x of frei.slice(0, n)) { x.gruppe = "verkauf"; x.vorschlag = true }
  return {bis: ende, pool: pool.length, noetig, unsicher, behalten: frei.filter(x => x.gruppe !== "verkauf").map(x => x.kennung), geschaetzt: pool.filter(x => x.index == null && x.schaetz != null).length, offen: pool.filter(x => wert(x) == null && x.gruppe !== "verkauf").map(x => x.kennung)};
}

/** ges: Ergebnis von gesext(), zustandVon: Kennung → zustand(). Zwei Fragen je Tier: welche Stufe (Zuchtstatus) und womit belegen. Dazu die Nachzuchtrechnung */
export function einteilen(r, m, zustandVon, ges) {
  const e = r.e.einteilung, w = r.e.wirtschaft, kv = kurven(m), sex = new Map(ges.tiere.map(x => [x.kennung, x]));
  const grenzeSex = Math.min(...ges.tiere.filter(x => x.gewaehlt).map(x => x.index), Infinity), melk = r.aktive.filter(t => t.laktation).length;
  // Der Sicherheitszuschlag gilt nur für den eigenen Bedarf: Fehlen Kälber, wird weniger verkauft
  const auf = 1 - Math.min(w.verluste, 99) / 100, roh = melk * w.remontierung / 100 / auf, bedarf = Math.max(0, roh * (1 + e.sicherheit / 100) + 12 * e.verkauf / auf - e.extern);
  const schaetze = schaetzer(r), jungbis = r.e.gesext.alter_min - 12;
  const erg = r.aktive.map(t => {
    const z = zustandVon(t), a = auswerten(m, kv, t.kennung, e.zellen), g = gruende(r, t, z, a), holstein = r.gruppe(t) === "Holstein";
    const x = {kennung: t.kennung, kuh: !!t.laktation, z, a, gruende: g, hinweise: [], index: holstein && r.abdeckung(t.w) >= 70 ? rund(r.index(t.w), 1) : null, rang: null, von: null, gruppe: null, hand: vonHand(t), deutlich: g.some(y => y.stufe === 2), kalb: 0};
    // Ein sehr gutes Tier, dem nur eine Besamung im Datenbestand fehlt, ist eher eine Lücke als ein Abgang; ebenso widersprüchliche Vermerke
    const arten = new Set(g.map(y => y.art));
    if (x.index >= e.elite && arten.size === 1 && arten.has("frucht") && !z.belegt) x.klaeren = "Genetisch sehr gut, aber keine Besamung eingetragen. Bitte klären";
    else if (/MAST|ZU/i.test(t.vermerk || "") && !arten.has("liste")) x.klaeren = `In deiner Herdenliste als „${t.vermerk}“ vermerkt, der Zuchtstatus ist aber noch „Zucht“. Bitte klären`;
    if ((x.deutlich || g.length >= 2) && !x.klaeren) x.gruppe = "abmelken";
    // Ohne eigene Zuchtwerte: Schätzung aus den Eltern, sie zählt nur für die Reihenfolge beim Verkauf
    if (holstein && x.index == null) x.schaetz = schaetze(t);
    if (x.hand.stufe === "abgang") x.gruppe = "abmelken"; else if (x.hand.stufe === "verkauf") x.gruppe = "verkauf"; else if (x.hand.stufe || x.hand.womit) x.gruppe = null;
    return x;
  });
  const reihe = erg.filter(x => x.index != null).sort((a, b) => b.index - a.index || (a.kennung < b.kennung ? -1 : 1));
  reihe.forEach((x, i) => { x.rang = i + 1; x.von = reihe.length });
  const verkauf = verkaufsplan(r, erg, melk * w.remontierung / 100);
  // ----- Stufe -----
  for (const x of erg) {
    const t = r.tiere.get(x.kennung), g = x.gruende, sagt = g.map(y => y.text).join("; "), rang = x.rang ? `Rang ${x.rang} von ${x.von}` : "";
    const setze = (s, satz) => { x.stufe = s; x.satz = satz };
    if (x.gruppe === "abmelken") setze("abgang", sagt);
    else if (x.gruppe === "verkauf") x.index != null || x.hand.stufe ? setze("abgang", `${rang || "Verkauf"}, für die eigene Herde sind bessere Färsen da`) : (x.kandidat = true, setze("beobachten", "Verkaufskandidat: nach den Eltern eher schwächer, eigene Zuchtwerte fehlen. Vor dem Verkauf untersuchen lassen"));
    else if (x.klaeren) setze("beobachten", x.klaeren);
    else if (r.gruppe(t) !== "Holstein") setze("beobachten", `Rasse ${t.rasse}, kein Vergleich mit Holstein-Zuchtwerten`);
    else if (x.index == null) setze("beobachten", (r.abdeckung(t.w) >= .5 ? `Nur ${rund(r.abdeckung(t.w))} % der Zuchtwerte bekannt` : "Keine Zuchtwerte bekannt") + (sagt ? "; " + sagt : ""));
    else if (g.some(y => y.art !== "frucht") || !x.z.belegt && g.length || x.z.besamungen >= e.bes_deutlich) setze("beobachten", `${rang}; ${sagt || x.z.besamungen + " Besamungen"}`);
    else if (x.index < e.zucht_ab) setze("beobachten", `${rang}, genetisch schwächer`);
    else setze(x.index >= e.elite && /genomisch/.test(t.zw || "") ? "elite" : "zucht", rang + (sagt ? "; " + sagt : ""));
    if (x.hand.stufe) { x.stufe = x.hand.stufe === "verkauf" ? "abgang" : x.hand.stufe; x.satz = "Von dir festgelegt" + (rang ? `, ${rang}` : "") }
    if (x.stufe === "abgang") x.womit = "keine"; else if (x.kandidat) x.womit = "keine"; else if (x.klaeren && !x.hand.stufe) x.womit = "keine";
    if (x.hand.womit) x.womit = x.hand.womit;
  }
  // ----- Womit belegen -----
  // Erwartete Kuhkälber je Tier und Jahr; Rinder zählen, wenn sie in den nächsten zwölf Monaten belegt werden können
  const bald = x => x.kuh || (x.z.alter ?? 99) >= jungbis, jeEmbryo = e.embryo_tragend / 100 * e.embryo_weiblich / 100;
  const kaelber = x => {
    if (!bald(x)) return 0;
    const s = sex.get(x.kennung), jung = !x.kuh && (x.z.alter ?? 99) < r.e.gesext.alter_min;
    const sx = s?.gewaehlt || jung && r.e.gesext.faersen && !r.e.gesext.gesperrt.includes(x.kennung) && x.index >= grenzeSex;
    return (x.kuh ? w.kalbungen : 100 - w.verluste) / 100 * (sx ? w.weiblich_gesext : w.weiblich_konv) / 100;
  };
  // Trägertiere: zuerst freie Rinder, die ältesten vorn, dann freie Kühe, zuletzt schon belegte Tiere für die nächste Belegung
  const rzr = x => { const v = r.tiere.get(x.kennung).w.RZR; return typeof v === "number" ? v : null };
  const traegt = x => !x.womit && bald(x) && !(rzr(x) < 95 && rzr(x) != null) && (!x.kuh || !x.gruende.length && x.z.besamungen < 3);
  const folge = (a, b) => !!a.z.belegt - !!b.z.belegt || a.kuh - b.kuh || (a.kuh ? 0 : (b.z.alter ?? 0) - (a.z.alter ?? 0)) || (a.index ?? 0) - (b.index ?? 0) || (a.kennung < b.kennung ? -1 : 1);
  const gesetzt = erg.filter(x => x.womit === "embryo").length, frei = Math.max(0, e.embryonen - gesetzt), warten = erg.filter(x => x.stufe === "beobachten" && traegt(x)).length;
  // Mehr Embryonen als passende Tiere: Die übrigen gehen als zweiter Versuch auf Tiere, die vom ersten nicht tragend wurden
  const zweite = n => Math.min(Math.max(0, e.embryonen - n), Math.floor(n * (1 - Math.min(e.embryo_tragend, 100) / 100))), n0 = gesetzt + Math.min(frei, warten);
  const sollMilch = bedarf - (n0 + zweite(n0)) * jeEmbryo;
  let summe = 0, grenze = null; const milch = x => { x.womit = "milch"; summe += x.kalb = kaelber(x) };
  for (const x of erg) if (x.womit === "milch" || !x.womit && (x.stufe === "elite" || x.stufe === "zucht" && x.hand.stufe)) milch(x);
  for (const x of reihe) if (x.stufe === "zucht" && !x.womit && summe < sollMilch) { milch(x); grenze = x.index }
  for (const x of erg.filter(traegt).sort((a, b) => (a.stufe === "zucht") - (b.stufe === "zucht") || folge(a, b)).slice(0, frei)) x.womit = "embryo";
  const traeger = erg.filter(x => x.womit === "embryo").length, nochmal = zweite(traeger);
  let ausEmbryo = 0; for (const x of erg) { if (x.womit === "embryo") ausEmbryo += x.kalb = jeEmbryo * (1 + nochmal / traeger); x.womit ??= "fleisch" }
  // Zum Vergleich: So viele Mütter reichen, wenn alle Zuchttiere gesextes Sperma bekommen
  let gesext_alle = 0, s2 = 0;
  for (const x of reihe) if (x.womit === "milch") { if (s2 >= bedarf - ausEmbryo) break; s2 += bald(x) ? (x.kuh ? w.kalbungen : 100 - w.verluste) / 100 * w.weiblich_gesext / 100 : 0; gesext_alle++ }
  for (const x of erg) {
    if (x.stufe === "abgang" && x.gruppe === "abmelken" && x.rang && x.rang <= reihe.length * .1) x.hinweise.push("Genetisch unter den besten 10 % der Herde: Vor dem Abgang überlegen, ob du Embryonen gewinnen willst.");
    if (x.stufe === "elite" && x.rang <= 10) x.hinweise.push(`Rang ${x.rang} der Herde: auch als Spendertier für Embryonen interessant.`);
    if (x.womit === "fleisch" && x.stufe === "zucht") x.hinweise.push("Der Bedarf an Kuhkälbern ist mit besseren Tieren schon gedeckt.");
    if (x.womit === "fleisch" && rzr(x) != null && rzr(x) < 95) x.hinweise.push(`Töchterfruchtbarkeit RZR ${kom(rzr(x))}: für Embryonen eher zweite Wahl.`);
    if (x.stufe === "beobachten" && x.index == null && r.gruppe(r.tiere.get(x.kennung)) === "Holstein" && !x.kandidat) x.hinweise.push("Eine genomische Untersuchung klärt, ob das Tier in die Zucht gehört.");
    const tragend = istTragend(r, x.z), wt = x.z.tragend ? "Tragend" : "Wahrscheinlich tragend";
    x.wann = x.gruppe === "abmelken" ? tragend ? wt + ": nach dieser Kalbung nicht mehr belegen" : x.z.belegt ? `Zuletzt am ${dat(x.z.belegt)} belegt: nicht noch einmal belegen` : x.kuh ? "Jetzt nicht mehr belegen" : "Nicht mehr belegen: mästen oder verkaufen"
      : x.womit === "keine" && x.gruppe !== "verkauf" ? "Vor der nächsten Belegung klären"
      : x.z.belegt ? `${x.z.tragend ? "Tragend, belegt" : "Belegt"} am ${dat(x.z.belegt)}, gilt für die nächste Belegung` : !x.kuh && x.z.alter != null && x.z.alter < r.e.gesext.alter_min ? `${x.z.alter} Monate alt, gilt ab ${r.e.gesext.alter_min} Monaten` : "Gilt für die nächste Belegung";
    if (x.gruppe === "verkauf") x.wann = !x.kalbt ? "Von dir zum Verkauf vorgesehen" : x.kuh ? `Gekalbt am ${dat(x.kalbt)}, verkaufen bis etwa ${dat(plusTage(x.kalbt, MELKTAGE[1]))}` : `Kalbt etwa am ${dat(x.kalbt)}, Verkauf etwa ${dat(plusTage(x.kalbt, MELKTAGE[0]))} bis ${dat(plusTage(x.kalbt, MELKTAGE[1]))}`;
  }
  const zahl = {verkauf: erg.filter(x => x.gruppe === "verkauf").length};
  for (const k in STUFE) zahl[k] = erg.filter(x => x.stufe === k).length;
  for (const k in WOMIT) zahl[k] = erg.filter(x => x.womit === k).length;
  summe += ausEmbryo;
  return {tiere: erg, von: new Map(erg.map(x => [x.kennung, x])), zahl, verkauf, melk, ziel: w.remontierung, roh: rund(roh), bedarf: rund(bedarf), erwartet: rund(summe), ausEmbryo: rund(ausEmbryo), nochmal, uebrig: Math.max(0, e.embryonen - traeger - nochmal), gesext_alle, verkaufbar: Math.max(0, rund((summe + e.extern - roh * (1 + e.sicherheit / 100)) * auf / 12, 1)), reicht: summe >= bedarf - .5, grenze, kurven: kv};
}
