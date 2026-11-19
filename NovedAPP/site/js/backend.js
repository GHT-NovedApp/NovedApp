/* js/backend.js — Conexión con Supabase (Auth, Postgres, Storage y Edge Functions).
 *
 * Mantiene la API síncrona de store.js: al iniciar sesión se descargan las colecciones que el usuario puede ver (la seguridad por
 * filas del servidor decide cuáles) a una caché en memoria, y db_leer() lee de esa caché. db_escribir() actualiza la caché y envía a
 * Supabase SOLO las filas que cambiaron, en una cola ordenada. Si el servidor rechaza un cambio, se avisa y se recargan los datos
 * del servidor (los cambios locales no aceptados se descartan).
 *
 * Sin configuración (NA_SUPABASE.url vacío) este archivo no hace nada y la app sigue en modo demostración con localStorage.
 */
'use strict';

const NA_BE = {
    activo: false, client: null,
    cache: {},            // colección → valor con la forma que usa el front
    snap: {},             // colección → Map(clave → { e: fila serializada, pk: {col: valor} }) del último estado del servidor
    cola: Promise.resolve(), pendientes: 0,
    ids: [],              // ID de novedad reservados en el servidor
    timer: null, huella: '', arrancado: false,
};
const NA_COLECCIONES = ['usuarios', 'organizaciones', 'tipologias', 'tipos_operacion', 'novedades_custom', 'novedades', 'notificaciones', 'permisos'];
const NA_BUCKET = 'adjuntos';

function be_configurado() { const c = window.NA_SUPABASE; return !!(c && c.url && c.key); }
function be_activo() { return NA_BE.activo; }
function be_correo_de(usuario) { return String(usuario).trim().toLowerCase() + '@' + ((window.NA_SUPABASE || {}).dominio || 'novedapp.local'); }
const be_clon = v => JSON.parse(JSON.stringify(v));

// ══ Avisos ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
function be_aviso(texto, error, accion) {
    let c = document.getElementById('be-avisos');
    if (!c) {
        c = document.createElement('div'); c.id = 'be-avisos';
        c.setAttribute('role', 'status'); c.setAttribute('aria-live', 'polite');
        c.style.cssText = 'position:fixed;right:1rem;bottom:1rem;z-index:9999;display:flex;flex-direction:column;gap:.5rem;max-width:min(28rem,calc(100vw - 2rem))';
        document.body.appendChild(c);
    }
    const d = document.createElement('div');
    d.style.cssText = 'padding:.7rem 1rem;border-radius:8px;font-size:.85rem;box-shadow:0 4px 14px rgba(0,0,0,.18);color:#fff;background:' + (error ? '#b91c1c' : '#1e3a8a');
    d.textContent = texto + ' ';
    if (accion) {
        const b = document.createElement('button'); b.type = 'button'; b.textContent = accion.texto;
        b.style.cssText = 'margin-left:.4rem;padding:.15rem .6rem;border-radius:5px;border:1px solid rgba(255,255,255,.7);background:transparent;color:#fff;cursor:pointer;font:inherit';
        b.addEventListener('click', () => { d.remove(); accion.hacer(); });
        d.appendChild(b);
    }
    c.appendChild(d);
    setTimeout(() => d.remove(), accion ? 20000 : (error ? 12000 : 5000));
}

// ══ Cola de escrituras ═════════════════════════════════════════════════════════════════════════════════════════════════
/** Encola una operación contra el servidor; se ejecutan una tras otra, en el orden en que se pidieron. */
function be_encolar(descripcion, fn, critica) {
    critica = critica !== false;
    NA_BE.pendientes++;
    NA_BE.cola = NA_BE.cola.then(fn).catch(e => {
        console.error('[backend] ' + descripcion, e);
        if (critica) return be_fallo(descripcion, e);
        be_aviso('No se pudo completar: ' + descripcion + ' (' + be_mensaje_error(e) + ').', true);
    }).finally(() => { NA_BE.pendientes--; });
    return NA_BE.cola;
}
function be_mensaje_error(e) {
    const m = (e && (e.message || e.error_description || e.msg)) || String(e);
    if (/row-level security|permission denied|42501/i.test(m)) return 'tu permiso no autoriza ese cambio';
    if (/duplicate key|23505/i.test(m)) return 'ya existe un registro con esos datos (alguien más pudo crearlo antes)';
    return m;
}
async function be_fallo(descripcion, e) {
    be_aviso('No se guardó «' + descripcion + '»: ' + be_mensaje_error(e) + '. Se recargaron los datos del servidor.', true);
    try { await be_cargar(); if (typeof pintar === 'function' && SESSION.usuario) pintar('GET', {}, null); } catch (e2) { console.error(e2); }
}

// ══ Lectura ════════════════════════════════════════════════════════════════════════════════════════════════════════════
async function be_leer_tabla(nombre) {
    const d = NA_MAP.DEF[nombre], filas = [];
    for (let desde = 0; ; desde += 1000) {   // PostgREST devuelve como máximo 1000 filas por petición
        let q = NA_BE.client.from(d.tabla).select('*');
        (nombre === 'notificaciones' ? ['fecha', 'novedad_id'] : d.pk).forEach(c => { q = q.order(c, { ascending: true }); });
        const { data, error } = await q.range(desde, desde + 999);
        if (error) throw error;
        filas.push.apply(filas, data);
        if (data.length < 1000) break;
    }
    return filas;
}
function be_instantanea(nombre, valor) {
    const m = new Map();
    NA_MAP.aFilas(nombre, valor).forEach(x => {
        const pk = {}; NA_MAP.DEF[nombre].pk.forEach(c => { pk[c] = x.fila[c]; });
        m.set(x.clave, { e: NA_MAP.estable(x.fila), pk });
    });
    return m;
}
/** Descarga las colecciones visibles para la cuenta. Devuelve false si no hubo cambios respecto a lo que ya había en caché. */
async function be_cargar() {
    const lecturas = await Promise.all(NA_COLECCIONES.map(n => be_leer_tabla(n).then(f => [n, NA_MAP.deFilas(n, f)])));
    const cache = {}, snap = {};
    lecturas.forEach(([n, v]) => { cache[n] = v; snap[n] = be_instantanea(n, v); });
    if (typeof sedes_cache_limpiar === 'function') sedes_cache_limpiar();
    const huella = NA_MAP.estable(cache);
    const cambio = huella !== NA_BE.huella;
    NA_BE.cache = cache; NA_BE.snap = snap; NA_BE.huella = huella;
    return cambio;
}
function be_leer(nombre) {
    const v = NA_BE.cache[nombre];
    if (v === undefined) return NA_MAP.DEF[nombre] && NA_MAP.DEF[nombre].tipo === 'lista' ? [] : {};
    return be_clon(v);
}

// ══ Escritura (solo lo que cambió) ═════════════════════════════════════════════════════════════════════════════════════
function be_escribir(nombre, valor) {
    if (!NA_BE.activo || !NA_MAP.DEF[nombre]) return false;
    const d = NA_MAP.DEF[nombre];
    // Claves en texto plano / renombres pendientes: viajan a la Edge Function y no se quedan en la caché
    const extras = {};
    if (nombre === 'usuarios') {
        Object.keys(valor).forEach(k => { extras[k] = { clave: valor[k]._clave, original: valor[k]._original }; });
    }
    const limpio = be_clon(valor);
    if (nombre === 'usuarios') Object.keys(limpio).forEach(k => { ['_clave', '_original', 'password', 'password_hash'].forEach(c => { delete limpio[k][c]; }); });

    const nuevas = NA_MAP.aFilas(nombre, limpio), previo = NA_BE.snap[nombre] || new Map();
    const mapaNuevo = new Map(nuevas.map(x => [x.clave, x]));
    const insertar = [], actualizar = [], borrar = [];
    nuevas.forEach(x => {
        const p = previo.get(x.clave), e = NA_MAP.estable(x.fila);
        if (!p) insertar.push(x.fila);
        else if (p.e !== e) actualizar.push(x.fila);
    });
    previo.forEach((p, clave) => { if (!mapaNuevo.has(clave)) borrar.push(p.pk); });

    // Estado optimista: la caché y la instantánea quedan ya como si el servidor hubiera aceptado
    NA_BE.cache[nombre] = limpio;
    NA_BE.snap[nombre] = be_instantanea(nombre, limpio);

    if (nombre === 'usuarios') { be_empujar_usuarios(insertar, actualizar, borrar, extras); return true; }
    if (nombre === 'notificaciones') { be_empujar_notificaciones(insertar.concat(actualizar), borrar); return true; }
    if (!insertar.length && !actualizar.length && !borrar.length) return true;

    const q = () => NA_BE.client.from(d.tabla);
    if (insertar.length) be_encolar('crear en ' + d.tabla, async () => {
        for (let i = 0; i < insertar.length; i += 500) { const { error } = await q().insert(insertar.slice(i, i + 500)); if (error) throw error; }
    });
    actualizar.forEach(fila => be_encolar('actualizar ' + d.tabla, async () => {
        const datos = Object.assign({}, fila); d.pk.forEach(c => { delete datos[c]; });
        let r = q().update(datos); d.pk.forEach(c => { r = r.eq(c, fila[c]); });
        const { data, error } = await r.select(d.pk.join(','));
        if (error) throw error;
        if (!data || !data.length) throw new Error('row-level security: no se modificó ninguna fila');
    }));
    borrar.forEach(pk => be_encolar('eliminar de ' + d.tabla, async () => {
        let r = q().delete(); d.pk.forEach(c => { r = r.eq(c, pk[c]); });
        const { data, error } = await r.select(d.pk.join(','));
        if (error) throw error;
        if (!data || !data.length) throw new Error('row-level security: no se eliminó ninguna fila');
    }));
    return true;
}

function be_empujar_notificaciones(filas, borrar) {
    for (let i = 0; i < filas.length; i += 200) {
        const lote = filas.slice(i, i + 200);
        be_encolar('guardar notificaciones', async () => { const { error } = await NA_BE.client.rpc('notificacion_guardar', { filas: lote }); if (error) throw error; });
    }
    borrar.forEach(pk => be_encolar('eliminar notificación', async () => {
        const { error } = await NA_BE.client.from('notificacion').delete().eq('usuario', pk.usuario).eq('novedad_id', pk.novedad_id);
        if (error) throw error;
    }));
}

/** Los usuarios no se escriben en la tabla: la Edge Function «usuarios» crea/actualiza la cuenta de Auth y la fila, y aplica las reglas de jerarquía. */
function be_empujar_usuarios(insertar, actualizar, borrar, extras) {
    const enviados = new Set();
    const enviar = (fila, esNuevo) => {
        const nombre = fila.nombre_usuario, ex = extras[nombre] || {};
        enviados.add(nombre);
        const datos = Object.assign({}, fila); delete datos.nombre_usuario; delete datos.fecha_creacion;
        be_encolar((esNuevo ? 'crear' : 'actualizar') + ' usuario «' + nombre + '»', async () => {
            const { data, error } = await NA_BE.client.functions.invoke('usuarios', { body: { accion: 'guardar', usuario: nombre, original: ex.original || (esNuevo ? null : nombre), datos, clave: ex.clave || null } });
            if (error) throw await be_error_funcion(error);
            if (data && data.error) throw new Error(data.error);
        });
    };
    insertar.forEach(f => enviar(f, !(extras[f.nombre_usuario] || {}).original));
    actualizar.forEach(f => enviar(f, false));
    // Solo cambió la contraseña (la fila es idéntica): también hay que avisar a la función
    Object.keys(extras).forEach(k => { if (extras[k].clave && !enviados.has(k)) {
        be_encolar('cambiar contraseña de «' + k + '»', async () => {
            const { data, error } = await NA_BE.client.functions.invoke('usuarios', { body: { accion: 'clave', usuario: k, clave: extras[k].clave } });
            if (error) throw await be_error_funcion(error);
            if (data && data.error) throw new Error(data.error);
        });
    } });
    if (borrar.length) {
        // El front no elimina usuarios (solo los inactiva); si apareciera un borrado sin renombre, se descarta con aviso
        const renombrados = new Set(Object.values(extras).map(e => e.original).filter(Boolean));
        borrar.filter(pk => !renombrados.has(pk.nombre_usuario)).forEach(pk => console.warn('[backend] eliminación de usuario ignorada:', pk.nombre_usuario));
    }
}
async function be_error_funcion(error) {
    try { if (error.context && typeof error.context.json === 'function') { const j = await error.context.json(); if (j && j.error) return new Error(j.error); } } catch (e) { /* sin cuerpo */ }
    return error;
}

// ══ Sesión ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
async function be_arrancar() {
    if (!be_configurado()) return;
    if (!window.supabase || !window.supabase.createClient) throw new Error('No se pudo cargar el cliente de Supabase (vendor/supabase-js).');
    NA_BE.client = window.supabase.createClient(window.NA_SUPABASE.url, window.NA_SUPABASE.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } });
    NA_BE.activo = true;
    const { data } = await NA_BE.client.auth.getSession();
    if (!data || !data.session) { SESSION = {}; try { window.sessionStorage.removeItem(SESION_KEY); } catch (e) { /* nada */ } return; }
    const u = await be_fila_usuario(data.session.user.id);
    if (!u || !u.activo) { await NA_BE.client.auth.signOut(); sesion_destruir(); return; }
    await be_cargar();
    sesion_iniciar(u.nombre_usuario, usuarios_obtener(u.nombre_usuario) || u);
    be_despues_de_entrar();
}
async function be_fila_usuario(auth_id) {
    const { data, error } = await NA_BE.client.from('usuario').select('*').eq('auth_id', auth_id).maybeSingle();
    if (error) throw error;
    return data;
}
async function be_login(usuario, clave) {
    const { data, error } = await NA_BE.client.auth.signInWithPassword({ email: be_correo_de(usuario), password: clave });
    if (error) return { ok: false, error: /invalid login|invalid_credentials/i.test(error.message) ? 'Usuario o contraseña incorrectos.' : 'No se pudo iniciar sesión: ' + error.message };
    const u = await be_fila_usuario(data.user.id);
    if (!u) { await NA_BE.client.auth.signOut(); return { ok: false, error: 'Tu cuenta no está habilitada en NovedApp. Contacta al administrador.' }; }
    if (!u.activo) { await NA_BE.client.auth.signOut(); return { ok: false, error: 'Tu cuenta esta desactivada. Contacta al administrador.' }; }
    await be_cargar();
    sesion_iniciar(u.nombre_usuario, usuarios_obtener(u.nombre_usuario) || u);
    be_despues_de_entrar();
    return { ok: true };
}
function be_despues_de_entrar() {
    be_reservar_ids();
    be_limites_adjuntos();
    if (NA_BE.timer) clearInterval(NA_BE.timer);
    NA_BE.timer = setInterval(be_refrescar, 45000);
}
/** Se llama desde sesion_destruir(): cierra la sesión de Auth y vacía todo lo descargado. */
function be_cerrar() {
    if (!NA_BE.activo) return;
    if (NA_BE.timer) { clearInterval(NA_BE.timer); NA_BE.timer = null; }
    NA_BE.cache = {}; NA_BE.snap = {}; NA_BE.huella = ''; NA_BE.ids = [];
    NA_BE.client.auth.signOut().catch(() => { /* ya cerrada */ });
}
/** Revisa si hay datos nuevos en el servidor (otros usuarios) y, si los hay, avisa sin interrumpir lo que se está haciendo. */
async function be_refrescar() {
    if (!NA_BE.activo || !SESSION.usuario || NA_BE.pendientes > 0 || document.hidden) return;
    try {
        if (await be_cargar()) {
            if (typeof notif_refrescar === 'function') notif_refrescar();
            be_aviso('Hay información nueva.', false, { texto: 'Actualizar vista', hacer: () => pintar('GET', {}, null) });
        }
    } catch (e) { console.warn('[backend] refresco', e); }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) be_refrescar(); });

// ══ ID de novedad asignados por el servidor ═══════════════════════════════════════════════════════════════════════════
async function be_reservar_ids() {
    while (NA_BE.activo && NA_BE.ids.length < 3) {
        const { data, error } = await NA_BE.client.rpc('siguiente_id_novedad');
        if (error || !data) { console.warn('[backend] no se pudo reservar un ID', error); return; }
        NA_BE.ids.push(data);
    }
}
/** Un ID ya reservado en el servidor (y repone la reserva); null si no hay. */
function be_tomar_id() {
    const id = NA_BE.ids.shift() || null;
    be_reservar_ids();
    return id;
}

// ══ Adjuntos ═══════════════════════════════════════════════════════════════════════════════════════════════════════════
function be_ext(nombre) { const i = String(nombre).lastIndexOf('.'); return i < 0 ? '' : String(nombre).slice(i + 1).toLowerCase(); }
let NA_LIMITES = { tipos: ['jpg', 'jpeg', 'png', 'pdf', 'xlsx', 'docx'], mb: 10, max: 5 };
async function be_limites_adjuntos() {
    try {
        const { data } = await NA_BE.client.from('configuracion').select('clave,valor').in('clave', ['adjuntos.tipos_permitidos', 'adjuntos.tamano_max_mb', 'adjuntos.max_por_mensaje']);
        (data || []).forEach(r => {
            if (r.clave === 'adjuntos.tipos_permitidos') NA_LIMITES.tipos = String(r.valor).split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
            if (r.clave === 'adjuntos.tamano_max_mb') NA_LIMITES.mb = parseFloat(r.valor) || NA_LIMITES.mb;
            if (r.clave === 'adjuntos.max_por_mensaje') NA_LIMITES.max = parseInt(r.valor, 10) || NA_LIMITES.max;
        });
    } catch (e) { /* se usan los valores por defecto */ }
    return NA_LIMITES;
}
/** Valida los archivos elegidos; devuelve un mensaje de error o null. */
function be_validar_adjuntos(archivos) {
    if (archivos.length > NA_LIMITES.max) return 'Puedes adjuntar como máximo ' + NA_LIMITES.max + ' archivo(s) por mensaje.';
    for (const f of archivos) {
        if (!NA_LIMITES.tipos.includes(be_ext(f.name))) return 'El archivo «' + f.name + '» no es de un tipo permitido (' + NA_LIMITES.tipos.join(', ') + ').';
        if (f.size > NA_LIMITES.mb * 1048576) return 'El archivo «' + f.name + '» supera los ' + NA_LIMITES.mb + ' MB.';
    }
    return null;
}
/** Descriptor guardado en el hilo (sin el binario). La ruta se fija ya, antes de subir, para que la novedad quede completa de una vez. */
function be_descriptor_adjunto(novedad_id, file) {
    const limpio = String(file.name).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.\-]+/g, '_').slice(-120);
    const uuid = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));
    return { nombre: file.name, ruta: novedad_id + '/' + uuid + '-' + limpio, tamano: file.size, tipo: file.type || 'application/octet-stream' };
}
/** Sube los archivos DESPUÉS de que la novedad se haya guardado (la política de Storage exige que la novedad exista). */
function be_subir_adjuntos(novedad_id, pares) {
    pares.forEach(({ descriptor: d, file }) => be_encolar('subir el adjunto «' + d.nombre + '»', async () => {
        const { error } = await NA_BE.client.storage.from(NA_BUCKET).upload(d.ruta, file, { contentType: d.tipo, upsert: false });
        if (error) throw error;
        const { error: e2 } = await NA_BE.client.from('novedad_adjunto').insert({
            novedad_id, nombre_archivo: d.nombre, ruta: d.ruta, tamano_bytes: d.tamano, tipo_mime: d.tipo, subido_por: SESSION.usuario });
        if (e2) throw e2;
    }, false));
}
async function be_abrir_adjunto(ruta) {
    // En móviles (sobre todo Safari de iPhone) las pestañas nuevas abiertas tras un await se bloquean o quedan en blanco: allí se abre en la misma pestaña.
    const movil = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const ventana = movil ? null : window.open('', '_blank');
    const { data, error } = await NA_BE.client.storage.from(NA_BUCKET).createSignedUrl(ruta, 120);
    if (error || !data) { if (ventana) ventana.close(); be_aviso('No se pudo abrir el archivo: ' + be_mensaje_error(error), true); return; }
    if (ventana) { try { ventana.opener = null; } catch (e) { /* nada */ } ventana.location.href = data.signedUrl; }
    else window.location.assign(data.signedUrl);   // móvil o pestaña bloqueada: misma pestaña (el botón atrás vuelve a la app)
}
document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('[data-adjunto]');
    if (!a || !NA_BE.activo) return;
    e.preventDefault(); be_abrir_adjunto(a.dataset.adjunto);
});
function be_tamano(b) { return b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB'; }

// ══ Correo ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
/** Pide a la Edge Function «notificar-correo» que envíe el aviso de una novedad. No es crítico: si falla, solo se registra. */
function be_notificar_correo(novedad_id, evento) {
    if (!NA_BE.activo) return;
    be_encolar('enviar el correo de aviso', async () => {
        const { data, error } = await NA_BE.client.functions.invoke('notificar-correo', { body: { novedad_id, evento } });
        if (error) throw await be_error_funcion(error);
        if (data && data.error) throw new Error(data.error);
    }, false);
}
