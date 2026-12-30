// Liest MLP-Monatsberichte des Milchkontrollverbandes (PDF) ohne Zusatzsoftware, in der App und im PC-Programm.
// Zugeordnet wird nur über die Ohrmarke. Stallnummern werden neu vergeben und dienen nur zur Anzeige.
const ARIAL = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
const breite = s => { let b = 0; for (const c of s) b += ARIAL[c.charCodeAt(0) - 32] ?? 556; return b };
const klar = s => s.replace(/\\([0-7]{1,3})/g, (_, o) => String.fromCharCode(parseInt(o, 8))).replace(/\\(.)/g, "$1");
const latin = b => new TextDecoder("windows-1252").decode(b);

async function auspacken(b) {
  const s = new Blob([b]).stream().pipeThrough(new DecompressionStream("deflate"));
  return latin(await new Response(s).arrayBuffer());
}

/** Seiten eines PDF als Zeilen: [{y, t: [{x, r, s}]}], x linker und r rechter Rand */
export async function seiten(bytes) {
  const s = latin(bytes), aus = [];
  if (!s.startsWith("%PDF")) throw new Error("Das ist keine PDF-Datei.");
  const kopf = /<<((?:(?!>>)[\s\S])*?)>>\s*stream\r?\n/g;
  for (let m; m = kopf.exec(s);) {
    const n = +(/\/Length (\d+)/.exec(m[1])?.[1] ?? 0), a = m.index + m[0].length;
    kopf.lastIndex = a + n;
    if (!/FlateDecode/.test(m[1]) || /Length1|Subtype/.test(m[1])) continue;
    let text; try { text = await auspacken(bytes.subarray(a, a + n)) } catch { continue }
    if (!text.includes("TJ")) continue;
    const re = /([\d.-]+) [\d.-]+ [\d.-]+ [\d.-]+ ([\d.-]+) ([\d.-]+) Tm|\/\w+ ([\d.]+) Tf|\[((?:\((?:\\[\s\S]|[^\\)])*\)|[^\]])*)\]\s*TJ/g;
    let x = 0, y = 0, gr = 8, gerade = true; const zeilen = [];
    for (let q; q = re.exec(text);) {
      if (q[2] !== undefined) { gerade = +q[1] === 1; x = +q[2]; y = +q[3] }
      else if (q[4] !== undefined) gr = +q[4];
      else if (gerade) {
        let p = x;
        for (const w of q[5].matchAll(/\(((?:\\[\s\S]|[^\\)])*)\)|(-?[\d.]+)/g)) {
          if (w[2] !== undefined) { p -= +w[2] / 1000 * gr; continue }
          const wort = klar(w[1]), r = p + breite(wort) / 1000 * gr;
          if (wort.trim()) {
            let z = zeilen.find(z => Math.abs(z.y - y) < 1.5);
            if (!z) zeilen.push(z = {y, t: []});
            const vor = z.t.at(-1);
            if (vor && Math.abs(p - vor.r) < 0.9 && p >= vor.x) { vor.s += wort; vor.r = r } else z.t.push({x: p, r, s: wort});
          }
          p = r;
        }
      }
    }
    zeilen.sort((a, b) => b.y - a.y);
    for (const z of zeilen) { z.t.sort((a, b) => a.x - b.x); for (const t of z.t) t.s = t.s.trim() }
    aus.push(zeilen);
  }
  return aus;
}

const LOM = /^([A-Z]{2}) (\d\d) (\d{3}) (\d{5})$/;
export const ohrmarke = s => { const m = LOM.exec(s); return m ? m[1] + m[2] + m[3] + m[4] : null };
const zahl = s => /^-?[\d.]*\d(,\d+)?$/.test(s) ? +s.replace(/\.(?=\d{3})/g, "").replace(",", ".") : null;
const tag = s => { const m = /(\d\d)\.(\d\d)\.(\d{4}|\d\d)$/.exec(s); return m ? `${m[3].length === 2 ? (+m[3] > 50 ? "19" : "20") + m[3] : m[3]}-${m[2]}-${m[1]}` : null };
// Spalten des Prüfberichts nach dem rechten Rand der Zahl
const LINKS = [["milch", 135, 164], ["fett", 164, 191], ["eiweiss", 191, 217.5], ["laktose", 217.5, 243.5], ["zellen", 243.5, 272.5], ["harnstoff", 272.5, 303]];
const RECHTS = [["la", 355, 371], ["tage", 371, 399], ["m", 399, 427], ["fp", 427, 451], ["fkg", 451, 478], ["ep", 478, 503], ["ekg", 503, 526], ["zz", 526, 560]];
const spalten = (z, sp) => { const o = {}; for (const t of z.t) { const v = zahl(t.s), c = v != null && sp.find(c => t.r > c[1] && t.r <= c[2]); if (c) o[c[0]] = v } return o };

/** Ein Monatsbericht: {pruefung, betrieb, tiere: {ohrmarke: {...}}, herde, warnungen} */
export async function berichtLesen(bytes) {
  const alle = await seiten(bytes), erg = {pruefung: null, betrieb: null, tiere: {}, herde: {}, warnungen: []};
  const tier = o => erg.tiere[o] ??= {}, kopfZellen = [], art = p => p.slice(0, 14).flatMap(z => z.t.map(t => t.s));
  const futter = {}, zellen = {};
  for (const p of alle) {
    const w = art(p), i = w.findIndex(x => /^Prüfungstag:/.test(x));
    if (w.includes("Prüfbericht")) {
      erg.pruefung ??= tag(w.find(x => /^\d\d\.\d\d\.\d{4}$/.test(x)) ?? "");
      erg.betrieb ??= w.find(x => /^\d{8}$/.test(x)) ?? null;
      let oben = null;
      for (const z of p.filter(z => z.y < 692 && z.y > 88)) {
        const o = ohrmarke(z.t[0].s);
        if (!o) { if (oben) { oben.t.push(...z.t); } else oben = {y: z.y, t: [...z.t]}; continue }
        // Zellzahl der laufenden Laktation kann knapp über der Zeile stehen, die nächste Zeile gehört nicht dazu
        if (!oben) { erg.warnungen.push(`${o}: erste Zeile fehlt`); continue }
        const t = tier(o), s = oben.t.map(x => x.s), lang = s.join(" ");
        const nr = oben.t.find(x => x.r < 97 && /^\d+$/.test(x.s)); if (nr) t.stallnr = nr.s;
        const name = oben.t.find(x => x.x > 97 && x.x < 135 && !/Abgang|Zugang|trocken/.test(x.s) && zahl(x.s) == null); if (name) t.name = name.s;
        const ab = /Abgang (.*?) ?(\d\d\.\d\d\.\d{4})/.exec(lang); if (ab) t.abgang = {grund: ab[1], datum: tag(ab[2])};
        const l2 = z.t.map(x => x.s).join(" "), zu = /Zugang (\d\d\.\d\d\.\d{4})/.exec(l2); if (zu) t.zugang = tag(zu[1]);
        t.trocken = !ab && lang.includes("trocken");
        if (!ab && !t.trocken) { const v = spalten(oben, LINKS); if (v.milch) Object.assign(t, v) }
        if (!/trocken|Zugang/.test(l2)) { const v = spalten(z, LINKS); if (v.milch) t.vor = v }
        const l = spalten(oben, RECHTS); if (l.la != null) { t.la = l.la; t.tage = l.tage ?? null; t.lauf = l }
        const a = spalten(z, RECHTS); if (a.la != null) t.abg = a;
        const ak = /\b([KB]) (\d\d\.\d\d\.\d\d)\b/.exec(lang);
        if (ak) {
          t.aktion = {art: ak[1], datum: tag(ak[2])};
          const rest = z.t.filter(x => x.x > 300 && x.r < 358).map(x => x.s).join(" ");
          if (ak[1] === "B") { if (rest) t.aktion.bulle = rest }
          else { const k = /^([mw]*) ?Vb:(\S) Vl:(\S)/.exec(rest); if (k) { if (k[1]) t.aktion.kalb = k[1]; if (/\d/.test(k[2])) t.aktion.verbleib = +k[2]; if (/\d/.test(k[3])) t.aktion.verlauf = +k[3] } }
        }
        oben = null;
      }
      const sch = p.find(z => z.t[0].s.startsWith("Herdenschnitt")); if (sch) { const v = spalten(sch, LINKS); if (v.milch != null) erg.herde = v }
    } else if (w.includes("Zellzahlbericht")) {
      const daten = p.find(z => z.t.some(t => /^\d\d\.\d\d\.$/.test(t.s))), jahre = daten && p.find(z => z.t.filter(t => /^20\d\d$/.test(t.s)).length);
      if (!daten) continue;
      const sp = daten.t.filter(t => /^\d\d\.\d\d\.$/.test(t.s)).map(t => { const j = jahre.t.find(u => Math.abs((u.x + u.r) / 2 - (t.x + t.r) / 2) < 6); return {m: (t.x + t.r) / 2, d: j && tag(t.s + j.s)} });
      for (const z of p) {
        const o = ohrmarke(z.t[0].s); if (!o) continue;
        const e = zellen[o] = {};
        for (const t of z.t.slice(1)) { const v = zahl(t.s), c = v != null && sp.find(c => Math.abs(c.m - (t.x + t.r) / 2) < 10); if (c?.d) e[c.d] = v }
      }
    } else if (w.includes("Fütterungsbericht")) {
      for (const z of p) {
        const o = ohrmarke(z.t[0].s); if (!o) continue;
        const v = z.t.filter(t => t.r > 205 && zahl(t.s) != null).map(t => ({r: t.r, v: zahl(t.s), k: t.s.includes(",")}));
        futter[o] = {la: v[0]?.v, tage: v[1]?.v, milch: v[2]?.v, ecm: v.at(-1)?.v};
      }
    }
  }
  if (!erg.pruefung || !Object.keys(erg.tiere).length) throw new Error("In dieser PDF-Datei ist kein MLP-Prüfbericht mit Einzelkühen.");
  // Selbstprüfung: dieselben Zahlen stehen auch im Zellzahl- und im Fütterungsbericht
  let ok = 0, nein = 0;
  const pruefe = (o, a, b, was) => { if (a == null && b == null) return; if (a === b) ok++; else { nein++; erg.warnungen.push(`${o}: ${was} ${a ?? "–"} und ${b ?? "–"}`) } };
  for (const [o, t] of Object.entries(erg.tiere)) {
    if (t.milch == null) continue; // trocken, abgegangen oder erst wenige Tage gekalbt: kein eigenes Ergebnis
    if (zellen[o]) pruefe(o, t.zellen, zellen[o][erg.pruefung], "Zellzahl");
    if (futter[o]) for (const k of ["la", "milch"]) pruefe(o, t[k], futter[o][k], k);
    if (futter[o]?.ecm) t.ecm = futter[o].ecm;
  }
  erg.zellen = zellen; erg.pruefung_ok = ok; erg.pruefung_fehler = nein;
  return erg;
}
