// costos-calc.js — (dic 2026, v84) ALMACÉN Y COSTOS: cálculo puro (sin Firebase ni DOM).
// Lo usa costos.html y las pruebas (t_costos.js).
//
// Cada mes finanzas manda el conteo del almacén en Excel (Spare_Parts_AAAAMM.xlsx:
// DESCRIPTION, LOCATION, UNIT, SYSTEM QTY, PHYSICAL QTY, DIFFERENCE, AVG COST). El reporte no
// trae código: solo descripción. Aquí se lee, se une con los repuestos de cada máquina y se
// calcula estado, consumo, compra y el costo de los repuestos que usó cada trabajo.
//
//  leerReporte(filas, archivo)   → { items, mes, avisos: [{t, n}] }   filas = matriz de celdas de la hoja (t lleva {n})
//  unir(reps, items, decisiones)  → Map repKey → { k, tipo, seguro }
//  consumoMensual(reportes)       → Map itemK → consumo promedio por mes (baja del sistema entre reportes)
//  resumen(reps, items, uniones, consumo, opciones) → productos con estado, mínimo, compra y valor
//  costoTrabajos(ots, reps, items, uniones, areaDe) → costo de repuestos por trabajo, máquina y área
(function (raiz) {
  'use strict';
  const sinAc = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '');
  // descripción normalizada = clave del producto (el reporte no trae código)
  const normD = s => sinAc(s).toUpperCase().replace(/[×]/g, 'X').replace(/\s+/g, ' ').trim();
  const compacto = s => normD(s).replace(/[^A-Z0-9]/g, '');
  const num = v => {
    if (v === null || v === undefined || v === '') return null;
    if (typeof v === 'number') return isFinite(v) ? v : null;
    let s = String(v).trim().replace(/[\s$]/g, '').replace(/^RD/i, '');
    if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, '');
    // punto de miles solo si no hay duda (1.250,50 o 1.250.000): "12.345" es un decimal
    else if (/^-?\d{1,3}(\.\d{3})+,\d+$/.test(s) || /^-?\d{1,3}(\.\d{3}){2,}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^-?\d+,\d+$/.test(s)) s = s.replace(',', '.');
    const n = Number(s); return isFinite(n) ? n : null;
  };
  const r2 = x => Math.round(x * 100) / 100;

  // ══ 1. LEER EL REPORTE ══
  // Encabezados reconocidos (inglés del reporte de finanzas o español del conteo de almacén).
  const COLS = {
    d: /^(DESCRIPTION|DESCRIPCION|PRODUCTO|ITEM|ARTICULO)$/,
    l: /^(LOCATION|UBICACION)$/,
    u: /^(UNIT|UNIDAD|UOM)$/,
    s: /^(SYSTEM QTY|SISTEMA|CANT\.? SISTEMA|EXISTENCIA SISTEMA)$/,
    f: /^(PHYSICAL QTY|FISICO|CANT\.? FISICA|CANTIDAD|QTY|CONTEO)$/,
    c: /^(AVG COST|AVERAGE COST|COSTO PROMEDIO|COSTO PROM\.?|COSTO|COSTO UNITARIO|UNIT COST)$/,
  };
  function mesDeArchivo(nombre) {
    const m = String(nombre || '').match(/(20\d{2})[-_. ]?(0[1-9]|1[0-2])(?:[-_. ]?(?:0[1-9]|[12]\d|3[01]))?(?!\d)/);
    return m ? m[1] + '-' + m[2] : '';
  }
  function leerReporte(filas, archivo) {
    const avisos = [];
    filas = Array.isArray(filas) ? filas : [];
    let h = -1, col = null;
    for (let i = 0; i < Math.min(filas.length, 30) && h < 0; i++) {
      const enc = (filas[i] || []).map(x => normD(x).replace(/\s*\(.*\)$/, ''));
      const c = {};
      Object.keys(COLS).forEach(k => { const j = enc.findIndex(x => COLS[k].test(x)); if (j >= 0) c[k] = j; });
      if (c.d !== undefined && (c.f !== undefined || c.s !== undefined)) { h = i; col = c; }
    }
    if (h < 0) return { items: [], mes: mesDeArchivo(archivo), avisos: [{ t: 'No se encontró la fila de encabezados (DESCRIPTION y PHYSICAL QTY o CANTIDAD).' }] };
    if (col.c === undefined) avisos.push({ t: 'El reporte no trae costo: se guardan solo cantidades.' });
    const porK = new Map();
    let sinDesc = 0, costoRaro = 0;
    for (let i = h + 1; i < filas.length; i++) {
      const f = filas[i] || [];
      const d = String(f[col.d] == null ? '' : f[col.d]).replace(/\s+/g, ' ').trim();
      const vals = ['s', 'f', 'c'].map(k => col[k] !== undefined ? num(f[col[k]]) : null);
      if (!d) { if (vals.some(v => v !== null)) sinDesc++; continue; }
      if (/^(TOTAL|GRAND TOTAL|TOTALES)\b/i.test(d)) continue;
      let [s, fi, c] = vals;
      if (fi === null) fi = s;              // sin físico: vale el sistema
      if (col.s === undefined) s = fi;      // conteo sin columna de sistema
      if (c !== null && c <= 1) { costoRaro++; c = null; }
      const k = normD(d.slice(0, 160)); // clave = descripción guardada (las reglas aceptan hasta 200)
      const it = porK.get(k);
      if (it) { // mismo producto dos veces: se suman las cantidades
        it.s = it.s === null && s === null ? null : r2((it.s || 0) + (s || 0));
        it.f = it.f === null && fi === null ? null : r2((it.f || 0) + (fi || 0));
        if (c !== null) it.c = c;
        it.n++;
      } else porK.set(k, { k, d: d.slice(0, 160), l: col.l !== undefined ? String(f[col.l] || '').trim().slice(0, 40) : '', u: col.u !== undefined ? String(f[col.u] || '').trim().slice(0, 12) : '', s, f: fi, c, n: 1 });
    }
    const items = [...porK.values()];
    const rep = items.filter(x => x.n > 1).length;
    if (rep) avisos.push({ t: '{n} productos aparecen más de una vez: se sumaron sus cantidades.', n: rep });
    if (sinDesc) avisos.push({ t: '{n} filas con números pero sin descripción: no se guardaron.', n: sinDesc });
    if (costoRaro) avisos.push({ t: '{n} productos con costo 0 o 1: se dejaron sin costo.', n: costoRaro });
    items.forEach(x => { delete x.n; });
    return { items, mes: mesDeArchivo(archivo), avisos };
  }

  // ══ 2. UNIR REPUESTOS DE LA APP CON PRODUCTOS DEL ALMACÉN ══
  // Clase de pieza: una medida (35x52x10) solo vale entre piezas de la misma clase.
  const CLASES = { bear: /RODAM|BEARING|BALERO|CHUMAC|COJINETE/, seal: /RETEN|SELLO|O-?RING|SEAL|EMPAQUE|JUNTA/, res: /RESIST|HEATER/, belt: /CORREA|BANDA|FAJA|BELT/ };
  const claseDe = s => new Set(Object.keys(CLASES).filter(c => CLASES[c].test(s)));
  const ES_BEAR = /^\W*(RODAMIENTO|BEARING|BALERO|COJINETE|CHUMACERA)/; // el repuesto ES un rodamiento (no "rueda con rodamiento")
  const UNIDAD = /^\d+(\.\d+)?(KW|HP|W|V|VAC|VDC|A|MM|CM|M|MTS|KG|G|GAL|L|HZ|RPM)$/;
  // datos de placa o de material que no identifican la pieza (IP65, DC24V, SS304, PN63…)
  const NO_CODIGO = /^(IP\d{2}|[AD]C\d+V?|\d+V[AD]C|(SS|AISI)?3\d{2}L?|PN\d{1,3}|NPT\d*|BSP\d*|M\d{1,2}|DN\d{1,3}|NEMA\d+)$/;
  const sinX = s => s.replace(/(\d)X(\d)/g, '$1$2'); // 40X50 = 4050 (unos escriben la X, otros no)
  const DIM = /(\d+(?:\.\d+)?)\s*X\s*(\d+(?:\.\d+)?)/;
  const dims = s => { const m = s.match(DIM); return m ? [m[1], m[2]].sort().join('x') : null; };
  const potencia = s => { const m = s.match(/(\d+(?:\.\d+)?)\s*(KW|K|W)\b/); return m ? Math.round(Number(m[1]) * (m[2] === 'W' ? 1 : 1000)) : null; };
  const numeros = s => s.match(/\d+(?:\.\d+)?/g) || [];
  const esMedida = t => /^\D*\d+(\.\d+)?\s*X\s*\d+(\.\d+)?(\s*X\s*\d+(\.\d+)?)?\s*(MM)?$/.test(t);

  function indexar(items) {
    return items.map(it => { const n = normD(it.d), c = compacto(it.d); return { it, n, c, cx: sinX(c), cl: claseDe(n), w: potencia(n), dm: dims(n), nums: numeros(n) }; });
  }
  // el código aparece entero (no pegado a otros dígitos) en el texto
  function contiene(h, v) {
    for (let p = h.indexOf(v); p >= 0; p = h.indexOf(v, p + 1)) {
      if (!(/\d/.test(h[p - 1] || '') && /\d/.test(v[0])) && !/\d/.test(h[p + v.length] || '')) return true;
    }
    return false;
  }
  const aparece = (x, v) => contiene(x.c, v) || contiene(x.cx, sinX(v));
  const codigosDe = m => normD(m).split(/\s*[\/;,]\s*|\s+\+\s+|\s+O\s+|\s+(?=[A-Z]{2,}\d)/).map(t => t.trim()).filter(Boolean);

  // Candidatos de un repuesto, con el tipo de unión. `seguro` = no hace falta confirmar.
  function candidatos(rep, IX) {
    const nombre = normD(rep.r), cod = normD(rep.m), cl = claseDe(nombre), esBear = ES_BEAR.test(nombre);
    const out = new Map();
    // si el mismo producto aparece por dos caminos, vale el más fuerte (seguro gana)
    const add = (x, tipo, seguro) => { const o = out.get(x.it.k); if (!o || (seguro && !o.seguro)) out.set(x.it.k, { k: x.it.k, tipo, seguro }); };
    const compatible = x => !esBear || x.cl.has('bear');
    codigosDe(rep.m).forEach(t => {
      const ct = t.replace(/[^A-Z0-9]/g, '');
      if (ct.length < 4 || !/\d/.test(ct) || UNIDAD.test(ct) || NO_CODIGO.test(ct)) return;
      if (esMedida(t)) { // medida (35x52x10): mismos números y misma clase de pieza
        const ns = numeros(t);
        IX.forEach(x => { if ([...cl].some(c => x.cl.has(c)) && ns.every(v => x.nums.includes(v))) add(x, 'Medida', false); });
        return;
      }
      const solo = /^\d{4,5}[A-Z]{0,4}$/.test(ct); // 6205 suelto: solo rodamientos
      const exactos = IX.filter(x => aparece(x, ct) && compatible(x) && (!solo || x.cl.has('bear')));
      exactos.forEach(x => add(x, 'Código', true));
      if (exactos.length) return;
      // variantes: sin la letra final (SDAJ40X50-30SB ≈ SDAJ40X50-30S) o una parte del código (SSR-RAM1A60D50)
      const vars = new Set();
      const t2 = ct.replace(/[A-Z]{1,2}$/, ''); if (t2.length >= 6 && /[A-Z]/.test(t2)) vars.add(t2);
      t.split(/[\s-]+/).forEach(p => { const cp = p.replace(/[^A-Z0-9]/g, ''); if (cp.length >= 6 && /[A-Z]/.test(cp) && /\d/.test(cp) && cp !== ct) vars.add(cp); });
      vars.forEach(v => IX.forEach(x => { if (aparece(x, v) && compatible(x)) add(x, 'Código parecido', false); }));
    });
    // resistencias: mismas medidas y misma potencia
    const t = nombre + ' ' + cod;
    if (claseDe(t).has('res')) {
      const d = dims(t), w = potencia(t);
      if (d && w) IX.forEach(x => { if (x.cl.has('res') && x.dm === d && x.w === w) add(x, 'Medida y potencia', true); });
    }
    // rodamiento sin código que coincida: su número de serie (Rodamiento 6006 ZZ C3)
    if (esBear && !out.size) (t.match(/\b\d{4,5}\b/g) || []).forEach(nm => IX.forEach(x => { if (x.cl.has('bear') && contiene(x.n, nm)) add(x, 'Rodamiento parecido', false); }));
    return [...out.values()];
  }

  // Los candidatos no dependen de las decisiones: se calculan una vez por reporte (cada ✓/✗ es instantáneo).
  const _cache = new WeakMap();
  function candidatosCache(items) {
    let c = _cache.get(items);
    if (!c) { c = { IX: indexar(items), porRep: new Map() }; _cache.set(items, c); }
    return rep => { const key = rep.r + '\u0001' + rep.m; if (!c.porRep.has(key)) c.porRep.set(key, candidatos(rep, c.IX)); return c.porRep.get(key); };
  }

  // reps = filas de VTRepuestos.aplanar (eqId, id, r, m, …)
  // decisiones = { [repKey]: { k, rechazadas: [k], ninguno } }   (/almacen_uniones)
  //   k = "este repuesto es el producto k" (confirmado o elegido a mano) · rechazadas = "no es este"
  //   ninguno = "no está en el almacén"
  const repKey = x => x.eqId + '__' + (x.id || '');
  function unir(reps, items, decisiones) {
    decisiones = decisiones || {};
    const porK = new Map(items.map(i => [i.k, i])), cand = candidatosCache(items);
    const res = new Map();
    (reps || []).forEach(x => {
      if (!x.id) return;
      const rk = repKey(x), dec = decisiones[rk] || {};
      if (dec.ninguno) return;
      if (dec.k && porK.has(dec.k)) { res.set(rk, { k: dec.k, tipo: 'Confirmado', seguro: true, cands: [dec.k] }); return; }
      const no = new Set(dec.rechazadas || []);
      const cs = cand(x).filter(c => !no.has(c.k));
      if (!cs.length) return;
      const seg = cs.filter(c => c.seguro), elegido = seg[0] || cs[0];
      res.set(rk, { k: elegido.k, tipo: elegido.tipo, seguro: !!elegido.seguro && seg.length === 1, cands: cs.map(c => c.k) });
    });
    return res;
  }

  // ══ 3. CONSUMO: lo que bajó el sistema de un reporte al siguiente ══
  // reportes = [{ mes:'2026-10', items }] en cualquier orden. Si subió (entró compra) ese mes no cuenta.
  function consumoMensual(reportes) {
    const ord = (reportes || []).filter(r => r && r.mes && Array.isArray(r.items)).slice().sort((a, b) => a.mes.localeCompare(b.mes));
    const acc = new Map(); // k → [suma, meses]
    const meses = (a, b) => { const [ya, ma] = a.split('-').map(Number), [yb, mb] = b.split('-').map(Number); return Math.max(1, (yb - ya) * 12 + mb - ma); };
    for (let i = 1; i < ord.length; i++) {
      const ant = new Map(ord[i - 1].items.map(x => [x.k, x])), gap = meses(ord[i - 1].mes, ord[i].mes);
      ord[i].items.forEach(x => {
        const a = ant.get(x.k); if (!a) return;
        const qa = a.s ?? a.f, qb = x.s ?? x.f;
        if (qa == null || qb == null) return;
        const v = acc.get(x.k) || [0, 0];
        if (qb <= qa) { v[0] += qa - qb; v[1] += gap; } // dos meses sin reporte: la baja se reparte
        acc.set(x.k, v);
      });
    }
    const out = new Map();
    acc.forEach(([s, n], k) => { if (n) out.set(k, r2(s / n)); });
    return out;
  }

  // ══ 4. RESUMEN POR PRODUCTO ══
  // Un mismo producto puede servir a varias máquinas (el taco de los 12 telares): se agrupa.
  // Mínimo = el mayor mínimo de sus repuestos o, con consumo, consumo diario × días de entrega × 1.5
  //   (el mayor de los dos). Máximo = el mayor máximo de sus repuestos; si no hay o es menor que el
  //   mínimo, 2 × mínimo (o mínimo + un mes de consumo, si es más). Comprar = hasta el máximo.
  const ORDEN_EST = ['sin', 'bajo', 'nomin', 'ok', 'nodata'];
  const positivos = a => a.filter(v => v != null && v > 0);
  function resumen(reps, items, uniones, consumo, op) {
    const LT = (op && op.diasEntrega) || 30;
    const porK = new Map(items.map(i => [i.k, i]));
    const g = new Map();
    (reps || []).forEach(x => {
      const u = uniones.get(repKey(x)), it = u && porK.get(u.k); if (!it) return;
      if (!g.has(u.k)) g.set(u.k, { it, reps: [], seguro: true });
      const p = g.get(u.k); p.reps.push(x); if (!u.seguro) p.seguro = false;
    });
    return [...g.values()].map(({ it, reps: rs, seguro }) => {
      const q = it.f, mins = positivos(rs.map(x => x.min)), maxs = positivos(rs.map(x => x.max)), tes = positivos(rs.map(x => x.te));
      const cm = (consumo && consumo.get(it.k)) || null, lt = tes.length ? Math.max(...tes) : LT;
      const minApp = mins.length ? Math.max(...mins) : null, minCalc = cm ? Math.ceil(cm / 30 * lt * 1.5) : null;
      const min = minCalc !== null ? Math.max(minCalc, minApp || 0) : minApp;
      const maxApp = maxs.length ? Math.max(...maxs) : null;
      const max = min === null ? null : maxApp !== null && maxApp >= min ? maxApp : Math.max(min * 2, min + (cm || 0));
      const est = q == null ? 'nodata' : q <= 0 ? 'sin' : min === null ? 'nomin' : q < min ? 'bajo' : 'ok';
      const comprar = est === 'sin' || est === 'bajo' ? (max === null ? null : Math.ceil(max - Math.max(q, 0))) : 0;
      return { k: it.k, d: it.d, l: it.l, u: it.u, sis: it.s, fis: it.f, q, c: it.c, valorStock: it.c && q > 0 ? r2(it.c * q) : null,
        reps: rs, maquinas: [...new Set(rs.map(x => x.eq))], seguro, consumo: cm, diasEntrega: lt, minApp, minCalc, min, max, est, comprar,
        valor: it.c && comprar ? r2(comprar * it.c) : null };
    }).sort((a, b) => ORDEN_EST.indexOf(a.est) - ORDEN_EST.indexOf(b.est) || (b.valor || 0) - (a.valor || 0) || a.d.localeCompare(b.d));
  }
  // Valor en almacén de cada máquina: stock × costo de cada producto unido a sus repuestos.
  // Un producto que usan varias máquinas se reparte por partes iguales (así la suma de todas
  // las máquinas da el valor real del almacén, sin contar dos veces).
  function valorPorMaquina(reps, items, uniones) {
    const porK = new Map(items.map(i => [i.k, i])), maqDe = new Map();
    (reps || []).forEach(x => { const u = uniones.get(repKey(x)); if (!u || !porK.has(u.k)) return; if (!maqDe.has(u.k)) maqDe.set(u.k, new Set()); maqDe.get(u.k).add(x.eqId); });
    const out = new Map();
    maqDe.forEach((eqs, k) => {
      const it = porK.get(k), v = it.c && it.f > 0 ? it.c * it.f / eqs.size : 0;
      eqs.forEach(id => { const o = out.get(id) || { valor: 0, productos: 0, compartidos: 0 }; o.valor = r2(o.valor + v); o.productos++; if (eqs.size > 1) o.compartidos++; out.set(id, o); });
    });
    return out;
  }
  function diferencias(items) {
    return (items || []).filter(x => x.s != null && x.f != null && x.s !== x.f)
      .map(x => ({ ...x, dif: r2(x.f - x.s), valorDif: x.c ? r2((x.f - x.s) * x.c) : null }))
      .sort((a, b) => Math.abs(b.valorDif || 0) - Math.abs(a.valorDif || 0));
  }
  function totales(items) {
    let valor = 0, conCosto = 0;
    (items || []).forEach(x => { if (x.c && x.f > 0) { valor += x.c * x.f; conCosto++; } });
    return { productos: (items || []).length, conCosto, valor: r2(valor) };
  }

  // El conteo de almacén a veces trae costo 0 o 1 (se deja vacío). Se completa con el último
  // costo conocido de los reportes anteriores; `cMes` dice de qué mes salió.
  function completarCostos(actual, anteriores) {
    const ord = (anteriores || []).filter(r => r && r.mes && Array.isArray(r.items) && r.mes < actual.mes).sort((a, b) => b.mes.localeCompare(a.mes));
    return (actual.items || []).map(x => {
      if (x.c) return { ...x, cMes: actual.mes };
      for (const r of ord) { const p = r.items.find(y => y.k === x.k && y.c); if (p) return { ...x, c: p.c, cMes: r.mes }; }
      return { ...x, cMes: '' };
    });
  }

  // ══ 5. COSTO DE LOS REPUESTOS DE CADA TRABAJO ══
  // Mismo criterio que Rentabilidad: sin anuladas, y un aviso (operador, QR, checklist) solo si se completó.
  const hecha = o => o.estado !== 'anulada' && !(['operador', 'checklist', 'qr'].includes(o.origen) && o.estado !== 'completada');
  // ots = [{ id, FOLIO, FECHA, EQUIPO, equipoId, LINEA_EQUIPO, REPUESTOS: [{codigo, descripcion, cantidad}] }]
  // Precio: 1) el repuesto de esa máquina con ese código ya unido al almacén; 2) el código o la
  // descripción buscados directo en el reporte. Sin precio queda en "sin costo".
  function costoTrabajos(ots, reps, items, uniones, areaDe) {
    const porK = new Map(items.map(i => [i.k, i])), cand = candidatosCache(items);
    const repsPorEq = new Map();
    (reps || []).forEach(x => { if (!repsPorEq.has(x.eqId)) repsPorEq.set(x.eqId, []); repsPorEq.get(x.eqId).push(x); });
    const buscar = (eqId, codigo, desc) => {
      const cc = compacto(codigo), cd = normD(desc);
      const lista = repsPorEq.get(eqId) || [];
      const rep = lista.find(x => cc && compacto(x.m) === cc) || lista.find(x => normD(x.r) === cd && cd);
      const u = rep && uniones.get(repKey(rep));
      if (u && porK.get(u.k)) return { it: porK.get(u.k), como: 'Repuesto de la máquina' };
      const cs = cand({ r: desc || '', m: codigo || '' }).filter(c => c.seguro);
      if (cs.length === 1) return { it: porK.get(cs[0].k), como: 'Código en el almacén' };
      const exacto = porK.get(cd); if (exacto) return { it: exacto, como: 'Misma descripción' };
      return null;
    };
    const trabajos = [], sinCosto = [];
    (ots || []).forEach(o => {
      if (!hecha(o)) return;
      const lista = Array.isArray(o.REPUESTOS) ? o.REPUESTOS : [];
      if (!lista.length) return;
      let total = 0; const lineas = [];
      lista.forEach(r => {
        const cant = num(r.cantidad) || 0, b = buscar(o.equipoId, r.codigo, r.descripcion);
        const c = b && b.it.c ? b.it.c : null;
        const sub = c !== null ? r2(c * cant) : null;
        if (sub !== null) total += sub; else sinCosto.push({ ot: o, r });
        lineas.push({ codigo: r.codigo || '', desc: r.descripcion || '', cant, producto: b ? b.it.d : '', como: b ? b.como : '', costo: c, sub });
      });
      trabajos.push({ id: o.id, folio: o.FOLIO || o.folio || '', fecha: o.FECHA || '', equipo: o.EQUIPO || '', equipoId: o.equipoId || '', area: (areaDe && areaDe(o)) || o.LINEA_EQUIPO || '', tipo: o.TIPO_MANTENIMIENTO || '', total: r2(total), lineas, completo: lineas.every(l => l.sub !== null) });
    });
    const agrupar = f => { const m = new Map(); trabajos.forEach(t => { const k = f(t) || '—'; const v = m.get(k) || { k, n: 0, total: 0 }; v.n++; v.total = r2(v.total + t.total); m.set(k, v); }); return [...m.values()].sort((a, b) => b.total - a.total); };
    return { trabajos: trabajos.sort((a, b) => b.total - a.total), porEquipo: agrupar(t => t.equipo), porArea: agrupar(t => t.area), porTipo: agrupar(t => t.tipo), total: r2(trabajos.reduce((s, t) => s + t.total, 0)), sinCosto };
  }

  const api = { valorPorMaquina, completarCostos, normD, compacto, num, mesDeArchivo, leerReporte, candidatos: (rep, items) => candidatosCache(items)(rep), unir, repKey, consumoMensual, resumen, diferencias, totales, costoTrabajos };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  raiz.VTCostos = api;
})(typeof window !== 'undefined' ? window : globalThis);
