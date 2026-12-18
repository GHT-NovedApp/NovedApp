/* js/pages/admin_novedades.js — Port de pages/admin_novedades.php (Parametrización · Tipos de Novedad).
 * Persistencia: db_leer('novedades_custom') / db_escribir('novedades_custom', obj)  (storage/novedades_custom.json en el PHP).
 * Los manejadores inline (onclick=…) del PHP se reemplazan por atributos data-* + delegación de eventos (equivalente). */
'use strict';
(function () {

    // ── Constantes de la pantalla ───────────────────────────────────────────────────────────────────────────────────
    const AN_ACTORES = ['7K', 'AdA', 'AdC', 'BDS', 'CECO', 'CEDI', 'EAI', 'EAI_TERCEROS', 'EI',
        'ENTIDADES_GOBIERNO', 'EXTERNO', 'GHT', 'OCA', 'OSL', 'OTA', 'OTM',
        'OTT', 'OTT_TERCEROS', 'SPX', 'TTE_INBOUND_DESTINO', 'UC'];

    const AN_CAMPOS_PRE = {
        Terrestre: ['OTT', 'Conductor', 'Auxiliar', 'Cedula', 'Placa', 'EAI', 'UC', 'OTA'],
        Aereo: ['MAWB', 'HAWB', 'Vuelo', 'Num. Cajas', 'Piezas Reservadas', 'Cajas Reservadas'],
        General: ['EXP ID', 'Despacho', 'Numero Guia', 'Cliente', 'Producto', 'Cantidad', 'Observaciones'],
    };

    // Campos que ofrece cada grupo de informacion adicional (clave = name del input en nueva_novedad)
    const AN_CAMPOS_GRUPO = {
        terrestre: { label: 'Grupo Terrestre', icon: '&#128666;', flag: 'f-terr', campos: {
            ott: 'OTT / Transportador', placa: 'Placa', conductor: 'Conductor', auxiliar: 'Auxiliar',
            cedula: 'Cedula', ota: 'OTA', uc: 'UC', eai: 'EAI' } },
        aereo: { label: 'Grupo Aereo', icon: '&#9992;', flag: 'f-vuelo', campos: {
            mawb: 'MAWB', hawb: 'HAWB', num_vuelo: 'Número de Vuelo', ota_aereo: 'OTA',
            piezas_reservadas: 'Piezas reservadas', cajas_reservadas: 'Cajas reservadas',
            piezas_recibidas: 'Piezas recibidas', cajas_recibidas: 'Cajas recibidas' } },
        tiempos: { label: 'Tiempos Logísticos', icon: '&#9200;', flag: 'f-tiemp', campos: {
            hora_reporte: 'Hora Reporte', hora_est_arribo: 'Hora Est. Arribo', arribo: 'Arribo', llegada: 'Llegada',
            inicio_cargue: 'Inicio Cargue', fin_cargue: 'Fin Cargue', salida: 'Salida', total_cajas: 'Total Cajas',
            cajas_cargadas: 'Cajas Cargadas', espera_porteria: 'Espera Porteria (min)', tiempo_espera: 'Tiempo Espera (min)',
            pct_cargue: '% Cargue', tpcc: 'TPCC (seg/caja)' } },
    };

    const AN_CHIP_KEY = { OTT: 'ott', Conductor: 'conductor', Auxiliar: 'auxiliar', Cedula: 'cedula', Placa: 'placa', EAI: 'eai', UC: 'uc', OTA: 'ota',
        MAWB: 'mawb', HAWB: 'hawb', Vuelo: 'num_vuelo', 'Piezas Reservadas': 'piezas_reservadas', 'Cajas Reservadas': 'cajas_reservadas' };
    const AN_GRUPO_DE = { Terrestre: 'terrestre', Aereo: 'aereo' };

    const AN_PERM_ACTORES = [
        ['rep', 'actores_reportantes[]', 'Puede reportar', 'Qué actores pueden registrar esta novedad'],
        ['res', 'actores_respondentes[]', 'Puede responder', 'Qué actores gestionan y responden esta novedad'],
        ['etiq', 'actores_etiquetables[]', 'Etiquetables', 'Qué actores se pueden etiquetar en la conversación'],
    ];

    const AN_CHEV = '<svg class="perm-dd__chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';

    // ── Almacenamiento (leer_novedades_custom / guardar_novedades_custom) ───────────────────────────────────────────
    function leer_novedades_custom() {
        let d = db_leer('novedades_custom');
        if (!d || typeof d !== 'object' || Array.isArray(d)) d = {};
        Object.keys(d).forEach(k => { d[k].tipologias = novedad_tipologias(d[k]); });   // formato antiguo (una tipología) -> lista
        return d;
    }
    function guardar_novedades_custom(data) { db_escribir('novedades_custom', data); }

    function an_tipologias() {
        // Activas primero; las inactivas se muestran marcadas para no perder la asignación al editar un tipo existente
        const todas = tipologias_todas().slice().sort((a, b) => (parseInt(b.estado, 10) || 0) - (parseInt(a.estado, 10) || 0));
        const map = {};
        todas.forEach(t => { map[t.codigo] = t.codigo + ' — ' + t.nombre + (parseInt(t.estado, 10) === 1 ? '' : ' (inactiva)'); });
        return map;
    }
    function an_hash(s) { let x = 5381; for (let i = 0; i < s.length; i++) x = ((x * 33) ^ s.charCodeAt(i)) >>> 0; return x.toString(16) + s.length.toString(16); }
    function an_lista(v) { return Array.isArray(v) ? v : (v && typeof v === 'object' ? Object.values(v) : (v === undefined || v === null ? [] : [v])); }
    function an_lista_resumen(a) { return h(a.slice(0, 3).join(', ') + (a.length > 3 ? ' +' + (a.length - 3) : '')); }

    // ── Render ─────────────────────────────────────────────────────────────────────────────────────────────────────
    function render_listado(novedades_custom) {
        const claves = Object.keys(novedades_custom);
        if (!claves.length) {
            return '<div class="no-results"><span class="an-x3">+</span>Aun no hay tipos personalizados.<br><small>Usa el botón "Crear Tipo de Novedad" para comenzar.</small></div>';
        }
        let o = '<div class="table-wrap"><table class="data-table"><thead><tr><th></th><th>Tipo de Novedad</th><th>Tipología</th><th>Campos</th><th>Reportantes</th><th>Respondentes</th><th>Estado</th><th></th></tr></thead><tbody>';
        claves.forEach(key => {
            const n = novedades_custom[key];
            const activo = n.activo === undefined || n.activo === null ? true : !!n.activo;
            const rowId = 'row-' + an_hash(key);
            const titulo_vis = String(n.titulo || '').replace(/_/g, ' ');
            o += '<tr style="' + (!activo ? 'opacity:.45' : '') + '">' +
                '<td class="an-x4"><button type="button" data-an-act="toggle-detail" data-row="' + h(rowId) + '" style="width:22px;height:22px;border:none;background:transparent;cursor:pointer;color:var(--text-muted)">' +
                '<svg id="chevron-' + h(rowId) + '" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="transition:transform .2s"><polyline points="6 9 12 15 18 9"/></svg></button></td>' +
                '<td><div class="an-x5">' + h(titulo_vis) + '</div><div class="an-x6">' +
                (n.involucra_terrestre ? '<span class="an-x7">Terrestre</span>' : '') +
                (n.involucra_vuelo ? '<span class="an-x8">Aereo</span>' : '') +
                (n.involucra_tiempos ? '<span class="an-x9">Tiempos</span>' : '') +
                (n.requiere_respuesta ? '<span class="an-x10">Resp.</span>' : '') + '</div></td>' +
                '<td>' + novedad_tipologias(n).map(tc => '<span class="badge badge--reporte">' + h(tc) + '</span> ').join('') + '</td>' +
                '<td class="an-x11">' + an_lista(n.campos).length + '</td>' +
                '<td class="an-x12">' + an_lista_resumen(an_lista(n.actores_reportantes)) + '</td>' +
                '<td class="an-x12">' + an_lista_resumen(an_lista(n.actores_respondentes)) + '</td>' +
                '<td><span class="badge ' + (activo ? 'badge--resuelta' : 'badge--reporte') + '">' + (activo ? 'Activo' : 'Inactivo') + '</span></td>' +
                '<td><div class="an-x13">' +
                '<button class="btn btn--outline btn--sm" type="button" data-an-act="abrir" data-key="' + h(key) + '">Editar</button>' +
                '<form class="an-x14" method="post"><input type="hidden" name="accion" value="toggle"><input type="hidden" name="titulo_toggle" value="' + h(key) + '">' +
                '<button class="btn btn--outline btn--sm">' + (activo ? 'Desactivar' : 'Activar') + '</button></form>' +
                '<form class="an-x15" method="post" data-confirm-title="Eliminar tipo de novedad" data-confirm="' +
                h('Se eliminará «' + titulo_vis + '» del catálogo. Las novedades ya registradas no se borran, pero ya no podrá elegirse al crear nuevas. Esta acción no se puede deshacer.') +
                '" data-confirm-ok="Eliminar"><input type="hidden" name="accion" value="eliminar"><input type="hidden" name="titulo_eliminar" value="' + h(key) + '">' +
                '<button class="btn btn--danger btn--sm">Eliminar</button></form>' +
                '</div></td></tr>';
            // Fila expandible de detalle
            o += '<tr class="nov-row-detail" id="' + h(rowId) + '"><td colspan="8"><div class="detail-grid">';
            if (!empty_(n.descripcion)) o += '<div class="detail-item an-x16"><span class="an-x17">Cuando aplica esta novedad</span><span class="an-x18">' + h(n.descripcion) + '</span></div>';
            if (!empty_(n.eje)) o += '<div class="detail-item"><span>Clasificación</span><span>' + h((n.eje || '') + (n.tipo_cls ? ' › ' + n.tipo_cls : '') + (n.subtipo ? ' › ' + n.subtipo : '')) + '</span></div>';
            if (!empty_(n.tipo_operacion)) o += '<div class="detail-item"><span>Operaciones</span><span>' + h(an_lista(n.tipo_operacion).join(', ').toUpperCase()) + '</span></div>';
            if (!empty_(n.campos)) o += '<div class="detail-item an-x19"><span>Campos configurados</span><span>' + h(n.campos.map(c => c.nombre + (c.requerido ? '*' : '')).join(', ')) + '</span></div>';
            if (!empty_(n.info_necesaria)) o += '<div class="detail-item an-x19"><span class="an-x20">Información Necesaria (obligatoria)</span><span>' + h(n.info_necesaria.map(c => c.nombre).join(', ')) + '</span></div>';
            if (!empty_(n.causales)) o += '<div class="detail-item an-x19"><span>Causales</span><span>' + h(n.causales.join(' · ')) + '</span></div>';
            o += '<div class="detail-item"><span>Creado por</span><span>' + h(n.creado_por || '-') + '</span></div>' +
                '<div class="detail-item"><span>Fecha creacion</span><span>' + h(String(n.fecha_creacion || '-').substring(0, 16)) + '</span></div>' +
                '</div></td></tr>';
        });
        return o + '</tbody></table></div>';
    }

    function render_modal(TIPOLOGIAS, tipos_op, taxonomia) {
        let o = '<div class="modal-overlay" id="modal-overlay"><div class="modal-box an-x21" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div class="modal-header"><div class="an-x22">' +
            '<h3 class="an-x23" id="modal-title">Crear Tipo de Novedad</h3>' +
            '<ol class="an-stepper" id="an-stepper" aria-label="Pasos para crear un tipo de novedad">' +
            ['Clasificación', 'Permisos', 'Características', 'Campos'].map((t, i) =>
                '<li><button type="button" class="an-step' + (i === 0 ? ' is-active' : '') + '" id="step-ind-' + (i + 1) + '" data-an-act="irpaso" data-n="' + (i + 1) + '"><span class="an-step__n">' + (i + 1) + '</span>' + t + '</button></li>').join('') +
            '</ol></div><button class="modal-close" type="button" data-an-act="cerrar" aria-label="Cerrar">×</button></div>' +
            '<div class="modal-body"><form method="post" id="form-param">' +
            '<input type="hidden" name="accion" id="form-accion" value="crear"><input type="hidden" name="titulo" id="f-titulo-hidden">' +
            '<input type="hidden" name="eje" id="f-eje-hidden"><input type="hidden" name="tipo_cls" id="f-tipo-hidden"><input type="hidden" name="subtipo" id="f-subtipo-hidden">';

        // PASO 1
        o += '<div id="modal-step-1"><div class="cls-grid">' +
            '<div class="field-group"><label class="field-label">Tipo de Operación <span class="an-x20">*</span><span class="an-x28">— Selección múltiple</span></label><div class="an-x29">' +
            tipos_op.map(t => '<label class="m-op-btn" id="mop-' + h(t.clave) + '"><input type="checkbox" name="tipo_operacion[]" value="' + h(t.clave) + '"> ' + h(t.nombre) + (parseInt(t.estado, 10) === 1 ? '' : ' (inactivo)') + '</label>').join('') +
            '</div></div>' +
            '<div class="field-group"><label class="field-label">Eje <span class="an-x20">*</span></label><div class="an-x29">' +
            Object.keys(taxonomia).map(eje => '<label class="m-op-btn" data-an-act="sel-eje" data-eje="' + h(eje) + '"><input type="radio" name="m_eje" value="' + h(eje) + '"> ' + h(eje) + '</label>').join('') +
            '</div></div>' +
            '<div class="field-group an-x30" id="m-grp-tipo"><label class="field-label" for="m-sel-tipo">Tipo <span class="an-x20">*</span></label><select id="m-sel-tipo" class="form-control" disabled><option value="">Selecciona primero el eje...</option></select></div>' +
            '<div class="field-group an-x30" id="m-grp-subtipo"><label class="field-label" for="m-sel-subtipo">Subtipo <span class="an-x20">*</span></label><select id="m-sel-subtipo" class="form-control" disabled><option value="">Selecciona primero el tipo...</option></select></div>' +
            '<div class="field-group an-x30 cls-full" id="m-grp-nombre"><label class="field-label" for="m-nombre">Nombre de la Novedad <span class="an-x20">*</span><span class="an-x28">— Acción + Complemento</span></label>' +
            '<input type="text" id="m-nombre" class="form-control" disabled placeholder="Ej: Accidente de Trabajo"><span class="an-x31" id="m-nombre-hint"></span></div>' +
            '<div class="field-group cls-full" id="m-grp-tipologia" style="display:none"><label class="field-label">Tipología <span class="an-x20">*</span></label><div class="an-x32">' +
            Object.keys(TIPOLOGIAS).map(v => '<label class="m-op-btn"><input type="radio" name="tipologia" value="' + h(v) + '"> ' + h(TIPOLOGIAS[v]) + '</label>').join('') +
            '</div></div>' +
            '<div class="field-group"><label class="field-label" for="f-desc">Descripción<span class="an-x28">— Cuándo aplica esta novedad</span></label>' +
            '<textarea name="descripcion" id="f-desc" class="form-control" rows="4" placeholder="Describe cuándo aplica esta novedad..."></textarea></div>' +
            '<div class="field-group"><label class="field-label" for="f-causales">Causales <span class="req" aria-hidden="true">*</span><span class="an-x28">— Una por línea, mínimo una</span></label><div class="an-x51">' +
            '<textarea name="causales_texto" id="f-causales" class="form-control an-x52" rows="4" aria-required="true" placeholder="FALLA_TECNICA&#10;ERROR_OPERARIO&#10;CONDICION_CLIMATICA"></textarea>' +
            '<span class="an-x53" id="badge-caus">0</span></div></div></div>' +
            '<div id="m-resumen" style="display:none;margin-top:.75rem;padding:.5rem .85rem;background:#f2f5f1;border-radius:6px;border:1px solid var(--border-color);font-size:.78rem;display:none">' +
            '<span class="an-x33">Clasificación: </span><span class="an-x34" id="m-res-text"></span></div></div>';

        // PASO 2..4
        o += '<div id="modal-step-2" style="display:none"><div class="an-x35"><div class="an-x36"><span class="an-x37">Clasificación: </span><span class="an-x38" id="s2-resumen"></span></div>' +
            '<button class="an-x39" type="button" data-an-act="irpaso" data-n="1">Editar</button></div>';

        o += '<div id="cfg-panel-2" class="cfg-panel" style="display:none"><div class="perm-list">';
        AN_PERM_ACTORES.forEach(([k, name, titulo, ayuda]) => {
            o += '<details class="perm-dd"><summary class="perm-dd__sum"><span class="perm-dd__title">' + titulo + '</span><span class="cfg-badge" id="badge-' + k + '">0</span>' +
                '<span class="perm-dd__value" id="sum-' + k + '">Ninguno</span>' + AN_CHEV + '</summary><div class="perm-dd__body"><p class="perm-dd__hint">' + ayuda + '</p>' +
                '<div class="perm-dd__tools"><input type="search" placeholder="Buscar actor..." class="actor-search" data-k="' + k + '" aria-label="Buscar actor en ' + titulo + '">' +
                '<button type="button" class="cfg-mini-btn" data-an-act="sel-all" data-name="' + name + '" data-check="1" data-badge="badge-' + k + '">Todos</button>' +
                '<button type="button" class="cfg-mini-btn" data-an-act="sel-all" data-name="' + name + '" data-check="" data-badge="badge-' + k + '">Ninguno</button></div>' +
                '<div class="perm-dd__list" id="actors-' + k + '">' +
                AN_ACTORES.map(a => '<label class="perm-opt"><input type="checkbox" name="' + name + '" value="' + a + '" data-badge="badge-' + k + '"> ' + a + '</label>').join('') +
                '</div></div></details>';
        });
        o += '<details class="perm-dd"><summary class="perm-dd__sum"><span class="perm-dd__title">Notificaciones automáticas</span><span class="perm-dd__value" id="sum-notif">Ninguna</span>' + AN_CHEV + '</summary>' +
            '<div class="perm-dd__body"><p class="perm-dd__hint">A quién se avisa cada vez que se registra esta novedad.</p><div class="perm-dd__list perm-dd__list--1">' +
            '<label class="perm-opt"><input type="checkbox" name="notificar_admin" id="f-notif-admin" checked> Notificar Administrador <span class="an-x45">(recomendado)</span></label>' +
            '<label class="perm-opt"><input type="checkbox" name="notificar_torre" id="f-notif-torre" checked> Notificar Torre de Control</label></div></div></details>' +
            '<details class="perm-dd"><summary class="perm-dd__sum"><span class="perm-dd__title">Estado en el sistema</span><span class="perm-dd__value" id="sum-activo">Activo</span>' + AN_CHEV + '</summary>' +
            '<div class="perm-dd__body"><div class="perm-dd__list perm-dd__list--1"><label class="perm-opt"><input type="checkbox" name="activo" id="f-activo" checked> Activo y visible en el sistema</label></div></div></details>' +
            '</div></div>';

        const flag = (name, id, icon, t, d) => '<label class="cfg-flag-card"><input type="checkbox" name="' + name + '" id="' + id + '"><div class="cfg-flag-icon">' + icon + '</div><div><div class="an-x58">' + t + '</div><div class="an-x59">' + d + '</div></div></label>';
        o += '<div id="cfg-panel-3" class="cfg-panel" style="display:none"><div class="an-x41"><div><label class="field-label an-x56">Comportamiento de la novedad</label><div class="an-x57">' +
            flag('requiere_respuesta', 'f-req-resp', '&#128204;', 'Requiere respuesta', 'El gestor debe responder esta novedad') +
            flag('requiere_adjunto', 'f-req-adj', '&#128206;', 'Requiere adjunto', 'El usuario debe adjuntar evidencia') +
            '</div><div style="margin-top:.7rem"><label class="field-label an-x56" for="f-adj-txt">Qué adjuntar <span class="an-x28">— indicación opcional</span></label>' +
            '<input type="text" id="f-adj-txt" name="adjuntar_texto" maxlength="200" class="form-control" placeholder="Ej: Foto de la caja dañada"></div></div>' +
            '<div><label class="field-label an-x56">Grupos de informacion adicional</label><div class="an-x57">' +
            flag('involucra_terrestre', 'f-terr', '&#128666;', 'Grupo Terrestre', 'OTT, conductor, placa, EAI, UC. Se pide solo si el usuario de «Dirigido a» es OTT (una copia no lo exige)') +
            flag('involucra_vuelo', 'f-vuelo', '&#9992;', 'Grupo Aereo', 'MAWB, HAWB, vuelo, cajas') +
            flag('involucra_tiempos', 'f-tiemp', '&#9200;', 'Tiempos Logísticos', 'Arribo, cargue, TPCC, metricas') +
            '</div></div></div></div>';

        o += '<div id="cfg-panel-4" class="cfg-panel" style="display:none"><div class="an-x60"><label class="field-label an-x61">Campos de los grupos de informacion adicional</label>' +
            '<p class="an-x62">Elige que campos se piden en cada grupo habilitado en Caracteristicas.</p>' +
            '<div class="an-x63" id="cg-vacio">No hay grupos habilitados. Activa Terrestre, Aereo o Tiempos en el paso 3 para configurar sus campos.</div>';
        Object.keys(AN_CAMPOS_GRUPO).forEach(g => {
            const def = AN_CAMPOS_GRUPO[g];
            o += '<div class="cg-bloque" data-grupo="' + g + '" data-flag="' + def.flag + '" style="display:none;margin-bottom:.85rem"><div class="an-x64"><span class="an-x65">' + def.icon + ' ' + def.label + '</span>' +
                '<button type="button" class="info-chip-btn" data-an-act="cg-todos" data-g="' + g + '" data-val="1">Todos</button>' +
                '<button type="button" class="info-chip-btn" data-an-act="cg-todos" data-g="' + g + '" data-val="">Ninguno</button></div><div class="an-x66">' +
                Object.keys(def.campos).map(k => '<label class="an-x67"><input type="checkbox" name="cg[' + g + '][]" value="' + k + '" checked> ' + def.campos[k] + '</label>').join('') +
                '</div></div>';
        });
        o += '</div><div class="an-x41"><div><label class="field-label an-x61">Información Necesaria<span class="an-x68"> — campos obligatorios para enviar</span><span class="cfg-badge an-x69" id="badge-info">0</span></label>' +
            '<p class="an-x62">Selecciona los predefinidos o agrega los tuyos:</p><div class="an-x70">';
        Object.keys(AN_CAMPOS_PRE).forEach(grupo => AN_CAMPOS_PRE[grupo].forEach(c => {
            o += '<span class="info-chip-btn" data-grupo="' + (AN_GRUPO_DE[grupo] || '') + '" data-key="' + (AN_CHIP_KEY[c] || '') + '" data-an-act="add-info" data-nombre="' + h(c) + '">' + h(c) + '</span>';
        }));
        o += '</div><div class="an-x71" id="info-lista"></div><button class="an-x72" type="button" data-an-act="add-info">+ Campo personalizado</button></div>' +
            '<div><label class="field-label an-x61">Campos del formulario<span class="an-x28"> — opcionales</span><span class="cfg-badge" id="badge-campos">0</span></label>' +
            '<p class="an-x62">Campos extra que aparecen en el formulario:</p><div class="an-x71" id="campos-lista"></div>' +
            '<button class="an-x73" type="button" data-an-act="add-campo">+ Agregar campo</button></div></div></div>';

        o += '</div></form></div>' +
            '<div class="modal-footer"><button class="btn btn--outline" type="button" data-an-act="cerrar">Cancelar</button><div class="an-x77">' +
            '<button class="btn btn--outline" type="button" id="btn-paso-ant" style="display:none" data-an-act="nav" data-dir="-1">← Atrás</button>' +
            '<button class="btn btn--primary" type="button" id="btn-siguiente" data-an-act="nav" data-dir="1">Siguiente →</button>' +
            '<button class="btn btn--primary" type="button" id="btn-guardar" style="display:none" data-an-act="guardar">Guardar Novedad</button>' +
            '</div></div></div></div>';
        return o;
    }

    // ── POST (acciones crear / editar / toggle / eliminar) ──────────────────────────────────────────────────────────
    function an_post(ctx, d) {
        verificar_parametrizacion('novedades');   // con nivel «ver» el envío se rechaza y se vuelve a la pantalla
        d = d || {};
        const accion = d.accion || '';
        let ok = null, texto = '';
        const msg = (esOk, t) => { ok = esOk; texto = t; };
        const TIPOLOGIAS = an_tipologias();
        const TIPOLOGIAS_ACTIVAS = tipologias_activas().map(t => t.codigo);

        if (accion === 'crear' || accion === 'editar') {
            const titulo = trim(String(d.titulo || '').replace(/[ -]/g, '_')).toUpperCase();
            let tipologias = [trim(d.tipologia || '')].filter(x => x !== '' && x !== '0');
            const previas = novedad_tipologias(leer_novedades_custom()[titulo] || {});
            const invalidas = tipologias.filter(t => !(t in TIPOLOGIAS) || (!TIPOLOGIAS_ACTIVAS.includes(t) && !previas.includes(t)));
            if (!titulo || titulo === '0' || !tipologias.length) {
                msg(false, 'El título y la tipología son obligatorios.');
            } else if (invalidas.length) {
                msg(false, 'Una tipología elegida no existe o está inactiva: ' + invalidas.join(', ') + '.');
            } else if (!String(d.causales_texto || '').split('\n').some(x => !empty_(trim(x)))) {
                msg(false, 'Agrega al menos una causal: es obligatoria para guardar el tipo de novedad.');
            } else {
                const tipologia = tipologias[0];
                tipologias = [tipologia];
                const campos = [];
                const cn = an_lista(d.campo_nombre), ct = d.campo_tipo || [], cr = d.campo_requerido || {};
                cn.forEach((n, i) => {
                    if (!empty_(trim(n))) campos.push({ nombre: trim(n), tipo: ct[i] !== undefined ? ct[i] : 'text', requerido: cr[i] !== undefined });
                });
                const causales = String(d.causales_texto || '').split('\n').map(trim).filter(x => !empty_(x));
                const novedades = leer_novedades_custom();
                const info = [];
                const inn = an_lista(d.info_nombre), it = d.info_tipo || [];
                inn.forEach((n2, i) => {
                    if (!empty_(trim(n2))) info.push({ nombre: trim(n2), tipo: it[i] !== undefined ? it[i] : 'text' });
                });
                const flags_grupo = { terrestre: 'involucra_terrestre', aereo: 'involucra_vuelo', tiempos: 'involucra_tiempos' };
                const campos_grupo = {};
                Object.keys(flags_grupo).forEach(g => {
                    if (d[flags_grupo[g]] === undefined) return;
                    const validos = Object.keys(AN_CAMPOS_GRUPO[g].campos);
                    const elegidos = an_lista((d.cg || {})[g]);
                    campos_grupo[g] = validos.filter(v => elegidos.includes(v));
                });
                const dd = k => d[k] !== undefined;
                novedades[titulo] = {
                    titulo,
                    eje: trim(d.eje || ''),
                    tipo_cls: trim(d.tipo_cls || ''),
                    subtipo: trim(d.subtipo || ''),
                    tipo_operacion: d.tipo_operacion !== undefined ? an_lista(d.tipo_operacion) : ['exportacion'],
                    tipologia,
                    tipologias,
                    descripcion: trim(d.descripcion || ''),
                    requiere_respuesta: dd('requiere_respuesta'),
                    requiere_adjunto: dd('requiere_adjunto'),
                    adjuntar_texto: trim(d.adjuntar_texto || ''),
                    involucra_terrestre: dd('involucra_terrestre'),
                    involucra_vuelo: dd('involucra_vuelo'),
                    involucra_tiempos: dd('involucra_tiempos'),
                    notificar_admin: dd('notificar_admin'),
                    notificar_torre: dd('notificar_torre'),
                    actores_reportantes: an_lista(d.actores_reportantes),
                    actores_respondentes: an_lista(d.actores_respondentes),
                    actores_etiquetables: an_lista(d.actores_etiquetables),
                    causales,
                    campos_grupo,
                    campos,
                    info_necesaria: info,
                    activo: dd('activo'),
                    datos_minimos: campos.map(c => c.nombre).join(', '),
                    creado_por: SESSION.usuario,
                    fecha_creacion: date('Y-m-d H:i:s'),
                };
                guardar_novedades_custom(novedades);
                msg(true, 'Tipo "' + titulo.replace(/_/g, ' ') + '" ' + (accion === 'crear' ? 'creado' : 'actualizado') + '.');
            }
        }
        if (accion === 'toggle') {
            const t = d.titulo_toggle || '', n = leer_novedades_custom();
            if (n[t]) {
                const act = n[t].activo === undefined || n[t].activo === null ? true : !!n[t].activo;
                n[t].activo = !act; guardar_novedades_custom(n); msg(true, 'Estado actualizado.');
            }
        }
        if (accion === 'eliminar') {
            const t = d.titulo_eliminar || '', n = leer_novedades_custom();
            delete n[t]; guardar_novedades_custom(n); msg(true, 'Eliminado.');
        }
        if (ok !== null) flash_poner('novedades', ok, texto);
        return { redirect: 'admin_novedades' };
    }

    // ── Comportamiento del modal (JS inline del PHP) ────────────────────────────────────────────────────────────────
    let an_off = null;   // desmonta los listeners de la pintura anterior (mount idempotente)

    function an_mount(raiz, ctx) {
        if (an_off) { an_off(); an_off = null; }
        const modalOverlay = document.getElementById('modal-overlay');
        if (!modalOverlay) return;
        const $ = id => document.getElementById(id);
        const NOVEDADES_DATA = leer_novedades_custom();
        const TAXONOMIA_M = NA_SEED.taxonomia;
        let campoIdx = 0, infoIdx = 0, _paso = 1;
        let _mE = { eje: '', tipo: '', subtipo: '', nombre: '', tipologias: [] };
        const idDe = v => String(v).toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Z0-9\s]/g, '').trim().replace(/\s+/g, '_');

        function toggleDetail(rowId) {
            const row = $(rowId), ch = $('chevron-' + rowId);
            if (!row) return;
            row.classList.toggle('open');
            if (ch) ch.style.transform = row.classList.contains('open') ? 'rotate(180deg)' : '';
        }

        // Al editar, el paso 1 muestra eje, tipo y subtipo ya elegidos (sin reiniciar _mE como hacen selEje/selTipo)
        function precargarClasificacion(n) {
            const eje = n.eje || '', tipo = n.tipo_cls || '', sub = n.subtipo || '';
            const rEje = Array.from(document.querySelectorAll('input[name="m_eje"]')).find(r => r.value === eje);
            if (rEje) { rEje.checked = true; rEje.closest('.m-op-btn').classList.add('sel-radio'); }
            const llenar = (sel, valores, actual, vacio) => {
                sel.innerHTML = '<option value="">' + vacio + '</option>';
                const lista = valores.slice(); if (actual && !lista.includes(actual)) lista.push(actual);
                lista.forEach(v => { const o = document.createElement('option'); o.value = v; o.textContent = v; sel.appendChild(o); });
                sel.value = actual; sel.disabled = false;
            };
            llenar($('m-sel-tipo'), Object.keys(TAXONOMIA_M[eje] || {}), tipo, 'Seleccione...');
            llenar($('m-sel-subtipo'), (TAXONOMIA_M[eje] || {})[tipo] || [], sub, 'Seleccione...');
            ['m-grp-tipo', 'm-grp-subtipo'].forEach(id => { $(id).style.opacity = '1'; });
        }

        function abrirModal(key) {
            key = key || '';
            limpiarForm();
            if (key && NOVEDADES_DATA[key]) {
                const n = NOVEDADES_DATA[key];
                $('modal-title').textContent = 'Editar Tipo de Novedad';
                $('form-accion').value = 'editar';
                _mE.nombre = n.titulo.replace(/_/g, ' '); _mE.eje = n.eje || ''; _mE.tipo = n.tipo_cls || ''; _mE.subtipo = n.subtipo || '';
                $('f-titulo-hidden').value = n.titulo;
                $('f-eje-hidden').value = n.eje || '';
                $('f-tipo-hidden').value = n.tipo_cls || '';
                $('f-subtipo-hidden').value = n.subtipo || '';
                $('m-nombre').value = _mE.nombre;
                $('m-nombre-hint').textContent = 'ID: ' + n.titulo;
                $('m-grp-nombre').style.opacity = '1'; $('m-nombre').disabled = false;
                $('m-grp-tipologia').style.display = '';
                _mE.tipologias = n.tipologia ? [n.tipologia] : [];
                _mE.tipologias.forEach(t => {
                    const cb = Array.from(document.querySelectorAll('input[name="tipologia"]')).find(x => x.value === t);
                    if (cb) { cb.checked = true; cb.closest('.m-op-btn').classList.add('sel-check'); }
                });
                (n.tipo_operacion || []).forEach(op => {
                    const cb = Array.from(document.querySelectorAll('input[name="tipo_operacion[]"]')).find(x => x.value === op);
                    if (cb) { cb.checked = true; cb.closest('.m-op-btn').classList.add('sel-check'); }
                });
                precargarClasificacion(n);
                $('f-desc').value = n.descripcion || '';
                $('f-req-resp').checked = !!n.requiere_respuesta;
                $('f-req-adj').checked = !!n.requiere_adjunto;
                $('f-adj-txt').value = n.adjuntar_texto || '';
                $('f-terr').checked = !!n.involucra_terrestre;
                $('f-vuelo').checked = !!n.involucra_vuelo;
                $('f-tiemp').checked = !!n.involucra_tiempos;
                $('f-notif-admin').checked = n.notificar_admin !== false;
                $('f-notif-torre').checked = n.notificar_torre !== false;
                $('f-activo').checked = n.activo !== false;
                $('f-causales').value = (n.causales || []).join('\n');
                contarLineas($('f-causales'), 'badge-caus');
                ['actores_reportantes', 'actores_respondentes', 'actores_etiquetables'].forEach(nm => {
                    document.querySelectorAll('input[name="' + nm + '[]"]').forEach(cb => { cb.checked = (n[nm] || []).includes(cb.value); });
                });
                cntBadge('actores_reportantes[]', 'badge-rep'); cntBadge('actores_respondentes[]', 'badge-res'); cntBadge('actores_etiquetables[]', 'badge-etiq');
                renderBadges('rep'); renderBadges('res'); renderBadges('etiq');
                (n.info_necesaria || []).forEach(c => addInfo(c.nombre, c.tipo));
                // Campos del formulario (opcionales o marcados como obligatorios): si no se cargan aquí, al guardar se perderían
                (n.campos || []).forEach(c => addCampo(c.nombre, c.tipo, c.requerido));
                // Campos por grupo (si no hay configuracion previa, todos marcados)
                document.querySelectorAll('input[name^="cg["]').forEach(cb => {
                    const g = cb.name.match(/^cg\[(\w+)\]/)[1], sel = (n.campos_grupo || {})[g];
                    cb.checked = sel ? sel.includes(cb.value) : true;
                });
                // Campos adicionales del formulario (el PHP original no los precarga; se conserva ese comportamiento)
                irPaso(1);
            } else {
                $('modal-title').textContent = 'Crear Tipo de Novedad';
                $('form-accion').value = 'crear';
                irPaso(1);
            }
            modalOverlay.classList.add('open');
            if (window.NA_Modal) window.NA_Modal.abrir(modalOverlay, { alCerrar: cerrarModal });
        }

        function cerrarModal() { modalOverlay.classList.remove('open'); limpiarForm(); if (window.NA_Modal) window.NA_Modal.cerrar(modalOverlay); }

        function limpiarForm() {
            _mE = { eje: '', tipo: '', subtipo: '', nombre: '', tipologias: [] };
            ['f-titulo-hidden', 'f-eje-hidden', 'f-tipo-hidden', 'f-subtipo-hidden'].forEach(id => { const e = $(id); if (e) e.value = ''; });
            const mn = $('m-nombre'); if (mn) { mn.value = ''; mn.disabled = true; }
            const mh = $('m-nombre-hint'); if (mh) mh.textContent = '';
            const fd = $('f-desc'); if (fd) fd.value = '';
            const fc = $('f-causales'); if (fc) fc.value = '';
            const fa = $('f-activo'); if (fa) fa.checked = true;
            const fna = $('f-notif-admin'); if (fna) fna.checked = true;
            const fnt = $('f-notif-torre'); if (fnt) fnt.checked = true;
            ['f-req-resp', 'f-req-adj', 'f-terr', 'f-vuelo', 'f-tiemp'].forEach(id => { const e = $(id); if (e) e.checked = false; });
            const adjTxt = $('f-adj-txt'); if (adjTxt) adjTxt.value = '';
            document.querySelectorAll('input[name="tipo_operacion[]"],input[name="m_eje"],input[name="tipologia"],input[name="actores_reportantes[]"],input[name="actores_respondentes[]"],input[name="actores_etiquetables[]"]').forEach(i => {
                i.checked = false; const c = i.closest('.m-op-btn,.actor-check'); if (c) c.classList.remove('sel-radio', 'sel-check');
            });
            const st = $('m-sel-tipo'); if (st) { st.innerHTML = '<option value=""></option>'; st.disabled = true; }
            const ss = $('m-sel-subtipo'); if (ss) { ss.innerHTML = '<option value=""></option>'; ss.disabled = true; }
            ['m-grp-tipo', 'm-grp-subtipo', 'm-grp-nombre'].forEach(id => { const e = $(id); if (e) e.style.opacity = '.4'; });
            const gt = $('m-grp-tipologia'); if (gt) gt.style.display = 'none';
            const mr = $('m-resumen'); if (mr) mr.style.display = 'none';
            const cl = $('campos-lista'); if (cl) cl.innerHTML = '';
            const il = $('info-lista'); if (il) il.innerHTML = '';
            campoIdx = 0; infoIdx = 0;
            document.querySelectorAll('input[name^="cg["]').forEach(cb => { cb.checked = true; });
            cgActualizar();
            ['badge-rep', 'badge-res', 'badge-etiq', 'badge-caus', 'badge-campos', 'badge-info'].forEach(id => { const e = $(id); if (e) e.textContent = '0'; });
            ['badges-rep', 'badges-res', 'badges-etiq'].forEach(id => { const e = $(id); if (e) e.innerHTML = ''; });
            _paso = 1;
        }

        function errorClasificacion(texto) {
            const paso = $('modal-step-1');
            let av = $('cls-error');
            if (!texto) { if (av) av.remove(); return true; }
            if (!av) { av = document.createElement('div'); av.id = 'cls-error'; av.className = 'alert alert--error'; av.setAttribute('role', 'alert'); paso.insertBefore(av, paso.firstChild); }
            av.textContent = texto;
            const body = document.querySelector('.modal-body'); if (body) body.scrollTop = 0;
            return false;
        }

        function validarClasificacion() {
            errorClasificacion('');
            const ops = document.querySelectorAll('input[name="tipo_operacion[]"]:checked');
            if (!ops.length) return errorClasificacion('Selecciona al menos un tipo de operación.');
            if (!_mE.eje) return errorClasificacion('Selecciona el eje.');
            if (!_mE.tipo) return errorClasificacion('Selecciona el tipo.');
            if (!_mE.subtipo) return errorClasificacion('Selecciona el subtipo.');
            if (!_mE.nombre || _mE.nombre.split(/\s+/).length < 2) return errorClasificacion('Escribe el nombre de la novedad (Acción + Complemento).');
            if (!_mE.tipologias.length) return errorClasificacion('Selecciona la tipología.');
            const fc = $('f-causales');
            if (!fc || !fc.value.split('\n').some(l => l.trim() !== '')) {
                if (fc) fc.focus();
                return errorClasificacion('Escribe al menos una causal (una por línea): es obligatoria para continuar.');
            }
            $('f-titulo-hidden').value = idDe(_mE.nombre);
            $('f-eje-hidden').value = _mE.eje; $('f-tipo-hidden').value = _mE.tipo; $('f-subtipo-hidden').value = _mE.subtipo;
            $('s2-resumen').textContent = _mE.eje + '  ' + _mE.tipo + '  ' + _mE.subtipo + '  ' + _mE.nombre + ' [' + _mE.tipologias.join(' / ') + ']';
            return true;
        }

        // Asistente lineal: 1 Clasificación · 2 Permisos · 3 Características · 4 Campos
        function irPaso(n) {
            n = parseInt(n, 10);
            if (n > 1 && !validarClasificacion()) return;
            _paso = n;
            cgActualizar();
            resumenesPermisos();
            $('modal-step-1').style.display = n === 1 ? '' : 'none';
            $('modal-step-2').style.display = n > 1 ? '' : 'none';
            for (let i = 2; i <= 4; i++) { const p = $('cfg-panel-' + i); if (p) p.style.display = i === n ? '' : 'none'; }
            for (let i = 1; i <= 4; i++) {
                const b = $('step-ind-' + i);
                b.classList.toggle('is-active', i === n);
                b.classList.toggle('is-done', i < n);
                if (i === n) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
            }
            $('btn-paso-ant').style.display = n > 1 ? '' : 'none';
            $('btn-siguiente').style.display = n < 4 ? '' : 'none';
            $('btn-guardar').style.display = n === 4 ? '' : 'none';
            const body = document.querySelector('.modal-body'); if (body) body.scrollTop = 0;
        }
        function navPaso(dir) { irPaso(Math.max(1, Math.min(4, _paso + dir))); }

        // Campos por grupo
        function cgActualizar() {
            let alguno = false;
            document.querySelectorAll('.cg-bloque').forEach(b => {
                const f = $(b.dataset.flag), on = !!(f && f.checked);
                b.style.display = on ? '' : 'none'; if (on) alguno = true;
            });
            const v = $('cg-vacio'); if (v) v.style.display = alguno ? 'none' : '';
            // Chips de Informacion Necesaria: solo los de grupos activos y campos marcados
            document.querySelectorAll('.info-chip-btn[data-grupo]').forEach(ch => {
                const g = ch.dataset.grupo; if (!g) return;
                const bloque = document.querySelector('.cg-bloque[data-grupo="' + g + '"]');
                const f = $(bloque.dataset.flag);
                let ok = !!(f && f.checked);
                if (ok && ch.dataset.key) {
                    const c = document.querySelector('input[name="cg[' + g + '][]"][value="' + ch.dataset.key + '"]');
                    ok = !!(c && c.checked);
                }
                ch.style.display = ok ? '' : 'none';
            });
        }
        function cgTodos(g, val) { document.querySelectorAll('input[name="cg[' + g + '][]"]').forEach(cb => { cb.checked = val; }); cgActualizar(); }

        // Búsqueda de actores
        function filtrarActores(input, tipo) {
            const q = input.value.toLowerCase();
            const container = $({ rep: 'actors-rep', res: 'actors-res', etiq: 'actors-etiq' }[tipo]);
            if (!container) return;
            container.querySelectorAll('.perm-opt').forEach(chip => { chip.style.display = chip.textContent.toLowerCase().includes(q) ? '' : 'none'; });
        }
        function renderBadges(tipo) {
            const name = { rep: 'actores_reportantes[]', res: 'actores_respondentes[]', etiq: 'actores_etiquetables[]' }[tipo];
            const wrap = $({ rep: 'badges-rep', res: 'badges-res', etiq: 'badges-etiq' }[tipo]);
            if (!wrap) return;
            const checked = document.querySelectorAll('input[name="' + name + '"]:checked');
            if (!checked.length) { wrap.innerHTML = ''; return; }
            wrap.innerHTML = Array.from(checked).map(cb => '<span class="actor-sel-badge">' + h(cb.value) + '<button type="button" data-an-act="desel-actor" data-name="' + name + '" data-val="' + h(cb.value) + '" data-tipo="' + tipo + '">×</button></span>').join('');
        }
        function deselActor(name, val, tipo) {
            const cb = Array.from(document.querySelectorAll('input[name="' + name + '"]')).find(x => x.value === val);
            if (cb) { cb.checked = false; cntBadge(name, { rep: 'badge-rep', res: 'badge-res', etiq: 'badge-etiq' }[tipo]); renderBadges(tipo); }
        }

        // Cascada Paso 1
        function selEje(lbl, eje) {
            document.querySelectorAll('input[name="m_eje"]').forEach(r => { r.checked = false; r.closest('.m-op-btn').classList.remove('sel-radio'); });
            lbl.querySelector('input').checked = true; lbl.classList.add('sel-radio'); _mE.eje = eje; _mE.tipo = ''; _mE.subtipo = ''; _mE.nombre = ''; resetTipologias();
            const sel = $('m-sel-tipo'); sel.innerHTML = '<option value="">Seleccione...</option>';
            Object.keys(TAXONOMIA_M[eje] || {}).forEach(t => { const o = document.createElement('option'); o.value = t; o.textContent = t; sel.appendChild(o); });
            sel.disabled = false; $('m-grp-tipo').style.opacity = '1';
            $('m-sel-subtipo').innerHTML = '<option value=""></option>'; $('m-sel-subtipo').disabled = true;
            $('m-grp-subtipo').style.opacity = '.4'; $('m-grp-nombre').style.opacity = '.4';
            const mn = $('m-nombre'); mn.disabled = true; mn.value = '';
            $('m-grp-tipologia').style.display = 'none'; $('m-resumen').style.display = 'none';
        }
        function selTipo(val) {
            _mE.tipo = val; _mE.subtipo = ''; _mE.nombre = ''; resetTipologias();
            const sel = $('m-sel-subtipo'); sel.innerHTML = '<option value="">Seleccione...</option>';
            ((TAXONOMIA_M[_mE.eje] || {})[val] || []).forEach(s => { const o = document.createElement('option'); o.value = s; o.textContent = s; sel.appendChild(o); });
            sel.disabled = false; $('m-grp-subtipo').style.opacity = '1';
            $('m-grp-nombre').style.opacity = '.4'; $('m-nombre').disabled = true; $('m-nombre').value = '';
            $('m-grp-tipologia').style.display = 'none';
        }
        function selSubtipo(val) {
            _mE.subtipo = val; _mE.nombre = ''; resetTipologias();
            $('m-grp-nombre').style.opacity = '1'; $('m-nombre').disabled = false; $('m-nombre').value = '';
            $('m-grp-tipologia').style.display = 'none'; $('m-nombre-hint').textContent = '';
        }
        function validarNombreModal(input) {
            const val = input.value.trim(), hint = $('m-nombre-hint');
            if (val.split(/\s+/).length < 2) {
                hint.style.color = 'var(--danger)'; hint.textContent = val.length > 1 ? 'Agrega un complemento. Ej: Accidente de Trabajo' : '';
                $('m-grp-tipologia').style.display = 'none'; _mE.nombre = ''; return;
            }
            _mE.nombre = val;
            hint.style.color = 'var(--secondary-color)'; hint.textContent = 'ID: ' + idDe(val);
            $('m-grp-tipologia').style.display = ''; actualizarResumenM();
        }
        function resetTipologias() {
            _mE.tipologias = [];
            document.querySelectorAll('input[name="tipologia"]').forEach(cb => { cb.checked = false; cb.closest('.m-op-btn').classList.remove('sel-check'); });
        }
        function selTipologia() {
            const marcadas = Array.from(document.querySelectorAll('input[name="tipologia"]:checked'));
            document.querySelectorAll('input[name="tipologia"]').forEach(cb => cb.closest('.m-op-btn').classList.toggle('sel-check', cb.checked));
            _mE.tipologias = marcadas.map(cb => cb.value); actualizarResumenM();
        }
        function actualizarResumenM() {
            if (!_mE.nombre) return;
            const parts = [_mE.eje, _mE.tipo, _mE.subtipo, _mE.nombre].filter(Boolean);
            if (_mE.tipologias.length) parts.push('[' + _mE.tipologias.join(' / ') + ']');
            $('m-res-text').textContent = parts.join('  ');
            $('m-resumen').style.display = '';
        }

        // Información necesaria
        function addInfo(nombre, tipo) {
            nombre = nombre || ''; tipo = tipo || 'text';
            const lista = $('info-lista'); infoIdx++;
            const div = document.createElement('div'); div.className = 'info-row';
            div.innerHTML = '<input type="text" name="info_nombre[]" value="' + h(nombre) + '" placeholder="Campo obligatorio" required>' +
                '<select name="info_tipo[]"><option value="text"' + (tipo === 'text' ? ' selected' : '') + '>Texto</option><option value="number"' + (tipo === 'number' ? ' selected' : '') + '>Número</option><option value="date"' + (tipo === 'date' ? ' selected' : '') + '>Fecha</option><option value="textarea"' + (tipo === 'textarea' ? ' selected' : '') + '>Parrafo</option></select>' +
                '<button type="button" class="btn-rm" data-an-act="rm-info"></button>';
            lista.appendChild(div); updInfo();
            const acc = $('acc-info'); if (acc) acc.classList.add('open');
        }
        function updInfo() { $('badge-info').textContent = document.querySelectorAll('#info-lista .info-row').length; }

        function addCampo(nombre, tipo, req) {
            nombre = nombre || ''; tipo = tipo || 'text';
            const lista = $('campos-lista'), idx = campoIdx++;
            const div = document.createElement('div'); div.className = 'campo-row';
            const opt = (v, t) => '<option value="' + v + '"' + (tipo === v ? ' selected' : '') + '>' + t + '</option>';
            div.innerHTML = '<input type="text" name="campo_nombre[]" value="' + h(nombre) + '" placeholder="Nombre" required>' +
                '<select name="campo_tipo[]">' + opt('text', 'Texto') + opt('number', 'Número') + opt('date', 'Fecha') + opt('textarea', 'Parrafo') + opt('select', 'Lista') + '</select>' +
                '<label class="req-lbl"><input type="checkbox" name="campo_requerido[' + idx + ']" value="1"' + (req ? ' checked' : '') + '><span>Si</span></label>' +
                '<button type="button" class="btn-rm" data-an-act="rm-campo"></button>';
            lista.appendChild(div);
            updCampos();
            const acc = $('acc-campos'); if (acc) acc.classList.add('open');
        }
        function updCampos() { $('badge-campos').textContent = document.querySelectorAll('#campos-lista .campo-row').length; }

        // Texto resumen de cada campo desplegable de Permisos
        function resumenesPermisos() {
            const lista = name => Array.from(document.querySelectorAll('input[name="' + name + '"]:checked')).map(c => c.value);
            const texto = (v, vacio) => !v.length ? vacio : (v.length <= 3 ? v.join(', ') : v.slice(0, 3).join(', ') + ' +' + (v.length - 3));
            [['rep', 'actores_reportantes[]'], ['res', 'actores_respondentes[]'], ['etiq', 'actores_etiquetables[]']].forEach(([k, n]) => {
                const e = $('sum-' + k); if (e) e.textContent = texto(lista(n), 'Ninguno');
                const b = $('badge-' + k); if (b) b.textContent = lista(n).length;
            });
            const nt = [];
            if ($('f-notif-admin') && $('f-notif-admin').checked) nt.push('Administrador');
            if ($('f-notif-torre') && $('f-notif-torre').checked) nt.push('Torre de Control');
            const sn = $('sum-notif'); if (sn) sn.textContent = nt.length ? nt.join(', ') : 'Ninguna';
            const sa = $('sum-activo'); if (sa) sa.textContent = ($('f-activo') && $('f-activo').checked) ? 'Activo' : 'Inactivo';
        }
        function cntBadge(name, id) {
            const el = $(id);
            if (el) el.textContent = document.querySelectorAll('input[name="' + name + '"]:checked').length;
            resumenesPermisos();
        }
        function selAll(name, check, badge) {
            document.querySelectorAll('input[name="' + name + '"]').forEach(cb => { cb.checked = check; });
            cntBadge(name, badge);
        }
        function contarLineas(ta, badge) { $(badge).textContent = ta.value.split('\n').filter(l => l.trim()).length; }

        function guardar() {
            // form.submit() del original no valida ni dispara «submit»; se emite el evento para que lo procese el enrutador
            const f = $('form-param');
            f.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
        }

        // ── Delegación de eventos (sustituye a los onclick/onchange/oninput inline) ────────────────────────────────
        function onClick(e) {
            const t = e.target;
            if (t === modalOverlay) { cerrarModal(); return; }   // cerrar al clic fuera
            const el = t.closest && t.closest('[data-an-act]');
            if (!el || !raiz.contains(el)) return;
            const d = el.dataset;
            switch (d.anAct) {
                case 'toggle-detail': toggleDetail(d.row); break;
                case 'abrir': abrirModal(d.key); break;
                case 'cerrar': cerrarModal(); break;
                case 'irpaso': irPaso(d.n); break;
                case 'nav': navPaso(parseInt(d.dir, 10)); break;
                case 'guardar': guardar(); break;
                case 'sel-eje': selEje(el, d.eje); break;
                case 'sel-all': selAll(d.name, !!d.check, d.badge); break;
                case 'cg-todos': cgTodos(d.g, !!d.val); break;
                case 'add-info': addInfo(d.nombre || ''); break;
                case 'add-campo': addCampo(); break;
                case 'rm-info': el.closest('.info-row').remove(); updInfo(); break;
                case 'rm-campo': el.closest('.campo-row').remove(); updCampos(); break;
                case 'desel-actor': deselActor(d.name, d.val, d.tipo); break;
            }
        }
        function onChange(e) {
            const t = e.target;
            if (!t || !raiz.contains(t)) return;
            if (t.name && t.name.startsWith('cg[')) cgActualizar();
            if (t.id === 'f-terr' || t.id === 'f-vuelo' || t.id === 'f-tiemp') cgActualizar();
            if (t.name === 'tipo_operacion[]') t.closest('.m-op-btn').classList.toggle('sel-check', t.checked);
            if (t.name === 'tipologia') selTipologia();
            if (t.id === 'm-sel-tipo') selTipo(t.value);
            if (t.id === 'm-sel-subtipo') selSubtipo(t.value);
            if (t.dataset && t.dataset.badge && t.type === 'checkbox') cntBadge(t.name, t.dataset.badge);
            if (t.closest && t.closest('.perm-dd')) resumenesPermisos();
        }
        function onInput(e) {
            const t = e.target;
            if (!t || !raiz.contains(t)) return;
            if (t.id === 'm-nombre') validarNombreModal(t);
            else if (t.id === 'f-causales') contarLineas(t, 'badge-caus');
            else if (t.classList && t.classList.contains('actor-search')) filtrarActores(t, t.dataset.k);
        }
        document.addEventListener('click', onClick);
        document.addEventListener('change', onChange);
        document.addEventListener('input', onInput);
        an_off = () => {
            document.removeEventListener('click', onClick);
            document.removeEventListener('change', onChange);
            document.removeEventListener('input', onInput);
        };
        cgActualizar();
        // Para pruebas / depuración
        window.NA_AN = { abrirModal, cerrarModal, irPaso, addCampo, addInfo, estado: () => ({ _mE, _paso }) };
    }

    NA.pages['admin_novedades'] = {
        title: 'Parametrización de Novedades',
        css: ['dashboard.css', 'admin_novedades.css'],
        render(ctx) {
            verificar_parametrizacion('novedades');
            const tipos_op = tipos_operacion_todos().slice().sort((a, b) => (parseInt(b.estado, 10) || 0) - (parseInt(a.estado, 10) || 0));   // activos primero
            const TIPOLOGIAS = an_tipologias();
            const novedades_custom = leer_novedades_custom();
            const flash = flash_tomar('novedades');
            return flash_mostrar(flash) +
                '<div class="card">' + parametrizacion_tabs('novedades') +
                '<div class="an-x1"><h2 class="an-x2">Tipos de Novedad Personalizados</h2>' +
                '<button class="btn btn--primary btn--sm" type="button" data-an-act="abrir" data-key="">+ Crear Tipo de Novedad</button></div>' +
                render_listado(novedades_custom) + '</div>' +
                render_modal(TIPOLOGIAS, tipos_op, NA_SEED.taxonomia);
        },
        mount: an_mount,
        post: an_post,
    };
})();
