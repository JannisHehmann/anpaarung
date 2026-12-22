// Oberfläche der iPhone-App: Seiten, Navigation und Eingaben. Gerechnet wird in kern.js und planung.js, gespeichert in daten.js.
import {$, $$, h, zahl, euro, tag, alsZahl, mwert, icon, mk, ampel, punkt, sicher, hinweis, fakt, seg, chips, melde, tun, blatt, zu, frage, weitergeben, diagramm} from "./teile.js";
import {Rechner, pruefen, standard, heuteText, tage, rund} from "./kern.js";
import * as pl from "./planung.js";
import * as dat from "./daten.js";
import {MERKMALE, DEFEKTE, NUMERISCH, BEREICHE, STANDARD} from "./katalog.js";

let D = null, A = null, R = null, C = {};      // Datenbestand, Arbeitsfassung, Rechner, gemerkte Ergebnisse
const app = $("#app"), S = {kuehe: {q: "", f: "alle", s: "nr"}, bullen: {q: "", f: "lieferbar"}, plan: {q: ""}, ansicht: "exterieur"}, stelle = {};
const sorten = {konventionell: "konv.", gesext: "gesext"};

// ----- Rechnen -----
function neuRechnen() { A = dat.aufbau(D); R = null; C = {} }
const rechner = () => R ??= new Rechner(A.tiere, A.einst);
const merk = (n, fn) => C[n] ??= fn();
const selektion = () => merk("sel", () => pl.selektion(rechner()));
const selVon = k => merk("selk", () => new Map(selektion().map(x => [x.kennung, x]))).get(k);
const gesext = () => merk("ges", () => pl.gesext(rechner(), A.ereignisse, A.bestand));
const plan = () => merk("plan", () => pl.herdenplan(rechner(), A.ereignisse, new Set(gesext().tiere.filter(x => x.gewaehlt).map(x => x.kennung)), A.bestand));
let vorlauf = 0;
/** Ranglisten in kleinen Häppchen vorausrechnen, damit Plan und Kuhseiten sofort da sind */
function vorrechnen() {
  const nr = ++vorlauf; let i = 0;
  const weiter = () => {
    if (nr !== vorlauf || !D) return;
    const r = rechner(), t0 = performance.now();
    while (i < r.aktive.length && performance.now() - t0 < 25) r.rangliste(r.aktive[i++]);
    if (i < r.aktive.length) setTimeout(weiter, 15);
  };
  setTimeout(weiter, 400);
}
/** Eigene Eingaben ändern: erst auf dem Gerät speichern, dann gilt die Änderung. `ganz`: Zuchtwerte oder Regeln betroffen */
let kette = Promise.resolve();
function aendern(fn, ganz) {
  const lauf = kette.then(async () => {
    const e = structuredClone(D.eigenes);
    fn(e);
    e.geaendert = new Date().toISOString();
    await dat.eigenesSpeichern(e);
    D = {herde: D.herde, eigenes: e};
    if (ganz) { neuRechnen(); vorrechnen() } else { A = {...dat.aufbau(D)}; if (R) R.tiere = A.tiere; C = {sel: C.sel, selk: C.selk} }
    leiste();
  });
  kette = lauf.catch(() => {});
  return lauf;
}

// ----- Namen und Kennzeichen -----
const nr = t => t.stallnr || "–";
const kuhname = t => t.name || t.kennung;
const kuhtitel = t => [t.stallnr, t.name].filter(Boolean).join(" ") || t.kennung;
const bname = b => b.name || b.kennung;
const lak = t => t.laktation ? t.laktation + ". Laktation" : "Rind";
const liefert = k => (A.angebote.get(k) || []).filter(x => x.status !== "nicht lieferbar");
const station = b => liefert(b.kennung).map(x => x.anbieter).join(", ") || b.anbieter || "Anbieter unbekannt";
const vorratText = k => ["konventionell", "gesext"].map(s => [pl.portionen(A.bestand, k, s), sorten[s]]).filter(x => x[0]).map(x => x.join(" ")).join(", ");
const vorratMarke = k => { const t = vorratText(k); return t ? mk("gut", "kanne", "Vorhanden: " + t) : mk("mittel", "korb", "Nicht vorhanden") };
const sexMarke = b => b.gesext ? mk("tk", "sex", "gesext lieferbar") : "";
const heute = heuteText;

// ----- Navigation -----
const LEISTE = [["kuehe", "Kühe", "kuh"], ["plan", "Plan", "paar"], ["bullen", "Bullen", "bulle"], ["kanne", "Kanne", "kanne"], ["mehr", "Mehr", "mehr"]];
const GRUPPE = {"": "kuehe", kuehe: "kuehe", selektion: "kuehe", kuh: "kuehe", paar: "kuehe", plan: "plan", gesext: "plan", bestellen: "plan", bullen: "bullen", bulle: "bullen", kanne: "kanne"};
const sicherungFaellig = () => D && D.eigenes.geaendert && (!D.eigenes.sicherung || D.eigenes.geaendert > D.eigenes.sicherung && tage(D.eigenes.sicherung, heute()) >= 14);
function leiste() {
  const an = GRUPPE[ort()[0]] || "mehr", l = $("#leiste");
  l.hidden = !D;
  l.innerHTML = LEISTE.map(([k, n, i]) => `<a href="#/${k}" ${k === an ? 'aria-current="page"' : ""}>${icon(i)}${n}${k === "mehr" && sicherungFaellig() ? '<span class="punkt" role="img" aria-label="Sicherung empfohlen"></span>' : ""}</a>`).join("");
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
  if (!D) return start();
  if (!neu) {
    const st = history.state?.t;
    if (st == null) history.replaceState({t: ++tiefe}, ""); else tiefe = st;
  }
  leiste();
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
const kuhzeile = (t, rechts, unten = "") => `<a href="#/kuh/${t.kennung}"><span class="nr">${h(nr(t))}</span><span class="mi"><b>${h(kuhname(t))}</b><small>${unten || `${t.name ? h(t.kennung) + " · " : ""}${lak(t)}${t.betrieb ? " · Betrieb " + h(t.betrieb) : ""}`}</small></span><span class="re">${rechts}</span></a>`;
function kuehe() {
  kopf("Kühe");
  const z = S.kuehe, gs = new Map(gesext().tiere.map(x => [x.kennung, x]));
  const F = {alle: () => 1, melk: t => t.laktation, jung: t => !t.laktation, gesext: t => gs.get(t.kennung)?.gewaehlt, rot: t => selVon(t.kennung)?.ampel === "rot"};
  suchliste(z, "Stallnummer, Name, Ohrmarke", [["alle", "Alle"], ["melk", "Kühe"], ["jung", "Jungvieh"], ["gesext", "Gesext"], ["rot", "Schwach"]], seg([["kuehe", "Suchen"], ["selektion", "Selektion"]], "kuehe"), () => {
    const l = rechner().aktive.filter(F[z.f]).map(t => [trifft(t, z.q), t]).filter(x => x[0]), ix = t => selVon(t.kennung)?.index ?? -999;
    l.sort((a, b) => b[0] - a[0] || (z.s === "ix" ? ix(b[1]) - ix(a[1]) : 0) || nachNr(a[1], b[1]));
    return `<div class="reihe zw fein leise" style="margin:.2rem .2rem .5rem"><span>${l.length} Tiere</span><button class="zweit" style="min-height:44px;padding:.2rem .8rem" data-s="${z.s === "ix" ? "nr" : "ix"}">Sortiert nach ${z.s === "ix" ? "Index" : "Stallnummer"}</button></div>
      ${l.length ? `<div class="liste">${l.map(([, t]) => { const x = selVon(t.kennung); return kuhzeile(t, `<span class="reihe" style="gap:.45rem;flex-wrap:nowrap">${gs.get(t.kennung)?.gewaehlt ? `<span class="mk tk">♀</span>` : ""}<span class="wert">${zahl(x?.index, 1, 1)}</span>${punkt(x?.ampel || "grau")}</span>`) }).join("")}</div>` : '<p class="laedt">Kein Tier gefunden.</p>'}`;
  });
}
function selektionsseite() {
  kopf("Selektion");
  const z = S.sel ??= {f: "rot"}, l = selektion(), n = a => l.filter(x => x.ampel === a).length, e = A.einst.selektion;
  app.innerHTML = `${seg([["kuehe", "Suchen"], ["selektion", "Selektion"]], "selektion")}${chips([["rot", `Schwach ${n("rot")}`], ["gelb", `Beobachten ${n("gelb")}`], ["gruen", `Zucht ${n("gruen")}`], ["grau", `Offen ${n("grau")}`]], z.f)}<div id="li" style="margin-top:.6rem"></div>`;
  const TEXT = {rot: `Die schwächsten ${zahl(e.anteil)} % nach deinem Zuchtziel. Entscheidungshilfe, keine Aussonderung.`, gelb: "Einzelne deutliche Schwächen oder knapp über der Schwelle.", gruen: "Gut für die eigene Nachzucht.", grau: "Zu wenige Zuchtwerte oder andere Rasse. Das heißt nicht schlecht."};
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
/** Bulle auf einen Blick; Antippen öffnet die Auswertung mit „Anpaarung festhalten“ */
function bullenkarte(t, a, i) {
  const b = A.tiere.get(a.bulle), v = a.vorteile.slice(0, 3).map(x => h(x.name)).join(", "), n = nachteile(a)[0];
  return `<a class="karte bk ${vorratText(a.bulle) ? "da" : ""}" data-b="${h(a.bulle)}" href="#/paar/${t.kennung}/${a.bulle}"><span class="top"><span class="rang">${i + 1}</span><span class="na"><b>${h(a.name)}</b><small class="leise">${h(station(b))}</small></span><span class="pkt">${zahl(a.punkte, 1, 1)}</span>${icon("pfeil")}</span>
    <span class="marken">${vorratMarke(a.bulle)}${b.gesext ? mk("tk", "sex", "gesext") : ""}<small class="leise">Sicherheit ${a.sicherheit.stufe}</small></span><ul class="pm">${v ? `<li>${icon("plus").replace('class="ic"', 'class="ic p"')}<span>${v}</span></li>` : ""}${n ? minusZeile(n) : ""}</ul></a>`;
}
const wahlGesext = k => A.einst.gesext.bevorzugt.includes(k) ? "bevorzugt" : A.einst.gesext.gesperrt.includes(k) ? "gesperrt" : "";
function kuh(k) {
  const t = A.tiere.get(k);
  if (!t || t.art !== "kuh") { kopf("Nicht gefunden", "kuehe"); app.innerHTML = hinweis("Dieses Tier ist nicht im Bestand."); return }
  kopf(kuhtitel(t), "kuehe", t.abgang ? "" : `<button id="be" aria-label="Kuh bearbeiten">${icon("stift")}</button>`);
  const r = rechner(), e = r.empfehlen(t), s = selVon(k), z = pl.zustand(r, t, A.ereignisse.get(k)), l = t.leistung;
  const kopfz = [t.laktation ? z.tage != null && `${z.tage} Laktationstage` : z.alter != null && z.alter + " Monate alt", z.belegt ? `besamt ${tag(z.belegt)}${z.besamungen > 1 ? ` (${z.besamungen}.)` : ""}` : "nicht besamt"].filter(Boolean).join(" · ");
  const urteil = s && s.ampel !== "grau" && s.index != null ? `${{gruen: "Zucht", gelb: "Beobachten", rot: "Schwach"}[s.ampel]} ${zahl(s.index, 1, 1)}` : "";
  app.innerHTML = `<section class="karte steck"><div class="reihe zw"><span class="gr">${h(kuhname(t))}</span>${s ? ampel(s.ampel, urteil) : ""}</div><div class="fein leise">${h([t.name && t.kennung, lak(t), t.rasse].filter(Boolean).join(" · "))}</div><div class="fein">${h(kopfz)}</div>
    ${e.schwaechen.length ? `<div class="fein"><b>Schwächen:</b> ${h(e.schwaechen.join(", "))}</div>` : ""}${e.abdeckung_kuh < 50 ? `<div class="fein rot">${e.abdeckung_kuh ? `Nur ${e.abdeckung_kuh} % der` : "Keine"} Zuchtwerte bekannt, Vorschlag unsicher</div>` : ""}${t.abgang ? hinweis("Abgegangen am " + tag(t.abgang)) : ""}${e.zu_jung ? '<div class="fein">Noch zu jung für die Besamung, Vorschläge gelten für später.</div>' : ""}</section>
    <h2 style="margin:.7rem .2rem .45rem">Die drei besten Bullen</h2>${e.top.map((a, i) => bullenkarte(t, a, i)).join("") || `<section class="karte">${h(e.grund || "Alle Bullen sind durch deine Grenzen ausgeschlossen.")}</section>`}
    <section class="karte"><button class="zweit breit" id="an">${icon("suche")}Anderen Bullen prüfen</button>${e.weitere.length ? `<details><summary>Nächstbeste Bullen</summary><div class="liste">${e.weitere.map((a, i) => `<a href="#/paar/${k}/${a.bulle}"><span class="nr">${i + 4}</span><span class="mi"><b>${h(a.name)}</b><small>${vorratText(a.bulle) ? "Vorhanden: " + vorratText(a.bulle) : "Bestellen"}</small></span><span class="wert">${zahl(a.punkte, 1, 1)}</span></a>`).join("")}</div></details>` : ""}
    ${e.ausgeschlossen.length ? `<details><summary>${e.ausgeschlossen.length} ausgeschlossene Bullen</summary><ul>${e.ausgeschlossen.slice(0, 40).map(a => `<li class="fein" style="padding:.3rem 0"><b>${h(a.name)}</b> <span class="leise">${h(a.gruende.join("; "))}</span></li>`).join("")}</ul>${e.ausgeschlossen.length > 40 ? '<p class="fein leise">Gezeigt sind die 40 besten davon.</p>' : ""}</details>` : ""}</section>
    <section class="karte gsr" id="gs"><h2>Gesextes Sperma</h2><p class="leise">Wird berechnet …</p></section>
    <section class="karte"><h2>Mehr zum Tier</h2><dl>${fakt("Index (Herde = 100)", zahl(s?.index, 1, 1))}${fakt("Daten vollständig", e.abdeckung_kuh + " %")}${fakt("Geboren", tag(t.geburt))}${fakt("Letzte Kalbung", tag(t.kalbung))}${fakt("Vater", h(t.vater || "unbekannt"))}${fakt("Muttervater", h(t.muttervater || "unbekannt"))}${fakt("Mutter", h(t.mutter || "unbekannt"))}${fakt("Eigene Inzucht", zahl(100 * r.baum.verwandt(...r.baum.von(k)), 1) + " %")}${l ? fakt("Leistung", `${zahl(l.m_kg, 0)} kg, ${zahl(l.f_proz, 2)} % F, ${zahl(l.e_proz, 2)} % E`) : ""}${fakt("Zuchtwerte", h((t.zw || "keine").replace("VIT, ", "")) + (t.st ? ", " + tag(t.st) : ""))}</dl>${t.notiz ? `<p class="fein leise">${h(t.notiz)}</p>` : ""}
    ${wertliste(t)}${ereignisliste(k)}${defektliste(r, t)}</section>`;
  if ($("#be")) $("#be").onclick = () => kuhBearbeiten(t);
  $("#an").onclick = () => bulleWaehlen("Anderen Bullen prüfen", b => location.hash = `#/paar/${k}/${b.kennung}`);
  const n = seitennr;
  setTimeout(() => { if (n === seitennr) gesextKarte(t) }, 20);
}
function gesextKarte(t) {
  const r = rechner(), x = pl.gesext(r, A.ereignisse, A.bestand, t.kennung).tiere.find(y => y.kennung === t.kennung);
  if (!x) return $("#gs").remove();
  const F = {ja: ["gut", "gut", "Ja, jetzt gesext"], vorgemerkt: ["blau", "info", "Vorgemerkt für gesext"], nein: ["", "minus", "Nein, konventionell"], offen: ["", "info", "Keine Aussage möglich"]}[x.ergebnis];
  $("#gs").innerHTML = `<h2>Gesextes Sperma</h2>${mk(...F)}<p>${h(x.begruendung)}</p>${x.bulle ? `<p>Bester Bulle mit gesextem Sperma: <a href="#/paar/${t.kennung}/${x.bulle.kennung}"><b>${h(x.bulle.name)}</b></a>, Rang ${x.bulle.rang}. ${x.bulle.portionen ? mk("gut", "kanne", x.bulle.portionen + " vorhanden") : mk("mittel", "korb", "Bestellen")}</p><div class="kz"><div><b>${euro(x.euro.gesext)}</b><span>gesext</span></div><div><b>${euro(x.euro.konventionell)}</b><span>konventionell</span></div><div><b>${euro(x.euro.fleisch)}</b><span>Fleischrind</span></div></div><p class="fein leise">Erwarteter Wert einer Besamung nach deinen Preisen und Annahmen.</p>` : ""}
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
    const o = D.herde.tiere.find(x => x.kennung === t.kennung), neu = {};
    for (const i of $$("input", d)) {
      let w = i.value.trim() || null;
      if (i.name === "laktation" && w !== null) { w = alsZahl(w); if (!Number.isInteger(w) || w < 0 || w > 20) throw new Error("Die Laktation muss eine ganze Zahl ab 0 sein") }
      if (i.type === "date" && w && w > heute()) throw new Error("Das Datum liegt in der Zukunft");
      if (w !== (o[i.name] ?? null)) neu[i.name] = w;
    }
    await aendern(e => { if (Object.keys(neu).length) e.tier[t.kennung] = neu; else delete e.tier[t.kennung] }, 1);
    zu(); melde("Gespeichert"); nochmal();
  });
}

// ----- Einzelne Anpaarung -----
function paar(k, bk) {
  const t = A.tiere.get(k), b = A.tiere.get(bk);
  if (!t || !b) { kopf("Nicht gefunden", "kuehe"); app.innerHTML = hinweis("Tier nicht gefunden."); return }
  kopf(`${kuhtitel(t)} × ${bname(b)}`, "kuh/" + k);
  const r = rechner(), a = r.anpaarung(t, b), fremd = r.gruppe(t) !== r.gruppe(b), rang = r.rangliste(t).filter(x => !x[2].length).findIndex(x => x[1].kennung === bk) + 1, g = r.genetik(t, b);
  app.innerHTML = `${a.ausschluss.length || fremd ? hinweis("<b>Nicht empfohlen.</b> " + h(fremd ? `Andere Rasse (${t.rasse || "Holstein"}): Die Zuchtwerte sind nicht vergleichbar.` : a.ausschluss.join("; "))) : ""}
    <section class="karte steck"><div class="reihe zw"><div><a href="#/bulle/${bk}" class="gr" style="font-size:1.45rem">${h(bname(b))}</a><div class="leise fein">${b.hbnr ? "HB " + h(b.hbnr) + " · " : ""}${h(station(b))}${rang ? ` · Rang ${rang}` : ""}</div></div>${fremd ? "" : `<span class="pkt">${zahl(a.punkte, 1, 1)}</span>`}</div><div class="marken">${vorratMarke(bk)}${sexMarke(b)}${sicher(a.sicherheit.stufe)}</div>${fremd ? "" : `<p>${h(a.kurz)}.</p>`}<p class="fein leise">100 = Durchschnitt deiner Herde, 12 Punkte = übliche Streuung zwischen deinen Tieren.</p></section>
    ${fremd ? "" : `<section class="karte"><h2>Erwartete Nachkommen</h2><div class="seg">${[["exterieur", "Exterieur"], ["leistung", "Leistung"], ["gesundheit", "Gesundheit"]].map(([x, n]) => `<button type="button" data-an="${x}" aria-pressed="${x === S.ansicht}">${n}</button>`).join("")}</div>
    <div class="dl"><span><i class="f-kuh"></i>${h(kuhname(t))}</span><span><i class="f-bulle"></i>${h(bname(b))}</span><span><i class="f-kalb"></i>Nachkommen</span></div><div id="dg"></div><p class="fein leise">Durchschnitt vieler Kälber, keine Zusage für ein einzelnes. Etwa zwei Drittel liegen im hellgrünen Band. Grüne Fläche: Zielbereich. ≈ und offener Kreis: aus der Abstammung geschätzt. ${Object.values(g).some(x => x.some(y => y[1].some(z => z.versetzt))) ? "Zuchtwerte der Kuh stammen von einer älteren Basis, der Vergleich ist nur ungefähr." : ""}</p></section>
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
  const d = blatt("Anpaarung festhalten", `<p><b>${h(kuhtitel(t))}</b> mit <b>${h(bname(b))}</b></p><div class="seg">${["konventionell", "gesext"].map(x => `<button type="button" data-so="${x}">${x}</button>`).join("")}</div><label class="f">Datum der Besamung<input type="date" id="fd" value="${heute()}" max="${heute()}"></label><div class="zeile" id="fz"><label for="fa"></label><input type="checkbox" id="fa"></div><button class="breit" id="fj" style="margin-top:.8rem">Speichern</button>`);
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
        x.anpaarungen.push({id: 1 + Math.max(0, ...x.anpaarungen.map(y => y.id)), kuh: t.kennung, bulle: k, datum, sperma: s, notiz: null});
      });
    } finally { e.target.disabled = false }
    zu(); melde(ab ? `Festgehalten, noch ${da(s)} Portionen ${s} da` : "Festgehalten"); nochmal();
  });
}
function bulleWaehlen(titel, fn) {
  const d = blatt(titel, `<div class="such" style="position:static;margin:0;padding:0;background:none">${suchfeld("", "Name oder HB-Nummer")}</div><div class="liste" id="bl" style="margin-top:.7rem"></div>`), r = rechner(), nutz = new Set(r.bullen);
  const l = r.alleBullen.map(b => ({b, da: vorratText(b.kennung), ix: nutz.has(b) ? 1 : 0, w: r.index(b.w)}));
  const mal = () => {
    const q = $("#q", d).value, x = l.map(y => [trifft(y.b, q), y]).filter(y => y[0]).sort((a, b) => b[0] - a[0] || !!b[1].da - !!a[1].da || b[1].ix - a[1].ix || b[1].w - a[1].w).slice(0, 25);
    $("#bl").innerHTML = x.map(([, {b, da, w}]) => `<button type="button" data-w="${h(b.kennung)}"><span class="mi"><b>${h(bname(b))}</b><small>${b.hbnr ? "HB " + h(b.hbnr) + " · " : ""}${h(station(b))}${da ? " · Vorhanden: " + da : ""}</small></span><span class="wert">${zahl(w, 1, 1)}</span></button>`).join("") || '<p class="laedt">Kein Bulle gefunden.</p>';
    $$("[data-w]", d).forEach(y => y.onclick = () => { zu(); fn(A.tiere.get(y.dataset.w)) });
  };
  $("#q", d).oninput = mal; mal();
}

// ----- Bullen -----
function bullen() {
  kopf("Bullen");
  const z = S.bullen, r = rechner(), nutz = new Set(r.bullen), l = merk("bix", () => r.alleBullen.map(b => [r.index(b.w), b]).sort((a, b) => b[0] - a[0]));
  const F = {lieferbar: b => nutz.has(b), da: b => vorratText(b.kennung), gesext: b => nutz.has(b) && pl.hatGesext(b, A.bestand), alle: () => 1};
  suchliste(z, "Name oder HB-Nummer", [["lieferbar", "Einsetzbar"], ["da", "In der Kanne"], ["gesext", "Gesext"], ["alle", "Alle"]], "", () => {
    const x = l.filter(y => F[z.f](y[1])).map(y => [trifft(y[1], z.q) || (z.q.length > 2 && station(y[1]).toLowerCase().includes(z.q.toLowerCase()) ? 1 : 0), ...y]).filter(y => y[0]);
    if (z.q) x.sort((a, b) => b[0] - a[0] || b[1] - a[1]);
    return `<p class="fein leise" style="margin:.2rem .2rem .5rem">${x.length} Bullen, sortiert nach deinem Zuchtziel${x.length > 150 ? ". Gezeigt sind die ersten 150, nutze die Suche." : ""}</p>${x.length ? `<div class="liste">${x.slice(0, 150).map(([, ix, b]) => { const da = vorratText(b.kennung); return `<a href="#/bulle/${b.kennung}"><span class="mi"><b>${h(bname(b))}</b><small>${b.hbnr ? "HB " + h(b.hbnr) + " · " : ""}${h(station(b))}</small>${da ? mk("gut", "kanne", da) : ""}${r.fest.get(b.kennung).length ? " " + mk("schwach", "", "ausgeschlossen") : ""}${b.verfuegbar ? "" : " " + mk("", "", "abgewählt")}</span><span class="re"><span class="wert">${zahl(ix, 1, 1)}</span><small class="leise">RZ€ ${zahl(b.w.RZEURO, 0)}</small></span></a>` }).join("")}</div>` : '<p class="laedt">Kein Bulle gefunden.</p>'}`;
  });
}
function bulle(k) {
  const b = A.tiere.get(k);
  if (!b || b.art !== "bulle") { kopf("Nicht gefunden", "bullen"); app.innerHTML = hinweis("Dieser Bulle ist nicht gespeichert."); return }
  kopf(bname(b), "bullen");
  const r = rechner(), aus = r.fest.get(k), an = A.angebote.get(k) || [], W = ["RZG", "RZEURO", "RZM", "RZN", "RZS", "RZR", "RZE", "RZD", "FKG", "EKG"].filter(m => m in b.w);
  app.innerHTML = `<section class="karte steck"><div class="reihe zw"><span class="gr">${h(bname(b))}</span><span class="pkt" style="color:var(--navy)">${zahl(r.index(b.w), 1, 1)}</span></div><div class="leise">${h([b.hbnr && "HB " + b.hbnr, k, b.rasse].filter(Boolean).join(" · "))}</div><div class="marken">${vorratMarke(k)}${sexMarke(b)}${b.status === "lieferbar" || !b.status ? mk("gut", "gut", "lieferbar") : mk("mittel", "info", b.status === "aktiv" ? "aktiv, Lieferung nicht bestätigt" : b.status === "unbekannt" ? "Lieferbarkeit unbekannt" : b.status)}</div>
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
    ${l.map(x => `<section class="karte" data-id="${x.id}"><div class="reihe zw" style="flex-wrap:nowrap"><button class="zweit" data-ed style="border:0;padding:0;text-align:left;justify-content:flex-start;flex:1;min-width:0"><span><b style="font-size:1.15rem">${h(bname(A.tiere.get(x.bulle)))}</b><br>${mk(x.sperma === "gesext" ? "tk" : "", x.sperma === "gesext" ? "sex" : "", x.sperma)}${x.charge || x.preis != null ? `<br><small class="leise">${h([x.charge && "Charge " + x.charge, x.preis != null && zahl(x.preis, 2, 2) + " €"].filter(Boolean).join(" · "))}</small>` : ""}</span></button><span class="zaehl"><button class="zweit" data-d="-1" aria-label="Eine Portion weniger" ${x.portionen ? "" : "disabled"}>${icon("minus")}</button><b>${x.portionen}</b><button class="zweit" data-d="1" aria-label="Eine Portion mehr">${icon("plus")}</button></span></div></section>`).join("")}`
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
      else e.bestand.push({id: 1 + Math.max(0, ...e.bestand.map(y => y.id)), bulle: x.bulle, sperma: s, portionen: n, charge: c, preis: p, notiz: null});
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
  const oben = `${PLAN("plan")}<section class="karte"><div class="kz"><div><b>${mit.length}</b><span>Tiere</span></div><div><b>${Object.keys(n).length}</b><span>Bullen</span></div><div><b>${zahl(verlust, 1, 1)}</b><span>Punkte Abstand zum besten</span></div></div><details><summary>Verteilung der Bullen</summary><p class="fein leise">Damit nicht alle Kälber denselben Vater haben, bekommt jeder Bulle höchstens ${p.grenze} Tiere (${zahl(A.einst.regeln.bulle_max_anteil)} %).</p><table class="tab">${Object.entries(n).sort((a, b) => b[1] - a[1]).map(([k, x]) => `<tr><td><a href="#/bulle/${k}">${h(bname(A.tiere.get(k)))}</a><td class="zahl"><b>${x}</b></tr>`).join("")}</table></details></section>`;
  suchliste(z, "Kuh oder Bulle suchen", null, oben, () => {
    const x = l.map(y => [Math.max(trifft(y.kuh, z.q), z.q && y.bulle && trifft(y.bulle, z.q) ? 1 : 0), y]).filter(y => y[0]).sort((a, b) => b[0] - a[0]);
    return x.length ? `<div class="liste">${x.map(([, y]) => y.bulle ? `<a href="#/paar/${y.kuh.kennung}/${y.bulle.kennung}"><span class="nr">${h(nr(y.kuh))}</span><span class="mi"><b>${h(bname(y.bulle))}</b><small>${h(kuhname(y.kuh))}${y.zustand.belegt ? " · belegt " + tag(y.zustand.belegt) : ""}</small>${y.sperma === "gesext" ? mk("tk", "sex", "gesext") + " " : ""}${pl.portionen(A.bestand, y.bulle.kennung, y.sperma) ? mk("gut", "kanne", "vorhanden") : mk("mittel", "korb", "bestellen")}${y.ueber ? " " + mk("schwach", "", "großer Abstand") : ""}</span><span class="re"><span class="wert">${zahl(y.punkte, 1, 1)}</span><small class="leise">Rang ${y.rang}</small></span></a>` : kuhzeile(y.kuh, "", "Kein passender Bulle frei")).join("")}</div>` : '<p class="laedt">Nichts gefunden.</p>';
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
  app.innerHTML = `${PLAN("gesext")}<section class="karte"><div class="kz"><div><b>${g.anzahl.ja}</b><span>jetzt gesext</span></div><div><b>${g.anzahl.vorgemerkt}</b><span>vorgemerkt</span></div><div><b>${g.ziel}</b><span>Ziel (${zahl(A.einst.gesext.anteil)} %)</span></div></div><p class="fein">Für ${rem.kuehe} Kühe brauchst du etwa <b>${rem.bedarf} Kuhkälber</b> im Jahr, mit diesem Anteil entstehen rund <b>${rem.weiblich}</b>. Bis zu ${rem.fleisch} Kalbungen könnten Fleischrindkälber sein.</p><a class="knopf zweit breit" href="#/annahmen">Anteil und Regeln ändern</a></section>${chips([["ja", "Jetzt"], ["vorgemerkt", "Vorgemerkt"], ["nein", "Konventionell"], ["offen", "Offen"]], z.f)}<div id="li" style="margin-top:.6rem"></div>`;
  const mal = () => { const l = g.tiere.filter(x => x.ergebnis === z.f); $("#li").innerHTML = l.length ? `<div class="liste">${l.map(x => kuhzeile(A.tiere.get(x.kennung), `<span class="wert">${zahl(x.index, 1, 1)}</span>`, (x.bulle ? `<b style="color:var(--tx)">${h(x.bulle.name)}</b> ${x.bulle.portionen ? "vorhanden" : "bestellen"} · ` : "") + h(z.f === "vorgemerkt" ? x.warten.join("; ") : x.begruendung))).join("")}</div>` : '<p class="laedt">Keine Tiere.</p>' };
  $$("[data-chip]").forEach(b => b.onclick = () => { z.f = b.dataset.chip; $$("[data-chip]").forEach(x => x.setAttribute("aria-pressed", x === b)); mal() });
  mal();
}
function bestellen() {
  kopf("Bestellen");
  const v = pl.vorrat(rechner(), plan().zeilen, A.bestand), z = (l, t) => l.length ? `<section class="karte"><h2>${t}</h2><table class="tab"><tr><th>Bulle<th class="zahl">Bedarf<th class="zahl">da<th class="zahl">fehlt</tr>${l.map(x => `<tr><td><a href="#/bulle/${h(x.bulle)}"><b>${h(x.name)}</b></a> ${x.sperma === "gesext" ? mk("tk", "sex", "gesext") : ""}<br><small class="leise">${h(A.tiere.has(x.bulle) ? station(A.tiere.get(x.bulle)) : "")}</small><td class="zahl">${x.bedarf}<td class="zahl">${x.vorrat}<td class="zahl"><b class="${x.fehlt ? "rot" : ""}">${x.fehlt}</b></tr>`).join("")}</table></section>` : "";
  app.innerHTML = `${PLAN("bestellen")}<section class="karte"><div class="kz" style="grid-template-columns:1fr 1fr"><div><b style="color:var(--gut)">${v.gedeckt}</b><span>Tiere aus der Kanne gedeckt</span></div><div><b style="color:var(--mittel-t)">${v.bestellen}</b><span>Portionen fehlen</span></div></div><p class="fein leise">Gerechnet mit einer Portion je Tier im Herdenplan, ohne Umrinder.</p></section>${z(v.zeilen.filter(x => x.fehlt), "Müsste bestellt werden")}${z(v.zeilen.filter(x => !x.fehlt), "Reicht aus")}`;
}

// ----- Mehr -----
function mehr() {
  kopf("Mehr");
  const r = rechner(), s = selektion(), ix = s.filter(x => !x.fehlt).map(x => x.index), zeile = (ziel, n, t) => `<a href="#/${ziel}"><span class="mi"><b>${n}</b><small>${t}</small></span>${icon("pfeil")}</a>`, juengst = art => D.herde.tiere.filter(t => t.art === art && t.st && !t.abgang).reduce((a, t) => t.st > a ? t.st : a, "");
  app.innerHTML = `${sicherungFaellig() ? hinweis(D.eigenes.sicherung ? `Letzte Sicherung am ${tag(D.eigenes.sicherung)}. Seitdem hast du etwas geändert.` : "Deine Eingaben sind noch nicht gesichert.") : ""}
    <section class="karte"><h2>Deine Herde</h2><div class="kz"><div><b>${r.aktive.filter(t => t.laktation).length}</b><span>Kühe</span></div><div><b>${r.aktive.filter(t => !t.laktation).length}</b><span>Jungtiere</span></div><div><b>${r.bullen.length}</b><span>einsetzbare Bullen</span></div></div><p class="fein leise">Zuchtwerte: Kühe bis ${tag(juengst("kuh"))}, Bullen bis ${tag(juengst("bulle"))}. ${s.length - ix.length} Tiere ohne ausreichende Zuchtwerte oder anderer Rasse.</p></section>
    <div class="liste">${zeile("daten", "Daten sichern und einlesen", "Sicherung, neuer Stand vom PC")}${zeile("festgehalten", "Festgehaltene Anpaarungen", D.eigenes.anpaarungen.length === 1 ? "1 Eintrag" : D.eigenes.anpaarungen.length + " Einträge")}</div>
    <div class="liste">${zeile("zuchtziel", "Zuchtziel", h(r.variante.name))}${zeile("grenzen", "Grenzen und Regeln", Object.keys(A.einst.grenzen).length ? Object.keys(A.einst.grenzen).length + " harte Grenzen gesetzt" : "Keine harte Grenze gesetzt")}${zeile("annahmen", "Selektion, gesext, Preise", `Schwächste ${zahl(A.einst.selektion.anteil)} %, gesext ${zahl(A.einst.gesext.anteil)} %`)}</div>
    <p class="fein leise" style="text-align:center">Alle Daten liegen nur auf diesem Gerät.<br>Änderungen am PC erscheinen hier erst nach dem Einlesen.</p>`;
}
function festgehalten() {
  kopf("Festgehalten", "mehr");
  const l = [...D.eigenes.anpaarungen].sort((a, b) => a.datum < b.datum ? 1 : a.datum > b.datum ? -1 : b.id - a.id);
  app.innerHTML = l.length ? `<div class="liste">${l.map(x => { const t = A.tiere.get(x.kuh), b = A.tiere.get(x.bulle); return `<button data-l="${x.id}"><span class="nr">${h(t ? nr(t) : "–")}</span><span class="mi"><b>${h(b ? bname(b) : x.bulle)}</b><small>${h(t ? kuhname(t) : x.kuh)} · ${tag(x.datum)}${x.sperma ? " · " + x.sperma : ""}</small></span>${icon("pfeil")}</button>` }).join("")}</div>` : '<p class="laedt">Noch nichts festgehalten.</p>';
  $$("[data-l]").forEach(b => b.onclick = tun(async () => {
    const x = D.eigenes.anpaarungen.find(y => y.id === +b.dataset.l);
    if (!await frage("Eintrag löschen?", `Anpaarung vom ${tag(x.datum)}. Eine abgezogene Portion wird nicht zurückgebucht, das machst du in der Kanne.`, "Löschen", "weg")) return;
    await aendern(e => { e.anpaarungen = e.anpaarungen.filter(y => y.id !== x.id) }); melde("Gelöscht"); nochmal();
  }));
}

const einstSpeichern = async e => { pruefen(e); await aendern(x => { x.einst = e }, 1) };
const feld = (pfad, name, w) => `<div class="zeile"><label for="${pfad}">${name}</label>${typeof w === "boolean" ? `<input type="checkbox" id="${pfad}" data-f="${pfad}" ${w ? "checked" : ""}>` : `<input id="${pfad}" data-f="${pfad}" inputmode="decimal" value="${w == null ? "" : String(w).replace(".", ",")}">`}</div>`;
/** Felder in eine Kopie der Einstellungen übertragen */
function ablesen() {
  const e = structuredClone(A.einst);
  for (const i of $$("[data-f]")) { const [t, k] = i.dataset.f.split("."); e[t][k] = i.type === "checkbox" ? +i.checked : i.type === "date" ? i.value : alsZahl(i.value) }
  return e;
}
const speicherleiste = '<div class="fest"><button id="sp">Speichern</button></div>';
function zuchtziel() {
  kopf("Zuchtziel", "mehr");
  const e = A.einst, v = e.varianten.find(x => x.id === e.variante), fest = STANDARD.varianten.some(x => x.id === v.id);
  app.innerHTML = `<section class="karte"><h2>Welches Zuchtziel gilt?</h2>${e.varianten.map(x => `<label class="wahl"><input type="radio" name="va" value="${h(x.id)}" ${x.id === v.id ? "checked" : ""}><span><b>${h(x.name)}</b><small class="leise">${h(x.text)}</small></span></label>`).join("")}</section>
    <form id="gf"><section class="karte"><h2>Gewichte in Prozent</h2><p class="fein leise">${fest ? "Änderst du etwas, entsteht daraus dein eigenes Zuchtziel. Die Vorgabe bleibt erhalten." : "Dein eigenes Zuchtziel."}</p>${BEREICHE.map((n, i) => `<h3 style="margin:1rem 0 .2rem">${h(n)}: <span data-su="${i}"></span> %</h3>${e.bloecke.filter(b => b.bereich === i).map(b => `<div class="zeile"><label for="g_${b.id}">${h(b.name)}</label><input id="g_${b.id}" data-g="${b.id}" data-i="${i}" inputmode="decimal" value="${String(v.gewichte[b.id]).replace(".", ",")}"></div>`).join("")}`).join("")}</section>
    ${fest ? "" : '<button type="button" class="weg breit" id="vl" style="margin-bottom:.9rem">Dieses Zuchtziel löschen</button>'}<div class="fest"><b>Summe <span id="ges"></span> %</b><button>Speichern</button></div></form>`;
  const w = () => Object.fromEntries($$("[data-g]").map(x => [x.dataset.g, alsZahl(x.value) ?? 0])), su = () => { const g = w(); let s = 0; for (const i of [0, 1, 2]) { const t = $$(`[data-i="${i}"]`).reduce((a, x) => a + g[x.dataset.g], 0); s += t; $(`[data-su="${i}"]`).textContent = zahl(t) } $("#ges").textContent = zahl(s); $("#ges").className = Math.abs(s - 100) < .011 ? "" : "rot" };
  $("#gf").oninput = su; su();
  $$("[name=va]").forEach(x => x.onchange = tun(async () => { await einstSpeichern({...structuredClone(A.einst), variante: x.value}); melde("Gilt ab jetzt für alle Vorschläge"); nochmal() }));
  $("#gf").onsubmit = tun(async () => {
    const n = structuredClone(A.einst), g = w();
    if (Object.keys(g).every(k => g[k] === v.gewichte[k])) return melde("Keine Änderung");
    if (!fest) n.varianten.find(x => x.id === v.id).gewichte = g;
    else { let i = 1; while (n.varianten.some(x => x.id === "eigene" + i)) i++; n.varianten.push({id: "eigene" + i, name: i > 1 ? `Eigenes Zuchtziel ${i}` : "Eigenes Zuchtziel", text: `Geändert auf Grundlage von „${v.name}“.`, gewichte: g}); n.variante = "eigene" + i }
    await einstSpeichern(n); melde("Zuchtziel gespeichert"); nochmal();
  });
  if (!fest) $("#vl").onclick = tun(async () => { if (!await frage("Zuchtziel löschen?", `„${h(v.name)}“ wird gelöscht, danach gilt wieder das Betriebszuchtziel.`, "Löschen", "weg")) return; const n = structuredClone(A.einst); n.varianten = n.varianten.filter(x => x.id !== v.id); n.variante = n.varianten[0].id; await einstSpeichern(n); nochmal() });
}
function grenzen() {
  kopf("Grenzen und Regeln", "mehr");
  const e = A.einst, r = e.regeln, st = e.bullen.status, gz = (m, w = {}) => `<div class="zeile" data-gm="${m}" style="flex-wrap:wrap"><b style="flex:1 0 100%">${h(MERKMALE[m].name)}</b><input data-gr="min" inputmode="decimal" placeholder="mind." aria-label="${h(MERKMALE[m].name)} mindestens" value="${w.min != null ? String(w.min).replace(".", ",") : ""}"><input data-gr="max" inputmode="decimal" placeholder="höchst." aria-label="${h(MERKMALE[m].name)} höchstens" value="${w.max != null ? String(w.max).replace(".", ",") : ""}"><button type="button" class="weg" data-weg aria-label="Grenze entfernen">${icon("zu")}</button></div>`;
  const gr = {}; for (const m of NUMERISCH) if (!m.startsWith("EIN_")) (gr[MERKMALE[m].gruppe] ??= []).push(m);
  app.innerHTML = `<section class="karte"><h2>Harte Grenzen für Bullen</h2><p class="fein leise">Wer eine Grenze verletzt, wird nie vorgeschlagen. Beispiel: RZD höchstens 95 schließt alle ab 96 aus.</p><div id="gb">${Object.entries(e.grenzen).map(([m, w]) => gz(m, w)).join("")}</div><select id="gn" aria-label="Grenze hinzufügen"><option value="">Grenze hinzufügen …</option>${Object.entries(gr).map(([n, l]) => `<optgroup label="${h(n)}">${l.map(m => `<option value="${m}">${h(MERKMALE[m].name)}</option>`).join("")}</optgroup>`).join("")}</select>${feld("regeln.unbekannt_ausschliessen", "Bullen ohne Wert in diesem Merkmal auch ausschließen", !!r.unbekannt_ausschliessen)}</section>
    <section class="karte"><h2>Welche Bullen kommen in Frage?</h2>${[["lieferbar", "Lieferbar, von einer Station bestätigt"], ["aktiv", "Laut BRS aktiv, Lieferung nicht bestätigt"], ["unbekannt", "Nur in der Interbull-Liste"]].map(([k, n]) => `<div class="zeile"><label for="s_${k}">${n}</label><input type="checkbox" id="s_${k}" data-st="${k}" ${st.includes(k) ? "checked" : ""}></div>`).join("")}${feld("regeln.abdeckung_min", "Mindestens bekannte Merkmale (%)", r.abdeckung_min)}</section>
    <section class="karte"><h2>Inzucht und Verteilung</h2>${feld("regeln.inzucht_max", "Höchste Inzucht des Kalbes (%)", r.inzucht_max)}${feld("regeln.inzucht_abzug", "Punktabzug je 1 % Inzucht", r.inzucht_abzug)}${feld("regeln.bulle_max_anteil", "Höchstanteil je Bulle im Plan (%)", r.bulle_max_anteil)}${feld("regeln.plan_verlust_max", "Im Plan höchstens … Punkte Abstand", r.plan_verlust_max)}${feld("regeln.alter_min_monate", "Rinder ab … Monaten im Plan", r.alter_min_monate)}</section>
    <section class="karte"><h2>Erbfehler und Kalbung</h2><p class="fein leise">Sind beide Träger desselben Erbfehlers, ist die Paarung immer ausgeschlossen. Unbekannt gilt nie als frei.</p>${feld("regeln.traeger_grenze", "Trägerbullen ausschließen, wenn die Kuh ab … % Träger ist", r.traeger_grenze)}${feld("regeln.abzug_traeger_unbekannt", "Punktabzug bei offenem Risiko", r.abzug_traeger_unbekannt)}${feld("regeln.kvd_rind", "Kalbeverlauf bei Rindern mindestens", r.kvd_rind)}${feld("regeln.kvd_abzug", "Punktabzug je fehlendem Punkt", r.kvd_abzug)}</section>
    <section class="karte"><h2>Anpassung an die Kuh</h2>${feld("regeln.korrektur", "Stärke des Schwächenausgleichs (0 = aus)", r.korrektur)}${feld("regeln.ziel_herde", "Kälber sollen den Herdenschnitt halten", !!r.ziel_herde)}${feld("regeln.bonus_a2a2", "Zusatzpunkte für A2A2", r.bonus_a2a2)}${feld("regeln.bonus_hornlos", "Zusatzpunkte für hornlos", r.bonus_hornlos)}</section>
    <button type="button" class="zweit breit" id="std" style="margin-bottom:.9rem">Auf Vorgaben zurücksetzen</button>${speicherleiste}`;
  const weg = () => $$("[data-weg]").forEach(b => b.onclick = () => b.closest("[data-gm]").remove()); weg();
  $("#gn").onchange = e => { const m = e.target.value; e.target.value = ""; if (!m) return; if (!$(`[data-gm="${m}"]`)) { $("#gb").insertAdjacentHTML("beforeend", gz(m)); weg() } $(`[data-gm="${m}"] [data-gr=max]`).focus() };
  $("#sp").onclick = tun(async () => {
    const n = ablesen(); n.grenzen = {};
    for (const t of $$("[data-gm]")) { const w = {}; for (const i of $$("[data-gr]", t)) { const x = alsZahl(i.value); if (Number.isNaN(x)) throw new Error("Bitte die Grenzen als Zahl eingeben"); if (x !== null) w[i.dataset.gr] = x } if (Object.keys(w).length) n.grenzen[t.dataset.gm] = w }
    n.bullen.status = $$("[data-st]").filter(x => x.checked).map(x => x.dataset.st);
    await einstSpeichern(n);
    const x = rechner(), aus = x.bullen.filter(b => x.fest.get(b.kennung).length).length;
    melde(`Gespeichert. ${x.bullen.length - aus} Bullen stehen zur Wahl${aus ? `, ${aus} sind ausgeschlossen` : ""}.`); nochmal();
  });
  $("#std").onclick = tun(async () => { if (!await frage("Zurücksetzen?", "Alle Grenzen und Regeln auf dieser Seite gehen auf die Vorgaben zurück.", "Zurücksetzen")) return; const s = standard(), n = structuredClone(A.einst); Object.assign(n, {regeln: s.regeln, grenzen: {}, bullen: s.bullen}); await einstSpeichern(n); melde("Vorgaben gelten wieder"); nochmal() });
}
function annahmen() {
  kopf("Selektion, gesext, Preise", "mehr");
  const e = A.einst, l = (teil, x) => x.map(([k, n, ja]) => feld(`${teil}.${k}`, n, ja ? !!e[teil][k] : e[teil][k])).join("");
  app.innerHTML = `<section class="karte"><h2>Selektion</h2>${l("selektion", [["anteil", "Schwächster Anteil, der rot erscheint (%)"], ["gruppen", "Kühe und Jungvieh getrennt", 1]])}</section>
    <section class="karte"><h2>Gesextes Sperma</h2>${l("gesext", [["anteil", "Anteil der geeigneten Tiere (%)"], ["index_min", "Mindestindex (0 = keiner)"], ["faersen", "Rinder einbeziehen", 1], ["kuehe", "Kühe einbeziehen", 1], ["alter_min", "Rinder ab … Monaten"], ["laktation_max", "Kühe bis zur … Laktation"], ["tage_min", "Laktationstage von"], ["tage_max", "Laktationstage bis"], ["besamungen_max", "Ab … Besamungen konventionell"], ["plan", "Im Plan Bullen mit gesextem Angebot wählen", 1]])}<label class="f">Nur bis zum (leer = unbegrenzt)<input type="date" data-f="gesext.bis" value="${h(e.gesext.bis)}"></label></section>
    <section class="karte"><h2>Preise und Erfolg</h2>${l("wirtschaft", [["preis_konv", "Portion konventionell (€)"], ["preis_gesext", "Portion gesext (€)"], ["preis_fleisch", "Portion Fleischrind (€)"], ["erfolg_rind", "Trächtig je Besamung, Rinder (%)"], ["erfolg_kuh", "Trächtig je Besamung, Kühe (%)"], ["gesext_faktor", "Erfolg gesext zu konventionell (%)"], ["weiblich_gesext", "Kuhkälber bei gesext (%)"], ["weiblich_konv", "Kuhkälber bei konventionell (%)"], ["kosten_leertag", "Kosten je Leertag (€)"]])}</section>
    <section class="karte"><h2>Kälber und Nachzucht</h2><p class="fein leise">Die Vorgaben sind Annahmen, trage deine eigenen Zahlen ein.</p>${l("wirtschaft", [["wert_kuhkalb", "Wert Kuhkalb (€)"], ["wert_bullenkalb", "Wert Bullenkalb (€)"], ["wert_fleischkalb", "Wert Fleischrindkalb (€)"], ["genutzt", "Kuhkälber, die gemolken werden (%)"], ["inzucht_euro", "Verlust je 1 % Inzucht (€)"], ["remontierung", "Remontierung im Jahr (%)"], ["verluste", "Verluste bis zur Kalbung (%)"], ["kalbungen", "Kalbungen je Kuh und Jahr (%)"]])}</section>${speicherleiste}`;
  $("#sp").onclick = tun(async () => { await einstSpeichern(ablesen()); melde("Gespeichert"); nochmal() });
}

// ----- Daten sichern und einlesen -----
const dateiKnopf = (text, art = "") => `<span class="knopf breit datei ${art}">${icon("rein")}${text}<input type="file" data-datei aria-label="${text}"></span>`;
function dateiBinden() {
  $$("[data-datei]").forEach(i => i.onchange = tun(async () => {
    const f = i.files[0]; if (!f) return;
    i.value = "";
    melde("Datei wird gelesen …");
    await new Promise(ok => setTimeout(ok, 50));
    const neu = dat.lesen(new Uint8Array(await f.arrayBuffer()));
    await uebernehmen(neu, f.name);
  }));
}
async function uebernehmen(neu, name) {
  const kuehe = neu.herde.tiere.filter(t => t.art === "kuh" && !t.abgang).length, bu = neu.herde.tiere.filter(t => t.art === "bulle").length, e = neu.eigenes, pc = neu.art === "pc";
  const kurz = `<section class="karte steck"><b style="overflow-wrap:anywhere">${h(name)}</b><p>${pc ? "Stand aus der PC-Version" : `Sicherung dieser App${neu.zeit ? " vom " + tag(neu.zeit) : ""}`}</p><dl>${fakt("Tiere im Bestand", kuehe)}${fakt("Bullen", bu)}${fakt("Portionen in der Kanne", e.bestand.reduce((a, x) => a + x.portionen, 0))}${fakt("Festgehalten", e.anpaarungen.length)}</dl></section>`;
  const los = async (stand, text) => {
    dat.aufbau(stand); new Rechner(dat.aufbau(stand).tiere, dat.aufbau(stand).einst);    // erst prüfen, ob sich damit rechnen lässt
    await dat.ersetzen(stand, D);
    navigator.storage?.persist?.();
    D = stand; neuRechnen(); vorrechnen(); zu();
    for (const k in stelle) delete stelle[k];
    if (location.hash === "#/kuehe" || !location.hash) zeigen(); else location.hash = "#/kuehe";
    melde(text, 0);
  };
  if (!D) return los({herde: neu.herde, eigenes: e}, `${kuehe} Tiere und ${bu} Bullen eingelesen`);
  const d = blatt("Datei einlesen", `${kurz}${pc ? `<button class="breit" id="nh">Nur Tiere und Zuchtwerte erneuern</button><p class="fein leise" style="margin-bottom:1.1rem">Samenkanne, Zuchtziel, Grenzen und festgehaltene Anpaarungen auf dem iPhone bleiben.</p>` : ""}<button class="breit ${pc ? "zweit" : ""}" id="ga">Alles durch diese Datei ersetzen</button><p class="fein leise">Auch Kanne und Einstellungen kommen aus der Datei. Der jetzige Stand lässt sich danach einmal zurückholen.</p>`);
  if (pc) $("#nh", d).onclick = tun(async () => { const {eigenes, weg} = dat.nurHerde(neu.herde, D.eigenes); eigenes.geaendert = new Date().toISOString(); await los({herde: neu.herde, eigenes}, `${kuehe} Tiere und ${bu} Bullen erneuert${weg.bestand + weg.anpaarungen ? `. ${weg.bestand + weg.anpaarungen} eigene Einträge ohne passendes Tier sind entfallen` : ""}`) });
  $("#ga", d).onclick = tun(() => los({herde: neu.herde, eigenes: e}, "Alles übernommen"));
}
async function daten() {
  kopf("Daten", "mehr");
  const e = D.eigenes, n = seitennr, alt = await dat.vorher(), fest = await navigator.storage?.persisted?.();
  if (n !== seitennr) return;
  app.innerHTML = `<section class="karte"><h2>Sichern</h2><p>Speichert alles in einer Datei: Herde, Bullen, Kanne, Zuchtziel und Anpaarungen. ${e.sicherung ? `Letzte Sicherung: <b>${tag(e.sicherung)}</b>.` : "<b>Noch keine Sicherung.</b>"}</p><button class="breit" id="si">${icon("teilen")}Sicherung speichern</button><p class="fein leise">Wähle danach „In Dateien sichern“ oder schicke dir die Datei. Damit lässt sich auch ein neues iPhone einrichten.</p></section>
    <section class="karte"><h2>Einlesen</h2><p>Für eine Sicherung dieser App oder einen neuen Stand vom PC. Du wählst danach, was ersetzt wird.</p>${dateiKnopf("Datei auswählen")}<details><summary>So kommt ein neuer Stand vom PC hierher</summary><ol class="schritte" style="padding:0;list-style:none"><li><span>Am PC im Anpaarungsprogramm auf Einstellungen → Sicherung gehen, „Sicherung anlegen“ und dann „Herunterladen“.</span></li><li><span>Die Datei (.db) aufs iPhone bringen, zum Beispiel als Anhang einer E-Mail an dich selbst. Dort lange drücken und „In Dateien sichern“.</span></li><li><span>Hier „Datei auswählen“ und die Datei antippen.</span></li></ol></details></section>
    ${alt ? '<section class="karte"><h2>Zurück</h2><p>Der Stand vor dem letzten Einlesen ist noch da.</p><button class="zweit breit" id="zr">Vorigen Stand zurückholen</button></section>' : ""}
    ${hinweis(`${fest ? "Das iPhone hat zugesagt, die Daten dauerhaft zu behalten." : "Die Daten liegen nur auf diesem Gerät."} Löschst du die App vom Home-Bildschirm, sind sie weg. Sichere deshalb regelmäßig.`, "info")}<p class="fein leise" style="text-align:center">Zurückspielen in die PC-Version ist nicht vorgesehen, beide werden getrennt gepflegt.</p>`;
  $("#si").onclick = tun(async () => {
    const zeit = new Date().toISOString();
    if (!await weitergeben(dat.dateiname(), dat.sicherungstext(D, zeit), "application/json")) return melde("Nicht gesichert, Teilen wurde abgebrochen", 1);
    const x = {...D.eigenes, sicherung: zeit}; await dat.eigenesSpeichern(x); D.eigenes = x;
    melde("Sicherung erstellt"); leiste(); nochmal();
  });
  if (alt) $("#zr").onclick = tun(async () => { if (await frage("Vorigen Stand zurückholen?", "Der jetzige Stand wird dabei zum vorigen, du kannst also wieder wechseln.", "Zurückholen")) { await dat.ersetzen(alt, D); D = alt; neuRechnen(); vorrechnen(); melde("Voriger Stand ist wieder da"); nochmal() } });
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
  app.innerHTML = `<section class="karte"><h2>Deine Herde einlesen</h2><p>Wähle die Datei <b>Meine-Herde.json</b> oder eine Sicherung (.db) aus der PC-Version. Danach läuft alles auf diesem Gerät, ohne Anmeldung und ohne Internet.</p>${dateiKnopf("Datei auswählen")}</section>`;
  dateiBinden();
}

const SEITEN = {kuehe, selektion: selektionsseite, kuh, paar, bullen, bulle, kanne, plan: planseite, gesext: gesextseite, bestellen, mehr, festgehalten, zuchtziel, grenzen, annahmen, daten};
addEventListener("unhandledrejection", e => { console.error(e.reason); melde(e.reason?.message || "Unerwarteter Fehler", 1) });
// über Nacht offen geblieben: Laktationstage und Alter auf den neuen Tag bringen
document.addEventListener("visibilitychange", () => { if (!document.hidden && R && R.heute !== heute()) { neuRechnen(); vorrechnen(); if (!$("#blatt").open) nochmal() } });
if ("serviceWorker" in navigator) {
  const alt = navigator.serviceWorker.controller;
  navigator.serviceWorker.register("sw.js").catch(x => console.warn("Offline-Betrieb nicht verfügbar", x));
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (alt) melde("Eine neue Fassung ist geladen. Sie gilt beim nächsten Öffnen.") });
}
try { D = await dat.laden() } catch (x) { app.innerHTML = hinweis("Der Speicher dieses Geräts ist nicht erreichbar. Ist in Safari der private Modus an? " + h(x?.message)); throw x }
if (D) { neuRechnen(); vorrechnen() }
zeigen();
