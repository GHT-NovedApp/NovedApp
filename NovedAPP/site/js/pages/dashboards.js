/* js/pages/dashboards.js — Tableros por permiso: dashboard_admin, dashboard_torre, dashboard_gestor, dashboard_reportante.
 * Portado de pages/dashboard_*.php. Mismos filtros, KPIs, orden, paginación y reglas de visibilidad por usuario. */
'use strict';

const ESTADOS_MULTI = ['abierta', 'en_gestion', 'resuelta', 'reporte'];
const SVG_ORDEN = '<svg width="10" height="12" viewBox="0 0 10 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 1v10M2 8l3 3 3-3"/></svg>';
const SVG_ORDEN_ASC = '<svg width="10" height="12" viewBox="0 0 10 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 11V1M2 4l3-3 3 3"/></svg>';
const TABS_ESTADO = [['activas', 'Activas', ''], ['abierta', 'Abiertas', '--abierta'], ['en_gestion', 'En Gestión', '--gestion'], ['resuelta', 'Resueltas', '--resuelta'], ['reporte', 'Reportes', '--reporte'], ['todas', 'Todas', '']];

/** Estados marcados en el multi-check (array_intersect contra los válidos). */
function dash_estados_multi(g) {
    return Array.isArray(g.estados) ? g.estados.filter(e => ESTADOS_MULTI.includes(e)) : [];
}
/** Búsqueda libre por ID, novedad u organización. */
function dash_coincide_busqueda(n, q) {
    return stripos(n.id, q) !== -1 || stripos(n.tipo_novedad, q) !== -1 || stripos(n.organizacion, q) !== -1;
}
/** Filtro de estado común (multi-check manda sobre la pestaña). estricto = variante del tablero de admin. */
function dash_pasa_estado(n, f_estado, f_estados, estricto) {
    if (f_estados.length) return f_estados.includes(n.estado);
    if (f_estado === 'activas') return ['abierta', 'en_gestion'].includes(n.estado);
    if (estricto) return f_estado === 'todas' || n.estado === f_estado;
    return !(f_estado && f_estado !== 'todas') || n.estado === f_estado;
}
function dash_stats(lista) {
    const s = { abierta: 0, en_gestion: 0, reporte: 0, resuelta: 0, total: lista.length };
    lista.forEach(n => { if (n.estado in s) s[n.estado]++; });
    return s;
}
// ══ Indicadores propios: lo que reporto, lo que me reportan, tiempos de respuesta y novedades sin respuesta ══════════════
function ind_dias() { try { const v = parseInt(window.localStorage.getItem('novedapp.ind_dias'), 10); return [1, 2, 3, 5, 7].includes(v) ? v : 3; } catch (e) { return 3; } }
function ind_ms(f) { const s = strtotime(String(f)); return s === false ? null : s * 1000; }   // las fechas se guardan en hora de Bogotá
function ind_duracion(min) {
    if (min === null || !isFinite(min)) return '—';
    if (min < 60) return Math.max(1, Math.round(min)) + ' min';
    if (min < 2880) return (min / 60).toFixed(1).replace('.', ',') + ' h';
    return (min / 1440).toFixed(1).replace('.', ',') + ' días';
}
function ind_promedio(v) { return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; }
/** Minutos entre la creación y la primera respuesta (la de `autor`, si se indica); null si no la hay. */
function ind_minutos_a_respuesta(n, autor) {
    const r = (n.hilo || []).find(x => x.tipo === 'respuesta' && (!autor || x.autor === autor));
    const a = ind_ms(n.fecha_creacion), b = r ? ind_ms(r.fecha) : null;
    return a !== null && b !== null && b >= a - 59999 ? Math.max(0, b - a) / 60000 : null;   // el hilo guarda minutos y la creación segundos
}
/** ¿La novedad es mía? Quien ve todo (admin, torre): la que reportó él. El resto: la que reportó su organización en sus sedes. */
function ind_es_mia(n) {
    if ((n.usuario_reportante || '') === SESSION.usuario) return true;
    return !permisos_tiene(SESSION.perfil, 'ver_todas') && novedad_de_su_organizacion(n, SESSION.usuario);
}
/** Mi papel como destinatario: 'principal' = me la dirigieron a mí; 'copia' = solo la sigo (novedades antiguas sin destinatarios: por usuario o por actor). */
function ind_rol_dest(n) {
    const yo = SESSION.usuario, r = novedad_rol_destinatario(n, yo);
    if (r !== 'sin_destinatarios') return r;
    const us = (n.respondentes_usuarios || []).map(u => (u && typeof u === 'object') ? u.usuario : u);
    return (us.includes(yo) || (n.respondentes || []).includes(SESSION.tipo_actor)) ? 'principal' : '';
}
function ind_sin_respuesta(n, dias) {
    const t = ind_ms(n.fecha_creacion);
    return n.estado === 'abierta' && !(n.hilo || []).some(x => x.tipo === 'respuesta') && t !== null && (Date.now() - t) > dias * 86400000;
}
const IND_ROLES = { reporto: 'Lo que reporto', dirigidas: 'Me reportan', copia: 'En copia', sinresp: 'Sin respuesta' };
/** Filtro de la lista según el indicador elegido (parámetros `rol` y `dias` de la dirección). */
function dash_pasa_rol(n, rol, dias) {
    if (!rol || !IND_ROLES[rol]) return true;
    const mia = ind_es_mia(n);
    if (rol === 'reporto') return mia;
    if (rol === 'dirigidas') return n.usuario_reportante !== SESSION.usuario && ind_rol_dest(n) === 'principal';
    if (rol === 'copia') return n.usuario_reportante !== SESSION.usuario && ind_rol_dest(n) === 'copia';
    return ind_sin_respuesta(n, parseInt(dias, 10) || ind_dias());
}
/** Campos ocultos para que buscar o filtrar no pierda el indicador elegido. */
function dash_rol_hidden() {
    const g = REQUEST.get || {};
    return (g.rol && IND_ROLES[g.rol] ? '<input type="hidden" name="rol" value="' + h(g.rol) + '">' + (g.dias ? '<input type="hidden" name="dias" value="' + h(g.dias) + '">' : '') : '');
}
function dash_indicadores(lista) {
    const yo = SESSION.usuario, dias = ind_dias(), ahora = Date.now();
    const esMia = ind_es_mia;
    const rol = ind_rol_dest;
    const resumen = l => ({ total: l.length, activas: l.filter(n => ['abierta', 'en_gestion'].includes(n.estado)).length, resueltas: l.filter(n => n.estado === 'resuelta').length });
    const yoRep = n => n.usuario_reportante === yo;
    const reporto = lista.filter(esMia), dirigidas = lista.filter(n => !yoRep(n) && rol(n) === 'principal'), copia = lista.filter(n => !yoRep(n) && rol(n) === 'copia');
    const meResponden = ind_promedio(reporto.map(n => ind_minutos_a_respuesta(n)).filter(v => v !== null));
    const respondo = ind_promedio(dirigidas.map(n => ind_minutos_a_respuesta(n, yo)).filter(v => v !== null));
    const sinResp = lista.filter(n => ind_sin_respuesta(n, dias)).sort((a, b) => ind_ms(a.fecha_creacion) - ind_ms(b.fecha_creacion));
    const gq = REQUEST.get || {};
    // Cada indicador es un enlace: lleva a la lista de esas novedades (y se marca cuál está aplicado)
    const col = (tit, l, nota, clave) => {
        const r = resumen(l), act = gq.rol === clave;
        return '<a class="ind-col ind-col--link' + (act ? ' ind-col--activa' : '') + '" href="' + h(R(REQUEST.route, { rol: clave, estado: 'todas' })) + '"' + (act ? ' aria-current="true"' : '') +
            ' title="Ver estas novedades en la lista"><h3 class="ind-tit">' + tit + '</h3><div class="ind-num">' + r.total + '</div>' +
            '<div class="ind-sub">' + r.activas + ' activas · ' + r.resueltas + ' resueltas</div>' + (nota ? '<div class="ind-nota">' + nota + '</div>' : '') + '</a>';
    };
    const banner = (gq.rol && IND_ROLES[gq.rol])
        ? '<div class="ind-filtro" role="status">Mostrando en la lista: <strong>' + IND_ROLES[gq.rol] + (gq.rol === 'sinresp' ? ' (más de ' + (parseInt(gq.dias, 10) || dias) + ' días)' : '') + '</strong> · <a href="' + h(R(REQUEST.route, { estado: 'activas' })) + '">Quitar filtro</a></div>' : '';
    const edad = n => Math.floor((ahora - ind_ms(n.fecha_creacion)) / 86400000);
    const opciones = [1, 2, 3, 5, 7].map(d => '<option value="' + d + '"' + (d === dias ? ' selected' : '') + '>' + d + (d === 1 ? ' día' : ' días') + '</option>').join('');
    // Plegado por defecto (deja la lista a la vista); se abre si hay un indicador aplicado o si lo dejaste abierto
    let abierto = false; try { abierto = window.localStorage.getItem('novedapp.ind_abierto') === '1'; } catch (e) { /* plegado */ }
    const mini = 'Reporto <b>' + reporto.length + '</b> · Me reportan <b>' + dirigidas.length + '</b> · Sin respuesta <b' + (sinResp.length ? ' class="ind-mini--alerta"' : '') + '>' + sinResp.length + '</b>';
    return '<details class="ind-panel"' + ((abierto || gq.rol) ? ' open' : '') + ' ontoggle="try{localStorage.setItem(\'novedapp.ind_abierto\',this.open?\'1\':\'0\')}catch(e){}">' +
        '<summary class="ind-resumen">Mis indicadores<span class="ind-mini">' + mini + '</span></summary><div class="ind-grid">' +
        col('Lo que reporto', reporto, 'Me responden en <strong>' + ind_duracion(meResponden) + '</strong>', 'reporto') +
        col('Me reportan', dirigidas, 'Respondo en <strong>' + ind_duracion(respondo) + '</strong>', 'dirigidas') +
        col('En copia', copia, 'Solo las sigo', 'copia') +
        '<div class="ind-col ind-col--alerta' + (gq.rol === 'sinresp' ? ' ind-col--activa' : '') + '"><h3 class="ind-tit">Sin respuesta hace más de <select class="ind-dias" aria-label="Días sin respuesta" ' +
        'onchange="try{localStorage.setItem(\'novedapp.ind_dias\',this.value)}catch(e){};pintar(\'GET\',{},null)">' + opciones + '</select></h3>' +
        (sinResp.length ? '<a class="ind-num ind-num--alerta ind-num--link" href="' + h(R(REQUEST.route, { rol: 'sinresp', dias: dias, estado: 'abierta' })) + '" title="Ver estas novedades en la lista">' + sinResp.length + '</a>'
            : '<div class="ind-num">0</div>') +
        // Nada del panel abre una novedad suelta: el resumen es texto y el número enlaza a la lista completa
        (sinResp.length ? '<div class="ind-sub">La más antigua lleva <strong>' + edad(sinResp[0]) + (edad(sinResp[0]) === 1 ? ' día' : ' días') + '</strong> sin respuesta</div>' +
            '<a class="ind-ver" href="' + h(R(REQUEST.route, { rol: 'sinresp', dias: dias, estado: 'abierta' })) + '">Ver las ' + sinResp.length + ' en la lista &rarr;</a>' : '<div class="ind-sub">Todo atendido a tiempo</div>') +
        '</div></div></details>' + banner;
}
function dash_kpi(ruta, estado, cls, etiqueta, valor) {
    return '<a href="' + h(kpi_href(ruta, estado)) + '" class="kpi-card ' + cls + '"' + kpi_actual(REQUEST_F.estado, REQUEST_F.estados, estado) + '>' +
        '<span class="kpi-val">' + valor + '</span><span class="kpi-lbl">' + etiqueta + '</span></a>';
}
let REQUEST_F = { estado: 'activas', estados: [] };   // estado activo del tablero en pantalla (para kpi_actual)

function dash_tabs(ruta, f_estado, f_estados) {
    const g = Object.assign({}, REQUEST.get); delete g.ver;
    return '<div class="estado-tabs">' + TABS_ESTADO.map(([val, lbl, cls]) =>
        '<a href="' + h(R(ruta, Object.assign({}, g, { estado: val, estados: [] }))) + '" class="estado-tab estado-tab' + cls + (f_estado === val && !f_estados.length ? ' active' : '') + '">' + lbl + '</a>').join('') + '</div>';
}
function dash_checks_estado(f_estados) {
    const lab = { abierta: 'Abierta', en_gestion: 'En Gestión', resuelta: 'Resuelta', reporte: 'Reporte' };
    return Object.keys(lab).map(ev => '<label class="dr-x5"><input type="checkbox" name="estados[]" value="' + ev + '"' + (f_estados.includes(ev) ? ' checked' : '') +
        ' style="accent-color:var(--primary-color);width:18px;height:18px" onchange="this.form.requestSubmit()"> ' + lab[ev] + '</label>').join('');
}
/** Alerta «N novedad(es) con respuesta nueva del gestor» (reportante y gestor). */
function dash_alerta_respuestas(mis) {
    const n = mis.filter(x => { const hilo = x.hilo || []; return hilo.length >= 2 && hilo[hilo.length - 1].tipo === 'respuesta'; }).length;
    return n ? '<div class="alert alert--info dr-x1"><span><strong>' + n + '</strong> novedad(es) con respuesta nueva del gestor.</span><a href="' + h(R(REQUEST.route, { estado: 'en_gestion' })) + '" class="btn btn--primary btn--sm">Ver</a></div>' : '';
}
const dash_icono_estado = n => ucfirst(String(n.estado).replace(/_/g, ' '));

/** Búsqueda con retardo de 400 ms (el original enviaba el formulario con oninput) y mantiene el foco al repintar. */
function dash_montar_busqueda(raiz) {
    const inp = raiz.querySelector('.db-search');
    if (!inp) return;
    let t;
    inp.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { window.__na_foco_busqueda = true; inp.form.requestSubmit(); }, 400); });
    if (window.__na_foco_busqueda) {
        window.__na_foco_busqueda = false;
        inp.focus(); const l = inp.value.length; try { inp.setSelectionRange(l, l); } catch (e) { /* nada */ }
    }
}
function dash_montar_panel(raiz, ctx) { if (window.NA.panel) window.NA.panel.init(raiz, ctx); }

/**
 * Botón «Sedes» (junto al título NovedApp, en la franja verde, solo en el tablero): para quien tiene acceso a 2 o más sedes de su organización, elige cuáles ve (una, varias o todas).
 * La selección se guarda por usuario y se recuerda al volver a entrar. Sin varias sedes no se muestra.
 */
function dash_sedes_filtro() {
    const disp = sedes_vista_disponibles(SESSION.usuario);
    if (!disp.length) return '';
    const sel = sedes_vista_efectivas(SESSION.usuario);
    const marcadas = sel || disp.map(s => s.codigo);
    const etiqueta = sel ? sel.length + ' de ' + disp.length : 'Todas (' + disp.length + ')';
    const abierto = !!window.__na_sv_abierto; window.__na_sv_abierto = false;   // el cambio repinta la página: se queda abierto mientras eliges
    return '<details class="sv' + (sel ? ' sv--activo' : '') + '" id="sv-panel"' + (abierto ? ' open' : '') + '><summary title="Elige las sedes que quieres ver">' +
        'Sedes: <strong>' + etiqueta + '</strong></summary>' +
        '<div class="sv__panel" role="group" aria-label="Sedes que veo en el tablero"><p class="sv__ayuda">Elige las sedes que quieres ver. Se recuerda para la próxima vez.</p>' +
        '<div class="sv__lista">' + disp.map(s => '<label class="sv__op"><input type="checkbox" value="' + h(s.codigo) + '"' + (marcadas.includes(s.codigo) ? ' checked' : '') + '> <span class="sv__cod">' + h(s.codigo) + '</span> ' + h(s.nombre) + '</label>').join('') + '</div>' +
        '<div class="sv__acc"><button type="button" class="btn btn--outline btn--sm" data-sv="todas">Ver todas</button></div></div></details>';
}
function dash_montar_sedes(raiz) {
    const panel = raiz.querySelector('#sv-panel');
    if (!panel) return;
    const aplicar = codigos => { sedes_vista_guardar(SESSION.usuario, codigos); window.__na_sv_abierto = true; pintar('GET', {}, null); };
    panel.querySelectorAll('.sv__lista input').forEach(i => i.addEventListener('change', () => {
        const marcadas = Array.from(panel.querySelectorAll('.sv__lista input:checked')).map(x => x.value);
        if (!marcadas.length) { i.checked = true; return; }   // al menos una sede a la vista; para ver todas está «Ver todas»
        aplicar(marcadas);
    }));
    const todas = panel.querySelector('[data-sv="todas"]');
    if (todas) todas.addEventListener('click', () => aplicar([]));
    document.addEventListener('click', function cerrar(e) {   // clic fuera: se cierra
        if (!document.body.contains(panel)) { document.removeEventListener('click', cerrar); return; }
        if (!panel.contains(e.target)) panel.open = false;
    });
}

// ══ Administrador ════════════════════════════════════════════════════════════════════════════════════════════════════
NA.pages.dashboard_admin = {
    title: 'Panel de Novedades',
    css: ['indicadores.css', 'dashboard.css', 'formulario.css', 'detalle_novedad.css', 'panel_detalle.css'],
    render(ctx) {
        verificar_sesion();
        exigir_capacidad('ver_dashboard');
        dash_recordar_vista();
        // La torre de control usa su propio panel
        if (SESSION.perfil === 'torre_control') redirigir('dashboard_torre' + (http_build_query(ctx.get) ? '?' + http_build_query(ctx.get) : ''));
        const g = ctx.get;
        const todas = novedades_vista_para_sesion();

        // Filtros — por defecto se muestran las novedades activas (abiertas + en gestión)
        const ESTADOS_VALIDOS = ['activas', 'abierta', 'en_gestion', 'resuelta', 'reporte', 'todas'];
        const f_search = trim(g.search);
        let f_estado = g.estado === undefined ? 'activas' : trim(g.estado);
        if (!ESTADOS_VALIDOS.includes(f_estado)) f_estado = 'activas';
        const f_actor = trim(g.actor), f_tip = trim(g.tipologia), f_op = trim(g.operacion), f_desde = trim(g.desde), f_hasta = trim(g.hasta);
        const f_estados = dash_estados_multi(g);
        REQUEST_F = { estado: f_estado, estados: f_estados };

        // Catálogo completo de actores y tipologías; se suman los que aparezcan en novedades históricas
        const actores_u = sort_natural_ci(array_unique(organizaciones_tipos_actor().concat(todas.map(n => n.tipo_actor_reportante))));
        const tips_u = sort_natural_ci(array_unique(tipologias_todas().map(t => t.codigo).concat(...todas.map(novedad_tipologias))));

        let filtradas = todas.filter(n => {
            if (!dash_pasa_estado(n, f_estado, f_estados, true)) return false;
            if (!dash_pasa_rol(n, g.rol, g.dias)) return false;
            if (f_actor && n.tipo_actor_reportante !== f_actor) return false;
            if (f_tip && !novedad_tipologias(n).includes(f_tip)) return false;
            if (f_op && !(n.tipo_operacion || []).includes(f_op)) return false;
            if (f_desde && n.fecha_creacion.substring(0, 10) < f_desde) return false;
            if (f_hasta && n.fecha_creacion.substring(0, 10) > f_hasta) return false;
            if (f_search && !dash_coincide_busqueda(n, f_search)) return false;
            return true;
        });

        // Orden (columnas permitidas) — por defecto, más recientes primero
        const COLS_ORDEN = { id: 'id', novedad: 'tipo_novedad', actor: 'tipo_actor_reportante', organizacion: 'organizacion', estado: 'estado', fecha: 'fecha_creacion' };
        let orden = g.orden === undefined ? 'fecha' : g.orden;
        if (!COLS_ORDEN[orden]) orden = 'fecha';
        const dir = g.dir === 'asc' ? 'asc' : 'desc';
        const campo = COLS_ORDEN[orden];
        filtradas = filtradas.slice().sort((a, b) => { const c = strcasecmp(a[campo] ?? '', b[campo] ?? ''); return dir === 'asc' ? c : -c; });

        // Paginación
        const por_pagina = 25, total_f = filtradas.length, paginas = Math.max(1, Math.ceil(total_f / por_pagina));
        const pagina = Math.min(Math.max(1, parseInt(g.p, 10) || 1), paginas);
        const pagina_items = filtradas.slice((pagina - 1) * por_pagina, pagina * por_pagina);

        const stats = dash_stats(todas);
        const adv_n = [f_actor, f_tip, f_op, f_desde, f_hasta].filter(Boolean).length + (f_estados.length ? 1 : 0);
        const params_base = sin_vacios({ search: f_search, actor: f_actor, tipologia: f_tip, operacion: f_op, desde: f_desde, hasta: f_hasta });
        const db_url = (base, extra) => R('dashboard_admin', sin_vacios(Object.assign({}, base, extra || {})));
        const params_rol = (g.rol && IND_ROLES[g.rol]) ? sin_vacios({ rol: g.rol, dias: g.dias }) : {};   // el indicador elegido se conserva al ordenar o paginar
        const params_est = Object.assign({}, params_base, params_rol, f_estados.length ? { estados: f_estados } : {});
        const export_url = R('exportar_excel', Object.assign({}, params_est, { estado: f_estado }));
        const estado_labels = { activas: 'Activas (abiertas + en gestión)', abierta: 'Abiertas', en_gestion: 'En gestión', resuelta: 'Resueltas', reporte: 'Reportes', todas: 'Todas' };
        const ahora = time();
        const etiq_estados = { abierta: 'Abiertas', en_gestion: 'En gestión', resuelta: 'Resueltas', reporte: 'Reportes' };
        const estado_texto = f_estados.length ? f_estados.map(e => etiq_estados[e]).join(' + ') : estado_labels[f_estado];
        const hay_filtros = f_search !== '' || adv_n > 0;
        const th_sort = (clave, etiqueta) => {
            const activa = orden === clave, nuevo_dir = (activa && dir === 'asc') ? 'desc' : 'asc';
            const url = db_url(params_est, { estado: f_estado, orden: clave, dir: nuevo_dir });
            return '<a href="' + h(url) + '" class="th-sort"' + (activa ? ' data-activo="1"' : '') + '>' + etiqueta + (activa ? (dir === 'asc' ? SVG_ORDEN_ASC : SVG_ORDEN) : '') + '</a>';
        };
        const aria_sort = c => orden === c ? ' aria-sort="' + (dir === 'asc' ? 'ascending' : 'descending') + '"' : '';

        const kpis = [['abierta', 'Abiertas', stats.abierta, 'kpi-card--primary'], ['en_gestion', 'En gestión', stats.en_gestion, 'kpi-card--gestion'],
            ['reporte', 'Reportes', stats.reporte, 'kpi-card--reporte'], ['resuelta', 'Resueltas', stats.resuelta, 'kpi-card--resuelta'], ['todas', 'Total', stats.total, 'kpi-card--total']];
        let o = '<div class="card"><div class="db-wrap"><nav class="kpi-strip" aria-label="Filtrar por estado">' + kpis.map(([k_val, k_lbl, k_n, k_cls]) =>
            '<a href="' + h(db_url(params_base, { estado: k_val })) + '" class="kpi-card ' + k_cls + '"' + (!f_estados.length && f_estado === k_val ? ' aria-current="true"' : '') + '>' +
            '<span class="kpi-val">' + k_n + '</span><span class="kpi-lbl">' + k_lbl + '</span></a>').join('') + '</nav>' + dash_indicadores(todas);

        o += '<form method="get" data-route="dashboard_admin" id="db-form"><input type="hidden" name="estado" value="' + h(f_estado) + '">' + dash_rol_hidden() + '<div class="db-toolbar">' +
            '<div class="db-search-wrap"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>' +
            '<input type="search" name="search" class="db-search" id="db-search" aria-label="Buscar novedades" placeholder="Buscar por ID, novedad u organización… (/)" value="' + h(f_search) + '"></div>' +
            '<button type="submit" class="btn btn--secondary btn--sm">Buscar</button>' +
            '<button type="button" class="db-adv-toggle ' + (adv_n ? 'open' : '') + '" id="adv-toggle" aria-expanded="' + (adv_n ? 'true' : 'false') + '" aria-controls="adv-panel">' +
            '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4"/></svg> Filtros' +
            (adv_n ? ' <span class="db-adv-count">' + adv_n + '</span>' : '') + '</button>' +
            '<div class="db-actions"><a href="' + h(export_url) + '" data-export class="btn btn--outline btn--sm" title="Exporta las novedades que ves con estos filtros">' +
            '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7 11l5 5 5-5M5 20h14"/></svg> Exportar</a></div></div>';

        o += '<div class="db-adv-panel ' + (adv_n ? 'open' : '') + '" id="adv-panel"><fieldset class="db-adv-field db-adv-estados"><legend>Estados (puedes marcar varios)</legend><div class="db-check-row">' +
            Object.keys(etiq_estados).map(ev => '<label class="db-check"><input type="checkbox" name="estados[]" value="' + ev + '"' + (f_estados.includes(ev) ? ' checked' : '') + '> ' + etiq_estados[ev] + '</label>').join('') + '</div></fieldset>' +
            '<div class="db-adv-field"><label for="f-actor">Actor</label><select name="actor" id="f-actor"><option value="">Todos los actores</option>' +
            actores_u.map(a => '<option value="' + h(a) + '"' + (f_actor === a ? ' selected' : '') + '>' + texto_visible(a) + '</option>').join('') + '</select></div>' +
            '<div class="db-adv-field"><label for="f-tip">Tipología</label><select name="tipologia" id="f-tip"><option value="">Todas</option>' +
            tips_u.map(t => '<option value="' + h(t) + '"' + (f_tip === t ? ' selected' : '') + '>' + h(t) + '</option>').join('') + '</select></div>' +
            '<div class="db-adv-field"><label for="f-op">Operación</label><select name="operacion" id="f-op"><option value="">Todas</option>' +
            tipos_operacion_para_filtro(f_op).map(t => '<option value="' + h(t.clave) + '"' + (f_op === t.clave ? ' selected' : '') + '>' + h(t.nombre) + (parseInt(t.estado, 10) === 1 ? '' : ' (inactivo)') + '</option>').join('') + '</select></div>' +
            '<div class="db-adv-field"><label for="f-desde">Desde</label><input type="date" name="desde" id="f-desde" value="' + h(f_desde) + '"></div>' +
            '<div class="db-adv-field"><label for="f-hasta">Hasta</label><input type="date" name="hasta" id="f-hasta" value="' + h(f_hasta) + '"></div>' +
            '<div class="db-adv-buttons"><button type="submit" class="btn btn--primary btn--sm">Aplicar filtros</button>' +
            '<a href="' + h(db_url({}, { estado: f_estado })) + '" class="btn btn--outline btn--sm">Limpiar</a></div></div></form>';

        o += '<div class="table-wrap">';
        if (!filtradas.length) {
            o += '<div class="empty-state">';
            if (hay_filtros) o += '<strong>Ninguna novedad coincide con tu búsqueda</strong><p>Prueba con otros términos o quita los filtros.</p><a class="btn btn--outline btn--sm empty-state__link" href="' + h(db_url({}, { estado: f_estado })) + '">Limpiar búsqueda y filtros</a>';
            else if (!f_estados.length && ['activas', 'abierta', 'en_gestion'].includes(f_estado)) o += '<strong>No hay novedades pendientes de gestión</strong><p>Todo está al día: ' + stats.resuelta + ' resueltas y ' + stats.reporte + ' reportes en el historial.</p><a class="btn btn--outline btn--sm empty-state__link" href="' + h(db_url({}, { estado: 'todas' })) + '">Ver todas las novedades</a>';
            else o += '<strong>No hay novedades en este estado</strong><a class="btn btn--outline btn--sm empty-state__link" href="' + h(db_url({}, { estado: 'todas' })) + '">Ver todas las novedades</a>';
            o += '</div>';
        } else {
            o += '<div class="db-head"><p class="db-count">' + h(estado_texto) + ': <strong>' + total_f + '</strong> de ' + todas.length + ' novedades' +
                (f_estado === 'activas' && !f_estados.length ? ' · <a href="' + h(db_url(params_base, { estado: 'todas' })) + '">Ver todas</a>' : '') + '</p></div>' +
                '<table class="data-table data-table--stack"><caption class="visually-hidden">Novedades: ' + h(estado_texto) + '</caption><thead><tr>' +
                '<th scope="col"' + aria_sort('id') + '>' + th_sort('id', 'ID') + '</th><th scope="col"' + aria_sort('novedad') + '>' + th_sort('novedad', 'Novedad') + '</th>' +
                '<th scope="col"' + aria_sort('actor') + '>' + th_sort('actor', 'Actor') + '</th><th scope="col"' + aria_sort('organizacion') + '>' + th_sort('organizacion', 'Organización') + '</th>' +
                '<th scope="col">Operación</th><th scope="col"' + aria_sort('estado') + '>' + th_sort('estado', 'Estado') + '</th>' +
                '<th scope="col"' + aria_sort('fecha') + '>' + th_sort('fecha', 'Creada') + '</th><th scope="col">Tiempo abierta</th></tr></thead><tbody>';
            pagina_items.forEach(n => {
                const nombre_nov = String(n.tipo_novedad).replace(/_/g, ' ');
                const pendiente = ['abierta', 'en_gestion'].includes(n.estado);
                const dias = pendiente ? Math.max(0, Math.floor((ahora - strtotime(n.fecha_creacion)) / 86400)) : null;
                o += '<tr><td class="id-cell" data-label="ID">' + h(n.id) + '</td><td class="nov-cell" data-label="Novedad">' +
                    '<a class="row-link" href="' + h(R('detalle_novedad', { id: n.id })) + '" aria-label="Ver detalle de ' + h(n.id + ', ' + nombre_nov) + '"><strong>' + h(nombre_nov) + '</strong></a>' +
                    '<span>' + h(novedad_tipologias(n).join(' · ')) + '</span></td>' +
                    '<td data-label="Actor">' + texto_visible(n.tipo_actor_reportante) + '</td><td class="org-cell" data-label="Organización">' + h(n.organizacion) + '</td>' +
                    '<td class="muted-cell" data-label="Operación">' + tipos_operacion_etiqueta(n.tipo_operacion || []) + '</td>' +
                    '<td data-label="Estado"><span class="sb sb--' + h(n.estado) + '">' + (n.estado === 'en_gestion' ? 'En gestión' : ucfirst(n.estado)) + '</span></td>' +
                    '<td class="muted-cell" data-label="Creada">' + n.fecha_creacion.substring(0, 10) + '</td><td data-label="Tiempo abierta">' +
                    (pendiente ? '<span class="age' + (dias >= 7 ? ' age--late' : '') + '">' + (dias === 0 ? 'Hoy' : dias + (dias === 1 ? ' día' : ' días')) + '</span>' : '<span class="age">—</span>') + '</td></tr>';
            });
            o += '</tbody></table>';
            if (paginas > 1) {
                const pq = Object.assign({}, params_est, { estado: f_estado, orden, dir });
                o += '<nav class="pager" aria-label="Paginación"><span>Página ' + pagina + ' de ' + paginas + '</span><span class="pager__links">' +
                    '<a class="pager__link" href="' + h(db_url(pq, { p: pagina - 1 })) + '"' + (pagina <= 1 ? ' aria-disabled="true" tabindex="-1"' : '') + '>Anterior</a>';
                for (let i = 1; i <= paginas; i++) o += '<a class="pager__link" href="' + h(db_url(pq, { p: i })) + '"' + (i === pagina ? ' aria-current="page"' : '') + '>' + i + '</a>';
                o += '<a class="pager__link" href="' + h(db_url(pq, { p: pagina + 1 })) + '"' + (pagina >= paginas ? ' aria-disabled="true" tabindex="-1"' : '') + '>Siguiente</a></span></nav>';
            }
        }
        return o + '</div></div></div>' + panel_detalle_html();
    },
    mount(raiz, ctx) {
        const btn = raiz.querySelector('#adv-toggle'), panel = raiz.querySelector('#adv-panel');
        if (btn && panel) btn.addEventListener('click', () => {
            const abierto = panel.classList.toggle('open');
            btn.classList.toggle('open', abierto);
            btn.setAttribute('aria-expanded', abierto ? 'true' : 'false');
        });
        // Atajo: "/" enfoca la búsqueda (si no se está escribiendo en otro campo)
        if (window.__na_slash) document.removeEventListener('keydown', window.__na_slash);
        window.__na_slash = e => {
            const tag = e.target && e.target.tagName;
            const s = document.getElementById('db-search');
            if (e.key === '/' && s && tag !== 'INPUT' && tag !== 'SELECT' && tag !== 'TEXTAREA') { e.preventDefault(); s.focus(); s.select(); }
        };
        document.addEventListener('keydown', window.__na_slash);
        dash_montar_panel(raiz, ctx);
    },
};

// ══ Torre de control ═════════════════════════════════════════════════════════════════════════════════════════════════
NA.pages.dashboard_torre = {
    title: 'Torre de Control',
    css: ['indicadores.css', 'dashboard.css', 'dashboard_roles.css', 'formulario.css', 'detalle_novedad.css', 'panel_detalle.css'],
    render(ctx) {
        verificar_sesion();   // torre_control pasa por es_supervision()
        exigir_capacidad('ver_dashboard');
        dash_recordar_vista();
        const g = ctx.get;
        const todas = novedades_vista_para_sesion();
        const f_search = trim(g.search), f_estado = g.estado === undefined ? 'activas' : trim(g.estado);   // por defecto: abiertas + en gestión
        const f_actor = trim(g.actor), f_tip = trim(g.tipologia), f_op = trim(g.operacion), f_desde = trim(g.desde), f_hasta = trim(g.hasta);
        const f_estados = dash_estados_multi(g);
        REQUEST_F = { estado: f_estado, estados: f_estados };
        const actores_u = sort_natural_ci(array_unique(organizaciones_tipos_actor().concat(todas.map(n => n.tipo_actor_reportante))));
        const tips_u = sort_natural_ci(array_unique(tipologias_todas().map(t => t.codigo).concat(...todas.map(novedad_tipologias))));
        const filtradas = todas.filter(n => {
            if (!dash_pasa_estado(n, f_estado, f_estados, false)) return false;
            if (!dash_pasa_rol(n, g.rol, g.dias)) return false;
            if (f_actor && n.tipo_actor_reportante !== f_actor) return false;
            if (f_tip && !novedad_tipologias(n).includes(f_tip)) return false;
            if (f_op && !(n.tipo_operacion || []).includes(f_op)) return false;
            if (f_desde && n.fecha_creacion.substring(0, 10) < f_desde) return false;
            if (f_hasta && n.fecha_creacion.substring(0, 10) > f_hasta) return false;
            if (f_search && !dash_coincide_busqueda(n, f_search)) return false;
            return true;
        });
        const stats = dash_stats(todas);
        const adv_open = !!(f_actor || f_tip || f_op || f_desde || f_hasta || f_estados.length);
        const base = 'dashboard_torre';
        const gq = Object.assign({}, g); delete gq.ver;
        const export_url = R('exportar_excel', gq);

        let o = '<div class="card"><div class="db-wrap"><nav class="kpi-strip" aria-label="Filtrar por estado">' +
            dash_kpi(base, 'abierta', 'kpi-card--primary', 'Abiertas', stats.abierta) + dash_kpi(base, 'en_gestion', 'kpi-card--gestion', 'En Gestión', stats.en_gestion) +
            dash_kpi(base, 'reporte', 'kpi-card--reporte', 'Reportes', stats.reporte) + dash_kpi(base, 'resuelta', 'kpi-card--resuelta', 'Resueltas', stats.resuelta) +
            dash_kpi(base, 'todas', 'kpi-card--total', 'Total', stats.total) + '</nav>' + dash_indicadores(todas);
        o += '<form method="get" data-route="dashboard_torre" id="db-form">' + dash_rol_hidden() + '<div class="db-toolbar">' +
            '<input type="text" name="search" class="db-search" placeholder="Buscar por ID, novedad u organizacion..." value="' + h(f_search) + '">' +
            dash_tabs(base, f_estado, f_estados) +
            '<button type="button" class="db-adv-toggle ' + (adv_open ? 'open' : '') + '" id="adv-toggle">&#9881; Filtros' + (adv_open ? ' <span class="dr-x15">ON</span>' : '') + '</button>' +
            '<div class="dr-x16"><a href="' + h(export_url) + '" data-export class="btn btn--outline btn--sm">&#128229; Exportar</a>' +
            '<a href="' + R('nueva_novedad') + '" class="btn btn--primary btn--sm">+ Nueva</a></div></div>';
        o += '<div class="db-adv-panel ' + (adv_open ? 'open' : '') + '" id="adv-panel"><div class="db-adv-field dr-x17"><label>Estados (seleccion multiple)</label><div class="dr-x18">' + dash_checks_estado(f_estados) + '</div></div>' +
            '<div class="db-adv-field"><label>Actor</label><select name="actor" onchange="this.form.requestSubmit()"><option value="">Todos los actores</option>' +
            actores_u.map(a => '<option value="' + h(a) + '"' + (f_actor === a ? ' selected' : '') + '>' + texto_visible(a) + '</option>').join('') + '</select></div>' +
            '<div class="db-adv-field"><label>Tipología</label><select name="tipologia" onchange="this.form.requestSubmit()"><option value="">Todas</option>' +
            tips_u.map(t => '<option value="' + h(t) + '"' + (f_tip === t ? ' selected' : '') + '>' + h(t) + '</option>').join('') + '</select></div>' +
            '<div class="db-adv-field"><label>Operación</label><select name="operacion" onchange="this.form.requestSubmit()"><option value="">Todas</option>' +
            tipos_operacion_para_filtro(f_op).map(t => '<option value="' + h(t.clave) + '"' + (f_op === t.clave ? ' selected' : '') + '>' + h(t.nombre) + (parseInt(t.estado, 10) === 1 ? '' : ' (inactivo)') + '</option>').join('') + '</select></div>' +
            '<div class="db-adv-field"><label>Desde</label><input type="date" name="desde" value="' + h(f_desde) + '" onchange="this.form.requestSubmit()"></div>' +
            '<div class="db-adv-field"><label>Hasta</label><input type="date" name="hasta" value="' + h(f_hasta) + '" onchange="this.form.requestSubmit()"></div>' +
            '<div class="db-adv-field dr-x19"><label>&nbsp;</label><a href="' + R(base) + '" class="btn btn--outline btn--sm">Limpiar filtros</a></div></div></form>';
        o += '<div class="table-wrap">';
        if (!filtradas.length) {
            o += '<div class="no-results"><span class="no-results-icon">&#128269;</span> Sin resultados para los filtros aplicados.</div>';
        } else {
            o += '<p class="db-count">Mostrando <strong>' + filtradas.length + '</strong> de ' + todas.length + ' novedades</p><table class="data-table"><thead><tr>' +
                '<th>ID</th><th>Novedad</th><th>Actor</th><th>Organización</th><th>Operación</th><th>Estado</th><th>Fecha</th><th></th></tr></thead><tbody>';
            filtradas.forEach(n => {
                o += '<tr><td class="id-cell">' + h(n.id) + '</td><td class="nov-cell"><a class="row-link" href="' + h(R('detalle_novedad', { id: n.id })) + '" aria-label="Ver detalle de ' + h(n.id) + '"><strong>' +
                    h(String(n.tipo_novedad).replace(/_/g, ' ')) + '</strong></a><span>' + h(novedad_tipologias(n).join(' · ')) + '</span></td>' +
                    '<td class="dr-x8">' + texto_visible(n.tipo_actor_reportante) + '</td><td class="dr-x20">' + h(n.organizacion) + '</td><td class="dr-x9">' + tipos_operacion_etiqueta(n.tipo_operacion || []) + '</td>' +
                    '<td><span class="sb sb--' + n.estado + '">' + dash_icono_estado(n) + '</span></td><td class="dr-x12">' + n.fecha_creacion.substring(0, 10) + '</td>' +
                    '<td><a href="' + h(R('detalle_novedad', { id: n.id })) + '" class="row-action" title="Ver detalle" tabindex="-1" aria-hidden="true">&#8594;</a></td></tr>';
            });
            o += '</tbody></table>';
        }
        return o + '</div></div></div>' + panel_detalle_html();
    },
    mount(raiz, ctx) {
        const btn = raiz.querySelector('#adv-toggle'), panel = raiz.querySelector('#adv-panel');
        if (btn && panel) btn.addEventListener('click', () => { btn.classList.toggle('open'); panel.classList.toggle('open'); });
        dash_montar_busqueda(raiz);
        dash_montar_panel(raiz, ctx);
    },
};

// ══ Gestor y Reportante (misma estructura, distintas columnas) ═══════════════════════════════════════════════════════
function dash_simple(ctx, cfg) {
    verificar_sesion(cfg.perfil || '');
    exigir_capacidad('ver_dashboard');
    dash_recordar_vista();
    const g = ctx.get;
    const mi_actor = SESSION.tipo_actor, mi_usuario = SESSION.usuario;
    const mis = novedades_vista_para_sesion();   // regla única de acceso (visibilidad)
    const f_search = trim(g.search), f_estado = g.estado === undefined ? 'activas' : trim(g.estado);
    const f_estados = dash_estados_multi(g);
    REQUEST_F = { estado: f_estado, estados: f_estados };
    const filtradas = mis.filter(n => dash_pasa_estado(n, f_estado, f_estados, false) && dash_pasa_rol(n, g.rol, g.dias) && (!f_search || dash_coincide_busqueda(n, f_search)));
    const stats = dash_stats(mis);
    const base = cfg.ruta;
    const gq = Object.assign({}, g); delete gq.ver;
    const no_leidas = storage_notificaciones_usuario(mi_usuario).filter(x => !x.leida).map(x => x.novedad_id);

    let o = '<div class="card"><div class="db-wrap">' + dash_alerta_respuestas(mis) + '<nav class="kpi-strip" aria-label="Filtrar por estado">' +
        dash_kpi(base, 'abierta', 'kpi-card--primary', 'Abiertas', stats.abierta) + dash_kpi(base, 'en_gestion', 'kpi-card--gestion', 'En Gestión', stats.en_gestion) +
        dash_kpi(base, 'reporte', 'kpi-card--reporte', 'Reportes', stats.reporte) + dash_kpi(base, 'resuelta', 'kpi-card--resuelta', 'Resueltas', stats.resuelta) +
        dash_kpi(base, 'todas', 'kpi-card--total', 'Total mis novedades', stats.total) + '</nav>' + dash_indicadores(mis);
    o += '<form method="get" data-route="' + base + '">' + dash_rol_hidden() + '<div class="db-toolbar">' +
        '<input type="text" name="search" class="db-search" placeholder="Buscar por ID, novedad u organizacion..." value="' + h(f_search) + '">' + dash_tabs(base, f_estado, f_estados) +
        '<div class="dr-x2"><a href="' + h(R('exportar_excel', gq)) + '" data-export class="btn btn--outline btn--sm" title="Exporta tus novedades con los filtros actuales">Exportar</a>' +
        '<a href="' + R('nueva_novedad') + '" class="btn btn--primary btn--sm">' + cfg.cta + '</a></div></div>' +
        '<div class="dr-x3"><span class="dr-x4">Filtrar por:</span>' + dash_checks_estado(f_estados) + '</div></form>';
    o += '<div class="table-wrap">';
    if (!filtradas.length) {
        const hay = (f_estado && f_estado !== 'activas') || f_search || f_estados.length;
        o += '<div class="no-results"><span class="no-results-icon">' + (hay ? '&#128269;' : cfg.iconoVacio) + '</span> ' +
            (hay ? cfg.sinResultados : cfg.vacio) + '</div>';
    } else {
        o += '<p class="db-count">Mostrando <strong>' + filtradas.length + '</strong> novedades</p><table class="data-table"><thead><tr>' + cfg.cabecera + '</tr></thead><tbody>';
        filtradas.forEach(n => o += cfg.fila(n, { mi_actor, mi_usuario, no_leidas }));
        o += '</tbody></table>';
    }
    return o + '</div></div></div>' + panel_detalle_html();
}
const dash_link_nov = n => '<a class="row-link" href="' + h(R('detalle_novedad', { id: n.id })) + '" aria-label="Ver detalle de ' + h(n.id) + '"><strong>' + h(String(n.tipo_novedad).replace(/_/g, ' ')) + '</strong></a>' +
    '<span>' + h(novedad_tipologias(n).join(' · ')) + '</span>';
const dash_flecha = n => '<td><a href="' + h(R('detalle_novedad', { id: n.id })) + '" class="row-action" tabindex="-1" aria-hidden="true">&#8594;</a></td>';

NA.pages.dashboard_gestor = {
    title: 'Mis Novedades',
    css: ['indicadores.css', 'dashboard.css', 'dashboard_roles.css', 'formulario.css', 'detalle_novedad.css', 'panel_detalle.css'],
    render(ctx) {
        return dash_simple(ctx, {
            perfil: 'gestor', ruta: 'dashboard_gestor', cta: '+ Nueva Novedad', iconoVacio: '&#10003;',
            sinResultados: 'Sin novedades para esta busqueda.',
            vacio: 'Sin novedades pendientes. <a class="dr-x6" href="' + R('nueva_novedad') + '">Registrar una nueva</a>',
            cabecera: '<th>ID</th><th>Novedad</th><th>Organización</th><th>Operación</th><th>Estado</th><th>Rol</th><th>Fecha</th><th></th>',
            fila(n, c) {
                const rol_dest = novedad_rol_destinatario(n, c.mi_usuario);
                const es_copia = rol_dest === 'copia';
                const es_resp = !es_copia && (rol_dest === 'principal' || (rol_dest === 'sin_destinatarios' && ((n.respondentes || []).includes(c.mi_actor) || (n.respondentes_usuarios || []).includes(c.mi_usuario))));
                const es_rep = (n.usuario_reportante || '') === c.mi_usuario;
                const nueva = c.no_leidas.includes(n.id);
                return '<tr' + (nueva ? ' class="row-nueva"' : '') + '><td class="id-cell">' + h(n.id) + (nueva ? '<span class="sb sb--abierta dr-x7">Nueva</span>' : '') + '</td>' +
                    '<td class="nov-cell">' + dash_link_nov(n) + '</td><td class="dr-x8">' + h(n.organizacion) + '</td><td class="dr-x9">' + tipos_operacion_etiqueta(n.tipo_operacion || []) + '</td>' +
                    '<td><span class="sb sb--' + n.estado + '">' + dash_icono_estado(n) + '</span></td><td class="dr-x10">' +
                    (es_resp ? '<span class="dr-x11">Respondente</span> ' : '') + (es_copia ? '<span class="dr-x11">En copia</span> ' : '') + (es_rep ? '<span>Reportante</span>' : '') + '</td>' +
                    '<td class="dr-x12">' + n.fecha_creacion.substring(0, 10) + '</td>' + dash_flecha(n) + '</tr>';
            },
        });
    },
    mount(raiz, ctx) { dash_montar_busqueda(raiz); dash_montar_sedes(raiz); dash_montar_panel(raiz, ctx); },
};

NA.pages.dashboard_reportante = {
    title: 'Mis Novedades',
    css: ['indicadores.css', 'dashboard.css', 'dashboard_roles.css', 'formulario.css', 'detalle_novedad.css', 'panel_detalle.css'],
    render(ctx) {
        return dash_simple(ctx, {
            ruta: 'dashboard_reportante', cta: '+ Registrar Novedad', iconoVacio: '+',
            sinResultados: 'Sin resultados para esta busqueda.',
            vacio: 'Aun no has registrado novedades. <a class="dr-x6" href="' + R('nueva_novedad') + '">Registra tu primera novedad</a>',
            cabecera: '<th>ID</th><th>Novedad</th><th>Operación</th><th>Estado</th><th>Mensajes</th><th>Fecha</th><th></th>',
            fila(n) {
                const hilo = n.hilo || [], ultimo = hilo[hilo.length - 1];
                const nueva = hilo.length > 1 && ultimo && ultimo.tipo === 'respuesta';
                return '<tr' + (nueva ? ' class="row-nueva"' : '') + '><td class="id-cell">' + h(n.id) + '</td><td class="nov-cell">' + dash_link_nov(n) +
                    (nueva ? '<span class="sb sb--abierta dr-x13">Respuesta nueva</span>' : '') + '</td><td class="dr-x9">' + tipos_operacion_etiqueta(n.tipo_operacion || []) + '</td>' +
                    '<td><span class="sb sb--' + n.estado + '">' + dash_icono_estado(n) + '</span></td><td class="dr-x14">' + hilo.length + ' msg</td>' +
                    '<td class="dr-x12">' + n.fecha_creacion.substring(0, 10) + '</td>' + dash_flecha(n) + '</tr>';
            },
        });
    },
    mount(raiz, ctx) { dash_montar_busqueda(raiz); dash_montar_sedes(raiz); dash_montar_panel(raiz, ctx); },
};
