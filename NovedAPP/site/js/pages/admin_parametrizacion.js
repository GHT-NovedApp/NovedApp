/* js/pages/admin_parametrizacion.js — Pantallas de Parametrización:
 *   admin_usuarios, admin_permisos, admin_organizaciones, admin_operaciones, admin_tipologias, admin_panel
 * (equivalen a pages/admin_*.php; el JS inline de cada PHP pasa a mount()). Todo va dentro de una función para no
 * contaminar el ámbito global compartido con las demás páginas. */
(function () {
    'use strict';

    // ── Utilidades locales ───────────────────────────────────────────────────────────────────────────────────────────
    /** (int) de PHP sobre un valor de formulario; null si viene vacío o ausente. */
    function id_o_null(v) {
        if (v === undefined || v === null || v === '') return null;
        return parseInt(v, 10) || 0;
    }
    /** Lee y borra de la sesión un borrador de formulario ($_SESSION['form_x']). */
    function borrador_tomar(clave) {
        const b = SESSION[clave] || null;
        delete SESSION[clave];
        sesion_guardar();
        return b;
    }
    function borrador_poner(clave, datos) {
        SESSION[clave] = datos;
        sesion_guardar();
    }
    function sin_claves(obj, claves) {
        const r = {};
        Object.keys(obj || {}).forEach(k => { if (!claves.includes(k)) r[k] = obj[k]; });
        return r;
    }
    function cerrar_dialogo(d) { if (d && typeof d.close === 'function') d.close(); else if (d) d.removeAttribute('open'); }
    const SVG_LUPA = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>';

    // Estado que render() deja para mount() (lo que en PHP se imprimía dentro del <script> inline)
    const ESTADO = { usuarios: null, organizaciones: null, operaciones: null, tipologias: null };

    // ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════
    // admin_panel.php — redirección (Administración se fusionó en Parametrización)
    // ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════
    NA.pages.admin_panel = {
        title: 'Parametrización',
        render(ctx) {
            redirigir((ctx.get.s || '') === 'fincas' ? 'admin_organizaciones' : 'admin_usuarios');
        },
    };

    // ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════
    // admin_usuarios.php
    // ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════
    NA.pages.admin_usuarios = {
        title: 'Parametrización — Usuarios',
        css: ['dashboard.css', 'parametrizacion.css'],

        post(ctx, d) {
            verificar_parametrizacion('usuarios');
            const yo = { usuario: SESSION.usuario, perfil: SESSION.perfil };
            const accion = d.accion || '';
            const usuario = trim(d.usuario_original || '');
            let ok, texto;
            if (accion === 'guardar') {
                const original = usuario !== '' ? usuario : null;
                const previo = original !== null ? usuarios_obtener(original) : null;
                const actor = trim(d.tipo_actor || '');
                const org = trim(d.organizacion || '');
                // La organización debe estar registrada y activa para ese tipo de actor (o ser la que el usuario ya tenía)
                const validas = (organizaciones_por_tipo_activas()[actor] || []).map(o => o.nombre);
                const sin_cambio = previo && previo.tipo_actor === actor && previo.organizacion === org;
                if (actor !== '' && org !== '' && !validas.includes(org) && !sin_cambio) {
                    [ok, texto] = [false, 'La organización elegida no está registrada o activa para ese tipo de actor.'];
                } else {
                    [ok, texto] = usuarios_guardar(d, original, yo);
                }
                flash_poner('usuarios', ok, texto);
                if (!ok) borrador_poner('form_usuarios', sin_claves(d, ['password', 'csrf']));
            } else if (accion === 'password') {
                [ok, texto] = usuarios_cambiar_password(usuario, String(d.password || ''), yo);
                flash_poner('usuarios', ok, texto);
            } else if (accion === 'estado') {
                [ok, texto] = usuarios_cambiar_estado(usuario, yo);
                flash_poner('usuarios', ok, texto);
            }
            return { redirect: 'admin_usuarios' };
        },

        render() {
            verificar_parametrizacion('usuarios');
            const yo = { usuario: SESSION.usuario, perfil: SESSION.perfil };
            const soy_admin = yo.perfil === 'administrador';
            const flash = flash_tomar('usuarios');
            const borrador = borrador_tomar('form_usuarios');
            ESTADO.usuarios = { borrador };

            const usuarios = usuarios_todos();
            const siglas_org = organizaciones_siglas_por_nombre();   // para mostrar «SIGLA - Organización»
            const tipos_actor = organizaciones_tipos_actor();
            const cargos = sort_natural_ci(array_unique(Object.values(usuarios).map(u => u.rol_organizacional).filter(Boolean)));

            // Cuentas de ERC: datos de contacto bajo el usuario (los conductores se muestran en su propia sección)
            const info_erc = u => {
                const partes = [u.cedula ? 'CC ' + u.cedula : '', u.telefono || ''].filter(Boolean);
                return partes.length ? '<span class="pz-erc">' + h(partes.join(' · ')) + '</span>' : '';
            };
            // Sedes de cada usuario: «Todas (9)» o las que tiene asignadas
            const sedes_org = {};
            organizaciones_todas().forEach(o => { sedes_org[o.tipo_actor + '|' + o.nombre] = (o.sedes || []).filter(x => x.activa !== false).map(x => x.codigo); });
            const sedes_u = u => {
                const tot = sedes_org[u.tipo_actor + '|' + u.organizacion] || [];
                if (!tot.length) return '';
                const mias = (Array.isArray(u.sedes) ? u.sedes : []).filter(c => tot.includes(c));
                return '<span class="pz-sedes-u' + (mias.length && mias.length < tot.length ? ' pz-sedes-u--parcial' : '') + '">' +
                    (mias.length && mias.length < tot.length ? 'Sedes: ' + h(mias.join(', ')) : 'Todas las sedes (' + tot.length + ')') + '</span>';
            };
            const n_conductores = Object.values(usuarios).filter(u => u.tipo_actor === 'CONDUCTOR').length;
            const n_usuarios = Object.keys(usuarios).length - n_conductores;
            let filas = '';
            Object.keys(usuarios).forEach(k => {
                const u = usuarios[k];
                const activo = !empty_(u.activo);
                const es_yo = k === yo.usuario;
                const puedo_tocar = soy_admin || !['administrador', 'torre_control'].includes(u.perfil);
                const buscable = mb_strtolower(u.nombre + ' ' + k + ' ' + u.rol_organizacional + ' ' + u.organizacion + ' ' + u.tipo_actor);
                filas += '<tr class="' + (activo ? '' : 'pz-row--inactivo') + '" data-grupo="' + (u.tipo_actor === 'CONDUCTOR' ? 'conductor' : 'usuario') + '" data-buscar="' + h(buscable) + '" data-perfil="' + h(u.perfil) + '" data-tipo="' + h(u.tipo_actor || '') + '" data-org="' + h(u.organizacion || '') + '" data-cargo="' + h(u.rol_organizacional || '') + '" data-activo="' + (activo ? 1 : 0) + '">' +
                    '<td><span class="pz-name">' + h(u.nombre) + (es_yo ? ' <span class="pz-you">tú</span>' : '') + '</span>' +
                    '<code class="pz-user">' + h(k) + '</code>' + info_erc(u) + '</td>' +
                    '<td>' + (u.rol_organizacional !== '' ? '<span class="pz-badge pz-cargo">' + h(u.rol_organizacional) + '</span>' : '<span class="pz-empty">Sin definir</span>') + '</td>' +
                    '<td><span class="pz-org">' + h(u.organizacion ? org_etiqueta(u.organizacion, u.sigla || siglas_org[u.organizacion]) : '—') + '</span><span class="pz-actor">' + h(u.tipo_actor) + '</span>' + sedes_u(u) + '</td>' +
                    '<td>' + badge_permiso(u.perfil) +
                    (perfil_admite_cuenta(u.perfil) && !empty_(u.puede_parametrizar) ? '<span class="pz-extra">+ parametriza</span>' : '') + '</td>' +
                    '<td><span class="pz-badge pz-estado ' + (activo ? 'pz-estado--activo' : 'pz-estado--inactivo') + '">' + (activo ? 'Activo' : 'Inactivo') + '</span></td><td>';
                if (puedo_tocar) {
                    filas += '<div class="pz-actions">' +
                        '<button type="button" class="pz-btn" data-editar="' + h(k) + '" aria-label="Editar ' + h(u.nombre) + '">Editar</button>' +
                        '<button type="button" class="pz-btn" data-clave="' + h(k) + '" aria-label="Cambiar contraseña de ' + h(u.nombre) + '">Contraseña</button>';
                    if (!es_yo) {
                        filas += '<form method="post"' +
                            (activo ? ' data-confirm-title="Inactivar usuario" data-confirm="' + h(u.nombre + ' (' + k + ')') + ' no podrá iniciar sesión hasta que lo vuelvas a activar. Sus novedades se conservan." data-confirm-ok="Inactivar"' : '') + '>' +
                            '<input type="hidden" name="accion" value="estado">' +
                            '<input type="hidden" name="usuario_original" value="' + h(k) + '">' +
                            '<button type="submit" class="pz-btn ' + (activo ? 'pz-btn--warn' : '') + '">' + (activo ? 'Inactivar' : 'Activar') + '</button></form>';
                    }
                    filas += '</div>';
                } else {
                    filas += '<span class="pz-empty">Solo un administrador</span>';
                }
                filas += '</td></tr>';
            });

            const optsPermiso = Object.keys(PERMISOS_SISTEMA).map(k => '<option value="' + k + '">' + h(PERMISOS_SISTEMA[k].label) + '</option>').join('');
            // «Tipo de actor»: primero los de erc_empresas (data/erc_actores.local.js, generado desde Turso); se conservan los que ya usa la app
            // (CONDUCTOR, TDC…) para no dejar sin tipo a los usuarios existentes. Sin ese archivo, solo los de la app.
            const ERC_ACT = (typeof NA_ERC_ACTORES !== 'undefined' && NA_ERC_ACTORES && NA_ERC_ACTORES.actores) ? NA_ERC_ACTORES : null;
            const tipos_lista = ERC_ACT ? array_unique(ERC_ACT.tipos.map(t => t.codigo).concat(tipos_actor)) : tipos_actor;
            const optsActor = tipos_lista.map(t => '<option value="' + h(t) + '">' + h(t) + '</option>').join('');
            const optsCargos = cargos.map(c => '<option value="' + h(c) + '">').join('');
            const cardsPerm = Object.keys(PERMISOS_SISTEMA).map(k =>
                '<label class="pz-perm-card"><input type="radio" name="perfil" value="' + k + '" required>' +
                '<span class="pz-perm-card__body">' + badge_permiso(k) + '<span class="pz-perm-card__desc">' + h(PERMISOS_SISTEMA[k].desc) + '</span></span></label>').join('');

            return '<div class="card">' + parametrizacion_tabs('usuarios') + flash_mostrar(flash) +
                '<div class="pz-grupos" role="tablist" aria-label="Tipo de cuentas">' +
                '<button type="button" role="tab" class="pz-grupo" id="pz-g-usuario" data-grupo="usuario" aria-selected="true">Usuarios <span class="pz-grupo__n">' + n_usuarios + '</span></button>' +
                '<button type="button" role="tab" class="pz-grupo" id="pz-g-conductor" data-grupo="conductor" aria-selected="false">Conductores <span class="pz-grupo__n">' + n_conductores + '</span></button></div>' +
                '<div class="pz-toolbar"><div class="pz-search">' + SVG_LUPA +
                '<input type="search" id="pz-buscar" aria-label="Buscar usuarios" placeholder="Buscar por nombre, usuario, cargo u organización…"></div>' +
                '<select id="pz-f-tipo" aria-label="Filtrar por tipo de actor"><option value="">Todos los tipos de actor</option></select>' +
                '<select id="pz-f-org" aria-label="Filtrar por organización"><option value="">Todas las organizaciones</option></select>' +
                '<select id="pz-f-permiso" aria-label="Filtrar por permisos del sistema"><option value="">Todos los permisos</option>' + optsPermiso + '</select>' +
                '<select id="pz-f-cargo" aria-label="Filtrar por rol en la empresa" disabled><option value="">Rol: elige un tipo u organización</option></select>' +
                '<select id="pz-f-estado" aria-label="Filtrar por estado"><option value="">Todos los estados</option><option value="1">Activos</option><option value="0">Inactivos</option></select>' +
                '<button type="button" class="btn btn--primary btn--sm pz-nuevo" id="pz-btn-nuevo">+ Nuevo usuario</button></div>' +
                '<p class="pz-count" id="pz-count" aria-live="polite"></p>' +
                '<div class="table-wrap"><table class="pz-table" id="pz-tabla"><caption class="visually-hidden">Usuarios del sistema</caption>' +
                '<thead><tr><th scope="col">Usuario</th><th scope="col">Rol en la empresa</th><th scope="col">Organización</th><th scope="col">Permisos del sistema</th><th scope="col">Estado</th>' +
                '<th scope="col"><span class="visually-hidden">Acciones</span></th></tr></thead><tbody>' + filas + '</tbody></table>' +
                '<p class="pz-empty-msg" id="pz-vacio" hidden>Ningún usuario coincide con los filtros.</p></div></div>' +

                // Diálogo: crear / editar usuario
                '<dialog class="pz-dialog" id="dlg-usuario" aria-labelledby="dlg-usuario-titulo">' +
                '<form method="post" id="form-usuario" autocomplete="off">' +
                '<input type="hidden" name="accion" value="guardar"><input type="hidden" name="usuario_original" id="u-original" value="">' +
                '<header class="pz-dialog__head"><h2 id="dlg-usuario-titulo">Nuevo usuario</h2><button type="button" class="pz-x" data-cerrar aria-label="Cerrar">&times;</button></header>' +
                '<div class="pz-dialog__body">' +
                '<fieldset class="pz-group"><legend>Cuenta</legend><div class="pz-grid">' +
                '<div class="pz-field"><label for="u-usuario">Usuario <span class="req">*</span></label><input type="text" id="u-usuario" name="usuario" maxlength="30" required placeholder="eai.manuelita"><small id="u-usuario-ayuda" class="pz-help" hidden>No se puede cambiar: ya tiene novedades asociadas.</small></div>' +
                '<div class="pz-field" id="u-clave-wrap"><label for="u-clave">Contraseña inicial <span class="req">*</span></label><input type="password" id="u-clave" name="password" minlength="6" maxlength="72" autocomplete="new-password" placeholder="Mínimo 6 caracteres"></div>' +
                '<div class="pz-field pz-field--full"><label for="u-nombre">Nombre completo <span class="req">*</span></label><input type="text" id="u-nombre" name="nombre" maxlength="80" required placeholder="Nombre y apellido"></div>' +
                '<div class="pz-field pz-field--full"><label for="u-cedula">Cédula <span class="pz-opt">(opcional)</span></label><input type="text" id="u-cedula" name="cedula" maxlength="20" inputmode="numeric" autocomplete="off" placeholder="Solo números"><small class="pz-help">Se muestra en los datos terrestres cuando se elige a este conductor.</small></div>' +
                '<div class="pz-field pz-field--full"><label for="u-correo">Correo electrónico</label><input type="email" id="u-correo" name="correo" maxlength="200" autocomplete="off" placeholder="nombre@empresa.com"><small class="pz-help">Opcional. Se usa solo para enviarle los avisos de novedades.</small></div>' +
                '</div></fieldset>' +
                '<fieldset class="pz-group"><legend>Rol en la empresa</legend>' +
                '<p class="pz-group__hint">El cargo real de la persona y dónde trabaja. No define lo que puede hacer en NovedApp.</p><div class="pz-grid">' +
                '<div class="pz-field pz-field--full"><label for="u-cargo">Cargo <span class="pz-opt">(opcional)</span></label>' +
                '<input type="text" id="u-cargo" name="rol_organizacional" maxlength="80" list="lista-cargos" placeholder="Analista SST, Coordinador logístico…">' +
                '<datalist id="lista-cargos">' + optsCargos + '</datalist></div>' +
                '<div class="pz-field"><label for="u-actor">Tipo de actor <span class="req">*</span></label>' +
                '<select id="u-actor" name="tipo_actor" required><option value="">Seleccione…</option>' + optsActor + '</select></div>' +
                '<div class="pz-field" id="u-sigla-wrap"' + (ERC_ACT ? '' : ' hidden') + '><label for="u-sigla">Actor <span class="pz-opt">(opcional)</span></label>' +
                '<select id="u-sigla" name="sigla" disabled><option value="">Primero elige el tipo de actor</option></select>' +
                '<small class="pz-help">Sigla de la empresa en ERC.</small></div>' +
                '<div class="pz-field pz-field--full"><label for="u-org">Organización / Finca <span class="req">*</span></label>' +
                '<select id="u-org" name="organizacion" required disabled><option value="">Primero elige el tipo de actor</option></select>' +
                '<small class="pz-help"><a href="' + R('admin_organizaciones') + '">¿No aparece? Créala en Fincas y Organizaciones</a></small></div>' +
                '</div></fieldset>' +
                '<fieldset class="pz-group" id="u-sedes-group"><legend>Sedes con acceso</legend><input type="hidden" name="sedes_form" value="1">' +
                '<p class="pz-group__hint" id="u-sedes-hint">Qué sedes de su organización puede ver la persona y en cuáles puede reportar novedades.</p>' +
                '<div class="pz-sedes-acc" id="u-sedes-acc" hidden><button type="button" class="pz-btn" id="u-sedes-todas">Marcar todas</button><button type="button" class="pz-btn" id="u-sedes-ninguna">Quitar todas</button>' +
                '<span class="pz-sedes-cuenta" id="u-sedes-cuenta"></span></div>' +
                '<div id="u-sedes" class="pz-sedes-checks"></div>' +
                '<p class="pz-sedes-nota" id="u-sedes-nota"></p></fieldset>' +
                '<fieldset class="pz-group" id="u-permisos-group"><legend>Permisos del sistema</legend>' +
                '<p class="pz-group__hint" id="u-permisos-hint">Qué puede hacer la persona dentro de la aplicación.</p>' +
                '<div class="pz-perms">' + cardsPerm + '</div>' +
                '<label class="pz-check" id="u-param-wrap" hidden><input type="checkbox" name="puede_parametrizar" value="1" id="u-param"> Permitir que esta cuenta parametrice (usuarios, organizaciones y catálogos), si su permiso está en «Según cuenta»</label>' +
                '</fieldset></div>' +
                '<footer class="pz-dialog__foot"><button type="button" class="btn btn--outline btn--sm" data-cerrar>Cancelar</button>' +
                '<button type="submit" class="btn btn--primary btn--sm" id="u-guardar">Guardar</button></footer></form></dialog>' +

                // Diálogo: cambiar contraseña
                '<dialog class="pz-dialog pz-dialog--sm" id="dlg-clave" aria-labelledby="dlg-clave-titulo">' +
                '<form method="post" autocomplete="off"><input type="hidden" name="accion" value="password"><input type="hidden" name="usuario_original" id="c-usuario" value="">' +
                '<header class="pz-dialog__head"><h2 id="dlg-clave-titulo">Cambiar contraseña</h2><button type="button" class="pz-x" data-cerrar aria-label="Cerrar">&times;</button></header>' +
                '<div class="pz-dialog__body"><p class="pz-group__hint" id="c-texto"></p>' +
                '<div class="pz-field"><label for="c-clave">Nueva contraseña <span class="req">*</span></label><input type="password" id="c-clave" name="password" minlength="6" maxlength="72" required autocomplete="new-password" placeholder="Mínimo 6 caracteres"></div></div>' +
                '<footer class="pz-dialog__foot"><button type="button" class="btn btn--outline btn--sm" data-cerrar>Cancelar</button>' +
                '<button type="submit" class="btn btn--primary btn--sm">Restablecer contraseña</button></footer></form></dialog>';
        },

        mount() {
            const ERC_ACT = (typeof NA_ERC_ACTORES !== 'undefined' && NA_ERC_ACTORES && NA_ERC_ACTORES.actores) ? NA_ERC_ACTORES : null;   // render() y mount() son ámbitos distintos
            const usuarios = usuarios_todos();
            const bloqueados = usuarios_con_historial(Object.keys(usuarios));
            const USUARIOS = {};
            Object.keys(usuarios).forEach(k => {
                const u = usuarios[k];
                USUARIOS[k] = {
                    nombre: u.nombre, correo: u.correo || '', cedula: u.cedula || '', cargo: u.rol_organizacional, tipo_actor: u.tipo_actor, organizacion: u.organizacion, perfil: u.perfil, sigla: u.actor_sigla || u.sigla || '',
                    sedes: Array.isArray(u.sedes) ? u.sedes : [], param: !empty_(u.puede_parametrizar), usuario_fijo: bloqueados.includes(k), privilegiado: ['administrador', 'torre_control'].includes(u.perfil),
                };
            });
            const ORGS = organizaciones_por_tipo_activas();
            const SOY_ADMIN = SESSION.perfil === 'administrador';
            const BORRADOR = ESTADO.usuarios && ESTADO.usuarios.borrador;

            const dlgU = document.getElementById('dlg-usuario'), dlgC = document.getElementById('dlg-clave');
            const $ = id => document.getElementById(id);

            document.querySelectorAll('[data-cerrar]').forEach(b => b.addEventListener('click', () => cerrar_dialogo(b.closest('dialog'))));
            [dlgU, dlgC].forEach(d => d.addEventListener('click', e => { if (e.target === d) cerrar_dialogo(d); }));

            function cargarOrgs(actor, seleccionada) {
                const sel = $('u-org'), lista = (ORGS[actor] || []).slice();
                sel.innerHTML = '';
                if (!actor) { sel.disabled = true; sel.innerHTML = '<option value="">Primero elige el tipo de actor</option>'; return; }
                sel.disabled = false;
                const o0 = document.createElement('option'); o0.value = ''; o0.textContent = lista.length ? 'Seleccione…' : 'No hay organizaciones activas para este actor'; sel.appendChild(o0);
                const nombres = lista.map(o => o.nombre);
                if (seleccionada && nombres.indexOf(seleccionada) === -1) lista.unshift({ nombre: seleccionada, ubicacion: '', actual: true });
                lista.forEach(o => {
                    const op = document.createElement('option'); op.value = o.nombre;
                    op.textContent = org_etiqueta(o.nombre, o.sigla) + (o.ubicacion ? ' · ' + o.ubicacion : '') + (o.actual ? ' (actual)' : '');
                    if (o.nombre === seleccionada) op.selected = true;
                    sel.appendChild(op);
                });
            }
            // «Actor»: siglas de erc_empresas del tipo elegido (solo si existe data/erc_actores.local.js)
            function cargarActores(tipo, seleccionada) {
                const sel = $('u-sigla'); if (!sel || !ERC_ACT) return;
                const lista = (ERC_ACT.actores[tipo] || []).slice();
                sel.innerHTML = '';
                if (!tipo) { sel.disabled = true; sel.innerHTML = '<option value="">Primero elige el tipo de actor</option>'; return; }
                const hayActual = seleccionada && !lista.some(x => x.sigla === seleccionada);
                if (!lista.length && !hayActual) { sel.disabled = true; sel.innerHTML = '<option value="">Sin actores en ERC para este tipo</option>'; return; }
                sel.disabled = false;
                const o0 = document.createElement('option'); o0.value = ''; o0.textContent = 'Sin actor'; sel.appendChild(o0);
                if (hayActual) lista.unshift({ sigla: seleccionada, razon: '', actual: true });
                lista.forEach(x => {
                    const op = document.createElement('option'); op.value = x.sigla;
                    op.textContent = x.sigla + (x.razon ? ' · ' + x.razon : '') + (x.actual ? ' (actual)' : '');
                    if (x.sigla === seleccionada) op.selected = true;
                    sel.appendChild(op);
                });
            }
            // Sedes de la organización elegida: casillas (todas marcadas = todas las sedes)
            function pintarSedes(actor, org, marcadas) {
                const caja = $('u-sedes'), nota = $('u-sedes-nota'), acc = $('u-sedes-acc');
                const o = ((ORGS[actor] || []).find(x => x.nombre === org)) || null;
                const lista = (o && o.sedes) || [];
                caja.innerHTML = '';
                acc.hidden = lista.length === 0;
                nota.innerHTML = !org ? 'Elige primero la organización para ver sus sedes.'
                    : (lista.length === 0 ? 'Esta organización no tiene sedes: ve todo lo suyo. Puedes crearlas en <a href="' + R('admin_organizaciones') + '">Fincas y Organizaciones</a>.' : '');
                const todas = !marcadas || marcadas.length === 0;
                lista.forEach(s => {
                    const l = document.createElement('label'); l.className = 'pz-check pz-sede-check';
                    const i = document.createElement('input'); i.type = 'checkbox'; i.name = 'sedes[]'; i.value = s.codigo; i.checked = todas || marcadas.includes(s.codigo);
                    l.appendChild(i); l.appendChild(document.createTextNode(' ' + s.codigo + ' · ' + s.nombre));
                    i.addEventListener('change', contarSedes);
                    caja.appendChild(l);
                });
                contarSedes();
            }
            function contarSedes() {
                const t = document.querySelectorAll('#u-sedes input').length, m = document.querySelectorAll('#u-sedes input:checked').length;
                $('u-sedes-cuenta').textContent = t ? (m === 0 || m === t ? 'Ve todas las sedes (' + t + ')' : m + ' de ' + t + ' sedes') : '';
            }
            $('u-sedes-todas').addEventListener('click', () => { document.querySelectorAll('#u-sedes input').forEach(i => { i.checked = true; }); contarSedes(); });
            $('u-sedes-ninguna').addEventListener('click', () => { document.querySelectorAll('#u-sedes input').forEach(i => { i.checked = false; }); contarSedes(); });
            $('u-actor').addEventListener('change', function () { cargarOrgs(this.value, ''); cargarActores(this.value, ''); pintarSedes(this.value, '', []); });
            $('u-org').addEventListener('change', function () { pintarSedes($('u-actor').value, this.value, []); });

            function actualizarParam() {
                const sel = document.querySelector('input[name="perfil"]:checked');
                $('u-param-wrap').hidden = !(SOY_ADMIN && sel && perfil_admite_cuenta(sel.value));
            }
            document.querySelectorAll('input[name="perfil"]').forEach(r => r.addEventListener('change', actualizarParam));

            function abrirUsuario(clave, borrador) {
                const u = clave ? USUARIOS[clave] : null, b = borrador || {};
                $('dlg-usuario-titulo').textContent = clave ? 'Editar usuario' : 'Nuevo usuario';
                $('u-guardar').textContent = clave ? 'Guardar cambios' : 'Crear usuario';
                $('u-original').value = clave || '';
                $('u-usuario').value = b.usuario !== undefined ? b.usuario : (clave || '');
                $('u-usuario').readOnly = !!(u && u.usuario_fijo);
                $('u-usuario-ayuda').hidden = !(u && u.usuario_fijo);
                $('u-clave-wrap').hidden = !!clave; $('u-clave').required = !clave; $('u-clave').value = '';
                $('u-nombre').value = b.nombre !== undefined ? b.nombre : (u ? u.nombre : '');
                $('u-cedula').value = b.cedula !== undefined ? b.cedula : (u ? u.cedula : '');
                $('u-correo').value = b.correo !== undefined ? b.correo : (u ? u.correo : '');
                $('u-cargo').value = b.rol_organizacional !== undefined ? b.rol_organizacional : (u ? u.cargo : '');
                const actor = b.tipo_actor !== undefined ? b.tipo_actor : (u ? u.tipo_actor : '');
                $('u-actor').value = actor;
                const orgSel = b.organizacion !== undefined ? b.organizacion : (u ? u.organizacion : '');
                cargarOrgs(actor, orgSel);
                cargarActores(actor, b.sigla !== undefined ? b.sigla : (u ? u.sigla : ''));
                const lSed = (b.sedes_form !== undefined || b.sedes !== undefined) ? (Array.isArray(b.sedes) ? b.sedes : (b.sedes && typeof b.sedes === 'object' ? Object.values(b.sedes) : (b.sedes ? [b.sedes] : []))) : (u ? u.sedes : []);
                pintarSedes(actor, orgSel, lSed);
                const perfil = b.perfil !== undefined ? b.perfil : (u ? u.perfil : '');
                document.querySelectorAll('input[name="perfil"]').forEach(r => { r.checked = (r.value === perfil); r.disabled = !SOY_ADMIN; });
                $('u-permisos-hint').textContent = SOY_ADMIN ? 'Qué puede hacer la persona dentro de la aplicación.' : 'Solo un administrador puede cambiar los permisos del sistema.';
                $('u-param').checked = b.puede_parametrizar ? true : (u ? !!u.param : false);
                actualizarParam();
                dlgU.showModal();
                $('u-usuario').focus();
            }
            $('pz-btn-nuevo').addEventListener('click', () => {
                abrirUsuario(null);
                if (document.getElementById('pz-g-conductor').getAttribute('aria-selected') === 'true') {   // sección Conductores: ya viene como conductor y con permiso de reportante
                    $('u-actor').value = 'CONDUCTOR'; cargarOrgs('CONDUCTOR', ''); cargarActores('CONDUCTOR', '');
                    document.querySelectorAll('input[name="perfil"]').forEach(r => { r.checked = (r.value === 'reportante'); });
                    actualizarParam();
                }
            });
            document.querySelectorAll('[data-editar]').forEach(b => b.addEventListener('click', () => abrirUsuario(b.dataset.editar)));
            document.querySelectorAll('[data-clave]').forEach(b => {
                b.addEventListener('click', () => {
                    const k = b.dataset.clave;
                    $('c-usuario').value = k; $('c-clave').value = '';
                    $('c-texto').textContent = 'Define una nueva contraseña para ' + USUARIOS[k].nombre + ' (' + k + '). La anterior dejará de funcionar.';
                    dlgC.showModal(); $('c-clave').focus();
                });
            });

            // Si el guardado falló, se reabre el formulario con lo que el usuario había escrito
            if (BORRADOR) abrirUsuario(BORRADOR.usuario_original || null, BORRADOR);

            // Filtros de la tabla
            const filas = Array.prototype.slice.call(document.querySelectorAll('#pz-tabla tbody tr'));
            let grupo = 'usuario';   // sección activa: «usuario» (todas las cuentas salvo conductores) o «conductor»
            function filtrar() {
                const q = $('pz-buscar').value.trim().toLowerCase(), p = $('pz-f-permiso').value, e = $('pz-f-estado').value, o = $('pz-f-org').value, c = $('pz-f-cargo').value, t = $('pz-f-tipo').value;
                let n = 0, total = 0;
                filas.forEach(tr => {
                    const delGrupo = tr.dataset.grupo === grupo; if (delGrupo) total++;
                    const ok = delGrupo && (!q || tr.dataset.buscar.indexOf(q) !== -1) && (!p || tr.dataset.perfil === p) && (e === '' || tr.dataset.activo === e) && (!t || tr.dataset.tipo === t) && (!o || claveOrg(tr) === o) && (!c || (c === '\u0000sin' ? tr.dataset.cargo === '' : tr.dataset.cargo === c));
                    tr.hidden = !ok; if (ok) n++;
                });
                $('pz-count').textContent = n + ' de ' + total + (grupo === 'conductor' ? ' conductores' : ' usuarios');
                $('pz-vacio').hidden = n !== 0;
            }
            function cambiarGrupo(g) {
                grupo = g;
                document.querySelectorAll('.pz-grupo').forEach(b => b.setAttribute('aria-selected', b.dataset.grupo === g ? 'true' : 'false'));
                $('pz-btn-nuevo').textContent = g === 'conductor' ? '+ Nuevo conductor' : '+ Nuevo usuario';
                $('pz-tabla').querySelector('caption').textContent = g === 'conductor' ? 'Conductores del sistema' : 'Usuarios del sistema';
                poblarFiltros(); actualizarRoles(); filtrar();
            }
            document.querySelectorAll('.pz-grupo').forEach(b => b.addEventListener('click', () => cambiarGrupo(b.dataset.grupo)));
            // Filtros en cascada: Tipo de actor -> Organización (solo las de ese tipo) -> Rol (solo los de lo elegido).
            // Las opciones salen de las filas de la sección activa (Usuarios o Conductores), con su cantidad, así ninguna da 0 resultados.
            const claveOrg = tr => (tr.dataset.tipo || '') + '|' + (tr.dataset.org || '');   // valor del filtro de organización
            function poblarFiltros() {
                const selT = $('pz-f-tipo'), selO = $('pz-f-org'), tPrev = selT.value, oPrev = selO.value;
                const delGrupo = filas.filter(tr => tr.dataset.grupo === grupo);
                const contar = (trs, clave) => { const m = new Map(); trs.forEach(tr => { const k = tr.dataset[clave]; if (k) m.set(k, (m.get(k) || 0) + 1); }); return m; };
                const tipos = contar(delGrupo, 'tipo');
                selT.innerHTML = '<option value="">Todos los tipos de actor</option>' +
                    Array.from(tipos.keys()).sort((a, b) => a.localeCompare(b, 'es', { numeric: true, sensitivity: 'base' })).map(k => '<option value="' + h(k) + '">' + h(k) + ' (' + tipos.get(k) + ')</option>').join('');
                selT.value = tipos.has(tPrev) ? tPrev : '';
                const t = selT.value;
                // La opción se identifica por tipo + nombre: dos organizaciones homónimas de distinto tipo no se mezclan
                const orgs = new Map();
                delGrupo.filter(tr => !t || tr.dataset.tipo === t).forEach(tr => {
                    if (!tr.dataset.org) return;
                    const k = claveOrg(tr), m = orgs.get(k);
                    if (m) m.n++; else orgs.set(k, { n: 1, nombre: tr.dataset.org, tipo: tr.dataset.tipo });
                });
                const prov = x => /\(por asignar\)$/i.test(x) ? 1 : 0;   // las provisionales van al final
                const orden = (a, b) => prov(orgs.get(a).nombre) - prov(orgs.get(b).nombre) || orgs.get(a).nombre.localeCompare(orgs.get(b).nombre, 'es', { numeric: true, sensitivity: 'base' }) || orgs.get(a).tipo.localeCompare(orgs.get(b).tipo, 'es');
                selO.innerHTML = '<option value="">' + (t ? 'Todas las organizaciones de ' + h(t) : 'Todas las organizaciones') + '</option>' +
                    Array.from(orgs.keys()).sort(orden)
                        .map(k => { const m = orgs.get(k); return '<option value="' + h(k) + '">' + h(m.nombre) + (t ? '' : ' · ' + h(m.tipo)) + ' (' + m.n + ')</option>'; }).join('');
                selO.value = orgs.has(oPrev) ? oPrev : '';
            }
            // El filtro de rol es un subfiltro: ofrece los roles de los usuarios del tipo y la organización elegidos
            function actualizarRoles() {
                const org = $('pz-f-org').value, tipo = $('pz-f-tipo').value, sel = $('pz-f-cargo'), previo = sel.value;
                if (!org && !tipo) { sel.innerHTML = '<option value="">Rol: elige un tipo u organización</option>'; sel.disabled = true; return; }
                const roles = Array.from(new Set(filas.filter(tr => tr.dataset.grupo === grupo && (!tipo || tr.dataset.tipo === tipo) && (!org || claveOrg(tr) === org)).map(tr => tr.dataset.cargo))).sort((a, b) => a.localeCompare(b, 'es'));
                sel.innerHTML = '<option value="">' + (org ? 'Todos los roles de esta organización' : 'Todos los roles de ' + h(tipo)) + '</option>' +
                    roles.map(r => '<option value="' + (r === '' ? '\u0000sin' : h(r)) + '">' + (r === '' ? 'Sin definir' : h(r)) + '</option>').join('');
                sel.disabled = false;
                sel.value = roles.map(r => r === '' ? '\u0000sin' : r).includes(previo) ? previo : '';
            }
            $('pz-f-tipo').addEventListener('input', () => { poblarFiltros(); actualizarRoles(); filtrar(); });   // el tipo reduce la lista de organizaciones
            $('pz-f-org').addEventListener('input', actualizarRoles);
            ['pz-buscar', 'pz-f-permiso', 'pz-f-org', 'pz-f-cargo', 'pz-f-estado'].forEach(id => $(id).addEventListener('input', filtrar));
            poblarFiltros();
            filtrar();
        },
    };

    // ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════
    // admin_permisos.php
    // ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════
    NA.pages.admin_permisos = {
        title: 'Parametrización — Permisos',
        css: ['dashboard.css', 'admin_operaciones.css', 'parametrizacion.css'],

        post(ctx, d) {
            verificar_parametrizacion('permisos');
            const editor = { perfil: SESSION.perfil, usuario: SESSION.usuario, marca: !!SESSION.puede_parametrizar };
            const perfil = trim(d.perfil || '');
            const cap = (d.cap && typeof d.cap === 'object' && !Array.isArray(d.cap)) ? d.cap : {};
            const [ok, texto] = permisos_guardar(perfil, cap, editor);
            flash_poner('permisos', ok, texto);
            return { redirect: 'admin_permisos?abrir=' + encodeURIComponent(perfil).replace(/%20/g, '+') };
        },

        render(ctx) {
            const puede_editar = verificar_parametrizacion('permisos');
            const soy_admin = SESSION.perfil === 'administrador';
            const flash = flash_tomar('permisos');
            const ab = ctx.get.abrir;
            const abrir = (typeof ab === 'string' && PERMISOS_SISTEMA[ab]) ? ab : '';

            // Cuántas cuentas activas tiene cada permiso
            const conteo = {};
            Object.keys(PERMISOS_SISTEMA).forEach(k => { conteo[k] = 0; });
            Object.values(usuarios_todos()).forEach(u => { if (!empty_(u.activo) && u.perfil in conteo) conteo[u.perfil]++; });

            const mias = permisos_capacidades(SESSION.perfil);
            const mi_marca = !!SESSION.puede_parametrizar;
            let lista = '';
            Object.keys(PERMISOS_SISTEMA).forEach(perfil => {
                const info = PERMISOS_SISTEMA[perfil];
                const caps = permisos_capacidades(perfil);
                const meta = permisos_meta(perfil);
                const editable = puede_editar && (soy_admin || !['administrador', 'torre_control'].includes(perfil));
                let n_bool = 0, n_bool_on = 0, n_sec_on = 0, n_sec = 0;
                Object.keys(CAPACIDADES).forEach(k => {
                    const def = CAPACIDADES[k];
                    if (def.tipo === 'bool') { n_bool++; if (caps[k] === true) n_bool_on++; }
                    else { n_sec++; if (caps[k] !== 'ninguno') n_sec_on++; }
                });
                const protegidas = CAPACIDADES_PROTEGIDAS[perfil] || {};
                const resumen = n_bool_on + ' de ' + n_bool + ' acciones · ' + n_sec_on + ' de ' + n_sec + ' secciones · ' + conteo[perfil] + ' usuarios activos';
                const resumenAria = n_bool_on + ' de ' + n_bool + ' acciones, ' + n_sec_on + ' de ' + n_sec + ' secciones, ' + conteo[perfil] + ' usuarios activos';

                let col1 = '';
                Object.keys(CAPACIDADES_GRUPOS).forEach(gk => {
                    if (gk === 'param') return;
                    col1 += '<h3>' + h(CAPACIDADES_GRUPOS[gk]) + '</h3>';
                    Object.keys(CAPACIDADES).forEach(clave => {
                        const def = CAPACIDADES[clave];
                        if (def.grupo !== gk) return;
                        const protegida = clave in protegidas;
                        const sin_poder = !soy_admin && editable && permisos_rango(caps[clave]) > permisos_rango(mias[clave] ?? false, mi_marca);
                        const bloqueada = !editable || protegida || sin_poder;
                        const nota = protegida ? 'Protegida: no se puede quitar.' : (sin_poder ? 'Tu permiso no la tiene.' : '');
                        const id = 'cap-' + perfil + '-' + clave;
                        col1 += '<label class="pz-opt" for="' + id + '" title="' + h(def.desc + (nota ? ' ' + nota : '')) + '" ' + (bloqueada ? 'data-bloq' : '') + '>' +
                            '<input type="checkbox" id="' + id + '" name="cap[' + clave + ']" value="1" ' + (caps[clave] === true ? 'checked' : '') + ' ' + (bloqueada ? 'disabled' : '') + '>' +
                            '<span>' + h(def.label) + ' <small class="visually-hidden">' + h(def.desc) + '</small>' +
                            (nota ? '<small>' + nota + '</small>' : '') + '</span></label>';
                    });
                });

                let col2 = '<h3>Parametrización por sección</h3>';
                Object.keys(CAPACIDADES).forEach(clave => {
                    const def = CAPACIDADES[clave];
                    if (def.grupo !== 'param') return;
                    const v = caps[clave];
                    const protegida = clave in protegidas;
                    const mi_rango = permisos_rango(mias[clave] ?? false, mi_marca);
                    const sin_poder = !soy_admin && editable && permisos_rango(v) > mi_rango;
                    const bloqueada = !editable || protegida || sin_poder;
                    const id = 'cap-' + perfil + '-' + clave;
                    col2 += '<div class="pz-sec"><label for="' + id + '">' + h(def.label) + '</label>' +
                        '<select id="' + id + '" name="cap[' + clave + ']" ' + (bloqueada ? 'disabled' : '') + '>';
                    [['ninguno', 'Sin acceso'], ['ver', 'Solo ver'], ['editar', 'Ver y editar']].forEach(([nv, nl]) => {
                        const fuera = !soy_admin && NIVELES[nv] > mi_rango;
                        col2 += '<option value="' + nv + '" ' + (v === nv ? 'selected' : '') + ' ' + (fuera && v !== nv ? 'disabled' : '') + '>' + nl + '</option>';
                    });
                    if (perfil_admite_cuenta(perfil)) col2 += '<option value="cuenta" ' + (v === 'cuenta' ? 'selected' : '') + '>Según cuenta</option>';
                    col2 += '</select></div>';
                });
                if (perfil_admite_cuenta(perfil)) col2 += '<p class="pz-nota">«Según cuenta» usa la marca «puede parametrizar» de cada usuario.</p>';
                if (perfil === 'administrador') col2 += '<p class="pz-nota">Usuarios y Permisos con edición no se pueden quitar al administrador.</p>';

                lista += '<details class="pz-perm" name="permiso" ' + (abrir === perfil ? 'open' : '') + '>' +
                    '<summary class="pz-perm__sum"><span class="pz-perm__id"><h2>' + badge_permiso(perfil) + '</h2><span class="pz-perm__desc">' + h(info.desc) + '</span></span>' +
                    '<span class="pz-perm__meta" title="' + resumen + '" aria-label="' + resumenAria + '">' +
                    '<span><b>' + n_bool_on + '</b>/' + n_bool + '<span class="pz-perm__lbl"> acciones</span></span><span aria-hidden="true">·</span>' +
                    '<span><b>' + n_sec_on + '</b>/' + n_sec + '<span class="pz-perm__lbl"> secciones</span></span><span aria-hidden="true">·</span>' +
                    '<span><b>' + conteo[perfil] + '</b><span class="pz-perm__lbl"> ' + (conteo[perfil] === 1 ? 'usuario' : 'usuarios') + '</span></span></span>' +
                    '<svg class="pz-perm__chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></summary>' +
                    '<form method="post" class="pz-perm__body"><input type="hidden" name="perfil" value="' + perfil + '">' +
                    '<div class="pz-perm__col">' + col1 + '</div><div class="pz-perm__col">' + col2 + '</div>' +
                    '<div class="pz-perm__foot"><span class="pz-muted">' + (meta.en ? 'Último cambio: ' + h(meta.en) + ' por ' + h(meta.por) : 'Valores originales') + '</span>' +
                    (editable ? '<button type="submit" class="btn btn--primary btn--sm">Guardar cambios</button>'
                        : '<span class="pz-muted">' + (puede_editar ? 'Solo un administrador puede editarlo.' : 'Solo lectura.') + '</span>') +
                    '</div></form></details>';
            });

            return '<div class="card">' + parametrizacion_tabs('permisos') + flash_mostrar(flash) +
                '<div class="op-head"><p class="op-intro">Abre un permiso para definir qué puede hacer. Los cambios aplican a todas sus cuentas desde la siguiente petición. ' +
                (!soy_admin ? 'Como no eres administrador, solo puedes editar Gestor y Reportante, y solo otorgar capacidades que tu permiso ya tiene.' : '') + '</p></div>' +
                '<div class="pz-perm-list">' + lista + '</div></div>';
        },
    };

    // ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════
    // admin_organizaciones.php
    // ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════
    NA.pages.admin_organizaciones = {
        title: 'Parametrización — Fincas y Organizaciones',
        css: ['dashboard.css', 'parametrizacion.css'],

        post(ctx, d) {
            verificar_parametrizacion('organizaciones');
            const vol = String(d.volver || '');
            const volver = 'admin_organizaciones' + (vol !== '' && /^[\w=&%.\-\[\]+]*$/.test(vol) ? '?' + vol : '');
            const accion = d.accion || '';
            const id = id_o_null(d.id);
            let ok, texto;
            if (accion === 'guardar') {
                [ok, texto] = organizaciones_guardar(d, id);
                flash_poner('organizaciones', ok, texto);
                if (!ok) borrador_poner('form_organizaciones', sin_claves(d, ['csrf', 'volver']));
            } else if (accion === 'estado' && id !== null) {
                [ok, texto] = organizaciones_cambiar_estado(id);
                flash_poner('organizaciones', ok, texto);
            } else if (accion === 'completar_erc') {
                [ok, texto] = erc_actores_aplicar();
                flash_poner('organizaciones', ok, texto);
            }
            return { redirect: volver };
        },

        render(ctx) {
            verificar_parametrizacion('organizaciones');
            const flash = flash_tomar('organizaciones');
            const borrador = borrador_tomar('form_organizaciones');

            const f_q = trim(ctx.get.q), f_tipo = trim(ctx.get.tipo);
            const f_orgs = (Array.isArray(ctx.get.org) ? ctx.get.org : (ctx.get.org && typeof ctx.get.org === 'object' ? Object.values(ctx.get.org) : (ctx.get.org ? [ctx.get.org] : []))).map(x => String(x)).filter(Boolean);
            const f_estado = ['1', '0'].includes(ctx.get.estado) ? ctx.get.estado : '';
            const todas = organizaciones_todas();
            ESTADO.organizaciones = { borrador, todas };
            const usuarios_por_org = {};
            Object.values(usuarios_todos()).forEach(u => {
                const k = u.tipo_actor + '|' + u.organizacion;
                usuarios_por_org[k] = (usuarios_por_org[k] || 0) + 1;
            });

            const filtradas = todas.filter(o => {
                if (f_tipo !== '' && o.tipo_actor !== f_tipo) return false;
                if (f_tipo !== '' && f_orgs.length && !f_orgs.includes(o.nombre)) return false;
                if (f_estado !== '' && Number(!!o.activo) !== parseInt(f_estado, 10)) return false;
                if (f_q !== '' && stripos(o.nombre + ' ' + (o.ubicacion || ''), f_q) === -1) return false;
                return true;
            });
            filtradas.sort((a, b) => strcmp(a.tipo_actor, b.tipo_actor) || strcmp(a.nombre, b.nombre));
            const por_pagina = 25, total = filtradas.length;
            const paginas = Math.max(1, Math.ceil(total / por_pagina));
            const pagina = Math.min(Math.max(1, parseInt(ctx.get.p, 10) || 1), paginas);
            const items = filtradas.slice((pagina - 1) * por_pagina, pagina * por_pagina);
            const tipos = organizaciones_tipos_actor();

            const qs = extra => sin_vacios(Object.assign({ q: f_q, tipo: f_tipo, org: f_tipo !== '' ? f_orgs : [], estado: f_estado }, extra || {}));
            const qsr = extra => { const q = http_build_query(qs(extra)); return q ? '?' + q : ''; };
            const volver_actual = http_build_query(qs({ p: pagina > 1 ? pagina : '' }));
            const href_p = p => '#/admin_organizaciones' + qsr({ p });

            let tabla;
            if (!items.length) {
                tabla = '<p class="pz-empty-msg">Ninguna organización coincide con los filtros.</p>';
            } else {
                let filas = '';
                items.forEach(o => {
                    const n_usr = usuarios_por_org[o.tipo_actor + '|' + o.nombre] || 0;
                    filas += '<tr class="' + (o.activo ? '' : 'pz-row--inactivo') + '">' +
                        '<td><span class="pz-badge pz-actor-chip">' + h(o.tipo_actor) + '</span></td>' +
                        '<td><span class="pz-name">' + h(org_etiqueta(o.nombre, o.sigla)) + '</span></td>' +
                        '<td class="pz-muted">' + h(o.ubicacion || '—') + '</td>' +
                        '<td>' + ((o.sedes || []).length ? '<span class="pz-sedes-n" title="' + h((o.sedes || []).map(x => x.codigo + ' · ' + x.nombre).join('\n')) + '">' + (o.sedes || []).filter(x => x.activa !== false).length + ' sede(s)</span>' : '<span class="pz-muted">—</span>') + '</td>' +
                        '<td class="pz-muted">' + n_usr + '</td>' +
                        '<td><span class="pz-badge pz-estado ' + (o.activo ? 'pz-estado--activo' : 'pz-estado--inactivo') + '">' + (o.activo ? 'Activa' : 'Inactiva') + '</span></td>' +
                        '<td><div class="pz-actions"><button type="button" class="pz-btn" data-editar="' + parseInt(o.id, 10) + '" aria-label="Editar ' + h(o.nombre) + '">Editar</button>' +
                        '<form method="post"' + (o.activo ? ' data-confirm-title="Inactivar organización" data-confirm="«' + h(o.nombre) + '» dejará de ofrecerse al crear usuarios.' +
                            (n_usr ? ' Sus ' + n_usr + ' usuario(s) actuales siguen funcionando.' : '') + '" data-confirm-ok="Inactivar"' : '') + '>' +
                        '<input type="hidden" name="accion" value="estado"><input type="hidden" name="volver" value="' + h(volver_actual) + '">' +
                        '<input type="hidden" name="id" value="' + parseInt(o.id, 10) + '">' +
                        '<button type="submit" class="pz-btn ' + (o.activo ? 'pz-btn--warn' : '') + '">' + (o.activo ? 'Inactivar' : 'Activar') + '</button></form></div></td></tr>';
                });
                tabla = '<table class="pz-table"><caption class="visually-hidden">Fincas y organizaciones</caption><thead><tr><th scope="col">Tipo de actor</th><th scope="col">Nombre</th>' +
                    '<th scope="col">Ubicación</th><th scope="col">Sedes</th><th scope="col">Usuarios</th><th scope="col">Estado</th><th scope="col"><span class="visually-hidden">Acciones</span></th></tr></thead><tbody>' + filas + '</tbody></table>';
                if (paginas > 1) {
                    tabla += '<nav class="pager" aria-label="Paginación"><span>Página ' + pagina + ' de ' + paginas + '</span><span class="pager__links">' +
                        '<a class="pager__link" href="' + href_p(pagina - 1) + '"' + (pagina <= 1 ? ' aria-disabled="true" tabindex="-1"' : '') + '>Anterior</a>' +
                        '<a class="pager__link" href="' + href_p(pagina + 1) + '"' + (pagina >= paginas ? ' aria-disabled="true" tabindex="-1"' : '') + '>Siguiente</a></span></nav>';
                }
            }

            const optsTipo = tipos.map(t => '<option value="' + h(t) + '" ' + (f_tipo === t ? 'selected' : '') + '>' + h(t) + '</option>').join('');
            // Tipos de actor para crear organizaciones: los de erc_empresas más los que ya existen
            const ERC_ACT = (typeof NA_ERC_ACTORES !== 'undefined' && NA_ERC_ACTORES && NA_ERC_ACTORES.actores) ? NA_ERC_ACTORES : null;
            const tipos_form = ERC_ACT ? array_unique(ERC_ACT.tipos.map(t => t.codigo).concat(tipos)) : tipos;
            const datalist = tipos_form.map(t => '<option value="' + h(t) + '">').join('');

            // «Completar desde ERC»: solo en modo local y si existe el archivo generado desde Turso
            const plan_erc = (ERC_ACT && !(typeof be_activo === 'function' && be_activo())) ? erc_actores_plan() : null;
            const pendientes_erc = plan_erc ? plan_erc.organizaciones.length + plan_erc.crear.length : 0;
            const n_sedes_erc = plan_erc ? plan_erc.organizaciones.reduce((n, p) => n + p.sedes.length, 0) + plan_erc.crear.reduce((n, c) => n + c.sedes.length, 0) : 0;
            const n_renombres_erc = plan_erc ? plan_erc.organizaciones.filter(p => p.renombrar).length : 0;
            const muestra = (lista, fn) => lista.slice(0, 5).map(fn).join('') + (lista.length > 5 ? '<li class="pz-muted">… y ' + (lista.length - 5) + ' más</li>' : '');
            const dlg_erc = !plan_erc ? '' :
                '<dialog class="pz-dialog" id="dlg-erc" aria-labelledby="dlg-erc-titulo"><form method="post">' +
                '<input type="hidden" name="accion" value="completar_erc"><input type="hidden" name="volver" value="' + h(volver_actual) + '">' +
                '<header class="pz-dialog__head"><h2 id="dlg-erc-titulo">Completar desde ERC</h2><button type="button" class="pz-x" data-cerrar aria-label="Cerrar">&times;</button></header>' +
                '<div class="pz-dialog__body">' +
                (pendientes_erc === 0 ? '<p class="pz-group__hint">No hay nada por completar: las ' + plan_erc.ya_definidas + ' siglas de ERC con organización ya están definidas.</p>' :
                    '<p class="pz-group__hint">Las empresas de <strong>erc_empresas</strong> se agrupan por nombre. Las que dicen «SEDE» se agregan como sede de su empresa, no como organización nueva. Si la empresa ya existe, se completa con el nombre y la sigla de ERC.</p>' +
                    '<ul class="pz-erc-resumen">' +
                    '<li><strong>' + plan_erc.organizaciones.length + '</strong> organización(es) existente(s) se completan' + (n_renombres_erc ? ' (' + n_renombres_erc + ' toman el nombre de ERC)' : '') + '</li>' +
                    '<li><strong>' + plan_erc.crear.length + '</strong> organización(es) nueva(s) se crean</li>' +
                    '<li><strong>' + n_sedes_erc + '</strong> sede(s) se agregan a su organización</li>' +
                    '<li><strong>' + plan_erc.ya_definidas + '</strong> sigla(s) ya estaban definidas</li>' +
                    (plan_erc.omitidas.length ? '<li><strong>' + plan_erc.omitidas.length + '</strong> sigla(s) se omiten</li>' : '') + '</ul>' +
                    (plan_erc.organizaciones.length ? '<p class="pz-erc-titulo">Organizaciones existentes que se completan</p><ul class="pz-erc-lista">' + muestra(plan_erc.organizaciones, p =>
                        '<li>' + (p.sigla ? '<span class="pz-sigla">' + h(p.sigla) + '</span> ' : '') + h(p.nombre) + (p.renombrar ? ' → <strong>' + h(p.renombrar) + '</strong>' : '') +
                        ' <span class="pz-muted">· ' + h(p.tipo) + (p.sedes.length ? ' · +' + p.sedes.length + ' sede(s): ' + h(p.sedes.map(s => s.codigo).join(', ')) : '') + '</span></li>') + '</ul>' : '') +
                    (plan_erc.crear.length ? '<p class="pz-erc-titulo">Organizaciones nuevas</p><ul class="pz-erc-lista">' + muestra(plan_erc.crear, c =>
                        '<li>' + (c.sigla ? '<span class="pz-sigla">' + h(c.sigla) + '</span> ' : '') + h(c.nombre) +
                        ' <span class="pz-muted">· ' + h(c.tipo) + (c.sedes.length ? ' · ' + c.sedes.length + ' sede(s): ' + h(c.sedes.map(s => s.codigo).join(', ')) : '') + '</span></li>') + '</ul>' : '') +
                    (plan_erc.omitidas.length ? '<p class="pz-erc-titulo">Se omiten</p><ul class="pz-erc-lista">' + muestra(plan_erc.omitidas, o => '<li><span class="pz-sigla">' + h(o.sigla) + '</span> ' + h(o.razon) + ' <span class="pz-muted">· ' + h(o.motivo) + '</span></li>') + '</ul>' : '') +
                    '<p class="pz-group__hint">Los cambios quedan guardados en este navegador. Se puede repetir cuando cambie erc_empresas.</p>') +
                '</div><footer class="pz-dialog__foot"><button type="button" class="btn btn--outline btn--sm" data-cerrar>Cancelar</button>' +
                (pendientes_erc ? '<button type="submit" class="btn btn--primary btn--sm">Aplicar cambios</button>' : '') + '</footer></form></dialog>';

            return '<div class="card">' + parametrizacion_tabs('organizaciones') + flash_mostrar(flash) +
                '<form method="get" data-route="admin_organizaciones" class="pz-toolbar"><div class="pz-search">' + SVG_LUPA +
                '<input type="search" name="q" value="' + h(f_q) + '" aria-label="Buscar organizaciones" placeholder="Buscar por nombre o ubicación…"></div>' +
                '<select name="tipo" id="f-tipo" aria-label="Filtrar por tipo de actor"><option value="">Todos los tipos de actor</option>' + optsTipo + '</select>' +
                '<details class="pz-multi" id="f-org-wrap"' + (f_tipo === '' ? ' hidden' : '') + '><summary id="f-org-resumen">' + (f_orgs.length ? f_orgs.length + ' organización(es)' : 'Todas las organizaciones') + '</summary>' +
                '<div class="pz-multi__panel"><input type="search" id="f-org-buscar" placeholder="Buscar organización…" aria-label="Buscar entre las organizaciones">' +
                '<div class="pz-multi__acc"><button type="button" class="pz-btn" id="f-org-ninguna">Quitar selección</button></div>' +
                '<div class="pz-multi__lista" id="f-org-lista">' + (f_tipo !== '' ? todas.filter(o => o.tipo_actor === f_tipo).sort((a, b) => strcmp(a.nombre, b.nombre)).map(o =>
                    '<label class="pz-multi__op"><input type="checkbox" name="org[]" value="' + h(o.nombre) + '"' + (f_orgs.includes(o.nombre) ? ' checked' : '') + '> ' + h(o.nombre) + '</label>').join('') : '') + '</div></div></details>' +
                '<select name="estado" aria-label="Filtrar por estado"><option value="">Todos los estados</option>' +
                '<option value="1" ' + (f_estado === '1' ? 'selected' : '') + '>Activas</option><option value="0" ' + (f_estado === '0' ? 'selected' : '') + '>Inactivas</option></select>' +
                '<button type="submit" class="btn btn--secondary btn--sm">Filtrar</button>' +
                (f_q !== '' || f_tipo !== '' || f_estado !== '' || f_orgs.length ? '<a href="' + R('admin_organizaciones') + '" class="btn btn--outline btn--sm">Limpiar</a>' : '') +
                '<div class="pz-toolbar__acciones">' +
                (plan_erc ? '<button type="button" class="btn btn--outline btn--sm pz-erc-btn" id="pz-btn-erc" aria-haspopup="dialog">Completar desde ERC' + (pendientes_erc ? ' <span class="pz-erc-n" aria-label="' + pendientes_erc + ' pendientes">' + pendientes_erc + '</span>' : '') + '</button>' : '') +
                '<button type="button" class="btn btn--primary btn--sm pz-nuevo" id="pz-btn-nuevo">+ Nueva organización</button></div></form>' +
                '<p class="pz-count">' + total + ' de ' + todas.length + ' organizaciones</p>' +
                '<div class="table-wrap">' + tabla + '</div></div>' +

                '<dialog class="pz-dialog" id="dlg-org" aria-labelledby="dlg-org-titulo"><form method="post" autocomplete="off">' +
                '<input type="hidden" name="accion" value="guardar"><input type="hidden" name="volver" value="' + h(volver_actual) + '"><input type="hidden" name="id" id="o-id" value="">' +
                '<header class="pz-dialog__head"><h2 id="dlg-org-titulo">Nueva organización</h2><button type="button" class="pz-x" data-cerrar aria-label="Cerrar">&times;</button></header>' +
                '<div class="pz-dialog__body">' +
                '<div class="pz-field"><label for="o-tipo">Tipo de actor <span class="req">*</span></label>' +
                '<input type="text" id="o-tipo" name="tipo_actor" list="lista-tipos" maxlength="30" required placeholder="EAI, CEDI, AdC…"><datalist id="lista-tipos">' + datalist + '</datalist></div>' +
                '<div class="pz-field"><label for="o-nombre">Nombre de la finca u organización <span class="req">*</span></label><input type="text" id="o-nombre" name="nombre" maxlength="100" required></div>' +
                '<div class="pz-field"><label for="o-ubi">Ubicación <span class="pz-opt">(opcional)</span></label><input type="text" id="o-ubi" name="ubicacion" maxlength="60" placeholder="Bogotá, Medellín, Quito…"></div>' +
                '<div class="pz-field"><label for="o-sigla">Sigla de la empresa <span class="pz-opt">(opcional)</span></label><input type="text" id="o-sigla" name="sigla" maxlength="10" list="lista-siglas" placeholder="MG, PL, FF…" style="text-transform:uppercase"><datalist id="lista-siglas"></datalist>' +
                '<small class="pz-help">Es el prefijo con el que se identifican sus usuarios al iniciar sesión.</small></div>' +
                '<fieldset class="pz-group pz-sedes-box"><legend>Sedes</legend><input type="hidden" name="sedes_form" value="1">' +
                '<p class="pz-group__hint">Una organización puede tener varias sedes. A cada usuario se le asignan una o varias (o todas) y con ellas elige de cuál sede es una novedad.</p>' +
                '<div id="o-sedes" class="pz-sedes-lista"></div><button type="button" class="btn btn--outline btn--sm" id="o-sede-add">+ Agregar sede</button></fieldset>' +
                '<p class="pz-group__hint" id="o-aviso" hidden>Si cambias el nombre, se actualiza también en los usuarios que pertenecen a esta organización.</p></div>' +
                '<footer class="pz-dialog__foot"><button type="button" class="btn btn--outline btn--sm" data-cerrar>Cancelar</button>' +
                '<button type="submit" class="btn btn--primary btn--sm" id="o-guardar">Guardar</button></footer></form></dialog>' + dlg_erc;
        },

        mount() {
            const est = ESTADO.organizaciones || { todas: organizaciones_todas(), borrador: null };
            const ORGS = {};
            est.todas.forEach(o => { ORGS[o.id] = o; });
            const BORRADOR = est.borrador;
            const dlg = document.getElementById('dlg-org'), $ = id => document.getElementById(id);
            // Filtro por organización: depende del tipo de actor elegido; se puede marcar una o varias
            const resumen = () => { const n = document.querySelectorAll('#f-org-lista input:checked').length; $('f-org-resumen').textContent = n ? n + ' organización(es)' : 'Todas las organizaciones'; };
            const pintarOrgs = () => {
                const tipo = $('f-tipo').value, wrap = $('f-org-wrap'), lista = $('f-org-lista');
                const marcadas = new Set(Array.prototype.map.call(lista.querySelectorAll('input:checked'), i => i.value));
                wrap.hidden = tipo === '';
                if (tipo === '') { lista.innerHTML = ''; resumen(); return; }
                const tipoPrevio = lista.dataset.tipo; lista.dataset.tipo = tipo;
                const nombres = est.todas.filter(o => o.tipo_actor === tipo).map(o => o.nombre).sort((a, b) => a.localeCompare(b, 'es'));
                if (tipoPrevio === tipo && lista.children.length) { resumen(); return; }
                lista.innerHTML = '';
                nombres.forEach(nm => {
                    const l = document.createElement('label'); l.className = 'pz-multi__op';
                    const i = document.createElement('input'); i.type = 'checkbox'; i.name = 'org[]'; i.value = nm; i.checked = marcadas.has(nm);
                    i.addEventListener('change', resumen);
                    l.appendChild(i); l.appendChild(document.createTextNode(' ' + nm)); lista.appendChild(l);
                });
                resumen();
            };
            $('f-org-lista').dataset.tipo = $('f-tipo').value;
            $('f-org-lista').addEventListener('change', resumen);
            $('f-tipo').addEventListener('change', () => { $('f-org-lista').innerHTML = ''; $('f-org-lista').dataset.tipo = ''; pintarOrgs(); });
            $('f-org-buscar').addEventListener('input', function () {
                const q = this.value.trim().toLowerCase();
                document.querySelectorAll('#f-org-lista .pz-multi__op').forEach(l => { l.hidden = q !== '' && l.textContent.toLowerCase().indexOf(q) === -1; });
            });
            $('f-org-ninguna').addEventListener('click', () => { document.querySelectorAll('#f-org-lista input').forEach(i => { i.checked = false; }); resumen(); });
            document.querySelectorAll('[data-cerrar]').forEach(b => b.addEventListener('click', () => cerrar_dialogo(b.closest('dialog'))));
            dlg.addEventListener('click', e => { if (e.target === dlg) cerrar_dialogo(dlg); });
            // Sigla de la empresa: sugiere las siglas de erc_empresas del tipo de actor escrito (se puede escribir otra)
            const ACT_ERC = (typeof NA_ERC_ACTORES !== 'undefined' && NA_ERC_ACTORES && NA_ERC_ACTORES.actores) ? NA_ERC_ACTORES.actores : null;
            function sugerirSiglas() {
                const dl = $('lista-siglas'); if (!dl || !ACT_ERC) return;
                const lista = (ACT_ERC[$('o-tipo').value.trim()] || []).filter(x => /^[A-Za-z0-9-]{1,10}$/.test(x.sigla));
                dl.innerHTML = lista.map(x => '<option value="' + h(x.sigla) + '">' + h(x.razon) + '</option>').join('');
            }
            $('o-tipo').addEventListener('input', sugerirSiglas);
            function abrir(id, b) {
                const o = id ? ORGS[id] : null; b = b || {};
                $('dlg-org-titulo').textContent = o ? 'Editar organización' : 'Nueva organización';
                $('o-guardar').textContent = o ? 'Guardar cambios' : 'Crear organización';
                $('o-id').value = id || '';
                $('o-tipo').value = b.tipo_actor !== undefined ? b.tipo_actor : (o ? o.tipo_actor : '');
                $('o-nombre').value = b.nombre !== undefined ? b.nombre : (o ? o.nombre : '');
                $('o-ubi').value = b.ubicacion !== undefined ? b.ubicacion : (o ? (o.ubicacion || '') : '');
                $('o-sigla').value = b.sigla !== undefined ? b.sigla : (o ? (o.sigla || '') : '');
                sugerirSiglas();
                let filasS = (o && o.sedes) ? o.sedes.map(x => ({ codigo: x.codigo, nombre: x.nombre, estado: x.activa === false ? '0' : '1' })) : [];
                if (b.sede_codigo !== undefined) {
                    const l = v => Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : (v === undefined ? [] : [v]));
                    const c = l(b.sede_codigo), nn = l(b.sede_nombre), e = l(b.sede_estado);
                    filasS = c.map((cod, i) => ({ codigo: cod, nombre: nn[i] || '', estado: e[i] === '0' ? '0' : '1' }));
                }
                $('o-sedes').innerHTML = ''; filasS.forEach(fila_sede);
                $('o-aviso').hidden = !o;
                dlg.showModal(); $('o-nombre').focus();
            }
            function fila_sede(x) {
                const d = document.createElement('div'); d.className = 'pz-sede-fila';
                d.innerHTML = '<input type="text" name="sede_codigo[]" maxlength="10" placeholder="Código" aria-label="Código de la sede" style="text-transform:uppercase">' +
                    '<input type="text" name="sede_nombre[]" maxlength="100" placeholder="Nombre de la sede" aria-label="Nombre de la sede">' +
                    '<select name="sede_estado[]" aria-label="Estado de la sede"><option value="1">Activa</option><option value="0">Inactiva</option></select>' +
                    '<button type="button" class="pz-btn pz-btn--warn" aria-label="Quitar sede">Quitar</button>';
                const [c, n, e, q] = d.children;
                c.value = (x && x.codigo) || ''; n.value = (x && x.nombre) || ''; e.value = (x && x.estado) || '1';
                q.addEventListener('click', () => d.remove());
                $('o-sedes').appendChild(d);
                return d;
            }
            $('o-sede-add').addEventListener('click', () => { const d = fila_sede({}); d.children[0].focus(); });
            $('pz-btn-nuevo').addEventListener('click', () => abrir(null));
            const dlgErc = $('dlg-erc');
            if (dlgErc && $('pz-btn-erc')) {   // «Completar desde ERC»
                $('pz-btn-erc').addEventListener('click', () => dlgErc.showModal());
                dlgErc.addEventListener('click', e => { if (e.target === dlgErc) cerrar_dialogo(dlgErc); });
            }
            document.querySelectorAll('[data-editar]').forEach(b => b.addEventListener('click', () => abrir(b.dataset.editar)));
            if (BORRADOR) abrir(BORRADOR.id || null, BORRADOR);
        },
    };

    // ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════
    // admin_operaciones.php y admin_tipologias.php (misma pantalla con distinto catálogo)
    // ═════════════════════════════════════════════════════════════════════════════════════════════════════════════════
    function pantalla_catalogo(cfg) {
        return {
            title: cfg.title,
            css: ['dashboard.css', 'admin_operaciones.css', 'parametrizacion.css'],

            post(ctx, d) {
                verificar_parametrizacion(cfg.seccion);
                const accion = d.accion || '';
                const id = id_o_null(d.id);
                let ok, texto;
                if (accion === 'guardar') {
                    [ok, texto] = cfg.guardar(d, id);
                    flash_poner(cfg.seccion, ok, texto);
                    if (!ok) {
                        // Conserva lo escrito para que el usuario corrija sin volver a digitar
                        borrador_poner('form_' + cfg.seccion, { id, codigo: d.codigo || '', nombre: d.nombre || '', descripcion: d.descripcion || '', estado: d.estado !== undefined ? d.estado : '1' });
                    }
                } else if (accion === 'estado' && id !== null) {
                    [ok, texto] = cfg.estado(id);
                    flash_poner(cfg.seccion, ok, texto);
                } else if (accion === 'eliminar' && id !== null) {
                    [ok, texto] = cfg.eliminar(id);
                    flash_poner(cfg.seccion, ok, texto);
                }
                return { redirect: cfg.ruta };
            },

            render(ctx) {
                verificar_parametrizacion(cfg.seccion);
                const flash = flash_tomar(cfg.seccion);
                const borrador = borrador_tomar('form_' + cfg.seccion);
                const tipos = cfg.todos();
                let editando = null;
                if (ctx.get.editar !== undefined) editando = cfg.obtener(parseInt(ctx.get.editar, 10) || 0);
                if (borrador) editando = Object.assign({}, editando || {}, borrador);
                ESTADO[cfg.seccion] = { items: tipos, abrir: editando };

                let filas = '';
                tipos.forEach(t => {
                    const activo = parseInt(t.estado, 10) === 1;
                    filas += '<tr class="' + (activo ? '' : 'op-row--inactivo') + '"><td><code class="op-code">' + h(t.codigo) + '</code></td>' +
                        '<td><span class="op-name">' + h(t.nombre) + '</span>' + (!empty_(t.descripcion) ? '<span class="op-desc">' + h(t.descripcion) + '</span>' : '') + '</td>' +
                        '<td><span class="op-badge ' + (activo ? 'op-badge--activo' : 'op-badge--inactivo') + '">' + (activo ? 'Activo' : 'Inactivo') + '</span></td>' +
                        '<td><div class="op-actions"><button type="button" class="op-btn" data-editar="' + parseInt(t.id, 10) + '" aria-label="Editar ' + h(t.nombre) + '">Editar</button>' +
                        '<form method="post"' + (activo ? ' data-confirm-title="' + cfg.t_inactivar + '" data-confirm="«' + h(t.nombre) + '» ' + cfg.c_inactivar + '" data-confirm-ok="Inactivar"' : '') + '>' +
                        '<input type="hidden" name="accion" value="estado"><input type="hidden" name="id" value="' + parseInt(t.id, 10) + '">' +
                        '<button type="submit" class="op-btn ' + (activo ? 'op-btn--warn' : '') + '">' + (activo ? 'Inactivar' : 'Activar') + '</button></form>' +
                        '<form method="post" data-confirm-title="' + cfg.t_eliminar + '" data-confirm="Se eliminará «' + h(t.nombre) + '». ' + cfg.c_eliminar + '" data-confirm-ok="Eliminar">' +
                        '<input type="hidden" name="accion" value="eliminar"><input type="hidden" name="id" value="' + parseInt(t.id, 10) + '">' +
                        '<button type="submit" class="op-btn op-btn--danger">Eliminar</button></form></div></td></tr>';
                });

                return '<div class="card">' + parametrizacion_tabs(cfg.seccion) + flash_mostrar(flash) +
                    '<div class="op-head"><p class="op-intro">' + cfg.intro + '</p>' +
                    '<button type="button" class="btn btn--primary btn--sm" id="btn-nuevo">' + cfg.btn_nuevo + '</button></div>' +
                    '<div class="table-wrap"><table class="op-table"><caption class="visually-hidden">' + cfg.caption + '</caption>' +
                    '<thead><tr><th scope="col">Sigla</th><th scope="col">Nombre</th><th scope="col">Estado</th><th scope="col"><span class="visually-hidden">Acciones</span></th></tr></thead>' +
                    '<tbody>' + filas + '</tbody></table></div></div>' +

                    '<dialog class="pz-dialog" id="dlg-item" aria-labelledby="dlg-item-titulo"><form method="post" id="' + cfg.form_id + '" autocomplete="off">' +
                    '<header class="pz-dialog__head"><h2 id="dlg-item-titulo">' + cfg.titulo_nuevo + '</h2><button type="button" class="pz-x" data-cerrar aria-label="Cerrar">&times;</button></header>' +
                    '<div class="pz-dialog__body"><input type="hidden" name="accion" value="guardar"><input type="hidden" name="id" id="f-id" value="">' +
                    '<div class="op-form__grid">' +
                    '<div class="op-field op-field--sm"><label for="op-codigo">Sigla <span class="req">*</span></label>' +
                    '<input type="text" id="op-codigo" name="codigo" maxlength="10" required placeholder="' + cfg.ph_codigo + '" class="op-upper"></div>' +
                    '<div class="op-field op-field--lg"><label for="op-nombre">' + cfg.lbl_nombre + ' <span class="req">*</span></label>' +
                    '<input type="text" id="op-nombre" name="nombre" maxlength="60" required placeholder="' + cfg.ph_nombre + '"></div>' +
                    '<div class="op-field op-field--sm"><label for="op-estado">Estado</label><select id="op-estado" name="estado"><option value="1">Activo</option><option value="0">Inactivo</option></select></div>' +
                    '<div class="op-field op-field--full"><label for="op-desc">Descripción <span class="op-opt">(opcional)</span></label>' +
                    '<textarea id="op-desc" name="descripcion" rows="2" maxlength="300" placeholder="' + cfg.ph_desc + '"></textarea></div>' +
                    '</div></div>' +
                    '<footer class="pz-dialog__foot"><button type="button" class="btn btn--outline btn--sm" data-cerrar>Cancelar</button>' +
                    '<button type="submit" class="btn btn--primary btn--sm" id="btn-guardar-item">Guardar</button></footer></form></dialog>';
            },

            mount() {
                const est = ESTADO[cfg.seccion] || { items: cfg.todos(), abrir: null };
                const ITEMS = {};
                est.items.forEach(t => { ITEMS[t.id] = t; });
                const ABRIR = est.abrir;
                const dlg = document.getElementById('dlg-item'), $ = id => document.getElementById(id);
                document.querySelectorAll('[data-cerrar]').forEach(b => b.addEventListener('click', () => cerrar_dialogo(dlg)));
                dlg.addEventListener('click', e => { if (e.target === dlg) cerrar_dialogo(dlg); });
                function abrir(d) {
                    d = d || {};
                    const edita = !!d.id;
                    $('dlg-item-titulo').textContent = edita ? cfg.titulo_editar : cfg.titulo_nuevo;
                    $('btn-guardar-item').textContent = edita ? 'Actualizar' : 'Guardar';
                    $('f-id').value = d.id || '';
                    $('op-codigo').value = d.codigo || '';
                    $('op-nombre').value = d.nombre || '';
                    $('op-desc').value = d.descripcion || '';
                    $('op-estado').value = String(d.estado === undefined ? 1 : d.estado);
                    dlg.showModal();
                    $('op-codigo').focus();
                }
                $('btn-nuevo').addEventListener('click', () => abrir(null));
                document.querySelectorAll('[data-editar]').forEach(b => b.addEventListener('click', () => abrir(ITEMS[b.dataset.editar])));
                if (ABRIR) abrir(ABRIR);
            },
        };
    }

    NA.pages.admin_operaciones = pantalla_catalogo({
        title: 'Parametrización — Tipos de Operación', seccion: 'operaciones', ruta: 'admin_operaciones', form_id: 'form-operacion',
        todos: tipos_operacion_todos, obtener: tipos_operacion_obtener, guardar: tipos_operacion_guardar, estado: tipos_operacion_cambiar_estado, eliminar: tipos_operacion_eliminar,
        intro: 'Define las operaciones que se ofrecen al registrar una novedad y en los filtros del dashboard. Solo las <strong>activas</strong> aparecen en esos selectores.',
        btn_nuevo: '+ Nuevo tipo de operación', caption: 'Tipos de operación',
        t_inactivar: 'Inactivar tipo de operación', c_inactivar: 'dejará de aparecer al registrar novedades y en los filtros. Las novedades ya creadas se conservan.',
        t_eliminar: 'Eliminar tipo de operación', c_eliminar: 'Solo es posible si ninguna novedad lo usa; esta acción no se puede deshacer.',
        titulo_nuevo: 'Nuevo tipo de operación', titulo_editar: 'Editar tipo de operación',
        ph_codigo: 'EXP', lbl_nombre: 'Nombre del tipo de operación', ph_nombre: 'Exportación', ph_desc: 'Para qué se usa este tipo de operación',
    });

    NA.pages.admin_tipologias = pantalla_catalogo({
        title: 'Parametrización — Tipologías', seccion: 'tipologias', ruta: 'admin_tipologias', form_id: 'form-tipologia',
        todos: tipologias_todas, obtener: tipologias_obtener, guardar: tipologias_guardar, estado: tipologias_cambiar_estado, eliminar: tipologias_eliminar,
        intro: 'Agrupa los tipos de novedad (Operativa, Seguridad, Calidad…). Solo las <strong>activas</strong> se ofrecen al registrar una novedad y al crear tipos de novedad.',
        btn_nuevo: '+ Nueva tipología', caption: 'Tipologías',
        t_inactivar: 'Inactivar tipología', c_inactivar: 'dejará de ofrecerse al registrar novedades. Las novedades ya creadas se conservan.',
        t_eliminar: 'Eliminar tipología', c_eliminar: 'Solo es posible si ningún tipo de novedad ni novedad la usa; esta acción no se puede deshacer.',
        titulo_nuevo: 'Nueva tipología', titulo_editar: 'Editar tipología',
        ph_codigo: 'SEG', lbl_nombre: 'Nombre de la tipología', ph_nombre: 'Seguridad', ph_desc: 'Qué tipo de novedades agrupa',
    });
})();
