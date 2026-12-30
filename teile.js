// Bausteine der Oberfläche
import {MERKMALE, EXTREME} from "./katalog.js";
import {rund} from "./kern.js";
export const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
export const h = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
export const zahl = (x, n = 1, min = 0) => x == null ? "–" : x.toLocaleString("de-DE", {maximumFractionDigits: n, minimumFractionDigits: min});
export const euro = x => x == null ? "–" : zahl(x, 0) + " €";
export const tag = s => s ? s.slice(0, 10).split("-").reverse().join(".") : "–";
/** Eingabe mit Komma oder Punkt; leer = null, unlesbar = NaN */
export const alsZahl = s => { s = String(s).trim().replace(",", "."); return s === "" ? null : /^-?\d+(\.\d+)?$/.test(s) ? +s : NaN };
export const mwert = (m, x) => x == null ? "–" : typeof x === "string" ? h(x) : (["mkg", "fkg", "pr"].includes(MERKMALE[m].art) && x > 0 ? "+" : "") + zahl(x, MERKMALE[m].art === "pr" ? 2 : 1);

const P = {kuh: "M7 9c-2 0-4-1-4-3 2 0 4 0 5 1h8c1-1 3-1 5-1 0 2-2 3-4 3v4l-1.500 6h-7L7 13zM9.500 16h5M10 11.500v.01M14 11.500v.01", bulle: "M4 4c0 3 2 4 4 4h8c2 0 4-1 4-4M7 8v5l2 6h6l2-6V8M10 12v.01M14 12v.01M10 16h4",
  paar: "M7 7a3 3 0 1 0 0 .01M7 17a3 3 0 1 0 0 .01M10 7c5 0 3 5 7 5M10 17c5 0 3-5 7-5M20 12a1.500 1.500 0 1 0 0 .01", kanne: "M9 3h6M10 3v4l-3 3v11h10V10l-3-3V3M7 14h10", mehr: "M5 7h14M5 12h14M5 17h14",
  suche: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l4.500 4.500", gut: "M5 12.500l4.500 4.500L19 7.500", mittel: "M12 6v7M12 17v.01", schwach: "M12 5v14M6 13l6 6 6-6", info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7.500v5.500M12 16.500v.01",
  warn: "M12 3.500L22 20.500H2zM12 10v4.500M12 17.500v.01", korb: "M4 9h16l-2 10H6zM8 9l3-5M16 9l-3-5", plus: "M12 5v14M5 12h14", minus: "M5 12h14", pfeil: "M9 5l7 7-7 7", zurueck: "M15 5l-7 7 7 7", stift: "M4 20l1-4L16 5l3 3L8 19z", zu: "M6 6l12 12M18 6L6 18",
  abgleich: "M4 11a8 8 0 0 1 14-4l2 2M20 4v5h-5M20 13a8 8 0 0 1-14 4l-2-2M4 20v-5h5", teilen: "M12 15V3M8 7l4-4 4 4M6 11H4v10h16V11h-2", rein: "M12 3v12M8 11l4 4 4-4M4 17v4h16v-4", sex: "M12 13a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 13v8M9 17.500h6"};
export const icon = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n]}"/></svg>`;
export const mk = (art, ic, text) => `<span class="mk ${art}">${ic ? icon(ic) : ""}${h(text)}</span>`;
const AMPEL = {gruen: ["gut", "gut", "Zucht"], gelb: ["mittel", "mittel", "Beobachten"], rot: ["schwach", "schwach", "Schwach"], grau: ["", "info", "Nicht eingestuft"]};
export const ampel = (a, text) => mk(AMPEL[a][0], AMPEL[a][1], text || AMPEL[a][2]);
export const punkt = a => `<span class="am ${a}" role="img" aria-label="${AMPEL[a][2]}"></span>`;
export const sicher = s => mk({hoch: "gut", mittel: "mittel", gering: "schwach"}[s], {hoch: "gut", mittel: "mittel", gering: "schwach"}[s], "Sicherheit " + s);
export const hinweis = (t, art = "") => `<div class="hin ${art}">${icon(art ? "info" : "warn")}<span>${t}</span></div>`;
export const fakt = (n, w) => `<div><dt>${h(n)}</dt><dd>${w}</dd></div>`;
export const seg = (l, an) => `<div class="seg">${l.map(([k, n]) => `<a href="#/${k}" ${k === an ? 'aria-current="page"' : ""}>${h(n)}</a>`).join("")}</div>`;
export const chips = (l, an) => `<div class="chips" role="group" aria-label="Auswahl">${l.map(([k, n]) => `<button type="button" data-chip="${k}" aria-pressed="${k === an}">${h(n)}</button>`).join("")}</div>`;

let uhr;
export function melde(t, fehler) {
  const m = $("#meldung"), offen = $("#blatt").open;
  (offen ? $("#blatt") : document.body).append(m);          // ein offenes Blatt liegt über allem anderen
  m.textContent = t; m.className = "an" + (fehler ? " fehl" : "");
  clearTimeout(uhr); uhr = setTimeout(() => m.className = "", fehler ? 6000 : 3200);
}
/** Fehler einer Aktion erscheinen immer als Meldung */
export const tun = fn => async e => { e?.preventDefault?.(); try { await fn(e) } catch (x) { console.warn(x); melde(x.message || "Das hat nicht geklappt", 1) } };
export function blatt(titel, inhalt) {
  const d = $("#blatt");
  document.body.append($("#meldung"));
  d.innerHTML = `<button type="button" class="zu" aria-label="Schließen">${icon("zu")}</button><h2 tabindex="-1" autofocus>${h(titel)}</h2>${inhalt}`;
  if (!d.open) d.showModal();
  d.scrollTop = 0;
  $(".zu", d).onclick = zu;
  d.onclick = e => { if (e.target === d) zu() };
  return d;
}
export const zu = () => { document.body.append($("#meldung")); if ($("#blatt").open) $("#blatt").close() };
/** Rückfrage im Blatt statt der Systembox */
export const frage = (titel, text, ja, art = "") => new Promise(ok => {
  const d = blatt(titel, `<p>${text}</p><div class="reihe"><button class="zweit voll" data-n>Abbrechen</button><button class="voll ${art}" data-j>${h(ja)}</button></div>`);
  let wahl = false;
  d.addEventListener("close", () => ok(wahl), {once: true});
  $("[data-n]", d).onclick = zu; $("[data-j]", d).onclick = () => { wahl = true; zu() };
});

export const eingabe = (titel, text, wert, ja) => new Promise(ok => {
  const d = blatt(titel, `<form id="ef"><p>${text}</p><input id="ew" aria-label="${h(titel)}" value="${h(wert)}" maxlength="60" style="margin-bottom:.8rem"><button class="breit">${h(ja)}</button></form>`);
  let w = null;
  d.addEventListener("close", () => ok(w), {once: true});
  $("#ef", d).onsubmit = e => { e.preventDefault(); w = $("#ew", d).value.trim() || null; zu() };
});

/** Datei über das Teilen-Menü des iPhones weitergeben, sonst herunterladen. false = abgebrochen */
export async function weitergeben(name, inhalt, typ) {
  const f = new File([inhalt], name, {type: typ});
  if (navigator.maxTouchPoints && navigator.canShare?.({files: [f]})) {
    try { await navigator.share({files: [f]}); return true } catch (x) { if (x.name === "AbortError") return false }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(f); a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  return true;
}

// ----- Farbe und Hornstatus -----
/** Rotbunt, Rotfaktor und hornlos nach Rasse und Genbefund. Bei Bullen ohne Befund zählt der offizielle Namenszusatz (P, PP, RDC). */
// Kürzel im Bullennamen: Red = rotbunt, RDC oder RF = Rotfaktor, P = hornlos, PP = reinerbig hornlos. Auch angehängt (SkipperRed, SvenPP), aber nicht in Redford oder Predar
const KUERZEL = /(^|[^A-Za-z0-9]|[a-zäöüß])(PP|Pp|P)(?=RDC|[^A-Za-z0-9]|$)|(^|[^A-Za-z0-9])(RF|Rf)(?![A-Za-z0-9])|(Red|RED|RDC)(?![a-zäöüß])/g;
/** Fundstellen im Namen: [Anfang, Kürzel, Klasse]. Ohne Rückwärtssuche, die ältere iPhones nicht kennen */
function kuerzel(t) {
  const l = [];
  if (t.art === "bulle") (t.name || "").replace(KUERZEL, (g, v1, p, v2, f, rot, i) => { l.push([i + (v1 ?? v2 ?? "").length, p || f || rot, p ? "gp" : "fr"]); return g });
  return l;
}
const imNamen = t => { const l = kuerzel(t).map(x => x[1]); return {rot: l.some(x => /^red$/i.test(x)), faktor: l.some(x => /^(RDC|RF)$/i.test(x)), p: l.includes("PP") ? 2 : l.some(x => /^pp?$/i.test(x)) ? 1 : 0} };
export function zucht(t) {
  const n = imNamen(t), hs = String(t.w.HORN || ["", "Pp", "PP"][n.p]), r = String(t.w.ROT || (n.rot ? "rot" : n.faktor ? "RDC" : ""));
  const rot = t.rasse === "RBT" || r === "rot" || r === "RBT";
  return {rot, faktor: !rot && (r === "RDC" || r === "Träger"), p: hs.startsWith("PP") ? 2 : hs.startsWith("P") ? 1 : 0};
}
const gold = p => `<span class="gp" role="img" aria-label="${p === 2 ? "reinerbig hornlos" : "hornlos"}">${"P".repeat(p)}</span>`;
/** Name mit Kennzeichen: beim Bullen leuchten Red, RDC, P und PP im Namen selbst. Was nicht im Namen steht, folgt dahinter */
export function nameMitZeichen(t) {
  const z = zucht(t), n = imNamen(t), name = t.name || t.kennung;
  let aus = "", i = 0;
  for (const [ab, x, art] of kuerzel(t)) { aus += h(name.slice(i, ab)) + `<span class="${art}">${x}</span>`; i = ab + x.length }
  aus += h(name.slice(i));
  return aus + (z.p && !n.p ? " " + gold(z.p) : "") + (z.rot && t.art === "kuh" ? ' <span class="rf voll">Rotbunt</span>' : z.faktor && !n.faktor ? ' <span class="rf">Rotfaktor</span>' : "");
}
/** Farbton der Fläche: rotbunt rötlich, hornlos golden */
export const ton = t => { const z = zucht(t); return (z.rot ? " t-rot" : z.faktor ? " t-rf" : "") + (z.p ? " t-gold" : "") };
export const zuchtMarken = t => { const z = zucht(t); return (t.art === "kuh" ? "" : z.rot ? '<span class="mk rb">Rotbunt</span>' : z.faktor ? '<span class="mk rb hell">Rotfaktor-Träger</span>' : "") + (z.p ? `<span class="mk gd">${z.p === 2 ? "Reinerbig hornlos" : "Hornlos"}</span>` : "") };

// ----- Stärken und Schwächen aus den eigenen Zuchtwerten -----
const ZUVIEL = {RZD: ["zu langsam", "zu schnell"], KTIE: ["zu wenig Tiefe", "zu viel Tiefe"], SPV: ["zu weit außen", "zu weit innen"], SPH: ["zu weit außen", "zu weit innen"], EBAL: ["hinten zu tief", "vorne zu tief"], BNEI: ["zu ansteigend", "zu abfallend"]};
const KLARNAME = {RZD: "Melkbarkeit", RZM: "Milchleistung", RZN: "Nutzungsdauer", RZS: "Eutergesundheit", RZR: "Fruchtbarkeit", GES: "Gesundheit", KON: "Konzeption", FIT: "Euterfitness", KFIT: "Kälberfitness", DDC: "Mortellaro", MVH: "Melkverhalten"};
/** Abstand zum Ziel in Streuungen, negativ = ungünstig. Merkmale ohne Ziel haben keinen */
const abstand = (s, x) => s.art === "opt" ? -Math.abs(x - s.opt) / s.breite : (x - s.mittel) / s.sd;
/** g: Ergebnis von genetik(kuh). Geschätzte Werte zählen nicht mit, denn sie gehören nicht dem Tier selbst.
    deutlich: Stufe „schwach“; leicht: mindestens eine halbe Streuung daneben, bei Optimummerkmalen drei Viertel der Breite */
export function profilpunkte(g) {
  const l = Object.entries(g).flatMap(([ansicht, x]) => x.flatMap(y => y[1]).filter(z => z.stufe && z.kuh != null && !z.geschaetzt).map(z => ({id: z.id, ansicht, wert: z.kuh, stufe: z.stufe, art: z.ziel.art, d: abstand(z.ziel, z.kuh), wort: z.ziel.art === "opt" ? (ZUVIEL[z.id] || (EXTREME[z.id] || ["niedrig", "hoch"]).map(w => "zu " + w))[z.kuh < z.ziel.opt ? 0 : 1] : EXTREME[z.id]?.[0] || ""})));
  const s = l.filter(z => z.stufe !== "gut").sort((a, b) => a.d - b.d || (a.id < b.id ? -1 : 1));
  return {bekannt: l.length, deutlich: s.filter(z => z.stufe === "schwach"), leicht: s.filter(z => z.stufe === "mittel" && z.d <= (z.art === "opt" ? -.75 : -.5)),
    stark: l.filter(z => z.art === "hoch" && z.d >= 1).sort((a, b) => b.d - a.d || (a.id < b.id ? -1 : 1))};
}
export const kurzname = m => KLARNAME[m] || MERKMALE[m].name.replace(/ \(.*/, "");

// ----- Verlauf der Milchkontrollen -----
/** p: [{d, y, soll, neu}] nach Datum; neu trennt die Laktationen. grenze: waagerechte Linie. log: Zellzahlen über Größenordnungen */
export function verlauf(p, {titel, einheit, grenze = null, log = false, soll = false, n = 0}) {
  if (!p.length) return "";
  const B = 340, H = 132, L = 34, R = 8, O = 10, U = 20, f = log ? y => Math.log(Math.max(y, 5)) : y => y, t = d => Date.parse(d), a = t(p[0].d), e = Math.max(t(p.at(-1).d), a + 864e5);
  const w = p.flatMap(z => [z.y, soll ? z.soll : null]).concat(grenze).filter(x => x != null), striche = log ? [10, 50, 200, 1000, 5000].filter(x => x <= Math.max(1000, ...w)) : (() => { const lo = Math.floor(Math.min(...w) / 10) * 10, hi = Math.max(lo + 10, Math.ceil(Math.max(...w) / 10) * 10), l = []; for (let i = lo; i <= hi; i += 10) l.push(i); return l })();
  const lo = f(log ? 8 : striche[0]), hi = f(Math.max(striche.at(-1), ...w)), X = d => L + (t(d) - a) / (e - a) * (B - L - R - 6) + 3, Y = y => O + (hi - f(y)) / (hi - lo) * (H - O - U);
  const linie = k => p.map((z, i) => z[k] == null ? "" : `${!i || z.neu || p[i - 1][k] == null ? "M" : "L"}${X(z.d).toFixed(1)} ${Y(z[k]).toFixed(1)}`).join("");
  const z = p.at(-1), jahre = [...new Set(p.map(x => x.d.slice(0, 4)))].slice(1).filter(j => t(j + "-01-01") > a);
  return `<figure class="vl"><figcaption><b>${h(titel)}</b> <span class="leise">zuletzt ${zahl(z.y, n)} ${h(einheit)}</span></figcaption><svg viewBox="0 0 ${B} ${H}" role="img" aria-label="${h(titel)}: ${p.length} Prüfungen, zuletzt ${zahl(z.y, n)} ${h(einheit)}">
    ${striche.map(s => `<path class="g" d="M${L} ${Y(s).toFixed(1)}H${B - R}"/><text x="${L - 5}" y="${(Y(s) + 3.5).toFixed(1)}" text-anchor="end">${zahl(s, 0)}</text>`).join("")}${jahre.map(j => `<text x="${X(j + "-01-01").toFixed(1)}" y="${H - 5}" text-anchor="middle">${j}</text><path class="g" d="M${X(j + "-01-01").toFixed(1)} ${O}V${H - U}"/>`).join("")}
    ${grenze != null ? `<path class="gr" d="M${L} ${Y(grenze).toFixed(1)}H${B - R}"/>` : ""}${soll ? `<path class="so" d="${linie("soll")}"/>` : ""}<path class="li" d="${linie("y")}"/>${p.map(z => `<circle class="${grenze != null && z.y > grenze ? "ho" : ""}" cx="${X(z.d).toFixed(1)}" cy="${Y(z.y).toFixed(1)}" r="3.6"><title>${tag(z.d)}: ${zahl(z.y, n)} ${h(einheit)}</title></circle>`).join("")}</svg></figure>`;
}
// ----- Diagramm: Kuh, Bulle und erwarteter Durchschnitt der Nachkommen. Jede Zeile wählt ihren Ausschnitt selbst -----
/** sichtbarer Bereich in der Einheit des Merkmals: immer mit dem Mittel, mindestens 20 Punkte breit (90 bis 110), Ränder glatt */
export function ausschnitt(s, werte) {
  const mitte = s.art === "hoch" ? s.mittel : 100, e = s.art === "hoch" ? s.sd / 12 : 1;
  let lo = Math.min(mitte, ...werte), hi = Math.max(mitte, ...werte);
  const rand = (hi - lo) * .06;
  lo = Math.min(lo - rand, mitte - 10 * e); hi = Math.max(hi + rand, mitte + 10 * e);
  const roh = (hi - lo) / 5, z = 10 ** Math.floor(Math.log10(roh)), schritt = [1, 2, 2.5, 5, 10].map(x => x * z).find(x => x >= roh * .8), fein = x => +x.toPrecision(10);
  const von = fein(Math.floor(fein(lo / schritt)) * schritt), bis = fein(Math.ceil(fein(hi / schritt)) * schritt), striche = [];
  for (let i = 0; i <= Math.round((bis - von) / schritt); i++) striche.push(fein(von + i * schritt));
  return {von, bis, striche, mitte, e};
}
/** achse: Map(Merkmal → weitere Werte), damit der Ausschnitt beim Umschalten zwischen Bullen stehen bleibt */
export function diagramm(gruppen, {solo = false, achse = null} = {}) {
  return gruppen.map(([name, zeilen]) => `<div class="dgr"><h3>${h(name)}</h3>${zeilen.map(z => {
    const s = z.ziel, M = MERKMALE[z.id], [l, r] = EXTREME[z.id] || ["", ""], est = z.geschaetzt ? "≈ " : "", kalb = z.kalb == null ? null : rund(z.kalb, 2);
    const a = ausschnitt(s, [z.kuh, z.bulle, z.kalb, ...(achse?.get(z.id) || [])].filter(x => x != null)), px = v => Math.max(0, Math.min(100, (v - a.von) / (a.bis - a.von) * 100)), flaeche = (k, x, y) => `<span class="${k}" style="left:${px(x)}%;width:${px(y) - px(x)}%"></span>`;
    const zone = s.art === "hoch" ? flaeche("zone", s.mittel, a.bis) : s.art === "opt" ? flaeche("zone", s.opt - s.breite / 2, s.opt + s.breite / 2) : "";
    const band = kalb != null && M.art === "rel" ? flaeche("band", kalb - 8, kalb + 8) : "";
    const z1 = (k, x) => x == null ? "" : `<i class="z ${k}" style="left:${px(x)}%"></i>`;
    const urteil = z.stufe ? `<span class="${z.stufe === "schwach" ? "rot" : "leise"} fein">${{gut: s.art === "opt" ? "im Zielbereich" : "günstig", mittel: s.art === "opt" ? "abweichend" : "unter Mittel", schwach: s.art === "opt" ? "weit vom Ziel" : "deutlich unter Mittel"}[z.stufe]}</span>` : "";
    return `<div class="dz${solo ? " solo" : ""}" data-m="${z.id}"><div class="k"><b>${h(M.name)}</b><span>${urteil} <b>${solo ? z.kuh == null ? "fehlt" : est + mwert(z.id, rund(z.kuh, M.art === "pr" ? 2 : 1)) : kalb == null ? "–" : est + mwert(z.id, kalb)}</b></span></div><div class="feld" aria-hidden="true"><div class="bahn">${zone}${band}${a.striche.map(x => `<span class="strich ${x === a.mitte ? "mitte" : ""}" style="left:${px(x)}%"></span>`).join("")}${z1("f-kuh" + (est ? " est" : ""), z.kuh)}${z1("f-bulle", z.bulle)}${z1("f-kalb", z.kalb)}</div><div class="achse">${a.striche.map(x => `<span style="left:${px(x)}%">${zahl(x, 2)}</span>`).join("")}</div></div><div class="w"><span>${h(l)}</span><span>${solo ? "" : `Kuh ${z.kuh == null ? "fehlt" : est + mwert(z.id, rund(z.kuh, M.art === "pr" ? 2 : 1))} · Bulle ${z.bulle == null ? "fehlt" : mwert(z.id, z.bulle)}`}</span><span>${h(r)}</span></div></div>`;
  }).join("")}</div>`).join("");
}

/** Lineares Profil: Balken vom Mittel zum Durchschnitt der Gruppe. Relativzuchtwerte teilen sich eine Achse, damit die Balken vergleichbar sind. */
export function profil(gruppen, anzahl) {
  const rel = gruppen.flatMap(x => x[1]).filter(z => MERKMALE[z.id].art === "rel"), gem = ausschnitt({art: "opt"}, rel.flatMap(z => [z.wert, z.herde]).filter(x => x != null));
  return gruppen.map(([name, zeilen]) => `<div class="dgr"><h3>${h(name)}</h3>${zeilen.map(z => {
    const s = z.ziel, M = MERKMALE[z.id], [l, r] = EXTREME[z.id] || ["", ""], a = M.art === "rel" ? gem : ausschnitt(s, [z.wert, z.herde].filter(x => x != null));
    const px = v => Math.max(0, Math.min(100, (v - a.von) / (a.bis - a.von) * 100)), flaeche = (k, x, y) => `<span class="${k}" style="left:${px(Math.min(x, y))}%;width:${Math.abs(px(y) - px(x))}%"></span>`, st = M.art === "pr" ? 2 : 1;
    const zone = s.art === "hoch" ? flaeche("zone", s.mittel, a.bis) : s.art === "opt" ? flaeche("zone", s.opt - s.breite / 2, s.opt + s.breite / 2) : "";
    const unten = l || z.n < anzahl ? `<div class="w"><span>${h(l)}</span><span>${z.n < anzahl ? z.n + " Tiere mit Wert" : ""}</span><span>${h(r)}</span></div>` : "";
    return `<div class="dz pr"><div class="k"><b>${h(M.name)}</b><span>${z.herde == null ? "" : `<span class="leise fein">Herde ${mwert(z.id, rund(z.herde, st))}</span> `}<b>${z.wert == null ? "–" : mwert(z.id, rund(z.wert, st))}</b></span></div><div class="feld" aria-hidden="true"><div class="bahn">${zone}${a.striche.map(x => `<span class="strich ${x === a.mitte ? "mitte" : ""}" style="left:${px(x)}%"></span>`).join("")}${z.wert == null ? "" : flaeche("balken", a.mitte, z.wert)}${z.herde == null ? "" : `<i class="f-herde" style="left:${px(z.herde)}%"></i>`}</div><div class="achse">${a.striche.map(x => `<span style="left:${px(x)}%">${zahl(x, 2)}</span>`).join("")}</div></div>${unten}</div>`;
  }).join("")}</div>`).join("");
}
