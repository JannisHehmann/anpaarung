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
  teilen: "M12 15V3M8 7l4-4 4 4M6 11H4v10h16V11h-2", rein: "M12 3v12M8 11l4 4 4-4M4 17v4h16v-4", sex: "M12 13a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 13v8M9 17.500h6"};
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

// ----- Diagramm: Kuh, Bulle und erwarteter Durchschnitt der Nachkommen auf einer Achse (100 = Mittel, 12 = eine Streuung) -----
const VON = 61, BIS = 139, px = v => Math.max(2, Math.min(98, (v - VON) / (BIS - VON) * 100));
export function diagramm(gruppen) {
  return gruppen.map(([name, zeilen]) => `<h3 style="margin-top:1rem">${h(name)}</h3>${zeilen.map(z => {
    const s = z.ziel, lage = x => px(s.art === "hoch" ? 100 + 12 * (x - s.mittel) / s.sd : x), M = MERKMALE[z.id], [l, r] = EXTREME[z.id] || ["", ""], est = z.geschaetzt ? "≈ " : "", kalb = z.kalb == null ? null : rund(z.kalb, 2);
    const zone = s.art === "hoch" ? `<span class="zone" style="left:${px(100)}%;right:0"></span>` : s.art === "opt" ? `<span class="zone" style="left:${px(s.opt - s.breite / 2)}%;width:${px(s.opt + s.breite / 2) - px(s.opt - s.breite / 2)}%"></span>` : "";
    const band = kalb != null && M.art === "rel" ? `<span class="band" style="left:${px(kalb - 8)}%;width:${px(kalb + 8) - px(kalb - 8)}%"></span>` : "";
    const z1 = (k, x) => x == null ? "" : `<i class="z ${k}" style="left:${lage(x)}%"></i>`;
    const urteil = z.stufe ? `<span class="${z.stufe === "schwach" ? "rot" : "leise"} fein">${{gut: s.art === "opt" ? "im Zielbereich" : "günstig", mittel: s.art === "opt" ? "abweichend" : "unter Mittel", schwach: s.art === "opt" ? "weit vom Ziel" : "deutlich unter Mittel"}[z.stufe]}</span>` : "";
    return `<div class="dz"><div class="k"><b>${h(M.name)}</b><span>${urteil} <b>${kalb == null ? "–" : est + mwert(z.id, kalb)}</b></span></div><div class="bahn" aria-hidden="true">${zone}<span class="mitte" style="left:${px(100)}%"></span>${band}${z1("f-kuh" + (est ? " est" : ""), z.kuh)}${z1("f-bulle", z.bulle)}${z1("f-kalb", z.kalb)}</div><div class="w"><span>${h(l)}</span><span>Kuh ${z.kuh == null ? "fehlt" : est + mwert(z.id, rund(z.kuh, 1))} · Bulle ${z.bulle == null ? "fehlt" : mwert(z.id, z.bulle)}</span><span>${h(r)}</span></div></div>`;
  }).join("")}`).join("");
}
