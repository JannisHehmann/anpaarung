// Oberfläche der iPhone-App: Seiten, Navigation und Eingaben. Gerechnet wird in kern.js und planung.js, gespeichert in daten.js.
import {profilpunkte, kurzname, $, $$, h, zahl, euro, tag, alsZahl, mwert, icon, mk, ampel, punkt, sicher, hinweis, fakt, seg, chips, melde, tun, blatt, zu, frage, eingabe, weitergeben, verlauf, diagramm, profil, nameMitZeichen, ton, zuchtMarken} from "./teile.js";
import {Rechner, geprueft, pruefen, standard, heuteText, tage, rund} from "./kern.js";
import * as pl from "./planung.js";
import * as dat from "./daten.js";
import * as mlp from "./mlp.js";
import {berichtLesen} from "./mlp_lesen.js";
import {istXls} from "./xls.js";
import * as hl from "./herdenliste.js";
import * as ab from "./abgleich.js";
import {GRUPPEN, MERKMALE, DEFEKTE, NUMERISCH, BEREICHE, STANDARD} from "./katalog.js";

let D = null, A = null, R = null, C = {};      // Datenbestand, Arbeitsfassung, Rechner, gemerkte Ergebnisse
const app = $("#app"), S = {kuehe: {q: "", f: "alle", s: "nr"}, bullen: {q: "", f: "lieferbar"}, plan: {q: ""}, ansicht: "exterieur"}, stelle = {};
const sorten = {konventionell: "konv.", gesext: "gesext"};

// ----- Rechnen -----
function neuRechnen() { A = dat.aufbau(D); R = null; C = {} }
const rechner = () => R ??= new Rechner(A.tiere, A.einst);
const merk = (n, fn) => C[n] ??= fn();
const selektion = () => merk("sel", () => pl.selektion(rechner()));
const selVon = k => merk("selk", () => new Map(selektion().map(x => [x.kennung, x]))).get(k);
const zustandVon = t => pl.zustand(rechner(), t, A.ereignisse.get(t.kennung));
/** Tiere, bei denen schon Gründe oder deine eigene Festlegung gegen die Zucht sprechen; sie bekommen kein gesextes Sperma */
const nichtZucht = () => merk("nz", () => {
  const aus = new Map(), r = rechner(); if (!A.einst.einteilung.plan) return aus;
  const kv = mlp.kurven(D.herde.mlp);
  for (const t of r.aktive) {
    const w = mlp.vonHand(t);
    if (w.stufe || w.womit) { if (["abgang", "verkauf"].includes(w.stufe)) aus.set(t.kennung, "von dir für den Abgang vorgesehen"); else if (w.womit && w.womit !== "milch") aus.set(t.kennung, `von dir für „${mlp.WOMIT[w.womit].name}“ vorgesehen`); continue }
    const g = mlp.gruende(r, t, zustandVon(t), mlp.auswerten(D.herde.mlp, kv, t.kennung, A.einst.einteilung.zellen));
    if (g.length) aus.set(t.kennung, "kein gesextes Sperma: " + g.map(x => x.text).join("; "));
  }
  return aus;
});
const gesextRoh = () => merk("gesr", () => pl.gesext(rechner(), A.ereignisse, A.bestand, null, nichtZucht()));
const einteilung = () => merk("ein", () => mlp.einteilen(rechner(), D.herde.mlp, zustandVon, gesextRoh()));
const inZucht = k => !A.einst.einteilung.plan || einteilung().von.get(k)?.womit === "milch";
/** Wer für die Nachzucht nicht gebraucht wird, bekommt auch kein gesextes Sperma */
const ausGesext = () => merk("aus", () => { const aus = new Map(nichtZucht()); if (A.einst.einteilung.plan) for (const x of gesextRoh().tiere) if (x.gewaehlt && !inZucht(x.kennung)) aus.set(x.kennung, "für die Nachzucht nicht gebraucht"); return aus });
const gesext = () => merk("ges", () => ausGesext().size === nichtZucht().size ? gesextRoh() : pl.gesext(rechner(), A.ereignisse, A.bestand, null, new Map([...ausGesext(), ...rechner().aktive.filter(t => !inZucht(t.kennung) && !ausGesext().has(t.kennung)).map(t => [t.kennung, "für die Nachzucht nicht gebraucht"])])));
const plan = () => merk("plan", () => pl.herdenplan(rechner(), A.ereignisse, new Set(gesext().tiere.filter(x => x.gewaehlt).map(x => x.kennung)), A.bestand, A.einst.einteilung.plan ? new Set(einteilung().tiere.filter(x => x.womit === "milch").map(x => x.kennung)) : null));
const imPlan = () => merk("implan", () => new Map(plan().zeilen.map(z => [z.kuh.kennung, z])));
const jeBulle = k => merk("jebulle", () => { const n = new Map(); for (const z of plan().zeilen) if (z.bulle) n.set(z.bulle.kennung, (n.get(z.bulle.kennung) || 0) + 1); return n }).get(k) || 0;
let vorlauf = 0;
/** Ranglisten in kleinen Häppchen vorausrechnen, damit Plan und Kuhseiten sofort da sind */
function vorrechnen() {
  const nr = ++vorlauf; let i = 0;
  const weiter = () => {
    if (nr !== vorlauf || !D) return;
    const r = rechner(), t0 = performance.now();
    while (i < r.aktive.length && performance.now() - t0 < 25) r.rangliste(r.aktive[i++]);
    if (i < r.aktive.length) setTimeout(weiter, 15); else setTimeout(() => { if (nr === vorlauf && D) imPlan() }, 15);
  };
  setTimeout(weiter, 400);
}
/** Eigene Eingaben ändern: erst auf dem Gerät speichern, dann gilt die Änderung. `ganz`: Zuchtwerte oder Regeln betroffen */
let kette = Promise.resolve();
const nacheinander = fn => { const lauf = kette.then(fn); kette = lauf.catch(() => {}); return lauf };
const aendern = (fn, ganz) => nacheinander(async () => {
  const e = structuredClone(D.eigenes);
  fn(e);
  e.geaendert = new Date().toISOString();
  await dat.eigenesSpeichern(e);
  D = {herde: D.herde, eigenes: e};
  if (ganz) { neuRechnen(); vorrechnen() } else { A = {...dat.aufbau(D)}; if (R) R.tiere = A.tiere; C = {sel: C.sel, selk: C.selk} }
  leiste(); abgleichBald();
});

// ----- Abgleich mit anderen Geräten (nur wenn eingerichtet) -----
let V = null, laeuft = null, nochmals = false, abUhr, wartet = false;
const abgleichBald = () => { if (V) { clearTimeout(abUhr); abUhr = setTimeout(abgleichen, 2000) } };
function abgleichen() {
  if (!V || !D) return Promise.resolve();
  if (laeuft) { nochmals = true; return laeuft }
  clearTimeout(abUhr);
  return laeuft = (async () => {
    let fehler = null;
    try {
      for (let i = 0; ; i++) try { await runde(); break } catch (x) { if (x.art !== "konflikt" || i > 4) throw x; await new Promise(ok => setTimeout(ok, 300 * (i + 1))) }
    } catch (x) { fehler = x; if (!x.art) console.warn(x) }
    if (V) { V = {...V, fehler: fehler && {text: fehler.message, art: fehler.art}, ...(fehler ? {} : {zuletzt: new Date().toISOString()})}; await dat.verbindungSpeichern(V).catch(() => {}) }
    laeuft = null; leiste(); abStand();
    if (nochmals) { nochmals = false; if (!fehler) abgleichBald() }
    return fehler;
  })();
}
/** Holen, zusammenführen, auf dem Gerät speichern, dann erst hochladen */
async function runde() {
  const u = await ab.uebersicht(V), sh = u["herde.json"], se = u["eigenes.json"];
  const fh = sh && sh !== V.shaH ? await ab.holen(V, sh) : null, fe = se && se !== V.shaE ? await ab.holen(V, se) : null;
  if (fh || fe) await nacheinander(async () => {
    const v = {...V}; let {herde, eigenes: e} = D;
    if (fh) { v.shaH = sh; v.herdeStand = fh.stand || ""; const neuer = v.herdeStand > (herde.stand || ""), basis = neuer ? fh : herde, alle = dat.zusammenlegen(basis, neuer ? herde : fh);
      // Milchkontrollen und Herdenlisten beider Geräte zusammenlegen; fehlt einer Seite etwas, gilt das Ergebnis als neuer Stand und wird hochgeladen
      if (alle !== basis) herde = {...alle, stand: new Date().toISOString()}; else if (neuer) herde = fh }
    if (fe) {
      const {marke, ...fern} = fe, basis = V.gesendet && marke === V.gesendet.marke ? V.gesendet.stand : V.basis;
      e = ab.zusammen(basis, e, fern);
      try { if (e.einst) pruefen(structuredClone(e.einst)) } catch { e.einst = (D.eigenes.geaendert || "") >= (fern.geaendert || "") ? D.eigenes.einst : fern.einst }
      Object.assign(v, {basis: fern, shaE: se, gesendet: null});
    }
    const neu = dat.pruefeStand({herde, eigenes: dat.nurBekannte(herde, {...dat.leer(), ...e})}), anders = herde !== D.herde || !ab.gleich({...neu.eigenes, geaendert: 0, sicherung: 0}, {...D.eigenes, geaendert: 0, sicherung: 0});
    await dat.mitVerbindung(neu, v, herde !== D.herde);
    D = neu; V = v;
    if (anders) { neuRechnen(); vorrechnen(); fernNeu() }
  });
  if (!sh || (D.herde.stand || "") > (V.herdeStand || "")) { const x = D.herde; V = {...V, shaH: await ab.ablegen(V, "herde.json", x, sh, "Herde und Bullen"), herdeStand: x.stand}; await dat.verbindungSpeichern(V) }
  if (!se || !ab.gleich(D.eigenes, V.basis)) {
    const stand = D.eigenes, marke = String(dat.neueId());
    V = {...V, gesendet: {marke, stand}}; await dat.verbindungSpeichern(V);        // bricht die Verbindung ab, ist beim nächsten Mal klar, was ankam
    const sha = await ab.ablegen(V, "eigenes.json", {...stand, marke}, se, "Eingaben");
    V = {...V, basis: stand, shaE: sha, gesendet: null}; await dat.verbindungSpeichern(V);
  }
}
const FORMULARE = ["zuchtziel", "grenzen", "annahmen", "merkmale"];
/** Neuer Stand vom anderen Gerät: sofort zeigen, aber keine halbfertige Eingabe wegwerfen */
function fernNeu() {
  const el = document.activeElement;
  if ($("#blatt").open || FORMULARE.includes(ort()[0]) || el && /INPUT|SELECT|TEXTAREA/.test(el.tagName)) { wartet = true; melde("Neuer Stand vom anderen Gerät ist da"); return }
  nochmal(); melde("Neuer Stand vom anderen Gerät");
}

// ----- Namen und Kennzeichen -----
const nr = t => t.stallnr || "–";
const kuhname = t => t.name || t.kennung;
const kuhtitel = t => [t.stallnr, t.name].filter(Boolean).join(" ") || t.kennung;
const bname = b => b.name || b.kennung;
/** Name für die Anzeige mit goldenem P und Rotfaktor */
const zname = nameMitZeichen;
const lak = t => t.laktation ? t.laktation + ". Laktation" : "Rind";
const liefert = k => (A.angebote.get(k) || []).filter(x => x.status !== "nicht lieferbar");
// ohne genug Zuchtwerte bestünde der Index nur aus Durchschnittswerten
const zindex = (r, b) => r.abdeckung(b.w) < 50 ? null : r.index(b.w);
const station = b => liefert(b.kennung).map(x => x.anbieter).join(", ") || b.anbieter || "Anbieter unbekannt";
// ----- Nur Bullen einer Station zeigen. Gilt für dieses Gerät und bleibt, bis man es umstellt; Plan und Rangfolge ändert es nicht -----
/** Ein Angebot der Station entscheidet; ohne Angebot zählt die Station, die beim Bullen eingetragen ist */
const vonStation = (b, x) => { const l = (A.angebote.get(b.kennung) || []).filter(a => a.anbieter === x); return l.length ? l.some(a => a.status !== "nicht lieferbar") : b.anbieter === x };
const stationen = () => merk("stat", () => { const n = {}; for (const b of rechner().bullen) for (const x of new Set([b.anbieter, ...(A.angebote.get(b.kennung) || []).map(a => a.anbieter)])) if (x && vonStation(b, x)) n[x] = (n[x] || 0) + 1; return Object.keys(n).filter(x => n[x] >= 5).sort((a, b) => (b === "OHG") - (a === "OHG") || a.localeCompare(b)) });
const nurStation = () => { let x = S.station; if (x === undefined) try { x = localStorage.getItem("station") } catch {} return S.station = stationen().includes(x) ? x : "" };
const stationSetzen = x => { S.station = x; try { localStorage.setItem("station", x) } catch {} };
const vorratText = k => ["konventionell", "gesext"].map(s => [pl.portionen(A.bestand, k, s), sorten[s]]).filter(x => x[0]).map(x => x.join(" ")).join(", ");
const vorratMarke = k => { const t = vorratText(k); return t ? mk("gut", "kanne", "Vorhanden: " + t) : kanneLeer() ? "" : mk("mittel", "korb", "Nicht vorhanden") };
/** Ohne einen einzigen Eintrag in der Kanne wäre „bestellen“ an jedem Bullen nur Rauschen */
const kanneLeer = () => ![...A.bestand.values()].some(l => l.some(x => x.portionen > 0));
const tgMarke = b => b && geprueft(b) ? mk("tg", "gut", "Töchtergeprüft") : "";
const offenMarke = b => ["aktiv", "unbekannt"].includes(b.status) ? mk("mittel", "info", "Lieferung nicht bestätigt") : "";
const sexMarke = b => b.gesext ? mk("tk", "sex", "gesext lieferbar") : "";
const heute = heuteText;

// ----- Navigation -----
const LEISTE = [["kuehe", "Kühe", "kuh"], ["plan", "Plan", "paar"], ["bullen", "Bullen", "bulle"], ["kanne", "Kanne", "kanne"], ["mehr", "Mehr", "mehr"]];
const GRUPPE = {"": "kuehe", kuehe: "kuehe", einteilung: "kuehe", selektion: "kuehe", durchschnitt: "kuehe", kuh: "kuehe", paar: "kuehe", plan: "plan", gesext: "plan", bestellen: "plan", bullen: "bullen", bulle: "bullen", kanne: "kanne"};
const sicherungFaellig = () => D && D.eigenes.geaendert && (!D.eigenes.sicherung || D.eigenes.geaendert > D.eigenes.sicherung && tage(D.eigenes.sicherung, heute()) >= 14);
function leiste() {
  const an = GRUPPE[ort()[0]] || "mehr", l = $("#leiste");
  l.hidden = !D; document.body.classList.toggle("mit", !!D);
  l.innerHTML = LEISTE.map(([k, n, i]) => `<a href="#/${k}" ${k === an ? 'aria-current="page"' : ""}>${icon(i)}${n}${k === "mehr" && (V ? V.fehler && V.fehler.art !== "netz" : sicherungFaellig()) ? '<span class="punkt" role="img" aria-label="Bitte ansehen"></span>' : ""}</a>`).join("");
}
const ort = () => location.hash.replace(/^#\/?/, "").split("/").map(decodeURIComponent);
function kopf(titel, zurueck, rechts = "") {
  $("#kopf").innerHTML = `${zurueck ? `<button aria-label="Zurück" id="zk">${icon("zurueck")}</button>` : ""}<h1>${h(titel)}</h1>${rechts}`;
  if (zurueck) $("#zk").onclick = () => tiefe > 0 ? history.back() : location.hash = "#/" + zurueck;
  document.title = titel;
}
let tiefe = -1, seitennr = 0, letzter = null;
async function zeigen(neu) {
  zu();
  const [s = "", a, b] = ort(), n = ++seitennr, h0 = location.hash;
  document.body.classList.toggle("mit", !!D);
  if (!D) return s === "abgleich" ? abgleichSeite() : start();
  if (!neu) {
    const st = history.state?.t;
    if (st == null) history.replaceState({t: ++tiefe}, ""); else tiefe = st;
  }
  leiste(); wartet = false;
  app.innerHTML = '<p class="laedt">Wird berechnet …</p>';
  await new Promise(ok => setTimeout(ok, R ? 0 : 30));       // Anzeige zuerst zeichnen lassen
  if (n !== seitennr) return;
  try { (SEITEN[s] || SEITEN.kuehe)(a, b) } catch (x) { console.error(x); kopf("Fehler", "kuehe"); app.innerHTML = hinweis("Diese Seite lässt sich nicht anzeigen: " + h(x.message)) }
  scrollTo(0, neu || stelle[h0 + tiefe] || 0);
  letzter = h0 + tiefe;
}
addEventListener("scroll", () => { if (letzter === location.hash + tiefe) stelle[letzter] = scrollY }, {passive: true});
addEventListener("hashchange", () => zeigen());
const nochmal = () => zeigen(scrollY || 1);

// ----- Kühe -----
const zahlen = s => (s || "").split(/\D+/).map(Number);
const nachNr = (a, b) => !a.stallnr - !b.stallnr || zahlen(a.stallnr)[0] - zahlen(b.stallnr)[0] || (a.stallnr || "").localeCompare(b.stallnr || "") || (a.kennung < b.kennung ? -1 : 1);
/** Treffergüte: Stallnummer genau, Stallnummer vorn, Name vorn, irgendwo in Name oder Ohrmarke */
function trifft(t, q) {
  const s = q.toLowerCase().replace(/\s+/g, " ").trim(), k = s.replace(/[^a-z0-9]/g, ""), n = (t.name || "").toLowerCase();
  if (!s) return 1;
  if ((t.stallnr || "").toLowerCase() === s) return 9;
  if (k && t.kennung.toLowerCase().endsWith(k) && k.length >= 3) return 7;
  if ((t.stallnr || "").toLowerCase().startsWith(s)) return 6;
  if (n.startsWith(s)) return 5;
  if (n.includes(s)) return 3;
  if (t.hbnr && String(t.hbnr).includes(s)) return 3;
  return k.length >= 3 && t.kennung.toLowerCase().includes(k) ? 2 : 0;
}
const suchfeld = (q, text) => `<div class="feld">${icon("suche")}<input id="q" type="search" enterkeyhint="search" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="${text}" aria-label="${text}" value="${h(q)}"></div>`;
/** Suchfeld mit Filterknöpfen über einer Liste */
function suchliste(z, text, knoepfe, oben, liste) {
  app.innerHTML = `${oben}<div class="such">${suchfeld(z.q, text)}${knoepfe ? chips(knoepfe, z.f) : ""}</div><div id="li"></div>`;
  const malen = () => { $("#li").innerHTML = liste(); $$("[data-s]").forEach(b => b.onclick = () => { z.s = b.dataset.s; malen() }) };
  $("#q").oninput = e => { z.q = e.target.value; malen() };
  $("#q").onkeydown = e => { if (e.key === "Enter") { e.target.blur(); const l = $$("#li .liste>a"); if (l.length === 1) l[0].click() } };
  $$("[data-chip]").forEach(b => b.onclick = () => { z.f = b.dataset.chip; $$("[data-chip]").forEach(x => x.setAttribute("aria-pressed", x === b)); malen() });
  malen();
}
const kuhzeile = (t, rechts, unten = "") => `<a class="${ton(t)}" href="#/kuh/${t.kennung}"><span class="nr">${h(nr(t))}</span><span class="mi"><b>${zname(t)}</b><small>${unten || `${t.name ? h(t.kennung) + " · " : ""}${lak(t)}${t.betrieb ? " · Betrieb " + h(t.betrieb) : ""}`}</small></span><span class="re">${rechts}</span></a>`;
function kuehe() {
  kopf("Kühe");
  const z = S.kuehe, gs = new Map(gesext().tiere.map(x => [x.kennung, x]));
  const F = {alle: () => 1, melk: t => t.laktation, jung: t => !t.laktation, gesext: t => gs.get(t.kennung)?.gewaehlt, rot: t => selVon(t.kennung)?.ampel === "rot"};
  suchliste(z, "Stallnummer, Name, Ohrmarke", [["alle", "Alle"], ["melk", "Kühe"], ["jung", "Jungvieh"], ["gesext", "Gesext"], ["rot", "Schwach"]], seg(DS_WAHL, "kuehe"), () => {
    const ds = auswahl(rechner(), {gruppe: "alle", nach: "index", tiere: "alle", anteil: 20}).alle;
    const l = rechner().aktive.filter(F[z.f]).map(t => [trifft(t, z.q), t]).filter(x => x[0]), ix = t => selVon(t.kennung)?.index ?? -999;
    l.sort((a, b) => b[0] - a[0] || (z.s === "ix" ? ix(b[1]) - ix(a[1]) : 0) || nachNr(a[1], b[1]));
    return `${ds.length && !z.q && z.f === "alle" ? `<a class="karte ds" href="#/durchschnitt"><span class="rang">Ø</span><span class="mi"><b>Deine Durchschnittskuh</b><small>RZG ${zahl(schnitt(ds, "RZG"), 1, 1)} · RZ€ ${zahl(schnitt(ds, "RZEURO"), 0)} · aus ${ds.length} Tieren</small></span>${icon("pfeil")}</a>` : ""}<div class="reihe zw fein leise" style="margin:.2rem .2rem .5rem"><span>${l.length === 1 ? "1 Tier" : l.length + " Tiere"}</span><button class="zweit" style="min-height:44px;padding:.2rem .8rem" data-s="${z.s === "ix" ? "nr" : "ix"}">Sortiert nach ${z.s === "ix" ? "Index" : "Stallnummer"}</button></div>
      ${l.length ? `<div class="liste breitliste">${l.map(([, t]) => { const x = selVon(t.kennung); return kuhzeile(t, `<span class="reihe" style="gap:.45rem;flex-wrap:nowrap">${gs.get(t.kennung)?.gewaehlt ? `<span class="mk tk">♀</span>` : ""}<span class="ixm ${x?.ampel || "grau"}">${punkt(x?.ampel || "grau")}${zahl(x?.index, 1, 1)}</span></span>`) }).join("")}</div>` : '<p class="laedt">Kein Tier gefunden.</p>'}`;
  });
}
function selektionsseite() {
  kopf("Selektion");
  const z = S.sel ??= {f: "rot"}, l = selektion(), n = a => l.filter(x => x.ampel === a).length, e = A.einst.selektion;
  app.innerHTML = `${seg(DS_WAHL, "selektion")}${chips([["rot", `Schwach ${n("rot")}`], ["gelb", `Beobachten ${n("gelb")}`], ["gruen", `Gut ${n("gruen")}`], ["grau", `Offen ${n("grau")}`]], z.f)}<div id="li" style="margin-top:.6rem"></div>`;
  const TEXT = {rot: `Die schwächsten ${zahl(e.anteil)} % nach deinem Zuchtziel. Entscheidungshilfe, keine Aussonderung.`, gelb: "Einzelne deutliche Schwächen oder knapp über der Schwelle.", gruen: "Nach den Zuchtwerten gut. Ob ein Tier für die Nachzucht gebraucht wird, steht unter Einteilung.", grau: "Zu wenige Zuchtwerte oder andere Rasse. Das heißt nicht schlecht."};
  const malen = () => {
    const x = l.filter(x => x.ampel === z.f);
    if (z.f === "rot") x.reverse();
    $("#li").innerHTML = `<p class="leise fein">${TEXT[z.f]}</p>${x.length ? `<div class="liste">${x.map(y => kuhzeile(A.tiere.get(y.kennung), `<span class="wert">${zahl(y.index, 1, 1)}</span>${y.rang ? `<small class="leise">${y.rang} von ${y.von}</small>` : ""}`,
      h(y.fehlt || (y.ampel === "gruen" ? (y.staerken.length ? "Stark: " + y.staerken.map(s => s.name).join(", ") : y.art) : y.schwaechen.length ? "Schwach: " + y.schwaechen.slice(0, 4).map(s => `${s.name} ${s.stand}`).join(", ") : y.art)))).join("")}</div>` : '<p class="laedt">Keine Tiere.</p>'}`;
  };
  $$("[data-chip]").forEach(b => b.onclick = () => { z.f = b.dataset.chip; $$("[data-chip]").forEach(x => x.setAttribute("aria-pressed", x === b)); malen() });
  malen();
}

const plus = (l, fn) => l.length ? `<ul class="pm">${l.map(fn).join("")}</ul>` : "";
const nachteile = a => [...a.nachteile.slice(0, 2).map(x => `${h(x.name)} <small class="leise">${h(x.text)}</small>`),
  ...a.risiken.filter(x => x.anteil >= 30 && x.anteil >= x.schnitt + 10 && !a.nachteile.some(n => n.name === x.name)).slice(0, 2).map(x => `${h(x.name)} <small class="leise">${x.anteil} % der Töchter unter ${zahl(x.schwelle)}, mit Ø-Bulle ${x.schnitt} %</small>`), ...a.hinweise.map(h)];
const minusZeile = t => `<li>${icon("minus").replace('class="ic"', 'class="ic m"')}<span>${t}</span></li>`;
/** Bulle auf einen Blick; Antippen rechnet ihn in die Zuchtwerte der Kuh darunter ein */
function bullenkarte(t, a, i) {
  const b = A.tiere.get(a.bulle), v = a.vorteile.slice(0, 3).map(x => h(x.name)).join(", "), n = nachteile(a)[0];
  return `<button type="button" class="karte bk ${vorratText(a.bulle) ? "da" : ""}${ton(b)}" data-b="${h(a.bulle)}" aria-pressed="false"><span class="top"><span class="rang">${i + 1}</span><span class="na"><b>${zname(b)}</b><small class="leise">${h(station(b))}</small></span><span class="pkt">${zahl(a.punkte, 1, 1)}</span></span>
    <span class="marken">${vorratMarke(a.bulle)}${tgMarke(b)}${offenMarke(b)}${b.gesext ? mk("tk", "sex", "gesext") : ""}${mk("", "", "Sicherheit " + a.sicherheit.stufe)}</span><ul class="pm">${v ? `<li>${icon("plus").replace('class="ic"', 'class="ic p"')}<span>${v}</span></li>` : ""}${n ? minusZeile(n) : ""}</ul></button>`;
}
const wahlGesext = k => A.einst.gesext.bevorzugt.includes(k) ? "bevorzugt" : A.einst.gesext.gesperrt.includes(k) ? "gesperrt" : "";
function kuh(k) {
  const t = A.tiere.get(k);
  if (!t || t.art !== "kuh") { kopf("Nicht gefunden", "kuehe"); app.innerHTML = hinweis("Dieses Tier ist nicht im Bestand."); return }
  kopf(kuhtitel(t), "kuehe", t.abgang ? "" : `<button id="be" aria-label="Kuh bearbeiten">${icon("stift")}</button>`);
  const st = nurStation(), r = rechner(), e = r.empfehlen(t, st ? 10 : 3, st ? b => vonStation(b, st) : null), s = selVon(k), z = pl.zustand(r, t, A.ereignisse.get(k)), l = t.leistung;
  const geplant = !t.abgang && !e.zu_jung && r.gruppe(t) === "Holstein" && r.empfehlen(t, 1).top.length && inZucht(k);
  const kopfz = [t.laktation ? z.tage != null && `${z.tage} Laktationstage` : z.alter != null && z.alter + " Monate alt", z.belegt ? `${z.tragend ? "tragend, " : ""}besamt ${tag(z.belegt)}${z.besamungen > 1 ? ` (${z.besamungen}.)` : ""}` : "nicht besamt"].filter(Boolean).join(" · ");
  app.innerHTML = `<section class="karte steck${ton(t)}"><div class="reihe zw"><div class="wer"><span class="gr">${zname(t)}</span><div class="fein">${h([t.name && t.kennung, lak(t), t.rasse].filter(Boolean).join(" · "))}</div><div class="fein">${h(kopfz)}</div>${zuchtMarken(t) ? `<div class="marken" style="margin:.35rem 0 0">${zuchtMarken(t)}</div>` : ""}</div>${s ? `<div class="urteil ${s.ampel}">${s.index != null ? `<b>${zahl(s.index, 1, 1)}</b>` : ""}<span>${punkt(s.ampel)}${{gruen: "Genetik gut", gelb: "Beobachten", rot: "Schwach", grau: "Offen"}[s.ampel]}</span></div>` : ""}</div>
    ${schwaechenTeil(r, t, e)}${e.abdeckung_kuh < 50 ? `<div class="fein rot">${e.abdeckung_kuh ? `Nur ${e.abdeckung_kuh} % der` : "Keine"} Zuchtwerte bekannt, Vorschlag unsicher</div>` : ""}${t.nichtInListe ? hinweis(`Steht nicht mehr in deiner Herdenliste vom ${tag(t.abgang)}, gilt deshalb als abgegangen.`) : t.abgang ? hinweis("Abgegangen am " + tag(t.abgang) + (t.abgangsgrund ? `, laut Milchkontrolle: ${h(t.abgangsgrund)}` : "")) : ""}${e.zu_jung ? '<div class="fein">Noch zu jung für die Besamung und deshalb noch nicht im Herdenplan. Die Vorschläge gelten für später.</div>' : ""}</section>
    ${t.abgang || geplant ? "" : EGK}
    ${r.passend(t).length && stationen().length > 1 ? `<div id="sf" style="margin-bottom:.9rem">${chips([["", "Alle Bullen"], ...stationen().map(x => [x, "Nur " + x])], st)}</div>` : ""}
    ${geplant ? `<h2 style="margin:.7rem .2rem .45rem">Dein Bulle laut Herdenplan</h2><div id="pb"><section class="karte leise">Die Herde wird verteilt …</section></div>` : ""}
    <h2 style="margin:.7rem .2rem .45rem">${st ? `${e.top.length ? `Die ${e.top.length} besten Bullen` : "Bullen"}: ${h(st)}` : geplant ? "Genetisch die drei besten" : "Die drei besten Bullen"}</h2>${st && e.top.length ? `<p class="fein leise" style="margin:-.2rem .2rem .5rem">${e.platz[0] === 1 ? "Der erste ist auch insgesamt der beste." : `Der erste liegt insgesamt auf Platz ${e.platz[0]}, ${zahl(e.abstand, 1, 1)} Punkte hinter ${zname(A.tiere.get(e.bester))}.`}</p>` : ""}${e.top.length ? `<div class="drei">${e.top.map((a, i) => bullenkarte(t, a, i)).join("")}</div>` : ""}${e.top.length ? "" : `<section class="karte">${h(e.grund || (st ? `Kein Bulle von ${st} hält bei dieser Kuh deine Grenzen ein. Die Gründe stehen unten bei den ausgeschlossenen Bullen.` : "") || "Alle Bullen sind durch deine Grenzen ausgeschlossen.")}</section>`}
    ${geplant ? EGK : ""}${mlpKarte(t)}
    <section class="karte zs" id="zs"></section>
    <section class="karte"><button class="zweit breit" id="an">${icon("suche")}Anderen Bullen prüfen</button>${e.weitere.length ? `<details><summary>Nächstbeste Bullen</summary><div class="liste">${e.weitere.map((a, i) => `<a class="${ton(A.tiere.get(a.bulle))}" href="#/paar/${k}/${a.bulle}"><span class="nr">${e.top.length + i + 1}</span><span class="mi"><b>${zname(A.tiere.get(a.bulle))}</b><small>${vorratText(a.bulle) ? "Vorhanden: " + vorratText(a.bulle) : "Bestellen"}</small></span><span class="wert">${zahl(a.punkte, 1, 1)}</span></a>`).join("")}</div></details>` : ""}
    ${e.ausgeschlossen.length ? `<details><summary>${e.ausgeschlossen.length} ausgeschlossene Bullen</summary><ul>${e.ausgeschlossen.slice(0, 40).map(a => `<li class="fein" style="padding:.3rem 0"><b>${zname(A.tiere.get(a.bulle))}</b> <span class="leise">${h(a.gruende.join("; "))}</span></li>`).join("")}</ul>${e.ausgeschlossen.length > 40 ? '<p class="fein leise">Gezeigt sind die 40 besten davon.</p>' : ""}</details>` : ""}</section>
    <section class="karte gsr" id="gs"><h2>Gesextes Sperma</h2><p class="leise">Wird berechnet …</p></section>
    <section class="karte"><h2>Mehr zum Tier</h2><dl>${fakt("Index (Herde = 100)", zahl(s?.index, 1, 1))}${fakt("Daten vollständig", e.abdeckung_kuh + " %")}${t.ort ? fakt("Steht bei", h(t.ort)) : ""}${fakt("Geboren", tag(t.geburt))}${fakt("Letzte Kalbung", tag(t.kalbung))}${fakt("Vater", h(t.vater || "unbekannt"))}${fakt("Muttervater", h(t.muttervater || "unbekannt"))}${fakt("Mutter", h(t.mutter || "unbekannt"))}${fakt("Eigene Inzucht", zahl(100 * r.baum.verwandt(...r.baum.von(k)), 1) + " %")}${l ? fakt("Leistung", `${zahl(l.m_kg, 0)} kg, ${zahl(l.f_proz, 2)} % F, ${zahl(l.e_proz, 2)} % E`) : ""}${fakt("Zuchtwerte", h((t.zw || "keine").replace("VIT, ", "")) + (t.st ? ", " + tag(t.st) : ""))}</dl>${t.notiz ? `<p class="fein leise">${h(t.notiz)}</p>` : ""}
    ${wertliste(t)}${ereignisliste(k)}${defektliste(r, t)}</section>`;
  if ($("#be")) $("#be").onclick = () => kuhBearbeiten(t);
  if ($("#eg")) einteilungKarte(t);
  $("#an").onclick = () => bulleWaehlen("Anderen Bullen prüfen", b => zw.waehle(b.kennung, 1));
  $$("#sf [data-chip]").forEach(b => b.onclick = () => { stationSetzen(b.dataset.chip); gewaehlt = {}; zeigen(scrollY || 1) });
  const gew = $("#sf [aria-pressed=true]"); if (gew && st) gew.parentNode.scrollLeft = Math.max(0, gew.offsetLeft - gew.parentNode.offsetLeft - 60);
  const zw = zuchtwerte(t, e.top.map(a => a.bulle)), n = seitennr;
  setTimeout(() => { if (n !== seitennr) return; if (geplant) { planKarte(t); const pb = imPlan().get(k)?.bulle; if (pb && (!st || vonStation(pb, st))) zw.plan(pb.kennung) } gesextKarte(t) }, 20);
}
/** Schwächen und Stärken aus den eigenen Zuchtwerten der Kuh; Antippen führt zur Zeile im Diagramm */
const kachel = (z, k) => `<button type="button" class="ka ${k}" data-zu="${z.id}" data-in="${z.ansicht}"><span class="n">${h(kurzname(z.id))}</span><b>${mwert(z.id, rund(z.wert, 2))}</b>${z.wort ? `<small>${h(z.wort)}</small>` : ""}</button>`;
function schwaechenTeil(r, t, e) {
  if (r.gruppe(t) !== "Holstein") return "";
  const p = profilpunkte(r.genetik(t)), gen = t.zw === "VIT, genomisch";
  if (!p.bekannt) return '<div class="sw"><h2>Schwächen</h2><p class="fein">Nicht bekannt, für dieses Tier fehlen eigene Zuchtwerte.</p></div>';
  const alle = [...p.deutlich.map(z => kachel(z, "rot")), ...p.leicht.map(z => kachel(z, "gelb"))], zeig = Math.max(4, Math.min(6, p.deutlich.length)), mehr = alle.slice(zeig);
  return `<div class="sw"><h2>${gen ? "Genomische Schwächen" : "Schwächen"}</h2>${gen ? "" : `<p class="fein leise">Nicht genomisch untersucht, Grundlage: ${h((t.zw || "eigene Zuchtwerte").replace("VIT, ", ""))}.</p>`}${alle.length ? `<div class="kas">${alle.slice(0, zeig).join("")}</div>${mehr.length ? `<details><summary>${mehr.length} weitere</summary><div class="kas">${mehr.join("")}</div></details>` : ""}` : '<p class="fein">Keine nennenswerte Schwäche in den bekannten Merkmalen.</p>'}
    ${p.stark.length ? `<p class="stk"><b>Stark:</b> ${p.stark.slice(0, 4).map(z => `${h(kurzname(z.id))} <b>${mwert(z.id, rund(z.wert, 2))}${/\(kg\)/.test(MERKMALE[z.id].name) ? " kg" : ""}</b>`).join(", ")}</p>` : ""}</div>`;
}
const KERNWERTE = ["RZG", "RZEURO", "RZM", "RZN", "RZS", "RZR", "RZE", "RZD", "GES"];
const ruhig = () => matchMedia("(prefers-reduced-motion:reduce)").matches;
let gewaehlt = {};       // zuletzt eingerechneter Bulle; bleibt beim Zurückblättern stehen, gilt nur für diese Kuh
/** Zuchtwerte der Kuh allein. Ein gewählter Bulle wird dazugerechnet: sein Wert und der erwartete Schnitt der Kälber */
function zuchtwerte(t, top) {
  const r = rechner(), el = $("#zs"), k = t.kennung; const punkte = profilpunkte(r.genetik(t)); let plan = null, bk = gewaehlt.k === k && A.tiere.has(gewaehlt.b) ? gewaehlt.b : null, extra = bk;
  const ansichten = [["exterieur", "Exterieur"], ["leistung", "Leistung"], ["gesundheit", "Gesundheit"]];
  const mal = () => {
    const b = bk && A.tiere.get(bk), g = r.genetik(t, b), fremd = b ? r.gruppe(t) !== r.gruppe(b) : r.gruppe(t) !== "Holstein";
    const wahl = [...new Set([plan, ...top, extra].filter(Boolean))], alle = wahl.map(x => A.tiere.get(x)), achse = new Map(Object.keys(MERKMALE).map(m => [m, alle.map(x => x.w[m]).filter(x => typeof x === "number")]));
    const kern = KERNWERTE.filter(m => m in t.w), zeilen = Object.values(g).flatMap(x => x.flatMap(y => y[1])), werte = new Map(zeilen.map(z => [z.id, z])), schwach = [...punkte.deutlich, ...punkte.leicht].slice(0, Math.max(4, Math.min(6, punkte.deutlich.length)));
    el.innerHTML = `<h2>Zuchtwerte ${b ? "mit " + zname(b) : "der Kuh"}</h2><div class="zsw"><div class="chips" role="group" aria-label="Bulle dazurechnen"><button type="button" data-zb="" aria-pressed="${!b}">Nur die Kuh</button>${wahl.map(x => `<button type="button" data-zb="${h(x)}" aria-pressed="${x === bk}">${x === plan ? "Plan: " : ""}${zname(A.tiere.get(x))}</button>`).join("")}</div><div class="seg">${ansichten.map(([x, n]) => `<button type="button" data-an="${x}" aria-pressed="${x === S.ansicht}">${n}</button>`).join("")}</div></div>
      ${b ? `<a class="knopf breit" id="gz" href="#/paar/${k}/${bk}">Genau ansehen und festhalten</a>` : `<p class="fein leise">Tippe einen Bullen an, dann wird er dazugerechnet.</p>`}
      ${b && !fremd && schwach.length ? `<div class="wird"><h3>Das wird aus den Schwächen</h3>${schwach.map(z => { const y = werte.get(z.id); return `<div><span>${h(kurzname(z.id))}</span><span class="zahl">${mwert(z.id, rund(z.wert, 2))} ${icon("pfeil")} ${y.kalb == null ? '<b class="leise">Bulle ohne Wert</b>' : `<b class="s-${y.stufe}">${mwert(z.id, rund(y.kalb, 2))}</b>`}</span></div>` }).join("")}</div>` : ""}
      ${kern.length ? `<div class="kz kern">${kern.map(m => { const y = b && !fremd && typeof b.w[m] === "number" ? (t.w[m] + b.w[m]) / 2 : null; return `<div><b>${mwert(m, y == null ? t.w[m] : rund(y, m === "RZEURO" ? 0 : 1))}</b><span>${h(MERKMALE[m].name.replace(/ \(.*/, ""))}</span>${b ? `<small class="leise">Kuh ${mwert(m, t.w[m])}<br>Bulle ${typeof b.w[m] === "number" ? mwert(m, b.w[m]) : "fehlt"}</small>` : ""}</div>` }).join("")}</div>` : hinweis("Für diese Kuh ist kein eigener Zuchtwert gespeichert." + (zeilen.some(z => z.geschaetzt) ? " Gezeigt sind Schätzungen aus der Abstammung (≈)." : ""))}
      ${fremd ? hinweis("Andere Rasse: Die Zuchtwerte haben eine eigene Vergleichsbasis und lassen sich nicht mit Holsteinwerten mitteln.") : ""}
      <div class="dl"><span><i class="f-kuh"></i>Kuh</span>${b ? `<span><i class="f-bulle"></i>${zname(b)}</span><span><i class="f-kalb"></i>Erwartete Kälber</span>` : ""}<span><i class="f-ziel"></i>Zielbereich</span></div><div class="dgg" id="dg"></div>
      <p class="fein leise">${b ? "Große Zahl: erwarteter Durchschnitt der Kälber, keine Zusage für ein einzelnes. Etwa zwei Drittel liegen im hellgrünen Band. " : ""}Der dunkle Strich ist das Mittel. ≈ und offener Kreis: aus der Abstammung geschätzt.${b && zeilen.some(z => z.versetzt) ? " Die Zuchtwerte der Kuh stammen von einer älteren Basis, der Vergleich ist nur ungefähr." : ""}</p>`;
    const bild = () => { $("#dg", el).innerHTML = diagramm(g[S.ansicht], {solo: !b, achse}) }; bild();
    $$("[data-an]", el).forEach(x => x.onclick = () => { S.ansicht = x.dataset.an; $$("[data-an]", el).forEach(y => y.setAttribute("aria-pressed", y === x)); bild() });
    $$("[data-zb]", el).forEach(x => x.onclick = () => waehle(x.dataset.zb || null));
    const c = $(".chips", el), an = $("[aria-pressed=true]", c); c.scrollLeft = Math.max(0, an.offsetLeft - c.offsetLeft - 60);
    karten();
  };
  const karten = () => $$(".bk").forEach(x => { x.setAttribute("aria-pressed", x.dataset.b === bk); x.onclick = () => waehle(x.dataset.b === bk ? null : x.dataset.b, x.dataset.b !== bk) });
  const waehle = (x, hin) => {
    if (x && x !== plan && !top.includes(x)) extra = x;
    bk = x; gewaehlt = {k, b: x}; mal();
    if (hin) el.scrollIntoView({behavior: ruhig() ? "auto" : "smooth", block: "start"});
  };
  mal();
  $$("[data-zu]").forEach(x => x.onclick = () => {
    if (S.ansicht !== x.dataset.in) $(`[data-an="${x.dataset.in}"]`, el).click();
    const z = $(`[data-m="${x.dataset.zu}"]`, el); z.scrollIntoView({behavior: ruhig() ? "auto" : "smooth", block: "center"}); z.classList.remove("blink"); void z.offsetWidth; z.classList.add("blink");
  });
  return {waehle, plan: x => { plan = x || null; mal() }};
}
const VORRANG = {1: " Vorrang haben deine besten Kühe.", 2: " Vorrang haben deine schwächsten Kühe."};
/** Bulle aus dem Herdenplan und warum er vom genetisch besten abweicht */
function planKarte(t) {
  const z = imPlan().get(t.kennung), g = `${plan().grenze} Tiere (${zahl(A.einst.regeln.bulle_max_anteil)} %)`;
  if (!z?.bulle) { $("#pb").innerHTML = '<section class="karte">Für dieses Tier ist im Herdenplan kein passender Bulle frei.</section>'; return }
  const st = nurStation();
  if (st && !vonStation(z.bulle, st)) { $("#pb").innerHTML = `<section class="karte"><b>${zname(z.bulle)}</b> <span class="leise">von ${h(station(z.bulle))}, bei ${h(st)} nicht zu haben</span></section>`; return }
  const b = z.top[0], gleich = b.kennung === z.bulle.kennung;
  const grund = gleich ? `Er ist auch genetisch der beste für diese Kuh und insgesamt für ${jeBulle(b.kennung)} Tiere eingeplant, erlaubt sind ${plan().grenze} (${zahl(A.einst.regeln.bulle_max_anteil)} %).`
    : `Genetisch vorn liegt <b>${zname(b)}</b>, ${zahl(z.verlust, 1, 1)} Punkte besser. ${jeBulle(b.kennung) >= plan().grenze ? `Er ist aber schon für ${g} eingeplant, mehr erlaubt deine Grenze je Bulle nicht.${VORRANG[A.einst.regeln.plan_vorrang] || ""}` : "Für die Herde insgesamt ist diese Verteilung besser."}`;
  $("#pb").innerHTML = `${bullenkarte(t, rechner().anpaarung(t, z.bulle), z.rang - 1)}<p class="fein leise" style="margin:.1rem .2rem .9rem">${grund}${z.sperma === "gesext" ? " Vorgesehen ist gesextes Sperma." : ""}</p>`;
}
function gesextKarte(t) {
  const r = rechner(), x = pl.gesextImPlan(r, pl.gesext(r, A.ereignisse, A.bestand, t.kennung, new Map([...ausGesext(), ...(inZucht(t.kennung) || ausGesext().has(t.kennung) ? [] : [[t.kennung, "für die Nachzucht nicht gebraucht"]])])).tiere.filter(y => y.kennung === t.kennung), imPlan(), A.bestand)[0];
  if (!x) return $("#gs").remove();
  const F = {ja: ["gut", "gut", "Ja, jetzt gesext"], vorgemerkt: ["blau", "info", "Vorgemerkt für gesext"], nein: ["", "minus", "Nein, konventionell"], offen: ["", "info", "Keine Aussage möglich"]}[x.ergebnis];
  $("#gs").innerHTML = `<h2>Gesextes Sperma</h2>${mk(...F)}<p>${h(x.begruendung)}</p>${x.bulle ? `<p>${x.bulle.plan ? "Bulle laut Herdenplan, auch gesext zu haben" : "Bester Bulle mit gesextem Sperma"}: <a href="#/paar/${t.kennung}/${x.bulle.kennung}"><b>${zname(A.tiere.get(x.bulle.kennung))}</b></a>, Rang ${x.bulle.rang}. ${x.bulle.portionen ? mk("gut", "kanne", x.bulle.portionen + " vorhanden") : mk("mittel", "korb", "Bestellen")}</p><div class="kz"><div><b>${euro(x.euro.gesext)}</b><span>gesext</span></div><div><b>${euro(x.euro.konventionell)}</b><span>konventionell</span></div><div><b>${euro(x.euro.fleisch)}</b><span>Fleischrind</span></div></div><p class="fein leise">Erwarteter Wert einer Besamung nach deinen Preisen und Annahmen.</p>` : ""}
    <label class="f">Meine Vorgabe für dieses Tier<select id="gw"><option value="">nach Rangfolge</option><option value="bevorzugt">bevorzugt gesext</option><option value="gesperrt">nie gesext</option></select></label>`;
  $("#gw").value = wahlGesext(t.kennung);
  $("#gw").onchange = tun(async e => {
    const w = e.target.value;
    await aendern(d => { const x = d.einst = structuredClone(A.einst); for (const f of ["bevorzugt", "gesperrt"]) x.gesext[f] = [...x.gesext[f].filter(y => y !== t.kennung), ...(w === f ? [t.kennung] : [])] }, 1);
    melde("Gespeichert"); gesextKarte(t);
  });
}
const gruppenVon = t => { const g = {}; for (const [m, x] of Object.entries(MERKMALE)) if (m in t.w && !DEFEKTE.includes(m)) (g[x.gruppe] ??= []).push(m); return g };
const wertliste = t => { const g = gruppenVon(t); return Object.keys(g).length ? `<details><summary>Alle Zuchtwerte</summary>${Object.entries(g).map(([n, ms]) => `<h3 style="margin:.8rem 0 .2rem">${h(n)}</h3><table class="tab">${ms.map(m => `<tr><td>${h(MERKMALE[m].name)}<td class="zahl"><b>${mwert(m, t.w[m])}</b></tr>`).join("")}</table>`).join("")}</details>` : hinweis("Für dieses Tier ist kein Zuchtwert gespeichert.") };
const ereignisliste = k => { const l = (A.ereignisse.get(k) || []).slice(0, 12); return l.length ? `<details><summary>Besamungen und Kalbungen</summary><table class="tab">${l.map(x => `<tr><td>${tag(x.datum)}<td>${h(x.art)}<td>${h(x.bulle ? A.tiere.get(x.bulle)?.name || x.bulle : "")}</tr>`).join("")}</table></details>` : "" };
const defektliste = (r, t) => `<details><summary>Erbfehler</summary><table class="tab">${DEFEKTE.map(d => { const w = t.w[d], p = t.art === "kuh" && !w ? r.traeger(t.kennung, d) : null; return `<tr><td>${h(MERKMALE[d].name)}<td>${w ? `<b class="${w === "frei" ? "" : "rot"}">${h(w)}</b>` : `unbekannt${p && p[0] >= .1 ? `, laut Abstammung zu ${rund(100 * p[0])} % Träger` : ""}`}</tr>` }).join("")}</table></details>`;

function kuhBearbeiten(t) {
  const f = (k, n, typ, zusatz = "") => `<label class="f">${n}<input name="${k}" type="${typ}" value="${h(t[k])}" ${zusatz}></label>`;
  const d = blatt("Kuh bearbeiten", `<form id="kf"><p class="fein leise">Gilt nur auf diesem iPhone.</p>${f("stallnr", "Stallnummer", "text")}${f("name", "Name", "text")}${f("laktation", "Laktation (0 = Rind)", "text", 'inputmode="numeric"')}${f("kalbung", "Letzte Kalbung", "date")}${f("notiz", "Notiz", "text")}${f("abgang", "Abgegangen am (leer = im Bestand)", "date")}<button class="breit">Speichern</button></form>`);
  $("#kf", d).onsubmit = tun(async () => {
    const o = D.herde.tiere.find(x => x.kennung === t.kennung) || (t.nurMlp && D.herde.mlp.n[t.kennung] ? {stallnr: D.herde.mlp.n[t.kennung]?.[0], name: D.herde.mlp.n[t.kennung]?.[1], laktation: t.laktation, kalbung: t.kalbung} : {}), neu = Object.fromEntries(["einteilung", "stufe", "womit"].filter(f => t[f]).map(f => [f, t[f]]));
    for (const i of $$("input", d)) {
      let w = i.value.trim() || null;
      if (i.name === "laktation" && w !== null) { w = alsZahl(w); if (!Number.isInteger(w) || w < 0 || w > 20) throw new Error("Die Laktation muss eine ganze Zahl ab 0 sein") }
      if (i.type === "date" && w && w > heute()) throw new Error("Das Datum liegt in der Zukunft");
      if (w !== (o[i.name] ?? null) && (w !== (t[i.name] ?? null) || i.name in (D.eigenes.tier[t.kennung] || {}))) neu[i.name] = w;
    }
    await aendern(e => { if (Object.keys(neu).length) e.tier[t.kennung] = neu; else delete e.tier[t.kennung] }, 1);
    zu(); melde("Gespeichert"); nochmal();
  });
}

// ----- Einteilung: Stufe (Elite, Zucht, Beobachten, Abgang) und womit belegt wird -----
const indexText = y => y.index == null && y.schaetz != null ? `<span class="wert leise">≈ ${zahl(y.schaetz, 0)}</span><small class="leise">geschätzt</small>` : `<span class="wert">${zahl(y.index, 1, 1)}</span><small class="leise">Index</small>`;
const EGK = `<section class="karte" id="eg"></section>`;
const egMarke = (g, n = mlp.STUFE[g]?.name ?? mlp.WOMIT[g].name) => `<span class="eg ${g}">${h(n)}</span>`;
const egMarken = y => `${egMarke(y.stufe)}${y.womit === "keine" ? "" : " " + egMarke(y.womit)}`;
function einteilungsseite() {
  kopf("Einteilung", "", `<button id="cs" aria-label="Einteilung als Tabelle weitergeben">${icon("teilen")}</button>`);
  const x = einteilung(), z = S.ein ??= {f: "elite"}, w = A.einst.wirtschaft, e = A.einst.einteilung, letzte = y => y.a.letzte?.[3] ?? null, v = x.verkauf, zeigV = e.verkauf > 0 || x.zahl.verkauf > 0;
  if (z.f === "verkauf" && !zeigV) z.f = "abgang";
  const nachRang = (a, b) => (a.rang ?? 999) - (b.rang ?? 999), fest = y => y.gruende.some(g => g.art === "liste"), art = y => y.klaeren ? 0 : y.index != null ? 1 : y.kandidat ? 2 : 3;
  const reihe = {verkauf: (a, b) => (a.kalbt || "9") < (b.kalbt || "9") ? -1 : 1, elite: nachRang, zucht: nachRang, milch: nachRang, beobachten: (a, b) => art(a) - art(b) || nachRang(a, b), abgang: (a, b) => fest(a) - fest(b) || !!a.z.belegt - !!b.z.belegt || (letzte(a) ?? 99) - (letzte(b) ?? 99),
    embryo: (a, b) => !!a.z.belegt - !!b.z.belegt || a.kuh - b.kuh || (b.z.alter ?? 0) - (a.z.alter ?? 0), fleisch: (a, b) => !!a.z.belegt - !!b.z.belegt || b.kuh - a.kuh || (b.z.alter ?? 0) - (a.z.alter ?? 0)};
  const TEXT = {verkauf: `Bis ${tag(v.bis)} hast du ${v.pool} Färsen, die frisch abgekalbt haben oder tragend sind. Für die eigene Herde brauchst du davon ${v.noetig}. ${v.pool > v.noetig ? "Verkauft werden die genetisch schwächsten, die besten bleiben." : "Im Moment ist also keine übrig."}${v.unsicher ? ` ${v.unsicher} Rinder sind belegt, aber noch nicht sicher tragend, sie zählen nicht mit.` : ""}${v.geschaetzt ? ` ${v.geschaetzt} Färsen haben keine eigenen Zuchtwerte. Ihr Wert ist aus den Eltern geschätzt (≈) und kann deutlich danebenliegen. Sie stehen deshalb unter „Beobachten“, bis sie untersucht sind.` : ""}`,
    elite: `Kernzucht: eigene genomische Zuchtwerte, Index ab ${zahl(e.elite)}, Milch und Zellen in Ordnung. Sie bekommen immer einen Milchbullen.`, zucht: `Regelzucht: Index ${zahl(e.zucht_ab)} bis ${zahl(e.elite)}. Milchbullen bekommen die besten, bis genug Kuhkälber erwartet werden.`, beobachten: "Hier fehlt noch etwas zur Entscheidung, oder das Tier ist genetisch schwächer. Oben stehen die, bei denen du etwas klären musst.", abgang: "Zuchtuntauglich, abmelken oder verkaufen. Oben stehen die, die in deiner Herdenliste noch nicht so stehen. Ob ein Tier geht, entscheidest du.",
    milch: "Diese Tiere bekommen im Herdenplan einen Milchbullen, die besten zuerst.", embryo: `Trägertiere für ${zahl(e.embryonen)} Embryonen im Jahr, freie Rinder zuerst. Das Kalb zählt mit: Bei ${zahl(e.embryo_tragend)} % tragend und ${zahl(e.embryo_weiblich)} % weiblich sind das etwa ${zahl(x.ausEmbryo)} Kuhkälber für Nachzucht oder Verkauf. ${x.nochmal ? `Passende Tiere gibt es ${x.zahl.embryo}. ${x.nochmal} Embryonen sind deshalb als zweiter Versuch gerechnet, wenn der erste nicht hält.` : "Wird ein Tier davon nicht tragend, passt danach eine Fleischrasse."}${x.uebrig ? ` Für weitere ${x.uebrig} Embryonen fehlen passende Tiere.` : ""}`, fleisch: "Diese Tiere sollen tragend werden, aber ihr Kalb wird nicht gebraucht. Es geht weg und zählt nicht für die Nachzucht."};
  const zaehler = (t, u, n, f) => `<div class="zielw" style="margin-top:.8rem"><span><b>${t}</b><br><small class="leise">${u}</small></span><span class="zaehl"><button class="zweit" data-${f}="-1" aria-label="${t}: weniger">${icon("minus")}</button><b>${n}</b><button class="zweit" data-${f}="1" aria-label="${t}: mehr">${icon("plus")}</button></span></div>`;
  const knopf = l => l.map(g => [g, `${g === "verkauf" ? "Verkauf" : (mlp.STUFE[g] || mlp.WOMIT[g]).name} ${x.zahl[g]}`]);
  app.innerHTML = `${seg(DS_WAHL, "einteilung")}<section class="karte">${zaehler("Reproduktionsrate", "Anteil der Kühe, den eigene Färsen im Jahr ersetzen", zahl(w.remontierung) + " %", "r")}${zaehler("Färsen verkaufen", "Abgekalbte Färsen im Monat, zusätzlich zum eigenen Bedarf", zahl(e.verkauf), "v")}${zaehler("Embryonen", "So viele setzt du im Jahr ein", zahl(e.embryonen), "e")}
    <div class="kz" style="margin-top:.8rem"><div><b>${x.bedarf}</b><span>Kuhkälber nötig</span></div><div><b>${x.erwartet}</b><span>Kuhkälber erwartet</span></div><div><b>${x.ausEmbryo}</b><span>davon aus Embryonen</span></div></div>
    <p class="fein leise">${x.melk} Kühe, ${zahl(w.remontierung)} % Ersatz${e.verkauf ? `, ${zahl(12 * e.verkauf)} Verkaufsfärsen im Jahr` : ""}, ${zahl(w.verluste)} % Aufzuchtverluste, ${zahl(e.sicherheit)} % Sicherheit${e.verkauf ? " auf den eigenen Bedarf" : ""}${e.extern ? `, abzüglich ${zahl(e.extern)} zugekaufte Kuhkälber` : ""}. <a href="#/annahmen">Grenzen ändern</a></p>${x.reicht && x.gesext_alle < x.zahl.milch - 2 ? `<p class="fein leise">Bekämen alle mit Milchbullen gesextes Sperma, würden rund ${x.gesext_alle} Tiere reichen. <a href="#/annahmen">Anteil ändern</a></p>` : ""}${x.reicht ? "" : hinweis(`Das reicht für dieses Ziel nicht: Erwartet werden nur ${x.erwartet} von ${x.bedarf} Kuhkälbern.${e.verkauf ? ` Nach deinem eigenen Bedarf bleiben damit etwa <b>${zahl(x.verkaufbar, 1)} Verkaufsfärsen im Monat</b>.` : ""} ${A.einst.gesext.anteil < 100 ? `Mehr gesextes Sperma hilft, zurzeit sind es ${zahl(A.einst.gesext.anteil)} % der geeigneten Tiere. <a href="#/annahmen">Anteil ändern</a>` : "Mehr Embryonen, ein niedrigeres Ziel oder zugekaufte Kuhkälber helfen."}`)}${e.verkauf ? aussichtTeil(e.verkauf) : ""}${D.herde.mlp?.stand ? "" : hinweis('Noch ohne Milchkontrolle, Milch und Zellzahl zählen deshalb nicht mit. <a href="#/mlp">Bericht einlesen</a>', "info")}${e.plan ? "" : hinweis("Der Herdenplan verteilt Milchbullen zurzeit auf alle Tiere.", "info")}</section>
    <h3 class="egt">Zuchtstatus</h3><div class="egc">${chips(knopf(["elite", "zucht", "beobachten", "abgang", ...(zeigV ? ["verkauf"] : [])]), z.f)}</div><h3 class="egt">Nächste Belegung</h3><div class="egc">${chips(knopf(["milch", "embryo", "fleisch"]), z.f)}</div><div id="li" style="margin-top:.6rem"></div>`;
  const malen = () => {
    const l = x.tiere.filter(y => y.stufe === z.f || y.womit === z.f || y.gruppe === z.f).sort((a, b) => reihe[z.f](a, b) || (a.kennung < b.kennung ? -1 : 1));
    $("#li").innerHTML = `<p class="leise fein">${TEXT[z.f]}</p>${l.length ? `<div class="liste breitliste">${l.map(y => kuhzeile(A.tiere.get(y.kennung), y.kuh && letzte(y) != null && ["abgang", "fleisch"].includes(z.f) ? `<span class="wert">${zahl(letzte(y), 1)} kg</span><small class="leise">${tag(y.a.letzte[0]).slice(0, 6)}</small>` : indexText(y),
      `${y.kuh ? "" : "Rind · "}${h(y.satz)}<b>${h(y.wann)}</b><span class="egz">${egMarken(y)}</span>`)).join("")}</div>` : '<p class="laedt">Keine Tiere.</p>'}${z.f === "verkauf" ? rest(v.behalten, "Für dich nötig, die schwächsten zuerst", "Willst du trotzdem mehr verkaufen, fang oben an.") + rest(v.offen, "Offen, auch die Eltern sind unbekannt", "Diese bleiben vorerst bei dir. Eine genomische Untersuchung vor dem Abkalben klärt es.") : ""}`;
  };
  const rest = (l, titel, text) => l.length ? `<h2 style="margin:.7rem .2rem .2rem">${titel} (${l.length})</h2><p class="leise fein">${text}</p><div class="liste breitliste">${l.map(k => { const y = x.von.get(k); return kuhzeile(A.tiere.get(k), indexText(y), `${y.kuh ? "Gekalbt am" : "Kalbt etwa am"} ${tag(y.kalbt)}`) }).join("")}</div>` : "";
  $$("[data-chip]").forEach(b => b.onclick = () => { z.f = b.dataset.chip; $$("[data-chip]").forEach(y => y.setAttribute("aria-pressed", y === b)); malen() });
  $$("[data-r],[data-v],[data-e]").forEach(b => b.onclick = tun(async () => { const n = structuredClone(A.einst); if (b.dataset.v) n.einteilung.verkauf = Math.min(50, Math.max(0, n.einteilung.verkauf + +b.dataset.v)); else if (b.dataset.e) n.einteilung.embryonen = Math.min(500, Math.max(0, n.einteilung.embryonen + 5 * b.dataset.e)); else n.wirtschaft.remontierung = Math.min(60, Math.max(5, n.wirtschaft.remontierung + +b.dataset.r)); const c = $$(".egc .chips").map(y => y.scrollLeft); await einstSpeichern(n); const y = scrollY; einteilungsseite(); $$(".egc .chips").forEach((q, i) => q.scrollLeft = c[i]); scrollTo(0, y) }));
  $("#cs").onclick = tun(async () => {
    const q = s => `"${String(s ?? "").replace(/^([=+@-])(?=\D)/, "'$1").replace(/"/g, '""')}"`, kom = s => s == null ? "" : String(s).replace(".", ",");
    const t = "\ufeff" + [["Stallnummer", "Ohrmarke", "Name", "Laktation", "Bisher in der Herdenliste", "Zuchtstatus", "Nächste Belegung", "Begründung", "Wann", "Hinweise", "Index", "Milch kg zuletzt", "Milch im Vergleich (100 = Herde)", "Zellzahl Mittel", "Belegt am"], ...x.tiere.map(y => { const t = A.tiere.get(y.kennung); return [t.stallnr, t.kennung, t.name, t.laktation, t.zuchtstatus, mlp.STUFE[y.stufe].name + (y.gruppe === "verkauf" && y.stufe === "abgang" ? " (Verkauf)" : ""), mlp.WOMIT[y.womit].name, y.satz, y.wann, y.hinweise.join(" "), kom(y.index), kom(letzte(y)), y.a.milch, y.a.zellen_mittel, y.z.belegt && tag(y.z.belegt)] })].map(z => z.map(q).join(";")).join("\r\n");
    if (await weitergeben(`Einteilung-${heute()}.csv`, t, "text/csv")) melde("Einteilung weitergegeben");
  });
  malen();
}
/** Was heute besamt wird, kalbt erst in rund drei Jahren selbst ab. Bis dahin zählt das vorhandene Jungvieh */
function aussichtTeil(ziel) {
  const a = mlp.aussicht(rechner(), D.herde.mlp, zustandVon), j = Math.round((a.eka + 9) / 12 * 2) / 2;
  return `<details id="aus" open><summary>Wann sind die Färsen da?</summary><table class="tab"><tr><th>Zeitraum<th class="zahl">kalben<th class="zahl">für dich<th class="zahl">Verkauf im Monat</tr>${a.jahre.map((x, i) => `<tr><td>${i ? "Jahr darauf" : "Nächste 12 Monate"}<td class="zahl">${x.n}<td class="zahl">${Math.min(x.n, a.eigen)}<td class="zahl"><b>${x.verkauf ? "bis " + zahl(x.verkauf, 1) : "0"}</b></tr>`).join("")}</table><p class="fein leise">Gerechnet mit deinen vorhandenen Rindern ohne weitere Verluste, Erstkalbealter ${zahl(a.eka)} Monate. Was du heute besamst, kalbt erst in rund ${zahl(j)} Jahren selbst ab. Erst dann wirkt dein Ziel von ${zahl(ziel)} im Monat voll.</p></details>`;
}
function einteilungKarte(t) {
  const x = einteilung().von.get(t.kennung); if (!x) return $("#eg").remove();
  const w = mlp.vonHand(t), opt = (l, an) => l.map(([k, n]) => `<option value="${k}" ${an === k ? "selected" : ""}>${n}</option>`).join("");
  $("#eg").innerHTML = `<div class="reihe zw"><h2>Einteilung</h2><span class="egz">${egMarken(x)}</span></div>${x.gruende.length && !w.stufe ? `<ul class="gl">${x.gruende.map(g => `<li class="s${g.stufe}">${icon("warn")}<span>${h(g.text)}</span></li>`).join("")}</ul>${x.klaeren ? `<p>${h(x.klaeren)}</p>` : ""}` : `<p>${h(x.satz)}</p>`}${w.womit ? `<p>Belegung von dir festgelegt.</p>` : ""}<p><b>${h(x.wann)}</b></p>${x.hinweise.map(y => `<p class="fein leise">${h(y)}</p>`).join("")}${x.womit !== "milch" && A.einst.einteilung.plan ? '<p class="fein leise">Deshalb ist im Herdenplan kein Milchbulle vorgesehen. Die Bullen unten gelten, falls du sie trotzdem dafür nutzt.</p>' : ""}
    <div class="zwei"><label class="f">Zuchtstatus<select id="ew2">${opt([["", "Vorschlag der App"], ["elite", "Elite"], ["zucht", "Zucht"], ["beobachten", "Beobachten"], ["abgang", t.laktation ? "Abgang: abmelken" : "Abgang: ZU"], ["verkauf", "Abgang: verkaufen"]], w.stufe || "")}</select></label><label class="f">Nächste Belegung<select id="ew3" ${["abgang", "verkauf"].includes(w.stufe) ? "disabled" : ""}>${opt([["", "Vorschlag der App"], ["milch", "Milchbulle"], ["embryo", "Embryo"], ["fleisch", "Fleischrasse"]], w.womit || "")}</select></label></div>`;
  $("#ew2").onchange = $("#ew3").onchange = tun(async () => {
    const stufe = $("#ew2").value, womit = ["abgang", "verkauf"].includes(stufe) ? "" : $("#ew3").value;
    await aendern(e => { const y = {...e.tier[t.kennung]}; delete y.einteilung; if (stufe) y.stufe = stufe; else delete y.stufe; if (womit) y.womit = womit; else delete y.womit; if (Object.keys(y).length) e.tier[t.kennung] = y; else delete e.tier[t.kennung] }, 1); melde("Gespeichert"); nochmal();
  });
}

// ----- Milchkontrolle -----
function mlpKarte(t) {
  const m = D.herde.mlp, l = m?.t[t.kennung]; if (!l) return "";
  const kv = merk("kv", () => mlp.kurven(m)), a = mlp.auswerten(m, kv, t.kennung, A.einst.einteilung.zellen), p = l.slice(-24), neu = (z, i) => i > 0 && z[1] !== p[i - 1][1], voll = p.filter(z => z[4] > 0 && z[5] > 0);
  return `<section class="karte"><h2>Milchkontrolle</h2><div class="kz"><div><b>${a.milch != null ? zahl(a.milch, 0) : "–"}</b><span>Milch, gleich alte Kühe = 100</span></div><div><b>${zahl(a.zellen_mittel, 0)}</b><span>Zellen (Tsd.), Mittel der letzten ${a.zellen.length}</span></div><div><b>${a.lakt.length ? zahl(a.lakt.at(-1)[2], 0) : "–"}</b><span>${a.lakt.length ? `kg in 305 Tagen, ${a.lakt.at(-1)[0]}. Lakt.` : "noch kein 305-Tage-Ergebnis"}</span></div></div>
    <div class="vls">${verlauf(voll.map((z, i) => ({d: z[0], y: rund(mlp.ecm(z), 1), soll: kv && z[1] && z[2] >= 5 ? kv.soll(z[1], z[2]) : null, neu: i > 0 && z[1] !== voll[i - 1][1]})), {titel: "Milch (ECM)", einheit: "kg", soll: !!kv, n: 1})}${verlauf(p.map((z, i) => ({d: z[0], y: z[6], neu: neu(z, i)})).filter(z => z.y != null), {titel: "Zellzahl", einheit: "Tsd.", grenze: A.einst.einteilung.zellen, log: true})}</div><p class="fein leise">ECM ist die Milch umgerechnet auf gleiche Inhaltsstoffe. Gestrichelt grau: Durchschnitt gleich alter Kühe deiner Herde. Gestrichelt rot: deine Grenze für die Zellzahl.</p>
    <details><summary>Alle Prüfungen</summary><div style="overflow-x:auto"><table class="tab"><tr><th>Datum<th class="zahl">Lakt.<th class="zahl">Tag<th class="zahl">kg<th class="zahl">F %<th class="zahl">E %<th class="zahl">Zellen</tr>${[...l].reverse().map(z => `<tr><td>${tag(z[0])}<td class="zahl">${z[1] ?? "–"}<td class="zahl">${z[2] ?? "–"}<td class="zahl"><b>${zahl(z[3], 1, 1)}</b><td class="zahl">${zahl(z[4], 2, 2)}<td class="zahl">${zahl(z[5], 2, 2)}<td class="zahl ${z[6] > A.einst.einteilung.zellen ? "rot" : ""}">${zahl(z[6], 0)}</tr>`).join("")}</table></div></details>
    ${a.lakt.length ? `<details><summary>305-Tage-Leistungen</summary><table class="tab"><tr><th>Lakt.<th class="zahl">kg<th class="zahl">F %<th class="zahl">E %<th class="zahl">F+E kg</tr>${a.lakt.map(z => `<tr><td>${z[0]}.<td class="zahl"><b>${zahl(z[2], 0)}</b><td class="zahl">${zahl(z[3], 2, 2)}<td class="zahl">${zahl(z[5], 2, 2)}<td class="zahl">${zahl(z[4] + z[6], 0)}</tr>`).join("")}</table></details>` : ""}</section>`;
}
function mlpSeite() {
  kopf("Milchkontrolle", "mehr");
  const m = D.herde.mlp, wahl = `<span class="knopf breit datei">${icon("rein")}Berichte auswählen<input type="file" id="mf" multiple accept="application/pdf,.pdf" aria-label="Berichte auswählen"></span>`;
  const rein = `<section class="karte"><h2>Neuen Bericht einlesen</h2><p>Wähle den <b>MLP-Monatsbericht</b> als PDF, so wie er vom LKV kommt. Mehrere auf einmal gehen auch. Zugeordnet wird nur über die Ohrmarke.</p>${wahl}<p class="fein leise">Der Bericht wird auf diesem Gerät gelesen. Kalbungen, Besamungen und Abgänge werden mit übernommen.</p></section>`;
  if (!m?.stand) app.innerHTML = rein;
  else {
    const kv = merk("kv", () => mlp.kurven(m)), g = A.einst.einteilung.zellen, l = Object.keys(m.n).map(k => { const t = m.t[k] || [], z = t.at(-1), v = t.at(-2); return z?.[0] === m.stand ? {k, z, v: v && v[1] === z[1] ? v : null, a: mlp.auswerten(m, kv, k, g)} : null }).filter(Boolean);
    const summe = i => { const w = l.filter(x => x.z[i] != null); return w.reduce((a, x) => a + x.z[i] * (i === 3 ? 1 : x.z[3]), 0) / (i === 3 ? w.length : w.reduce((a, x) => a + x.z[3], 0)) };
    const fall = x => x.v && kv && x.z[2] >= 5 && x.v[2] >= 5 && x.z[4] && x.v[4] ? mlp.ecm(x.z) / kv.soll(x.z[1], x.z[2]) / Math.exp(kv.eff.get(x.z[0]) ?? 0) / (mlp.ecm(x.v) / kv.soll(x.v[1], x.v[2]) / Math.exp(kv.eff.get(x.v[0]) ?? 0)) - 1 : 0;
    const F = {neu: ["Zellzahl neu hoch", x => x.z[6] > g && x.v && x.v[6] != null && x.v[6] <= g, x => `${zahl(x.v[6], 0)} → ${zahl(x.z[6], 0)} Tsd.`, (a, b) => b.z[6] - a.z[6]], dauer: ["Dauerhaft hoch", x => x.a.hoch >= A.einst.einteilung.zellen_deutlich && x.z[6] > g, x => `${x.a.hoch} von ${x.a.zellen.length} Prüfungen über ${zahl(g)}.000, jetzt ${zahl(x.z[6], 0)} Tsd.`, (a, b) => b.a.hoch - a.a.hoch || b.z[6] - a.z[6]],
      fall: ["Milch eingebrochen", x => fall(x) < -.2, x => `${zahl(-100 * fall(x), 0)} % weniger als nach der letzten Prüfung zu erwarten`, (a, b) => fall(a) - fall(b)], ketose: ["Ketosegefahr", x => x.z[2] <= 100 && x.z[4] / x.z[5] > 1.5, x => `Fett zu Eiweiß ${zahl(x.z[4] / x.z[5], 2)}, Tag ${x.z[2]}`, (a, b) => b.z[4] / b.z[5] - a.z[4] / a.z[5]]};
    const z = S.mlp ??= {f: "neu"};
    app.innerHTML = `<section class="karte steck"><h2>Bericht vom ${tag(m.stand)}</h2><div class="kz"><div><b>${zahl(summe(3), 1, 1)}</b><span>kg je gemolkene Kuh (${l.length})</span></div><div><b style="font-size:1.12rem;line-height:1.74rem">${zahl(summe(4), 2)} / ${zahl(summe(5), 2)}</b><span>Fett / Eiweiß %</span></div><div><b>${zahl(summe(6), 0)}</b><span>Zellzahl (Tsd.)</span></div></div><p class="fein leise">${m.berichte.length} Berichte seit ${tag(m.berichte[0])} sind eingelesen.</p></section><h2 style="margin:.7rem .2rem .2rem">Auffällig im letzten Bericht</h2>${chips(Object.entries(F).map(([k, f]) => [k, `${f[0]} ${l.filter(f[1]).length}`]), z.f)}<div id="li" style="margin-top:.6rem"></div>${rein}`;
    const malen = () => { const f = F[z.f], x = l.filter(f[1]).sort(f[3]); $("#li").innerHTML = x.length ? `<div class="liste breitliste">${x.map(y => { const t = A.tiere.get(y.k); return kuhzeile(t, `<span class="wert">${zahl(y.z[3], 1)} kg</span>`, h(f[2](y))) }).join("")}</div>` : '<p class="laedt">Keine Kuh auffällig.</p>' };
    $$("[data-chip]").forEach(b => b.onclick = () => { z.f = b.dataset.chip; $$("[data-chip]").forEach(y => y.setAttribute("aria-pressed", y === b)); malen() });
    malen();
  }
  $("#mf").onchange = tun(async e => { const l = [...e.target.files]; if (!l.length) return; melde(l.length > 1 ? `${l.length} Berichte werden gelesen …` : "Bericht wird gelesen …"); await new Promise(ok => setTimeout(ok, 50)); const x = []; for (const f of l) x.push([f.name, new Uint8Array(await f.arrayBuffer())]); e.target.value = ""; await mlpEinlesen(x) });
}
/** Herdenliste: zeigt erst, was sich ändert, und übernimmt nach Bestätigung */
async function listeEinlesen(name, roh) {
  const l = hl.listeLesen(roh), alt = D.herde.liste?.stand || ""; if (l.stand < alt) throw new Error(`Diese Herdenliste ist vom ${tag(l.stand)}. Eingelesen ist schon eine neuere vom ${tag(alt)}.`);
  const gemeinsam = Object.keys(l.t).filter(k => A.tiere.get(k)?.art === "kuh").length; if (gemeinsam < 5) throw new Error("In dieser Liste steht keine Kuh aus deiner Herde. Es wurde nichts übernommen.");
  const bauen = d => { const liste = {stand: l.stand, t: l.t}; return {herde: {...d.herde, liste, stand: new Date().toISOString()}, eigenes: {...hl.bereinigt(d.eigenes, liste), geaendert: new Date().toISOString()}} }, neu = bauen(D), nach = dat.aufbau(neu), v = hl.vergleich(A.tiere, nach.tiere); new Rechner(nach.tiere, nach.einst);
  const wer = k => { const t = nach.tiere.get(k) || A.tiere.get(k); return `<li class="fein" style="padding:.2rem 0"><b>${h([t.stallnr, t.name].filter(Boolean).join(" ") || k)}</b> <span class="leise">${h([t.stallnr || t.name ? k : "", t.laktation ? lak(t) : `geb. ${tag(t.geburt)}`, t.ort].filter(Boolean).join(" · "))}</span></li>` }, teil = (t, x) => x.length ? `<details><summary>${t}: ${x.length}</summary><ul>${x.map(wer).join("")}</ul></details>` : "";
  const d = blatt("Herdenliste einlesen", `<p style="overflow-wrap:anywhere"><b>${h(name)}</b>, Stand ${tag(l.stand)}</p><dl>${fakt("Weibliche Tiere in der Liste", Object.keys(l.t).length)}${fakt("Bisher in der App", v.vorher)}</dl>${teil("Kommen dazu", v.neu)}${teil("Stehen nicht mehr in der Liste", v.weg)}${teil("Laut Milchkontrolle abgegangen, bleiben wegen deiner Liste", v.lkvWeg)}${l.unklar ? hinweis(`${l.unklar} Zeilen ohne lesbare Ohrmarke wurden ausgelassen.`) : ""}<p class="fein leise">Übernommen werden Bestand, Standort, Laktation, Belegung, Trächtigkeit und Zuchtstatus. Zuchtwerte, Kanne und Einstellungen bleiben.</p><button class="breit" id="lj">Übernehmen</button>`);
  $("#lj", d).onclick = tun(async () => {
    await nacheinander(async () => { const x = bauen(D); await dat.ersetzen(x, D); D = x; neuRechnen(); vorrechnen() });
    zu(); abgleichBald(); if (location.hash === "#/kuehe") zeigen(); else location.hash = "#/kuehe"; melde(`Herdenliste übernommen: ${v.da} Tiere, ${v.neu.length} neu, ${v.weg.length} abgegangen`);
  });
}
/** Erst alle Dateien prüfen, dann gemeinsam übernehmen. Eine unlesbare Datei hält die übrigen nicht auf */
async function mlpEinlesen(dateien) {
  const gut = [], schlecht = [];
  for (const [name, roh] of dateien) try { const b = await berichtLesen(roh); gut.push(b) } catch (x) { schlecht.push(`${name}: ${x.message}`) }
  if (!gut.length) throw new Error(schlecht.join(" "));
  const eigene = new Set(D.herde.tiere.filter(t => t.art === "kuh").map(t => t.kennung)), fremd = gut.filter(b => !Object.keys(b.tiere).some(k => eigene.has(k)));
  if (fremd.length) throw new Error("In diesem Bericht steht keine einzige Kuh aus deiner Herde. Es wurde nichts übernommen.");
  let neu = 0;
  await nacheinander(async () => {
    const m = structuredClone(D.herde.mlp ?? mlp.leereMlp());
    for (const b of gut.sort((a, b) => a.pruefung < b.pruefung ? -1 : 1)) neu += mlp.aufnehmen(m, b);
    const stand = {herde: {...D.herde, mlp: m, stand: new Date().toISOString()}, eigenes: D.eigenes};
    dat.aufbau(stand);
    await dat.ersetzen(stand, D); D = stand; neuRechnen(); vorrechnen();
  });
  abgleichBald();
  const w = gut.flatMap(b => b.warnungen).length;
  melde(`${neu === 1 ? "1 neuer Bericht" : neu + " neue Berichte"} eingelesen${gut.length - neu ? `, ${gut.length - neu} schon bekannt und aufgefrischt` : ""}${w ? `. ${w} Werte weichen innerhalb des Berichts voneinander ab` : ""}${schlecht.length ? ". Nicht lesbar: " + schlecht.join(" ") : ""}`, schlecht.length);
  if (ort()[0] === "mlp") nochmal(); else location.hash = "#/mlp";
}

// ----- Einzelne Anpaarung -----
function paar(k, bk) {
  const t = A.tiere.get(k), b = A.tiere.get(bk);
  if (!t || !b) { kopf("Nicht gefunden", "kuehe"); app.innerHTML = hinweis("Tier nicht gefunden."); return }
  kopf(`${kuhtitel(t)} × ${bname(b)}`, "kuh/" + k);
  const r = rechner(), a = r.anpaarung(t, b), fremd = r.gruppe(t) !== r.gruppe(b), rang = r.rangliste(t).filter(x => !x[2].length).findIndex(x => x[1].kennung === bk) + 1, g = r.genetik(t, b);
  app.innerHTML = `${a.ausschluss.length || fremd ? hinweis("<b>Nicht empfohlen.</b> " + h(fremd ? `Andere Rasse (${t.rasse || "Holstein"}): Die Zuchtwerte sind nicht vergleichbar.` : a.ausschluss.join("; "))) : ""}
    <section class="karte steck${ton(b)}"><div class="reihe zw"><div><a href="#/bulle/${bk}" class="gr" style="font-size:1.45rem">${zname(b)}</a><div class="leise fein">${b.hbnr ? "HB " + h(b.hbnr) + " · " : ""}${h(station(b))}${rang ? ` · Rang ${rang}` : ""}</div></div>${fremd ? "" : `<span class="pkt">${zahl(a.punkte, 1, 1)}</span>`}</div><div class="marken">${vorratMarke(bk)}${tgMarke(b)}${offenMarke(b)}${sexMarke(b)}${zuchtMarken(b)}${sicher(a.sicherheit.stufe)}</div>${fremd ? "" : `<p>${h(a.kurz)}.</p>`}<p class="fein leise">100 = Durchschnitt deiner Herde, 12 Punkte = übliche Streuung zwischen deinen Tieren.</p></section>
    ${fremd ? "" : `<section class="karte"><h2>Erwartete Nachkommen</h2><div class="seg">${[["exterieur", "Exterieur"], ["leistung", "Leistung"], ["gesundheit", "Gesundheit"]].map(([x, n]) => `<button type="button" data-an="${x}" aria-pressed="${x === S.ansicht}">${n}</button>`).join("")}</div>
    <div class="dl"><span><i class="f-kuh"></i>${h(kuhname(t))}</span><span><i class="f-bulle"></i>${zname(b)}</span><span><i class="f-kalb"></i>Nachkommen</span></div><div id="dg"></div><p class="fein leise">Durchschnitt vieler Kälber, keine Zusage für ein einzelnes. Etwa zwei Drittel liegen im hellgrünen Band. Grüne Fläche: Zielbereich. Der dunkle Strich ist das Mittel. Jede Zeile zeigt nur den passenden Ausschnitt, achte auf die Zahlen darunter. ≈ und offener Kreis: aus der Abstammung geschätzt. ${Object.values(g).some(x => x.some(y => y[1].some(z => z.versetzt))) ? "Zuchtwerte der Kuh stammen von einer älteren Basis, der Vergleich ist nur ungefähr." : ""}</p></section>
    <section class="karte"><h2>Warum er passt</h2>${plus(a.vorteile, x => `<li>${icon("plus").replace('class="ic"', 'class="ic p"')}<span><b>${h(x.name)}</b> <small class="leise">${h(x.text)}, +${zahl(x.beitrag)} Punkte</small></span></li>`) || '<p class="leise">Kein Merkmal deutlich über dem Durchschnitt.</p>'}
    <h2 style="margin-top:1rem">Worauf du achten solltest</h2>${plus([...nachteile(a), `Inzucht des Kalbes ${zahl(a.inzucht, 2)} % nach bekannter Abstammung`], minusZeile)}
    <details><summary>Töchter unter der Problemschwelle</summary><table class="tab"><tr><th>Merkmal<th class="zahl">Schwelle<th class="zahl">mit ihm<th class="zahl">Ø-Bulle</tr>${a.risiken.slice(0, 12).map(x => `<tr><td>${h(x.name)}${x.geschaetzt ? " ≈" : ""}<td class="zahl">${zahl(x.schwelle)}<td class="zahl"><b>${x.anteil} %</b><td class="zahl">${x.schnitt} %</tr>`).join("")}</table></details>
    <details><summary>So entsteht der Wert</summary><p class="fein leise">Punkte im Vergleich zum durchschnittlichen verfügbaren Bullen.</p><table class="tab">${a.bloecke.filter(x => x.gewicht).map(x => `<tr><td>${h(x.name)} <small class="leise">${zahl(x.gewicht)} %</small>${x.schwach ? " " + mk("mittel", "", "Schwäche") : ""}<td class="zahl">${x.beitrag > 0 ? "+" : ""}${zahl(x.beitrag, 1, 1)}</tr>`).join("")}</table></details>
    <details><summary>Wie sicher ist das?</summary><ul>${a.sicherheit.gruende.map(x => `<li style="padding:.2rem 0">${h(x)}</li>`).join("")}</ul>${a.euro == null ? "" : `<p>Erwarteter RZ€ des Kalbes nach Abzug der Inzucht: <b>${euro(a.euro)}</b></p>`}</details></section>`}
    <div class="fest"><button id="fe">Anpaarung festhalten</button></div>`;
  const mal = () => { $("#dg").innerHTML = diagramm(g[S.ansicht]) };
  if ($("#dg")) { mal(); $$("[data-an]").forEach(x => x.onclick = () => { S.ansicht = x.dataset.an; $$("[data-an]").forEach(y => y.setAttribute("aria-pressed", y === x)); mal() }) }
  $("#fe").onclick = tun(async () => {
    if ((a.ausschluss.length || fremd) && !await frage("Trotzdem festhalten?", h(fremd ? "Andere Rasse." : a.ausschluss.join("; ")), "Trotzdem")) return;
    festhalten(t, b);
  });
}
function festhalten(t, b) {
  const k = b.kennung, da = s => pl.portionen(A.bestand, k, s), sex = gesext().tiere.find(x => x.kennung === t.kennung)?.ergebnis === "ja";
  let s = sex && (da("gesext") || b.gesext) ? "gesext" : da("konventionell") || !da("gesext") ? "konventionell" : "gesext";
  const d = blatt("Anpaarung festhalten", `<p><b>${h(kuhtitel(t))}</b> mit <b>${zname(b)}</b></p><div class="seg">${["konventionell", "gesext"].map(x => `<button type="button" data-so="${x}">${x}</button>`).join("")}</div><label class="f">Datum der Besamung<input type="date" id="fd" value="${heute()}" max="${heute()}"></label><div class="zeile" id="fz"><label for="fa"></label><input type="checkbox" id="fa"></div><button class="breit" id="fj" style="margin-top:.8rem">Speichern</button>`);
  const mal = () => { $$("[data-so]", d).forEach(x => x.setAttribute("aria-pressed", x.dataset.so === s)); const n = da(s); $("#fz label").textContent = n ? `Eine Portion aus der Kanne abziehen (${n} da)` : `Keine Portion ${s} in der Kanne`; $("#fa").checked = n > 0; $("#fa").disabled = !n };
  $$("[data-so]", d).forEach(x => x.onclick = () => { s = x.dataset.so; mal() });
  mal();
  $("#fj").onclick = tun(async e => {
    const datum = $("#fd").value, ab = $("#fa").checked;
    if (!datum || datum > heute()) throw new Error("Bitte ein Datum bis heute wählen");
    e.target.disabled = true;
    try {
      await aendern(x => {
        if (x.anpaarungen.some(y => y.kuh === t.kennung && y.datum === datum && y.bulle === k)) throw new Error("Diese Anpaarung ist schon festgehalten");
        if (ab) { const v = x.bestand.find(y => y.bulle === k && y.sperma === s && y.portionen > 0); if (!v) throw new Error("In der Kanne ist keine Portion mehr"); v.portionen-- }
        x.anpaarungen.push({id: dat.neueId(), kuh: t.kennung, bulle: k, datum, sperma: s, notiz: null});
      });
    } finally { e.target.disabled = false }
    zu(); melde(ab ? `Festgehalten, noch ${da(s)} Portionen ${s} da` : "Festgehalten"); nochmal();
  });
}
function bulleWaehlen(titel, fn) {
  const d = blatt(titel, `<div class="such" style="position:static;margin:0;padding:0;background:none">${suchfeld("", "Name oder HB-Nummer")}</div><div class="liste" id="bl" style="margin-top:.7rem"></div>`), r = rechner(), nutz = new Set(r.bullen);
  const l = r.alleBullen.map(b => ({b, da: vorratText(b.kennung), ix: nutz.has(b) ? 1 : 0, w: zindex(r, b)}));
  const mal = () => {
    const q = $("#q", d).value, x = l.map(y => [trifft(y.b, q), y]).filter(y => y[0]).sort((a, b) => b[0] - a[0] || !!b[1].da - !!a[1].da || b[1].ix - a[1].ix || b[1].w - a[1].w).slice(0, 25);
    $("#bl").innerHTML = x.map(([, {b, da, w}]) => `<button type="button" class="${ton(b)}" data-w="${h(b.kennung)}"><span class="mi"><b>${zname(b)}</b><small>${b.hbnr ? "HB " + h(b.hbnr) + " · " : ""}${h(station(b))}${da ? " · Vorhanden: " + da : ""}</small>${tgMarke(b)}</span><span class="wert">${zahl(w, 1, 1)}</span></button>`).join("") || '<p class="laedt">Kein Bulle gefunden.</p>';
    $$("[data-w]", d).forEach(y => y.onclick = () => { zu(); fn(A.tiere.get(y.dataset.w)) });
  };
  $("#q", d).oninput = mal; mal();
}

// ----- Bullen -----
function bullen() {
  kopf("Bullen");
  const z = S.bullen, r = rechner(), nutz = new Set(r.bullen), l = merk("bix", () => r.alleBullen.map(b => [zindex(r, b), b]).sort((a, b) => (b[0] ?? -1) - (a[0] ?? -1)));
  const F = {lieferbar: b => nutz.has(b), da: b => vorratText(b.kennung), geprueft: b => nutz.has(b) && geprueft(b), gesext: b => nutz.has(b) && pl.hatGesext(b, A.bestand), alle: () => 1};
  suchliste(z, "Name oder HB-Nummer", [["lieferbar", "Einsetzbar"], ["geprueft", "Töchtergeprüft"], ["da", "In der Kanne"], ["gesext", "Gesext"], ["alle", "Alle"]], "", () => {
    const x = l.filter(y => F[z.f](y[1])).map(y => [trifft(y[1], z.q) || (z.q.length > 2 && station(y[1]).toLowerCase().includes(z.q.toLowerCase()) ? 1 : 0), ...y]).filter(y => y[0]);
    if (z.q) x.sort((a, b) => b[0] - a[0] || (b[1] ?? -1) - (a[1] ?? -1));
    return `<p class="fein leise" style="margin:.2rem .2rem .5rem">${x.length} Bullen, sortiert nach deinem Zuchtziel${x.length > 150 ? ". Gezeigt sind die ersten 150, nutze die Suche." : ""}</p>${x.length ? `<div class="liste breitliste">${x.slice(0, 150).map(([, ix, b]) => { const da = vorratText(b.kennung); return `<a class="${ton(b)}" href="#/bulle/${b.kennung}"><span class="mi"><b>${zname(b)}</b><small>${b.hbnr ? "HB " + h(b.hbnr) + " · " : ""}${h(station(b))}</small>${da ? mk("gut", "kanne", da) : ""}${r.fest.get(b.kennung).length ? " " + mk("schwach", "", "ausgeschlossen") : ""}${geprueft(b) ? " " + tgMarke(b) : ""}${nutz.has(b) && offenMarke(b) ? " " + offenMarke(b) : ""}${b.verfuegbar ? "" : " " + mk("", "", "abgewählt")}</span><span class="re"><span class="wert">${zahl(ix, 1, 1)}</span><small class="leise">RZ€ ${zahl(b.w.RZEURO, 0)}</small></span></a>` }).join("")}</div>` : '<p class="laedt">Kein Bulle gefunden.</p>'}`;
  });
}
function bulle(k) {
  const b = A.tiere.get(k);
  if (!b || b.art !== "bulle") { kopf("Nicht gefunden", "bullen"); app.innerHTML = hinweis("Dieser Bulle ist nicht gespeichert."); return }
  kopf(bname(b), "bullen");
  const r = rechner(), aus = r.fest.get(k), an = A.angebote.get(k) || [], W = ["RZG", "RZEURO", "RZM", "RZN", "RZS", "RZR", "RZE", "RZD", "FKG", "EKG"].filter(m => m in b.w);
  app.innerHTML = `<section class="karte steck${ton(b)}"><div class="reihe zw"><span class="gr">${zname(b)}</span><span class="pkt" style="color:var(--navy)">${zahl(zindex(r, b), 1, 1)}</span></div><div class="leise">${h([b.hbnr && "HB " + b.hbnr, k, b.rasse].filter(Boolean).join(" · "))}</div><div class="marken">${zuchtMarken(b)}${vorratMarke(k)}${sexMarke(b)}${tgMarke(b)}${b.status === "lieferbar" || !b.status ? mk("gut", "gut", "lieferbar") : mk("mittel", "info", b.status === "aktiv" ? "aktiv, Lieferung nicht bestätigt" : b.status === "unbekannt" ? "Lieferbarkeit unbekannt" : b.status)}</div>
    <dl>${fakt("Vater", h(b.vater || "unbekannt"))}${fakt("Muttervater", h(b.muttervater || "unbekannt"))}${fakt("Sicherheit RZG", b.si ? zahl(b.si, 0) + " %" : "nicht angegeben")}${fakt("Zuchtwerte", tag(b.st))}</dl>${aus.length ? hinweis("Wird nicht vorgeschlagen: " + h(aus.join("; "))) : ""}</section>
    <section class="karte"><div class="kz">${W.map(m => `<div><b>${mwert(m, b.w[m])}</b><span>${h(MERKMALE[m].name.replace(/ \(.*/, ""))}</span></div>`).join("")}</div>${wertliste(b)}${defektliste(r, b)}</section>
    <section class="karte"><h2>Angebote</h2>${an.length ? `<table class="tab">${an.map(x => `<tr><td><b>${h(x.anbieter)}</b><br><small class="leise">${h(x.status || "lieferbar")}${x.gesext ? ", auch gesext" : ""}</small><td class="zahl">${x.preis != null ? zahl(x.preis, 2, 2) + " €" : ""}${x.preis_gesext != null ? `<br><small>gesext ${zahl(x.preis_gesext, 2, 2)} €</small>` : ""}</tr>`).join("")}</table>` : `<p class="leise">Kein Angebot einer Station bekannt. ${b.anbieter ? "Eigentümer: " + h(b.anbieter) : ""}</p>`}
    <button class="breit" id="ka" style="margin-top:.7rem">${icon("kanne")}In die Kanne legen</button><div class="zeile" style="margin-top:.5rem"><label for="vf">Für Vorschläge zulassen</label><input type="checkbox" id="vf" ${b.verfuegbar ? "checked" : ""}></div></section>`;
  $("#ka").onclick = () => vorratBlatt({bulle: k});
  $("#vf").onchange = tun(async e => { const w = e.target.checked ? 1 : 0; await aendern(x => { x.tier[k] = {...x.tier[k], verfuegbar: w} }, 1); melde(w ? "Wird wieder vorgeschlagen" : "Wird nicht mehr vorgeschlagen") });
}

// ----- Samenkanne -----
function kanne() {
  const l = [...D.eigenes.bestand].sort((a, b) => bname(A.tiere.get(a.bulle)).localeCompare(bname(A.tiere.get(b.bulle))) || (a.sperma < b.sperma ? 1 : -1)), n = s => l.filter(x => x.sperma === s).reduce((a, x) => a + x.portionen, 0);
  kopf("Samenkanne", "", `<button id="np" aria-label="Sperma hinzufügen">${icon("plus")}</button>`);
  app.innerHTML = `${l.length ? `<section class="karte"><div class="kz"><div><b>${new Set(l.filter(x => x.portionen).map(x => x.bulle)).size}</b><span>Bullen</span></div><div><b>${n("konventionell")}</b><span>konventionell</span></div><div><b>${n("gesext")}</b><span>gesext</span></div></div></section>
    ${l.map(x => `<section class="karte${ton(A.tiere.get(x.bulle))}" data-id="${x.id}"><div class="reihe zw" style="flex-wrap:nowrap"><button class="zweit" data-ed style="border:0;background:none;padding:0;text-align:left;justify-content:flex-start;flex:1;min-width:0"><span><b style="font-size:1.15rem">${zname(A.tiere.get(x.bulle))}</b><br>${mk(x.sperma === "gesext" ? "tk" : "", x.sperma === "gesext" ? "sex" : "", x.sperma)}${x.charge || x.preis != null ? `<br><small class="leise">${h([x.charge && "Charge " + x.charge, x.preis != null && zahl(x.preis, 2, 2) + " €"].filter(Boolean).join(" · "))}</small>` : ""}</span></button><span class="zaehl"><button class="zweit" data-d="-1" aria-label="Eine Portion weniger" ${x.portionen ? "" : "disabled"}>${icon("minus")}</button><b>${x.portionen}</b><button class="zweit" data-d="1" aria-label="Eine Portion mehr">${icon("plus")}</button></span></div></section>`).join("")}`
    : `<section class="karte" style="text-align:center"><h2>Die Kanne ist noch leer</h2><p class="leise">Trage ein, welche Bullen du da hast. Bei den Vorschlägen siehst du dann sofort, was vorhanden ist und was bestellt werden muss. Die Reihenfolge der Bullen ändert sich dadurch nicht.</p></section>`}<button class="breit" id="ne">${icon("plus")}Sperma hinzufügen</button>`;
  $("#np").onclick = $("#ne").onclick = () => bulleWaehlen("Welcher Bulle?", b => vorratBlatt({bulle: b.kennung}));
  $$("[data-d]").forEach(b => b.onclick = tun(async () => { const id = +b.closest("[data-id]").dataset.id; await aendern(e => { const x = e.bestand.find(y => y.id === id); x.portionen = Math.max(0, x.portionen + +b.dataset.d) }); if (ort()[0] === "kanne") { const y = scrollY; kanne(); scrollTo(0, y) } }));
  $$("[data-ed]").forEach(b => b.onclick = () => vorratBlatt(D.eigenes.bestand.find(x => x.id === +b.closest("[data-id]").dataset.id)));
}
function vorratBlatt(x) {
  const b = A.tiere.get(x.bulle); let s = x.sperma || "konventionell";
  const d = blatt(bname(b), `<form id="vf2"><div class="seg">${["konventionell", "gesext"].map(y => `<button type="button" data-so="${y}">${y}</button>`).join("")}</div><label class="f">Portionen<input name="n" inputmode="numeric" value="${x.portionen ?? 5}"></label><label class="f">Preis je Portion (€), freiwillig<input name="p" inputmode="decimal" value="${x.preis != null ? zahl(x.preis, 2) : ""}"></label><label class="f">Charge, freiwillig<input name="c" value="${h(x.charge)}"></label><div class="reihe">${x.id ? '<button type="button" class="weg voll" id="vl">Löschen</button>' : ""}<button class="voll">Speichern</button></div></form>`);
  const mal = () => $$("[data-so]", d).forEach(y => y.setAttribute("aria-pressed", y.dataset.so === s));
  $$("[data-so]", d).forEach(y => y.onclick = () => { s = y.dataset.so; mal() }); mal();
  const fertig = t => { zu(); melde(t); nochmal() };
  $("#vf2").onsubmit = tun(async () => {
    const f = $("#vf2"), n = alsZahl(f.n.value), p = alsZahl(f.p.value), c = f.c.value.trim() || null;
    if (!Number.isInteger(n) || n < 0 || n > 99999) throw new Error("Bitte eine ganze Zahl Portionen eingeben");
    if (Number.isNaN(p) || p < 0) throw new Error("Der Preis ist keine gültige Zahl");
    await aendern(e => {
      const da = e.bestand.find(y => x.id ? y.id === x.id : y.bulle === x.bulle && y.sperma === s && y.charge === c && y.preis === p);
      if (da && !x.id) da.portionen += n;
      else if (da) Object.assign(da, {sperma: s, portionen: n, preis: p, charge: c});
      else e.bestand.push({id: dat.neueId(), bulle: x.bulle, sperma: s, portionen: n, charge: c, preis: p, notiz: null});
    });
    fertig("Gespeichert");
  });
  if (x.id) $("#vl").onclick = tun(async () => { await aendern(e => { e.bestand = e.bestand.filter(y => y.id !== x.id) }); fertig("Gelöscht") });
}

// ----- Herdenplan, gesext, Bestellung -----
const PLAN = an => seg([["plan", "Plan"], ["gesext", "Gesext"], ["bestellen", "Bestellen"]], an);
function planseite() {
  kopf("Herdenplan", "", `<button id="cs" aria-label="Plan als Tabelle weitergeben">${icon("teilen")}</button>`);
  const p = plan(), z = S.plan, l = [...p.zeilen].sort((a, b) => nachNr(a.kuh, b.kuh)), mit = l.filter(x => x.bulle), n = {};
  for (const x of mit) n[x.bulle.kennung] = (n[x.bulle.kennung] || 0) + 1;
  const verlust = mit.reduce((a, x) => a + x.verlust, 0) / (mit.length || 1);
  const oben = `${PLAN("plan")}<section class="karte"><div class="kz"><div><b>${mit.length}</b><span>Tiere</span></div><div><b>${Object.keys(n).length}</b><span>Bullen</span></div><div><b>${zahl(verlust, 1, 1)}</b><span>Punkte Abstand zum besten</span></div></div><details><summary>Verteilung der Bullen</summary><p class="fein leise">Damit nicht alle Kälber denselben Vater haben, bekommt jeder Bulle höchstens ${p.grenze} Tiere (${zahl(A.einst.regeln.bulle_max_anteil)} %).${VORRANG[A.einst.regeln.plan_vorrang] || ""} <a href="#/grenzen">Ändern</a></p><table class="tab">${Object.entries(n).sort((a, b) => b[1] - a[1]).map(([k, x]) => `<tr><td><a href="#/bulle/${k}"><b>${zname(A.tiere.get(k))}</b></a><td class="zahl"><b>${x}</b></tr>`).join("")}</table></details></section>`;
  suchliste(z, "Kuh oder Bulle suchen", null, oben, () => {
    const x = l.map(y => [Math.max(trifft(y.kuh, z.q), z.q && y.bulle && trifft(y.bulle, z.q) ? 1 : 0), y]).filter(y => y[0]).sort((a, b) => b[0] - a[0]);
    return x.length ? `<div class="liste breitliste">${x.map(([, y]) => y.bulle ? `<a class="${ton(y.bulle)}" href="#/paar/${y.kuh.kennung}/${y.bulle.kennung}"><span class="nr">${h(nr(y.kuh))}</span><span class="mi"><b>${zname(y.bulle)}</b><small>${zname(y.kuh)}${y.zustand.belegt ? " · belegt " + tag(y.zustand.belegt) : ""}</small>${geprueft(y.bulle) ? tgMarke(y.bulle) + " " : ""}${y.sperma === "gesext" ? mk("tk", "sex", "gesext") + " " : ""}${pl.portionen(A.bestand, y.bulle.kennung, y.sperma) ? mk("gut", "kanne", "vorhanden") : kanneLeer() ? "" : mk("mittel", "korb", "bestellen")}${y.ueber ? " " + mk("schwach", "", "großer Abstand") : ""}</span><span class="re"><span class="wert">${zahl(y.punkte, 1, 1)}</span><small class="leise">Rang ${y.rang}</small></span></a>` : kuhzeile(y.kuh, "", "Kein passender Bulle frei")).join("")}</div>` : '<p class="laedt">Nichts gefunden.</p>';
  });
  $("#cs").onclick = tun(async () => {
    const q = x => `"${String(x ?? "").replace(/^([=+@-])(?=\D)/, "'$1").replace(/"/g, '""')}"`, kom = x => x == null ? "" : zahl(x, 1).replace(/\./g, "");
    const t = "\ufeff" + [["Stallnummer", "Ohrmarke", "Name", "Bulle", "Herdbuchnummer", "Punkte", "Sperma", "Vorhanden", "Abstand zum besten", "1. genetisch", "2. genetisch", "3. genetisch"], ...l.map(x => [x.kuh.stallnr, x.kuh.kennung, x.kuh.name, x.bulle && bname(x.bulle), x.bulle?.hbnr, kom(x.punkte), x.sperma, x.bulle && pl.portionen(A.bestand, x.bulle.kennung, x.sperma), kom(x.verlust), ...x.top.map(bname)])].map(z => z.map(q).join(";")).join("\r\n");
    if (await weitergeben(`Anpaarungsplan-${heute()}.csv`, t, "text/csv")) melde("Plan weitergegeben");
  });
}
function gesextseite() {
  kopf("Gesextes Sperma");
  const g = gesext(), rem = pl.remontierung(rechner()), z = S.ges ??= {f: "ja"};
  app.innerHTML = `${PLAN("gesext")}<section class="karte"><div class="kz"><div><b>${g.anzahl.ja}</b><span>jetzt gesext</span></div><div><b>${g.anzahl.vorgemerkt}</b><span>vorgemerkt</span></div><div><b>${g.ziel}</b><span>Ziel (${zahl(A.einst.gesext.anteil)} %)</span></div></div><p class="fein">Für ${rem.kuehe} Kühe${A.einst.einteilung.verkauf ? ` und ${zahl(A.einst.einteilung.verkauf)} Verkaufsfärsen im Monat` : ""} brauchst du etwa <b>${rem.bedarf} Kuhkälber</b> im Jahr, mit diesem Anteil entstehen rund <b>${rem.weiblich}</b>. Bis zu ${rem.fleisch} Kalbungen könnten Fleischrindkälber sein.</p><a class="knopf zweit breit" href="#/annahmen">Anteil und Regeln ändern</a></section>${chips([["ja", "Jetzt"], ["vorgemerkt", "Vorgemerkt"], ["nein", "Konventionell"], ["offen", "Offen"]], z.f)}<div id="li" style="margin-top:.6rem"></div>`;
  const mal = () => { const l = pl.gesextImPlan(rechner(), g.tiere.filter(x => x.ergebnis === z.f), imPlan(), A.bestand); $("#li").innerHTML = l.length ? `<div class="liste">${l.map(x => kuhzeile(A.tiere.get(x.kennung), `<span class="wert">${zahl(x.index, 1, 1)}</span>`, (x.bulle ? `<b style="color:var(--tx)">${zname(A.tiere.get(x.bulle.kennung))}</b> ${x.bulle.portionen ? "vorhanden" : "bestellen"} · ` : "") + h(z.f === "vorgemerkt" ? x.warten.join("; ") : x.begruendung))).join("")}</div>` : '<p class="laedt">Keine Tiere.</p>' };
  $$("[data-chip]").forEach(b => b.onclick = () => { z.f = b.dataset.chip; $$("[data-chip]").forEach(x => x.setAttribute("aria-pressed", x === b)); mal() });
  mal();
}
function bestellen() {
  kopf("Bestellen");
  const v = pl.vorrat(rechner(), plan().zeilen, A.bestand), z = (l, t) => l.length ? `<section class="karte"><h2>${t}</h2><table class="tab"><tr><th>Bulle<th class="zahl">Bedarf<th class="zahl">da<th class="zahl">fehlt</tr>${l.map(x => `<tr><td><a href="#/bulle/${h(x.bulle)}"><b>${A.tiere.has(x.bulle) ? zname(A.tiere.get(x.bulle)) : h(x.name)}</b></a> ${x.sperma === "gesext" ? mk("tk", "sex", "gesext") : ""}<br><small class="leise">${h(A.tiere.has(x.bulle) ? station(A.tiere.get(x.bulle)) : "")}</small><td class="zahl">${x.bedarf}<td class="zahl">${x.vorrat}<td class="zahl"><b class="${x.fehlt ? "rot" : ""}">${x.fehlt}</b></tr>`).join("")}</table></section>` : "";
  app.innerHTML = `${PLAN("bestellen")}<section class="karte"><div class="kz" style="grid-template-columns:1fr 1fr"><div><b style="color:var(--gut)">${v.gedeckt}</b><span>Tiere aus der Kanne gedeckt</span></div><div><b style="color:var(--mittel-t)">${v.bestellen}</b><span>Portionen fehlen</span></div></div><p class="fein leise">Gerechnet mit einer Portion je Tier im Herdenplan, ohne Umrinder.</p></section>${z(v.zeilen.filter(x => x.fehlt), "Müsste bestellt werden")}${z(v.zeilen.filter(x => !x.fehlt), "Reicht aus")}`;
}

// ----- Mehr -----
function mehr() {
  kopf("Mehr");
  const r = rechner(), s = selektion(), ix = s.filter(x => !x.fehlt).map(x => x.index), zeile = (ziel, n, t) => `<a href="#/${ziel}"><span class="mi"><b>${n}</b><small>${t}</small></span>${icon("pfeil")}</a>`, juengst = art => D.herde.tiere.filter(t => t.art === art && t.st && !t.abgang).reduce((a, t) => t.st > a ? t.st : a, "");
  app.innerHTML = `${V?.fehler && V.fehler.art !== "netz" ? hinweis("Abgleich: " + h(V.fehler.text)) : ""}${!V && sicherungFaellig() ? hinweis(D.eigenes.sicherung ? `Letzte Sicherung am ${tag(D.eigenes.sicherung)}. Seitdem hast du etwas geändert.` : "Deine Eingaben sind noch nicht gesichert.") : ""}
    <section class="karte"><h2>Deine Herde</h2><div class="kz"><div><b>${r.aktive.filter(t => t.laktation).length}</b><span>Kühe</span></div><div><b>${r.aktive.filter(t => !t.laktation).length}</b><span>Jungtiere</span></div><div><b>${r.bullen.length}</b><span>einsetzbare Bullen</span></div></div><p class="fein leise">Zuchtwerte: Kühe bis ${tag(juengst("kuh"))}, Bullen bis ${tag(juengst("bulle"))}. ${s.length - ix.length} Tiere ohne ausreichende Zuchtwerte oder anderer Rasse.</p></section>
    <div class="liste">${zeile("abgleich", "PC und Handy abgleichen", V ? abText() : "Noch nicht eingerichtet")}${zeile("mlp", "Milchkontrolle (MLP)", D.herde.mlp?.stand ? "Letzter Bericht vom " + tag(D.herde.mlp.stand) : "Noch kein Bericht eingelesen")}${zeile("daten", "Daten sichern und einlesen", "Sicherung, neuer Stand vom PC")}${zeile("durchschnitt", "Deine Durchschnittskuh", "Mittel aller Zuchtwerte deiner Herde")}${zeile("festgehalten", "Festgehaltene Anpaarungen", D.eigenes.anpaarungen.length === 1 ? "1 Eintrag" : D.eigenes.anpaarungen.length + " Einträge")}</div>
    <div class="liste">${zeile("zuchtziel", "Zuchtziel", h(r.variante.name))}${zeile("merkmale", "Ziel und Grenze je Merkmal", "Optimum, Problemschwelle und Grenze für das Kalb")}${zeile("grenzen", "Grenzen und Regeln", Object.keys(A.einst.grenzen).length ? Object.keys(A.einst.grenzen).length + " Grenzen für das Kalb" : "Keine Grenze für das Kalb")}${zeile("annahmen", "Einteilung, gesext, Preise", `Reproduktionsrate ${zahl(A.einst.wirtschaft.remontierung)} %, schwächste ${zahl(A.einst.selektion.anteil)} %, gesext ${zahl(A.einst.gesext.anteil)} %`)}</div>
    <p class="fein leise" style="text-align:center">${V ? "Die Daten liegen auf deinen Geräten und in deinem privaten GitHub-Projekt." : "Alle Daten liegen nur auf diesem Gerät."}</p>`;
}
function festgehalten() {
  kopf("Festgehalten", "mehr");
  const l = [...D.eigenes.anpaarungen].sort((a, b) => a.datum < b.datum ? 1 : a.datum > b.datum ? -1 : b.id - a.id);
  app.innerHTML = l.length ? `<div class="liste">${l.map(x => { const t = A.tiere.get(x.kuh), b = A.tiere.get(x.bulle); return `<button data-l="${x.id}" class="${b ? ton(b) : ""}"><span class="nr">${h(t ? nr(t) : "–")}</span><span class="mi"><b>${b ? zname(b) : h(x.bulle)}</b><small>${t ? zname(t) : h(x.kuh)} · ${tag(x.datum)}${x.sperma ? " · " + x.sperma : ""}</small></span>${icon("pfeil")}</button>` }).join("")}</div>` : '<p class="laedt">Noch nichts festgehalten.</p>';
  $$("[data-l]").forEach(b => b.onclick = tun(async () => {
    const x = D.eigenes.anpaarungen.find(y => y.id === +b.dataset.l);
    if (!await frage("Eintrag löschen?", `Anpaarung vom ${tag(x.datum)}. Eine abgezogene Portion wird nicht zurückgebucht, das machst du in der Kanne.`, "Löschen", "weg")) return;
    await aendern(e => { e.anpaarungen = e.anpaarungen.filter(y => y.id !== x.id) }); melde("Gelöscht"); nochmal();
  }));
}

const einstSpeichern = async e => { pruefen(e); await aendern(x => { x.einst = e }, 1) };
const feld = (pfad, name, w) => `<div class="zeile"><label for="${pfad}">${name}</label>${typeof w === "boolean" ? `<input type="checkbox" id="${pfad}" data-f="${pfad}" ${w ? "checked" : ""}>` : `<input id="${pfad}" data-f="${pfad}" inputmode="decimal" value="${w == null ? "" : String(w).replace(".", ",")}">`}</div>`;
/** hat der Benutzer dieses Feld seit dem Anzeigen geändert? Nur dann wird es übernommen, sonst ginge eine Änderung vom anderen Gerät verloren */
const beruehrt = i => i.tagName === "SELECT" ? !i.selectedOptions[0]?.defaultSelected : i.type === "checkbox" ? i.checked !== i.defaultChecked : i.value !== i.defaultValue;
/** Geänderte Felder in eine Kopie der Einstellungen übertragen */
function ablesen() {
  const e = structuredClone(A.einst);
  for (const i of $$("[data-f]")) if (beruehrt(i)) { const [t, k] = i.dataset.f.split("."); e[t][k] = i.type === "checkbox" ? +i.checked : i.type === "date" ? i.value : alsZahl(i.value) }
  return e;
}
const speicherleiste = '<div class="fest"><button id="sp">Speichern</button></div>';
function zuchtziel() {
  kopf("Zuchtziel", "mehr");
  const e = A.einst, v = e.varianten.find(x => x.id === e.variante), fest = STANDARD.varianten.some(x => x.id === v.id), teileVon = b => v.teile?.[b.id] || b.teile;
  app.innerHTML = `<section class="karte"><h2>Welches Zuchtziel gilt?</h2>${e.varianten.map(x => `<label class="wahl"><input type="radio" name="va" value="${h(x.id)}" ${x.id === v.id ? "checked" : ""}><span><b>${h(x.name)}</b><small class="leise">${h(x.text)}</small></span></label>`).join("")}</section>
    <form id="gf"><section class="karte"><h2>Gewichte in Prozent</h2><p class="fein leise">${fest ? "Änderst du etwas, entsteht daraus dein eigenes Zuchtziel. Die Vorgabe bleibt erhalten." : "Dein eigenes Zuchtziel."}</p>${BEREICHE.map((n, i) => `<h3 style="margin:1rem 0 .2rem">${h(n)}: <span data-su="${i}"></span> %</h3>${e.bloecke.filter(b => b.bereich === i).map(b => `<div class="zeile"><label for="g_${b.id}">${h(b.name)}</label><input id="g_${b.id}" data-g="${b.id}" data-i="${i}" inputmode="decimal" value="${String(v.gewichte[b.id]).replace(".", ",")}"></div><details class="unter"><summary>Untermerkmale: <span data-ts="${b.id}"></span> %</summary>${Object.entries(teileVon(b)).map(([m, x]) => `<div class="zeile"><label for="t_${b.id}_${m}">${h(MERKMALE[m].name)}</label><input id="t_${b.id}_${m}" data-t="${b.id},${m}" inputmode="decimal" value="${String(x).replace(".", ",")}"></div>`).join("")}</details>`).join("")}`).join("")}</section>
    ${fest ? "" : '<button type="button" class="weg breit" id="vl" style="margin-bottom:.9rem">Dieses Zuchtziel löschen</button>'}<button type="button" class="zweit breit" id="std" style="margin-bottom:.9rem">Auf Vorgaben zurücksetzen</button><div class="fest"><b>Summe <span id="ges"></span> %</b><button>Speichern</button></div></form>`;
  const w = () => Object.fromEntries($$("[data-g]").map(x => [x.dataset.g, alsZahl(x.value) ?? 0])), su = () => { const g = w(); let s = 0; for (const i of [0, 1, 2]) { const t = $$(`[data-i="${i}"]`).reduce((a, x) => a + g[x.dataset.g], 0); s += t; $(`[data-su="${i}"]`).textContent = zahl(t) } for (const b of e.bloecke) { const t = $$(`[data-t^="${b.id},"]`).reduce((a, x) => a + (alsZahl(x.value) ?? 0), 0), o = $(`[data-ts="${b.id}"]`); o.textContent = zahl(t); o.className = Math.abs(t - 100) < .011 ? "" : "rot" } $("#ges").textContent = zahl(s); $("#ges").className = Math.abs(s - 100) < .011 ? "" : "rot" };
  $("#gf").oninput = su; su();
  $$("[name=va]").forEach(x => x.onchange = tun(async () => { await einstSpeichern({...structuredClone(A.einst), variante: x.value}); melde("Gilt ab jetzt für alle Vorschläge"); nochmal() }));
  $("#gf").onsubmit = tun(async () => {
    const n = structuredClone(A.einst), g = w();
    const teile = v.teile && structuredClone(v.teile);         // dieses Zuchtziel hat eigene Untermerkmale, die gemeinsamen bleiben unberührt
    for (const x of $$("[data-t]")) if (beruehrt(x)) { const [b, m] = x.dataset.t.split(","), q = n.bloecke.find(y => y.id === b); (teile ? teile[b] ??= structuredClone(q.teile) : q.teile)[m] = alsZahl(x.value) ?? 0 }
    if (Object.keys(g).every(k => g[k] === v.gewichte[k]) && ab.gleich(teile, v.teile)) { if (ab.gleich(n.bloecke, A.einst.bloecke)) return melde("Keine Änderung") }
    else if (!fest) Object.assign(n.varianten.find(x => x.id === v.id), {gewichte: g}, teile && {teile});
    else { let i = 1; while (n.varianten.some(x => x.id === "eigene" + i)) i++; n.varianten.push({id: "eigene" + i, name: "Eigenes Zuchtziel", text: `Geändert auf Grundlage von „${v.name}“.`, gewichte: g, ...(teile && {teile}), ...(v.skalen && {skalen: structuredClone(v.skalen)})}); n.variante = "eigene" + i; pruefen(structuredClone(n)); const name = await eingabe("Eigenes Zuchtziel", "Wie soll dein Zuchtziel heißen?", i > 1 ? `Eigenes Zuchtziel ${i}` : "Eigenes Zuchtziel", "Speichern"); if (!name) return; n.varianten.at(-1).name = name }
    await einstSpeichern(n); melde("Zuchtziel gespeichert"); nochmal();
  });
  $("#std").onclick = tun(async () => { if (!await frage("Zurücksetzen?", "Alle vorgegebenen Zuchtziele und Untermerkmale gehen auf die Vorgaben zurück, es gilt das Betriebszuchtziel. Deine eigenen Zuchtziele bleiben gespeichert.", "Zurücksetzen")) return; const s = standard(), n = structuredClone(A.einst); n.bloecke = s.bloecke; n.varianten = [...s.varianten, ...n.varianten.filter(x => !s.varianten.some(y => y.id === x.id))]; n.variante = s.variante; await einstSpeichern(n); melde("Vorgaben gelten wieder"); nochmal() });
  if (!fest) $("#vl").onclick = tun(async () => { if (!await frage("Zuchtziel löschen?", `„${h(v.name)}“ wird gelöscht, danach gilt wieder das Betriebszuchtziel.`, "Löschen", "weg")) return; const n = structuredClone(A.einst); n.varianten = n.varianten.filter(x => x.id !== v.id); n.variante = n.varianten[0].id; await einstSpeichern(n); nochmal() });
}
function grenzen() {
  kopf("Grenzen und Regeln", "mehr");
  const e = A.einst, r = e.regeln, st = e.bullen.status, gz = (m, w = {}) => `<div class="zeile" data-gm="${m}" style="flex-wrap:wrap"><b style="flex:1 0 100%">${h(MERKMALE[m].name)}</b><input data-gr="min" inputmode="decimal" placeholder="mind." aria-label="${h(MERKMALE[m].name)} mindestens" value="${w.min != null ? String(w.min).replace(".", ",") : ""}"><input data-gr="max" inputmode="decimal" placeholder="höchst." aria-label="${h(MERKMALE[m].name)} höchstens" value="${w.max != null ? String(w.max).replace(".", ",") : ""}"><button type="button" class="weg" data-weg aria-label="Grenze entfernen">${icon("zu")}</button></div>`;
  const gr = {}; for (const m of NUMERISCH) if (!m.startsWith("EIN_")) (gr[MERKMALE[m].gruppe] ??= []).push(m);
  app.innerHTML = `<section class="karte"><h2>Grenzen für das Kalb</h2><p class="fein leise">Es zählt der errechnete Zuchtwert des Kalbes, also die Mitte aus Kuh und Bulle. Der Bulle selbst darf Extreme haben: Kuh 120 und Bulle 80 ergeben 100. Liegt das Kalb außerhalb, wird der Bulle für diese Kuh nicht vorgeschlagen. Alle Merkmale einzeln findest du unter <a href="#/merkmale">Ziel und Grenze je Merkmal</a>.</p><div id="gb">${Object.entries(e.grenzen).map(([m, w]) => gz(m, w)).join("")}</div><select id="gn" aria-label="Grenze hinzufügen"><option value="">Grenze hinzufügen …</option>${Object.entries(gr).map(([n, l]) => `<optgroup label="${h(n)}">${l.map(m => `<option value="${m}">${h(MERKMALE[m].name)}</option>`).join("")}</optgroup>`).join("")}</select>${feld("regeln.unbekannt_ausschliessen", "Bullen ohne Wert in diesen Merkmalen ausschließen", !!r.unbekannt_ausschliessen)}</section>
    <section class="karte"><h2>Welche Bullen kommen in Frage?</h2>${[["lieferbar", "Lieferbar, von einer Station bestätigt"], ["aktiv", "Laut BRS aktiv, Lieferung nicht bestätigt"], ["unbekannt", "Nur in der Interbull-Liste"]].map(([k, n]) => `<div class="zeile"><label for="s_${k}">${n}</label><input type="checkbox" id="s_${k}" data-st="${k}" ${st.includes(k) ? "checked" : ""}></div>`).join("")}${feld("bullen.geprueft", "Töchtergeprüfte aller Zuchtverbände, auch ohne bestätigte Lieferung", !!e.bullen.geprueft)}${feld("regeln.abdeckung_min", "Mindestens bekannte Merkmale (%)", r.abdeckung_min)}</section>
    <section class="karte"><h2>Inzucht und Verteilung</h2>${feld("regeln.inzucht_max", "Höchste Inzucht des Kalbes (%)", r.inzucht_max)}${feld("regeln.inzucht_abzug", "Punktabzug je 1 % Inzucht", r.inzucht_abzug)}${feld("regeln.bulle_max_anteil", "Höchstanteil je Bulle im Plan (%)", r.bulle_max_anteil)}<label class="f">Wer bekommt die besten Bullen zuerst?<select data-f="regeln.plan_vorrang">${[[1, "Die besten Kühe"], [0, "Egal, wo er am besten passt"], [2, "Die schwächsten Kühe"]].map(([k, t]) => `<option value="${k}" ${k === r.plan_vorrang ? "selected" : ""}>${t}</option>`).join("")}</select></label><p class="fein leise">Empfohlen: die besten Kühe, denn von ihnen kommt die Nachzucht. Der Vorsprung eines guten Bullen zählt nur, wenn das Kuhkalb in der Herde bleibt.</p>${feld("regeln.plan_verlust_max", "Im Plan höchstens … Punkte Abstand", r.plan_verlust_max)}${feld("regeln.alter_min_monate", "Rinder ab … Monaten im Plan", r.alter_min_monate)}</section>
    <section class="karte"><h2>Erbfehler und Kalbung</h2><p class="fein leise">Sind beide Träger desselben Erbfehlers, ist die Paarung immer ausgeschlossen. Unbekannt gilt nie als frei.</p>${feld("regeln.traeger_grenze", "Trägerbullen ausschließen, wenn die Kuh ab … % Träger ist", r.traeger_grenze)}${feld("regeln.abzug_traeger_unbekannt", "Punktabzug bei offenem Risiko", r.abzug_traeger_unbekannt)}${feld("regeln.kvd_rind", "Kalbeverlauf bei Rindern mindestens", r.kvd_rind)}${feld("regeln.kvd_abzug", "Punktabzug je fehlendem Punkt", r.kvd_abzug)}</section>
    <section class="karte"><h2>Anpassung an die Kuh</h2>${feld("regeln.korrektur", "Stärke des Schwächenausgleichs (0 = aus)", r.korrektur)}${feld("regeln.ziel_herde", "Kälber sollen den Herdenschnitt halten", !!r.ziel_herde)}${feld("regeln.einstufung_abstand", "Einstufung mehr als … Punkte unter Herdenmittel ist eine Schwäche", r.einstufung_abstand)}${feld("regeln.bonus_a2a2", "Zusatzpunkte für A2A2", r.bonus_a2a2)}${feld("regeln.bonus_hornlos", "Zusatzpunkte für hornlos", r.bonus_hornlos)}</section>
    <button type="button" class="zweit breit" id="std" style="margin-bottom:.9rem">Auf Vorgaben zurücksetzen</button>${speicherleiste}`;
  const weg = () => $$("[data-weg]").forEach(b => b.onclick = () => b.closest("[data-gm]").remove()); weg();
  $("#gn").onchange = e => { const m = e.target.value; e.target.value = ""; if (!m) return; if (!$(`[data-gm="${m}"]`)) { $("#gb").insertAdjacentHTML("beforeend", gz(m)); weg() } $(`[data-gm="${m}"] [data-gr=max]`).focus() };
  $("#sp").onclick = tun(async () => {
    const n = ablesen(), neu = {};
    for (const t of $$("[data-gm]")) { const w = {}; for (const i of $$("[data-gr]", t)) { const x = alsZahl(i.value); if (Number.isNaN(x)) throw new Error("Bitte die Grenzen als Zahl eingeben"); if (x !== null) w[i.dataset.gr] = x } if (Object.keys(w).length) neu[t.dataset.gm] = w }
    for (const m of new Set([...Object.keys(e.grenzen), ...Object.keys(neu)])) if (!ab.gleich(e.grenzen[m], neu[m])) { if (neu[m]) n.grenzen[m] = neu[m]; else delete n.grenzen[m] }
    if ($$("[data-st]").some(beruehrt)) n.bullen.status = $$("[data-st]").filter(x => x.checked).map(x => x.dataset.st);
    await einstSpeichern(n);
    const x = rechner(), aus = x.bullen.filter(b => x.fest.get(b.kennung).length).length;
    melde(`Gespeichert. ${x.bullen.length - aus} Bullen stehen zur Wahl${aus ? `, ${aus} sind ausgeschlossen` : ""}.`); nochmal();
  });
  $("#std").onclick = tun(async () => { if (!await frage("Zurücksetzen?", "Alle Grenzen und Regeln auf dieser Seite gehen auf die Vorgaben zurück.", "Zurücksetzen")) return; const s = standard(), n = structuredClone(A.einst); Object.assign(n, {regeln: s.regeln, grenzen: s.grenzen, bullen: s.bullen}); await einstSpeichern(n); melde("Vorgaben gelten wieder"); nochmal() });
}
function annahmen() {
  kopf("Einteilung, gesext, Preise", "mehr");
  const e = A.einst, l = (teil, x) => x.map(([k, n, ja]) => feld(`${teil}.${k}`, n, ja ? !!e[teil][k] : e[teil][k])).join("");
  app.innerHTML = `<section class="karte"><h2>Einteilung der Tiere</h2>${l("wirtschaft", [["remontierung", "Ziel für die Reproduktionsrate (%)"]])}${l("einteilung", [["verkauf", "Abgekalbte Färsen verkaufen, im Monat"], ["sicherheit", "Sicherheitszuschlag auf den eigenen Bedarf (%)"], ["plan", "Milchbullen nur für eingeteilte Tiere planen", 1]])}<h3 style="margin:1rem 0 .1rem">Stufen</h3><p class="fein leise">Index 100 ist der Schnitt deiner Herde. Unter der Grenze für Zucht heißt es „Beobachten“.</p>${l("einteilung", [["elite", "Elite ab Index"], ["zucht_ab", "Zucht ab Index"]])}<h3 style="margin:1rem 0 .1rem">Embryonen</h3><p class="fein leise">Erfolg und Anteil weiblich sind Annahmen, trage deine eigenen Zahlen ein.</p>${l("einteilung", [["embryonen", "Embryonen im Jahr"], ["embryo_tragend", "Tragend je Embryo (%)"], ["embryo_weiblich", "Davon Kuhkälber (%)"], ["extern", "Zugekaufte Kuhkälber im Jahr"]])}<h3 style="margin:1rem 0 .1rem">Ab wann spricht etwas gegen eine Kuh?</h3><p class="fein leise">„Deutlich“ reicht allein für „Abgang“. „Mäßig“ heißt meist „Beobachten“. Zwei mäßige Gründe zusammen zählen wie ein deutlicher.</p>${l("einteilung", [["zellen", "Zellzahl zu hoch ab (in Tausend)"], ["zellen_maessig", "Zellzahl mäßig: zu hoch bei … der letzten 6"], ["zellen_deutlich", "Zellzahl deutlich: zu hoch bei … der letzten 6"], ["milch_maessig", "Milch mäßig: unter … % gleich alter Kühe"], ["milch_deutlich", "Milch deutlich: unter … %"], ["bes_maessig", "Fruchtbarkeit mäßig: ab … Besamungen"], ["bes_deutlich", "Fruchtbarkeit deutlich: ab … Besamungen"], ["tage_maessig", "Nicht belegt, mäßig: nach … Tagen"], ["tage_deutlich", "Nicht belegt, deutlich: nach … Tagen"]])}</section>
    <section class="karte"><h2>Selektion</h2>${l("selektion", [["anteil", "Schwächster Anteil, der rot erscheint (%)"], ["gruppen", "Kühe und Jungvieh getrennt", 1]])}</section>
    <section class="karte"><h2>Gesextes Sperma</h2>${l("gesext", [["anteil", "Anteil der geeigneten Tiere (%)"], ["index_min", "Mindestindex (0 = keiner)"], ["faersen", "Rinder einbeziehen", 1], ["kuehe", "Kühe einbeziehen", 1], ["alter_min", "Rinder ab … Monaten"], ["laktation_max", "Kühe bis zur … Laktation"], ["tage_min", "Laktationstage von"], ["tage_max", "Laktationstage bis"], ["besamungen_max", "Ab … Besamungen konventionell"], ["plan", "Im Plan Bullen mit gesextem Angebot wählen", 1]])}<label class="f">Nur bis zum (leer = unbegrenzt)<input type="date" data-f="gesext.bis" value="${h(e.gesext.bis)}"></label></section>
    <section class="karte"><h2>Preise und Erfolg</h2>${l("wirtschaft", [["preis_konv", "Portion konventionell (€)"], ["preis_gesext", "Portion gesext (€)"], ["preis_fleisch", "Portion Fleischrind (€)"], ["erfolg_rind", "Trächtig je Besamung, Rinder (%)"], ["erfolg_kuh", "Trächtig je Besamung, Kühe (%)"], ["gesext_faktor", "Erfolg gesext zu konventionell (%)"], ["weiblich_gesext", "Kuhkälber bei gesext (%)"], ["weiblich_konv", "Kuhkälber bei konventionell (%)"], ["kosten_leertag", "Kosten je Leertag (€)"]])}</section>
    <section class="karte"><h2>Kälber und Nachzucht</h2><p class="fein leise">Die Vorgaben sind Annahmen, trage deine eigenen Zahlen ein.</p>${l("wirtschaft", [["wert_kuhkalb", "Wert Kuhkalb (€)"], ["wert_bullenkalb", "Wert Bullenkalb (€)"], ["wert_fleischkalb", "Wert Fleischrindkalb (€)"], ["genutzt", "Kuhkälber, die gemolken werden (%)"], ["inzucht_euro", "Verlust je 1 % Inzucht (€)"], ["verluste", "Verluste bis zur Kalbung (%)"], ["kalbungen", "Kalbungen je Kuh und Jahr (%)"]])}</section><button type="button" class="zweit breit" id="std" style="margin-bottom:.9rem">Auf Vorgaben zurücksetzen</button>${speicherleiste}`;
  $("#std").onclick = tun(async () => { if (!await frage("Zurücksetzen?", "Selektion, gesext, Preise und Annahmen gehen auf die Vorgaben zurück. Bevorzugte und gesperrte Tiere bleiben.", "Zurücksetzen")) return; const s = standard(), n = structuredClone(A.einst); Object.assign(n, {selektion: s.selektion, einteilung: s.einteilung, wirtschaft: s.wirtschaft, gesext: {...s.gesext, bevorzugt: n.gesext.bevorzugt, gesperrt: n.gesext.gesperrt}}); await einstSpeichern(n); melde("Vorgaben gelten wieder"); nochmal() });
  $("#sp").onclick = tun(async () => { await einstSpeichern(ablesen()); melde("Gespeichert"); nochmal() });
}

// ----- Durchschnitt der Herde -----
const DS_WAHL = [["kuehe", "Suchen"], ["einteilung", "Einteilung"], ["selektion", "Selektion"], ["durchschnitt", "Schnitt"]];
/** Tiere mit genomischem Zuchtwert, beste zuerst; davon die gewählte Gruppe */
function auswahl(r, {gruppe, anteil, nach, tiere}) {
  const w = t => nach === "index" ? r.index(t.w) : t.w[nach], passt = t => t.zw === "VIT, genomisch" && r.gruppe(t) === "Holstein" && (tiere === "alle" || !!t.laktation === (tiere === "kuehe")) && w(t) != null;
  const l = r.aktive.filter(passt).map(t => [w(t), t]).sort((a, b) => b[0] - a[0] || (a[1].kennung < b[1].kennung ? -1 : 1)).map(x => x[1]);
  const n = Math.min(l.length, Math.max(1, Math.round(l.length * anteil / 100))), halb = Math.ceil(l.length / 2);
  return {alle: l, teil: {alle: l, beste: l.slice(0, n), oben: l.slice(0, halb), unten: l.slice(halb), schlechteste: l.slice(l.length - n)}[gruppe]};
}
const schnitt = (l, m) => { const w = l.map(t => t.w[m]).filter(x => typeof x === "number"); return w.length ? w.reduce((a, b) => a + b, 0) / w.length : null };
function durchschnitt() {
  kopf("Durchschnitt der Herde");
  const r = rechner(), z = S.schnitt ??= {gruppe: "alle", anteil: 20, nach: "index", tiere: "alle"}, sicht = S.ansicht, {alle, teil} = auswahl(r, z), ganz = z.gruppe === "alle";
  const G = [["alle", "Alle"], ["beste", `Beste ${z.anteil} %`], ["oben", "Bessere Hälfte"], ["unten", "Schlechtere Hälfte"], ["schlechteste", `Schlechteste ${z.anteil} %`]], titel = G.find(x => x[0] === z.gruppe)[1];
  const wahl = (id, n, l) => `<label class="f" style="margin:0;flex:1 1 9rem">${n}<select id="${id}">${l.map(([k, t]) => `<option value="${k}" ${String(z[id]) === String(k) ? "selected" : ""}>${t}</option>`).join("")}</select></label>`;
  const oben = `${seg(DS_WAHL, "durchschnitt")}${chips(G, z.gruppe)}`;
  const felder = `<section class="karte"><h2>Auswahl anpassen</h2><div class="reihe">${wahl("nach", "Sortiert nach", [["index", "Zuchtziel"], ["RZG", "RZG"], ["RZEURO", "RZ€"], ["RZM", "RZM"], ["RZE", "RZE"], ["RZN", "RZN"]])}${wahl("tiere", "Tiere", [["alle", "Kühe und Jungvieh"], ["kuehe", "Nur Kühe"], ["jung", "Nur Jungvieh"]])}${wahl("anteil", "Beste und schlechteste", [10, 15, 20, 25, 30, 40].map(x => [x, x + " %"]))}</div></section>`;
  if (!teil.length) app.innerHTML = oben + '<p class="laedt">Keine Tiere mit genomischem Zuchtwert.</p>' + felder;
  else {
    const ix = l => l.reduce((a, t) => a + r.index(t.w), 0) / l.length, kz = (n, f, form) => `<div><b>${form(f(teil))}</b><span>${n}</span>${ganz ? "" : `<br><small class="leise">Herde ${form(f(alle))}</small>`}</div>`, eins = x => zahl(x, 1, 1);
    app.innerHTML = `${oben}<section class="karte steck" style="margin-top:.7rem"><h2>${ganz ? "Deine Durchschnittskuh" : h(titel)}</h2><p class="fein leise">Mittel aus ${teil.length}${ganz ? "" : ` von ${alle.length}`} Tieren mit genomischem Zuchtwert${ganz ? "" : ", verglichen mit allen davon"}.</p><div class="kz">${kz("Zuchtziel-Index", ix, eins)}${kz("RZG", l => schnitt(l, "RZG"), eins)}${kz("RZ€", l => schnitt(l, "RZEURO"), x => zahl(x, 0))}</div></section>
    <section class="karte"><h2>Lineares Profil</h2><div class="seg">${[["exterieur", "Exterieur"], ["leistung", "Leistung"], ["gesundheit", "Gesundheit"]].map(([x, n]) => `<button type="button" data-an="${x}" aria-pressed="${x === sicht}">${n}</button>`).join("")}</div>
    <div class="dl"><span><i class="f-kuh" style="border-radius:3px"></i>${ganz ? "Durchschnitt der Herde" : h(titel)}</span>${ganz ? "" : '<span><i class="f-herde"></i>Ganze Herde</span>'}<span><i class="f-ziel"></i>Zielbereich</span></div>
    <div id="dg">${profil(GRUPPEN[sicht].map(([n, ms]) => [n, ms.map(m => ({id: m, ziel: r.ziel(m), wert: schnitt(teil, m), herde: ganz ? null : schnitt(alle, m), n: teil.filter(t => m in t.w).length}))]), teil.length)}</div></section><section class="karte">${wertliste({w: Object.fromEntries(NUMERISCH.map(m => [m, schnitt(teil, m)]).filter(x => x[1] !== null).map(([m, x]) => [m, rund(x, MERKMALE[m].art === "pr" ? 2 : 1)]))})}</section>${felder}
    <section class="karte"><details><summary>Diese ${teil.length} Tiere ansehen</summary><div class="liste breitliste">${teil.map(t => kuhzeile(t, `<span class="wert">${z.nach === "index" ? eins(r.index(t.w)) : mwert(z.nach, t.w[z.nach])}</span>`)).join("")}</div></details></section>`;
  }
  const neu = () => { const y = scrollY, x = $(".chips").scrollLeft; durchschnitt(); $(".chips").scrollLeft = x; scrollTo(0, y) };
  $$("[data-chip]").forEach(b => b.onclick = () => { z.gruppe = b.dataset.chip; neu() });
  for (const id of ["nach", "tiere", "anteil"]) $("#" + id).onchange = e => { z[id] = id === "anteil" ? +e.target.value : e.target.value; neu() };
  $$("[data-an]").forEach(b => b.onclick = () => { S.ansicht = b.dataset.an; neu() });
}

// ----- Ziel und Grenze für jedes einzelne Merkmal -----
const komma = x => x == null ? "" : String(x).replace(".", ",");
const mitZiel = m => MERKMALE[m].art === "rel" || m in STANDARD.skalen;
function zieltext(m) {
  const s = rechner().e.skalen[m], z = rechner().ziel(m);
  if (!mitZiel(m)) return "";
  if (z.art === "offen") return "ohne Zielrichtung";
  if (z.art === "opt") return `Optimum ${zahl(z.opt, 2)}, Zielbereich ${zahl(z.opt - z.breite / 2, 1)} bis ${zahl(z.opt + z.breite / 2, 1)}`;
  return `je höher, desto besser${s?.schwelle != null ? `, Problem unter ${zahl(s.schwelle, 2)}` : ""}`;
}
function merkmale() {
  kopf("Ziel und Grenze", "mehr");
  const z = S.merk ??= {q: "", f: "alle"}, ms = NUMERISCH.filter(m => !m.startsWith("EIN_"));
  const gew = m => rechner().bloecke.reduce((a, b) => a + (b.teile[m] ? b.gewicht * b.teile[m] / 100 : 0), 0);
  const F = {alle: () => 1, zucht: m => gew(m), grenze: m => A.einst.grenzen[m], eigen: m => !ab.gleich(A.einst.skalen[m], STANDARD.skalen[m]) || !ab.gleich(A.einst.grenzen[m], STANDARD.grenzen[m])};
  suchliste(z, "Merkmal suchen", [["alle", "Alle"], ["zucht", "Im Zuchtziel"], ["grenze", "Mit Grenze"], ["eigen", "Von mir geändert"]], "", () => {
    const gr = {}; for (const m of ms) if (F[z.f](m) && (MERKMALE[m].name + " " + m).toLowerCase().includes(z.q.trim().toLowerCase())) (gr[MERKMALE[m].gruppe] ??= []).push(m);
    return (Object.entries(gr).map(([n, l]) => `<h3 style="margin:.9rem .2rem .4rem">${h(n)}</h3><div class="liste breitliste">${l.map(m => { const g = A.einst.grenzen[m], w = gew(m); return `<button type="button" data-m="${m}"><span class="mi"><b>${h(MERKMALE[m].name)}</b><small>${h([zieltext(m), w && `zählt ${zahl(w, 1)} % im Zuchtziel`].filter(Boolean).join(" · "))}</small>${g ? mk("schwach", "", ["Kalb nicht", g.min != null && "unter " + zahl(g.min, 2), g.min != null && g.max != null && "oder", g.max != null && "über " + zahl(g.max, 2)].filter(Boolean).join(" ")) : ""}</span>${icon("pfeil")}</button>` }).join("")}</div>`).join("") || '<p class="laedt">Kein Merkmal gefunden.</p>')
      + '<button type="button" class="zweit breit" data-std style="margin-top:.6rem">Alle Ziele auf Vorgaben zurücksetzen</button>';
  });
  app.onclick = e => {
    if (ort()[0] !== "merkmale") return;
    const m = e.target.closest("[data-m]")?.dataset.m;
    if (m) merkmalBlatt(m);
    if (e.target.closest("[data-std]")) tun(async () => { if (!await frage("Zurücksetzen?", "Optimum, Mittel, Streuung und Problemschwelle aller Merkmale gehen auf die Vorgaben zurück. Die Grenzen für das Kalb bleiben.", "Zurücksetzen")) return; const n = structuredClone(A.einst); n.skalen = standard().skalen; await einstSpeichern(n); melde("Vorgaben gelten wieder"); nochmal() })();
  };
}
function merkmalBlatt(m) {
  const g = A.einst.grenzen[m] || {}, s = rechner().e.skalen[m], std = STANDARD.skalen[m], vor = rechner().variante.skalen?.[m] || std, unver = ab.gleich(A.einst.skalen[m], std), hoch = {mittel: 100, sd: 12, ...(vor?.art === "hoch" ? vor : {}), ...(s?.art === "hoch" ? s : {})}, opt = {opt: 100, breite: 16, ...(vor?.art === "opt" ? vor : {}), ...(s?.art === "opt" ? s : {})};
  const f = (k, n, w) => `<div class="zeile"><label for="m_${k}">${n}</label><input id="m_${k}" inputmode="${m.endsWith("PR") || ["MKG", "FKG", "EKG"].includes(m) ? "text" : "decimal"}" value="${komma(w)}"></div>`;
  const d = blatt(MERKMALE[m].name, `<form id="mf">${mitZiel(m) ? `<label class="f">Was ist das Ziel?<select id="m_art"><option value="">Vorgabe: ${h(vor ? vor.art === "opt" ? `Optimum ${zahl(vor.opt, 2)}` : "je höher, desto besser" : "je höher, desto besser")}</option><option value="hoch">Je höher, desto besser</option><option value="opt">Ein bestimmter Wert ist am besten</option></select></label>
    <div data-a="hoch">${f("mittel", "Mittel", hoch.mittel)}${f("sd", "Streuung", hoch.sd)}${f("schwelle", "Problemschwelle (leer = keine)", hoch.schwelle)}</div><div data-a="opt">${f("opt", "Zielwert (Optimum)", opt.opt)}${f("breite", "Breite des Zielbereichs", opt.breite)}<p class="fein leise">Breite 14 heißt: 7 Punkte darüber und darunter gelten noch als gut.</p></div>` : ""}
    <h3 style="margin:1rem 0 .2rem">Grenze für das Kalb</h3><p class="fein leise">Gilt für die Mitte aus Kuh und Bulle. Der Bulle selbst darf Extreme haben. Leer heißt: keine Grenze.</p>${f("min", "Mindestens", g.min)}${f("max", "Höchstens", g.max)}<button class="breit" style="margin-top:.9rem">Speichern</button></form>`);
  const art = $("#m_art", d), mal = () => $$("[data-a]", d).forEach(x => x.hidden = x.dataset.a !== art.value);
  if (art) { art.value = unver ? "" : s.art; art.onchange = mal; mal() }
  $("#mf", d).onsubmit = tun(async () => {
    const n = structuredClone(A.einst), w = (k, muss) => { const x = alsZahl($("#m_" + k, d).value); if (Number.isNaN(x) || muss && x === null) throw new Error("Bitte gültige Zahlen eingeben"); return x };
    if (art) {
      if (art.value === "") { if (std) n.skalen[m] = structuredClone(std); else delete n.skalen[m] }
      else if (art.value === "hoch") { const t = w("schwelle"); n.skalen[m] = {art: "hoch", mittel: w("mittel", 1), sd: w("sd", 1), ...(t === null ? {} : {schwelle: t})} }
      else n.skalen[m] = {art: "opt", opt: w("opt", 1), breite: w("breite", 1)};
    }
    const min = w("min"), max = w("max"); delete n.grenzen[m];
    if (min !== null || max !== null) n.grenzen[m] = {...(min === null ? {} : {min}), ...(max === null ? {} : {max})};
    if (n.skalen[m] && !((n.skalen[m].sd ?? n.skalen[m].breite) > 0)) throw new Error("Streuung und Breite müssen größer als 0 sein");
    await einstSpeichern(n); zu();
    const x = rechner(), aus = x.bullen.filter(b => x.fest.get(b.kennung).length).length;
    melde(`Gespeichert. ${x.bullen.length - aus} Bullen stehen zur Wahl${aus ? `, ${aus} sind ausgeschlossen` : ""}.`); nochmal();
  });
}

// ----- PC und Handy abgleichen -----
const uhrzeit = s => new Date(s).toLocaleString("de-DE", {day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit"});
const abText = () => laeuft ? "Wird abgeglichen …" : V.fehler ? V.fehler.art === "netz" ? "Wartet auf Internet" : "Bitte ansehen" : V.zuletzt ? "Zuletzt " + uhrzeit(V.zuletzt) : "Eingerichtet";
function abStand() { const x = $("#abst"); if (x && V) x.innerHTML = V.fehler ? hinweis(h(V.fehler.text)) : `<p>${mk("gut", "gut", "Verbunden")} ${h(abText())}</p>` }
function abgleichSeite() {
  kopf("Abgleich", D ? "mehr" : "start");
  if (V) {
    app.innerHTML = `<section class="karte"><h2>PC und Handy abgleichen</h2><div id="abst"></div><p>Was du auf einem Gerät einträgst, erscheint kurz darauf auf dem anderen. Ohne Internet arbeitest du normal weiter, der Abgleich wird nachgeholt.</p><button class="breit" id="aj">${icon("abgleich")}Jetzt abgleichen</button></section>
      <section class="karte"><h2>Am PC öffnen</h2><p>Öffne dort diese Adresse und verbinde den PC genauso, mit einem eigenen Schlüssel:</p><p><b style="overflow-wrap:anywhere">${h(location.href.split("#")[0])}</b></p></section>
      <section class="karte"><p class="fein leise">Gespeichert in deinem privaten GitHub-Projekt ${h(V.ort)}. Der Schlüssel liegt nur auf diesem Gerät und steht nicht in Sicherungen. Verlierst du das Gerät, lösche ihn auf GitHub unter Settings → Developer settings → Fine-grained tokens.</p><button class="weg breit" id="at">Dieses Gerät trennen</button></section>`;
    abStand();
    $("#aj").onclick = tun(async () => { melde("Wird abgeglichen …"); const f = await abgleichen(); if (f) throw f; melde("Abgeglichen") });
    $("#at").onclick = tun(async () => { if (!await frage("Gerät trennen?", "Die Daten bleiben auf diesem Gerät und im GitHub-Projekt. Änderungen werden nicht mehr übertragen.", "Trennen", "weg")) return; if (laeuft) await laeuft; V = null; await dat.verbindungSpeichern(null); melde("Getrennt"); nochmal() });
    return;
  }
  const neu = `https://github.com/new?name=${ab.PROJEKTNAME}&visibility=private`, schl = "https://github.com/settings/personal-access-tokens/new?name=Anpaarung&description=Abgleich+PC+und+Handy&expires_in=none&contents=write";
  app.innerHTML = `<section class="karte"><h2>${D ? "PC und Handy abgleichen" : "Mit deinem anderen Gerät verbinden"}</h2><p>Deine Geräte tauschen sich über ein <b>privates</b> Projekt in deinem GitHub-Konto aus. Nur du kannst es sehen.</p><ol class="schritte" style="padding:0;list-style:none"><li><span><b>Nur beim ersten Gerät:</b> <a href="${neu}" target="_blank" rel="noopener">privates Projekt „${ab.PROJEKTNAME}“ anlegen</a>. „Private“ muss gewählt sein, dann „Create repository“.</span></li>
    <li><span><a href="${schl}" target="_blank" rel="noopener">Schlüssel für dieses Gerät erstellen</a>. Bei „Repository access“ <b>Only select repositories</b> wählen und dort <b>${ab.PROJEKTNAME}</b>. Unter „Permissions“ muss „Contents: Read and write“ stehen. Dann „Generate token“ und den Schlüssel kopieren.</span></li><li><span>Schlüssel hier einfügen:</span></li></ol>
    <form id="af"><input id="as" type="password" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="github_pat_…" aria-label="Schlüssel"><button class="breit" style="margin-top:.7rem">Verbinden</button></form></section>${hinweis("Ab dann liegen deine Herdendaten auch bei GitHub, in deinem privaten Projekt. Schick den Schlüssel niemandem, auch nicht per Chat.", "info")}`;
  $("#af").onsubmit = tun(async e => {
    const b = $("#af button"); b.disabled = true; b.textContent = "Wird geprüft …";
    try { await verbinden($("#as").value) } finally { b.disabled = false; b.textContent = "Verbinden" }
  });
}
async function verbinden(schluessel) {
  const z = await ab.pruefeZugang(schluessel), u = await ab.uebersicht(z), sh = u["herde.json"], se = u["eigenes.json"], jetzt = new Date().toISOString();
  if (!(sh && se) && !D) throw new Error("Im Projekt liegen noch keine Daten. Verbinde zuerst das Gerät, auf dem deine Herde schon eingelesen ist.");
  let holen = sh && se && !D;
  if (sh && se && D) {
    holen = await new Promise(ok => {
      const d = blatt("Welcher Stand gilt?", `<p>Im Abgleich liegen schon Daten von einem anderen Gerät.</p><button class="breit" data-h>Stand vom anderen Gerät holen</button><p class="fein leise" style="margin-bottom:1.1rem">Eingaben auf diesem Gerät werden ersetzt.</p><button class="breit zweit" data-b>Stand dieses Geräts behalten</button><p class="fein leise">Er ersetzt den Stand auf dem anderen Gerät.</p>`); let w = null;
      d.addEventListener("close", () => ok(w), {once: true}); $("[data-h]", d).onclick = () => { w = true; zu() }; $("[data-b]", d).onclick = () => { w = false; zu() };
    });
    if (holen === null) return;
  }
  if (holen) {
    const [herde, {marke, ...e}] = await Promise.all([ab.holen(z, sh), ab.holen(z, se)]), neu = dat.pruefeStand({herde, eigenes: {...dat.leer(), ...e}});
    // Milchkontrollen, die nur auf diesem Gerät liegen, gehen nicht verloren; der Abgleich danach lädt sie hoch
    const alle = dat.zusammenlegen(neu.herde, D?.herde); if (alle !== neu.herde) neu.herde = {...alle, stand: jetzt};
    await dat.ersetzen(neu, D); D = neu;
    V = {...z, basis: e, shaE: se, shaH: sh, herdeStand: herde.stand || "", zuletzt: jetzt};
    neuRechnen(); vorrechnen();
  } else {
    const herde = {...dat.zusammenlegen(D.herde, sh ? await ab.holen(z, sh) : null), stand: jetzt}; D = {herde, eigenes: D.eigenes};
    V = {...z, basis: null, shaE: se, shaH: sh, herdeStand: ""};
    await dat.mitVerbindung(D, V, true);
  }
  await dat.verbindungSpeichern(V); navigator.storage?.persist?.();
  const f = await abgleichen();
  melde(f ? f.message : "Verbunden und abgeglichen", f); leiste();
  if (holen) location.hash = "#/kuehe"; else nochmal();
}

// ----- Daten sichern und einlesen -----
const dateiKnopf = (text, art = "") => `<span class="knopf breit datei ${art}">${icon("rein")}${text}<input type="file" data-datei aria-label="${text}"></span>`;
function dateiBinden() {
  $$("[data-datei]").forEach(i => i.onchange = tun(async () => {
    const f = i.files[0]; if (!f) return;
    i.value = "";
    melde("Datei wird gelesen …");
    await new Promise(ok => setTimeout(ok, 50));
    const roh = new Uint8Array(await f.arrayBuffer());
    if (D && roh[0] === 37 && roh[1] === 80) return mlpEinlesen([[f.name, roh]]);
    if (istXls(roh)) { if (!D) throw new Error("Lies zuerst die Datei Meine-Herde.json ein, danach die Herdenliste."); return listeEinlesen(f.name, roh) }
    if (roh[0] === 80 && roh[1] === 75) throw new Error("Speichere die Herdenliste bitte im alten Excel-Format (.xls), so wie sie aus dem Herdenprogramm kommt.");
    const neu = dat.lesen(roh);
    await uebernehmen(neu, f.name);
  }));
}
async function uebernehmen(neu, name) {
  const kuehe = neu.herde.tiere.filter(t => t.art === "kuh" && !t.abgang).length, bu = neu.herde.tiere.filter(t => t.art === "bulle").length, e = neu.eigenes, pc = neu.art === "pc";
  const kurz = `<section class="karte steck"><b style="overflow-wrap:anywhere">${h(name)}</b><p>${pc ? "Stand aus der PC-Version" : `Sicherung dieser App${neu.zeit ? " vom " + tag(neu.zeit) : ""}`}</p><dl>${fakt("Tiere im Bestand", kuehe)}${fakt("Bullen", bu)}${fakt("Portionen in der Kanne", e.bestand.reduce((a, x) => a + x.portionen, 0))}${fakt("Festgehalten", e.anpaarungen.length)}</dl></section>`;
  const los = async (stand, text) => {
    dat.aufbau(stand); new Rechner(dat.aufbau(stand).tiere, dat.aufbau(stand).einst);    // erst prüfen, ob sich damit rechnen lässt
    const jetzt = new Date().toISOString();
    stand = {herde: {...stand.herde, stand: jetzt}, eigenes: V ? {...stand.eigenes, geaendert: jetzt} : stand.eigenes};
    await dat.ersetzen(stand, D);
    navigator.storage?.persist?.();
    D = stand; neuRechnen(); vorrechnen(); zu(); abgleichBald();
    for (const k in stelle) delete stelle[k];
    if (location.hash === "#/kuehe" || !location.hash) zeigen(); else location.hash = "#/kuehe";
    melde(text, 0);
  };
  if (!D) return los({herde: neu.herde, eigenes: e}, `${kuehe} Tiere und ${bu} Bullen eingelesen`);
  const d = blatt("Datei einlesen", `${kurz}${pc ? `<button class="breit" id="nh">Nur Tiere und Zuchtwerte erneuern</button><p class="fein leise" style="margin-bottom:1.1rem">Samenkanne, Zuchtziel, Grenzen und festgehaltene Anpaarungen auf dem iPhone bleiben.</p>` : ""}<button class="breit ${pc ? "zweit" : ""}" id="ga">Alles durch diese Datei ersetzen</button><p class="fein leise">Auch Kanne und Einstellungen kommen aus der Datei. Der jetzige Stand lässt sich danach einmal zurückholen.</p>`);
  if (pc) $("#nh", d).onclick = tun(async () => { neu.herde = dat.zusammenlegen(neu.herde, D.herde); const {eigenes, weg} = dat.nurHerde(neu.herde, D.eigenes); eigenes.geaendert = new Date().toISOString(); await los({herde: neu.herde, eigenes}, `${kuehe} Tiere und ${bu} Bullen erneuert${weg.bestand + weg.anpaarungen ? `. ${weg.bestand + weg.anpaarungen} eigene Einträge ohne passendes Tier sind entfallen` : ""}`) });
  $("#ga", d).onclick = tun(() => los({herde: neu.herde, eigenes: e}, "Alles übernommen"));
}
async function daten() {
  kopf("Daten", "mehr");
  const e = D.eigenes, n = seitennr, alt = await dat.vorher(), fest = await navigator.storage?.persisted?.();
  if (n !== seitennr) return;
  app.innerHTML = `<section class="karte"><h2>Sichern</h2><p>Speichert alles in einer Datei: Herde, Bullen, Kanne, Zuchtziel und Anpaarungen. ${e.sicherung ? `Letzte Sicherung: <b>${tag(e.sicherung)}</b>.` : "<b>Noch keine Sicherung.</b>"}</p><button class="breit" id="si">${icon("teilen")}Sicherung speichern</button><p class="fein leise">Wähle danach „In Dateien sichern“ oder schicke dir die Datei. Damit lässt sich auch ein neues iPhone einrichten.</p></section>
    <section class="karte"><h2>Einlesen</h2><p>Für die Herdenliste aus deinem Herdenprogramm (Excel, .xls), eine Sicherung dieser App oder einen neuen Stand vom PC. ${D.herde.liste ? `Letzte Herdenliste: <b>${tag(D.herde.liste.stand)}</b>.` : ""}</p>${dateiKnopf("Datei auswählen")}<details><summary>So kommt ein neuer Stand vom PC hierher</summary><ol class="schritte" style="padding:0;list-style:none"><li><span>Am PC im Anpaarungsprogramm auf Einstellungen → Sicherung gehen, „Sicherung anlegen“ und dann „Herunterladen“.</span></li><li><span>Die Datei (.db) aufs iPhone bringen, zum Beispiel als Anhang einer E-Mail an dich selbst. Dort lange drücken und „In Dateien sichern“.</span></li><li><span>Hier „Datei auswählen“ und die Datei antippen.</span></li></ol></details></section>
    ${alt ? '<section class="karte"><h2>Zurück</h2><p>Der Stand vor dem letzten Einlesen ist noch da.</p><button class="zweit breit" id="zr">Vorigen Stand zurückholen</button></section>' : ""}
    ${hinweis(`${fest ? "Das iPhone hat zugesagt, die Daten dauerhaft zu behalten." : "Die Daten liegen nur auf diesem Gerät."} Löschst du die App vom Home-Bildschirm, sind sie weg. Sichere deshalb regelmäßig.`, "info")}<p class="fein leise" style="text-align:center">Zurückspielen in das bisherige PC-Programm ist nicht vorgesehen.</p>`;
  $("#si").onclick = tun(async () => {
    const zeit = new Date().toISOString();
    if (!await weitergeben(dat.dateiname(), dat.sicherungstext(D, zeit), "application/json")) return melde("Nicht gesichert, Teilen wurde abgebrochen", 1);
    await nacheinander(async () => { const x = {...D.eigenes, sicherung: zeit}; await dat.eigenesSpeichern(x); D = {herde: D.herde, eigenes: x} });
    melde("Sicherung erstellt"); leiste(); nochmal();
  });
  if (alt) $("#zr").onclick = tun(async () => { if (await frage("Vorigen Stand zurückholen?", "Der jetzige Stand wird dabei zum vorigen, du kannst also wieder wechseln.", "Zurückholen")) { const jetzt = new Date().toISOString(), x = {herde: {...alt.herde, stand: jetzt}, eigenes: {...alt.eigenes, geaendert: jetzt}}; await dat.ersetzen(x, D); D = x; neuRechnen(); vorrechnen(); abgleichBald(); melde("Voriger Stand ist wieder da"); nochmal() } });
  dateiBinden();
}

// ----- Erster Start -----
function start() {
  leiste();
  kopf("Anpaarung");
  if (navigator.standalone === false && !sessionStorage.getItem("browser")) {
    app.innerHTML = `<section class="karte"><h2>Auf dem iPhone installieren</h2><ol class="schritte" style="padding:0;list-style:none"><li><span>In Safari auf <b>Teilen</b> ${icon("teilen")} tippen. Je nach Einstellung steckt es hinter den drei Punkten.</span></li><li><span><b>Zum Home-Bildschirm</b> wählen. Steht dort „Als Web-App öffnen“, muss es eingeschaltet sein.</span></li><li><span><b>Hinzufügen</b> antippen, Safari schließen und die App über das neue Symbol öffnen.</span></li></ol>${hinweis("Lies deine Daten erst in der installierten App ein. Safari und App speichern getrennt.")}</section><button class="zweit breit" id="tr">Ohne Installation im Browser benutzen</button>`;
    $("#tr").onclick = () => { sessionStorage.setItem("browser", 1); start() };
    return;
  }
  app.innerHTML = `<section class="karte"><h2>Deine Herde einlesen</h2><p>Wähle die Datei <b>Meine-Herde.json</b> oder eine Sicherung (.db) aus der PC-Version. Danach läuft alles auf diesem Gerät, ohne Anmeldung und ohne Internet.</p>${dateiKnopf("Datei auswählen")}</section><section class="karte"><h2>Schon auf einem anderen Gerät?</h2><p>Dann hol dir den Stand direkt von dort.</p><a class="knopf zweit breit" href="#/abgleich">${icon("abgleich")}Mit anderem Gerät verbinden</a></section>`;
  dateiBinden();
}

const SEITEN = {kuehe, einteilung: einteilungsseite, mlp: mlpSeite, durchschnitt, selektion: selektionsseite, kuh, paar, bullen, bulle, kanne, plan: planseite, gesext: gesextseite, bestellen, mehr, festgehalten, zuchtziel, grenzen, annahmen, merkmale, abgleich: abgleichSeite, daten};
addEventListener("unhandledrejection", e => { console.error(e.reason); melde(e.reason?.message || "Unerwarteter Fehler", 1) });
// über Nacht offen geblieben: Laktationstage und Alter auf den neuen Tag bringen
document.addEventListener("visibilitychange", () => { if (V) abgleichen(); if (!document.hidden && R && R.heute !== heute()) { neuRechnen(); vorrechnen(); if (!$("#blatt").open) nochmal() } });
addEventListener("online", () => abgleichen());
setInterval(() => { if (V && !document.hidden) abgleichen() }, 60000);
$("#blatt").addEventListener("close", () => setTimeout(() => { if (wartet && !$("#blatt").open && !FORMULARE.includes(ort()[0])) nochmal() }, 50));
// Neue Fassung: beim Zurückkehren in die App nachsehen und sofort wechseln, sobald keine Eingabe offen ist
let neueFassung = false;
async function wechseln() {
  const el = document.activeElement;
  if (!neueFassung || $("#blatt").open || FORMULARE.includes(ort()[0]) || el && /INPUT|SELECT|TEXTAREA/.test(el.tagName)) return;
  await kette; if (laeuft) await laeuft;
  try { sessionStorage.setItem("neu", "1") } catch {}
  location.reload();
}
if ("serviceWorker" in navigator) {
  const alt = navigator.serviceWorker.controller;
  const reg = navigator.serviceWorker.register("sw.js").catch(x => console.warn("Offline-Betrieb nicht verfügbar", x));
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (alt) { neueFassung = true; wechseln() } });
  document.addEventListener("visibilitychange", async () => { if (document.hidden) return; if (neueFassung) return wechseln(); (await reg)?.update().catch(() => {}) });
  addEventListener("hashchange", wechseln);
}
try { D = await dat.laden(); V = await dat.verbindung() ?? null } catch (x) { app.innerHTML = hinweis("Der Speicher dieses Geräts ist nicht erreichbar. Ist in Safari der private Modus an? " + h(x?.message)); throw x }
if (D) { neuRechnen(); vorrechnen() }
zeigen();
abgleichen();
try { if (sessionStorage.getItem("neu")) { sessionStorage.removeItem("neu"); melde("Neue Fassung geladen") } } catch {}
