// Rechenkern: Übertragung von berechnung.py, abstammung.py und den Zielbereichen aus anzeige.py der PC-Version 2.
// Gleiche Formeln, gleiche Texte; werkzeug/vergleich.mjs prüft die Übereinstimmung an der ganzen Herde.
import {MERKMALE, DEFEKTE, NUMERISCH, STANDARD, EINSTUFUNG, SICHER, LAND, EXTREME, RZE_OPTIMUM, OHNE_ZIEL, GRUPPEN} from "./katalog.js";

// ----- Hilfen -----
/** rundet wie Python: genau in der Mitte zur geraden Ziffer */
export function rund(x, n = 0) {
  const f = 10 ** n, y = x * f;
  if (Math.abs(y % 1) === 0.5 && Number.isInteger(x * 2 ** (n + 1))) {
    const u = Math.floor(y);
    return (u % 2 ? u + 1 : u) / f + 0;
  }
  return +x.toFixed(n) + 0;
}
export const zahlText = x => rund(x, 1).toFixed(1).replace(/\.0$/, "").replace(".", ",");
const istZahl = x => typeof x === "number";
export const heuteText = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}` };
export const tage = (von, bis) => Math.round((Date.parse(bis.slice(0, 10)) - Date.parse(von.slice(0, 10))) / 864e5);
export function monate(geburt, heute) {
  const [a, b, c] = heute.split("-").map(Number), [x, y, z] = geburt.slice(0, 10).split("-").map(Number);
  return (a - x) * 12 + b - y - (c < z ? 1 : 0);
}
export const mittel = v => { v = v.filter(x => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null };
const summe = v => v.reduce((a, b) => a + b, 0);

/** Fehlerfunktion über die durchweg positive Reihe, genau bis auf Rundung */
export function erf(x) {
  const a = Math.abs(x);
  if (a > 6) return Math.sign(x);
  let g = a, s = a;
  for (let n = 1; g > s * 1e-17; n++) { g *= 2 * a * a / (2 * n + 1); s += g }
  return Math.sign(x) * Math.min(1, 2 / Math.sqrt(Math.PI) * Math.exp(-a * a) * s);
}

export function kennung(w) {
  const s = String(w).trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  let m;
  if ((m = /^(?:276|DE)(\d{12})$/.exec(s)) && m[1].startsWith("00")) return "DE" + m[1].slice(2);
  if ((m = /^276(\d{10})$/.exec(s))) return "DE" + m[1];
  if ((m = /^(\d{3})(\d{12})$/.exec(s)) && LAND[m[1]] && m[1] !== "276") return LAND[m[1]] + m[2].replace(/^0+/, "");
  if ((m = /^([A-Z]{2})(\d{8,})$/.exec(s)) && m[1] !== "DE" && Object.values(LAND).includes(m[1])) return m[1] + m[2].replace(/^0+/, "");
  if (!s || s.startsWith("DE") && !/^DE\d{10}$/.test(s)) return null;
  return s;
}

// ----- Abstammung -----
const norm = n => String(n).replace(/\s+/g, " ").trim().toUpperCase();
const hb = s => { const m = /^(?:(?:10[. ]?)?(\d{6})|\D.* (\d{6}))$/.exec(String(s ?? "").trim()); return m && (m[1] || m[2]) };
const OHNE = [null, null];

export class Stammbaum {
  constructor(tiere) {
    this.tiere = tiere; this.eltern = new Map(); this._t = new Map(); this._k = new Map(); this._nr = new Map();
    this._namen = new Map(); this._hb = new Map();
    for (const [k, t] of tiere) if (t.art === "bulle" || t.art === "ahne") {
      if (t.name) { const n = norm(t.name); if (!this._namen.has(n)) this._namen.set(n, new Set()); this._namen.get(n).add(k) }
      const h = t.hbnr && hb(t.hbnr);
      if (h && (!this._hb.has(h) || t.art === "bulle" || this._hb.get(h).startsWith("AHNE") && !k.startsWith("AHNE"))) this._hb.set(h, k);
    }
    for (const [k, t] of tiere) {
      let m = this._knoten(t.mutter);
      if (t.muttervater || t.mmv) {
        m ??= `?M:${k}`;
        this._erg(m, this._knoten(t.muttervater), null);
        if (t.mmv) {
          const mm = this.von(m)[1] || `?MM:${k}`;
          this._erg(mm, this._knoten(t.mmv), null);
          this._erg(m, null, mm);
        }
      }
      this._erg(k, this._knoten(t.vater), m);
    }
  }
  von(k) { return this.eltern.get(k) || OHNE }
  _erg(k, v, m) {
    const a = this.von(k);
    this.eltern.set(k, this.tiere.has(k) ? [a[0] || v, a[1] || m] : [v || a[0], m || a[1]]);
  }
  /** Kennung, sonst eindeutiger Bullenname, sonst der Name selbst als Ahne */
  _knoten(angabe) {
    if (!angabe) return null;
    const k = kennung(angabe);
    if (k && this.tiere.has(k)) return k;
    const h = hb(angabe);
    if (h && this._hb.has(h)) return this._hb.get(h);
    if (h) { const n = norm(angabe).replace(/ [^ ]*$/, ""); if (n && !/^\d/.test(n)) angabe = n }
    let treffer = [...(this._namen.get(norm(angabe)) || [])];
    const echt = treffer.filter(x => !x.startsWith("AHNE"));
    if (echt.length) treffer = echt;
    const ziel = new Set(treffer.map(x => this._hb.get(hb(this.tiere.get(x).hbnr)) || x));
    if (ziel.size === 1) return [...ziel][0];
    return k && /^[A-Z]{2,3}\d{8,}$/.test(k) ? k : "N:" + norm(angabe);
  }
  tiefe(k, pfad = []) {
    let t = this._t.get(k);
    if (t === undefined) {
      if (pfad.includes(k)) throw new Error(`Kreis in der Abstammung bei ${k}`);
      const p = [...pfad, k];
      t = 1 + Math.max(0, ...this.von(k).filter(Boolean).map(e => this.tiefe(e, p)));
      this._t.set(k, t);
    }
    return t;
  }
  nr(k) { let n = this._nr.get(k); if (n === undefined) this._nr.set(k, n = this._nr.size); return n }
  /** Verwandtschaftskoeffizient = Inzucht eines gemeinsamen Kalbes */
  verwandt(a, b) {
    if (!a || !b) return 0;
    const x = this.nr(a), y = this.nr(b), key = x < y ? x * 1048576 + y : y * 1048576 + x;
    let r = this._k.get(key);
    if (r === undefined) {
      if (a === b) { const [v, m] = this.von(a); r = 0.5 * (1 + this.verwandt(v, m)) }
      else {
        if (this.tiefe(a) < this.tiefe(b)) [a, b] = [b, a];
        const [v, m] = this.von(a);
        r = 0.5 * (this.verwandt(v, b) + this.verwandt(m, b));
      }
      this._k.set(key, r);
    }
    return r;
  }
  /** Anteil bekannter Ahnen über drei Generationen */
  vollstaendig(k, gen = 3) {
    let reihe = [k], bekannt = 0;
    for (let i = 0; i < gen; i++) {
      reihe = reihe.flatMap(x => x ? this.von(x) : OHNE);
      bekannt += reihe.filter(e => e && !e.startsWith("?")).length / reihe.length;
    }
    return bekannt / gen;
  }
}

// ----- Einstellungen -----
export const standard = () => structuredClone(STANDARD);
const FALSCH = "Einstellungen unvollständig";

/** wirft einen verständlichen Fehler, wenn die Einstellungen nicht verwendbar sind */
export function pruefen(e) {
  const zahl = (z, bis = 100000) => istZahl(z) && Number.isFinite(z) && z >= 0 && z < bis;
  const nein = t => { throw new Error(t) };
  const ids = STANDARD.bloecke.map(b => b.id), gleich = (a, b) => a.length === b.length && a.every(x => b.includes(x));
  if (!e || !gleich(Object.keys(e), Object.keys(STANDARD)) || !gleich(e.bloecke.map(b => b.id), ids) || !e.varianten.length) nein(FALSCH);
  for (const v of e.varianten) {
    const g = Object.values(v.gewichte);
    if (!gleich(Object.keys(v.gewichte), ids) || !g.every(x => zahl(x)) || !String(v.name || "").trim()) nein(`„${v.name}“: Alle Gewichte müssen Zahlen ab 0 sein`);
    if (Math.abs(summe(g) - 100) > 0.01) nein(`Die Gewichte müssen zusammen 100 % ergeben, nicht ${zahlText(summe(g))} %`);
  }
  const k = e.varianten.map(v => v.id);
  if (new Set(k).size !== k.length || !k.includes(e.variante)) nein("Das gewählte Zuchtziel gibt es nicht");
  if (e.varianten.some(v => Object.keys(v.teile || {}).some(i => !ids.includes(i)))) nein(FALSCH);
  const je = e.varianten.flatMap(v => Object.entries(v.teile || {}).map(([i, teile]) => ({name: e.bloecke.find(b => b.id === i).name, teile})));
  for (const b of [...e.bloecke, ...je]) if (Object.keys(b.teile).some(m => !NUMERISCH.includes(m)) || !Object.values(b.teile).every(x => zahl(x)) || Math.abs(summe(Object.values(b.teile)) - 100) > 0.01) nein(`Die Untermerkmale von „${b.name}“ müssen zusammen 100 % ergeben`);
  for (const teil of ["regeln", "wirtschaft", "selektion", "gesext", "herde", "einteilung"]) for (const [k, x] of Object.entries(STANDARD[teil])) {
    const w = e[teil][k];
    if (istZahl(x) ? !zahl(w) : Array.isArray(x) ? !Array.isArray(w) : typeof w !== typeof x) nein("Bitte alle Felder mit Zahlen ab 0 ausfüllen");
  }
  if (e.selektion.anteil > 100 || e.gesext.anteil > 100 || e.regeln.bulle_max_anteil > 100 || e.regeln.traeger_grenze > 100
    || ["erfolg_rind", "erfolg_kuh", "gesext_faktor", "weiblich_gesext", "weiblich_konv", "genutzt", "remontierung", "verluste"].some(k => e.wirtschaft[k] > 100)) nein("Prozentangaben dürfen höchstens 100 betragen");
  if (e.regeln.bulle_max_anteil <= 0) nein("Der Höchstanteil je Bulle muss größer als 0 sein");
  for (const [m, s] of [e, ...e.varianten].flatMap(x => Object.entries(x.skalen || {}))) if (!MERKMALE[m] || !((s.art === "hoch" ? s.sd : s.breite) > 0)) nein(`Skala für ${m} ist ungültig`);
  for (const [m, g] of Object.entries(e.grenzen)) {
    if (!NUMERISCH.includes(m) || Object.keys(g).some(x => x !== "min" && x !== "max") || !Object.values(g).every(Number.isFinite)) nein(`Grenze für ${MERKMALE[m]?.name || m} ist ungültig`);
    if ("min" in g && "max" in g && g.min > g.max) nein(`${MERKMALE[m].name}: Die Untergrenze liegt über der Obergrenze`);
  }
  if (!e.bullen.status?.length || !Array.isArray(e.bullen.holstein)) nein("Mindestens eine Verfügbarkeit für Bullen wählen");
  return e;
}

/** gespeicherte Einstellungen (auch aus der ersten PC-Version) auf den heutigen Aufbau bringen */
export function ergaenzen(g) {
  const e = standard();
  if (!g) return e;
  if (g.version !== 2) {
    const roh = Object.fromEntries(g.bereiche.flatMap(x => x.bloecke).map(b => [b.id, b.gewicht]));
    const alt = Object.fromEntries(STANDARD.bloecke.map(b => [b.id, roh[b.id] ?? 0]));
    alt.stoff = rund(alt.klaue * 0.4, 2); alt.klaue = rund(alt.klaue * 0.6, 2);
    const bis = STANDARD.varianten.find(v => v.id === "bisher").gewichte;
    if (Object.keys(alt).some(k => alt[k] !== bis[k])) e.varianten.push({id: "eigene1", name: "Eigene Gewichte (Version 1)", text: "Aus deinen früheren Einstellungen übernommen.", gewichte: alt});
    for (const k of ["inzucht_max", "inzucht_abzug", "alter_min_monate", "bulle_max_anteil", "abdeckung_min", "bonus_a2a2", "bonus_hornlos"]) e.regeln[k] = g.regeln[k] ?? e.regeln[k];
    return e;
  }
  for (const k of ["varianten", "variante", "bloecke", "grenzen"]) e[k] = structuredClone(g[k] ?? e[k]);
  for (const k of ["skalen", "regeln", "bullen", "selektion", "gesext", "wirtschaft", "herde", "einteilung"]) for (const [x, w] of Object.entries(g[k] || {})) if (k === "skalen" || x in e[k]) e[k][x] = structuredClone(w);
  // die Vorgabe war früher 70 %; wer danach selbst 70 einstellt, behält es
  if (!("stand" in g) && e.regeln.abdeckung_min === 70) e.regeln.abdeckung_min = 60;
  // bis Stand 2 galten Grenzen für den Bullen. Eigene bleiben und gelten jetzt für das Kalb, die übrigen Vorgaben kommen dazu
  if ((g.stand ?? 1) < 3) {
    e.grenzen = {...standard().grenzen, ...Object.fromEntries(Object.entries(e.grenzen).filter(([, x]) => Object.keys(x).length))};
    e.regeln.unbekannt_ausschliessen = 0;
  }
  // neu hinzugekommene Vorgaben auch bei gespeicherten Einstellungen anbieten, in der vorgesehenen Reihenfolge
  const std = standard().varianten;
  e.varianten = [...std.map(v => e.varianten.find(x => x.id === v.id) || v), ...e.varianten.filter(x => !std.some(v => v.id === x.id))];
  return e;
}
const selbe = (a, b) => a === b || !!a && !!b && ["art", "mittel", "sd", "schwelle", "opt", "breite"].every(k => a[k] === b[k]);
/** Einstellungen, mit denen gerechnet wird: Ein Zuchtziel kann eigene Untermerkmale und Zielwerte mitbringen. Vom Benutzer geänderte Zielwerte gehen vor. */
export function wirksam(e) {
  const v = e.varianten.find(v => v.id === e.variante);
  if (!v.teile && !v.skalen) return e;
  const eigene = Object.entries(v.skalen || {}).filter(([m]) => selbe(e.skalen[m], STANDARD.skalen[m]));
  return {...e, skalen: {...e.skalen, ...Object.fromEntries(eigene)}, bloecke: e.bloecke.map(b => ({...b, teile: v.teile?.[b.id] || b.teile}))};
}

// ----- Bewertung -----
const REL = {art: "hoch", mittel: 100, sd: 12}, SKALA = 15, MENDEL = Math.sqrt(0.5);
/** [Anteil der Töchter unter der Schwelle, erwarteter Abstand darunter in sd] */
export function unter(x, schwelle, sd) {
  const s = sd * MENDEL, z = (schwelle - x) / s, p = 0.5 * (1 + erf(z / Math.SQRT2));
  return [p, (s * Math.exp(-z * z / 2) / Math.sqrt(2 * Math.PI) + (schwelle - x) * p) / sd];
}

/** Töchtergeprüft? Ab 88 % Sicherheit des RZG stecken Töchterleistungen im Zuchtwert, rein genomische Bullen erreichen höchstens 87 */
export const geprueft = b => (b.si || 0) >= 88;

/** Beginn der Ausschlussgründe, die den erwarteten Zuchtwert des Kalbes betreffen */
const KALB = "Kalb: ", nurKalb = x => x.startsWith(KALB);

export class Rechner {
  constructor(tiere, einst, heute = heuteText()) {
    einst = wirksam(einst);
    this.e = einst; this.tiere = tiere; this.heute = heute;
    const v = this.variante = einst.varianten.find(v => v.id === einst.variante);
    this.bloecke = einst.bloecke.map(b => ({...b, gewicht: v.gewichte[b.id], teilliste: Object.entries(b.teile)}));
    this.baum = new Stammbaum(tiere);
    this.holstein = new Set(einst.bullen.holstein);
    const alle = [...tiere.values()];
    this.alleBullen = alle.filter(t => t.art === "bulle");
    // basis: Bezug für Durchschnittswerte. Töchtergeprüfte der Zuchtverbände kommen nur zur Auswahl hinzu, damit sie den Maßstab nicht verschieben
    const st = einst.bullen.status;
    this.basis = this.alleBullen.filter(t => t.verfuegbar && st.includes(t.status || "lieferbar"));
    this.bullen = einst.bullen.geprueft ? [...this.basis, ...this.alleBullen.filter(t => t.verfuegbar && ["aktiv", "unbekannt"].includes(t.status) && !st.includes(t.status) && t.anbieter && geprueft(t))] : this.basis;
    this.aktive = alle.filter(t => t.art === "kuh" && !t.abgang);
    const hol = this.aktive.filter(t => this.gruppe(t) === "Holstein");
    // Herdenmittel als Ersatz, wenn der Kuh ein Wert fehlt; erst ab 5 Tieren belastbar
    this.ersatz = {}; this.ersatzBulle = {};
    for (const m of new Set(this.bloecke.flatMap(b => Object.keys(b.teile))))
      for (const [ziel, menge] of [[this.ersatz, hol], [this.ersatzBulle, this.basis.length ? this.basis : this.alleBullen]]) {
        const w = menge.filter(t => m in t.w).map(t => t.w[m]);
        ziel[m] = w.length >= 5 ? summe(w) / w.length : this.skalaVon(m).mittel ?? 100;
      }
    this.einMittel = {};
    for (const [b, m] of Object.entries(EINSTUFUNG)) { const w = hol.filter(t => m in t.w).map(t => t.w[m]); this.einMittel[b] = w.length >= 5 ? summe(w) / w.length : 82 }
    this.schwelle = {};
    for (const [m, s] of Object.entries(einst.skalen)) if (s.art === "hoch" && s.schwelle != null)
      this.schwelle[m] = einst.regeln.ziel_herde && this.ersatz[m] ? Math.max(s.schwelle, this.ersatz[m]) : s.schwelle;
    // 100 = Durchschnitt der eigenen Herde, 12 Punkte = Streuung zwischen den eigenen Tieren
    this.skala = SKALA;
    this._null = summe(this.bloecke.flatMap(b => b.teilliste.map(([m, g]) => b.gewicht * g * this.nutzen(m, this.skalaVon(m).mittel ?? 100)))) / 10000;
    const w = hol.filter(t => this.abdeckung(t.w) >= 70).map(t => this._summe(t.w, this.ersatz));
    this.bezug = w.length >= 20 ? "Herde" : "Rasse";
    if (w.length >= 20) {
      this._null = summe(w) / w.length;
      const streu = Math.sqrt(summe(w.map(x => (x - this._null) ** 2)) / w.length);
      this.skala = streu > 0 ? 12 / streu : SKALA;
    }
    this._eff = new Map(); this._zeilen = new Map(); this._defekt = new Map(); this.fest = new Map();
    for (const b of this.alleBullen) {
      const eff = this.anteile(b.w);
      this._eff.set(b.kennung, eff);
      this._zeilen.set(b.kennung, eff.filter(x => x[2]).map(([block, m, g, da]) => [block, m, g, da ? b.w[m] : this.ersatzBulle[m]]));
      this._defekt.set(b.kennung, [DEFEKTE.filter(d => b.w[d] === "Träger"), new Set(DEFEKTE.filter(d => !(d in b.w)))]);
      this.fest.set(b.kennung, this._bullenregeln(b));
    }
    this.haeufig = {};
    for (const d of DEFEKTE) { const x = this.alleBullen.filter(b => d in b.w); this.haeufig[d] = (x.filter(b => b.w[d] === "Träger").length + 1) / (x.length + 20) }
    this._p = new Map(); this._kuh = new Map(); this._rang = new Map(); this._gelockert = new Map();
    this._grenzen = Object.entries(einst.grenzen).filter(([, g]) => Object.keys(g).length);
  }

  skalaVon(m) { return this.e.skalen[m] || REL }
  /** Rassegruppe: Zuchtwerte sind nur innerhalb derselben Basis vergleichbar. Ohne Angabe gilt Holstein. */
  gruppe(t) { return !t.rasse || this.holstein.has(t.rasse) ? "Holstein" : t.rasse }

  nutzen(m, x, faktor = 1) {
    const s = this.skalaVon(m);
    if (s.art === "opt") return Math.max(-3, 1 - ((x - s.opt) / s.breite) ** 2);
    let u = (x - s.mittel) / s.sd;
    if (m in this.schwelle) u -= this.e.regeln.korrektur * faktor * unter(x, this.schwelle[m], s.sd)[1];
    return Math.max(-6, Math.min(6, u));
  }
  /** [block, merkmal, gewicht, bekannt]; fehlende Untermerkmale geben ihr Gewicht an die bekannten desselben Blocks ab */
  anteile(w) {
    const erg = [];
    for (const b of this.bloecke) {
      let da = b.teilliste.filter(([m, g]) => m in w && g > 0);
      const bekannt = da.length > 0;
      if (!bekannt) da = b.teilliste;
      const s = summe(da.map(x => x[1]));
      for (const [m, g] of da) if (g > 0) erg.push([b.id, m, b.gewicht * g / s / 100, bekannt]);
    }
    return erg;
  }
  /** Fehlende Werte aus Vater (1/2) und Muttervater (1/4), Rest Herdenmittel: [werte, geschätzte Merkmale] */
  ergaenzt(kuh) {
    const w = {...kuh.w}, neu = new Set();
    if (this.gruppe(kuh) !== "Holstein") return [w, neu];
    const quellen = this.quellen(kuh);
    for (const [x, mi] of Object.entries(this.ersatz)) if (!(x in w)) {
      const d = quellen.filter(([q]) => x in q.w).map(([q, g]) => [q.w[x], g]);
      if (!d.length) continue;
      const basis = this.skalaVon(x).mittel ?? 100;
      w[x] = basis + summe(d.map(([q, g]) => g * (q - basis))) + (1 - summe(d.map(y => y[1]))) * (mi - basis);
      neu.add(x);
    }
    return [w, neu];
  }
  quellen(kuh) {
    const [v, m] = this.baum.von(kuh.kennung), mv = this.baum.von(m)[0];
    return [[v, 0.5], [mv, 0.25]].filter(([x]) => this.tiere.has(x)).map(([x, g]) => [this.tiere.get(x), g]);
  }
  /** Stand je Block auf der 100/12-Skala; null = keine Daten */
  profil(w) {
    const erg = {};
    for (const b of this.bloecke) {
      const da = b.teilliste.filter(([m, g]) => m in w && g > 0), su = summe(da.map(x => x[1]));
      if (!su) { erg[b.id] = null; continue }
      let z = 0;
      for (const [m, g] of da) { const s = this.skalaVon(m); z += g * (s.art === "hoch" ? (w[m] - s.mittel) / s.sd : 0.75 - 1.5 * ((w[m] - s.opt) / s.breite) ** 2) }
      erg[b.id] = 100 + 12 * Math.max(-4, Math.min(4, z / su));
    }
    return erg;
  }
  abdeckung(w) { return summe(this.bloecke.map(b => b.gewicht * summe(b.teilliste.filter(([m]) => m in w).map(x => x[1])) / 100)) }
  index(w) { return 100 + this.skala * (this._summe(w, this.ersatz) - this._null) }
  _summe(w, ersatz) { return summe(this.anteile(w).map(([, m, g, da]) => g * this.nutzen(m, da ? w[m] : ersatz[m] ?? 100))) }

  /** Ausschlussgründe, die nicht von der Kuh abhängen */
  _bullenregeln(b) {
    const aus = [], w = b.w, r = this.e.regeln;
    if (r.unbekannt_ausschliessen) for (const [m, g] of Object.entries(this.e.grenzen)) if (Object.keys(g).length && !(m in w)) aus.push(`${MERKMALE[m].name} ist unbekannt, die Grenze für das Kalb daher nicht prüfbar`);
    for (const d of DEFEKTE) if (w[d] === "betroffen") aus.push(`Bulle ist von ${MERKMALE[d].name} betroffen`);
    const ab = this.abdeckung(w);
    if (ab < r.abdeckung_min - 1e-6) aus.push(`Nur ${rund(ab)} % der Zuchtzielmerkmale des Bullen bekannt`);
    return aus;
  }
  /** [Wahrscheinlichkeit, dass das Tier Träger ist; durch Test des Tieres oder der Eltern belegt?] */
  traeger(k, d, tiefe = 0) {
    const s = this.tiere.get(k)?.w[d];
    if (s) return [s === "frei" ? 0 : 1, true];
    if (k == null || tiefe > 5) return [this.haeufig[d], false];
    const key = k + "|" + d;
    if (!this._p.has(key)) {
      const [v, m] = this.baum.von(k), a = this.traeger(v, d, tiefe + 1), b = this.traeger(m, d, tiefe + 1);
      this._p.set(key, [(a[0] + b[0]) / 2, a[1] && b[1]]);
    }
    return this._p.get(key);
  }
  /** Alles, was für eine Kuh nur einmal zu rechnen ist */
  kuhdaten(kuh) {
    const k = kuh.kennung;
    if (this._kuh.has(k)) return this._kuh.get(k);
    const [w, geschaetzt] = this.ergaenzt(kuh), faktor = {}, schwach = {}, defekte = {};
    for (const [b, m] of Object.entries(EINSTUFUNG)) {
      const pt = kuh.w[m], d = pt != null ? Math.max(0, (this.einMittel[b] - this.e.regeln.einstufung_abstand - pt) / 4) : 0;
      faktor[b] = 1 + Math.min(d, 1);
    }
    const p = this.profil(w);
    for (const b of this.bloecke) schwach[b.id] = p[b.id] != null && p[b.id] < 96 || (faktor[b.id] ?? 1) > 1;
    for (const d of DEFEKTE) defekte[d] = this.traeger(k, d);
    const erg = {w, geschaetzt, faktor, profil: p, schwach, defekte, u: new Map(), risiko: DEFEKTE.filter(d => defekte[d][0] * 100 >= this.e.regeln.traeger_grenze), ped: this.baum.vollstaendig(k)};
    this._kuh.set(k, erg);
    return erg;
  }
  /** Nutzen des erwarteten Kalbes, je Kuh, Merkmal und Bullenwert nur einmal gerechnet */
  _u(kd, block, m, bw) {
    let t = kd.u.get(m);
    if (!t) kd.u.set(m, t = new Map());
    let u = t.get(bw);
    if (u === undefined) t.set(bw, u = this.nutzen(m, (bw + (kd.w[m] ?? this.ersatz[m] ?? 100)) / 2, kd.faktor[block] ?? 1));
    return u;
  }
  /** [Anpaarungswert, Inzucht %, Ausschlussgründe, Hinweise] */
  _paar(kuh, kd, b) {
    const r = this.e.regeln, bw = b.w, aus = [...this.fest.get(b.kennung)], hinweise = [];
    let s = 0;
    for (const [block, m, g, x] of this._zeilen.get(b.kennung)) s += g * this._u(kd, block, m, x);
    let punkte = 100 + this.skala * (s - this._null);
    const f = 100 * this.baum.verwandt(kuh.kennung, b.kennung);
    punkte -= r.inzucht_abzug * f;
    if (f > r.inzucht_max) aus.push(`Inzucht ${zahlText(f)} % über Grenze ${zahlText(r.inzucht_max)} %`);
    for (const [m, g] of this._grenzen) {
      const ku = kd.w[m] ?? this.ersatz[m];
      if (ku == null) continue;
      const lo = g.min ?? -Infinity, hi = g.max ?? Infinity, bu = bw[m], x = (ku + bu) / 2;
      if (bu == null) { if (ku < lo || ku > hi) hinweise.push(`${MERKMALE[m].name}: Kuh ${zahlText(ku)}, Bulle unbekannt, Grenze für das Kalb nicht prüfbar`) }
      else if (x < lo - 0.05 || x > hi + 0.05) aus.push(`${KALB}${MERKMALE[m].name} ${zahlText(x)} ${x < lo ? `unter ${zahlText(lo)}` : `über ${zahlText(hi)}`} (Kuh ${zahlText(ku)}, Bulle ${zahlText(bu)})`);
    }
    const [traeger, offen] = this._defekt.get(b.kennung);
    for (const d of [...traeger, ...kd.risiko.filter(x => offen.has(x))]) {
      const pk = kd.defekte[d][0], n = MERKMALE[d].name;
      if (traeger.includes(d)) {
        if (pk === 1) aus.push(`${n}: Kuh und Bulle sind Träger`);
        else if (pk * 100 >= r.traeger_grenze) aus.push(`${n}: Bulle ist Träger, Kuh ist mit ${rund(100 * pk)} % Wahrscheinlichkeit ebenfalls Träger (Abstammung)`);
        else if (pk > 0) { punkte -= r.abzug_traeger_unbekannt; hinweise.push(`Bulle trägt ${n}, Status der Kuh ist unbekannt`) }
        else hinweise.push(`Bulle trägt ${n}, Kuh ist frei: kein betroffenes Kalb, aber die Hälfte wird Träger`);
      } else {
        punkte -= r.abzug_traeger_unbekannt;
        hinweise.push(`Kuh ${pk === 1 ? "trägt" : "trägt vermutlich"} ${n}, Status des Bullen ist unbekannt`);
      }
    }
    if (kuh.laktation === 0) {
      const kv = bw.KVD;
      if (kv == null) hinweise.push("Rind: Kalbeverlauf (KV d) des Bullen ist unbekannt");
      else if (kv < r.kvd_rind) { punkte -= r.kvd_abzug * (r.kvd_rind - kv); hinweise.push(`Rind: KV d ${zahlText(kv)} unter ${zahlText(r.kvd_rind)}, höheres Risiko für schwere Geburten`) }
    }
    if (r.bonus_a2a2 && String(bw.BKAS ?? "").toUpperCase().replace("/", "") === "A2A2") punkte += r.bonus_a2a2;
    if (r.bonus_hornlos && String(bw.HORN ?? "").startsWith("P")) punkte += r.bonus_hornlos;
    return [punkte, f, aus, hinweise];
  }
  passend(kuh) { const g = this.gruppe(kuh); return this.bullen.filter(b => this.gruppe(b) === g) }

  /** Wie belastbar ist die Empfehlung? */
  sicherheit(kuh, bulle) {
    const kd = this.kuhdaten(kuh), eigen = SICHER[kuh.zw] ?? 0.5, si = (bulle.si || 75) / 100, eff = this._eff.get(bulle.kennung), gruende = [];
    const ges = summe(eff.map(x => x[2])) || 1;
    let a = 0, b = 0;
    for (const [, m, g, da] of eff) { a += g * (m in kuh.w ? eigen : kd.geschaetzt.has(m) ? 0.3 : 0.1); b += g * (da ? si : 0.2) }
    const wert = (a / ges + b / ges) / 2, eig = this.abdeckung(kuh.w), ab = this.abdeckung(bulle.w);
    if (eig < 70) gruende.push(`Nur ${rund(eig)} % der Zuchtzielmerkmale der Kuh sind Zuchtwerte, der Rest ist aus der Abstammung geschätzt oder Herdenmittel`);
    else if (eigen < 0.7) gruende.push(`Zuchtwerte der Kuh: ${String(kuh.zw || "Herkunft unbekannt").replace("VIT, ", "")}, nicht genomisch`);
    else gruende.push("Kuh genomisch untersucht");
    gruende.push(bulle.si ? `Bulle: Sicherheit RZG ${rund(bulle.si)} %` : "Bulle: Sicherheit nicht angegeben");
    if (ab < 95) gruende.push(`Bulle: ${rund(ab)} % der Zuchtzielmerkmale bekannt`);
    let stufe = wert >= 0.68 ? 2 : wert >= 0.55 ? 1 : 0;
    const ped = Math.min(kd.ped, this.baum.vollstaendig(bulle.kennung));
    if (ped < 0.5) { stufe = Math.max(0, stufe - 1); gruende.push(`Abstammung über drei Generationen nur zu ${rund(100 * ped)} % bekannt, Inzucht kann höher sein`) }
    return {stufe: ["gering", "mittel", "hoch"][stufe], wert: rund(100 * wert), gruende};
  }

  /** Einzelne Anpaarung mit Begründung. Vergleichsmaßstab ist der durchschnittliche verfügbare Bulle. */
  anpaarung(kuh, bulle) {
    const kd = this.kuhdaten(kuh);
    let [punkte, f, ausschluss, hinweise] = this._paar(kuh, kd, bulle);
    if (ausschluss.length && ausschluss.every(nurKalb)) {
      this.rangliste(kuh);
      if (this._gelockert.get(kuh.kennung) === ausschluss.length) { hinweise = [...ausschluss.map(x => "Kein Bulle hält bei dieser Kuh alle Grenzen ein. " + x), ...hinweise]; ausschluss = [] }
    }
    const bw = bulle.w, ez = this.ersatzBulle, teile = {};
    for (const [block, m, g, da] of this._eff.get(bulle.kennung)) {
      const x = da ? bw[m] : ez[m];
      (teile[block] ??= []).push([m, g, this._u(kd, block, m, x), this._u(kd, block, m, ez[m]), da]);
    }
    const bloecke = [], vor = [], nach = [];
    for (const b of this.bloecke) {
      const t = teile[b.id] || [], g = summe(t.map(x => x[1])), da = t.some(x => x[4]), beitrag = this.skala * summe(t.map(x => x[1] * (x[2] - x[3])));
      let leit = t.length ? t[0] : [Object.keys(b.teile)[0]];
      for (const x of t) if (Math.abs(x[1] * (x[2] - x[3])) > Math.abs(leit[1] * (leit[2] - leit[3]))) leit = x;
      leit = leit[0];
      const k = kuh.w[leit] ?? null, bu = bw[leit] ?? null;
      const z = {id: b.id, name: b.name, gewicht: rund(b.gewicht, 1), beitrag: rund(beitrag, 1), schwach: kd.schwach[b.id], merkmal: MERKMALE[leit].name, merkmal_id: leit,
        kuh: k, kuh_geschaetzt: k != null ? null : kd.w[leit] ?? null, bulle: bu, kalb: k != null && bu != null ? (k + bu) / 2 : null, stand: kd.profil[b.id], bekannt: !!(g && da)};
      bloecke.push(z);
      if (da && b.gewicht) {
        const text = `${MERKMALE[leit].name}: Bulle ${zahlText(bu)}` + (k != null ? `, Kuh ${zahlText(k)}` : leit in kd.w ? `, Kuh geschätzt ${zahlText(kd.w[leit])}` : "");
        const stark = z.stand != null && z.stand >= 110;
        if (beitrag >= 0.5) vor.push([beitrag * (z.schwach ? 1.5 : 1), {art: z.schwach ? "korrigiert" : stark ? "erhält" : "stärkt", name: b.name, text, beitrag: rund(beitrag, 1)}]);
        else if (beitrag <= -0.5) nach.push([beitrag, {art: "schwach", name: b.name, text: text + (z.kalb != null ? `, Kalb ${zahlText(z.kalb)}` : ""), beitrag: rund(beitrag, 1)}]);
      }
    }
    const vorteile = vor.sort((a, b) => b[0] - a[0]).map(x => x[1]), nachteile = nach.sort((a, b) => a[0] - b[0]).map(x => x[1]);
    // Anteil der Töchter unter der Problemschwelle: dieser Bulle gegen den durchschnittlichen Bullen
    const risiken = [];
    for (const [m, s] of Object.entries(this.e.skalen)) if (s.schwelle != null && m !== "FKG" && m !== "EKG" && m in bw && m in kd.w && this.bloecke.some(b => m in b.teile && b.gewicht)) {
      const [p, q] = [bw[m], ez[m]].map(x => unter((x + kd.w[m]) / 2, s.schwelle, s.sd)[0]);
      risiken.push({id: m, name: MERKMALE[m].name, schwelle: s.schwelle, anteil: rund(100 * p), schnitt: rund(100 * q), geschaetzt: kd.geschaetzt.has(m)});
    }
    risiken.sort((a, b) => Math.max(b.anteil, b.schnitt) - Math.max(a.anteil, a.schnitt));
    if (f >= 3) nachteile.push({art: "inzucht", name: "Inzucht", text: `${zahlText(f)} % erwartete Inzucht des Kalbes`, beitrag: rund(-this.e.regeln.inzucht_abzug * f, 1)});
    let unbekannt = DEFEKTE.filter(d => !(d in bw)).map(d => MERKMALE[d].name);
    if ([1, 2, 3, 4, 5, 6, 7].every(i => unbekannt.includes("HH" + i))) unbekannt = [...unbekannt.filter(d => !d.startsWith("HH")), "HH1 bis HH7"];
    if (!DEFEKTE.some(d => d in bw)) hinweise.push("Erbfehlerstatus des Bullen ist unbekannt, bitte beim Anbieter prüfen");
    else if (unbekannt.length) hinweise.push("Erbfehlerstatus des Bullen unbekannt für: " + unbekannt.join(", "));
    const korr = vorteile.filter(x => x.art === "korrigiert").map(x => x.name).slice(0, 2), rest = vorteile.filter(x => x.art !== "korrigiert").map(x => x.name).slice(0, 3 - korr.length);
    const und = n => n.length > 1 ? n.slice(0, -1).join(", ") + " und " + n.at(-1) : n.join("");
    const kurz = (korr.length ? `Verbessert ${und(korr)}` : "") + (rest.length ? (korr.length ? "; stark in " : "Stark in ") + und(rest) : "");
    const eu = [kuh, bulle].map(t => t.w.RZEURO);
    return {bulle: bulle.kennung, name: bulle.name || bulle.kennung, hbnr: bulle.hbnr, vater: bulle.vater, muttervater: bulle.muttervater, anbieter: bulle.anbieter, gesext: bulle.gesext,
      punkte: rund(punkte, 1), inzucht: rund(f, 2), bloecke, kurz: kurz || "Kein Merkmal deutlich über dem Durchschnitt der Bullen", vorteile, nachteile, risiken, hinweise, ausschluss,
      sicherheit: this.sicherheit(kuh, bulle), euro: eu.every(x => x != null) ? rund(summe(eu) / 2 - this.e.wirtschaft.inzucht_euro * f) : null};
  }

  /** [[anpaarungswert, bulle, ausschlussgründe]], beste zuerst. Vorrat, Preis und Sexung gehen bewusst nicht ein. */
  rangliste(kuh) {
    const k = kuh.kennung;
    if (!this._rang.has(k)) {
      const kd = this.kuhdaten(kuh);
      let l = this.passend(kuh).map(b => { const [p, , aus] = this._paar(kuh, kd, b); return [p, b, aus] })
        .sort((x, y) => y[0] - x[0] || (x[1].kennung < y[1].kennung ? -1 : 1));
      // Hält kein Bulle alle Grenzen für das Kalb ein, bleiben die mit den wenigsten Verstößen in der Wahl
      const nah = l.every(x => x[2].length) ? l.filter(x => x[2].every(nurKalb)) : [];
      if (nah.length) {
        const n = Math.min(...nah.map(x => x[2].length));
        this._gelockert.set(k, n);
        l = l.map(([p, b, a]) => [p, b, a.length === n && a.every(nurKalb) ? [] : a]);
      }
      this._rang.set(k, l);
    }
    return this._rang.get(k);
  }
  empfehlen(kuh, n = 3, nur = null) {                 // nur: Bedingung an den Bullen, zum Beispiel eine Station
    const ganz = this.rangliste(kuh), alle = nur ? ganz.filter(x => nur(x[1])) : ganz, frei = nur ? ganz.filter(x => !x[2].length) : [], ok = alle.filter(x => !x[2].length), g = this.gruppe(kuh);
    return {top: ok.slice(0, n).map(x => this.anpaarung(kuh, x[1])), weitere: ok.slice(n, n + 7).map(x => ({bulle: x[1].kennung, name: x[1].name || x[1].kennung, punkte: rund(x[0], 1)})),
      geeignet: ok.length, geprueft: alle.length, ...(nur && ok.length ? {platz: ok.slice(0, n).map(x => frei.indexOf(x) + 1), bester: frei[0][1].kennung, abstand: rund(frei[0][0] - ok[0][0], 1)} : {}),
      grund: ganz.length ? null : g === "Holstein" ? "Es sind keine Bullen gespeichert." : `Rasse ${g}: Es sind keine passenden Bullen gespeichert. Holsteinbullen werden dafür nicht vorgeschlagen, weil ihre Zuchtwerte auf einer anderen Basis stehen.`,
      ausgeschlossen: alle.filter(x => x[2].length).map(([p, b, a]) => ({name: b.name || b.kennung, bulle: b.kennung, punkte: rund(p, 1), gruende: a})),
      schwaechen: this.schwaechen(kuh), abdeckung_kuh: rund(this.abdeckung(kuh.w)), zu_jung: this.zuJung(kuh)};
  }
  schwaechen(kuh) { const kd = this.kuhdaten(kuh); return this.bloecke.filter(b => kd.schwach[b.id] && b.gewicht).map(b => b.name) }
  zuJung(t) { return !t.laktation && !!t.geburt && monate(t.geburt, this.heute) < this.e.regeln.alter_min_monate }

  // ----- Diagramm Kuh, Bulle, Nachkommen -----
  ziel(m) {
    const eigen = this.e.skalen[m], vor = STANDARD.skalen[m];
    if (OHNE_ZIEL.includes(m) && (!eigen || selbe(eigen, vor))) return {art: "offen"};   // ein selbst gesetztes Ziel gilt
    if (m === "GROE" && !(m in this.e.skalen) && !this.bloecke.some(b => b.teile[m])) return {art: "opt", opt: RZE_OPTIMUM[m], breite: 12, herkunft: "RZE"};
    const s = {...this.skalaVon(m), herkunft: "Zuchtziel"};
    if (m in RZE_OPTIMUM && s.art === "opt" && s.opt !== RZE_OPTIMUM[m]) s.rze = RZE_OPTIMUM[m];
    return s;
  }
  schaetzung(kuh) {
    const [w, neu] = this.ergaenzt(kuh), q = this.quellen(kuh), erg = {};
    for (const x of neu) erg[x] = w[x];
    for (const x of Object.keys(EXTREME)) if (!(x in w)) { const d = q.filter(([t]) => x in t.w); if (d.length) erg[x] = 100 + summe(d.map(([t, g]) => g * (t.w[x] - 100))) }
    return erg;
  }
  /** Gemittelt wird nur innerhalb desselben Zuchtwertmerkmals; Einstufungsnoten gehen nie ein. */
  /** Ohne Bullen: nur die Werte der Kuh, eingestuft nach ihrem eigenen Stand */
  genetik(kuh, bulle = null) {
    const fremd = this.gruppe(kuh) !== "Holstein", est = fremd ? {} : this.schaetzung(kuh), erg = {};
    for (const [ansicht, gruppen] of Object.entries(GRUPPEN)) erg[ansicht] = gruppen.map(([name, ms]) => [name, ms.map(m => {
      const s = this.ziel(m), k = kuh.w[m] ?? null, g = k == null ? est[m] ?? null : null, b = bulle?.w[m] ?? null, x = k ?? g, kalb = x == null || b == null || fremd ? null : (x + b) / 2;
      const jk = basisjahr(kuh.stm?.[m] || kuh.st), jb = bulle && basisjahr(bulle.stm?.[m] || bulle.st);
      return {id: m, ziel: s, kuh: x, geschaetzt: g != null, bulle: b, kalb, stufe: fremd && !bulle ? null : stufe(s, bulle ? kalb : x), versetzt: k != null && b != null && !!jk && !!jb && jk !== jb};
    })]);
    return erg;
  }
}
/** Die Bezugsbasis der deutschen Zuchtwerte wird jedes Jahr im April verschoben. */
const basisjahr = s => s ? +s.slice(0, 4) - (+s.slice(5, 7) < 4 ? 1 : 0) : null;
export function stufe(s, x) {
  if (x == null || s.art === "offen") return null;
  if (s.art === "opt") { const d = Math.abs(x - s.opt) / s.breite; return d <= 0.5 ? "gut" : d <= 1 ? "mittel" : "schwach" }
  const d = (x - s.mittel) / s.sd;
  return d >= 0 ? "gut" : d >= -1 ? "mittel" : "schwach";
}
