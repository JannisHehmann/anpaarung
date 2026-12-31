// Herdenliste (Excel) aus dem Herdenprogramm: sagt, welche Tiere da sind, wo sie stehen, ob sie tragend sind und ob sie noch zur Zucht sollen.
// Sie liegt neben der Herde und wird beim Aufbau darübergelegt, wie die Milchkontrollen. Zugeordnet wird nur über die Ohrmarke.
import {blatt, xlsDatum} from "./xls.js";
import {kennung} from "./kern.js";
const ART = {geburt: "Geburt|Datum", stallnr: "Tier|Stallnr.", name: "Tier|Name", laktation: "Laktation|Lakt.", geschlecht: "Daten|Geschlecht", rasse: "Daten|Rasse", zucht: "Daten|Zuchtstatus", ort: "Ort|Gr. Name", aufzucht: "Ort|AE Name",
  kalbung: "Kalbung|Datum", besamung: "Belegung|Datum", nr: "Belegung|Nr.", bulle: "Belegung|Bulle", tu: "TU|Befund", tudatum: "TU|Datum", kalbt: "Termine|vor. Kalb.", trocken: "Laktation|Trocken", vorige: "vl. Belegung|Datum", vorbulle: "vl. Belegung|Bulle",
  mutter: "Abstammung|Mutter", vater: "Abstammung|Vater", muttervater: "Abstammung|M-Vater", mlp: "MLP|Datum", vermerk: "NKZ|Status"};
const PFLICHT = ["geburt", "laktation", "geschlecht", "rasse", "kalbung", "besamung"], DATUM = new Set(["geburt", "kalbung", "besamung", "tudatum", "kalbt", "trocken", "vorige", "mlp"]);
/** „10.267565  Surfer“ → „Surfer 267565“; der Platzhalter für Embryonen ist kein Vater */
const bulle = s => { const m = /^([\d. ]+?)\s{2,}(.+)$/.exec(String(s || "").trim()); if (!m) return s ? String(s).trim() : null; if (/^ET\b/.test(m[2])) return null; const z = m[1].replace(/\D/g, ""); return z.length === 8 ? `${m[2]} ${z.slice(2)}` : m[2] };

export function listeLesen(u) {
  const {zeilen: z, ab1904} = blatt(u), k = z.findIndex(r => r.includes("Ohr vollst.")), sp = {};
  if (k < 1) throw new Error("Das ist keine Herdenliste. Gebraucht wird die Liste mit der Spalte „Ohr vollst.“.");
  let gruppe = ""; for (let i = 0; i < z[k].length; i++) { gruppe = z[k - 1][i] || gruppe; const n = `${gruppe}|${z[k][i]}`; if (!(n in sp)) sp[n] = i }
  const fehlt = PFLICHT.filter(f => !(ART[f] in sp)); if (fehlt.length) throw new Error("In der Herdenliste fehlen Spalten: " + fehlt.map(f => ART[f].replace("|", " → ")).join(", "));
  const t = {}; let stand = "", maennlich = 0, unklar = 0;
  for (const r of z.slice(k + 1)) {
    const roh = String(r[sp["Tier|Ohr vollst."]] || "").trim(); if (!roh) continue;
    const o = kennung(roh); if (!o) { unklar++; continue }
    const x = {}; for (const f in ART) { let v = r[sp[ART[f]]]; if (DATUM.has(f)) v = xlsDatum(v, ab1904); else if (typeof v === "string") v = v.trim(); if (v !== "" && v != null) x[f] = v }
    if (x.geschlecht !== "w") { maennlich++; continue }
    delete x.geschlecht; x.laktation = Math.round(x.laktation || 0); if (x.stallnr != null) x.stallnr = String(x.stallnr);
    // Kälber führt das Programm mit der langen Ohrnummer als Stallnummer, das ist keine
    if (!x.laktation && x.stallnr?.length > 4) delete x.stallnr;
    for (const f of ["vater", "muttervater"]) if (x[f]) { const b = bulle(x[f]); if (b) x[f] = b; else delete x[f] }
    for (const f of ["geburt", "kalbung", "besamung", "tudatum", "mlp"]) if (x[f] > stand) stand = x[f];
    t[o] = x;
  }
  if (Object.keys(t).length < 5) throw new Error("In der Herdenliste stehen keine Kühe.");
  return {stand, t, maennlich, unklar};
}

/** Legt die Liste über die Arbeitsfassung. Leere Felder der Liste löschen nichts, nur Status und Bestand gelten so, wie sie dort stehen */
export function anwenden(tiere, ereignisse, liste, leerTier) {
  if (!liste?.stand) return;
  const endung = new Map(), rein = (e, k) => { if (!endung.has(e)) endung.set(e, new Set()); endung.get(e).add(k) };
  for (const [k, t] of tiere) if (t.art !== "bulle") rein(k.slice(-5), k); for (const k in liste.t) rein(k.slice(-5), k);
  const geboren = k => liste.t[k]?.geburt || tiere.get(k)?.geburt || "";
  const mutter = (x, k) => { const l = [...endung.get(String(x.mutter || "").padStart(5, "0")) || []].filter(m => m !== k && (!geboren(m) || Date.parse(x.geburt) - Date.parse(geboren(m)) > 500 * 864e5)); return l.length === 1 ? l[0] : null };
  const erg = (k, datum, b) => { if (!datum) return; const l = ereignisse.get(k) || []; if (l.some(y => y.datum === datum && (y.art === "Besamung" || y.art === "Natursprung"))) return; l.push({kennung: k, art: "Besamung", datum, bulle: b || null, bemerkung: "Herdenliste"}); l.sort((a, c) => a.datum < c.datum ? 1 : a.datum > c.datum ? -1 : 0); ereignisse.set(k, l) };
  for (const [k, x] of Object.entries(liste.t)) {
    const a = tiere.get(k), t = a || {...leerTier, w: {}, kennung: k}, alt = a && a.art === "kuh" && (a.kalbung || "") > liste.stand;
    t.art = "kuh"; t.abgang = null; t.inListe = 1; t.rasse = x.rasse || t.rasse; t.geburt ||= x.geburt || null; t.name ||= x.name || null; t.vater ||= x.vater || null; t.muttervater ||= x.muttervater || null; t.mutter ||= mutter(x, k);
    if (x.stallnr) t.stallnr = x.stallnr;
    if (!alt) { t.laktation = x.laktation; t.kalbung = x.laktation ? x.kalbung || t.kalbung : null; t.besamung = x.besamung || null; if (x.nr) t.besamung_nr = Math.round(x.nr) }
    t.ort = x.ort || null; t.zuchtstatus = x.zucht || null; t.vermerk = x.vermerk || null; t.kalbt = x.kalbt || null; t.trocken = x.trocken || null;
    if (/^TU[+-]$/.test(x.tu || "") && x.tudatum && (!x.besamung || x.tudatum > x.besamung)) { t.tu = x.tu[2]; t.tudatum = x.tudatum }
    if (!a) tiere.set(k, t);
    erg(k, x.vorige, x.vorbulle); erg(k, x.besamung, /^ET /.test(x.bulle || "") ? "Embryo" : x.bulle);
  }
  for (const t of tiere.values()) if (t.art === "kuh" && !t.abgang && !t.inListe && !((t.geburt || "") > liste.stand)) { t.abgang = liste.stand; t.nichtInListe = 1 }
}

/** Was sich durch eine Liste ändert; vorher und nachher sind Arbeitsfassungen */
export function vergleich(vorher, nachher) {
  const da = m => new Set([...m.values()].filter(t => t.art === "kuh" && !t.abgang).map(t => t.kennung)), a = da(vorher), b = da(nachher);
  return {neu: [...b].filter(k => !a.has(k)), weg: [...a].filter(k => !b.has(k)), da: b.size, vorher: a.size, lkvWeg: [...nachher.values()].filter(t => t.lkvAbgang && !t.abgang).map(t => t.kennung)};
}
/** Eigene Änderungen, die älter sind als der Stand der Liste, sollen ihn nicht überdecken */
export function bereinigt(eigenes, liste) {
  const e = structuredClone(eigenes);
  for (const [k, x] of Object.entries(e.tier)) { const l = liste.t[k]; if (!l) continue; if (l.kalbung && "kalbung" in x && (x.kalbung || "") <= l.kalbung) { delete x.kalbung; delete x.laktation } if (l.besamung && (x.besamung || "") <= l.besamung) delete x.besamung; if (l.stallnr) delete x.stallnr; if (!Object.keys(x).length) delete e.tier[k] }
  return e;
}
