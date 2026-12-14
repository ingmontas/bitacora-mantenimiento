// direccion-calc.js — (dic 2026, v87) REPORTE DE DIRECCIÓN: cálculo puro (sin Firebase ni DOM).
// Una página al mes para la gerencia: paro, disponibilidad de equipos A, preventivo,
// costos, riesgos, equipo humano y calidad de los datos. Lo usan direccion.html y t_direccion.js.
//
// Los minutos son los de la Bitácora: TOTAL_MIN_MAQUINA (máquina parada) y TOTAL_MIN_TECNICO
// (horas hombre), los mismos que usa Análisis. Las OT anuladas no cuentan.
(function (raiz) {
  'use strict';
  const sinAc = s => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '');
  const N = v => { const x = Number(v); return isFinite(x) && x > 0 ? x : 0; };
  const r1 = x => Math.round(x * 10) / 10;

  // ── Áreas del reporte: el mismo nombre aunque se haya escrito distinto ──
  // ("Reciclaje - Planta 2" = Reciclaje, "Montacarga" = Montacargas…). Solo para agrupar aquí;
  // no cambia lo guardado.
  const AREAS = [
    ['Coating', /COATING|LAMINAD/], ['Tape-Line', /TAPE|CINTA|EXTRUSORA DE PLASTICO|ESTIRAMIENTO|EMBOBINADOR/], ['PE-Film', /PE-?\s?FILM|PELICULA|SYNCRO/],
    ['Reciclaje', /RECICL|KITECH|PELETIZ/], ['Weaving', /WEAVING|TELAR|FILLER|FIRE COLL|FILL COLL/], ['Valve Assembly', /VALVE|VALVULA/],
    ['Confección / Costura', /COSTURA|CONFECCION|CORTE|ENSAMBLE|PLANTA [34]|JUKI|ORSAN|GUR-?IS|SESVEREN|MINGSHUN|SOLDADORA|DIMENSIONADORA/],
    ['Montacargas', /MONTACARGA|TRANSPALETA/],
    ['Servicios', /COMPRESOR|CHILLER|TRANSFORMADOR|GENERADOR|AGUA|ELECTRIC|INVERSOR|SECADOR|PACA|COMPACTADORA|FLEJADORA|OFICINA|AREA COMUN|TALLER|ESTRUCTURA|ALMACEN|LABORATORIO|BASCULA|TRANSPORTE|JEEPETA/],
  ];
  function areaDe(...textos) {
    for (const t of textos) {
      const s = sinAc(t).toUpperCase(); if (!s.trim()) continue;
      for (const [nombre, re] of AREAS) if (re.test(s)) return nombre;
    }
    // sin regla para este nombre: el área tal como está escrita (otra planta, área nueva)
    const otro = textos.map(t => String(t || '').trim()).find(t => t && !SIN_EQUIPO.test(t));
    return otro || 'Sin área';
  }
  const SIN_EQUIPO = /^\s*(\?|1|-|n\/?a|sin equipo|)\s*$/i;

  // ── Filas: una por OT, con su máquina, área y criticidad ──
  // eqs = documentos de /equipos (id, nombre, localidad, tipoMaquina, criticidad)
  function filas(ots, eqs) {
    const porId = new Map((eqs || []).map(e => [e.id, e]));
    // misma clave que fbEquipoKey: sin acentos, sin mayúsculas y sin espacios
    const clave = s => sinAc(s).toLowerCase().replace(/\s+/g, '');
    const porNombre = new Map((eqs || []).map(e => [clave(e.nombre), e]));
    // Mismas OTs que Análisis: fuera las anuladas y los avisos (operador, QR, checklist) sin completar;
    // y una sola vez cada número de OT (el documento de id menor, como Análisis).
    const vistos = new Set();
    return (ots || []).filter(o => o && o.estado !== 'anulada' && !(['operador', 'qr', 'checklist'].includes(o.origen) && o.estado !== 'completada')
      && /^20\d\d-\d\d-\d\d/.test(String(o.FECHA || '')))
      .sort((a, b) => String(a.id || '').localeCompare(String(b.id || '')))
      .filter(o => { const k = String(o.Title || o.id || '').trim(); if (!k) return true; if (vistos.has(k)) return false; vistos.add(k); return true; })
      .map(o => {
      const nom = String(o.EQUIPO || o.equipoNombre || '').trim();
      const e = porId.get(o.equipoId) || porNombre.get(clave(nom));
      const tipo = String(o.TIPO_MANTENIMIENTO || '').trim().toLowerCase();
      return {
        id: o.id, folio: o.folio || o.Title || o.id, fecha: String(o.FECHA).slice(0, 10), mes: String(o.FECHA).slice(0, 7),
        tipo: tipo === 'proyecto' || o.tipoReporte === 'proyecto' ? 'proy' : tipo === 'correctivo' ? 'corr' : tipo === 'preventivo' || tipo === 'predictivo' ? 'prev' : 'otro',
        minMaq: N(o.TOTAL_MIN_MAQUINA), minTec: N(o.TOTAL_MIN_TECNICO),
        eqId: e ? e.id : '', equipo: e ? e.nombre : nom, sinEquipo: !e && SIN_EQUIPO.test(nom),
        area: e ? areaDe(e.localidad, e.nombre, e.tipoMaquina) : areaDe(o.LINEA_EQUIPO, nom, o.TIPO_MAQUINA),
        crit: e && ['A', 'B', 'C'].includes(e.criticidad) ? e.criticidad : '',
        tecnicos: String(o.TECNICOS || o.asignadoA || '').split(',').map(x => x.trim()).filter(Boolean),
        estado: o.estado || '', origen: o.origen || '', repuestos: Array.isArray(o.REPUESTOS) ? o.REPUESTOS.length : 0,
        clasificado: !!tipo && tipo !== 'sin clasificar',
      };
    });
  }

  const mesesAntes = (mes, n) => { const [y, m] = mes.split('-').map(Number); const out = []; for (let i = n - 1; i >= 0; i--) { const d = new Date(y, m - 1 - i, 1); out.push(d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0')); } return out; };
  const diasMes = mes => { const [y, m] = mes.split('-').map(Number); return new Date(y, m, 0).getDate(); };

  // ── Resumen de un mes ──
  function mes(F, m, nA) {
    const L = F.filter(f => f.mes === m), corr = L.filter(f => f.tipo === 'corr'), prev = L.filter(f => f.tipo === 'prev');
    const minParo = corr.reduce((s, f) => s + f.minMaq, 0);
    const corrA = corr.filter(f => f.crit === 'A'), minParoA = corrA.reduce((s, f) => s + f.minMaq, 0);
    const conMin = corr.filter(f => f.minMaq > 0);
    const dispA = nA ? Math.max(0, 1 - minParoA / (nA * diasMes(m) * 1440)) * 100 : null; // 24 h, todo el mes
    return {
      mes: m, ots: L.length, corr: corr.length, prev: prev.length, horasParo: r1(minParo / 60), horasParoA: r1(minParoA / 60),
      mttrH: conMin.length ? r1(minParo / conMin.length / 60) : null, horasTec: r1(L.reduce((s, f) => s + f.minTec, 0) / 60),
      pctPrev: corr.length + prev.length ? Math.round(prev.length / (corr.length + prev.length) * 100) : null, dispA: dispA === null ? null : Math.round(dispA * 10) / 10,
    };
  }
  const tendencia = (F, m, n, nA) => mesesAntes(m, n).map(x => mes(F, x, nA));

  // ── ¿Dónde se pierde? Pareto de horas de paro por área y máquinas que más paran ──
  function pareto(F, m) {
    const corr = F.filter(f => f.mes === m && f.tipo === 'corr');
    const tot = corr.reduce((s, f) => s + f.minMaq, 0) || 1;
    const agr = key => { const g = new Map(); corr.forEach(f => { const k = key(f); const v = g.get(k) || { k, n: 0, min: 0, crit: f.crit, area: f.area }; v.n++; v.min += f.minMaq; g.set(k, v); }); return [...g.values()].map(v => ({ ...v, horas: r1(v.min / 60), pct: Math.round(v.min / tot * 100) })).sort((a, b) => b.min - a.min || b.n - a.n); };
    return { areas: agr(f => f.area), maquinas: agr(f => f.sinEquipo ? '(sin máquina anotada)' : f.equipo || '(sin máquina anotada)').filter(x => x.k !== '(sin máquina anotada)') };
  }

  // ── Fallas repetidas: la regla de reincidencia de la app (FB_REINC: 2 correctivos en 30 días, contando
  // días distintos: dos OTs del mismo día son una falla), con al menos una de esas fallas en el mes ──
  function repetidas(F, m) {
    const ini = m + '-01', d0 = new Date(ini + 'T12:00:00'); d0.setDate(d0.getDate() - 30);
    const desde = d0.toISOString().slice(0, 10), fin = m + '-' + String(diasMes(m)).padStart(2, '0');
    const g = new Map();
    F.filter(f => f.tipo === 'corr' && f.eqId && f.fecha >= desde && f.fecha <= fin).forEach(f => { if (!g.has(f.eqId)) g.set(f.eqId, []); g.get(f.eqId).push(f); });
    const out = [];
    g.forEach(L => {
      L.sort((a, b) => a.fecha.localeCompare(b.fecha));
      const dias = [...new Set(L.map(f => f.fecha))], dif = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5);
      const rep = dias.some((d, i) => i > 0 && d.slice(0, 7) === m && dif(dias[i - 1], d) <= 29);
      const delMes = L.filter(f => f.mes === m);
      if (rep) out.push({ equipo: L[0].equipo, area: L[0].area, crit: L[0].crit, n: [...new Set(delMes.map(f => f.fecha))].length, horas: r1(delMes.reduce((s, f) => s + f.minMaq, 0) / 60) });
    });
    return out.sort((a, b) => ({ A: 0, B: 1, C: 2 }[a.crit] ?? 3) - ({ A: 0, B: 1, C: 2 }[b.crit] ?? 3) || b.n - a.n);
  }

  // ── Equipo humano: horas y trabajos por técnico (las horas de una OT con 2 técnicos cuentan para los dos) ──
  function tecnicos(F, m) {
    const g = new Map();
    F.filter(f => f.mes === m).forEach(f => f.tecnicos.forEach(t => { const v = g.get(t) || { k: t, n: 0, horas: 0, corr: 0, prev: 0 }; v.n++; v.horas += f.minTec / 60; if (f.tipo === 'corr') v.corr++; if (f.tipo === 'prev') v.prev++; g.set(t, v); }));
    return [...g.values()].map(v => ({ ...v, horas: r1(v.horas) })).sort((a, b) => b.horas - a.horas);
  }

  // ── Confiabilidad de los datos: % de trabajos completos ──
  // Completo = máquina identificada, tipo clasificado y, si es correctivo, minutos de paro y de técnico.
  function calidad(F, m) {
    const L = F.filter(f => f.mes === m);
    const prob = { sinMaquina: 0, sinTipo: 0, sinMinutos: 0, sinRepuestos: 0 };
    let ok = 0;
    L.forEach(f => {
      const sinMaq = !f.eqId, sinTipo = !f.clasificado, sinMin = f.tipo === 'corr' && (!f.minMaq || !f.minTec);
      if (sinMaq) prob.sinMaquina++; if (sinTipo) prob.sinTipo++; if (sinMin) prob.sinMinutos++;
      if (f.tipo === 'corr' && !f.repuestos) prob.sinRepuestos++;
      if (!sinMaq && !sinTipo && !sinMin) ok++;
    });
    return { total: L.length, completos: ok, pct: L.length ? Math.round(ok / L.length * 100) : null, ...prob };
  }

  // Flecha contra el mes anterior: 'mejor' | 'peor' | 'igual' (bajar es mejor si menosEsMejor)
  function flecha(act, ant, menosEsMejor) {
    if (act == null || ant == null) return '';
    if (Math.abs(act - ant) < 1e-9) return 'igual';
    return (act < ant) === !!menosEsMejor ? 'mejor' : 'peor';
  }

  const api = { areaDe, filas, mesesAntes, diasMes, mes, tendencia, pareto, repetidas, tecnicos, calidad, flecha };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  raiz.VTDireccion = api;
})(typeof window !== 'undefined' ? window : globalThis);
