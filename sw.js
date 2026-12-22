// Service Worker — Mantenimiento 2026 (Bitácora + Inventario + Análisis)
// IMPORTANTE: sube este número (v2, v3, v4...) cada vez que subas cambios a
// bitacora.html/inventario.html/analisis.html/etc. Mientras el nombre de la
// caché no cambie, el service worker sigue sirviendo la versión vieja de la
// app para siempre y los cambios nuevos nunca se ven — eso fue lo que pasó
// aquí: quedó en "v1" desde el principio, así que ningún cambio posterior se
// notaba hasta borrar la caché a mano.
const CACHE = 'mantenimiento-v88'; // (v88: aviso de lo que esconde el filtro de nave, checklists vencidos para supervisión, máquinas paradas con su día y también en Paros) (v87: Reporte de dirección) (v86: menú por flujo de trabajo; técnicos y supervisores sin costos en Almacén y en la cola de OT) (v85: Almacén y costos → Por máquina: valor en almacén y gasto en repuestos por período) (v84: Almacén y costos — conteo de finanzas, uniones, compras y costo de trabajos) (v83: en fallas, equipo de la lista, causa y modo obligatorios; Análisis con pestaña Ingeniería; menú Gerencia y costos; sin copias viejas) (v82: 6 especialidades obligatorias en fallas; criticidad por reincidencia, 2 correctivos en 30 días) (v81: fallas por especialidad M, E, M/E en Equipo 360 y Bitácora) (v80: ruta de lubricación — paradas en orden, lo que toca hoy, registro de cada punto y anomalías) (v79: equipos críticos — criticidad, preventivo, repuestos con tiempo de entrega, averías y plan de contingencia) (v78: lubricación — mapas por máquina, catálogo de lubricantes y rol Lubricador) (v77: nombres y áreas de respaldo en vt-respaldo.js; enlace de uso por empresa) (v76: escudo con las iniciales de cada empresa, no "VT") (v74: varias empresas, cada una con su Firebase) (v73: repuestos por máquina) (v72: Excel del tablero de KPI con formato) (v71: tablero de KPI, TEEP y paros planificados) (v70: control estadístico, AMEF, matriz de habilidades, aviso de respaldo) (v69: dinero perdido por paros, mínimo y máximo de repuestos, documentos del equipo) (v68: Análisis: escudo de lecturas, Weibull, calidad de datos, reporte semanal) (v67: códigos de falla ISO 14224, programa semanal) (v66: paros y OEE) (v65: Unifilar Pro, entrega 2: cálculos) (v64: Unifilar Pro, entrega 1) (v63: diagrama unifilar) // (v62: diccionarios en la raíz, i18n-*.js, para subir sin carpetas) (nov 2026, v3 etapa 3b) toda la app en español, English y Türkçe; iconos; estado de sincronización; tema Sol
const ASSETS = [
  './',
  'index.html',
  'bitacora.html',
  'inventario.html', // (v3 etapa 3a) dirección vieja: lleva a almacen.html#repuestos
  'analisis.html',
  'checklist.html',
  'hoja-vida.html',
  'reportar.html',
  'equipo.html',
  'etiquetas-qr.html',
  'herramientas.html',
  'almacen.html',
  'incentivos.html',
  'rentabilidad.html',
  'admin.html', // (25 oct 2026)
  'guia.html', // (26 oct 2026, Etapa 5) guía de inicio por rol
  'capex.html', // (29 oct 2026) CAPEX (Admin y Encargado)
  'i18n.js', // (v3) idiomas de toda la app: español, inglés y turco
  'i18n-common.js', // (v3) textos comunes
  'i18n-capex.js', // (v3) textos de CAPEX (antes capex-i18n.js)
  'traductor.js', // (v3) traducción a pedido de lo que escribe la gente
  'app-shell.js', // (v3) barra superior, barra inferior, menú Más, escáner y buscador
  'hoy.js', // (v3) pantalla Hoy
  'icons.js', // (v3) iconos SVG (reemplazan los emojis)
  'i18n-shell.js', // (v3) textos de la estructura de la app
  'i18n-hoy.js', // (v3) textos de Hoy
  'catalogo.js', // (v3 etapa 3a) catálogo de equipos (movido de Inventario; lo usan Equipos y Almacén)
  'kpis.js', // (v3 etapa 3a) indicadores comunes (MTBF, MTTR, disponibilidad, backlog…)
  'ots-cola.js', // (v3 etapa 3a) cola de OTs por planificar / por validar (Trabajos)
  'capex-calc.js', // (29 oct 2026) cálculos de CAPEX (totales, finanzas, cronograma, gasto)
  'manifest.json',
  'firebase-config.js',
  'vt-respaldo.js', // (v77) listas de respaldo de VoidTech (vacío para otra empresa)
  'firebase-init.js',
  'filtros.js', // (25 oct 2026, Etapa 3) barra de filtros y exportar a Excel
  'tema.css', // (26 oct 2026, Etapa 4) colores comunes, claro y oscuro
  'criticidad.js', // (28 oct 2026) criticidad A/B/C por equipo
  'seguridad.js', // (28 oct 2026) LOTO y permiso de trabajo
  'rca.js', // (28 oct 2026) análisis de causa raíz y ajustes de indicadores
  'tendencias.js', // (28 oct 2026) tendencias de mediciones de checklist
  // (v3 etapa 3b) textos de cada pantalla en inglés y turco (se cargan solo si el idioma no es español)
  'i18n-compartido.js', 'i18n-bitacora.js', 'i18n-checklist.js', 'i18n-hoja-vida.js', 'i18n-catalogo.js', 'i18n-almacen.js',
  'i18n-herramientas.js', 'i18n-analisis.js', 'i18n-incentivos.js', 'i18n-rentabilidad.js', 'i18n-admin.js', 'i18n-reportar.js',
  'i18n-login.js', 'i18n-guia.js', 'unifilar.html', 'i18n-unifilar.js', 'unifilar-calc.js', // (v63) diagrama unifilar
  'oee.html', 'i18n-oee.js', 'oee-calc.js', // (v66) paros y OEE
  'programa.html', 'i18n-programa.js', // (v67) programa semanal
  'weibull.js', // (v68) patrón de falla (Weibull) en Análisis
  'spc.js', // (v70) control estadístico de lecturas
  'kpi-tablero.js', // (v71) KPI nuevos del tablero
  'lubricacion.html', 'i18n-lubricacion.js', // (v78) lubricación
  'criticos.html', 'i18n-criticos.js', // (v79) equipos críticos
  'amef.html', 'i18n-amef.js', 'habilidades.html', 'i18n-habilidades.js', // (v70) AMEF y matriz de habilidades
  'repuestos.html', 'i18n-repuestos.js', 'repuestos-calc.js', // (v73) repuestos por máquina
  'costos.html', 'i18n-costos.js', 'costos-calc.js', // (v84) almacén y costos
  'direccion.html', 'i18n-direccion.js', 'direccion-calc.js', // (v87) reporte de dirección
  'login.html',
  // (v74) tecnicos.json ya no se guarda en el celular: se puede borrar del repositorio sin romper la instalación.
  'icon-192.png',
  'icon-512.png',
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

// (5 oct 2026) Librerías externas (Firebase, gráficas, QR, Excel): sus URLs
// llevan versión fija, así que se guardan aparte la primera vez y luego se
// sirven del celular. Antes no se guardaban y sin señal Análisis y Hoja de
// vida quedaban en blanco. Este caché no se borra al cambiar de versión.
const LIBS = 'mantenimiento-libs-v1';
const LIB_HOSTS = ['cdnjs.cloudflare.com', 'cdn.jsdelivr.net', 'unpkg.com'];
const esLibreria = url => LIB_HOSTS.includes(url.hostname) || (url.hostname === 'www.gstatic.com' && url.pathname.startsWith('/firebasejs/'));

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE && k !== LIBS).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

// Red con límite de tiempo: con WiFi débil, si la red no responde en 4 s se
// usa la copia guardada (si existe) en vez de dejar la pantalla esperando.
function redConLimite(req, ms) {
  return new Promise((resolve, reject) => {
    let listo = false;
    const t = setTimeout(() => {
      caches.match(req, { ignoreSearch: true }).then(r => { if (r && !listo) { listo = true; resolve(r); } });
    }, ms);
    fetch(new Request(req.url, { cache: 'no-cache', credentials: 'same-origin' })).then(resp => {
      clearTimeout(t);
      if (resp && resp.status === 200) {
        const clone = resp.clone();
        // Se guarda sin "?id=…" para no llenar el caché con una copia por equipo.
        const u = new URL(req.url); u.search = '';
        caches.open(CACHE).then(c => c.put(u.toString(), clone));
      }
      if (!listo) { listo = true; resolve(resp); }
    }).catch(err => {
      clearTimeout(t);
      if (listo) return;
      // Sin red y sin copia: solo las páginas caen en index.html (nunca un .js).
      caches.match(req, { ignoreSearch: true }).then(r => r || (req.mode === 'navigate' ? caches.match('index.html') : null)).then(r => { listo = true; r ? resolve(r) : reject(err); });
    });
  });
}

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);

  if (esLibreria(url)) {
    // Se sirve la copia guardada al instante y, con señal, se vuelve a pedir
    // en segundo plano: si alguna vez se guardó una respuesta fallida (las de
    // otro dominio no dejan ver su estado), se reemplaza en la siguiente visita.
    e.respondWith(caches.open(LIBS).then(c => c.match(e.request).then(hit => {
      const red = fetch(e.request).then(resp => {
        if (resp && (resp.ok || resp.type === 'opaque')) c.put(e.request, resp.clone());
        return resp;
      });
      if (hit) { red.catch(() => {}); return hit; }
      return red;
    })));
    return;
  }
  // Base de datos, inicio de sesión y demás servicios de Google: siempre red.
  if (url.origin !== self.location.origin) return;

  const esCodigo = e.request.mode === 'navigate' || /\.(html|js|json|css)$/i.test(url.pathname) || url.pathname.endsWith('/');
  if (esCodigo) { e.respondWith(redConLimite(e.request, 4000)); return; }

  e.respondWith(
    caches.match(e.request).then(cached => {
      if (cached) return cached;
      return fetch(e.request).then(resp => {
        if (resp && resp.status === 200) {
          const clone = resp.clone();
          caches.open(CACHE).then(c => c.put(e.request, clone));
        }
        return resp;
      }).catch(() => caches.match('index.html'));
    })
  );
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || 'bitacora.html#avisos';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    const c = cs.find(x => x.url.includes('bitacora.html'));
    if (c) { c.focus(); return c.navigate ? c.navigate(url) : null; }
    return self.clients.openWindow(url);
  }));
});
