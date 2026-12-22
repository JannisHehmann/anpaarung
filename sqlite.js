// Liest die Sicherungsdatei (.db) der PC-Version direkt im Browser. Nur lesen, nur ganze Tabellen, ohne Fremdbibliothek.
export const istSqlite = u => u.length > 100 && new TextDecoder().decode(u.subarray(0, 15)) === "SQLite format 3";

export function tabellen(u) {
  const v = new DataView(u.buffer, u.byteOffset, u.byteLength), td = new TextDecoder(), kaputt = () => { throw new Error("Die Datei ist unvollständig oder beschädigt. Bitte noch einmal übertragen.") };
  if (!istSqlite(u)) kaputt();
  const gr = v.getUint16(16) === 1 ? 65536 : v.getUint16(16), nutz = gr - u[20], seiten = v.getUint32(28);
  if (v.getUint32(56) !== 1) throw new Error("Unbekannte Zeichenkodierung in der Datei");
  if (seiten * gr > u.length) kaputt();
  const varint = p => { let x = 0; for (let i = 0; i < 8; i++) { const b = u[p + i]; x = x * 128 + (b & 127); if (b < 128) return [x, p + i + 1] } return [x * 256 + u[p + 8], p + 9] };

  function satz(p, len) {           // vollständiger Inhalt eines Satzes, auch über Folgeseiten
    const max = nutz - 35;
    if (len <= max) return u.subarray(p, p + len);
    const min = Math.floor((nutz - 12) * 32 / 255) - 23, k = min + (len - min) % (nutz - 4), hier = k <= max ? k : min, aus = new Uint8Array(len);
    aus.set(u.subarray(p, p + hier));
    let da = hier, s = v.getUint32(p + hier);
    while (da < len) {
      if (!s || s > seiten) kaputt();
      const a = (s - 1) * gr, n = Math.min(nutz - 4, len - da);
      aus.set(u.subarray(a + 4, a + 4 + n), da); da += n; s = v.getUint32(a);
    }
    return aus;
  }
  function felder(b, rowid) {
    const d = new DataView(b.buffer, b.byteOffset, b.byteLength), lies = p => { let x = 0; for (let i = 0; i < 8; i++) { const c = b[p + i]; x = x * 128 + (c & 127); if (c < 128) return [x, p + i + 1] } return [x * 256 + b[p + 8], p + 9] };
    let [kopf, p] = lies(0), q = kopf; const aus = [];
    while (p < kopf) {
      let t; [t, p] = lies(p);
      const n = [0, 1, 2, 3, 4, 6, 8, 8, 0, 0][t] ?? Math.floor(t / 2) - 6;
      if (t === 0) aus.push(null);
      else if (t < 7) { let x = d.getInt8(q); for (let i = 1; i < n; i++) x = x * 256 + b[q + i]; aus.push(x) }
      else if (t === 7) aus.push(d.getFloat64(q));
      else if (t < 10) aus.push(t - 8);
      else aus.push(t % 2 ? td.decode(b.subarray(q, q + n)) : b.slice(q, q + n));
      q += n;
    }
    return [aus, rowid];
  }
  function lauf(seite, fn, tiefe = 0) {
    if (!seite || seite > seiten || tiefe > 40) kaputt();
    const a = (seite - 1) * gr, k = a + (seite === 1 ? 100 : 0), art = u[k], n = v.getUint16(k + 3);
    if (art === 5) {
      for (let i = 0; i < n; i++) lauf(v.getUint32(a + v.getUint16(k + 12 + 2 * i)), fn, tiefe + 1);
      lauf(v.getUint32(k + 8), fn, tiefe + 1);
    } else if (art === 13) for (let i = 0; i < n; i++) {
      let p = a + v.getUint16(k + 8 + 2 * i), len, id;
      [len, p] = varint(p); [id, p] = varint(p);
      fn(...felder(satz(p, len), id));
    } else kaputt();
  }
  function spalten(sql) {
    const innen = sql.slice(sql.indexOf("(") + 1, sql.lastIndexOf(")")), aus = [];
    let tief = 0, wort = "";
    for (const c of innen + ",") { if (c === "(") tief++; if (c === ")") tief--; if (c === "," && !tief) { aus.push(wort.trim()); wort = "" } else wort += c }
    return aus.filter(x => !/^(PRIMARY|CHECK|UNIQUE|FOREIGN|CONSTRAINT)\b/i.test(x)).map(x => ({name: x.split(/\s/)[0].replace(/["`[\]]/g, ""), id: /INTEGER PRIMARY KEY/i.test(x)}));
  }
  const plan = new Map();
  lauf(1, f => { if (f[0] === "table") plan.set(f[1], [f[3], f[4]]) });
  return {
    hat: t => plan.has(t),
    zeilen(t) {
      if (!plan.has(t)) return [];
      const [wurzel, sql] = plan.get(t), sp = spalten(sql), aus = [];
      lauf(wurzel, (f, id) => { const z = {}; sp.forEach((s, i) => z[s.name] = s.id ? id : f[i] ?? null); aus.push(z) });
      return aus;
    }
  };
}
