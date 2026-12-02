/* js/app.js — Enrutador (hash), estructura de página (header / footer / notificaciones), login, exportación CSV.
 *
 * GitHub Pages solo sirve archivos estáticos, así que las «páginas PHP» pasan a rutas dentro del hash:
 *     index.html#/dashboard_admin?estado=abierta     (equivale a pages/dashboard_admin.php?estado=abierta)
 * Contrato de cada página (se registra en NA.pages['nombre_de_ruta']):
 *     { title, css:[…hojas extra…], bare:true (sin header/footer),
 *       render(ctx) → HTML,  mount(raiz, ctx) → engancha comportamiento tras pintar,
 *       post(ctx, datos) → undefined (repinta) | {redirect:'ruta?query'} | {render:true, …extra (llegan en ctx.extra)} }
 * ctx = { route, get (query ya interpretada), method, post, extra }. Las guardas (verificar_sesion…) lanzan NARedirect. */
'use strict';

NA.pages = NA.pages || {};
let NA_CTX = null;           // contexto de la última página pintada
let NA_ULTIMA_CLAVE = '';    // ruta+query (sin «ver») de lo que está pintado, para no repintar al abrir/cerrar el panel de detalle

// ══ Hojas de estilo por página (las mismas que cargaba header.php) ═════════════════════════════════════════════════════
const NA_CSS_ACTIVAS = {};
function aplicar_css(lista) {
    const quiero = ['main.css'].concat(lista || []);
    Object.keys(NA_CSS_ACTIVAS).forEach(f => { NA_CSS_ACTIVAS[f].disabled = !quiero.includes(f); });
    quiero.forEach(f => {
        if (!NA_CSS_ACTIVAS[f]) {
            const l = document.createElement('link');
            l.rel = 'stylesheet'; l.href = 'css/' + f + (window.NA_VERSION ? '?v=' + window.NA_VERSION : '');
            document.head.appendChild(l);
            NA_CSS_ACTIVAS[f] = l;
        }
        NA_CSS_ACTIVAS[f].disabled = false;
    });
}

// ══ Estructura común (includes/header.php y footer.php) ═══════════════════════════════════════════════════════════════
const SVG_CAMPANA = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>';

function notif_items_html() {
    const notifs = storage_notificaciones_usuario(SESSION.usuario).slice(0, 8);
    if (!notifs.length) {
        return '<div class="notif-empty" id="notif-empty"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="opacity:.3;display:block;margin:0 auto .4rem"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>Sin notificaciones</div>';
    }
    return notifs.map(n => {
        const leida = !!n.leida;
        return '<div class="notif-item2 ' + (!leida ? 'unread' : '') + '" data-id="' + h(n.novedad_id) + '">' +
            '<a href="' + R('detalle_novedad', { id: n.novedad_id }) + '" class="notif-item2__content">' +
            '<div class="notif-item2__title">' + h(String(n.tipo_novedad).replace(/_/g, ' ')) +
            (n.evento === 'resuelta' ? '<span class="badge badge--resuelta">Resuelta</span>' : '') + '</div>' +
            '<div class="notif-item2__sub">' + h(n.organizacion) + '</div>' +
            '<div class="notif-item2__date">' + h(String(n.fecha).substring(0, 16)) + '</div></a>' +
            '<div class="notif-item2__actions">' +
            '<button type="button" class="notif-act-btn" data-notif="toggle_leido" data-nid="' + h(n.novedad_id) + '">' + (leida ? 'No leída' : 'Leída') + '</button>' +
            '<button type="button" class="notif-act-btn notif-act-btn--del" data-notif="eliminar" data-nid="' + h(n.novedad_id) + '">Limpiar</button>' +
            '</div></div>';
    }).join('');
}

function header_html(ruta) {
    const nNo = storage_contar_no_leidas(SESSION.usuario);
    const paramActiva = ['admin_usuarios', 'admin_organizaciones', 'admin_novedades', 'admin_operaciones', 'admin_tipologias', 'admin_permisos'].includes(ruta);
    const dash = { administrador: ['dashboard_admin', 'Dashboard'], torre_control: ['dashboard_torre', 'Dashboard'], gestor: ['dashboard_gestor', 'Mis Novedades'] }[SESSION.perfil] || ['dashboard_reportante', 'Mis Novedades'];
    const items = [];
    if (tiene_capacidad('ver_dashboard')) items.push({ href: R(dash[0]), txt: dash[1], cur: ruta === dash[0] });
    if (puede_parametrizar()) items.push({ href: R(parametrizacion_primera_seccion()), txt: 'Parametrización', cur: paramActiva });
    if (tiene_capacidad('crear_novedades')) items.push({ href: R('nueva_novedad'), txt: '+ Nueva Novedad', cur: ruta === 'nueva_novedad', cta: true });
    const nav = items.map(i => '<a href="' + i.href + '" class="nav-link' + (i.cta ? ' nav-link--cta' : '') + '"' + (i.cur ? ' aria-current="page"' : '') + '>' + i.txt + '</a>').join('');
    // En celular los enlaces se recogen en una lista desplegable cuyo botón muestra la sección actual.
    const actual = items.find(i => i.cur);
    const navToggle = items.length ? '<button type="button" class="nav-toggle" data-menu="site-nav" aria-expanded="false" aria-controls="site-nav"><span>' + (actual ? actual.txt : 'Menú') + '</span></button>' : '';
    const plabel = { administrador: 'Admin', torre_control: 'Torre de Control', gestor: 'Gestor', reportante: 'Reportante' }[SESSION.perfil] || ucfirst(SESSION.perfil || '');
    return '<header class="site-header"><div class="site-header__inner">' +
        '<a href="' + R('index') + '" class="site-header__brand"><img src="assets/logo_ght.jpeg" alt="GHT" class="site-header__logo"><span>NovedApp</span></a>' +
        (['dashboard_gestor', 'dashboard_reportante'].includes(ruta) && typeof dash_sedes_filtro === 'function' ? dash_sedes_filtro() : '') +   // sedes que se ven en el tablero
        navToggle +
        '<nav class="site-header__nav" id="site-nav" data-menu-lista aria-label="Principal">' + nav + '</nav>' +
        '<div class="site-header__user">' +
        '<div class="notif-wrap">' +
        '<button class="notif-btn" id="notif-btn" type="button" aria-label="Notificaciones' + (nNo > 0 ? ', ' + nNo + ' sin leer' : '') + '" aria-haspopup="true" aria-expanded="false" aria-controls="notif-panel">' + SVG_CAMPANA +
        '<span class="notif-badge" id="notif-badge-count"' + (nNo === 0 ? ' style="display:none"' : '') + '>' + Math.min(nNo, 99) + '</span></button>' +
        '<div class="notif-panel" id="notif-panel">' +
        '<div class="notif-panel__header"><span>Notificaciones <span id="notif-unread-label" class="notif-panel__sub">' + (nNo > 0 ? '(' + nNo + ' sin leer)' : '') + '</span></span>' +
        '<div class="notif-panel__actions"><button type="button" class="notif-btn-text" data-notif="marcar_todas_leidas">Marcar todas como leídas</button>' +
        '<button type="button" class="notif-btn-text notif-btn-danger" data-notif="limpiar_todas">Limpiar todo</button></div></div>' +
        '<div class="notif-panel__filters"><button type="button" class="notif-filter-tab active" data-notif-filtro="todas">Todas</button>' +
        '<button type="button" class="notif-filter-tab" data-notif-filtro="noleidas">Sin leer</button></div>' +
        '<div id="notif-list" class="notif-list">' + notif_items_html() + '</div></div></div>' +
        '<div class="user-chip"><span class="user-chip__badge user-chip__badge--' + h(SESSION.perfil) + '">' + plabel + '</span>' +
        '<span class="user-chip__name">' + h(SESSION.nombre) + '</span>' +
        '<span class="user-chip__org">' + h(SESSION.tipo_actor + ' · ' + SESSION.organizacion) + '</span></div>' +
        '<a href="' + R('logout') + '" class="btn-logout">Salir</a>' +
        '</div></div></header><main class="container">';
}
function footer_html() {
    return '</main><footer class="site-footer"><span>&copy; ' + date('Y') + ' Sistema de Gestión de Novedades Operativas</span>' +
        (be_activo() ? '' : ' · <span>Demo estática: los datos se guardan solo en este navegador.</span> ' +
            '<a href="#" data-restablecer="1">Restablecer datos de demostración</a>') + '</footer>';
}

function notif_refrescar() {
    const nNo = storage_contar_no_leidas(SESSION.usuario);
    const b = document.getElementById('notif-badge-count'), l = document.getElementById('notif-unread-label'), lst = document.getElementById('notif-list');
    if (b) { b.textContent = Math.min(nNo, 99); b.style.display = nNo > 0 ? 'flex' : 'none'; }
    if (l) l.textContent = nNo > 0 ? '(' + nNo + ' sin leer)' : '';
    if (lst) {
        lst.innerHTML = notif_items_html();
        const activo = document.querySelector('.notif-filter-tab.active');
        if (activo && activo.dataset.notifFiltro === 'noleidas') {
            lst.querySelectorAll('.notif-item2').forEach(i => i.classList.toggle('hidden-filter', !i.classList.contains('unread')));
        }
    }
}

// ══ Exportación CSV (export/exportar_excel.php) ═══════════════════════════════════════════════════════════════════════
function csv_campo(v) {
    v = String(v ?? '');
    return /[;"\n\r\t ]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
}
/** Filtra las novedades visibles con los mismos parámetros que los paneles. */
function novedades_filtradas_export(g) {
    const f_actor = trim(g.actor), f_tip = trim(g.tipologia), f_estado = g.estado === undefined ? 'activas' : trim(g.estado);
    const f_op = trim(g.operacion), f_desde = trim(g.desde), f_hasta = trim(g.hasta), f_search = trim(g.search);
    const f_estados = Array.isArray(g.estados) ? g.estados.filter(e => ['abierta', 'en_gestion', 'resuelta', 'reporte'].includes(e)) : [];
    return novedades_vista_para_sesion().filter(n => {
        if (f_estados.length) { if (!f_estados.includes(n.estado)) return false; }
        else if (f_estado === 'activas') { if (!['abierta', 'en_gestion'].includes(n.estado)) return false; }
        else if (f_estado !== '' && f_estado !== 'todas' && n.estado !== f_estado) return false;
        if (f_actor && (n.tipo_actor_reportante || '') !== f_actor) return false;
        if (f_tip && !novedad_tipologias(n).includes(f_tip)) return false;
        if (f_op && !(n.tipo_operacion || []).includes(f_op)) return false;
        const fecha = String(n.fecha_creacion || '').substring(0, 10);
        if (f_desde && fecha < f_desde) return false;
        if (f_hasta && fecha > f_hasta) return false;
        if (f_search && stripos((n.id || '') + (n.tipo_novedad || '') + (n.organizacion || ''), f_search) === -1) return false;
        return true;
    });
}
function exportar_excel(g) {
    const nombres_op = tipos_operacion_nombres();
    const filas = [['ID', 'Tipo de novedad', 'Tipologías', 'Tipo de operación', 'Actor reportante', 'Organización', 'Usuario reportante',
        'Estado', 'Fecha creación', 'Causal', 'Resuelto por', 'Fecha resolución', 'Mensajes en el hilo']];
    novedades_filtradas_export(g).forEach(n => {
        filas.push([
            n.id || '', String(n.tipo_novedad || '').replace(/_/g, ' '), novedad_tipologias(n).join(' / '),
            (n.tipo_operacion || []).map(c => nombres_op[c] || c).join(' / '),
            n.tipo_actor_reportante || '', n.organizacion || '', n.usuario_reportante || '',
            ucfirst(String(n.estado || '').replace(/_/g, ' ')), n.fecha_creacion || '', n.causal || '', n.resuelto_por || '',
            n.fecha_resolucion || '', (n.hilo || []).length,
        ]);
    });
    const csv = '﻿' + filas.map(f => f.map(csv_campo).join(';')).join('\n') + '\n';   // BOM para que Excel lea bien los acentos
    const blob = new Blob([csv], { type: 'text/csv;charset=UTF-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'novedades_' + date('Ymd') + '_' + date('His') + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    return csv;
}

// ══ Páginas base: index, login, logout ════════════════════════════════════════════════════════════════════════════════
NA.pages.index = {
    title: 'NovedApp',
    render() {
        if (!SESSION.usuario) redirigir('login');
        verificar_sesion();
        // Destino según lo que el permiso de la cuenta puede abrir
        if (!tiene_capacidad('ver_dashboard')) {
            if (tiene_capacidad('crear_novedades')) redirigir('nueva_novedad');
            if (puede_parametrizar()) redirigir(parametrizacion_primera_seccion());
            return '<div class="card">Tu permiso no tiene pantallas habilitadas. Contacta al administrador.</div>';
        }
        redirigir(dash_pagina_perfil(SESSION.perfil));
    },
};
NA.pages.logout = { title: 'Salir', render() { sesion_destruir(); redirigir('login'); } };

const LOGIN_FILAS = [
    ['Administracion', [['Administrador', 'admin / admin123'], ['Torre de Control', 'torre_control / torre123'], ['Gestor GHT', 'gestor_ght / ght123']]],
    ['Gestores por Actor', [['7K', 'gestor_7k / 7k123'], ['AdA', 'gestor_ada / ada123'], ['AdC', 'gestor_adc / adc123'], ['BDS', 'gestor_bds / bds123'],
        ['CECO', 'gestor_ceco / ceco123'], ['CEDI', 'gestor_cedi / cedi123'], ['EAI', 'gestor_eai / eai123'], ['EAI Terceros', 'gestor_eai_t / eait123'],
        ['EI', 'gestor_ei / ei123'], ['Entidades Gobierno', 'gestor_egob / egob123'], ['Externo', 'gestor_ext / ext123'], ['OCA', 'gestor_oca / oca123'],
        ['OSL', 'gestor_osl / osl123'], ['OTA', 'gestor_ota / ota123'], ['OTM', 'gestor_otm / otm123'], ['OTT', 'gestor_ott / ott123'],
        ['OTT Terceros', 'gestor_ott_t / ottt123'], ['SPX', 'gestor_spx / spx123'], ['TTE Inbound', 'gestor_tte / tte123'], ['UC', 'gestor_uc / uc123']]],
    ['Reportantes', [['EAI Manuelita', 'reportante_eai / rep123'], ['AdC BOG', 'reportante_adc / radc123'], ['CEDI BG', 'reportante_cedi / rcedi123']]],
];
NA.pages.login = {
    title: 'Iniciar Sesión', css: ['login.css'], bare: true,
    render(ctx) {
        if (SESSION.usuario && usuarios_obtener(SESSION.usuario)) redirigir('index');
        let error = (ctx.extra && ctx.extra.error) || '';
        if (!error && ctx.get.error === 'inactivo') error = 'Tu cuenta ha sido desactivada.';
        const usr = (ctx.extra && ctx.extra.usuario) || '';
        const sub = 'font-size:.75rem;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#94a3b8;margin:.55rem 0 .2rem';
        const erc_local = !!window.NA_ERC && !be_activo();   // entorno local con los usuarios de ERC: sin lista de claves de demostración
        const hints = (be_activo() || erc_local) ? '' : LOGIN_FILAS.map(([t, filas]) => '<div style="' + sub + '">' + t + '</div>' +
            filas.map(([a, b]) => '<div class="login-hint__row"><span>' + a + '</span><code>' + b + '</code></div>').join('')).join('');
        const OJO = '<svg id="login-ojo" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">' +
            '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/>' +
            '<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/></svg>';
        const FIGURA = '<svg class="login-brand__figura" width="340" height="400" viewBox="0 0 140 165" fill="none" stroke="white" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
            '<g transform="translate(72,68)"><rect x="-26" y="-24" width="52" height="48" rx="12" transform="rotate(18)"/><rect x="-16" y="-13" width="32" height="26" rx="7" transform="rotate(18)"/>' +
            '<line x1="3" y1="32" x2="1" y2="46"/><circle cx="-6" cy="54" r="5.5"/><circle cx="10" cy="57" r="7.5"/><path d="M-18,67 C-26,76 -18,87 -7,83 C-4,74 -18,67 -18,67 Z"/><path d="M1,46 C13,55 20,68 13,78"/></g></svg>';
        return '<div class="login-shell">' +
            '<div class="login-brand">' + FIGURA +
            '<div class="login-brand__marca"><img class="login-brand__logo" src="assets/logo_ght.jpeg" alt="GHT"><p class="login-brand__empresa">Growers Hub Trading</p></div>' +
            '<div class="login-brand__centro"><p class="login-brand__lema">Novedades operativas,<br>resueltas a tiempo.</p><span class="login-brand__linea"></span></div>' +
            '<p class="login-brand__pie">NovedApp · Sistema de Novedades</p></div>' +
            '<div class="login-card"><div class="login-logo-movil"><img src="assets/logo_ght.jpeg" alt="GHT Growers Hub Trading"></div>' +
            '<h1 class="login-card__titulo">NovedApp</h1><p class="login-card__sub">Ingrese sus credenciales para acceder al sistema.</p>' +
            (error ? '<div class="alert alert--error" role="alert">' + h(error) + '</div>' : '') +
            '<form method="post"><div class="login-form__group"><label for="usuario">Usuario</label>' +
            '<input type="text" id="usuario" name="usuario" required autocomplete="username" autocapitalize="none" spellcheck="false" value="' + h(usr) + '" placeholder="' + (erc_local ? 'Ej: PL-NOMBRE' : 'Nombre de usuario') + '">' +
            '<p class="login-sigla" id="login-sigla" role="status" aria-live="polite" hidden></p></div>' +
            '<div class="login-form__group"><label for="password">Contraseña</label><div class="login-clave">' +
            '<input type="password" id="password" name="password" required autocomplete="current-password" placeholder="••••••••">' +
            '<button type="button" class="login-clave__ver" id="login-ver" aria-label="Mostrar contraseña" aria-pressed="false">' + OJO + '</button></div></div>' +
            '<button type="submit" class="login-form__submit">Ingresar</button></form>' +
            (be_activo() ? '<p class="login-nota">¿Olvidaste tu contraseña? Pídele al administrador que la restablezca.</p>' :
                (hints ? '<div class="login-hint"><div class="login-hint__title">Usuarios de prueba</div>' + hints + '</div>' : '') +
                '<p class="login-nota">' + (erc_local ? 'Entorno local con los usuarios de ERC.' : 'Demo estática (GitHub Pages).') + ' Los datos se guardan solo en este navegador. ' +
                '<a href="#" data-restablecer="1">Restablecer datos</a></p>') +
            '</div></div>';
    },
    /** Con Supabase la entrada es asíncrona (Auth): el formulario se gestiona aquí y no con el enrutador. */
    mount(raiz) {
        const ver = raiz.querySelector('#login-ver'), campo = raiz.querySelector('#password');
        if (ver && campo) ver.addEventListener('click', () => {   // mostrar u ocultar la contraseña
            const mostrar = campo.type === 'password';
            campo.type = mostrar ? 'text' : 'password';
            ver.setAttribute('aria-pressed', mostrar ? 'true' : 'false'); ver.setAttribute('aria-label', mostrar ? 'Ocultar contraseña' : 'Mostrar contraseña');
        });
        // Primer filtro: la sigla del usuario (SIGLA-nombre) dice a qué empresa pertenece. Solo con cuentas de ERC en modo local.
        const campoU = raiz.querySelector('#usuario'), aviso = raiz.querySelector('#login-sigla');
        if (campoU && aviso && !be_activo()) {
            const pintarSigla = () => {
                const f = login_filtro_sigla(campoU.value);
                aviso.className = 'login-sigla'; aviso.hidden = true;
                if (!f || f.vacio) return;
                aviso.hidden = false;
                if (!f.conocida) { aviso.classList.add('login-sigla--no'); aviso.textContent = 'La sigla ' + f.sigla + ' no pertenece a ninguna empresa registrada.'; return; }
                aviso.classList.add('login-sigla--si');
                aviso.textContent = f.sigla + ' · ' + (f.varias ? 'varias empresas' : f.organizacion) + (f.tipos.length ? ' · ' + f.tipos.join(', ') : '') + (f.provisional ? ' (empresa por asignar)' : '');
            };
            campoU.addEventListener('input', pintarSigla); pintarSigla();
        }
        if (!be_activo()) return;
        const form = raiz.querySelector('form'); if (!form) return;
        form.setAttribute('data-no-router', '1');
        form.addEventListener('submit', async e => {
            e.preventDefault();
            const boton = form.querySelector('button[type=submit]'), caja = raiz.querySelector('.login-card');
            const campoUsuario = form.querySelector('#usuario'), campoClave = form.querySelector('#password');
            const usuario = trim(campoUsuario.value), clave = campoClave.value;
            boton.disabled = true; boton.textContent = 'Ingresando…';
            let res;
            try { res = await be_login(usuario, clave); } catch (err) { console.error(err); res = { ok: false, error: 'No se pudo conectar con el servidor. Intenta de nuevo.' }; }
            if (res.ok) { ir(destino_pendiente()); return; }
            boton.disabled = false; boton.textContent = 'Ingresar';
            let al = caja.querySelector('.alert--error');
            if (!al) { al = document.createElement('div'); al.className = 'alert alert--error'; al.setAttribute('role', 'alert'); caja.insertBefore(al, form); }
            al.textContent = res.error;
            campoClave.value = ''; campoClave.focus();
        });
    },
    post(ctx, d) {
        const user = trim(d.usuario).toLowerCase(), pass = trim(d.password), usuarios = usuarios_todos();   // en ERC el usuario se escribe en mayúsculas; aquí se guarda en minúsculas
        let error = '';
        const filtro = login_filtro_sigla(user);   // primer filtro: la sigla debe pertenecer a una empresa conocida
        if (filtro && filtro.sigla && !filtro.conocida) error = 'La sigla ' + filtro.sigla + ' no pertenece a ninguna empresa registrada.';
        else if (usuarios[user]) {
            const u = usuarios[user];
            if (!u.activo) error = 'Tu cuenta esta desactivada. Contacta al administrador.';
            else if (usuarios_clave_valida(u, pass)) { sesion_iniciar(user, u); return { redirect: destino_pendiente() }; }
            else error = 'Contraseña incorrecta.';
        } else error = 'Usuario no encontrado.';
        return { render: true, error, usuario: d.usuario || '' };
    },
};

// ══ Enrutador ═════════════════════════════════════════════════════════════════════════════════════════════════════════
function ruta_actual() {
    const hs = (location.hash || '').replace(/^#\/?/, '');
    const i = hs.indexOf('?');
    return { route: (i < 0 ? hs : hs.slice(0, i)) || 'index', query: i < 0 ? '' : hs.slice(i + 1) };
}
/** Destino guardado antes de pedir el inicio de sesión (se usa una sola vez); si no hay, el inicio. */
function destino_pendiente() {
    try { const d = window.sessionStorage.getItem('novedapp.destino'); window.sessionStorage.removeItem('novedapp.destino'); if (d && /^[a-z_]+(\?[^#]*)?$/.test(d)) return d; } catch (x) { /* nada */ }
    return 'index';
}
function clave_sin_ver(route, get) { const g = Object.assign({}, get); delete g.ver; return route + '?' + http_build_query(g); }

function ir(destino) {   // destino = 'ruta?query' (sin #/)
    const nuevo = '#/' + String(destino).replace(/^#?\/?/, '');
    if (location.hash === nuevo) pintar('GET', {}, null); else location.hash = nuevo;
}

function pintar(method, post, extra) {
    const { route, query } = ruta_actual();
    const app = document.getElementById('app');
    const page = NA.pages[route];
    REQUEST = { method, route, get: parse_str(query), post: post || {} };
    const ctx = { route, get: REQUEST.get, method, post: REQUEST.post, extra };
    window.PARAM_SOLO_VER = false;
    try {
        if (!page) { app.innerHTML = '<main class="container"><div class="card"><h2>Página no encontrada</h2><p><a href="' + R('index') + '">Ir al inicio</a></p></div></main>'; return; }
        if (method === 'POST' && page.post) {
            const res = page.post(ctx, post);
            if (res && res.redirect) { ir(res.redirect); return; }
            if (res && res.render) { REQUEST.method = 'GET'; ctx.method = 'GET'; ctx.extra = res; }
            else { REQUEST.method = 'GET'; ctx.method = 'GET'; }
        }
        if (!page.bare && !SESSION.usuario) redirigir('login');
        const cuerpo = page.render(ctx);
        aplicar_css(page.css);
        document.title = (page.title || 'NovedApp') + ' — NovedApp';
        app.innerHTML = page.bare ? cuerpo : header_html(route) + cuerpo + footer_html();
        NA_CTX = ctx;
        NA_ULTIMA_CLAVE = clave_sin_ver(route, REQUEST.get);
        if (page.mount) page.mount(app, ctx);
        window.scrollTo(0, 0);
        // En los tableros, al elegir un estado o un indicador se baja a la barra de filtros y la lista (si no, quedan fuera de la pantalla)
        if (/^dashboard_/.test(route) && (REQUEST.get.estado !== undefined || REQUEST.get.estados !== undefined || REQUEST.get.rol)) {
            const f = app.querySelector('form[data-route]');
            if (f) {
                const cab = document.querySelector('.site-header'), margen = (cab ? cab.getBoundingClientRect().height : 0) + 8;
                window.scrollTo(0, Math.max(0, f.getBoundingClientRect().top + window.scrollY - margen));
            }
        }
    } catch (e) {
        if (e instanceof NARedirect) {
            // Sin sesión: se recuerda a dónde iba (p. ej. el enlace de un correo) para llevarlo ahí tras entrar
            // («logout» no se recuerda: al iniciar sesión cerraría la sesión de inmediato)
            if (/^login(\?|$)/.test(e.ruta) && !['login', 'index', 'logout'].includes(route)) { try { window.sessionStorage.setItem('novedapp.destino', route + (query ? '?' + query : '')); } catch (x) { /* nada */ } }
            ir(e.ruta); return;
        }
        console.error(e);
        app.innerHTML = '<main class="container"><div class="alert alert--error">Ocurrió un error al mostrar la página: ' + h(e.message) + '</div></main>';
    }
}

window.addEventListener('hashchange', () => {
    const { route, query } = ruta_actual();
    // Abrir o cerrar el panel de detalle solo cambia «ver»: no se repinta el tablero (lo gestiona panel_detalle.js)
    if (NA_ULTIMA_CLAVE && clave_sin_ver(route, parse_str(query)) === NA_ULTIMA_CLAVE) { REQUEST.get = parse_str(query); return; }
    pintar('GET', {}, null);
});

// ── Formularios: GET → cambia la URL; POST → ejecuta page.post y repinta ─────────────────────────────────────────────────
/** Archivos elegidos en el último formulario enviado: la cadena de datos solo lleva el nombre, así que los binarios se guardan aparte. */
let NA_ARCHIVOS = [];
function datos_formulario(form, submitter) {
    let fd;
    try { fd = submitter ? new FormData(form, submitter) : new FormData(form); } catch (e) { fd = new FormData(form); }
    const usp = new URLSearchParams();
    NA_ARCHIVOS = [];
    fd.forEach((v, k) => {
        const esArchivo = typeof File !== 'undefined' && v instanceof File;
        if (esArchivo && v.size > 0) NA_ARCHIVOS.push(v);
        usp.append(k, esArchivo ? v.name : v);
    });
    return usp.toString();
}
document.addEventListener('submit', e => {
    const form = e.target;
    if (e.defaultPrevented || !form.closest || !form.closest('#app') || form.hasAttribute('data-no-router')) return;
    e.preventDefault();
    const qs = datos_formulario(form, e.submitter);
    if ((form.getAttribute('method') || 'get').toLowerCase() === 'post') {
        pintar('POST', parse_str(qs), null);
    } else {
        const ruta = form.dataset.route || ruta_actual().route;
        location.hash = '#/' + ruta + (qs ? '?' + qs : '');
    }
});

// ── Clics globales: notificaciones, exportar, restablecer ───────────────────────────────────────────────────────────────
function cerrar_menus_movil(salvo) {
    document.querySelectorAll('[data-menu-lista].is-open').forEach(m => {
        if (m === salvo) return;
        m.classList.remove('is-open');
        const b = document.querySelector('[data-menu="' + m.id + '"]'); if (b) b.setAttribute('aria-expanded', 'false');
    });
}
document.addEventListener('click', e => {
    const t = e.target;
    if (!t.closest) return;
    const mt = t.closest('[data-menu]');
    if (mt) {   // botón de lista desplegable (menú del encabezado, secciones de parametrización)
        const m = document.getElementById(mt.dataset.menu);
        cerrar_menus_movil(m);
        if (m) mt.setAttribute('aria-expanded', m.classList.toggle('is-open') ? 'true' : 'false');
        return;
    }
    if (!t.closest('[data-menu-lista]') || t.closest('[data-menu-lista] a')) cerrar_menus_movil(null);
    const btn = t.closest('#notif-btn');
    const panel = document.getElementById('notif-panel');
    if (btn && panel) { btn.setAttribute('aria-expanded', panel.classList.toggle('open') ? 'true' : 'false'); return; }
    const ac = t.closest('[data-notif]');
    if (ac) {
        const accion = ac.dataset.notif, hacer = () => { notif_accion(accion, ac.dataset.nid || ''); notif_refrescar(); };
        if (accion === 'limpiar_todas') {
            confirmarAccion({ title: 'Limpiar notificaciones', text: 'Se eliminarán todas tus notificaciones, leídas y sin leer. Esta acción no se puede deshacer.', ok: 'Limpiar todo' }, hacer);
        } else hacer();
        return;
    }
    const ft = t.closest('[data-notif-filtro]');
    if (ft) {
        document.querySelectorAll('.notif-filter-tab').forEach(x => x.classList.remove('active'));
        ft.classList.add('active');
        document.querySelectorAll('.notif-item2').forEach(i => i.classList.toggle('hidden-filter', ft.dataset.notifFiltro === 'noleidas' && !i.classList.contains('unread')));
        return;
    }
    const ex = t.closest('a[data-export]');
    if (ex) { e.preventDefault(); exportar_excel(parse_str((ex.getAttribute('href') || '').split('?')[1] || '')); return; }
    const rs = t.closest('[data-restablecer]');
    if (rs) {
        e.preventDefault();
        confirmarAccion({ title: 'Restablecer datos de demostración', text: 'Se borrarán las novedades, usuarios, catálogos y permisos que hayas modificado en este navegador y se volverá a los datos iniciales.', ok: 'Restablecer' },
            () => { db_restablecer(); sesion_destruir(); location.hash = '#/login'; location.reload(); });
        return;
    }
    if (panel && panel.classList.contains('open') && !t.closest('#notif-panel')) {
        panel.classList.remove('open');
        const b = document.getElementById('notif-btn'); if (b) b.setAttribute('aria-expanded', 'false');
    }
});
document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
        const abierta = document.querySelector('[data-menu-lista].is-open');
        if (abierta) { cerrar_menus_movil(null); const b = document.querySelector('[data-menu="' + abierta.id + '"]'); if (b) b.focus(); }
    }
    const panel = document.getElementById('notif-panel');
    if (e.key === 'Escape' && panel && panel.classList.contains('open')) {
        panel.classList.remove('open');
        const b = document.getElementById('notif-btn'); if (b) { b.setAttribute('aria-expanded', 'false'); b.focus(); }
    }
});

// ══ Arranque ══════════════════════════════════════════════════════════════════════════════════════════════════════════
async function na_iniciar() {
    sesion_cargar();
    try { sedes_sembrar(); organizaciones_limpiar_ubicacion(); } catch (e) { console.error('sedes_sembrar', e); }
    try { empresas_erc_sembrar(); } catch (e) { console.error('empresas_erc_sembrar', e); }
    try { erc_pendientes_resolver(); } catch (e) { console.error('erc_pendientes_resolver', e); }
    try { erc_areas_a_ght(); } catch (e) { console.error('erc_areas_a_ght', e); }
    try { cargos_sembrar(); } catch (e) { console.error('cargos_sembrar', e); }
    if (be_configurado()) {
        document.getElementById('app').innerHTML = '<main class="container"><p style="padding:2rem;text-align:center;color:#64748b">Conectando con el servidor…</p></main>';
        try { await be_arrancar(); }
        catch (e) {
            console.error(e);
            document.getElementById('app').innerHTML = '<main class="container"><div class="alert alert--error" role="alert">No se pudo conectar con el servidor: ' + h(be_mensaje_error(e)) +
                '. <a href="" onclick="location.reload();return false">Reintentar</a></div></main>';
            return;
        }
    }
    pintar('GET', {}, null);
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', na_iniciar); else na_iniciar();
