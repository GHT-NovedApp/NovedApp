/* js/pages/nueva_novedad.js — Portación de pages/nueva_novedad.php (+ el <script> inline y los modales de grupo).
 * Contrato: NA.pages['nueva_novedad'] = { title, css, render(ctx), mount(raiz, ctx), post(ctx, datos) }.
 * Los atributos onclick/onchange del PHP se sustituyen por listeners en mount() (los <script> de innerHTML no se ejecutan). */
'use strict';
(function () {
    const ACTORES_TERRESTRE = ['OTT', 'OTT_TERCEROS'];
    let _limpiarCombos = [];   // retira los listeners de window de las listas con búsqueda al montar de nuevo
    let _tickFecha = null;   // intervalo del reloj; se limpia en cada mount
    let _catalogoPintado = null;   // catálogo armado en render(); mount() lo reutiliza en vez de construirlo otra vez

    function guardas() { verificar_sesion(); exigir_capacidad('crear_novedades'); }
    // Del grupo terrestre solo son obligatorios empresa, placa y conductor; el resto es opcional (aunque esté habilitado).
    const TERRESTRE_OBLIGATORIOS = ['ott', 'placa', 'conductor'];

    /** Catálogo que PHP volcaba a JS (solo tipos activos que el actor puede reportar; admin/torre: todos). */
    function catalogo_para_sesion() {
        const mi_actor = SESSION.tipo_actor, js = {};
        const cat = storage_catalogo_completo();
        // Los usuarios se leen UNA sola vez (cada lectura copia toda la colección); antes se releían 2 veces por tipo de novedad.
        // Mismo resultado que enrutamiento_obtener_respondentes_usuarios(): usuarios activos, en el mismo orden, cuyo actor está en la lista.
        const activos = [];
        const todos = usuarios_todos();
        Object.keys(todos).forEach(uname => {
            const u = todos[uname];
            if (u.activo) activos.push({ usuario: uname, nombre: u.nombre, perfil: u.perfil, tipo_actor: u.tipo_actor, organizacion: u.organizacion, sedes: Array.isArray(u.sedes) ? u.sedes : [] });
        });
        const usuarios_de = actores => activos.filter(x => actores.includes(x.tipo_actor)).map(x => Object.assign({}, x));
        Object.keys(cat).forEach(titulo => {
            const n = cat[titulo];
            if (!(n.activo ?? true)) return;
            if (!puede_reportar_cualquiera() && !(n.actores_reportantes || []).includes(mi_actor)) return;
            const ar = n.actores_respondentes || [];
            js[titulo] = {
                tipologia: n.tipologia || '',
                tipologias: novedad_tipologias(n),
                descripcion: n.descripcion || '',
                datos_minimos: n.datos_minimos || '',
                involucra_terrestre: n.involucra_terrestre || false,
                involucra_vuelo: n.involucra_vuelo || false,
                involucra_tiempos: n.involucra_tiempos || false,
                requiere_adjunto: n.requiere_adjunto || false,
                adjuntar_texto: n.adjuntar_texto || '',
                causales: n.causales || [],
                requiere_respuesta: n.requiere_respuesta || false,
                actores_respondentes: ar,
                usuarios_respondentes: usuarios_de(ar),
                actores_etiquetables: n.actores_etiquetables || [],
                usuarios_etiquetables: usuarios_de(n.actores_etiquetables || []),
                campos_grupo: n.campos_grupo || {},
                campos_custom: n.campos || [],
                info_necesaria: n.info_necesaria || [],
            };
        });
        return js;
    }

    function usuarios_activos_lista() {
        const out = [];
        Object.entries(usuarios_todos()).forEach(([un, uu]) => {
            if (!empty_(uu.activo)) out.push({ usuario: un, nombre: uu.nombre, tipo_actor: uu.tipo_actor, organizacion: uu.organizacion });
        });
        return out;
    }

    function parse_json(s, def) { try { const v = JSON.parse(s); return v === null ? def : v; } catch (e) { return def; } }

    // ══ RENDER ═══════════════════════════════════════════════════════════════════════════════════════════════════════
    function render(ctx) {
        guardas();
        const tipos_op_activos = tipos_operacion_activos();
        const mi_actor = SESSION.tipo_actor;
        const novedades_js = _catalogoPintado = catalogo_para_sesion();
        const error_info = ctx.extra && ctx.extra.error_info;
        let o = '';
        if (error_info) o += '<div class="alert alert--warning nn-x1">' + h(error_info) + '</div>';
        if (!Object.keys(novedades_js).length) {
            return o + '<div class="card">\n  <div class="alert alert--warning">No hay tipos de novedad disponibles para tu actor (' + h(mi_actor) + '). Contacta al administrador.</div>\n</div>';
        }
        const ops = tipos_op_activos.map((t, i) =>
            '<label id="op-' + h(t.clave) + '" title="' + h(t.descripcion || t.nombre) + '"><input type="radio" name="tipo_operacion" value="' + h(t.clave) +
            '" data-nombre="' + h(t.nombre) + '"' + (i === 0 ? ' required' : '') + '> ' + h(t.nombre) + '</label>').join('\n');
        const tips = tipologias_activas().map(t => '<option value="' + h(t.codigo) + '">' + h(t.codigo + ' — ' + t.nombre) + '</option>').join('\n');
        o += `
<div class="nn-wrap">
<form id="form-novedad" method="post" enctype="multipart/form-data">

  <!-- META ROW: actor + fecha (flotante, sin cajas) -->
  <div class="nn-meta-row">
    <div class="nn-meta-actor">
      <span class="nn-x2">Actor</span>
      <strong>${h(SESSION.tipo_actor)}</strong>
      <span>${h(SESSION.organizacion)}</span>
      ${(() => { const yo = usuarios_obtener(SESSION.usuario) || {}; const p = [yo.sigla ? 'Sigla ' + yo.sigla : ''].filter(Boolean); return p.length ? '<span class="nn-x2" title="Tomado de tu cuenta">' + h(p.join(' · ')) + '</span>' : ''; })()}
      ${(() => {
          const sd = sedes_permitidas(usuarios_obtener(SESSION.usuario));
          if (!sd.length) return '';
          if (sd.length === 1) return '<span class="nn-sede"><span class="nn-x2">Sede</span> <strong>' + h(sd[0].nombre) + '</strong><input type="hidden" name="sede" value="' + h(sd[0].codigo) + '"></span>';
          return '<span class="nn-sede"><label class="nn-x2" for="sede">Sede <span class="req">*</span></label> <select name="sede" id="sede" required><option value="">Elige la sede…</option>' +
              sd.map(x => '<option value="' + h(x.codigo) + '">' + h(x.nombre) + ' (' + h(x.codigo) + ')</option>').join('') + '</select></span>';
      })()}
    </div>
    <span class="nn-meta-fecha" id="nn-fecha-live"></span>
  </div>

  <!-- HEADER BAR: título + a la derecha Despacho y EXP ID, que solo aparecen si el tipo de novedad los pide -->
  <div class="nn-header-bar">
    <h2>Registrar Novedad</h2>
    <div class="nn-header-der">
      <div class="nn-header-field hidden" id="despacho-campo">
        <label for="fecha_despacho">Despacho</label>
        <input class="nn-x4" type="date" name="fecha_despacho" id="fecha_despacho" disabled>
        <input class="nn-x5" type="text" name="hora_despacho" id="hora_despacho" disabled inputmode="numeric" maxlength="5" autocomplete="off" placeholder="HH:MM"
               pattern="([01][0-9]|2[0-3]):[0-5][0-9]" title="Hora en formato de 24 horas, por ejemplo 14:30" aria-label="Hora de despacho (24 horas)"
               oninput="var d=this.value.replace(/[^0-9]/g,'').slice(0,4);this.value=d.length>2?d.slice(0,2)+':'+d.slice(2):d">
      </div>
      <div class="hb-sep hidden" id="hb-sep-der"></div>
      <div class="nn-header-field hidden" id="exp-id-campo">
        <label for="exp_id">EXP ID</label>
        <input class="nn-x3" type="text" name="exp_id" id="exp_id" placeholder="EXP-00000" disabled>
      </div>
    </div>
  </div>

  <!-- CLASIFICACION -->
  <div class="nn-card nn-clasificacion">
    <div class="nn-card-head"><span class="nn-card-head-title">Clasificación</span></div>
    <div class="nn-card-body">
      <div class="cascade-grid">
        <div class="form-group">
          <label class="form-label">Tipo de Operación <span class="req">*</span></label>
          <div class="seg-ctrl" id="op-grid">
            ${ops}
          </div>
        </div>
        <div class="form-group" id="grupo-tipologia">
          <label class="form-label">Tipología <span class="req">*</span>
            <span id="hint-tipologia" class="hint nn-x6">— Selecciona operación primero</span>
          </label>
          <select id="tipologia" name="tipologia" class="form-control" required>
            <option value="">Seleccione...</option>
            ${tips}
          </select>
        </div>
        <div class="form-group" id="grupo-tipo-novedad">
          <label class="form-label" for="tipo_novedad_buscar">Tipo de Novedad <span class="req">*</span>
            <span id="hint-tipo-novedad" class="hint nn-x6">— Selecciona tipología primero</span>
          </label>
          <div class="cb" id="cb-tipo">
            <input type="text" id="tipo_novedad_buscar" class="form-control cb__input" role="combobox" aria-expanded="false" aria-controls="tipo_novedad_lista" aria-autocomplete="list" autocomplete="off" spellcheck="false" placeholder="Escribe para buscar..." required disabled>
            <ul id="tipo_novedad_lista" class="cb__lista" role="listbox" aria-label="Tipos de novedad" hidden></ul>
            <select id="tipo_novedad" name="tipo_novedad" class="cb__select" tabindex="-1" aria-hidden="true">
              <option value="">Seleccione...</option>
            </select>
          </div>
        </div>
      </div>
      <!-- Ayuda: descripcion de la novedad -->
      <div id="novedad-descripcion-box" style="display:none;margin-top:.55rem">
        <div class="ayuda-lbl">Cuando aplica esta novedad</div>
        <div id="novedad-descripcion-text"></div>
      </div>
    </div>
  </div>

  <!-- FILA 2: Causa (solo si el tipo la tiene) | Descripción -->
  <div class="nn-fila nn-fila--causa">
    <div id="select-causal-container" class="hidden nn-card nn-x8">
      <div class="nn-card-body">
        <label class="nn-x11" for="causal">Causa</label>
        <select class="nn-x12" id="causal" name="causal">
          <option value="">Seleccione una causa...</option>
        </select>
      </div>
    </div>
    <div class="nn-card nn-x8">
      <div class="nn-card-head"><span class="nn-card-head-title">Descripción de la Novedad</span></div>
      <div class="nn-card-body nn-x9">
        <textarea id="descripcion" name="descripcion" class="form-control nn-x10" required
                  placeholder="Describa detalladamente la novedad..."
                  onfocus="this.style.borderColor='var(--secondary-color)'"
                  onblur="this.style.borderColor='#dde3d9'"></textarea>
      </div>
    </div>
  </div>

  <!-- FILA 3: Dirigido a (compacto) | Información Adicional -->
  <div class="nn-fila nn-fila--dest">
  <div id="respondentes-container" class="hidden">
    <div class="nn-card nn-x1">
      <div class="nn-card-head">
        <span class="nn-card-head-title">Dirigido a</span>
        <span class="nn-x19">Actores para <strong id="resp-op-label"></strong></span>
      </div>
      <div class="nn-card-body">
        <div class="nn-x20">
          <div>
            <span class="dest-label">Tipo de Actor <span class="req">*</span></span>
            <select id="sel-actor-resp" class="dest-sel">
              <option value="">Seleccione un tipo de actor...</option>
            </select>
          </div>
          <div>
            <span class="dest-label">Actor <span class="req">*</span></span>
            <div class="cb" id="cb-usuario-resp">
              <input type="text" id="usuario_resp_buscar" class="dest-sel cb__input" role="combobox" aria-expanded="false" aria-controls="usuario_resp_lista" aria-autocomplete="list" aria-label="Actor: escribe para buscar" autocomplete="off" spellcheck="false" placeholder="Seleccione primero un tipo de actor..." disabled>
              <ul id="usuario_resp_lista" class="cb__lista" role="listbox" aria-label="Empresas y sedes" hidden></ul>
              <select id="sel-usuario-resp" class="cb__select" tabindex="-1" aria-hidden="true" disabled>
                <option value="">Seleccione primero un tipo de actor...</option>
              </select>
            </div>
            <input type="hidden" name="destinatario_principal" id="destinatario-principal" value="">
            <input type="hidden" name="destino_json" id="destino-json" value="">
          </div>
          <button type="button" class="dest-add-btn" id="btn-agregar-mas" style="height:34px" hidden>
            + Etiquetar otro actor
          </button>
        </div>
        <small class="nn-ayuda" id="hint-principal" hidden></small>
        <div id="destinatarios-seleccionados" style="display:none;margin-top:.5rem">
          <span class="dest-label">Notificar a:</span>
          <div id="destinatarios-lista" class="dest-tags"></div>
        </div>
        <div id="panel-agregar-mas" class="dest-add-panel">
          <div class="nn-x21">
            <div>
              <span class="dest-label">Actor extra</span>
              <select id="sel-actor-extra" class="dest-sel">
                <option value="">Actor...</option>
              </select>
            </div>
            <div>
              <span class="dest-label">Usuario</span>
              <select id="sel-usuario-extra" class="dest-sel" disabled>
                <option value="">Usuario...</option>
              </select>
            </div>
            <div>
              <span class="dest-label">Correo externo</span>
              <input type="email" id="input-correo-externo" class="dest-sel" placeholder="correo@...">
            </div>
            <div class="nn-x22">
              <button type="button" class="btn-guardar nn-x23" id="btn-add-usuario-extra">+ Usuario</button>
              <button type="button" class="btn-cancelar nn-x24" id="btn-add-externo">+ Correo</button>
            </div>
          </div>
        </div>
        <input type="hidden" name="destinatarios_json" id="destinatarios-json" value="[]">
      </div>
    </div>
  </div>

    <!-- Información Adicional -->
    <div class="nn-card nn-x8">
      <div class="nn-card-head"><span class="nn-card-head-title">Información Adicional</span></div>
      <div class="nn-card-body nn-x13">
        <p class="nn-x14"><strong>Información adicional</strong> · se activa según el tipo de novedad y a quién va dirigida</p>
        <p class="nn-nota" id="nota-terrestre" hidden></p>
        <button type="button" id="btn-terrestre" class="info-pill nn-x15" disabled data-grupo="terrestre">
          <span class="nn-x16">&#128666;</span>
          <span class="nn-x17">Terrestre</span>
          <span class="pill-check" id="badge-terrestre">&#10003;</span>
        </button>
        <button type="button" id="btn-aereo" class="info-pill nn-x15" disabled data-grupo="aereo">
          <span class="nn-x16">&#9992;</span>
          <span class="nn-x17">Aereo</span>
          <span class="pill-check" id="badge-aereo">&#10003;</span>
        </button>
        <button type="button" id="btn-tiempos" class="info-pill nn-x15" disabled data-grupo="tiempos">
          <span class="nn-x16">&#9200;</span>
          <span class="nn-x17">Tiempos</span>
          <span class="pill-check" id="badge-tiempos">&#10003;</span>
        </button>
        <div id="info-extra-box" class="hidden nn-info-extra">
          <span class="nn-sub">Información necesaria</span>
          <div class="nn-x18" id="info-extra-body"></div>
        </div>
      </div>
    </div>
  </div>

  <!-- Campos ocultos grupos -->
  <input type="hidden" name="datos_terrestre" id="datos-terrestre-json" value="">
  <input type="hidden" name="datos_aereo"     id="datos-aereo-json"     value="">
  <input type="hidden" name="datos_tiempos"   id="datos-tiempos-json"   value="">

  <!-- OPCIONES + ACCIONES -->
  <div class="nn-card">
    <div class="nn-card-body">
      <div class="nn-x25">
        <div class="toggle-inline-row">
          <label class="toggle-inline"><input type="checkbox" id="toggle-adjunto"><span class="ti-sw"></span>Adjuntar evidencia</label>
          <label class="toggle-inline"><input type="checkbox" id="toggle-correo"><span class="ti-sw"></span>Enviar copia por correo</label>
        </div>
        <p class="nn-ayuda nn-adjunto-guia" id="adjunto-guia" hidden></p>
        <div class="nn-actions nn-x26">
          <a href="#" class="btn-cancelar" id="btn-cancelar-nn">Cancelar</a>
          <button type="submit" class="btn-guardar">Guardar Novedad</button>
        </div>
      </div>
      <div id="adjunto-container" class="hidden nn-x27">
        <input type="file" name="adjunto" class="form-control nn-x28" accept="image/*,.pdf,.xlsx,.docx" multiple>
      </div>
      <div id="correo-container" class="hidden nn-x27">
        <input type="text" name="correo_copia" class="form-control nn-x29" placeholder="email@ejemplo.com; otro@ejemplo.com">
      </div>
    </div>
  </div>

</form>

</div>

<!-- ══ MODAL TERRESTRE ══════════════════════════ -->
<div class="modal-overlay" id="modal-terrestre">
<div class="modal-box nn-x32" role="dialog" aria-modal="true" aria-labelledby="modal-terrestre-titulo">
  <div class="modal-header"><h3 id="modal-terrestre-titulo">&#128666; Datos Terrestres</h3><button type="button" class="modal-close" data-cerrar="terrestre" aria-label="Cerrar">×</button></div>
  <div class="modal-body">
    <div class="campo-inline nn-conductor" id="sel-conductor-wrap" hidden>
      <label for="sel-conductor">Conductor de <strong id="sel-conductor-ott"></strong></label>
      <select id="sel-conductor" class="form-control"></select>
      <small class="nn-ayuda">Elige uno de los conductores registrados de esta transportadora y se completan nombre y cédula; puedes corregirlos abajo.</small>
    </div>
    <div class="nn-x33">
      <div class="campo-inline"><label>OTT / Transportador</label><input type="text" id="g_ott" name="ott" class="form-control" placeholder="Empresa"></div>
      <div class="campo-inline"><label>Placa</label><input type="text" id="g_placa" name="placa" class="form-control" placeholder="ABC-123"></div>
      <div class="campo-inline"><label>Conductor</label><input type="text" id="g_conductor" name="conductor" class="form-control"></div>
      <div class="campo-inline"><label>Auxiliar</label><input type="text" id="g_auxiliar" name="auxiliar" class="form-control"></div>
      <div class="campo-inline"><label>Cedula</label><input type="text" id="g_cedula" name="cedula" class="form-control"></div>
      <div class="campo-inline"><label>OTA</label><input type="text" id="g_ota" name="ota" class="form-control"></div>
      <div class="campo-inline"><label>UC</label><input type="text" id="g_uc" name="uc" class="form-control"></div>
    </div>
    <div class="campo-inline nn-x34">
      <label>EAI</label>
      <div id="eai-list"><div class="nn-x35"><input type="text" name="eai[]" class="form-control" placeholder="Nombre o código EAI"></div></div>
      <button type="button" class="btn btn--outline btn--sm nn-x36" id="btn-agregar-eai">+ Agregar EAI</button>
    </div>
  </div>
  <div class="modal-footer">
    <button type="button" class="btn btn--outline" data-cerrar="terrestre">Cancelar</button>
    <button type="button" class="btn btn--primary" data-guardar="terrestre">Guardar</button>
  </div>
</div></div>

<!-- ══ MODAL AEREO ══════════════════════════════ -->
<div class="modal-overlay" id="modal-aereo">
<div class="modal-box nn-x32" role="dialog" aria-modal="true" aria-labelledby="modal-aereo-titulo">
  <div class="modal-header"><h3 id="modal-aereo-titulo">&#9992; Datos Aereos</h3><button type="button" class="modal-close" data-cerrar="aereo" aria-label="Cerrar">×</button></div>
  <div class="modal-body">
    <div class="nn-x37">
      <div class="campo-inline"><label>MAWB</label><input type="text" id="g_mawb" name="mawb" class="form-control" placeholder="083-12345678"></div>
      <div class="campo-inline"><label>HAWB</label><input type="text" id="g_hawb" name="hawb" class="form-control"></div>
      <div class="campo-inline"><label>Número de Vuelo</label><input type="text" id="g_num_vuelo" name="num_vuelo" class="form-control" placeholder="QT4208"></div>
      <div class="campo-inline"><label>OTA</label><input type="text" id="g_ota_aereo" name="ota_aereo" class="form-control" placeholder="AV-BOG"></div>
    </div>
    <div class="nn-x38">
      <div class="nn-x39">
        <div class="nn-x40">Reservado</div>
        <div class="nn-x41">
          <div class="campo-inline"><label>Piezas</label><input type="number" id="g_piezas_res" name="piezas_reservadas" class="form-control" min="0"></div>
          <div class="campo-inline"><label>Cajas</label><input type="number" id="g_cajas_res" name="cajas_reservadas" class="form-control" step="0.01" min="0"></div>
        </div>
      </div>
      <div class="nn-x39">
        <div class="nn-x40">Recibido</div>
        <div class="nn-x41">
          <div class="campo-inline"><label>Piezas</label><input type="number" id="g_piezas_rec" name="piezas_recibidas" class="form-control" min="0"></div>
          <div class="campo-inline"><label>Cajas</label><input type="number" id="g_cajas_rec" name="cajas_recibidas" class="form-control" step="0.01" min="0"></div>
        </div>
      </div>
    </div>
  </div>
  <div class="modal-footer">
    <button type="button" class="btn btn--outline" data-cerrar="aereo">Cancelar</button>
    <button type="button" class="btn btn--primary" data-guardar="aereo">Guardar</button>
  </div>
</div></div>

<!-- ══ MODAL TIEMPOS ════════════════════════════ -->
<div class="modal-overlay" id="modal-tiempos">
<div class="modal-box nn-x42" role="dialog" aria-modal="true" aria-labelledby="modal-tiempos-titulo">
  <div class="modal-header"><h3 id="modal-tiempos-titulo">&#9200; Tiempos Logísticos</h3><button type="button" class="modal-close" data-cerrar="tiempos" aria-label="Cerrar">×</button></div>
  <div class="modal-body">
    <div class="nn-x43">
      <div>
        <div class="nn-x44">Tiempos del Proceso</div>
        <div class="nn-x45">
          <div class="campo-inline"><label>Hora Reporte</label><input type="text" id="g_hora_reporte" name="hora_reporte" class="form-control" inputmode="numeric" maxlength="5" autocomplete="off" placeholder="HH:MM" pattern="([01][0-9]|2[0-3]):[0-5][0-9]" title="Hora en formato de 24 horas, por ejemplo 14:30" oninput="var d=this.value.replace(/[^0-9]/g,'').slice(0,4);this.value=d.length>2?d.slice(0,2)+':'+d.slice(2):d"></div>
          <div class="campo-inline"><label>Hora Est. Arribo</label><input type="text" id="g_hora_est_arribo" name="hora_est_arribo" class="form-control" inputmode="numeric" maxlength="5" autocomplete="off" placeholder="HH:MM" pattern="([01][0-9]|2[0-3]):[0-5][0-9]" title="Hora en formato de 24 horas, por ejemplo 14:30" oninput="var d=this.value.replace(/[^0-9]/g,'').slice(0,4);this.value=d.length>2?d.slice(0,2)+':'+d.slice(2):d"></div>
          <div class="campo-inline"><label>Arribo</label><input type="text" id="g_arribo" name="arribo" class="form-control" inputmode="numeric" maxlength="5" autocomplete="off" placeholder="HH:MM" pattern="([01][0-9]|2[0-3]):[0-5][0-9]" title="Hora en formato de 24 horas, por ejemplo 14:30" oninput="var d=this.value.replace(/[^0-9]/g,'').slice(0,4);this.value=d.length>2?d.slice(0,2)+':'+d.slice(2):d"></div>
          <div class="campo-inline"><label>Llegada</label><input type="text" id="g_llegada" name="llegada" class="form-control" inputmode="numeric" maxlength="5" autocomplete="off" placeholder="HH:MM" pattern="([01][0-9]|2[0-3]):[0-5][0-9]" title="Hora en formato de 24 horas, por ejemplo 14:30" oninput="var d=this.value.replace(/[^0-9]/g,'').slice(0,4);this.value=d.length>2?d.slice(0,2)+':'+d.slice(2):d"></div>
          <div class="campo-inline"><label>Inicio Cargue</label><input type="text" id="g_inicio_cargue" name="inicio_cargue" class="form-control" inputmode="numeric" maxlength="5" autocomplete="off" placeholder="HH:MM" pattern="([01][0-9]|2[0-3]):[0-5][0-9]" title="Hora en formato de 24 horas, por ejemplo 14:30" oninput="var d=this.value.replace(/[^0-9]/g,'').slice(0,4);this.value=d.length>2?d.slice(0,2)+':'+d.slice(2):d"></div>
          <div class="campo-inline"><label>Fin Cargue</label><input type="text" id="g_fin_cargue" name="fin_cargue" class="form-control" inputmode="numeric" maxlength="5" autocomplete="off" placeholder="HH:MM" pattern="([01][0-9]|2[0-3]):[0-5][0-9]" title="Hora en formato de 24 horas, por ejemplo 14:30" oninput="var d=this.value.replace(/[^0-9]/g,'').slice(0,4);this.value=d.length>2?d.slice(0,2)+':'+d.slice(2):d"></div>
          <div class="campo-inline"><label>Salida</label><input type="text" id="g_salida" name="salida" class="form-control" inputmode="numeric" maxlength="5" autocomplete="off" placeholder="HH:MM" pattern="([01][0-9]|2[0-3]):[0-5][0-9]" title="Hora en formato de 24 horas, por ejemplo 14:30" oninput="var d=this.value.replace(/[^0-9]/g,'').slice(0,4);this.value=d.length>2?d.slice(0,2)+':'+d.slice(2):d"></div>
        </div>
      </div>
      <div>
        <div class="nn-x44">Metricas de Cargue</div>
        <div class="nn-x45">
          <div class="campo-inline"><label>Total Cajas</label><input type="number" id="g_total_cajas" name="total_cajas" class="form-control" min="0"></div>
          <div class="campo-inline"><label>Cajas Cargadas</label><input type="number" id="g_cajas_cargadas" name="cajas_cargadas" class="form-control" min="0"></div>
          <div class="campo-inline"><label>Espera Porteria (min)</label><input type="number" id="g_espera_porteria" name="espera_porteria" class="form-control" min="0"></div>
          <div class="campo-inline"><label>Tiempo Espera (min)</label><input type="number" id="g_tiempo_espera" name="tiempo_espera" class="form-control" min="0"></div>
          <div class="campo-inline"><label>% Cargue</label><input type="number" id="g_pct_cargue" name="pct_cargue" class="form-control" min="0" max="100"></div>
          <div class="campo-inline"><label>TPCC (seg/caja)</label><input type="number" id="g_tpcc" name="tpcc" class="form-control" min="0" step="0.01"></div>
        </div>
      </div>
    </div>
  </div>
  <div class="modal-footer">
    <button type="button" class="btn btn--outline" data-cerrar="tiempos">Cancelar</button>
    <button type="button" class="btn btn--primary" data-guardar="tiempos">Guardar</button>
  </div>
</div></div>
`;
        return o;
    }

    // ══ MOUNT: todo el JS del <script> inline del PHP ════════════════════════════════════════════════════════════════
    function mount(raiz) {
        const form = raiz.querySelector('#form-novedad');
        if (!form) return;   // sin tipos disponibles
        const $ = id => raiz.querySelector('#' + id);
        const CATALOGO = _catalogoPintado || catalogo_para_sesion();
        _catalogoPintado = null;
        const TIPO_ACTOR_USUARIO = SESSION.tipo_actor;
        const USUARIOS_ACTIVOS = usuarios_activos_lista();
        const ACTORES_POR_OPERACION = NA_SEED.actores_por_operacion || {};
        let _destinatarios = [];
        let _infoGrupo = [];   // [{nombre,grupo,campo}] a validar contra los modales

        // Reloj de la barra meta
        if (_tickFecha) { clearInterval(_tickFecha); _tickFecha = null; }
        const elF = $('nn-fecha-live');
        if (elF) {
            const tick = () => {
                if (!elF.isConnected) { clearInterval(_tickFecha); _tickFecha = null; return; }
                const n = new Date(), p = x => String(x).padStart(2, '0');
                elF.textContent = p(n.getDate()) + '/' + p(n.getMonth() + 1) + '/' + n.getFullYear() + '  ' + p(n.getHours()) + ':' + p(n.getMinutes());
            };
            tick(); _tickFecha = setInterval(tick, 30000);
        }

        function habilitarSelect(id, hintId, msg) { const e = $(id), hh = $(hintId); if (!e) return; e.disabled = false; e.style.opacity = '1'; e.style.cursor = 'pointer'; if (hh) hh.textContent = msg || ''; }
        function bloquearSelect(id, hintId, msg) { const e = $(id), hh = $(hintId); if (!e) return; e.disabled = true; e.style.opacity = '.45'; e.style.cursor = 'not-allowed'; if (hh) hh.textContent = msg || ''; }
        function activarPill(nombre, activar) {
            const btn = $('btn-' + nombre);
            if (!btn) return;
            btn.disabled = !activar;
            btn.classList.toggle('activo', activar);
            if (!activar) {
                btn.classList.remove('guardado');
                const badge = $('badge-' + nombre);
                if (badge) badge.style.display = 'none';
                const j = $('datos-' + nombre + '-json');
                if (j) j.value = '';
            }
        }
        // Muestra solo los campos parametrizados por grupo (sin configuracion = todos)
        function aplicarCamposGrupo(cfg) {
            ['terrestre', 'aereo', 'tiempos'].forEach(g => {
                const modal = $('modal-' + g); if (!modal) return;
                const sel = cfg[g];
                modal.querySelectorAll('input[name]').forEach(inp => {
                    const wrap = inp.closest('.campo-inline'); if (!wrap) return;
                    const visible = !sel || sel.indexOf(inp.name.replace('[]', '')) !== -1;
                    wrap.style.display = visible ? '' : 'none';
                    inp.disabled = !visible;
                });
            });
        }
        // Informacion necesaria: nombre del chip -> {grupo, campo} en los modales; EXP ID usa el campo del encabezado
        const INFO_MAP = { 'OTT': ['terrestre', 'ott'], 'Conductor': ['terrestre', 'conductor'], 'Auxiliar': ['terrestre', 'auxiliar'], 'Cedula': ['terrestre', 'cedula'],
            'Placa': ['terrestre', 'placa'], 'EAI': ['terrestre', 'eai'], 'UC': ['terrestre', 'uc'], 'OTA': ['terrestre', 'ota'],
            'MAWB': ['aereo', 'mawb'], 'HAWB': ['aereo', 'hawb'], 'Vuelo': ['aereo', 'num_vuelo'],
            'Piezas Reservadas': ['aereo', 'piezas_reservadas'], 'Cajas Reservadas': ['aereo', 'cajas_reservadas'] };
        /** Despacho y EXP ID solo existen en el formulario cuando el tipo de novedad los pide: visibles, habilitados y obligatorios
         *  (en Despacho, la fecha; la hora es opcional); si no, ocultos, vacíos y deshabilitados. */
        function mostrarEncabezado(id, si) {
            const w = $(id + '-campo'); if (!w) return;
            w.classList.toggle('hidden', !si);
            w.querySelectorAll('input').forEach(i => { i.disabled = !si; if (!si) i.value = ''; });
            const p = w.querySelector('input'); if (p) p.required = !!si;
            const sep = $('hb-sep-der'), d = $('despacho-campo'), e = $('exp-id-campo');
            if (sep && d && e) sep.classList.toggle('hidden', d.classList.contains('hidden') || e.classList.contains('hidden'));
        }
        const mostrarExpId = si => mostrarEncabezado('exp-id', si);
        const mostrarDespacho = si => mostrarEncabezado('despacho', si);
        function prepararInfoNecesaria(nov) {
            const body = $('info-extra-body'), box = $('info-extra-box');
            body.innerHTML = ''; _infoGrupo = [];
            (nov.info_necesaria || []).forEach(c => {
                const nombre = c.nombre, m = Object.prototype.hasOwnProperty.call(INFO_MAP, nombre) ? INFO_MAP[nombre] : null;
                if (nombre === 'EXP ID') { mostrarExpId(true); return; }
                if (nombre === 'Despacho') { mostrarDespacho(true); return; }
                if (m) {
                    const sel = (nov.campos_grupo || {})[m[0]];
                    if (!sel || sel.indexOf(m[1]) !== -1) _infoGrupo.push({ nombre: nombre, grupo: m[0], campo: m[1] });
                    return;
                }
                const wrap = document.createElement('div'); wrap.className = 'campo-inline';
                const lb = document.createElement('label'); lb.textContent = nombre + ' *';
                const inp = document.createElement(c.tipo === 'textarea' ? 'textarea' : 'input');
                if (c.tipo !== 'textarea') inp.type = c.tipo || 'text';
                inp.name = 'campo_custom_valor[]'; inp.required = true; inp.className = 'form-control';
                const hid = document.createElement('input'); hid.type = 'hidden'; hid.name = 'campo_custom_nombre[]'; hid.value = nombre;
                wrap.appendChild(lb); wrap.appendChild(hid); wrap.appendChild(inp); body.appendChild(wrap);
            });
            // Campos del formulario definidos en Parametrización: opcionales, salvo los marcados como obligatorios
            const ya = new Set((nov.info_necesaria || []).map(c => c.nombre));
            let hayObligatorios = (nov.info_necesaria || []).length > 0;
            (nov.campos_custom || []).forEach(c => {
                const nombre = String(c.nombre || '').trim(); if (!nombre || ya.has(nombre)) return;
                const wrap = document.createElement('div'); wrap.className = 'campo-inline';
                const lb = document.createElement('label'); lb.textContent = nombre + (c.requerido ? ' *' : '');
                const inp = document.createElement(c.tipo === 'textarea' ? 'textarea' : 'input');
                if (c.tipo !== 'textarea') inp.type = ['number', 'date'].includes(c.tipo) ? c.tipo : 'text';
                inp.name = 'campo_custom_valor[]'; inp.required = !!c.requerido; inp.className = 'form-control';
                if (c.requerido) hayObligatorios = true;
                const hid = document.createElement('input'); hid.type = 'hidden'; hid.name = 'campo_custom_nombre[]'; hid.value = nombre;
                wrap.appendChild(lb); wrap.appendChild(hid); wrap.appendChild(inp); body.appendChild(wrap);
            });
            const sub = box.querySelector('.nn-sub'); if (sub) sub.textContent = hayObligatorios ? 'Información de la novedad (* obligatorio)' : 'Información de la novedad (opcional)';
            box.classList.toggle('hidden', !body.children.length);
            // Qué adjuntar: indicación junto a «Adjuntar evidencia» (el adjunto sigue siendo voluntario salvo que el tipo lo exija)
            const guia = $('adjunto-guia');
            if (guia) {
                const txt = String(nov.adjuntar_texto || '').trim();
                guia.hidden = !txt; guia.textContent = txt ? 'Para este tipo se espera adjuntar: ' + txt.replace(/\.$/, '') + '.' : '';
            }
        }
        function resetGrupos() {
            const g0 = $('adjunto-guia'); if (g0) { g0.hidden = true; g0.textContent = ''; }
            aplicarCamposGrupo({});
            const ib = $('info-extra-body'); if (ib) { ib.innerHTML = ''; _infoGrupo = []; $('info-extra-box').classList.add('hidden'); }
            mostrarExpId(false); mostrarDespacho(false);
            ['terrestre', 'aereo', 'tiempos'].forEach(g => activarPill(g, false));
            const rc = $('respondentes-container'); if (rc) rc.classList.add('hidden');
            _destinatarios = []; actualizarUI_destinatarios();   // al cambiar de tipo no se arrastran destinatarios del anterior
            // Lo escrito en los modales de grupo no pasa de un tipo a otro
            raiz.querySelectorAll('#modal-terrestre input, #modal-aereo input').forEach(i => { i.value = ''; });
            ['datos-terrestre-json', 'datos-aereo-json'].forEach(id => { const x = $(id); if (x) x.value = ''; });
            const sc = $('select-causal-container'); if (sc) sc.classList.add('hidden');
            const nt = $('nota-terrestre'); if (nt) nt.hidden = true;
            const bt = $('btn-terrestre'); if (bt) bt.classList.remove('requerido');
        }
        function cargarCausales(causales) {
            const cont = $('select-causal-container'), s = $('causal');
            if (!cont || !s) return;
            if (causales.length > 0) {
                s.innerHTML = '<option value="">Seleccione una causa...</option>';
                causales.forEach(c => { const o = document.createElement('option'); o.value = c; o.textContent = c.replace(/_/g, ' '); s.appendChild(o); });
                cont.classList.remove('hidden');
            } else cont.classList.add('hidden');
        }
        function cargarRespondentes(actoresResp, usuarios, etiq, usuariosEtiq) {
            const respCont = $('respondentes-container');
            if (!actoresResp.length) { _destinatarios = []; actualizarUI_destinatarios(); if (respCont) respCont.classList.add('hidden'); return; }
            const op = raiz.querySelector('input[name="tipo_operacion"]:checked');
            const opv = op ? op.value : '';
            const opConocida = Object.keys(ACTORES_POR_OPERACION).some(k => ACTORES_POR_OPERACION[k].includes(opv));
            const filtrados = actoresResp.filter(a => { if (!opv || !opConocida) return true; return (ACTORES_POR_OPERACION[a] || []).includes(opv); });
            if (!filtrados.length) { _destinatarios = []; actualizarUI_destinatarios(); if (respCont) respCont.classList.add('hidden'); return; }
            // Etiquetar otro actor: actores "etiquetables" del tipo o, si no hay, todos los actores con usuarios activos
            const hayEtiq = !!(etiq && etiq.length);
            const usrEtiq = hayEtiq ? (usuariosEtiq || []) : USUARIOS_ACTIVOS;
            const listaEtiq = hayEtiq ? etiq : Array.from(new Set(USUARIOS_ACTIVOS.map(u => u.tipo_actor))).sort();
            [['sel-actor-resp', filtrados, usuarios], ['sel-actor-extra', listaEtiq, usrEtiq]].forEach(cfg => {
                const sel = $(cfg[0]); if (!sel) return;
                sel.innerHTML = '<option value="">Seleccione un tipo de actor...</option>';
                cfg[1].forEach(actor => {
                    const u2 = cfg[2].filter(u => u.tipo_actor === actor);
                    const o = document.createElement('option'); o.value = actor;
                    o.textContent = actor + (u2.length ? ' (' + u2.length + ')' : ' - sin usuarios');
                    o.dataset.usuarios = JSON.stringify(u2); sel.appendChild(o);
                });
            });
            const bAdd = $('btn-agregar-mas'); if (bAdd) bAdd.hidden = !listaEtiq.length;
            const su = $('sel-usuario-resp'); if (su) { su.innerHTML = '<option value="">Seleccione primero un tipo de actor...</option>'; su.disabled = true; }
            const se = $('sel-usuario-extra'); if (se) { se.innerHTML = '<option value="">Seleccione primero actor...</option>'; se.disabled = true; }
            const pm = $('panel-agregar-mas'); if (pm) pm.style.display = 'none';
            _destinatarios = []; actualizarUI_destinatarios();
            if (respCont) respCont.classList.remove('hidden');
            proponerPrincipal(filtrados);
        }
        // Respondente principal propuesto: el único actor del tipo o, si hay varios, lo que elegiste la última vez para ese tipo.
        // Es solo una propuesta: queda visible en «Notificar a» y se puede cambiar.
        function ultimoDest(titulo) {
            try { const m = JSON.parse(window.localStorage.getItem('novedapp.ultimo_dest.' + SESSION.usuario) || '{}'); return m[titulo] || null; } catch (e) { return null; }
        }
        function guardarUltimoDest(titulo, actor, usuario) {
            try { const k = 'novedapp.ultimo_dest.' + SESSION.usuario, m = JSON.parse(window.localStorage.getItem(k) || '{}'); m[titulo] = { actor: actor, usuario: usuario }; window.localStorage.setItem(k, JSON.stringify(m)); } catch (e) { /* sin almacenamiento */ }
        }
        function proponerPrincipal(actores) {
            const hint = $('hint-principal'), selA = $('sel-actor-resp'), selU = $('sel-usuario-resp');
            if (hint) hint.hidden = true;
            if (!selA || !selU) return;
            const ult = ultimoDest($('tipo_novedad').value);
            let actor = '', usuario = '', motivo = '';
            if (ult && actores.includes(ult.actor)) { actor = ult.actor; usuario = ult.usuario; motivo = 'Propuesto: lo que elegiste la última vez para este tipo de novedad.'; }
            else if (actores.length === 1) { actor = actores[0]; motivo = 'Propuesto: es el único actor que responde este tipo de novedad.'; }
            if (!actor || !Array.from(selA.options).some(o => o.value === actor)) return;
            selA.value = actor; cargarUsuariosRespondentes();
            if (usuario && Array.from(selU.options).some(o => o.value === usuario)) { selU.value = usuario; selU.dispatchEvent(new Event('cb:sync')); actualizarDestinatarios(); }
            else if (ult && usuario) motivo = 'Propuesto el actor de la última vez; elige el usuario.';
            if (hint) { hint.textContent = motivo; hint.hidden = false; }
        }

        // Paso 1: Tipo de operacion
        raiz.querySelectorAll('.seg-ctrl input[type="radio"]').forEach(radio => {
            radio.addEventListener('change', function () {
                const lbl = $('resp-op-label');
                if (lbl) lbl.textContent = this.dataset.nombre || (this.value.charAt(0).toUpperCase() + this.value.slice(1));
                habilitarSelect('tipologia', 'hint-tipologia', '');
                $('tipologia').value = '';
                bloquearSelect('tipo_novedad', 'hint-tipo-novedad', '— Selecciona tipología');
                $('tipo_novedad').innerHTML = '<option value="">Seleccione...</option>';
                resetGrupos();
            });
        });

        // Paso 2: Tipologia
        $('tipologia').addEventListener('change', function () {
            const tip = this.value;
            bloquearSelect('tipo_novedad', 'hint-tipo-novedad', '— Selecciona tipología');
            resetGrupos();
            if (!tip) return;
            const sel = $('tipo_novedad');
            sel.innerHTML = '<option value="">Seleccione un tipo...</option>';
            let cnt = 0;
            const nombre_visible = t => t.replace(/_/g, ' ');
            Object.entries(CATALOGO).sort((a, b) => nombre_visible(a[0]).localeCompare(nombre_visible(b[0]), 'es', { sensitivity: 'base' })).forEach(entry => {   // orden alfabético
                const titulo = entry[0], n = entry[1];
                const ts = n.tipologias || (n.tipologia ? String(n.tipologia).split(',') : []);   // un tipo puede pertenecer a varias tipologías
                if (ts.indexOf(tip) === -1) return;
                const opt = document.createElement('option');
                opt.value = titulo; opt.textContent = titulo.replace(/_/g, ' ');
                opt.dataset.terrestre = n.involucra_terrestre ? '1' : '0';
                opt.dataset.aereo = n.involucra_vuelo ? '1' : '0';
                opt.dataset.tiempos = n.involucra_tiempos ? '1' : '0';
                opt.dataset.causales = JSON.stringify(n.causales || []);
                opt.dataset.actores = JSON.stringify(n.actores_respondentes || []);
                opt.dataset.usuarios = JSON.stringify(n.usuarios_respondentes || []);
                opt.dataset.etiq = JSON.stringify(n.actores_etiquetables || []);
                opt.dataset.usuariosEtiq = JSON.stringify(n.usuarios_etiquetables || []);
                sel.appendChild(opt); cnt++;
            });
            habilitarSelect('tipo_novedad', 'hint-tipo-novedad', cnt === 0 ? '— Ningún tipo de novedad de esta tipología permite reportar al actor ' + TIPO_ACTOR_USUARIO : '');
        });

        function mostrarDescripcionNovedad(desc) {
            const box = $('novedad-descripcion-box'), text = $('novedad-descripcion-text');
            if (!box || !text) return;
            if (desc && desc.trim()) {
                text.textContent = desc.trim();
                text.title = desc.trim();   // texto completo al pasar el cursor (en pantalla se muestra resumido)
                box.style.display = 'block';
            } else box.style.display = 'none';
        }

        // Paso 3: Tipo de novedad
        $('tipo_novedad').addEventListener('change', function () {
            const opt = this.options[this.selectedIndex];
            resetGrupos();
            mostrarDescripcionNovedad('');
            if (!opt || !opt.value) return;
            const nov = CATALOGO[opt.value] || {};
            mostrarDescripcionNovedad(nov.descripcion || '');
            const esA = opt.dataset.aereo === '1', esP = opt.dataset.tiempos === '1';
            const causales = JSON.parse(opt.dataset.causales || '[]');
            const actores = JSON.parse(opt.dataset.actores || '[]');
            const usuarios = JSON.parse(opt.dataset.usuarios || '[]');
            const etiq = JSON.parse(opt.dataset.etiq || '[]');
            const usuariosEtiq = JSON.parse(opt.dataset.usuariosEtiq || '[]');
            activarPill('aereo', esA); activarPill('tiempos', esP);
            aplicarCamposGrupo(nov.campos_grupo || {});
            evaluarTerrestre();
            prepararInfoNecesaria(nov);
            if (esP) horaReporteAhora();
            cargarCausales(causales); cargarRespondentes(actores, usuarios, etiq, usuariosEtiq);
        });

        // ── Listas con búsqueda mientras se escribe: «Tipo de Novedad» y «Actor» ───────────────────────────────
        // El <select> real sigue siendo la fuente de datos (opciones, valor, evento change); esto es solo la interfaz de búsqueda.
        // cfg: { selectId, inputId, listId, requerido, mensaje, placeholderDeOpcion }
        //   requerido: el campo bloquea el envío mientras no se elija una opción (mensaje = texto del aviso del navegador).
        //   placeholderDeOpcion: el texto de ayuda es el de la primera opción del <select> («Seleccione primero un tipo de actor…»).
        // Para cambiar el valor desde código: sel.value = x; sel.dispatchEvent(new Event('cb:sync')).
        function crearCombo(cfg) {
            const sel = $(cfg.selectId), inp = $(cfg.inputId), ul = $(cfg.listId);
            if (!sel || !inp || !ul) return;
            const norm = t => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();   // sin tildes ni mayúsculas
            let items = [], visibles = [], activo = -1, abierta = false, previo = '';   // previo: valor elegido antes de empezar a escribir

            const etiqueta = () => { const o = sel.options[sel.selectedIndex]; return o && o.value ? o.textContent : ''; };
            const leer = () => { items = Array.from(sel.options).filter(o => o.value).map(o => ({ value: o.value, texto: o.textContent, n: norm(o.textContent) })); };
            const validez = () => { if (cfg.requerido) inp.setCustomValidity(sel.value ? '' : cfg.mensaje); };

            function posicionar() {   // la lista es fija para no recortarse con las tarjetas (overflow) del formulario
                const r = inp.getBoundingClientRect(), abajo = window.innerHeight - r.bottom - 8, arriba = r.top - 8;
                const sube = abajo < 160 && arriba > abajo, alto = Math.max(120, Math.min(256, sube ? arriba : abajo));
                ul.style.left = r.left + 'px'; ul.style.width = r.width + 'px'; ul.style.maxHeight = alto + 'px';
                if (sube) { ul.style.top = 'auto'; ul.style.bottom = (window.innerHeight - r.top + 2) + 'px'; }
                else { ul.style.bottom = 'auto'; ul.style.top = (r.bottom + 2) + 'px'; }
            }
            function marcar() {
                Array.from(ul.children).forEach((li, i) => li.classList.toggle('is-activo', i === activo));
                const li = ul.children[activo];
                if (li && li.id) { inp.setAttribute('aria-activedescendant', li.id); li.scrollIntoView({ block: 'nearest' }); }
                else inp.removeAttribute('aria-activedescendant');
            }
            function pintar(filtro) {
                const palabras = norm(filtro).split(/\s+/).filter(Boolean);
                visibles = items.filter(it => palabras.every(p => it.n.indexOf(p) !== -1));   // cada palabra escrita debe estar en el texto
                ul.innerHTML = visibles.length
                    ? visibles.map((it, i) => '<li role="option" id="' + cfg.listId + '_op' + i + '" class="cb__op" data-i="' + i + '" aria-selected="' + (it.value === sel.value) + '">' + h(it.texto) + '</li>').join('')
                    : '<li class="cb__vacio" role="presentation">Sin coincidencias</li>';
                activo = visibles.length ? Math.max(0, visibles.findIndex(it => it.value === sel.value)) : -1;
                marcar();
            }
            function abrir(filtro) {
                pintar(filtro);
                posicionar();
                ul.hidden = false; abierta = true;
                inp.setAttribute('aria-expanded', 'true');
                marcar();
            }
            function cerrar(restaurar) {
                ul.hidden = true; abierta = false;
                inp.setAttribute('aria-expanded', 'false'); inp.removeAttribute('aria-activedescendant');
                if (restaurar) {   // texto escrito sin elegir: vuelve a lo último elegido (el resto del formulario nunca se enteró del vaciado)
                    if (!sel.value && previo) sel.value = previo;
                    previo = ''; inp.value = etiqueta(); validez();
                }
            }
            function elegir(i) {
                const it = visibles[i]; if (!it) return;
                previo = '';
                sel.value = it.value;
                sel.dispatchEvent(new Event('change', { bubbles: true }));
                inp.value = it.texto; validez(); cerrar(false);
            }
            function refrescar() {   // las opciones, el valor o el bloqueo del <select> cambiaron (tipología nueva, otro actor…)
                previo = '';
                leer();
                inp.disabled = sel.disabled;
                if (cfg.placeholderDeOpcion) inp.placeholder = (sel.options[0] && !sel.options[0].value) ? sel.options[0].textContent : 'Escribe para buscar...';
                inp.value = etiqueta(); validez();
                if (abierta) cerrar(false);
            }

            inp.addEventListener('focus', () => { if (!inp.disabled && !abierta) { abrir(''); inp.select(); } });
            inp.addEventListener('click', () => { if (!inp.disabled && !abierta) { abrir(''); inp.select(); } });
            inp.addEventListener('input', () => { if (sel.value) previo = sel.value; sel.value = ''; validez(); abrir(inp.value); });
            inp.addEventListener('blur', () => { if (abierta) cerrar(true); });
            inp.addEventListener('keydown', e => {
                if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                    e.preventDefault();
                    if (!abierta) { abrir(''); return; }
                    if (!visibles.length) return;
                    activo = (activo + (e.key === 'ArrowDown' ? 1 : -1) + visibles.length) % visibles.length; marcar();
                } else if (e.key === 'Enter') {
                    if (abierta) { e.preventDefault(); if (activo >= 0) elegir(activo); }   // Enter elige; no envía el formulario
                } else if (e.key === 'Escape') {
                    if (abierta) { e.preventDefault(); cerrar(true); }
                } else if (e.key === 'Tab') { if (abierta) cerrar(true); }
            });
            ul.addEventListener('mousedown', e => e.preventDefault());   // el campo conserva el foco al tocar la lista
            ul.addEventListener('click', e => { const li = e.target.closest && e.target.closest('.cb__op'); if (li) elegir(parseInt(li.dataset.i, 10)); });
            sel.addEventListener('cb:sync', refrescar);
            // Los listeners de window y el observer se retiran al volver a montar la página (antes se acumulaban en cada visita)
            const ctl = new AbortController(), obs = new MutationObserver(refrescar);
            window.addEventListener('resize', () => { if (abierta) posicionar(); }, { signal: ctl.signal });
            window.addEventListener('scroll', () => { if (abierta) posicionar(); }, { capture: true, signal: ctl.signal });
            obs.observe(sel, { childList: true, attributes: true, attributeFilter: ['disabled'] });
            _limpiarCombos.push(() => { ctl.abort(); obs.disconnect(); });
            refrescar();
        }
        _limpiarCombos.splice(0).forEach(f => f());   // los de la visita anterior
        crearCombo({ selectId: 'tipo_novedad', inputId: 'tipo_novedad_buscar', listId: 'tipo_novedad_lista', requerido: true, mensaje: 'Elige un tipo de novedad de la lista.' });
        crearCombo({ selectId: 'sel-usuario-resp', inputId: 'usuario_resp_buscar', listId: 'usuario_resp_lista', requerido: false, placeholderDeOpcion: true });

        function horaReporteAhora() {
            const n = new Date(), pa = x => String(x).padStart(2, '0'), hr = $('g_hora_reporte');
            if (hr && !hr.value) hr.value = pa(n.getHours()) + ':' + pa(n.getMinutes());
        }

        // Toggles
        $('toggle-adjunto').addEventListener('change', e => { $('adjunto-container').classList.toggle('hidden', !e.target.checked); });
        $('toggle-correo').addEventListener('change', e => { $('correo-container').classList.toggle('hidden', !e.target.checked); });
        $('btn-cancelar-nn').addEventListener('click', e => { e.preventDefault(); history.back(); });

        // Destinatarios
        function opcionesUsuarios(selU, users) {
            users.forEach(u => {
                const o = document.createElement('option'); o.value = u.usuario; o.textContent = u.nombre + ' — ' + u.organizacion;
                o.dataset.nombre = u.nombre; o.dataset.actor = u.tipo_actor; o.dataset.org = u.organizacion; selU.appendChild(o);
            });
            selU.disabled = false;
        }
        // «Actor»: no se listan personas sino la empresa o sede del actor, con su sigla (ej. «FS - Flores Santa Mónica»).
        // Una entrada por sede activa de cada organización; si la organización tiene una sigla propia que no es de una sede, otra entrada con
        // todos sus usuarios; y si no tiene sedes ni sigla, solo el nombre. Cada entrada agrupa a los usuarios activos con permiso de vista
        // sobre esa sede (sin sedes restringidas = ven todas).
        let _claveDestino = '';   // entrada elegida; se recuerda para proponerla la próxima vez
        let _destino = null;      // {tipo_actor, organizacion, sede} de la entrada elegida: se guarda en la novedad para filtrar el tablero por sede
        function entradasDestino(actor, users) {
            const orgs = organizaciones_todas().filter(o => o.tipo_actor === actor);
            const porOrg = new Map();
            users.forEach(u => { const k = u.organizacion || ''; if (!porOrg.has(k)) porOrg.set(k, []); porOrg.get(k).push(u); });
            const salida = [];
            porOrg.forEach((us, nombreOrg) => {
                const o = orgs.find(x => x.nombre === nombreOrg) || null;
                const sedes = o ? (o.sedes || []).filter(s => s.activa !== false) : [];
                const ve = (u, cod) => !(u.sedes || []).length || u.sedes.indexOf(cod) !== -1;
                const agregar = (clave, etiqueta, grupo, sede) => { if (grupo.length) salida.push({ clave: nombreOrg + '|' + clave, etiqueta, usuarios: grupo, org: nombreOrg, sede: sede || '' }); };
                sedes.forEach(s => agregar(s.codigo, s.codigo + ' - ' + s.nombre, us.filter(u => ve(u, s.codigo)), s.codigo));
                if (o && o.sigla && !sedes.some(s => s.codigo === o.sigla)) agregar(o.sigla, o.sigla + ' - ' + o.nombre, us);
                if (!sedes.length && !(o && o.sigla)) agregar('', nombreOrg || 'Sin organización', us);
            });
            return salida.sort((a, b) => a.etiqueta.localeCompare(b.etiqueta, 'es', { numeric: true, sensitivity: 'base' }));
        }
        function opcionesDestinos(selU, actor, users) {
            entradasDestino(actor, users).forEach(en => {
                const o = document.createElement('option'); o.value = en.clave; o.textContent = en.etiqueta;
                o.dataset.usuarios = JSON.stringify(en.usuarios.map(u => ({ usuario: u.usuario, nombre: u.nombre, org: u.organizacion })));
                o.dataset.org = en.org; o.dataset.sede = en.sede;
                selU.appendChild(o);
            });
            selU.disabled = false;
        }
        const quitarPrincipal = () => { _destinatarios = _destinatarios.filter(d => !d.principal); };   // los destinatarios del «Dirigido a» anterior
        function cargarUsuariosRespondentes() {
            const selA = $('sel-actor-resp'), selU = $('sel-usuario-resp'), opt = selA.options[selA.selectedIndex];
            selU.innerHTML = '<option value="">Seleccione una empresa o sede...</option>';
            _claveDestino = ''; _destino = null;
            if (_destinatarios.some(d => d.principal)) { quitarPrincipal(); actualizarUI_destinatarios(); }   // cambió el actor: el principal anterior ya no vale
            if (!opt || !opt.value) { selU.disabled = true; return; }
            const users = JSON.parse(opt.dataset.usuarios || '[]');
            if (!users.length) { selU.innerHTML = '<option value="">Sin usuarios para este actor</option>'; selU.disabled = true; return; }
            opcionesDestinos(selU, opt.value, users);
        }
        function actualizarDestinatarios() {
            const selU = $('sel-usuario-resp'), selA = $('sel-actor-resp'), opt = selU.options[selU.selectedIndex];
            _claveDestino = ''; _destino = null;
            if (!opt || !opt.value) { if (_destinatarios.some(d => d.principal)) { quitarPrincipal(); actualizarUI_destinatarios(); } return; }
            _claveDestino = opt.value;
            _destino = { tipo_actor: selA.value, organizacion: opt.dataset.org || '', sede: opt.dataset.sede || '' };
            // La novedad va dirigida a toda la empresa/sede: todos sus usuarios con permiso de vista sobre esa sede son destinatarios «Dirigido a»
            // (principales). Que cada uno pueda responder o solo ver depende de su permiso del sistema (Gestor/Respondiente o Reportante).
            const grupo = JSON.parse(opt.dataset.usuarios || '[]');
            quitarPrincipal();
            const ids = new Set(grupo.map(u => u.usuario));
            _destinatarios = grupo.map(u => ({ usuario: u.usuario, nombre: u.nombre, tipo_actor: selA.value, organizacion: u.org, correo: '', principal: true, externo: false }))
                .concat(_destinatarios.filter(d => !ids.has(d.usuario)));   // si alguien ya estaba como copia, pasa a destinatario
            actualizarUI_destinatarios();
            const am = $('agregar-mas-container'); if (am) am.style.display = 'block';
        }
        function cargarUsuariosExtra() {
            const selA = $('sel-actor-extra'), selU = $('sel-usuario-extra'), opt = selA.options[selA.selectedIndex];
            selU.innerHTML = '<option value="">Seleccione un usuario...</option>';
            if (!opt || !opt.value) { selU.disabled = true; return; }
            const users = JSON.parse(opt.dataset.usuarios || '[]');
            if (!users.length) { selU.disabled = true; return; }
            opcionesUsuarios(selU, users);
        }
        function agregarDestinatarioExtra() {
            const selU = $('sel-usuario-extra'), selA = $('sel-actor-extra'), opt = selU.options[selU.selectedIndex];
            if (!opt || !opt.value) return;
            if (_destinatarios.find(d => d.usuario === opt.value)) return;
            _destinatarios.push({ usuario: opt.value, nombre: opt.dataset.nombre, tipo_actor: selA.value, organizacion: opt.dataset.org, correo: '', principal: false, externo: false });
            actualizarUI_destinatarios();
            selU.value = '';
        }
        function agregarExterno() {
            const inNom = $('input-nombre-externo');   // no existe en el HTML original (allí el código fallaba); se tolera su ausencia
            const nombre = inNom ? inNom.value.trim() : '', correo = $('input-correo-externo').value.trim();
            if (!correo) return;
            if (_destinatarios.find(d => d.correo === correo)) return;
            _destinatarios.push({ usuario: 'ext_' + Date.now(), nombre: nombre || correo, tipo_actor: 'Externo', organizacion: '', correo: correo, principal: false, externo: true });
            if (inNom) inNom.value = '';
            $('input-correo-externo').value = '';
            actualizarUI_destinatarios();
        }
        function quitarDestinatario(usuario) { _destinatarios = _destinatarios.filter(d => d.usuario !== usuario); actualizarUI_destinatarios(); }
        // Grupo Terrestre: se desbloquea y es obligatorio solo si (1) el tipo de novedad lo tiene habilitado y (2) el usuario
        // de "Dirigido a" (principal) es OTT. Ni quien reporta ni las copias influyen.
        function terrestreMotivos() {
            const sel = $('tipo_novedad'), opt = sel && sel.options[sel.selectedIndex];
            const permitido = !!(opt && opt.value && opt.dataset.terrestre === '1');
            const ott = _destinatarios.filter(d => d.principal && !d.externo && ACTORES_TERRESTRE.includes(d.tipo_actor));
            return { permitido: permitido, destinatariosOTT: ott };
        }
        function terrestreExigido() { const m = terrestreMotivos(); return m.permitido && m.destinatariosOTT.length > 0; }
        // Lista de conductores de la transportadora OTT a la que va dirigida la novedad (cuentas de ERC enlazadas por su sigla).
        // Al elegir uno se completan conductor y cédula; la empresa se propone con el nombre de la OTT. Todo sigue siendo editable.
        function poblarConductores() {
            const wrap = $('sel-conductor-wrap'), sel = $('sel-conductor'); if (!wrap || !sel) return;
            const d = terrestreMotivos().destinatariosOTT[0];
            if (!d) { wrap.hidden = true; return; }
            const gOtt = $('g_ott'), gCond = $('g_conductor'), gCed = $('g_cedula'), empresa = d.organizacion || d.nombre;
            if (sel.dataset.ott !== d.usuario) {   // cambió la OTT: se rehace la lista y se limpian los datos que venían de la elección anterior
                if (sel.dataset.ott) {
                    if (gOtt && gOtt.value === sel.dataset.empresa) gOtt.value = '';
                    if (sel.dataset.elegido) { if (gCond) gCond.value = ''; if (gCed) gCed.value = ''; }
                }
                const lista = conductores_de_ott(d.usuario);
                sel.innerHTML = '<option value="">Seleccionar conductor…</option>' +
                    lista.map(c => '<option value="' + h(c.usuario) + '">' + h(c.nombre) + (c.cedula ? ' — CC ' + h(c.cedula) : '') + '</option>').join('') +
                    '<option value="__otro">Otro conductor (escribir)</option>';
                sel.dataset.ott = d.usuario; sel.dataset.elegido = ''; sel.dataset.n = String(lista.length);
            }
            if (gOtt && !gOtt.disabled && !gOtt.value) gOtt.value = empresa;
            sel.dataset.empresa = empresa;
            $('sel-conductor-ott').textContent = empresa;
            wrap.hidden = sel.dataset.n === '0' || !gCond || gCond.disabled;
        }
        function marcarObligatoriosTerrestre() {
            const activo = terrestreExigido();
            raiz.querySelectorAll('#modal-terrestre .campo-inline').forEach(w => {
                const inp = w.querySelector('input[name]'), lb = w.querySelector('label');
                if (!inp || !lb) return;
                const marca = lb.querySelector('.req-mark'); if (marca) marca.remove();
                if (activo && !inp.disabled && w.style.display !== 'none' && TERRESTRE_OBLIGATORIOS.includes(inp.name)) {
                    const s = document.createElement('span'); s.className = 'req-mark'; s.textContent = ' *'; s.style.color = '#b91c1c'; lb.appendChild(s);
                }
            });
        }
        function avisoModal(nombre, texto, campos) {
            const cuerpo = $('modal-' + nombre).querySelector('.modal-body'); if (!cuerpo) return;
            let av = cuerpo.querySelector('.nn-modal-error');
            if (!av) { av = document.createElement('div'); av.className = 'alert alert--error nn-modal-error'; av.setAttribute('role', 'alert'); cuerpo.insertBefore(av, cuerpo.firstChild); }
            cuerpo.querySelectorAll('.nn-invalido').forEach(x => x.classList.remove('nn-invalido'));
            av.hidden = !texto; av.textContent = texto || '';
            (campos || []).forEach(c => c.classList.add('nn-invalido'));
        }
        function errorEnvio(texto) {
            let av = $('nn-error-envio');
            if (!av) { av = document.createElement('div'); av.id = 'nn-error-envio'; av.className = 'alert alert--error'; av.setAttribute('role', 'alert'); form.insertBefore(av, form.firstChild); }
            av.hidden = !texto; av.textContent = texto || '';
            if (texto && av.scrollIntoView) av.scrollIntoView({ block: 'center' });
        }
        function evaluarTerrestre() {
            marcarObligatoriosTerrestre();
            const m = terrestreMotivos(), activo = terrestreExigido();
            activarPill('terrestre', activo);
            const btn = $('btn-terrestre');
            if (btn) btn.classList.toggle('requerido', activo);
            const nota = $('nota-terrestre');
            if (nota) {
                nota.hidden = !activo;
                if (activo) nota.textContent = 'Datos terrestres obligatorios: "Dirigido a" es ' + Array.from(new Set(m.destinatariosOTT.map(d => d.organizacion || d.nombre))).join(', ') + ' (OTT).';
            }
        }
        // Campos terrestres que deben venir completos (los habilitados en la parametrización del tipo de novedad)
        function camposTerrestreRequeridos() {
            const out = [];
            raiz.querySelectorAll('#modal-terrestre .campo-inline').forEach(w => {
                if (w.style.display === 'none') return;
                const inp = w.querySelector('input[name]');
                if (inp && !inp.disabled && TERRESTRE_OBLIGATORIOS.includes(inp.name)) out.push({ name: inp.name, label: (w.querySelector('label') || {}).textContent.replace(/\s*\*\s*$/, '').trim(), campo: inp });
            });
            return out;
        }
        function faltantesTerrestre(datos) {
            return camposTerrestreRequeridos().filter(c => {
                const k = c.name.replace('[]', ''), v = datos[k] || datos[c.name];
                return !v || (Array.isArray(v) && !v.length);
            }).map(c => c.label);
        }
        function actualizarUI_destinatarios() {
            evaluarTerrestre();
            const lista = $('destinatarios-lista'), cont = $('destinatarios-seleccionados'), json = $('destinatarios-json');
            const hp = $('destinatario-principal'), pr0 = _destinatarios.find(d => d.principal && !d.externo);
            if (hp) hp.value = pr0 ? pr0.usuario : '';   // usuario principal que viaja con el formulario
            const dj0 = $('destino-json'); if (dj0) dj0.value = (pr0 && _destino) ? JSON.stringify(_destino) : '';   // empresa/sede a la que va dirigida
            if (!_destinatarios.length) { cont.style.display = 'none'; json.value = '[]'; return; }
            cont.style.display = 'block';
            lista.innerHTML = _destinatarios.map(d => '<div class="dest-tag' + (d.principal ? ' principal' : '') + '">' + (d.externo ? '&#9993; ' : '') + h(d.nombre) +
                ' <span class="nn-x30">' + h(d.tipo_actor) + '</span>' +
                (d.principal ? '' : ' <button type="button" data-quitar="' + h(d.usuario) + '">&times;</button>') + '</div>').join('');
            json.value = JSON.stringify(_destinatarios);
        }
        function toggleAgregarMas() { const p = $('panel-agregar-mas'); p.style.display = (getComputedStyle(p).display === 'none') ? 'block' : 'none'; }

        $('sel-actor-resp').addEventListener('change', cargarUsuariosRespondentes);
        $('sel-usuario-resp').addEventListener('change', actualizarDestinatarios);
        $('btn-agregar-mas').addEventListener('click', toggleAgregarMas);
        $('sel-actor-extra').addEventListener('change', cargarUsuariosExtra);
        $('btn-add-usuario-extra').addEventListener('click', agregarDestinatarioExtra);
        $('btn-add-externo').addEventListener('click', agregarExterno);
        $('destinatarios-lista').addEventListener('click', e => { const b = e.target.closest('[data-quitar]'); if (b) quitarDestinatario(b.dataset.quitar); });

        // EAI
        $('btn-agregar-eai').addEventListener('click', () => {
            const d = document.createElement('div'); d.style.cssText = 'display:flex;gap:.4rem;margin-bottom:.3rem';
            d.innerHTML = '<input type="text" name="eai[]" class="form-control nn-x31" placeholder="Nombre o código EAI">';
            $('eai-list').appendChild(d);
        });

        // Modales de grupo
        function abrirModalGrupo(nombre) {
            const overlay = $('modal-' + nombre); if (!overlay) return;
            if (nombre === 'tiempos') horaReporteAhora();
            if (nombre === 'terrestre') poblarConductores();
            overlay.classList.add('open');
            if (window.NA_Modal) window.NA_Modal.abrir(overlay, { alCerrar: () => cerrarModalGrupo(nombre) });
        }
        function cerrarModalGrupo(nombre) { const o = $('modal-' + nombre); if (o) { o.classList.remove('open'); if (window.NA_Modal) window.NA_Modal.cerrar(o); } }
        function guardarModalGrupo(nombre) {
            const modal = $('modal-' + nombre);
            const inputs = modal.querySelectorAll('input[name],select[name],textarea[name]');
            const datos = {};
            inputs.forEach(inp => {
                if (!inp.name || !inp.value || inp.disabled) return;
                if (inp.name.slice(-2) === '[]') { const k = inp.name.slice(0, -2); (datos[k] = datos[k] || []).push(inp.value); }
                else datos[inp.name] = inp.value;
            });
            avisoModal(nombre, '', []);
            if (nombre === 'terrestre' && terrestreExigido()) {
                const req = camposTerrestreRequeridos().filter(c => !datos[c.campo.name]);
                if (req.length) { avisoModal(nombre, 'Faltan datos obligatorios: ' + req.map(c => c.label).join(', ') + '.', req.map(c => c.campo)); return; }
            }
            $('datos-' + nombre + '-json').value = JSON.stringify(datos);
            const btn = $('btn-' + nombre);
            if (btn) { btn.classList.add('guardado'); const badge = btn.querySelector('.pill-check'); if (badge) badge.style.display = 'flex'; }
            cerrarModalGrupo(nombre);
        }
        ['terrestre', 'aereo', 'tiempos'].forEach(nombre => {
            const btn = $('btn-' + nombre);
            if (btn) btn.addEventListener('click', () => abrirModalGrupo(nombre));
            const o = $('modal-' + nombre);
            if (o) o.addEventListener('click', e => { if (e.target === o) cerrarModalGrupo(nombre); });
        });
        $('sel-conductor').addEventListener('change', function () {
            const gCond = $('g_conductor'), gCed = $('g_cedula');
            if (this.value === '__otro' || this.value === '') { this.dataset.elegido = ''; if (this.value === '__otro' && gCond) { gCond.value = ''; if (gCed) gCed.value = ''; gCond.focus(); } return; }
            const c = conductores_de_ott(this.dataset.ott).find(x => x.usuario === this.value); if (!c) return;
            if (gCond) gCond.value = c.nombre;
            if (gCed) gCed.value = c.cedula || '';
            this.dataset.elegido = c.usuario;
        });
        raiz.querySelectorAll('[data-cerrar]').forEach(b => b.addEventListener('click', () => cerrarModalGrupo(b.dataset.cerrar)));
        document.addEventListener('keydown', function esc(e) {
            if (!document.body.contains(form)) { document.removeEventListener('keydown', esc); return; }
            if (e.key === 'Escape') ['terrestre', 'aereo', 'tiempos'].forEach(cerrarModalGrupo);
        });
        raiz.querySelectorAll('[data-guardar]').forEach(b => b.addEventListener('click', () => guardarModalGrupo(b.dataset.guardar)));

        // Validación al enviar (los modales viven fuera del <form>)
        form.addEventListener('submit', e => {
            if (form.dataset.enviando === '1') { e.preventDefault(); return; }   // doble clic: un solo envío
            errorEnvio('');
            const falta = []; let primero = null;
            _infoGrupo.forEach(r => {
                let d = {}; try { d = JSON.parse($('datos-' + r.grupo + '-json').value || '{}'); } catch (x) { /* vacío */ }
                const v = d[r.campo] || d[r.campo + '[]'];
                if (!v || (Array.isArray(v) && !v.length)) { falta.push(r.nombre); if (!primero) primero = r.grupo; }
            });
            if (falta.length) { e.preventDefault(); errorEnvio('Falta información necesaria: ' + falta.join(', ') + '.'); abrirModalGrupo(primero); return; }
            // «Dirigido a»: si el tipo exige respuesta y hay a quién dirigirla, debe haber un principal
            const tipoSel = $('tipo_novedad').value, cat0 = CATALOGO[tipoSel] || {};
            const hayActores = !$('respondentes-container').classList.contains('hidden');
            if (tipoSel && hayActores && cat0.requiere_respuesta !== false && !_destinatarios.some(d => d.principal && !d.externo)) {
                e.preventDefault(); errorEnvio('Elige a quién va dirigida la novedad (en «Dirigido a»: el tipo de actor y el actor).'); return;
            }
            if (terrestreExigido()) {
                let dt = {}; try { dt = JSON.parse($('datos-terrestre-json').value || '{}'); } catch (x) { /* vacío */ }
                const ft = faltantesTerrestre(dt);
                if (ft.length) {
                    e.preventDefault();
                    errorEnvio('Faltan datos terrestres obligatorios: ' + ft.join(', ') + '. Ábrelos en «Datos terrestres».');
                    abrirModalGrupo('terrestre');
                    const req = camposTerrestreRequeridos().filter(c => !dt[c.campo.name]);
                    avisoModal('terrestre', 'Faltan datos obligatorios: ' + ft.join(', ') + '.', req.map(c => c.campo));
                }
            }
            if (!e.defaultPrevented) {
                form.dataset.enviando = '1';   // recuerda el respondente elegido para proponerlo la próxima vez con este tipo de novedad
                const pr = _destinatarios.find(d => d.principal && !d.externo);
                if (pr && _claveDestino) guardarUltimoDest($('tipo_novedad').value, pr.tipo_actor, _claveDestino);
            }
        });

        // Init
        bloquearSelect('tipologia', 'hint-tipologia', '— Selecciona operación primero');
        bloquearSelect('tipo_novedad', 'hint-tipo-novedad', '— Selecciona tipología primero');
        resetGrupos();
    }

    // ══ POST ═════════════════════════════════════════════════════════════════════════════════════════════════════════
    function post(ctx, P0) {
        guardas();
        const P = Object.assign({}, P0 || {});
        const tipos_op_activos = tipos_operacion_activos();
        const tipo = trim(P.tipo_novedad);
        let cat = (NA_SEED.catalogo_novedades || {})[tipo] || {};
        const custom = storage_catalogo_completo();
        if (custom[tipo]) cat = custom[tipo];   // Merge con custom

        // Los modales de grupo viven fuera del <form>: sus datos llegan como JSON en campos ocultos
        ['datos_terrestre', 'datos_aereo', 'datos_tiempos'].forEach(gk => {
            let gd; try { gd = JSON.parse(P[gk] || ''); } catch (e) { return; }
            if (!gd || typeof gd !== 'object' || Array.isArray(gd)) return;
            Object.keys(gd).forEach(k0 => {
                const k = k0.split('[]').join('');
                if (P[k] === undefined || P[k] === null || P[k] === '') P[k] = gd[k0];
            });
        });
        const T = v => String(v === undefined || v === null ? '' : v).trim();

        // Sede: quien tiene sedes asignadas debe indicar de cuál es la novedad (solo una de las suyas)
        const yo_fresco = usuarios_obtener(SESSION.usuario) || {};
        const sedes_yo = sedes_permitidas(yo_fresco);
        if (!sedes_yo.length && sedes_de_organizacion(yo_fresco.tipo_actor, yo_fresco.organizacion, true).length) {
            return { render: true, error_info: 'Tu cuenta no tiene sedes habilitadas en tu organización. Pide al administrador que te asigne una.' };
        }
        let sede_cod = '', sede_nom = '';
        if (sedes_yo.length) {
            const elegida = sedes_yo.find(x => x.codigo === T(P.sede).toUpperCase());
            if (!elegida) return { render: true, error_info: 'Elige la sede a la que pertenece la novedad.' };
            sede_cod = elegida.codigo; sede_nom = elegida.nombre;
        }

        const ops = [];
        const op = T(P.tipo_operacion);
        const claves_op_activas = tipos_op_activos.map(t => t.clave);
        if (op && claves_op_activas.includes(op)) ops.push(op);   // solo tipos de operación activos
        if (!ops.length) return { render: true, error_info: 'Elige el tipo de operación.' };
        if (T(P.descripcion) === '') return { render: true, error_info: 'Describe la novedad: la descripción es obligatoria.' };
        if (T(P.hora_despacho) !== '' && !/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(T(P.hora_despacho))) return { render: true, error_info: 'La hora de despacho debe estar en formato de 24 horas (HH:MM), por ejemplo 14:30.' };

        const HORA24 = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
        for (const [k, et] of [['hora_reporte', 'Hora Reporte'], ['hora_est_arribo', 'Hora Est. Arribo'], ['arribo', 'Arribo'], ['llegada', 'Llegada'],
            ['inicio_cargue', 'Inicio Cargue'], ['fin_cargue', 'Fin Cargue'], ['salida', 'Salida']]) {
            if (T(P[k]) !== '' && !HORA24.test(T(P[k]))) return { render: true, error_info: 'La hora «' + et + '» debe estar en formato de 24 horas (HH:MM), por ejemplo 14:30.' };
        }

        const datos = { Descripcion: T(P.descripcion) };
        [['Eje', cat.eje || ''], ['Tipo', cat.tipo_cls || ''], ['Subtipo', cat.subtipo || ''], ['Nombre', tipo.split('_').join(' ')]].forEach(([k, v]) => {
            if (T(v) !== '') datos[k] = T(v);
        });
        if (!empty_(P.exp_id)) datos['EXP ID'] = T(P.exp_id);

        // Terrestre / Aéreo
        [['ott', 'OTT'], ['placa', 'Placa'], ['conductor', 'Conductor'], ['auxiliar', 'Auxiliar'], ['cedula', 'Cedula'], ['ota', 'OTA'], ['uc', 'UC']]
            .forEach(([k, n]) => { if (!empty_(P[k])) datos[n] = T(P[k]); });
        (Array.isArray(P.eai) ? P.eai : (P.eai ? Object.values(P.eai) : [])).forEach(eai => { if (T(eai)) (datos.EAI = datos.EAI || []).push(T(eai)); });
        [['mawb', 'MAWB'], ['hawb', 'HAWB'], ['num_vuelo', 'Vuelo'], ['ota_aereo', 'OTA (vuelo)'], ['piezas_reservadas', 'Piezas Reservadas'],
            ['cajas_reservadas', 'Cajas Reservadas'], ['piezas_recibidas', 'Piezas Recibidas'], ['cajas_recibidas', 'Cajas Recibidas']]
            .forEach(([k, n]) => { if (!empty_(P[k])) datos[n] = T(P[k]); });

        // Tiempos logísticos
        ['hora_reporte', 'hora_est_arribo', 'arribo', 'llegada', 'inicio_cargue', 'fin_cargue', 'salida',
            'total_cajas', 'cajas_cargadas', 'espera_porteria', 'tiempo_espera', 'pct_cargue', 'tpcc'].forEach(tc => {
            if (!empty_(P[tc])) datos[tc.split('_').map(s => s.charAt(0).toUpperCase() + s.slice(1)).join(' ')] = T(P[tc]);
        });

        // Campos personalizados
        const cnom = P.campo_custom_nombre, cval = P.campo_custom_valor;
        const lista = x => Array.isArray(x) ? x : (x && typeof x === 'object' ? Object.values(x) : (x === undefined ? [] : [x]));
        lista(cnom).forEach((cn, i) => {
            const cv = T(lista(cval)[i]);
            if (T(cn) && !empty_(cv)) datos[T(cn)] = cv;
        });

        // Informacion necesaria
        const faltantes = [];
        const actores_ott = ['OTT', 'OTT_TERCEROS'];
        if (cat.involucra_terrestre) {
            let hay_ott = false;   // solo cuenta el usuario de "Dirigido a" (principal)
            const u_principal = T(P.destinatario_principal);
            let dj; try { dj = JSON.parse(String(P.destinatarios_json ?? '[]')); } catch (e) { dj = null; }
            if (!Array.isArray(dj)) dj = [];
            for (const d of dj) {
                const es_obj = d && typeof d === 'object';
                const u_dest = es_obj ? T(d.usuario) : T(d);
                const es_principal = u_dest !== '' && (u_dest === u_principal || (es_obj && !empty_(d.principal)));
                if (!es_principal) continue;
                const u_reg = usuarios_obtener(u_dest);   // el actor sale del registro, no del navegador
                if (u_reg && actores_ott.includes(u_reg.tipo_actor)) { hay_ott = true; break; }
            }
            if (hay_ott) {
                const etq = { ott: 'OTT / Transportador', placa: 'Placa', conductor: 'Conductor', auxiliar: 'Auxiliar', cedula: 'Cédula', ota: 'OTA', uc: 'UC', eai: 'EAI' };
                const req = ((cat.campos_grupo && cat.campos_grupo.terrestre) || Object.keys(etq)).filter(k => TERRESTRE_OBLIGATORIOS.includes(k));
                req.forEach(k => {
                    if (!Object.prototype.hasOwnProperty.call(etq, k)) return;
                    const v = P[k] === undefined ? '' : P[k];
                    const vacio = (v && typeof v === 'object') ? !lista(v).map(T).filter(Boolean).length : T(v) === '';
                    if (vacio) faltantes.push('Terrestre: ' + etq[k]);
                });
            }
        }
        (cat.info_necesaria || []).forEach(inf => {
            const nom = T(inf.nombre);
            if (nom === 'Despacho') { if (T(P.fecha_despacho) === '') faltantes.push('Fecha de despacho'); return; }   // viaja en fecha_despacho / hora_despacho, no en datos
            if (nom !== '' && empty_(datos[nom])) faltantes.push(nom);
        });
        (cat.campos || []).forEach(c => {   // campos del formulario: solo bloquean los marcados como obligatorios
            const nom = T(c.nombre);
            if (c.requerido && nom !== '' && empty_(datos[nom]) && !faltantes.includes(nom)) faltantes.push(nom);
        });
        if (faltantes.length) return { render: true, error_info: 'Falta informacion necesaria: ' + faltantes.join(', ') + '.' };

        const actores_resp = cat.actores_respondentes || [];
        // 'reporte' = informativo sin respuesta requerida, 'abierta' = requiere atencion
        const es_informativa = cat.requiere_respuesta !== undefined && cat.requiere_respuesta === false;
        const estado = es_informativa ? 'reporte' : 'abierta';
        // Adjuntos reales (solo con backend): se validan antes de reservar el ID para no gastar numeración si hay error
        const archivos = be_activo() ? NA_ARCHIVOS.slice() : [];
        if (archivos.length) {
            const err_adj = be_validar_adjuntos(archivos);
            if (err_adj) return { render: true, error_info: err_adj };
        }
        // Si el tipo exige respuesta y hay usuarios a quienes dirigirla, debe haber un destinatario principal (se revalida aquí)
        if (cat.requiere_respuesta !== false && actores_resp.length && enrutamiento_obtener_usuarios_ids(actores_resp).length) {
            let dp; try { dp = JSON.parse(T(P.destinatarios_json ?? '[]')); } catch (e) { dp = []; }
            const hayPrincipal = (Array.isArray(dp) ? dp : []).some(d => d && typeof d === 'object' && !empty_(d.principal) && !d.externo && usuarios_obtener(T(d.usuario)));
            if (!hayPrincipal) return { render: true, error_info: 'Elige a quién va dirigida la novedad (Dirigido a).' };
        }
        const nuevo_id = storage_nuevo_id();
        const adjuntos_pares = archivos.map(f => ({ descriptor: be_descriptor_adjunto(nuevo_id, f), file: f }));

        // Destinatarios seleccionados en el formulario (JSON del campo oculto)
        let destinatarios; try { destinatarios = JSON.parse(T(P.destinatarios_json ?? '[]')); } catch (e) { destinatarios = null; }
        if (destinatarios === null || destinatarios === undefined) destinatarios = [];
        const dl = Array.isArray(destinatarios) ? destinatarios : Object.values(destinatarios || {});
        const usuarios_resp = array_unique(dl.map(d => {
            if (d && typeof d === 'object') return (d.externo || /^ext_/.test(T(d.usuario))) ? '' : T(d.usuario);   // los correos externos no son usuarios a notificar
            if (typeof d === 'string') return d.trim();
            return '';
        }).filter(x => x !== '' && x !== '0'));

        // Empresa/sede a la que va dirigida (de «Dirigido a»): sirve para filtrar el tablero de esa sede
        let destino = null;
        try {
            const dd = JSON.parse(T(P.destino_json ?? ''));
            if (dd && typeof dd === 'object' && T(dd.organizacion) !== '') destino = { tipo_actor: T(dd.tipo_actor).slice(0, 30), organizacion: T(dd.organizacion).slice(0, 100), sede: T(dd.sede).slice(0, 10) };
        } catch (e) { destino = null; }

        const tips_cat = novedad_tipologias(cat);
        const tip_elegida = T(P.tipologia);
        const nueva = {
            id: nuevo_id,
            tipo_novedad: tipo,
            // Si el tipo de novedad pertenece a varias tipologías, se guarda la que eligió quien reporta
            tipologia: tips_cat.includes(tip_elegida) ? tip_elegida : (tips_cat[0] || ''),
            tipologias: array_unique((tips_cat.includes(tip_elegida) ? [tip_elegida] : []).concat(tips_cat)),
            tipo_operacion: ops.length ? ops : [claves_op_activas[0] || 'exportacion'],
            tipo_actor_reportante: yo_fresco.tipo_actor || SESSION.tipo_actor,
            organizacion: yo_fresco.organizacion || SESSION.organizacion,
            sede: sede_cod, sede_nombre: sede_nom,
            usuario_reportante: SESSION.usuario,
            estado: estado,
            fecha_creacion: date('Y-m-d H:i:s'),
            fecha_despacho: T(P.fecha_despacho),
            hora_despacho: T(P.hora_despacho),
            causal: empty_(T(P.causal)) ? null : T(P.causal),
            datos: datos,
            involucra_terrestre: cat.involucra_terrestre || false,
            involucra_vuelo: cat.involucra_vuelo || false,
            respondentes: actores_resp,
            respondentes_usuarios: usuarios_resp,
            destinatarios: destinatarios,
            hilo: [{
                autor: SESSION.usuario,
                nombre: SESSION.nombre,
                fecha: date('Y-m-d H:i'),
                tipo: 'reporte',
                mensaje: T(P.descripcion ?? '(Sin descripcion)'),
                adjuntos: adjuntos_pares.map(p => p.descriptor),
            }],
            resuelto_por: null,
            fecha_resolucion: null,
        };

        if (destino) nueva.destino = destino;
        if (storage_guardar_novedad(nueva) === false) return { render: true, error_info: 'No se pudo guardar la novedad en este navegador (almacenamiento lleno o bloqueado). No se creó.' };
        if (adjuntos_pares.length) be_subir_adjuntos(nuevo_id, adjuntos_pares);   // después de guardar: Storage exige que la novedad exista
        // Siempre notificar — storage_notificar_respondentes agrega admin/torre aunque usuarios_resp esté vacío
        storage_notificar_respondentes(nueva);
        return { redirect: 'detalle_novedad?id=' + encodeURIComponent(nuevo_id) + '&nuevo=1' };
    }

    NA.pages = NA.pages || {};   // este script carga antes que app.js
    NA.pages['nueva_novedad'] = {
        title: 'Registrar Novedad',
        css: ['formulario.css', 'nueva_novedad.css'],
        render, mount, post,
    };
})();
