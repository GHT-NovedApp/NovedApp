/* js/auth.js — Sesión y permisos (equivale a includes/auth.php, parametrizacion.php y dashboard_helpers.php).
 * $_SESSION → SESSION (se guarda en sessionStorage: se pierde al cerrar la pestaña, igual que la cookie de sesión de PHP).
 * header('Location: …'); exit; → redirigir('ruta') (lanza NARedirect; el router la captura y navega). */
'use strict';

var SESSION = {};
/** Petición en curso, equivalente a $_GET / $_POST / $_SERVER['REQUEST_METHOD']; la fija el router. */
var REQUEST = { method: 'GET', route: '', get: {}, post: {} };

const SESION_KEY = 'novedapp.sesion';

function sesion_cargar() {
    try { SESSION = JSON.parse(window.sessionStorage.getItem(SESION_KEY) || '{}') || {}; } catch (e) { SESSION = {}; }
}
function sesion_guardar() {
    try { window.sessionStorage.setItem(SESION_KEY, JSON.stringify(SESSION)); } catch (e) { /* sin almacenamiento: queda en memoria */ }
}
function sesion_destruir() {
    if (typeof be_cerrar === 'function') be_cerrar();   // modo Supabase: cierra la sesión de Auth y vacía la caché
    SESSION = {};
    try { window.sessionStorage.removeItem(SESION_KEY); } catch (e) { /* nada */ }
}
function sesion_iniciar(usuario, u) {
    if (typeof sedes_cache_limpiar === 'function') sedes_cache_limpiar();
    Object.assign(SESSION, {
        usuario, nombre: u.nombre, perfil: u.perfil, tipo_actor: u.tipo_actor, organizacion: u.organizacion,
        activo: u.activo, puede_parametrizar: !!u.puede_parametrizar, sigla: u.sigla || '',
    });
    sesion_guardar();
}

function verificar_sesion(perfil_requerido) {
    if (typeof sedes_cache_limpiar === 'function') sedes_cache_limpiar();
    perfil_requerido = perfil_requerido || '';
    if (!SESSION.usuario) redirigir('login');
    // Se revalida contra el almacén en cada petición: un usuario inactivado o con permisos cambiados lo nota de inmediato.
    const actual = usuarios_obtener(SESSION.usuario);
    if (!actual || !actual.activo) { sesion_destruir(); redirigir('login?error=inactivo'); }
    Object.assign(SESSION, {
        activo: true, nombre: actual.nombre, perfil: actual.perfil, tipo_actor: actual.tipo_actor,
        organizacion: actual.organizacion, puede_parametrizar: !!actual.puede_parametrizar, sigla: actual.sigla || '',
    });
    sesion_guardar();
    // Admin y torre_control pasan siempre (las pantallas propias de su rol)
    if (['administrador', 'torre_control'].includes(SESSION.perfil)) return;
    if (perfil_requerido !== '' && SESSION.perfil !== perfil_requerido) redirigir('index?error=permiso');
}

/** Rol de un usuario en los destinatarios de una novedad: 'principal', 'copia', '' o 'sin_destinatarios'. */
function novedad_rol_destinatario(novedad, usuario) {
    const dest = (novedad.destinatarios || []).filter(d => d && typeof d === 'object');
    if (!dest.length) return 'sin_destinatarios';
    for (const d of dest) {
        if ((d.usuario || '') === usuario && !d.externo) return d.principal ? 'principal' : 'copia';
    }
    return '';
}
/** Responder una novedad: requiere «Responder»; con «Responder cualquier novedad» en todas; si no, solo el de «Dirigido a». */
function puede_responder(novedad) {
    if (!SESSION.perfil) return false;
    if (!permisos_tiene(SESSION.perfil, 'responder')) return false;
    if (permisos_tiene(SESSION.perfil, 'responder_todas')) return true;
    const usuario = SESSION.usuario || '';
    const rol = novedad_rol_destinatario(novedad, usuario);
    if (rol === 'principal') return true;
    if (rol !== 'sin_destinatarios') return false;   // en copia, o no es destinatario
    for (const it of (novedad.respondentes_usuarios || [])) {
        if (((it && typeof it === 'object') ? (it.usuario || '') : String(it)) === usuario) return true;
    }
    return (novedad.respondentes || []).includes(SESSION.tipo_actor || '');
}
/** Cambiar el estado / resolver: requiere «Cambiar el estado» y poder responder esa novedad. */
function puede_resolver(novedad) {
    if (!SESSION.perfil) return false;
    return permisos_tiene(SESSION.perfil, 'cambiar_estado') && puede_responder(novedad);
}
/** Solo admin puede crear/editar usuarios y catálogos. */
function puede_administrar() { return SESSION.perfil === 'administrador'; }
function es_reportante(novedad) { return !!SESSION.usuario && SESSION.usuario === novedad.usuario_reportante; }
function es_supervision() { return !!SESSION.perfil && permisos_tiene(SESSION.perfil, 'ver_todas'); }
function puede_reportar_cualquiera() { return !!SESSION.perfil && permisos_tiene(SESSION.perfil, 'reportar_cualquiera'); }
function tiene_capacidad(capacidad) { return !!SESSION.perfil && permisos_tiene(SESSION.perfil, capacidad); }
function exigir_capacidad(capacidad) { if (!tiene_capacidad(capacidad)) redirigir('index?error=permiso'); }

/** Nivel de la cuenta en una sección de Parametrización: 'ninguno' | 'ver' | 'editar'. */
function nivel_parametrizacion(seccion) {
    const cap = PARAM_SECCIONES[seccion];
    if (!cap || !SESSION.perfil) return 'ninguno';
    return permisos_nivel(SESSION.perfil, cap, !!SESSION.puede_parametrizar);
}
function puede_parametrizar() { return Object.keys(PARAM_SECCIONES).some(s => nivel_parametrizacion(s) !== 'ninguno'); }
/** Primera sección de Parametrización a la que la cuenta tiene acceso (ruta de la página). */
function parametrizacion_primera_seccion() {
    const paginas = { operaciones: 'admin_operaciones', tipologias: 'admin_tipologias', novedades: 'admin_novedades',
        usuarios: 'admin_usuarios', organizaciones: 'admin_organizaciones', permisos: 'admin_permisos' };
    for (const s of Object.keys(paginas)) if (nivel_parametrizacion(s) !== 'ninguno') return paginas[s];
    return 'admin_operaciones';
}
/**
 * Entrada a una pantalla de Parametrización: exige al menos «ver». Con solo «ver», cualquier envío (POST) se rechaza y se vuelve
 * a la misma pantalla con un aviso. Devuelve true si la cuenta puede editar.
 */
function verificar_parametrizacion(seccion) {
    seccion = seccion || '';
    verificar_sesion();
    const nivel = seccion === '' ? (puede_parametrizar() ? 'editar' : 'ninguno') : nivel_parametrizacion(seccion);
    if (nivel === 'ninguno') redirigir('index?error=permiso');
    if (nivel === 'ver' && REQUEST.method === 'POST') {
        SESSION['flash_' + seccion] = ['error', 'Tu permiso solo permite ver esta sección; no se guardó ningún cambio.'];
        sesion_guardar();
        redirigir(REQUEST.route);
    }
    window.PARAM_SOLO_VER = nivel === 'ver';
    return nivel === 'editar';
}

// ── parametrizacion.php ─────────────────────────────────────────────────────────────────────────────────────────────────
/** Pestañas del módulo (HTML). */
function parametrizacion_tabs(activa) {
    const tabs = [
        ['operaciones', 'admin_operaciones', 'Tipos de Operación'], ['tipologias', 'admin_tipologias', 'Tipologías'],
        ['novedades', 'admin_novedades', 'Tipos de Novedad'], ['usuarios', 'admin_usuarios', 'Usuarios'],
        ['permisos', 'admin_permisos', 'Permisos'], ['organizaciones', 'admin_organizaciones', 'Fincas y Organizaciones'],
    ];
    let lista = '', actual = 'Secciones';
    tabs.forEach(([clave, ruta, texto]) => {
        if (nivel_parametrizacion(clave) === 'ninguno') return;   // sin acceso: la pestaña no se muestra
        const es = clave === activa;
        if (es) actual = texto;
        lista += '<a href="' + R(ruta) + '" class="ap-tab' + (es ? ' active' : '') + '"' + (es ? ' aria-current="page"' : '') + '>' + texto + '</a>';
    });
    // En celular las secciones se recogen en una lista desplegable cuyo botón muestra la sección actual.
    let o = '<button type="button" class="ap-toggle" data-menu="ap-tabs-lista" aria-expanded="false" aria-controls="ap-tabs-lista"><span>' + actual + '</span></button>' +
        '<nav class="ap-tabs" id="ap-tabs-lista" data-menu-lista aria-label="Secciones de parametrización">' + lista + '</nav>';
    if (window.PARAM_SOLO_VER) {
        o += '<div class="alert alert--info" role="status">Tu permiso solo te deja <strong>ver</strong> esta sección.</div>';
        o += '<style>.op-head .btn,.pz-nuevo,.op-actions,.pz-actions,.an-x1 .btn,.an-x13{display:none!important}</style>';
    }
    return o;
}
/** En la versión estática no hay token CSRF (no existe una sesión de servidor que proteger). */
function csrf_token() { return ''; }
function csrf_valido() { return true; }
function flash_poner(ambito, ok, texto) { SESSION['flash_' + ambito] = [ok ? 'success' : 'error', texto]; sesion_guardar(); }
function flash_tomar(ambito) {
    const f = SESSION['flash_' + ambito] || null;
    delete SESSION['flash_' + ambito]; sesion_guardar();
    return f;
}
function flash_mostrar(f) {
    if (!f) return '';
    const ok = f[0] === 'success';
    return '<div class="alert alert--' + (ok ? 'success' : 'error') + '" role="' + (ok ? 'status' : 'alert') + '">' + h(f[1]) + '</div>';
}
function badge_permiso(perfil) {
    const lbl = (PERMISOS_SISTEMA[perfil] && PERMISOS_SISTEMA[perfil].label) || ucfirst(perfil);
    return '<span class="pz-badge pz-perm pz-perm--' + h(perfil) + '">' + h(lbl) + '</span>';
}

// ── dashboard_helpers.php ───────────────────────────────────────────────────────────────────────────────────────────────
/** Enlace de una tarjeta KPI: cambia el estado conservando la búsqueda y quitando la selección múltiple. */
function kpi_href(ruta, estado) {
    const g = Object.assign({}, REQUEST.get); delete g.ver;
    return R(ruta, Object.assign(g, { estado, estados: [] }));
}
function kpi_actual(f_estado, f_estados, estado) { return (!f_estados.length && f_estado === estado) ? ' aria-current="true"' : ''; }
/** Página (ruta) de tablero de cada permiso. */
function dash_pagina_perfil(perfil) {
    return { administrador: 'dashboard_admin', torre_control: 'dashboard_torre', gestor: 'dashboard_gestor' }[perfil] || 'dashboard_reportante';
}
/** Guarda filtros, estados y página del tablero (sin el parámetro del panel) para que «Volver» no los pierda. */
function dash_recordar_vista() {
    const g = Object.assign({}, REQUEST.get); delete g.ver;
    SESSION.dash_vista = http_build_query(g);
    sesion_guardar();
}
/** URL del tablero propio con la última vista recordada. */
function dash_volver_url() {
    const qs = SESSION.dash_vista || '';
    return '#/' + dash_pagina_perfil(SESSION.perfil || '') + (qs !== '' ? '?' + qs : '');
}
