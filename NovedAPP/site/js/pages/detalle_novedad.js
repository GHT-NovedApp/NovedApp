/* js/pages/detalle_novedad.js — Detalle de una novedad con su hilo de conversación (portado de pages/detalle_novedad.php).
 * Sirve tanto la página completa (#/detalle_novedad?id=…) como el fragmento del panel lateral de los tableros. */
'use strict';

/** Busca la novedad y aplica la regla única de acceso: si no existe o no es de esta cuenta, se trata igual (no se revela). */
function detalle_obtener(id) {
    const n = storage_novedad(id);
    return n && novedad_visible_para_sesion(n) ? n : null;
}

/** Ejecuta una acción del formulario (responder / replicar / resolver) sobre la novedad. */
function detalle_procesar(id, d) {
    const novedad = detalle_obtener(id);
    if (!novedad) return;
    const accion = d.accion || '', mensaje = trim(d.mensaje);
    // Versión editable (del almacén o, si era un ejemplo, una copia que pasa a guardarse)
    const nov = storage_obtener_novedad(id) || clone(novedad);
    nov.hilo = nov.hilo || [];
    const msg = tipo => ({ autor: SESSION.usuario, nombre: SESSION.nombre, fecha: date('Y-m-d H:i'), tipo, mensaje, adjuntos: [] });

    const abierta_o_gestion = ['abierta', 'en_gestion'].includes(nov.estado);
    if (accion === 'responder' && puede_responder(nov) && mensaje && abierta_o_gestion) {
        nov.hilo.push(msg('respuesta'));
        if (nov.estado === 'abierta') nov.estado = 'en_gestion';
        storage_guardar_novedad(nov);
        storage_notificar_respuesta(nov, SESSION.usuario);   // a todos los participantes excepto quien responde
    }
    if (accion === 'replicar' && es_reportante(nov) && mensaje) {
        nov.hilo.push(msg('replica'));
        storage_guardar_novedad(nov);
        storage_notificar_respuesta(nov, SESSION.usuario, 'replica');
    }
    if (accion === 'resolver' && puede_resolver(nov) && !['resuelta', 'reporte'].includes(nov.estado)) {
        if (mensaje) nov.hilo.push(msg('cierre'));
        nov.estado = 'resuelta';
        nov.resuelto_por = SESSION.usuario;
        nov.fecha_resolucion = date('Y-m-d H:i:s');
        storage_guardar_novedad(nov);
        storage_notificar_respuesta(nov, SESSION.usuario, 'resuelta');   // alerta «Resuelta»
    }
}

/** Contenido de la novedad. parcial = fragmento del panel (sin botón «Volver»). */
function detalle_html(novedad, parcial, nuevo) {
    const id = novedad.id;
    const puede_resp = puede_responder(novedad), puede_res = puede_resolver(novedad), es_rep = es_reportante(novedad);
    let o = '<div class="dn-partial" data-id="' + h(id) + '" data-estado="' + h(novedad.estado) + '">';
    if (nuevo) o += '<div class="alert alert--success">Novedad registrada correctamente — ID <strong>' + h(id) + '</strong>. Los gestores responsables han sido notificados.</div>';

    const confirmAttrs = ' data-confirm-title="Marcar como resuelta" data-confirm="La novedad pasará a estado Resuelta y se notificará a los participantes." data-confirm-ok="Marcar como resuelta" data-confirm-style="primary"';
    o += '<div class="dn-x1">' + (!parcial ? '<a href="' + h(dash_volver_url()) + '" class="btn btn--outline btn--sm">← Volver</a>' : '');
    if (puede_res && !['resuelta', 'reporte'].includes(novedad.estado)) {
        o += '<form method="post"' + confirmAttrs + '><input type="hidden" name="accion" value="resolver"><input type="hidden" name="mensaje" value="Novedad marcada como resuelta.">' +
            '<button type="submit" class="btn btn--success btn--sm">Marcar como Resuelta</button></form>';
    }
    o += '</div>';

    // Cabecera de la novedad
    o += '<div class="card"><div class="dn-x2"><div><h2 class="dn-x3">' + h(String(novedad.tipo_novedad).replace(/_/g, ' ')) + '</h2><div class="dn-x4">' +
        '<span class="badge badge--' + h(novedad.estado) + '">' + h(ucfirst(String(novedad.estado).replace(/_/g, ' '))) + '</span>' +
        '<span class="badge badge--reporte">' + h(novedad_tipologias(novedad).join(' · ')) + '</span>' +
        (novedad.tipo_operacion || []).map(op => '<span class="badge badge--en_gestion">' + tipos_operacion_etiqueta([op], true) + '</span>').join('') +
        '</div></div><div class="dn-x5"><div><strong>' + h(novedad.id) + '</strong></div><div>' + h(novedad.organizacion) + (novedad.sede_nombre ? ' · ' + h(novedad.sede_nombre) : '') + ' · ' + texto_visible(novedad.tipo_actor_reportante) + '</div>' +
        '<div>' + h(String(novedad.fecha_creacion).substring(0, 16)) + '</div>' +
        (novedad.fecha_despacho ? '<div>Despacho: ' + h(trim(novedad.fecha_despacho + ' ' + (novedad.hora_despacho || ''))) + '</div>' : '') + '</div></div>';

    // Contexto del tipo de novedad (catálogo parametrizado)
    const cat = storage_catalogo_completo(), cat_tipo = cat[novedad.tipo_novedad] || {};
    if (cat_tipo.descripcion) {
        o += '<div class="dn-x6"><div class="dn-x7">Contexto — Por que se crea esta novedad</div><div class="dn-x8">' + h(cat_tipo.descripcion) + '</div></div>';
    }
    const causal = novedad.causal || novedad.causal1 || '', causal2 = novedad.causal2 || '';
    if (causal || causal2) {
        o += '<div class="dn-x9">' + (causal ? '<span class="text-muted"><strong>Causa:</strong> ' + h(causal) + '</span>' : '') +
            (causal2 ? '<span class="text-muted"><strong>Causa 2:</strong> ' + h(causal2) + '</span>' : '') + '</div>';
    }

    // Datos del evento: si la novedad guardó vacíos Eje/Tipo/Subtipo/Nombre, se completan con el catálogo; sin filas vacías
    const desde_cat = { Eje: cat_tipo.eje || '', Tipo: cat_tipo.tipo_cls || '', Subtipo: cat_tipo.subtipo || '', Nombre: String(novedad.tipo_novedad).replace(/_/g, ' ') };
    const datos_vista = {};
    Object.keys(novedad.datos || {}).forEach(k => {
        let v = novedad.datos[k];
        const vacio = x => x === '' || x === null || x === undefined || (Array.isArray(x) && !x.length);
        if (vacio(v) && desde_cat[k] !== undefined) v = desde_cat[k];
        if (vacio(v)) return;
        datos_vista[k] = v;
    });
    if (Object.keys(datos_vista).length) {
        o += '<div class="dn-x10"><p class="dn-x11">Datos de la Novedad</p><div class="dn-x12">' + Object.keys(datos_vista).map(c => {
            const v = datos_vista[c];
            return '<div><span class="dn-x13">' + h(c) + '</span><span class="dn-x14">' + h(Array.isArray(v) ? v.join(', ') : v) + '</span></div>';
        }).join('') + '</div></div>';
    }

    // Gestores responsables
    const resp_usuarios = novedad.respondentes_usuarios || [];
    if (resp_usuarios.length || (novedad.respondentes || []).length) {
        o += '<div class="dn-x15"><p class="dn-x16">Gestores Notificados</p>';
        if (resp_usuarios.length) {
            const dest = {};
            (novedad.destinatarios || []).forEach(d => { if (d && typeof d === 'object' && d.usuario) dest[d.usuario] = d; });
            resp_usuarios.forEach(ru => {
                const uid = (ru && typeof ru === 'object') ? (ru.usuario || '') : String(ru);
                const reg = dest[uid] || usuarios_obtener(uid) || {};
                const u = (ru && typeof ru === 'object') ? ru : { usuario: uid, nombre: reg.nombre || uid, tipo_actor: reg.tipo_actor || '', organizacion: reg.organizacion || '' };
                const rol = dest[uid] ? (dest[uid].principal ? 'Principal' : 'Copia') : '';
                o += '<div class="dn-x17"><span class="dn-x14">' + h(u.nombre || u.usuario || uid) + '</span>' + (rol ? '<span class="badge badge--reporte">' + rol + '</span>' : '') +
                    (u.tipo_actor ? '<span class="dn-x18">' + texto_visible(u.tipo_actor) + ' — ' + h(u.organizacion || '') + '</span>' : '') + '</div>';
            });
        } else {
            o += '<p class="dn-x19">Actores: <strong>' + h(novedad.respondentes.join(', ')) + '</strong></p>';
        }
        o += '</div>';
    }
    if (novedad.estado === 'resuelta' && novedad.resuelto_por) {
        const r = usuarios_obtener(String(novedad.resuelto_por));
        o += '<div class="alert alert--success mt-2">Resuelta por <strong>' + texto_visible((r && r.nombre) || novedad.resuelto_por) + '</strong> el ' + h(String(novedad.fecha_resolucion || '').substring(0, 16)) + '</div>';
    }
    o += '</div>';

    // Hilo
    const tipo_bg = { reporte: '#dbeafe', respuesta: '#dcfce7', replica: '#fef9c3', cierre: '#f3e8ff' };
    const tipo_label = { reporte: 'Reporte', respuesta: 'Respuesta', replica: 'Réplica', cierre: 'Cierre' };
    o += '<div class="card"><h2>Hilo de Conversación</h2>';
    (novedad.hilo || []).forEach(m => {
        const bg = tipo_bg[m.tipo] || '#f3f4f6', icon = Array.from(trim(m.nombre))[0] ? Array.from(trim(m.nombre))[0].toUpperCase() : '';
        o += '<div class="dn-x20"><div class="dn-x21" aria-hidden="true">' + h(icon) + '</div>' +
            '<div style="flex:1;background:' + bg + ';border-radius:0 8px 8px 8px;padding:.75rem 1rem;border:1px solid rgba(0,0,0,.06)"><div class="dn-x22">' +
            '<strong class="dn-x23">' + h(m.nombre) + '</strong> <span class="dn-x24">' + (tipo_label[m.tipo] || 'Mensaje') + '</span> <span class="dn-x18">' + h(m.fecha) + '</span></div>' +
            '<p class="dn-x25">' + nl2br_h(m.mensaje) + '</p>' +
            ((m.adjuntos || []).length ? '<div class="dn-x26">' + m.adjuntos.map(a => (a && typeof a === 'object')
                ? '<a href="#" class="dn-x27" data-adjunto="' + h(a.ruta) + '" title="Abrir el archivo">&#128206; ' + h(a.nombre) + (a.tamano ? ' (' + h(be_tamano(a.tamano)) + ')' : '') + '</a>'
                : '<span class="dn-x27">Adjunto: ' + h(a) + '</span>').join('') + '</div>' : '') + '</div></div>';
    });

    // Acciones según estado y perfil
    if (novedad.estado === 'reporte') {
        o += '<div class="alert alert--info">Esta novedad es solo de registro. No requiere respuesta.</div>';
    } else if (novedad.estado === 'resuelta') {
        o += '<div class="alert alert--success">Esta novedad ha sido resuelta.</div>';
    } else {
        if (!puede_resp && novedad_rol_destinatario(novedad, SESSION.usuario) === 'copia') {
            o += '<div class="alert alert--info">Estás en copia de esta novedad: puedes seguirla y recibirás los avisos de cada respuesta y de su cierre, pero no responder.</div>';
        }
        if (puede_resp && novedad.estado === 'abierta') {
            o += '<form class="dn-x28" method="post"><input type="hidden" name="accion" value="responder"><div class="form-group"><label>Respuesta del Gestor</label>' +
                '<textarea name="mensaje" class="form-control" rows="3" required placeholder="Escribe tu respuesta o plan de acción…"></textarea></div>' +
                '<button type="submit" class="btn btn--primary">Enviar Respuesta</button></form>';
        }
        if (puede_resp && novedad.estado === 'en_gestion') {
            o += '<form class="dn-x28" method="post"><input type="hidden" name="accion" value="responder"><div class="form-group"><label>Actualización del Gestor</label>' +
                '<textarea name="mensaje" class="form-control" rows="2" required placeholder="Agregar actualización…"></textarea></div><div class="dn-x29">' +
                '<button type="submit" class="btn btn--secondary">Actualizar</button>' +
                (puede_res ? '<button type="submit" form="form-resolver" class="btn btn--success">Resolver Novedad</button>' : '') + '</div></form>';
        }
        if (es_rep && novedad.estado === 'en_gestion') {
            o += '<form class="dn-x30" method="post"><input type="hidden" name="accion" value="replicar"><div class="form-group"><label>Tu réplica</label>' +
                '<textarea name="mensaje" class="form-control" rows="2" required placeholder="La respuesta recibida no resuelve el problema porque…"></textarea></div>' +
                '<button type="submit" class="btn btn--outline">Enviar Réplica</button></form>';
        }
        if (puede_res && novedad.estado !== 'resuelta') {
            o += '<form method="post" id="form-resolver" style="display:none"' + confirmAttrs + '><input type="hidden" name="accion" value="resolver"><input type="hidden" name="mensaje" value="Novedad marcada como resuelta."></form>';
        }
    }
    return o + '</div></div>';
}

// ── API para el panel lateral de los tableros ──────────────────────────────────────────────────────────────────────────
/** Fragmento del detalle: {ok, html}. Con datos, procesa antes la acción (responder, replicar, resolver). */
NA.detalle_parcial = function (id, datos) {
    verificar_sesion();
    if (!detalle_obtener(id)) return { ok: false, html: '<p class="alert alert--error">La novedad no existe o fue eliminada.</p>' };
    storage_marcar_leidas(SESSION.usuario, id);   // ya validado el acceso
    if (datos) detalle_procesar(id, datos);
    return { ok: true, html: detalle_html(storage_novedad(id), true, false) };
};

NA.pages.detalle_novedad = {
    title: 'Detalle de Novedad',
    css: ['formulario.css', 'detalle_novedad.css'],
    render(ctx) {
        verificar_sesion();
        const id = ctx.get.id || '';
        if (!detalle_obtener(id)) redirigir('index');
        storage_marcar_leidas(SESSION.usuario, id);
        return detalle_html(storage_novedad(id), false, ctx.get.nuevo !== undefined);
    },
    post(ctx, d) {
        verificar_sesion();
        const id = ctx.get.id || '';
        if (!detalle_obtener(id)) redirigir('index');
        detalle_procesar(id, d);
        return { redirect: 'detalle_novedad?id=' + encodeURIComponent(id) };
    },
};
