// Liest das erste Blatt einer alten Excel-Datei (.xls, BIFF8) als Zeilen aus Text und Zahlen. Keine Formeln, keine Formate.
const FEHL = "Diese Excel-Datei kann die App nicht lesen.";
export const istXls = u => u[0] === 0xD0 && u[1] === 0xCF && u[2] === 0x11 && u[3] === 0xE0;
/** Tageszahl aus Excel → JJJJ-MM-TT */
export const xlsDatum = (n, ab1904 = false) => typeof n === "number" && n > 0 ? new Date(Date.UTC(1899, 11, 30) + (Math.floor(n) + (ab1904 ? 1462 : 0)) * 864e5).toISOString().slice(0, 10) : null;

/** Datei im Container suchen: Sektorkette über die Belegungstabelle */
function strom(u) {
  const d = new DataView(u.buffer, u.byteOffset, u.byteLength), gr = 1 << d.getUint16(30, true), sek = i => (i + 1) * gr, FREI = 0xFFFFFFFA;
  const fatSek = []; for (let i = 0; i < 109; i++) { const s = d.getUint32(76 + 4 * i, true); if (s < FREI) fatSek.push(s) }
  for (let s = d.getUint32(68, true), n = 0; s < FREI && n < 1e4; n++) { for (let i = 0; i < gr / 4 - 1; i++) { const x = d.getUint32(sek(s) + 4 * i, true); if (x < FREI) fatSek.push(x) } s = d.getUint32(sek(s) + gr - 4, true) }
  const fat = i => d.getUint32(sek(fatSek[Math.floor(i / (gr / 4))]) + 4 * (i % (gr / 4)), true);
  const kette = s => { const l = []; for (; s < FREI; s = fat(s)) { l.push(s); if (l.length > u.length / gr + 1) throw new Error(FEHL) } const r = new Uint8Array(l.length * gr); l.forEach((x, i) => r.set(u.subarray(sek(x), sek(x) + gr), i * gr)); return r };
  const v = kette(d.getUint32(48, true)), vd = new DataView(v.buffer);
  for (let p = 0; p + 128 <= v.length; p += 128) {
    let n = ""; for (let i = 0; i < Math.max(0, vd.getUint16(p + 64, true) - 2); i += 2) n += String.fromCharCode(vd.getUint16(p + i, true));
    if (n !== "Workbook") continue;
    const laenge = vd.getUint32(p + 120, true); if (laenge < d.getUint32(56, true)) throw new Error(FEHL);
    return kette(vd.getUint32(p + 116, true)).subarray(0, laenge);
  }
  throw new Error(FEHL);
}
/** Gemeinsame Texte; ein Text darf mitten im Wort in den nächsten Abschnitt laufen, dort steht die Zeichenbreite neu */
function texte(teile) {
  let t = 0, p = 0; const an = () => { while (p >= teile[t].length) { t++; p = 0 } }, b = () => { an(); return teile[t][p++] }, w = () => b() | b() << 8, l = () => (w() | w() << 16) >>> 0;
  l(); const anzahl = l(), erg = [];
  for (let i = 0; i < anzahl; i++) {
    let n = w(), art = b(), breit = art & 1; const lauf = art & 8 ? w() : 0, ext = art & 4 ? l() : 0; let s = "";
    while (n > 0) { if (p >= teile[t].length) { t++; p = 0; breit = teile[t][p++] & 1 } s += String.fromCharCode(breit ? teile[t][p] | teile[t][p + 1] << 8 : teile[t][p]); p += breit ? 2 : 1; n-- }
    for (let k = 4 * lauf + ext; k > 0; k--) b();
    erg.push(s);
  }
  return erg;
}
export function blatt(u) {
  if (!istXls(u)) throw new Error(FEHL);
  const w = strom(u), d = new DataView(w.buffer, w.byteOffset, w.byteLength), zeilen = [], setze = (z, s, x) => { (zeilen[z] ??= [])[s] = x };
  const rk = n => { const h = new DataView(new ArrayBuffer(8)); let x; if (n & 2) x = n >> 2; else { h.setUint32(4, n & 0xFFFFFFFC, true); x = h.getFloat64(0, true) } return n & 1 ? x / 100 : x };
  let sst = [], start = null, ab1904 = false;
  const lies = (p, f) => { while (p + 4 <= w.length) { const a = d.getUint16(p, true), n = d.getUint16(p + 2, true); if (f(a, p + 4, n) === false) return; p += 4 + n } };
  let sammeln = null;
  lies(0, (a, p, n) => {
    if (a !== 0x3C && sammeln) { sst = texte(sammeln); sammeln = null }
    if (a === 0x2F) throw new Error("Diese Excel-Datei ist mit einem Kennwort geschützt.");
    if (a === 0x85 && start == null && !w[p + 5]) start = d.getUint32(p, true);
    if (a === 0x22) ab1904 = !!d.getUint16(p, true);
    if (a === 0xFC) sammeln = [w.subarray(p, p + n)]; else if (a === 0x3C && sammeln) sammeln.push(w.subarray(p, p + n));
    if (a === 0x0A) return false;
  });
  if (start == null) throw new Error(FEHL);
  lies(start, (a, p, n) => {
    const z = n >= 4 ? d.getUint16(p, true) : 0, s = n >= 4 ? d.getUint16(p + 2, true) : 0;
    if (a === 0xFD) setze(z, s, sst[d.getUint32(p + 6, true)]);
    else if (a === 0x203 || a === 0x06 && d.getUint16(p + 12, true) !== 0xFFFF) setze(z, s, d.getFloat64(p + 6, true));
    else if (a === 0x27E) setze(z, s, rk(d.getInt32(p + 6, true)));
    else if (a === 0xBD) for (let i = 0; 4 + 6 * i + 6 <= n - 2; i++) setze(z, s + i, rk(d.getInt32(p + 4 + 6 * i + 2, true)));
    else if (a === 0x204) { const k = d.getUint16(p + 6, true), br = w[p + 8] & 1; let x = ""; for (let i = 0; i < k; i++) x += String.fromCharCode(br ? d.getUint16(p + 9 + 2 * i, true) : w[p + 9 + i]); setze(z, s, x) }
    if (a === 0x0A) return false;
  });
  return {zeilen: Array.from(zeilen, z => Array.from(z || [], x => x ?? "")), ab1904};
}
