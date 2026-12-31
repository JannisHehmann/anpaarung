// Selektion, gesextes Sperma, Herdenverteilung und Vorrat: Übertragung von planung.py der PC-Version 2.
// Alles baut auf der genetischen Rangliste auf und verändert sie nicht.
import {rund, tage, monate, mittel} from "./kern.js";

const datum = s => s.split("-").reverse().join(".");
const nachKennung = (a, b) => a.kennung < b.kennung ? -1 : 1;

/** Laktationstage, Besamungen seit der letzten Kalbung. „belegt“ heißt besamt, nicht sicher tragend. */
export function zustand(r, t, ereignisse = []) {
  const kalb = t.kalbung, nach = d => !kalb || d > kalb;
  const bes = [...new Set(ereignisse.filter(e => (e.art === "Besamung" || e.art === "Natursprung") && nach(e.datum)).map(e => e.datum))].sort();
  const letzte = [...bes, ...(t.besamung && nach(t.besamung) ? [t.besamung] : [])].sort().at(-1) ?? null;
  // Doppelbesamungen an aufeinanderfolgenden Tagen gelten als eine
  const n = bes.filter((d, i) => !i || tage(bes[i - 1], d) > 3).length;
  const z = {tage: t.laktation && kalb ? tage(kalb, r.heute) : null, belegt: letzte, besamungen: Math.max(n, letzte ? 1 : 0), alter: t.geburt ? monate(t.geburt, r.heute) : null};
  // Untersuchung aus der Herdenliste; sie gilt nur für die Belegung, vor der sie nicht liegt
  if (t.inListe && letzte && letzte === t.besamung) {
    z.besamungen = Math.max(z.besamungen, t.besamung_nr || 0);
    if (t.tu === "-" && t.tudatum > letzte) z.belegt = null; else { if (t.tu === "+" && t.tudatum > letzte) z.tragend = true; if (t.kalbt) z.kalbt = t.kalbt }
  }
  return z;
}

export function selektion(r) {
  const e = r.e.selektion, gruppen = new Map(), erg = [];
  for (const t of r.aktive) {
    const ab = r.abdeckung(t.w), g = r.gruppe(t);
    const fehlt = g !== "Holstein" ? `Rasse ${g}: nicht mit Holsteinzuchtwerten vergleichbar` : ab < 70 ? `Nur ${rund(ab)} % der Zuchtzielmerkmale als Zuchtwert vorhanden` : null;
    const z = {kennung: t.kennung, name: t.name, stallnr: t.stallnr, laktation: t.laktation, index: g !== "Holstein" || ab < 50 ? null : rund(r.index(t.w), 1), abdeckung: rund(ab), fehlt, profil: r.kuhdaten(t).profil, rang: null, von: null};
    erg.push(z);
    if (!fehlt) { const n = !e.gruppen ? "Herde" : t.laktation ? "Kühe" : "Jungvieh"; if (!gruppen.has(n)) gruppen.set(n, []); gruppen.get(n).push(z) }
  }
  const mi = Object.fromEntries(r.bloecke.map(b => [b.id, mittel(erg.filter(z => !z.fehlt).map(z => z.profil[b.id]))]));
  for (const [gruppe, z] of gruppen) {
    z.sort((a, b) => b.index - a.index || nachKennung(a, b));
    const rot = rund(z.length * e.anteil / 100);
    z.forEach((x, i) => Object.assign(x, {gruppe, rang: i + 1, von: z.length, _rot: i >= z.length - rot, _rand: i >= z.length - 2 * rot}));
  }
  for (const z of erg) {
    const p = z.profil, bl = r.bloecke.filter(b => b.gewicht && p[b.id] != null), f = b => ({id: b.id, name: b.name, stand: rund(p[b.id])});
    const schwach = bl.filter(b => p[b.id] < 96).sort((a, b) => p[a.id] - p[b.id]), stark = bl.filter(b => p[b.id] >= 108 && p[b.id] >= (mi[b.id] || 100) + 5).sort((a, b) => p[b.id] - p[a.id]);
    z.schwaechen = schwach.map(f); z.staerken = stark.slice(0, 4).map(f);
    [z.ampel, z.art] = z.fehlt ? ["grau", "unvollständige Daten"] : z._rot ? ["rot", "insgesamt schwach"]
      : schwach.length >= 3 || schwach.length && p[schwach[0].id] < 88 ? ["gelb", "einzelne Merkmale schwach"] : z._rand ? ["gelb", "knapp über der Schwelle"]
      : ["gruen", schwach.length ? "gut mit Verbesserungsbedarf" : "gut"];
    delete z.profil; delete z._rot; delete z._rand;
  }
  const hinten = z => z.index == null || !!z.fehlt;
  return erg.sort((a, b) => hinten(a) - hinten(b) || (b.index || 0) - (a.index || 0) || nachKennung(a, b));
}

/** Erwarteter Wert einer Besamung in Euro, vereinfacht */
export function wirtschaft(r, t, kalbEuro, refEuro, sorte) {
  const w = r.e.wirtschaft, vorsprung = kalbEuro != null && refEuro != null ? (kalbEuro - refEuro) * w.genutzt / 100 : 0;
  let p = (t.laktation ? w.erfolg_kuh : w.erfolg_rind) / 100, f = w.weiblich_konv / 100, kosten = w.preis_konv;
  if (sorte === "gesext") { p *= w.gesext_faktor / 100; f = w.weiblich_gesext / 100; kosten = w.preis_gesext }
  let wert = f * (w.wert_kuhkalb + vorsprung) + (1 - f) * w.wert_bullenkalb;
  if (sorte === "fleisch") { wert = w.wert_fleischkalb; kosten = w.preis_fleisch }
  return rund(p * wert - kosten - (1 - p) * 21 * w.kosten_leertag);
}
export const hatGesext = (b, bestand) => !!b.gesext || (bestand.get(b.kennung) || []).some(x => x.sperma === "gesext" && x.portionen);
export const portionen = (bestand, k, sperma) => (bestand.get(k) || []).filter(x => !sperma || x.sperma === sperma).reduce((a, x) => a + x.portionen, 0);

/** RZ€ eines durchschnittlichen Kalbes: Mittel aus Herde und verfügbaren Bullen */
function bezug(r) {
  const eur = r.aktive.filter(t => "RZEURO" in t.w && r.gruppe(t) === "Holstein").map(t => t.w.RZEURO), bul = r.basis.filter(b => "RZEURO" in b.w).map(b => b.w.RZEURO);
  return eur.length && bul.length ? (mittel(eur) + mittel(bul)) / 2 : null;
}
/** Welche Tiere gesext belegen? Reihenfolge allein nach dem eigenen Index. */
export function gesext(r, ereignisse, bestand, genau = null, aus = null) {   // aus: Map(kennung → Grund), Tiere außerhalb der Zucht
  const e = r.e.gesext, erg = [], kom = x => String(x).replace(".", ",");
  const ref = bezug(r);
  for (const t of r.aktive) {
    const z = zustand(r, t, ereignisse.get(t.kennung)), grund = [], fehlt = [], ab = r.abdeckung(t.w), rind = !t.laktation, g = r.gruppe(t);
    if (g !== "Holstein") grund.push(`Rasse ${g}: kein passender Bulle`);
    else if (ab < 70) fehlt.push(`Zuchtwerte nur zu ${rund(ab)} % vorhanden`);
    if (rind ? !e.faersen : !e.kuehe) grund.push("Tiergruppe in den Einstellungen abgewählt");
    if (rind && (z.alter == null || z.alter < e.alter_min)) grund.push(z.alter == null ? "Alter unbekannt" : `${z.alter} Monate alt, Besamung ab ${e.alter_min}`);
    if (!rind && t.laktation > e.laktation_max) grund.push(`${t.laktation}. Laktation, Grenze ${e.laktation_max}`);
    if (aus?.has(t.kennung)) grund.push(aus.get(t.kennung));
    if (e.gesperrt.includes(t.kennung)) grund.push("von dir für gesextes Sperma gesperrt");
    erg.push({kennung: t.kennung, name: t.name, stallnr: t.stallnr, laktation: t.laktation, ...z, index: !fehlt.length && g === "Holstein" ? rund(r.index(t.w), 1) : null, bevorzugt: e.bevorzugt.includes(t.kennung), grund, fehlt, prio: null, gewaehlt: false});
  }
  const wahl = erg.filter(x => !x.grund.length && !x.fehlt.length).sort((a, b) => b.bevorzugt - a.bevorzugt || b.index - a.index || nachKennung(a, b)), n = rund(wahl.length * e.anteil / 100);
  const abgelaufen = !!e.bis && r.heute > e.bis;
  wahl.forEach((x, i) => {
    x.prio = i + 1;
    x.gewaehlt = i < n && (x.index >= e.index_min || x.bevorzugt);
    if (i < n && !x.gewaehlt) x.grund.push(`Index ${kom(x.index)} unter der Mindestqualität ${kom(e.index_min)}`);
  });
  for (const x of erg) {
    const t = r.tiere.get(x.kennung), warten = x.warten = [];
    if (x.belegt) warten.push(`am ${datum(x.belegt)} belegt`);
    if (x.tage != null && x.tage < e.tage_min) warten.push(`erst ${x.tage} Tage in Milch, ab ${e.tage_min}`);
    if (x.tage != null && x.tage > e.tage_max) warten.push(`${x.tage} Tage in Milch, Grenze ${e.tage_max}: konventionell sicherer`);
    if (x.besamungen >= e.besamungen_max) warten.push(`schon ${x.besamungen} Besamungen, danach konventionell`);
    if (abgelaufen) warten.push("Zeitraum für gesextes Sperma ist abgelaufen");
    x.ergebnis = x.gewaehlt && !warten.length ? "ja" : x.gewaehlt ? "vorgemerkt" : x.fehlt.length && !x.grund.length ? "offen" : "nein";
    x.bulle = x.euro = null;
    if (x.index != null && !x.grund.length && (x.gewaehlt || x.kennung === genau)) {
      const liste = r.rangliste(t).filter(y => !y[2].length), i = liste.findIndex(y => hatGesext(y[1], bestand));
      const kalb = b => "RZEURO" in t.w && "RZEURO" in b.w ? (t.w.RZEURO + b.w.RZEURO) / 2 : null;
      if (i >= 0) {
        const [p, b] = liste[i];
        x.bulle = {kennung: b.kennung, name: b.name || b.kennung, rang: i + 1, punkte: rund(p, 1), abstand: rund(liste[0][0] - p, 1), portionen: portionen(bestand, b.kennung, "gesext")};
        x.euro = {gesext: wirtschaft(r, t, kalb(b), ref, "gesext"), konventionell: wirtschaft(r, t, kalb(liste[0][1]), ref, "konv"), fleisch: wirtschaft(r, t, null, null, "fleisch")};
      } else if (x.gewaehlt) { x.ergebnis = "nein"; x.grund.push("kein passender Bulle mit gesextem Sperma im Angebot") }
    }
    x.begruendung = satz(x, n, wahl.length);
  }
  const folge = {ja: 0, vorgemerkt: 1, nein: 2, offen: 3}, anzahl = {ja: 0, vorgemerkt: 0, nein: 0, offen: 0};
  for (const x of erg) anzahl[x.ergebnis]++;
  return {tiere: erg.sort((a, b) => folge[a.ergebnis] - folge[b.ergebnis] || (a.prio || 9999) - (b.prio || 9999) || nachKennung(a, b)), geeignet: wahl.length, ziel: n, anzahl};
}
function satz(x, n, von) {
  if (x.ergebnis === "ja") return `Rang ${x.prio} von ${von} nach Zuchtzielindex, jetzt belegbar` + (x.bevorzugt ? " (von dir bevorzugt)" : "");
  if (x.ergebnis === "vorgemerkt") return `Rang ${x.prio} von ${von}, genetisch geeignet, aber: ` + x.warten.join("; ");
  if (x.grund.length) return x.grund.join("; ");
  if (x.fehlt.length) return x.fehlt.join("; ") + ": keine Aussage möglich";
  return `Rang ${x.prio} von ${von}, der Zielanteil endet bei Rang ${n}`;
}

/** Wie viele weibliche Kälber braucht die Herde, wie viele entstehen? */
export function remontierung(r) {
  const w = r.e.wirtschaft, melk = r.aktive.filter(t => t.laktation).length, bedarf = (melk * w.remontierung / 100 + 12 * r.e.einteilung.verkauf) / (1 - Math.min(w.verluste, 99) / 100);
  const kalb = melk * w.kalbungen / 100 + bedarf * (1 - w.verluste / 100), a = r.e.gesext.anteil / 100;
  const rest = w.weiblich_konv ? Math.max(0, bedarf - kalb * a * w.weiblich_gesext / 100) / (w.weiblich_konv / 100) : 0;
  return {kuehe: melk, bedarf: rund(bedarf), kalbungen: rund(kalb), weiblich: rund(kalb * (a * w.weiblich_gesext + (1 - a) * w.weiblich_konv) / 100), fleisch: Math.max(0, rund(kalb * (1 - a) - rest))};
}

/** Beste Gesamtverteilung: jede Kuh höchstens ein Bulle, jeder Bulle höchstens `grenze` Kühe, größte Summe.
    werte: [Map(bulle → punkte)] je Kuh. Kürzeste Tauschketten, dadurch optimal. */
export function zuordnen(werte, grenze) {
  const wahl = Array(werte.length).fill(null), bei = new Map(), an = b => { if (!bei.has(b)) bei.set(b, new Set()); return bei.get(b) }, frei = b => an(b).size < grenze;
  werte.forEach((w, neu) => {
    const dist = new Map([...w].map(([b, x]) => [b, -x])), vor = new Map([...w.keys()].map(b => [b, null]));
    let offen = new Set(dist.keys());
    while (offen.size) {
      const naechste = new Set();
      for (const b of offen) if (!frei(b)) for (const k of an(b)) {
        const basis = dist.get(b) + werte[k].get(b);
        for (const [z, x] of werte[k]) if (z !== b && basis - x < (dist.get(z) ?? Infinity) - 1e-9) { dist.set(z, basis - x); vor.set(z, [b, k]); naechste.add(z) }
      }
      offen = naechste;
    }
    let b = null, kosten = Infinity, weg = Infinity, wb = null, wk = null;
    for (const [x, d] of dist) {
      if (frei(x)) { if (d < kosten || d === kosten && x < b) { kosten = d; b = x } }
      else for (const k of an(x)) if (d + werte[k].get(x) < weg) { weg = d + werte[k].get(x); wb = x; wk = k }
    }
    if (Math.min(kosten, weg) >= 0) return;
    if (weg < kosten) { b = wb; wahl[wk] = null; an(b).delete(wk) }
    while (vor.get(b)) { const [a, k] = vor.get(b); an(a).delete(k); an(b).add(k); wahl[k] = b; b = a }
    wahl[neu] = b; an(b).add(neu);
  });
  return wahl;
}

/** Map(kennung → Gewicht) für die Verteilung knapper Bullen. Der Gewinn durch einen guten Bullen zählt nur, wenn das Kalb in der Herde bleibt.
    1: bei den besten Kühen am meisten (Vorgabe), 2: bei den schwächsten, 0: überall gleich. Ohne ausreichende Zuchtwerte immer hinten. */
export function vorrang(r, kuehe) {
  const art = r.e.regeln.plan_vorrang;
  if (art !== 1 && art !== 2) return new Map(kuehe.map(t => [t.kennung, 1]));
  const ix = kuehe.filter(t => r.abdeckung(t.w) >= 70).map(t => ({kennung: t.kennung, x: (art === 1 ? -1 : 1) * rund(r.index(t.w), 6)})).sort((a, b) => a.x - b.x || nachKennung(a, b));
  return new Map([...kuehe.map(t => [t.kennung, .3]), ...ix.map((z, i) => [z.kennung, 1 - .7 * i / Math.max(1, ix.length - 1)])]);
}

export function herdenplan(r, ereignisse, gesextIds, bestand, nur = null) {   // nur: Set der Tiere, die einen Milchbullen bekommen
  const g = r.e.regeln, kuehe = r.aktive.filter(t => r.gruppe(t) === "Holstein" && !r.zuJung(t) && (!nur || nur.has(t.kennung))), grenze = Math.max(1, Math.ceil(kuehe.length * g.bulle_max_anteil / 100));
  const gewicht = vorrang(r, kuehe);
  const zeilen = kuehe.map(t => {
    const ok = r.rangliste(t).filter(x => !x[2].length), best = ok[0]?.[0] ?? null, sex = gesextIds.has(t.kennung);
    let nah = ok;
    if (sex && r.e.gesext.plan) { const x = ok.filter(x => hatGesext(x[1], bestand)); if (x.length) nah = x }
    nah = nah.slice(0, 60);
    // Abweichungen über der Grenze bleiben möglich, damit keine Kuh leer ausgeht, werden aber gemieden
    return {t, ok, sex, best, echt: new Map(nah.map(x => [x[1].kennung, x[0]])), werte: new Map(nah.map(x => [x[1].kennung, gewicht.get(t.kennung) * x[0] - (best - x[0] > g.plan_verlust_max ? 10 : 0)]))};
  });
  const wahl = zuordnen(zeilen.map(z => z.werte), grenze);
  return {grenze, zeilen: zeilen.map(({t, ok, sex, best, echt}, i) => {
    const b = wahl[i], bulle = b ? r.tiere.get(b) : null, hat = !!bulle && hatGesext(bulle, bestand), verlust = b ? best - echt.get(b) : null;
    return {kuh: t, bulle, punkte: b ? echt.get(b) : null, verlust, ueber: !!b && verlust > g.plan_verlust_max, rang: b ? ok.findIndex(x => x[1].kennung === b) + 1 : null, top: ok.slice(0, 3).map(x => x[1]),
      sperma: sex && hat ? "gesext" : "konventionell", gesext_gewuenscht: sex && !hat, zustand: zustand(r, t, ereignisse.get(t.kennung))};
  })};
}

/** Nennt je Tier den Bullen aus dem Herdenplan statt des genetisch besten, sonst stünde bei fast allen derselbe.
    im: Map(kennung → Planzeile). Hat der Bulle im Plan kein gesextes Sperma, bleibt der beste mit gesextem Sperma stehen. */
export function gesextImPlan(r, tiere, im, bestand) {
  const ref = bezug(r);
  return tiere.map(x => {
    const z = im.get(x.kennung), b = z?.bulle, t = z?.kuh;
    if (!x.bulle || !b || !hatGesext(b, bestand)) return x;
    const kalb = "RZEURO" in t.w && "RZEURO" in b.w ? (t.w.RZEURO + b.w.RZEURO) / 2 : null;
    return {...x, bulle: {kennung: b.kennung, name: b.name || b.kennung, rang: z.rang, punkte: rund(z.punkte, 1), abstand: rund(z.verlust, 1), portionen: portionen(bestand, b.kennung, "gesext"), plan: true},
      euro: {...x.euro, gesext: wirtschaft(r, t, kalb, ref, "gesext"), konventionell: wirtschaft(r, t, kalb, ref, "konv")}};
  });
}

/** Bedarf aus dem Herdenplan gegen den eigenen Vorrat */
export function vorrat(r, plan, bestand) {
  const x = new Map(), an = (k, s) => { const key = k + "|" + s; if (!x.has(key)) x.set(key, {bulle: k, sperma: s, bedarf: 0, vorrat: 0}); return x.get(key) };
  for (const z of plan) if (z.bulle) an(z.bulle.kennung, z.sperma).bedarf++;
  for (const [k, l] of bestand) for (const y of l) an(k, y.sperma).vorrat += y.portionen;
  const zeilen = [...x.values()].map(z => ({...z, name: r.tiere.get(z.bulle)?.name || z.bulle, fehlt: Math.max(0, z.bedarf - z.vorrat), gedeckt: Math.min(z.bedarf, z.vorrat)}))
    .sort((a, b) => b.fehlt - a.fehlt || b.bedarf - a.bedarf || (a.name < b.name ? -1 : 1));
  return {zeilen, gedeckt: zeilen.reduce((a, z) => a + z.gedeckt, 0), bestellen: zeilen.reduce((a, z) => a + z.fehlt, 0)};
}
