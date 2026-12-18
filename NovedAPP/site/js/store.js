/* js/store.js — Persistencia y reglas de negocio (equivale a includes/*_store.php, storage.php, visibilidad.php, …).
 *
 * El servidor PHP guardaba JSON en la carpeta storage/. En GitHub Pages no hay servidor: cada «archivo» pasa a ser una clave de
 * localStorage (prefijo novedapp.v1.), sembrada la primera vez desde data/seed.js (los mismos datos del almacén original).
 * Los nombres de función son los mismos que en PHP. Convenciones de traducción:
 *   · arreglo asociativo de PHP → objeto (usuarios, novedades por id…); lista → arreglo
 *   · [bool ok, string mensaje] → arreglo de dos posiciones, igual que en PHP
 */
'use strict';

// ══ Capa de almacenamiento (reemplaza file_get_contents / file_put_contents sobre storage/*.json) ══════════════════════
const NA_DB_PREFIX = 'novedapp.v1.';
const NA_DB_MEM = {};    // respaldo en memoria si localStorage no está disponible (navegación privada, bloqueado…)

const NA_DB_SEMILLA = {
    usuarios: () => NA_SEED.storage_usuarios,
    organizaciones: () => NA_SEED.storage_organizaciones,
    tipologias: () => NA_SEED.storage_tipologias,
    tipos_operacion: () => NA_SEED.storage_tipos_operacion,
    novedades: () => NA_SEED.storage_novedades,
    novedades_custom: () => NA_SEED.storage_novedades_custom,
    notificaciones: () => NA_SEED.storage_notificaciones,
    permisos: () => ({}),
};

function db_ls() { try { return window.localStorage; } catch (e) { return null; } }

/** Lee una colección (copia profunda). Si no existe todavía, la siembra con los datos originales. */
function db_leer(nombre) {
    if (typeof be_activo === 'function' && be_activo()) return be_leer(nombre);   // modo Supabase: lee de la caché del servidor
    const k = NA_DB_PREFIX + nombre, ls = db_ls();
    let raw = null;
    try { raw = ls ? ls.getItem(k) : null; } catch (e) { raw = null; }
    if (raw === null && NA_DB_MEM[k] !== undefined) raw = NA_DB_MEM[k];
    let v;
    if (raw === null) {
        v = clone((NA_DB_SEMILLA[nombre] || (() => ({})))());
        db_escribir(nombre, v);
    } else {
        try { v = JSON.parse(raw); } catch (e) { v = clone((NA_DB_SEMILLA[nombre] || (() => ({})))()); }
    }
    if (Array.isArray(v) && v.length === 0 && ['usuarios', 'novedades', 'novedades_custom', 'notificaciones', 'permisos'].includes(nombre)) v = {};
    return v;
}
function db_escribir(nombre, valor) {
    if (typeof be_activo === 'function' && be_activo()) return be_escribir(nombre, valor);   // modo Supabase: envía solo lo que cambió
    const k = NA_DB_PREFIX + nombre, raw = JSON.stringify(valor), ls = db_ls();
    NA_DB_MEM[k] = raw;
    try { if (ls) ls.setItem(k, raw); } catch (e) { /* cuota o bloqueo: queda en memoria durante la sesión */ return false; }
    return true;
}
/** Borra todo lo guardado por la aplicación y vuelve a los datos de demostración. */
function db_restablecer() {
    const ls = db_ls();
    try {
        if (ls) Object.keys(ls).filter(k => k.startsWith(NA_DB_PREFIX)).forEach(k => ls.removeItem(k));
        window.sessionStorage.clear();
    } catch (e) { /* nada */ }
    Object.keys(NA_DB_MEM).forEach(k => delete NA_DB_MEM[k]);
}

/** El objeto es «vacío» según PHP empty(): '', '0', 0, null, undefined, false, [] */
function empty_(v) {
    if (v === undefined || v === null || v === '' || v === '0' || v === 0 || v === false) return true;
    if (Array.isArray(v)) return v.length === 0;
    return false;
}

// ══ SHA-256 síncrono (reemplaza password_hash / password_verify en cuentas creadas o con clave cambiada) ══════════════
function sha256_hex(msg) {
    const K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
        0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
        0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
        0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
    const bytes = Array.from(new TextEncoder().encode(msg));
    const bitLen = bytes.length * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    for (let i = 7; i >= 0; i--) bytes.push(i >= 4 ? 0 : (bitLen >>> (i * 8)) & 0xff);
    let H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    const rotr = (x, n) => (x >>> n) | (x << (32 - n));
    for (let o = 0; o < bytes.length; o += 64) {
        const w = new Array(64);
        for (let i = 0; i < 16; i++) w[i] = (bytes[o + 4 * i] << 24) | (bytes[o + 4 * i + 1] << 16) | (bytes[o + 4 * i + 2] << 8) | bytes[o + 4 * i + 3];
        for (let i = 16; i < 64; i++) {
            const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3), s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
            w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
        }
        let [a, b, c, d, e, f, g, hh] = H;
        for (let i = 0; i < 64; i++) {
            const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25), ch = (e & f) ^ (~e & g), t1 = (hh + S1 + ch + K[i] + w[i]) | 0;
            const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22), mj = (a & b) ^ (a & c) ^ (b & c), t2 = (S0 + mj) | 0;
            hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
        }
        H = [(H[0] + a) | 0, (H[1] + b) | 0, (H[2] + c) | 0, (H[3] + d) | 0, (H[4] + e) | 0, (H[5] + f) | 0, (H[6] + g) | 0, (H[7] + hh) | 0];
    }
    return H.map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
}
function password_hash(clave) {
    const sal = Array.from(crypto.getRandomValues(new Uint8Array(8))).map(b => b.toString(16).padStart(2, '0')).join('');
    return 's256$' + sal + '$' + sha256_hex(sal + clave);
}
function password_verify(clave, hash) {
    const p = String(hash).split('$');
    return p[0] === 's256' && p.length === 3 && sha256_hex(p[1] + clave) === p[2];
}

// ══ usuarios_store.php ═════════════════════════════════════════════════════════════════════════════════════════════════
/** Permisos de la aplicación (antes llamados "Rol"). */
const PERMISOS_SISTEMA = {
    administrador: { label: 'Administrador', desc: 'Acceso total al sistema y a la parametrización.' },
    torre_control: { label: 'Torre de Control', desc: 'Visualización global y gestión de alertas. Parametriza solo si el administrador se lo otorga.' },
    gestor: { label: 'Gestor / Respondiente', desc: 'Responde y gestiona novedades en el flujo de conversación.' },
    reportante: { label: 'Reportante', desc: 'Crea novedades y hace seguimiento a las de su organización, en las sedes que tiene asignadas.' },
};

function usuarios_escribir(todos) { _SEDES_RESTR = Object.create(null); return db_escribir('usuarios', todos); }

function usuarios_normalizar(u) {
    return Object.assign({ rol_organizacional: '', puede_parametrizar: false, activo: true, tipo_actor: '', organizacion: '', fecha_creacion: '', correo: '' }, u);
}
/** Todos los usuarios, clave = nombre de usuario. */
function usuarios_todos() {
    const t = db_leer('usuarios'), r = {};
    Object.keys(t).forEach(k => { r[k] = usuarios_normalizar(t[k]); });
    return r;
}
function usuarios_obtener(usuario) { return usuarios_todos()[usuario] || null; }

/** Sigla de un usuario ERC «SIGLA-NOMBRE» (prefijo antes del guion, en mayúsculas). Las cuentas de empresa («BV») son su propia sigla. */
function sigla_de_usuario(texto) {
    const t = String(texto || '').trim().toUpperCase();
    return t.indexOf('-') > 0 ? t.slice(0, t.indexOf('-')) : t;
}
/**
 * Primer filtro del inicio de sesión: a qué empresa pertenece la sigla escrita. Solo aplica con cuentas de ERC (traen «sigla»);
 * devuelve null si no hay cuentas de ERC (demo, Supabase) para no estorbar. Respuesta: {sigla, conocida, organizacion, tipos, n}.
 */
function login_filtro_sigla(texto) {
    const sigla = sigla_de_usuario(texto);
    if (!sigla) return { sigla: '', conocida: false, vacio: true };
    // Las cuentas propias de NovedApp (admin, torre_control, gestores de demostración) no llevan sigla de empresa: no se filtran.
    const t = String(texto || '').trim().toLowerCase(), existente = usuarios_obtener(t);
    if (existente && !existente.sigla) return null;
    if (t.indexOf('-') < 0 && !existente && !sedes_buscar_sigla(sigla)) return null;   // sin prefijo y sin cuenta: lo dirá «Usuario no encontrado»
    const hit = sedes_buscar_sigla(sigla);
    if (hit) {
        return { sigla, conocida: true, organizacion: hit.org.nombre, tipos: [hit.org.tipo_actor], n: 0, provisional: false, sede: hit.sede ? hit.sede.nombre : '', sedes: (hit.org.sedes || []).length };
    }
    const todos = usuarios_todos();
    const de_erc = Object.values(todos).filter(u => u && u.sigla);
    if (!de_erc.length && !organizaciones_todas().some(o => o.sigla)) return null;
    const mias = de_erc.filter(u => String(u.sigla).toUpperCase() === sigla);
    if (!mias.length) return { sigla, conocida: false };
    const orgs = Array.from(new Set(mias.map(u => u.organizacion).filter(Boolean)));
    const tipos = Array.from(new Set(mias.map(u => u.tipo_actor).filter(Boolean)));
    const prov = orgs.length === 1 && /\(por asignar\)$/.test(orgs[0]);
    return { sigla, conocida: true, organizacion: orgs[0] || '', varias: orgs.length > 1, tipos, n: mias.length, provisional: prov };
}
/**
 * Conductores (cuentas de ERC) de una transportadora OTT. Se enlazan por la sigla de la cuenta (BV → BV-…) y, si la cuenta no
 * tiene sigla, por el nombre de la organización. Devuelve solo los activos, ordenados por nombre.
 */
function conductores_de_ott(usuario) {
    const todos = usuarios_todos(), ott = todos[usuario];
    if (!ott) return [];
    const sigla = String(ott.sigla || '').toUpperCase(), org = String(ott.organizacion || '').trim().toUpperCase();
    return Object.keys(todos).map(k => Object.assign({ usuario: k }, todos[k]))
        .filter(u => u.tipo_actor === 'CONDUCTOR' && !empty_(u.activo) &&
            (sigla ? String(u.sigla || '').toUpperCase() === sigla : (org && String(u.organizacion || '').trim().toUpperCase() === org)))
        .sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es'))
        .map(u => ({ usuario: u.usuario, nombre: u.nombre, cedula: u.cedula || '', telefono: u.telefono || '' }));
}
/** Comprueba la contraseña contra hash o, en cuentas sembradas, contra el texto original. */
function usuarios_clave_valida(u, clave) {
    if (u.password_hash) return password_verify(clave, u.password_hash);
    return u.password !== undefined && String(u.password) === clave;
}
function _texto_historial() {
    return ['novedades', 'notificaciones', 'novedades_custom'].map(n => JSON.stringify(db_leer(n))).join('');
}
/** ¿El nombre de usuario aparece en novedades o notificaciones guardadas? (impide renombrarlo) */
function usuarios_tiene_historial(usuario) { return _texto_historial().indexOf(JSON.stringify(usuario)) !== -1; }
function usuarios_administradores_activos(todos) {
    return Object.values(todos).filter(u => u.perfil === 'administrador' && u.activo).length;
}
function usuarios_validar_clave_nueva(clave) {
    if (mb_strlen(clave) < 6) return 'La contraseña debe tener al menos 6 caracteres.';
    if (mb_strlen(clave) > 72) return 'La contraseña no puede superar los 72 caracteres.';
    return null;
}
const _fechaHoraSeg = () => date('Y-m-d H:i:s');

/**
 * Crea (original = null) o actualiza un usuario. $in: usuario, nombre, rol_organizacional, tipo_actor, organizacion, perfil,
 * puede_parametrizar, password (solo al crear). Devuelve [ok, mensaje].
 */
function usuarios_guardar(inp, original, quien_edita) {
    const es_admin = (quien_edita.perfil || '') === 'administrador';
    const usuario = trim(inp.usuario);
    const nombre = trim(String(inp.nombre ?? '').replace(/\s+/g, ' '));
    const cargo = trim(String(inp.rol_organizacional ?? '').replace(/\s+/g, ' '));
    const actor = trim(inp.tipo_actor);
    const org = trim(inp.organizacion);
    const correo = trim(inp.correo ?? '').toLowerCase();
    let perfil = String(inp.perfil ?? '');
    if (perfil === '' && !es_admin && original !== null) {
        perfil = String((usuarios_obtener(original) || {}).perfil || '');   // el select va deshabilitado para quien no es administrador
    }
    if (!/^[a-z0-9._-]{3,30}$/.test(usuario)) return [false, 'El usuario debe tener entre 3 y 30 caracteres: minúsculas, números, punto, guion o guion bajo.'];
    if (mb_strlen(nombre) < 3 || mb_strlen(nombre) > 80) return [false, 'El nombre debe tener entre 3 y 80 caracteres.'];
    if (mb_strlen(cargo) > 80) return [false, 'El rol en la empresa no puede superar los 80 caracteres.'];
    if (actor === '') return [false, 'Selecciona el tipo de actor.'];
    if (org === '') return [false, 'Selecciona la organización o finca.'];
    if (!PERMISOS_SISTEMA[perfil]) return [false, 'Selecciona los permisos del sistema.'];
    if (correo !== '' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) return [false, 'El correo no tiene un formato válido.'];
    if (correo.length > 200) return [false, 'El correo no puede superar los 200 caracteres.'];
    // Sedes con acceso (de la organización elegida). Todas o ninguna marcada = todas, también las que se agreguen después.
    let sedes = null;
    if (inp.sedes_form !== undefined) {
        const lista = Array.isArray(inp.sedes) ? inp.sedes : (inp.sedes && typeof inp.sedes === 'object' ? Object.values(inp.sedes) : (inp.sedes ? [inp.sedes] : []));
        const validas = sedes_de_organizacion(actor, org, true).map(x => x.codigo);
        const elegidas = array_unique(lista.map(x => String(x).trim().toUpperCase()).filter(Boolean));
        if (elegidas.some(c => !validas.includes(c))) return [false, 'Una de las sedes elegidas no pertenece a la organización.'];
        sedes = (elegidas.length === 0 || elegidas.length >= validas.length) ? [] : elegidas;
    }
    // «Actor»: sigla de la empresa en ERC (opcional). Se guarda aparte de `sigla`, que usa el filtro de inicio de sesión de las cuentas de ERC.
    const actor_sigla = trim(String(inp.sigla ?? '')).replace(/\s+/g, ' ');
    if (mb_strlen(actor_sigla) > 30) return [false, 'La sigla del actor no puede superar los 30 caracteres.'];
    const cedula = trim(String(inp.cedula ?? '')).replace(/[\s.]/g, '');
    if (cedula !== '' && !/^[0-9A-Za-z-]{5,20}$/.test(cedula)) return [false, 'La cédula debe tener entre 5 y 20 caracteres (solo números, sin puntos ni espacios).'];

    const todos = usuarios_todos();
    const previo = original !== null ? (todos[original] || null) : null;
    if (original !== null && !previo) return [false, 'El usuario no existe.'];
    if (usuario !== original && todos[usuario]) return [false, `El usuario «${usuario}» ya existe.`];

    if (!es_admin) {
        // Quien parametriza sin ser administrador no puede tocar permisos ni cuentas privilegiadas.
        if (previo && ['administrador', 'torre_control'].includes(previo.perfil)) return [false, 'Solo un administrador puede editar cuentas de administrador o torre de control.'];
        if (['administrador', 'torre_control'].includes(perfil)) return [false, 'Solo un administrador puede asignar esos permisos del sistema.'];
    }
    const parametriza = perfil_admite_cuenta(perfil) && !empty_(inp.puede_parametrizar);
    if (previo && es_admin) {
        if (previo.perfil === 'administrador' && perfil !== 'administrador' && usuarios_administradores_activos(todos) <= 1 && previo.activo) {
            return [false, 'Debe quedar al menos un administrador activo.'];
        }
    }
    if (previo && usuario !== original && usuarios_tiene_historial(original)) {
        return [false, 'No se puede cambiar el nombre de usuario: ya tiene novedades o notificaciones asociadas.'];
    }
    if (previo === null) {
        const err = usuarios_validar_clave_nueva(String(inp.password ?? ''));
        if (err) return [false, err];
        todos[usuario] = {
            password_hash: password_hash(String(inp.password)),
            _clave: String(inp.password),   // transitoria: en modo Supabase viaja a la Edge Function y no se guarda
            correo, cedula, sedes: sedes || [],
            nombre, rol_organizacional: cargo, perfil, tipo_actor: actor, organizacion: org, activo: true,
            puede_parametrizar: parametriza, fecha_creacion: _fechaHoraSeg(),
        };
        if (actor_sigla !== '') todos[usuario].actor_sigla = actor_sigla;
        return usuarios_escribir(todos) ? [true, `Usuario «${usuario}» creado correctamente.`] : [false, 'No se pudo guardar el cambio en el navegador.'];
    }
    const nuevo = Object.assign({}, previo);
    nuevo.nombre = nombre; nuevo.rol_organizacional = cargo; nuevo.tipo_actor = actor; nuevo.organizacion = org; nuevo.correo = correo;
    if ('cedula' in inp) nuevo.cedula = cedula;
    if ('sigla' in inp) { if (actor_sigla !== '') nuevo.actor_sigla = actor_sigla; else delete nuevo.actor_sigla; }   // el select va deshabilitado sin tipo de actor: entonces no llega y se conserva
    if (sedes !== null) nuevo.sedes = sedes;
    else if (previo.organizacion !== org || previo.tipo_actor !== actor) nuevo.sedes = [];   // cambió de organización: las sedes anteriores ya no aplican
    if (es_admin) { nuevo.perfil = perfil; nuevo.puede_parametrizar = parametriza; }
    if (usuario !== original) { delete todos[original]; nuevo._original = original; }   // _original: la Edge Function renombra la cuenta de Auth
    todos[usuario] = nuevo;
    return usuarios_escribir(todos) ? [true, `Usuario «${usuario}» actualizado correctamente.`] : [false, 'No se pudo guardar el cambio en el navegador.'];
}
function usuarios_cambiar_password(usuario, clave, quien_edita) {
    const todos = usuarios_todos();
    if (!todos[usuario]) return [false, 'El usuario no existe.'];
    if ((quien_edita.perfil || '') !== 'administrador' && ['administrador', 'torre_control'].includes(todos[usuario].perfil)) {
        return [false, 'Solo un administrador puede cambiar la contraseña de esta cuenta.'];
    }
    const err = usuarios_validar_clave_nueva(clave);
    if (err) return [false, err];
    todos[usuario].password_hash = password_hash(clave);
    todos[usuario]._clave = clave;    // transitoria: en modo Supabase la aplica la Edge Function
    delete todos[usuario].password;   // deja de existir la clave en texto plano
    return usuarios_escribir(todos) ? [true, `Contraseña de «${usuario}» actualizada.`] : [false, 'No se pudo guardar el cambio.'];
}
function usuarios_cambiar_estado(usuario, quien_edita) {
    const todos = usuarios_todos();
    if (!todos[usuario]) return [false, 'El usuario no existe.'];
    const u = todos[usuario];
    if (usuario === (quien_edita.usuario || '')) return [false, 'No puedes inactivar tu propia cuenta.'];
    if ((quien_edita.perfil || '') !== 'administrador' && ['administrador', 'torre_control'].includes(u.perfil)) {
        return [false, 'Solo un administrador puede cambiar el estado de esta cuenta.'];
    }
    if (u.activo && u.perfil === 'administrador' && usuarios_administradores_activos(todos) <= 1) {
        return [false, 'Debe quedar al menos un administrador activo.'];
    }
    todos[usuario].activo = !u.activo;
    const txt = todos[usuario].activo ? 'activado' : 'inactivado';
    return usuarios_escribir(todos) ? [true, `Usuario «${usuario}» ${txt}.`] : [false, 'No se pudo guardar el cambio.'];
}
/** Si cambia el nombre de una organización, actualiza el texto guardado en sus usuarios. */
/** Al renombrar o cambiar de tipo una organización, sus novedades pasan al nombre y tipo nuevos (para que su gente siga viéndolas). */
function novedades_renombrar_organizacion(tipo_antes, antes, tipo_nuevo, despues) {
    const todas = storage_leer_novedades(); let n = 0;
    Object.keys(todas).forEach(k => {
        const x = todas[k];
        if (x && x.organizacion === antes && (!x.tipo_actor_reportante || x.tipo_actor_reportante === tipo_antes)) { x.organizacion = despues; if (x.tipo_actor_reportante) x.tipo_actor_reportante = tipo_nuevo; n++; }
    });
    if (n) db_escribir('novedades', todas);
    return n;
}
function usuarios_renombrar_organizacion(tipo_actor, antes, despues) {
    const todos = usuarios_todos(); let n = 0;
    Object.keys(todos).forEach(k => {
        const u = todos[k];
        if (u.tipo_actor === tipo_actor && u.organizacion === antes) { todos[k].organizacion = despues; n++; }
    });
    if (n) usuarios_escribir(todos);
    return n;
}
/** Nombres de usuario que aparecen en novedades o notificaciones (no se pueden renombrar). */
function usuarios_con_historial(nombres) {
    const texto = _texto_historial();
    return nombres.filter(n => texto.indexOf(JSON.stringify(n)) !== -1);
}

// ══ permisos_store.php ═════════════════════════════════════════════════════════════════════════════════════════════════
const PERFILES_TODOS = ['administrador', 'torre_control', 'gestor', 'reportante'];
const CAPACIDADES_GRUPOS = { menu: 'Pestañas del menú', nov: 'Novedades', param: 'Parametrización (por sección)' };
const CAPACIDADES = {
    ver_dashboard: { grupo: 'menu', tipo: 'bool', label: 'Ver el tablero (Panel de Novedades / Mis Novedades)', desc: 'Muestra la pestaña del tablero propio de su permiso y permite abrirla.' },
    crear_novedades: { grupo: 'menu', tipo: 'bool', label: 'Crear novedades (pestaña «+ Nueva Novedad»)', desc: 'Muestra la pestaña y permite registrar novedades nuevas.' },
    ver_todas: { grupo: 'nov', tipo: 'bool', label: 'Ver todas las novedades', desc: 'Ve y exporta las novedades de todos, no solo las propias o dirigidas a su actor.' },
    reportar_cualquiera: { grupo: 'nov', tipo: 'bool', label: 'Reportar cualquier tipo de novedad', desc: 'Al registrar una novedad ve todos los tipos, sin el filtro por actor reportante.' },
    responder: { grupo: 'nov', tipo: 'bool', label: 'Responder en la conversación', desc: 'Responde las novedades dirigidas a su actor (o a cualquiera, si además tiene «Responder cualquier novedad»).' },
    responder_todas: { grupo: 'nov', tipo: 'bool', label: 'Responder cualquier novedad', desc: 'Amplía «Responder» y «Cambiar estado» a novedades de cualquier actor.' },
    cambiar_estado: { grupo: 'nov', tipo: 'bool', label: 'Cambiar el estado / resolver', desc: 'Marca novedades como resueltas y cambia su estado (solo en las que puede responder).' },
    param_operaciones: { grupo: 'param', tipo: 'nivel', label: 'Tipos de Operación', desc: '' },
    param_tipologias: { grupo: 'param', tipo: 'nivel', label: 'Tipologías', desc: '' },
    param_novedades: { grupo: 'param', tipo: 'nivel', label: 'Tipos de Novedad', desc: '' },
    param_usuarios: { grupo: 'param', tipo: 'nivel', label: 'Usuarios', desc: '' },
    param_organizaciones: { grupo: 'param', tipo: 'nivel', label: 'Fincas y Organizaciones', desc: '' },
    param_permisos: { grupo: 'param', tipo: 'nivel', label: 'Permisos', desc: '' },
};
/** Secciones de Parametrización → clave de capacidad. */
const PARAM_SECCIONES = {
    operaciones: 'param_operaciones', tipologias: 'param_tipologias', novedades: 'param_novedades',
    usuarios: 'param_usuarios', organizaciones: 'param_organizaciones', permisos: 'param_permisos',
};
const NIVELES = { ninguno: 0, ver: 1, editar: 2 };
/** «Según cuenta» (marca «puede parametrizar» por usuario) está disponible para todos los permisos salvo Administrador, que ya edita todo. */
function perfil_admite_cuenta(perfil) { return !!perfil && perfil !== 'administrador'; }

/** Valores por defecto = comportamiento original. */
function permisos_defecto(perfil) {
    const niv = n => { const r = {}; Object.values(PARAM_SECCIONES).forEach(c => { r[c] = n; }); return r; };
    switch (perfil) {
        case 'administrador':
            return Object.assign({ ver_dashboard: true, crear_novedades: true, ver_todas: true, reportar_cualquiera: true, responder: true, responder_todas: true, cambiar_estado: true }, niv('editar'));
        case 'torre_control':
            return Object.assign({ ver_dashboard: true, crear_novedades: true, ver_todas: true, reportar_cualquiera: true, responder: true, responder_todas: true, cambiar_estado: true }, niv('cuenta'));
        case 'gestor':
            return Object.assign({ ver_dashboard: true, crear_novedades: true, ver_todas: false, reportar_cualquiera: false, responder: true, responder_todas: false, cambiar_estado: true }, niv('ninguno'));
        default: // reportante
            return Object.assign({ ver_dashboard: true, crear_novedades: true, ver_todas: false, reportar_cualquiera: false, responder: false, responder_todas: false, cambiar_estado: false }, niv('ninguno'));
    }
}
/** Capacidades que no se pueden quitar (evitan que el sistema quede sin acceso de administración). */
const CAPACIDADES_PROTEGIDAS = { administrador: { ver_dashboard: true, param_usuarios: 'editar', param_permisos: 'editar' } };

function permisos_leer_archivo() { const d = db_leer('permisos'); return d && typeof d === 'object' ? d : {}; }

/** Capacidades efectivas (en bruto) de un permiso: defecto + lo guardado + protegidas. Puede incluir 'cuenta'. */
function permisos_capacidades(perfil) {
    const cache = permisos_leer_archivo();
    const res = permisos_defecto(perfil);
    const guardadas = (cache[perfil] && cache[perfil].capacidades) || {};
    Object.keys(CAPACIDADES).forEach(clave => {
        const def = CAPACIDADES[clave];
        if (!(clave in guardadas)) return;
        const v = guardadas[clave];
        if (def.tipo === 'bool') res[clave] = !!v;
        else if (v in NIVELES || (v === 'cuenta' && perfil_admite_cuenta(perfil))) res[clave] = v;
    });
    Object.entries(CAPACIDADES_PROTEGIDAS[perfil] || {}).forEach(([c, v]) => { res[c] = v; });
    return res;
}
/** ¿El permiso tiene la capacidad booleana? */
function permisos_tiene(perfil, capacidad) { return permisos_capacidades(perfil)[capacidad] === true; }
/** Nivel efectivo de una sección para una cuenta: resuelve el modo 'cuenta' con la marca individual. */
function permisos_nivel(perfil, capacidad, marca_cuenta) {
    const v = permisos_capacidades(perfil)[capacidad] ?? 'ninguno';
    if (v === 'cuenta') return marca_cuenta ? 'editar' : 'ninguno';
    return v in NIVELES ? v : 'ninguno';
}
/** Rango comparable de un valor de capacidad (para «no otorgar más de lo que se tiene»). */
function permisos_rango(valor, marca_cuenta) {
    if (valor === true) return 1;
    if (valor === false) return 0;
    if (valor === 'cuenta') return marca_cuenta ? 2 : 0;
    return NIVELES[valor] ?? 0;
}
function permisos_meta(perfil) {
    const d = permisos_leer_archivo();
    return { por: (d[perfil] && d[perfil].actualizado_por) || '', en: (d[perfil] && d[perfil].actualizado_en) || '' };
}
/** Guarda las capacidades de un permiso. $editor = {perfil, usuario, marca}. $entrada = {clave: valor} llegado del formulario. */
function permisos_guardar(perfil, entrada, editor) {
    if (!PERMISOS_SISTEMA[perfil]) return [false, 'El permiso no existe.'];
    const perfil_editor = editor.perfil || '';
    const marca = !empty_(editor.marca);
    const es_admin = perfil_editor === 'administrador';
    if (!es_admin && ['administrador', 'torre_control'].includes(perfil)) {
        return [false, 'Solo un administrador puede modificar los permisos Administrador y Torre de Control.'];
    }
    const mias = permisos_capacidades(perfil_editor);
    const actual = permisos_capacidades(perfil);
    const nuevas = {};
    Object.keys(CAPACIDADES).forEach(clave => {
        const def = CAPACIDADES[clave];
        let v;
        if (def.tipo === 'bool') v = String(entrada[clave] ?? '0') === '1';
        else {
            const raw = String(entrada[clave] ?? 'ninguno');
            v = raw in NIVELES ? raw : ((raw === 'cuenta' && perfil_admite_cuenta(perfil)) ? 'cuenta' : 'ninguno');
        }
        if (clave in (CAPACIDADES_PROTEGIDAS[perfil] || {})) v = CAPACIDADES_PROTEGIDAS[perfil][clave];
        // Nadie concede (ni retira) más de lo que su propio permiso tiene: se conserva el valor actual.
        if (!es_admin && permisos_rango(v) !== permisos_rango(actual[clave])
            && (permisos_rango(v) > permisos_rango(mias[clave] ?? false, marca) || permisos_rango(actual[clave]) > permisos_rango(mias[clave] ?? false, marca))) {
            nuevas[clave] = actual[clave];
            return;
        }
        nuevas[clave] = v;
    });
    const d = permisos_leer_archivo();
    d[perfil] = { capacidades: nuevas, actualizado_por: editor.usuario || '', actualizado_en: _fechaHoraSeg() };
    if (!db_escribir('permisos', d)) return [false, 'No se pudo guardar el archivo de permisos.'];
    return [true, `Permiso «${PERMISOS_SISTEMA[perfil].label}» actualizado. Se aplica en la siguiente petición de cada usuario.`];
}

// ══ tipologias.php ═════════════════════════════════════════════════════════════════════════════════════════════════════
function tipologias_escribir(lista) { return db_escribir('tipologias', lista); }
function tipologias_todas() { const l = db_leer('tipologias'); return Array.isArray(l) ? l : []; }
function tipologias_activas() { return tipologias_todas().filter(t => parseInt(t.estado ?? 0, 10) === 1); }
function tipologias_obtener(id) { return tipologias_todas().find(t => parseInt(t.id, 10) === id) || null; }
/** Texto "SST — Salud y Seguridad" para mostrar; si el código ya no existe, devuelve el código. */
function tipologias_etiqueta(codigo) {
    const t = tipologias_todas().find(x => x.codigo === codigo);
    return t ? t.codigo + ' — ' + t.nombre : codigo;
}
/** Tipologías de un tipo de novedad o novedad: acepta el formato nuevo (lista) y el antiguo (una sola). */
function novedad_tipologias(n) {
    const lista = n.tipologias;
    if (Array.isArray(lista) && lista.length) return array_unique(lista.map(String).filter(x => x !== ''));
    const una = String(n.tipologia ?? '');
    return una !== '' ? [una] : [];
}
/** Cuántos tipos de novedad y novedades registradas usan este código. */
function tipologias_en_uso(codigo) {
    let usos = 0;
    ['novedades', 'novedades_custom'].forEach(nombre => {
        Object.values(db_leer(nombre)).forEach(n => { if (n && typeof n === 'object' && novedad_tipologias(n).includes(codigo)) usos++; });
    });
    return usos;
}
function _maxId(lista) { return lista.reduce((m, x) => Math.max(m, parseInt(x.id, 10) || 0), 0); }

/** Crea (id = null) o actualiza. Devuelve [ok, mensaje]. */
function tipologias_guardar(inp, id) {
    id = id === undefined ? null : id;
    const codigo = trim(inp.codigo).toUpperCase();
    const nombre = trim(String(inp.nombre ?? '').replace(/\s+/g, ' '));
    const desc = trim(inp.descripcion);
    const estado = String(inp.estado ?? '1') === '0' ? 0 : 1;
    if (!/^[A-Z0-9_]{2,10}$/.test(codigo)) return [false, 'La sigla debe tener entre 2 y 10 caracteres: letras, números o guion bajo (ej. SST).'];
    if (mb_strlen(nombre) < 3 || mb_strlen(nombre) > 60) return [false, 'El nombre debe tener entre 3 y 60 caracteres.'];
    if (mb_strlen(desc) > 300) return [false, 'La descripción no puede superar los 300 caracteres.'];
    const lista = tipologias_todas();
    let previo = null;
    for (const t of lista) {
        if (id !== null && parseInt(t.id, 10) === id) { previo = t; continue; }
        if (strcasecmp(t.codigo, codigo) === 0) return [false, `Ya existe una tipología con la sigla ${codigo}.`];
        if (mb_strtolower(t.nombre) === mb_strtolower(nombre)) return [false, `Ya existe una tipología llamada «${nombre}».`];
    }
    if (id !== null && !previo) return [false, 'La tipología no existe.'];
    if (id === null) {
        lista.push({ id: _maxId(lista) + 1, codigo, nombre, descripcion: desc, estado, fecha_creacion: _fechaHoraSeg() });
        return tipologias_escribir(lista) ? [true, `Tipología «${nombre}» creada correctamente.`] : [false, 'No se pudo guardar el cambio.'];
    }
    if (codigo !== previo.codigo && tipologias_en_uso(previo.codigo) > 0) {
        return [false, `No se puede cambiar la sigla de ${previo.codigo}: ya la usan tipos de novedad o novedades registradas. Puedes editar el nombre y la descripción.`];
    }
    if (estado === 0 && parseInt(previo.estado, 10) === 1 && tipologias_activas().length <= 1) return [false, 'Debe quedar al menos una tipología activa.'];
    for (const t of lista) {
        if (parseInt(t.id, 10) !== id) continue;
        t.codigo = codigo; t.nombre = nombre; t.descripcion = desc; t.estado = estado;
        break;
    }
    return tipologias_escribir(lista) ? [true, `Tipología «${nombre}» actualizada correctamente.`] : [false, 'No se pudo guardar el cambio.'];
}
function tipologias_cambiar_estado(id) {
    const lista = tipologias_todas();
    for (const t of lista) {
        if (parseInt(t.id, 10) !== id) continue;
        if (parseInt(t.estado, 10) === 1 && tipologias_activas().length <= 1) return [false, 'Debe quedar al menos una tipología activa.'];
        t.estado = parseInt(t.estado, 10) === 1 ? 0 : 1;
        const texto = t.estado === 1 ? 'activada' : 'inactivada';
        return tipologias_escribir(lista) ? [true, `«${t.nombre}» fue ${texto}.`] : [false, 'No se pudo guardar el cambio.'];
    }
    return [false, 'La tipología no existe.'];
}
/** Elimina solo si ningún tipo de novedad ni novedad la usa. */
function tipologias_eliminar(id) {
    const t = tipologias_obtener(id);
    if (!t) return [false, 'La tipología no existe.'];
    if (parseInt(t.estado, 10) === 1 && tipologias_activas().length <= 1) return [false, 'Debe quedar al menos una tipología activa.'];
    const usos = tipologias_en_uso(t.codigo);
    if (usos > 0) return [false, `No se puede eliminar «${t.nombre}»: la usan ${usos} tipo(s) de novedad o novedad(es). Inactívala para ocultarla sin perder el historial.`];
    return tipologias_escribir(tipologias_todas().filter(x => parseInt(x.id, 10) !== id)) ? [true, `«${t.nombre}» fue eliminada.`] : [false, 'No se pudo guardar el cambio.'];
}

// ══ tipos_operacion.php ════════════════════════════════════════════════════════════════════════════════════════════════
function tipos_operacion_escribir(lista) { return db_escribir('tipos_operacion', lista); }
function tipos_operacion_todos() { const l = db_leer('tipos_operacion'); return Array.isArray(l) ? l : []; }
function tipos_operacion_activos() { return tipos_operacion_todos().filter(t => parseInt(t.estado ?? 0, 10) === 1); }
function tipos_operacion_obtener(id) { return tipos_operacion_todos().find(t => parseInt(t.id, 10) === id) || null; }
/** Mapa clave => nombre (incluye inactivos, para mostrar datos históricos). */
function tipos_operacion_nombres() { const m = {}; tipos_operacion_todos().forEach(t => { m[t.clave] = t.nombre; }); return m; }
/** Activos + el seleccionado actualmente aunque esté inactivo (para no perder un filtro vigente). */
function tipos_operacion_para_filtro(seleccionada) {
    seleccionada = seleccionada || '';
    const lista = tipos_operacion_activos();
    if (seleccionada !== '' && !lista.some(t => t.clave === seleccionada)) {
        const t = tipos_operacion_todos().find(x => x.clave === seleccionada);
        if (t) lista.push(t);
    }
    return lista;
}
function tipos_operacion_slug(texto) {
    let t = String(texto).replace(/[áàä]/gi, 'a').replace(/[éèë]/gi, 'e').replace(/[íìï]/gi, 'i').replace(/[óòö]/gi, 'o').replace(/[úùü]/gi, 'u').replace(/ñ/gi, 'n');
    t = t.replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '').toLowerCase();
    return t !== '' ? t : 'operacion';
}
/** Cuántas novedades (registradas o parametrizadas) usan esta clave. */
function tipos_operacion_en_uso(clave) {
    let usos = 0;
    ['novedades', 'novedades_custom'].forEach(nombre => {
        Object.values(db_leer(nombre)).forEach(n => {
            if (n && typeof n === 'object') {
                const ops = n.tipo_operacion;
                if ((Array.isArray(ops) ? ops : (ops ? [ops] : [])).includes(clave)) usos++;
            }
        });
    });
    return usos;
}
function tipos_operacion_guardar(inp, id) {
    id = id === undefined ? null : id;
    const codigo = trim(inp.codigo).toUpperCase();
    const nombre = trim(String(inp.nombre ?? '').replace(/\s+/g, ' '));
    const desc = trim(inp.descripcion);
    const estado = String(inp.estado ?? '1') === '0' ? 0 : 1;
    if (!/^[A-Z0-9_]{2,10}$/.test(codigo)) return [false, 'La sigla debe tener entre 2 y 10 caracteres: letras, números o guion bajo (ej. EXP).'];
    if (mb_strlen(nombre) < 3 || mb_strlen(nombre) > 60) return [false, 'El nombre debe tener entre 3 y 60 caracteres.'];
    if (mb_strlen(desc) > 300) return [false, 'La descripción no puede superar los 300 caracteres.'];
    const lista = tipos_operacion_todos();
    for (const t of lista) {
        if (id !== null && parseInt(t.id, 10) === id) continue;
        if (strcasecmp(t.codigo, codigo) === 0) return [false, `Ya existe un tipo de operación con la sigla ${codigo}.`];
        if (mb_strtolower(t.nombre) === mb_strtolower(nombre)) return [false, `Ya existe un tipo de operación llamado «${nombre}».`];
    }
    if (id === null) {
        const claves = lista.map(t => t.clave);
        const base = tipos_operacion_slug(nombre); let clave = base;
        for (let i = 2; claves.includes(clave); i++) clave = base + '_' + i;
        lista.push({ id: _maxId(lista) + 1, codigo, clave, nombre, descripcion: desc, estado, fecha_creacion: _fechaHoraSeg() });
        return tipos_operacion_escribir(lista) ? [true, `Tipo de operación «${nombre}» creado correctamente.`] : [false, 'No se pudo guardar el cambio.'];
    }
    let encontrado = false;
    for (const t of lista) {
        if (parseInt(t.id, 10) !== id) continue;
        if (estado === 0 && parseInt(t.estado, 10) === 1 && tipos_operacion_activos().length <= 1) return [false, 'Debe quedar al menos un tipo de operación activo.'];
        t.codigo = codigo; t.nombre = nombre; t.descripcion = desc; t.estado = estado;
        encontrado = true;
        break;
    }
    if (!encontrado) return [false, 'El tipo de operación no existe.'];
    return tipos_operacion_escribir(lista) ? [true, `Tipo de operación «${nombre}» actualizado correctamente.`] : [false, 'No se pudo guardar el cambio.'];
}
function tipos_operacion_cambiar_estado(id) {
    const lista = tipos_operacion_todos();
    for (const t of lista) {
        if (parseInt(t.id, 10) !== id) continue;
        if (parseInt(t.estado, 10) === 1 && tipos_operacion_activos().length <= 1) return [false, 'Debe quedar al menos un tipo de operación activo.'];
        t.estado = parseInt(t.estado, 10) === 1 ? 0 : 1;
        const texto = t.estado === 1 ? 'activado' : 'inactivado';
        return tipos_operacion_escribir(lista) ? [true, `«${t.nombre}» fue ${texto}.`] : [false, 'No se pudo guardar el cambio.'];
    }
    return [false, 'El tipo de operación no existe.'];
}
function tipos_operacion_eliminar(id) {
    const t = tipos_operacion_obtener(id);
    if (!t) return [false, 'El tipo de operación no existe.'];
    if (parseInt(t.estado, 10) === 1 && tipos_operacion_activos().length <= 1) return [false, 'Debe quedar al menos un tipo de operación activo.'];
    const usos = tipos_operacion_en_uso(t.clave);
    if (usos > 0) return [false, `No se puede eliminar «${t.nombre}»: está en ${usos} novedad(es). Inactívalo para ocultarlo sin perder el historial.`];
    return tipos_operacion_escribir(tipos_operacion_todos().filter(x => parseInt(x.id, 10) !== id)) ? [true, `«${t.nombre}» fue eliminado.`] : [false, 'No se pudo guardar el cambio.'];
}
/** Mapa clave => sigla (el código del tipo de operación: EXP, IMP…), incluye inactivos. */
function tipos_operacion_siglas() { const m = {}; tipos_operacion_todos().forEach(t => { m[t.clave] = t.codigo || String(t.clave).toUpperCase(); }); return m; }
/** Operaciones como HTML ya escapado. Por defecto el nombre completo; con sigla = true la sigla compacta (EXP, IMP…) con el nombre como ayuda. */
function tipos_operacion_etiqueta(claves, sigla) {
    const nombres = tipos_operacion_nombres(), siglas = tipos_operacion_siglas();
    return (claves || []).map(c => {
        const cod = siglas[c] || String(c).toUpperCase();
        const nombre = nombres[c] || cod;
        return sigla ? '<abbr title="' + h(nombre) + '">' + h(cod) + '</abbr>' : h(nombre);
    }).join(', ');
}

// ══ organizaciones_store.php ═══════════════════════════════════════════════════════════════════════════════════════════
function organizaciones_escribir(lista) { _SEDES_RESTR = Object.create(null); return db_escribir('organizaciones', lista); }
function organizaciones_todas() { const l = db_leer('organizaciones'); return Array.isArray(l) ? l : []; }
function organizaciones_obtener(id) { return organizaciones_todas().find(o => parseInt(o.id, 10) === id) || null; }
/** Tipos de actor conocidos (los de las organizaciones + los de los usuarios), ordenados. */
function organizaciones_tipos_actor() {
    const tipos = organizaciones_todas().map(o => o.tipo_actor);
    Object.values(usuarios_todos()).forEach(u => tipos.push(u.tipo_actor));
    return sort_natural_ci(array_unique(tipos.filter(Boolean)));
}
/** Mapa tipo_actor => [organizaciones activas], para el selector dependiente. */
function organizaciones_por_tipo_activas() {
    const mapa = {};
    organizaciones_todas().forEach(o => { if (o.activo) (mapa[o.tipo_actor] = mapa[o.tipo_actor] || []).push({ nombre: o.nombre, ubicacion: o.ubicacion, sigla: o.sigla || '', sedes: (o.sedes || []).filter(x => x.activa !== false) }); });
    return mapa;
}
/** Cómo se ve una organización en pantalla: «SIGLA - Organización» (p. ej. «AFL - Andrés Felipe Lopera Mira»). Sin sigla, solo el nombre. */
function org_etiqueta(nombre, sigla) {
    const n = String(nombre || '').trim(), s = String(sigla || '').trim();
    return s && n ? s + ' - ' + n : n;
}
/** Mapa nombre de organización → sigla (la primera que tenga), para mostrar «SIGLA - Organización» a quien no trae sigla propia. */
function organizaciones_siglas_por_nombre() {
    const m = {};
    organizaciones_todas().forEach(o => { if (o.sigla && !(o.nombre in m)) m[o.nombre] = o.sigla; });
    return m;
}
function organizaciones_guardar(inp, id) {
    id = id === undefined ? null : id;
    const tipo = trim(inp.tipo_actor);
    const nombre = trim(String(inp.nombre ?? '').replace(/\s+/g, ' '));
    const ubi = trim(String(inp.ubicacion ?? '').replace(/\s+/g, ' '));
    const sigla = trim(String(inp.sigla ?? '')).toUpperCase();
    if (sigla !== '' && !/^[A-Z0-9-]{1,10}$/.test(sigla)) return [false, 'La sigla debe tener hasta 10 caracteres: letras, números o guion.'];
    if (tipo === '' || !/^[A-Za-z0-9_]{1,30}$/.test(tipo)) return [false, 'Indica un tipo de actor válido (letras, números o guion bajo).'];
    if (mb_strlen(nombre) < 2 || mb_strlen(nombre) > 100) return [false, 'El nombre debe tener entre 2 y 100 caracteres.'];
    if (mb_strlen(ubi) > 60) return [false, 'La ubicación no puede superar los 60 caracteres.'];
    const lista = organizaciones_todas();
    for (const o of lista) {
        if (id !== null && parseInt(o.id, 10) === id) continue;
        if (o.tipo_actor === tipo && mb_strtolower(o.nombre) === mb_strtolower(nombre) && mb_strtolower(o.ubicacion || '') === mb_strtolower(ubi)) {
            return [false, `Ya existe «${nombre}» con ese tipo de actor y ubicación.`];
        }
    }
    if (sigla !== '' && lista.some(o => (id === null || parseInt(o.id, 10) !== id) && (String(o.sigla || '').toUpperCase() === sigla || (o.sedes || []).some(y => y.codigo === sigla)))) return [false, `La sigla ${sigla} ya la usa otra organización o sede.`];
    // Sedes: llegan como filas (código, nombre, estado). Solo se revisan si el formulario las trae.
    let sedes = null;
    if (inp.sedes_form !== undefined) {
        const lst = x => Array.isArray(x) ? x : (x && typeof x === 'object' ? Object.values(x) : (x === undefined || x === null ? [] : [x]));
        const cods = lst(inp.sede_codigo), noms = lst(inp.sede_nombre), ests = lst(inp.sede_estado);
        sedes = [];
        for (let i = 0; i < cods.length; i++) {
            const cod = trim(String(cods[i] ?? '')).toUpperCase(), nom = trim(String(noms[i] ?? '').replace(/\s+/g, ' '));
            if (cod === '' && nom === '') continue;
            if (!/^[A-Z0-9-]{1,10}$/.test(cod)) return [false, `El código de sede «${cod}» no es válido (hasta 10 caracteres: letras, números o guion).`];
            if (mb_strlen(nom) < 2 || mb_strlen(nom) > 100) return [false, `La sede ${cod} necesita un nombre de 2 a 100 caracteres.`];
            if (sedes.some(x => x.codigo === cod)) return [false, `El código de sede ${cod} está repetido.`];
            const choque = lista.find(x => (id === null || parseInt(x.id, 10) !== id) && (String(x.sigla || '').toUpperCase() === cod || (x.sedes || []).some(y => y.codigo === cod)));
            if (choque) return [false, `El código ${cod} ya lo usa «${choque.nombre}»: elige otro.`];
            sedes.push({ codigo: cod, nombre: nom, activa: String(ests[i] ?? '1') !== '0' });
        }
        if (id !== null) {   // una sede con novedades no se borra: se inactiva
            const previa = lista.find(o => parseInt(o.id, 10) === id) || {};
            const usadas = new Set(Object.values(storage_leer_novedades()).filter(n => n.organizacion === previa.nombre && n.sede).map(n => n.sede));
            const quitada = (previa.sedes || []).find(x => !sedes.some(y => y.codigo === x.codigo) && usadas.has(x.codigo));
            if (quitada) return [false, `La sede ${quitada.codigo} ya tiene novedades: no se puede quitar, inactívala.`];
        }
    }
    if (id === null) {
        lista.push({ id: _maxId(lista) + 1, tipo_actor: tipo, nombre, ubicacion: ubi, activo: true, sigla, sedes: sedes || [] });
        return organizaciones_escribir(lista) ? [true, `Organización «${nombre}» creada correctamente.`] : [false, 'No se pudo guardar el cambio.'];
    }
    for (const o of lista) {
        if (parseInt(o.id, 10) !== id) continue;
        const antes = { tipo: o.tipo_actor, nombre: o.nombre };
        o.tipo_actor = tipo; o.nombre = nombre; o.ubicacion = ubi;
        if (inp.sigla !== undefined) { if (sigla !== String(o.sigla || '')) o.editada = true; o.sigla = sigla; }
        if (sedes !== null) { o.sedes = sedes; o.editada = true; }   // lo editado a mano no se pisa al recargar el catálogo de sedes
        if (!organizaciones_escribir(lista)) return [false, 'No se pudo guardar el cambio.'];
        const cambioNombre = antes.tipo !== tipo || antes.nombre !== nombre;
        const movidos = cambioNombre ? usuarios_renombrar_organizacion(antes.tipo, antes.nombre, nombre) : 0;
        if (cambioNombre) novedades_renombrar_organizacion(antes.tipo, antes.nombre, tipo, nombre);   // sus novedades siguen siendo de la organización
        const extra = movidos ? ` Se actualizó también en ${movidos} usuario(s).` : '';
        return [true, `Organización «${nombre}» actualizada correctamente.${extra}`];
    }
    return [false, 'La organización no existe.'];
}
function organizaciones_cambiar_estado(id) {
    const lista = organizaciones_todas();
    for (const o of lista) {
        if (parseInt(o.id, 10) !== id) continue;
        o.activo = !o.activo;
        const txt = o.activo ? 'activada' : 'inactivada';
        return organizaciones_escribir(lista) ? [true, `«${o.nombre}» fue ${txt}.`] : [false, 'No se pudo guardar el cambio.'];
    }
    return [false, 'La organización no existe.'];
}

// ══ Sedes de las organizaciones ═══════════════════════════════════════════════════════════════════════════════════════
// Una organización (empresa, con su sigla) puede tener varias sedes {codigo, nombre, activa}. Cada usuario tiene `sedes`: los
// códigos que puede ver; vacío = todas las de su organización.
let _SEDES_RESTR = Object.create(null);   // caché por usuario: se vacía al escribir usuarios u organizaciones, al iniciar sesión y en cada página
function sedes_cache_limpiar() { _SEDES_RESTR = Object.create(null); }
function sedes_de_organizacion(tipo_actor, nombre, solo_activas) {
    const o = organizaciones_todas().find(x => x.tipo_actor === tipo_actor && x.nombre === nombre);
    const l = (o && o.sedes) || [];
    return solo_activas ? l.filter(x => x.activa !== false) : l;
}
/** Sedes activas que un usuario puede usar (las suyas dentro de su organización). Sin sedes en la organización → []. */
function sedes_permitidas(u) {
    if (!u) return [];
    const todas = sedes_de_organizacion(u.tipo_actor, u.organizacion, true);
    const mias = Array.isArray(u.sedes) ? u.sedes : [];
    return mias.length ? todas.filter(x => mias.includes(x.codigo)) : todas;
}
/**
 * Alcance de un usuario: su organización y las sedes que puede ver ({org, tipo, codigos}; codigos vacío = todas las sedes).
 * null si el usuario no existe o no tiene organización. Se guarda en caché por usuario.
 */
function sedes_alcance(usuario) {
    if (!usuario) return null;
    if (_SEDES_RESTR[usuario] !== undefined) return _SEDES_RESTR[usuario];
    const u = usuarios_obtener(usuario);
    let r = null;
    if (u && u.organizacion) {
        let cod = Array.isArray(u.sedes) ? u.sedes : [];
        if (cod.length) {   // solo las sedes que todavía existen y están activas; si ya no queda ninguna, no ve ninguna (no «todas»)
            const vivas = sedes_de_organizacion(u.tipo_actor, u.organizacion, true).map(x => x.codigo);
            cod = cod.filter(c => vivas.includes(c));
            if (!cod.length) cod = ['-'];
        }
        r = { org: u.organizacion, tipo: u.tipo_actor || '', codigos: cod };
    }
    _SEDES_RESTR[usuario] = r;
    return r;
}
/** Restricción de vista de un usuario: null si ve todas las sedes de su organización; si no {org, codigos}. */
function sedes_restriccion(usuario) {
    const a = sedes_alcance(usuario);
    return a && a.codigos.length ? a : null;
}
/** ¿La novedad es de la organización del usuario y de una de sus sedes? (novedades antiguas sin sede: de toda la organización) */
function novedad_de_su_organizacion(n, usuario) {
    const a = sedes_alcance(usuario);
    if (!a || n.organizacion !== a.org) return false;
    if (n.tipo_actor_reportante && a.tipo && n.tipo_actor_reportante !== a.tipo) return false;
    return !(a.codigos.length && n.sede && !a.codigos.includes(n.sede));
}
function sedes_nombre_norm(n) {
    let t = String(n || '').toUpperCase();
    [['ÁÀÄ', 'A'], ['ÉÈË', 'E'], ['ÍÌÏ', 'I'], ['ÓÒÖ', 'O'], ['ÚÙÜ', 'U'], ['Ñ', 'N']].forEach(g => { t = t.replace(new RegExp('[' + g[0] + ']', 'g'), g[1]); });
    t = t.replace(/EN LIQUIDACION/g, ' ').replace(/[^A-Z0-9 ]/g, ' ').replace(/\b(S A S|SAS|S A|SA|LTDA|C I|CI)\b/g, ' ');
    return t.replace(/\s+/g, ' ').trim();
}
function sedes_buscar_sigla_en(orgs, sigla) {
    const s = String(sigla || '').toUpperCase();
    return orgs.find(x => String(x.sigla || '').toUpperCase() === s) || orgs.find(x => (x.sedes || []).some(y => y.codigo === s)) || null;
}
/** Empresa (con sus sedes) a la que corresponde una sigla: de empresa o de sede. null si no se conoce. */
function sedes_buscar_sigla(sigla) {
    const s = String(sigla || '').toUpperCase(); if (!s) return null;
    const o = sedes_buscar_sigla_en(organizaciones_todas(), s);
    return o ? { org: o, sede: (o.sedes || []).find(y => y.codigo === s) || null } : null;
}
/** Quita de las organizaciones el texto provisional «Por asignar (pendiente de la tabla de nodos de ERC)» de la ubicación. */
function organizaciones_limpiar_ubicacion() {
    const orgs = organizaciones_todas(); let n = 0;
    orgs.forEach(o => { if (/^Por asignar \(pendiente/i.test(String(o.ubicacion || ''))) { o.ubicacion = ''; n++; } });
    if (n) organizaciones_escribir(orgs);
}
/**
 * Carga las empresas y sedes de data/sedes.js (una vez por versión del archivo): enlaza cada empresa con la organización de igual
 * nombre o la crea, agrega las sedes que falten (sin tocar las ya editadas) y, a los usuarios de ERC que quedaron en una
 * organización «(por asignar)», les pone la empresa que corresponde a su sigla. Solo en modo local.
 */
function sedes_sembrar() {
    if (typeof NA_SEDES === 'undefined' || (typeof be_configurado === 'function' && be_configurado()) || (typeof be_activo === 'function' && be_activo())) return;
    const ls = db_ls(); let previa = null;
    try { previa = ls ? ls.getItem('novedapp.sedes.version') : null; } catch (e) { /* nada */ }
    if (previa === NA_SEDES.version) return;
    const orgs = organizaciones_todas();
    const propio = x => x.tipo_actor === 'EAI' && !/\(POR ASIGNAR\)/i.test(x.nombre);
    const nombres_seed = new Map(NA_SEDES.empresas.map(e => [sedes_nombre_norm(e.nombre), e]));
    // Reparación: una organización que quedó con la sigla de otra empresa del catálogo (p. ej. FF-BQ pegada a FF) vuelve a la suya
    orgs.forEach(o => {
        if (o.editada || !o.sigla) return;
        const suya = NA_SEDES.empresas.find(e => e.sigla === o.sigla);
        const real = nombres_seed.get(sedes_nombre_norm(o.nombre));
        if (suya && real && real.sigla !== suya.sigla) { o.sigla = real.sigla; o.sedes = (o.sedes || []).filter(x => real.sedes.some(y => y.codigo === x.codigo)); }
    });
    NA_SEDES.empresas.forEach(e => {
        const en = sedes_nombre_norm(e.nombre);
        let o = orgs.find(x => String(x.sigla || '').toUpperCase() === e.sigla)
            || orgs.find(x => propio(x) && !x.sigla && sedes_nombre_norm(x.nombre) === en)
            || orgs.find(x => propio(x) && !x.sigla && !nombres_seed.has(sedes_nombre_norm(x.nombre)) && en.length >= 8 && sedes_nombre_norm(x.nombre).length >= 8 && (sedes_nombre_norm(x.nombre).includes(en) || en.includes(sedes_nombre_norm(x.nombre))));
        if (!o) { o = { id: _maxId(orgs) + 1, tipo_actor: 'EAI', nombre: e.nombre, ubicacion: '', activo: true }; orgs.push(o); }
        if (o.editada) return;   // lo que el administrador editó a mano no se pisa
        o.sigla = e.sigla; o.sedes = o.sedes || [];
        e.sedes.forEach(s => { if (!o.sedes.some(x => x.codigo === s.codigo)) o.sedes.push({ codigo: s.codigo, nombre: s.nombre, activa: s.activa !== false }); });
    });
    // Usuarios de ERC sin empresa: por su sigla (de empresa o de sede)
    const usuarios = usuarios_todos(); let cambios = 0;
    Object.keys(usuarios).forEach(k => {
        const u = usuarios[k];
        if (!u.sigla || !/\(por asignar\)$/i.test(String(u.organizacion || ''))) return;
        const hit = sedes_buscar_sigla_en(orgs.filter(x => !/\(POR ASIGNAR\)/i.test(x.nombre)), u.sigla);
        if (hit && hit.tipo_actor === u.tipo_actor) { u.organizacion = hit.nombre; if (!Array.isArray(u.sedes)) u.sedes = []; cambios++; }
    });
    // Las organizaciones provisionales que quedaron sin usuarios se retiran
    const en_uso = new Set(Object.values(usuarios).map(u => u.tipo_actor + '|' + u.organizacion));
    organizaciones_escribir(orgs.filter(o => !/\(por asignar\)$/i.test(o.nombre) || en_uso.has(o.tipo_actor + '|' + o.nombre)));
    if (cambios) usuarios_escribir(usuarios);
    try { if (ls) ls.setItem('novedapp.sedes.version', NA_SEDES.version); } catch (e) { /* nada */ }
}

/**
 * Ubica a los usuarios de ERC que quedaron en «SIGLA (por asignar)» usando la tabla de empresas de ERC (data/empresas_erc.local.js,
 * generado de erc_empresas.csv; solo en local). Una vez por versión del archivo y sin borrar nada más del almacén:
 *   · EAI / AdC: la organización toma el tipo de la empresa en ERC (EAI, EAI_TERCEROS o GHT); si es GHT, el usuario pasa al tipo GHT.
 *   · OTT y conductores: la organización es la empresa transportadora (los conductores se agrupan bajo ella).
 * Las organizaciones provisionales que quedan sin usuarios se retiran.
 */
function empresas_erc_sembrar() {
    if (typeof NA_EMPRESAS_ERC === 'undefined' || !NA_EMPRESAS_ERC || !NA_EMPRESAS_ERC.siglas) return;
    if ((typeof be_configurado === 'function' && be_configurado()) || (typeof be_activo === 'function' && be_activo())) return;
    const ls = db_ls(); let previa = null;
    try { previa = ls ? ls.getItem('novedapp.empresas_erc.version') : null; } catch (e) { /* nada */ }
    if (previa === NA_EMPRESAS_ERC.version) return;
    const norm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
    const SIN = 'SIN ORGANIZACIÓN DEFINIDA';
    const provisional = t => /\(por asignar\)$/i.test(String(t || '')) || String(t || '') === SIN;   // «SIN ORGANIZACIÓN DEFINIDA» también se reubica si llega una tabla de empresas nueva
    const usuarios = usuarios_todos(), orgs = organizaciones_todas(); let cambios = 0;
    Object.keys(usuarios).forEach(k => {
        const u = usuarios[k];
        if (!u.erc || !u.sigla || !provisional(u.organizacion)) return;
        const e = NA_EMPRESAS_ERC.siglas[String(u.sigla).toUpperCase()]; if (!e) return;
        let tipo_org;
        if (u.tipo_actor === 'OTT' || u.tipo_actor === 'CONDUCTOR') { if (e.tipo_org !== 'OTT') return; tipo_org = u.tipo_actor; }
        else { if (!['EAI', 'EAI_TERCEROS', 'GHT', 'AdC'].includes(e.tipo_org)) return; tipo_org = e.tipo_org; }
        let o = orgs.find(x => x.tipo_actor === tipo_org && norm(x.nombre) === norm(e.org));
        if (!o) { o = { id: _maxId(orgs) + 1, tipo_actor: tipo_org, nombre: e.org, ubicacion: '', activo: true }; orgs.push(o); }
        u.organizacion = o.nombre;
        if (e.tipo_usuario && u.tipo_actor !== 'OTT' && u.tipo_actor !== 'CONDUCTOR') u.tipo_actor = e.tipo_usuario;
        cambios++;
    });
    if (cambios) {
        usuarios_escribir(usuarios);
        const en_uso = new Set(Object.values(usuarios).map(u => u.tipo_actor + '|' + u.organizacion));
        organizaciones_escribir(orgs.filter(o => !provisional(o.nombre) || en_uso.has(o.tipo_actor + '|' + o.nombre)));
    }
    try { if (ls) ls.setItem('novedapp.empresas_erc.version', NA_EMPRESAS_ERC.version); } catch (e) { /* nada */ }
}

/**
 * Las cuentas de ERC de Torre de Control (TDC) y Seguridad (SEG) son áreas de GHT: su tipo de actor es GHT y «Torre de Control» /
 * «Seguridad» son organizaciones suyas. Corrige los usuarios ya guardados en el navegador (una sola vez) sin borrar nada más;
 * el importador de ERC ya genera los datos así. Solo en modo local.
 */
function erc_areas_a_ght() {
    if ((typeof be_configurado === 'function' && be_configurado()) || (typeof be_activo === 'function' && be_activo())) return;
    const ls = db_ls(); let previa = null;
    try { previa = ls ? ls.getItem('novedapp.areas_ght.version') : null; } catch (e) { /* nada */ }
    if (previa === '1') return;
    const usuarios = usuarios_todos(), orgs_usadas = new Set(); let cambios = 0;
    Object.keys(usuarios).forEach(k => {
        const u = usuarios[k];
        if (u.tipo_actor === 'TDC' || u.tipo_actor === 'SEG') { u.tipo_actor = 'GHT'; cambios++; if (u.organizacion) orgs_usadas.add(u.organizacion); }
    });
    if (cambios) {
        usuarios_escribir(usuarios);
        const orgs = organizaciones_todas();
        orgs_usadas.forEach(nombre => {   // la organización debe existir bajo GHT
            if (!orgs.some(o => o.tipo_actor === 'GHT' && o.nombre === nombre)) orgs.push({ id: _maxId(orgs) + 1, tipo_actor: 'GHT', nombre: nombre, ubicacion: '', activo: true });
        });
        const en_uso = new Set(Object.values(usuarios).map(u => u.tipo_actor + '|' + u.organizacion));
        organizaciones_escribir(orgs.filter(o => !((o.tipo_actor === 'TDC' || o.tipo_actor === 'SEG') && !en_uso.has(o.tipo_actor + '|' + o.nombre))));   // retira las de tipo TDC/SEG que quedaron vacías
    }
    try { if (ls) ls.setItem('novedapp.areas_ght.version', '1'); } catch (e) { /* nada */ }
}

/**
 * Usuarios de ERC que siguen en «SIGLA (por asignar)» tras las tablas de sedes y empresas: si la sigla empieza por GHT pasan a la
 * organización GHT (tipo GHT); el resto va a «SIN ORGANIZACIÓN DEFINIDA» (dentro de su mismo tipo de actor). Una sola vez, local.
 */
function erc_pendientes_resolver() {
    if ((typeof be_configurado === 'function' && be_configurado()) || (typeof be_activo === 'function' && be_activo())) return;
    const ls = db_ls(); let previa = null;
    try { previa = ls ? ls.getItem('novedapp.pendientes.version') : null; } catch (e) { /* nada */ }
    if (previa === '1') return;
    const SIN = 'SIN ORGANIZACIÓN DEFINIDA';
    const provisional = t => /\(por asignar\)$/i.test(String(t || ''));
    const usuarios = usuarios_todos(), orgs = organizaciones_todas(); let cambios = 0;
    const asegurar = (tipo, nombre) => { if (!orgs.some(o => o.tipo_actor === tipo && o.nombre === nombre)) orgs.push({ id: _maxId(orgs) + 1, tipo_actor: tipo, nombre: nombre, ubicacion: '', activo: true }); };
    Object.keys(usuarios).forEach(k => {
        const u = usuarios[k];
        if (!u.erc || !provisional(u.organizacion)) return;
        if (/^GHT/i.test(String(u.sigla || ''))) { u.tipo_actor = 'GHT'; u.organizacion = 'GHT'; }
        else u.organizacion = SIN;
        asegurar(u.tipo_actor, u.organizacion); cambios++;
    });
    if (cambios) {
        usuarios_escribir(usuarios);
        const en_uso = new Set(Object.values(usuarios).map(u => u.tipo_actor + '|' + u.organizacion));
        organizaciones_escribir(orgs.filter(o => !provisional(o.nombre) || en_uso.has(o.tipo_actor + '|' + o.nombre)));
    }
    try { if (ls) ls.setItem('novedapp.pendientes.version', '1'); } catch (e) { /* nada */ }
}

/**
 * Plan para completar las organizaciones con las empresas de erc_empresas (data/erc_actores.local.js, generado desde Turso; solo local).
 * Las empresas de ERC se agrupan por nombre (sin tildes, puntos ni sufijos como SAS, S.A., LTDA, CI) y las que dicen «SEDE» se
 * tratan como sedes de la empresa a la que corresponden, no como organizaciones nuevas. Cada grupo:
 *   · si ya existe una organización con ese nombre (en cualquier tipo de actor; ignora un prefijo «XX-» y lo que va entre paréntesis)
 *     se completa: toma el nombre de erc_empresas, la sigla de su fila principal y las demás filas como sedes (código = sigla);
 *   · si no existe, se crea la organización (tipo, razón social, municipio y sigla de la fila principal) con las demás filas como sedes.
 * Las siglas que ya estaban definidas (de una organización o de una sede) no se tocan. Se omiten las que el formulario de
 * organizaciones no admitiría (más de 10 caracteres, espacios o símbolos) y las repetidas en otro tipo de actor.
 * Devuelve null si no hay datos de ERC; no modifica nada.
 */
function erc_actores_plan() {
    const E = (typeof NA_ERC_ACTORES !== 'undefined' && NA_ERC_ACTORES && NA_ERC_ACTORES.actores) ? NA_ERC_ACTORES : null;
    if (!E) return null;
    const SUF = new Set(['SAS', 'SA', 'LTDA', 'CIA', 'CI', 'SCA', 'EU', 'S', 'A', 'C', 'I']);
    const base = (t, prefijo) => {
        let s = String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/\([^)]*\)/g, ' ');
        if (prefijo) s = s.replace(/^[A-Z0-9]{1,6}\s?-\s*/, '');   // las organizaciones cargadas de ERC a veces empiezan por «BV-»
        return s.replace(/[.']/g, '').replace(/[^A-Z0-9]+/g, ' ').trim().split(' ').filter(w => w && !SUF.has(w)).join(' ');
    };
    const norm = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
    const up = t => String(t || '').trim().toUpperCase();
    const orgs = organizaciones_todas();
    const siglas = new Set(), por_base = new Map();
    orgs.forEach(o => {
        if (o.sigla) siglas.add(up(o.sigla));
        (o.sedes || []).forEach(s => siglas.add(up(s.codigo)));
        const k = base(o.nombre, true); if (!por_base.has(k)) por_base.set(k, []); por_base.get(k).push(o);
    });
    const plan = { ya_definidas: 0, organizaciones: [], crear: [], omitidas: [] };
    // 1. Filas de ERC → grupos por nombre; las que dicen «SEDE» se agrupan bajo la empresa de la que son sede
    const grupos = new Map(), tomadas = new Set();
    Object.keys(E.actores).forEach(tipo => E.actores[tipo].forEach(x => {
        const sig = up(x.sigla), base_f = { tipo, sigla: x.sigla, razon: x.razon };
        if (siglas.has(sig)) { plan.ya_definidas++; return; }
        if (!/^[A-Z0-9-]{1,10}$/.test(sig)) { plan.omitidas.push(Object.assign(base_f, { motivo: 'la sigla tiene espacios, símbolos o más de 10 caracteres' })); return; }
        if (tomadas.has(sig)) { plan.omitidas.push(Object.assign(base_f, { motivo: 'la sigla ya se usa en otro tipo de actor' })); return; }
        tomadas.add(sig);
        const es_sede = /\S\s*[-–]?\s*\bSEDEL?\b/i.test(x.razon);   // «… SEDE X»; un nombre que empieza por «Sede de…» no es sede de otra empresa
        const texto = es_sede ? String(x.razon).replace(/\s*[-–]?\s*\bSEDEL?\b.*$/i, '').trim() : String(x.razon || '').trim();
        const k = base(texto || x.razon, false) || norm(x.razon);
        if (!grupos.has(k)) grupos.set(k, { texto, filas: [] });
        grupos.get(k).filas.push({ tipo, sig, razon: String(x.razon || sig).trim(), ubi: String(x.ubi || '').trim(), es_sede });
    }));
    // 2. Cada grupo se completa en su organización o se crea
    const usadas = new Set();
    grupos.forEach((g, k) => {
        const principal = g.filas.find(f => !f.es_sede) || null;
        const resto = g.filas.filter(f => f !== principal);
        const sedes = resto.map(f => ({ codigo: f.sig, nombre: f.razon.slice(0, 100) }));
        const candidatas = (por_base.get(k) || []).filter(o => !usadas.has(o.id));
        const o = candidatas.find(x => x.tipo_actor === g.filas[0].tipo) || candidatas[0] || null;
        if (!o) {
            const f0 = principal || g.filas[0];
            plan.crear.push({ tipo: f0.tipo, nombre: (principal ? principal.razon : (g.texto || f0.razon)).slice(0, 100), ubicacion: f0.ubi.slice(0, 60), sigla: principal ? principal.sig : '', sedes: sedes });
            return;
        }
        usadas.add(o.id);
        const item = { id: o.id, tipo: o.tipo_actor, nombre: o.nombre, renombrar: '', sigla: '', ubicacion: '', sedes: sedes.slice() };
        if (principal) {
            const nuevo = principal.razon.slice(0, 100);
            if (nuevo !== o.nombre && !orgs.some(x => x.id !== o.id && x.tipo_actor === o.tipo_actor && norm(x.nombre) === norm(nuevo))) item.renombrar = nuevo;
            if (!o.sigla) item.sigla = principal.sig;
            else item.sedes.unshift({ codigo: principal.sig, nombre: principal.razon.slice(0, 100) });   // la organización ya tiene otra sigla: esta pasa a ser sede
            if (principal.ubi && !String(o.ubicacion || '').trim()) item.ubicacion = principal.ubi.slice(0, 60);
        }
        if (item.renombrar || item.sigla || item.sedes.length || item.ubicacion) plan.organizaciones.push(item);
    });
    return plan;
}

/** Aplica el plan de erc_actores_plan(): completa las organizaciones existentes (nombre, sigla, sedes) y crea las que faltan. Solo en modo local. */
function erc_actores_aplicar() {
    if ((typeof be_configurado === 'function' && be_configurado()) || (typeof be_activo === 'function' && be_activo())) return [false, 'Con el servidor activo las organizaciones se completan desde la carga inicial, no desde el navegador.'];
    const plan = erc_actores_plan();
    if (!plan) return [false, 'No hay datos de ERC: genera data/erc_actores.local.js con tools/turso/generar_actores.mjs.'];
    if (!plan.organizaciones.length && !plan.crear.length) return [true, 'No había nada por completar: todas las siglas de ERC ya tienen organización.'];
    const orgs = organizaciones_todas(), renombres = [];
    const con_sedes = lista => lista.map(s => ({ codigo: s.codigo, nombre: s.nombre, activa: true }));
    plan.organizaciones.forEach(p => {
        const o = orgs.find(x => x.id === p.id); if (!o) return;
        if (p.sigla) o.sigla = p.sigla;
        if (p.ubicacion) o.ubicacion = p.ubicacion;
        if (p.sedes.length) o.sedes = (o.sedes || []).concat(con_sedes(p.sedes));
        if (p.renombrar) { renombres.push([o.tipo_actor, o.nombre, p.renombrar]); o.nombre = p.renombrar; }
        o.editada = true;   // lo completado desde ERC no se pisa al recargar el catálogo de sedes
    });
    let id = _maxId(orgs);
    plan.crear.forEach(c => { orgs.push({ id: ++id, tipo_actor: c.tipo, nombre: c.nombre, ubicacion: c.ubicacion, activo: true, sigla: c.sigla, sedes: con_sedes(c.sedes), editada: true }); });
    if (!organizaciones_escribir(orgs)) return [false, 'No se pudo guardar el cambio en el navegador.'];
    let usuarios = 0;
    renombres.forEach(r => { usuarios += usuarios_renombrar_organizacion(r[0], r[1], r[2]); novedades_renombrar_organizacion(r[0], r[1], r[0], r[2]); });
    const n_sedes = plan.organizaciones.reduce((n, p) => n + p.sedes.length, 0) + plan.crear.reduce((n, c) => n + c.sedes.length, 0);
    return [true, 'Listo: ' + plan.organizaciones.length + ' organización(es) existente(s) completada(s), ' + plan.crear.length + ' nueva(s) y ' + n_sedes + ' sede(s) agregada(s).' +
        (renombres.length ? ' ' + renombres.length + ' con el nombre de erc_empresas' + (usuarios ? ' (se actualizó en ' + usuarios + ' usuario(s))' : '') + '.' : '') +
        (plan.omitidas.length ? ' ' + plan.omitidas.length + ' sigla(s) omitida(s).' : '')];
}

/**
 * Rol en la empresa (cargo) de los usuarios de ERC, desde data/cargos.local.js (generado de «ERC Personas», solo en local).
 * Se aplica una vez por versión del archivo y solo a quien aún no tiene cargo: no pisa lo que el administrador escribió a mano
 * ni borra nada más del almacén local. Es información; no cambia permisos.
 */
function cargos_sembrar() {
    if (typeof NA_CARGOS === 'undefined' || !NA_CARGOS || !NA_CARGOS.cargos) return;
    if ((typeof be_configurado === 'function' && be_configurado()) || (typeof be_activo === 'function' && be_activo())) return;
    const ls = db_ls(); let previa = null;
    try { previa = ls ? ls.getItem('novedapp.cargos.version') : null; } catch (e) { /* nada */ }
    if (previa === NA_CARGOS.version) return;
    const usuarios = usuarios_todos(); let cambios = 0;
    Object.keys(NA_CARGOS.cargos).forEach(k => {
        const u = usuarios[k];
        if (u && !String(u.rol_organizacional || '').trim()) { u.rol_organizacional = String(NA_CARGOS.cargos[k]).slice(0, 80); cambios++; }
    });
    if (cambios) usuarios_escribir(usuarios);
    try { if (ls) ls.setItem('novedapp.cargos.version', NA_CARGOS.version); } catch (e) { /* nada */ }
}

/** Breakdown Services (BDS) dejó de ser una tipología: es un actor (usuario especial) que atiende estos tipos de novedad. */
const BDS_TIPOS_NOVEDAD = ['CAJAS_TEMPERATURA_ALTA', 'CAJAS_TEMPERATURA_BAJA', 'USDA_SOLE_AUSENTE', 'USDA_SOLE_DANADA', 'USDA_SOLE_ERRADA', 'USDA_SOLE_MAL_IMPRESA',
    'CORTE_GUIAS_ERRADO', 'GUIAS_RETRASO_ENVIO', 'STOCK_DE_GUIAS_ERRADO', 'STOCK_DE_GUIAS_RETRASO_ENVIO', 'AVION_ACCIDENTE', 'AVION_CAPACIDAD', 'CARGUE_AVION_DEMORA',
    'AVIÓN_DESCARGUE_DEMORA', 'SALIDA_AVION_DEMORA', 'PALLET_PPQ_DEMORA_ENTREGA', 'PALLETIZADO_INCORRECTO', 'AVION_FALLA_MECANICA', 'CAJAS_MOJADAS',
    'CONFIRMACION_ATD_VUELO_AUSENTE', 'CONFIRMACION_ATD_VUELO_ERRADO', 'ETD_VUELO_AUSENTE', 'ETD_VUELO_ERRADO', 'ETD_VUELO_RETRASO_ENVIO'];
/** Pasa lo que quede con la tipología BDS a OPR y hace que el actor BDS atienda esos tipos (y sus novedades). Idempotente; solo almacén local. */
function breakdown_migrar() {
    if ((typeof be_configurado === 'function' && be_configurado()) || (typeof be_activo === 'function' && be_activo())) return;
    const agregar = (l, v) => { const a = Array.isArray(l) ? l : []; if (!a.includes(v)) a.push(v); return a; };
    const sinBds = l => array_unique((Array.isArray(l) ? l : []).map(x => x === 'BDS' ? 'OPR' : x));
    const usaBds = o => o && typeof o === 'object' && (o.tipologia === 'BDS' || (Array.isArray(o.tipologias) && o.tipologias.includes('BDS')));
    const cambia = (o, tipo) => {
        if (!o || typeof o !== 'object') return false;
        const antes = JSON.stringify(o);
        if (usaBds(o)) { if (o.tipologia === 'BDS') o.tipologia = 'OPR'; if (Array.isArray(o.tipologias)) o.tipologias = sinBds(o.tipologias); }
        if (tipo) {
            if (!(Array.isArray(o.actores_respondentes) && o.actores_respondentes.includes('BDS'))) { o.actores_respondentes = agregar(o.actores_respondentes, 'BDS'); o.actores_etiquetables = agregar(o.actores_etiquetables, 'BDS'); }
        }
        return JSON.stringify(o) !== antes;
    };
    try {
        const custom = db_leer('novedades_custom') || {}; let hay = false;
        Object.keys(custom).forEach(k => { if (BDS_TIPOS_NOVEDAD.includes(k) || usaBds(custom[k])) { if (cambia(custom[k], true)) hay = true; } });
        if (hay) db_escribir('novedades_custom', custom);

        const nov = db_leer('novedades') || {}; hay = false;
        Object.values(nov).forEach(n => {
            if (!n || typeof n !== 'object') return;
            const bds = BDS_TIPOS_NOVEDAD.includes(n.tipo_novedad) || usaBds(n);
            if (usaBds(n)) { cambia(n, false); hay = true; }
            if (bds && !(Array.isArray(n.respondentes) && n.respondentes.includes('BDS'))) { n.respondentes = agregar(n.respondentes, 'BDS'); hay = true; }
        });
        if (hay) db_escribir('novedades', nov);

        const notif = db_leer('notificaciones') || {}; hay = false;
        Object.values(notif).forEach(l => (Array.isArray(l) ? l : [l]).forEach(x => { if (x && x.tipologia === 'BDS') { x.tipologia = 'OPR'; hay = true; } }));
        if (hay) db_escribir('notificaciones', notif);

        const tip = tipologias_todas();
        if (tip.some(t => t.codigo === 'BDS')) tipologias_escribir(tip.filter(t => t.codigo !== 'BDS'));
    } catch (e) { console.error('breakdown_migrar', e); }
}

/** La tipología GC (Gestión de Calidad) y sus tipos de novedad se eliminaron del catálogo. Idempotente; solo almacén local.
 *  Las novedades ya registradas se conservan como historial. */
const GC_TIPOS_NOVEDAD = ['ACTA_ERRADA', 'ACTA_RETRASO_ENVIO', 'ORDEN_SERVICIO_ERRADA', 'ORDEN_SERVICIO_RETRASO_ENVIO', 'PAGO_FACTURA_ERRADO', 'PAGO_FACTURA_RETRASADO'];
function gc_eliminar() {
    if ((typeof be_configurado === 'function' && be_configurado()) || (typeof be_activo === 'function' && be_activo())) return;
    try {
        const custom = db_leer('novedades_custom') || {};
        const hay = GC_TIPOS_NOVEDAD.filter(k => k in custom);
        if (hay.length) { hay.forEach(k => { delete custom[k]; }); db_escribir('novedades_custom', custom); }
        const tip = tipologias_todas();
        if (tip.some(t => t.codigo === 'GC')) tipologias_escribir(tip.filter(t => t.codigo !== 'GC'));
    } catch (e) { console.error('gc_eliminar', e); }
}

/** OSL (Operador de Servicios Logísticos) dejó de ser una tipología: es un actor que reporta novedades puntuales.
 *  Lo que usaba la tipología OSL pasa a OPR. Idempotente; solo almacén local. */
function osl_quitar_tipologia() {
    if ((typeof be_configurado === 'function' && be_configurado()) || (typeof be_activo === 'function' && be_activo())) return;
    const usa = o => o && typeof o === 'object' && (o.tipologia === 'OSL' || (Array.isArray(o.tipologias) && o.tipologias.includes('OSL')));
    const cambia = o => {
        if (o.tipologia === 'OSL') o.tipologia = 'OPR';
        if (Array.isArray(o.tipologias)) o.tipologias = array_unique(o.tipologias.map(x => x === 'OSL' ? 'OPR' : x));
    };
    try {
        ['novedades_custom', 'novedades'].forEach(nombre => {
            const col = db_leer(nombre) || {}; let hay = false;
            Object.values(col).forEach(o => { if (usa(o)) { cambia(o); hay = true; } });
            if (hay) db_escribir(nombre, col);
        });
        const notif = db_leer('notificaciones') || {}; let hayN = false;
        Object.values(notif).forEach(l => (Array.isArray(l) ? l : [l]).forEach(x => { if (x && x.tipologia === 'OSL') { x.tipologia = 'OPR'; hayN = true; } }));
        if (hayN) db_escribir('notificaciones', notif);
        const tip = tipologias_todas();
        if (tip.some(t => t.codigo === 'OSL')) tipologias_escribir(tip.filter(t => t.codigo !== 'OSL'));
    } catch (e) { console.error('osl_quitar_tipologia', e); }
}

// ══ enrutamiento.php ═══════════════════════════════════════════════════════════════════════════════════════════════════
/** Dado el listado de actores respondentes, los usuarios activos del sistema que deben ser notificados. */
function enrutamiento_obtener_respondentes_usuarios(actores_respondentes) {
    const res = [];
    Object.entries(usuarios_todos()).forEach(([uname, u]) => {
        if (!u.activo) return;
        if (actores_respondentes.includes(u.tipo_actor)) {
            res.push({ usuario: uname, nombre: u.nombre, perfil: u.perfil, tipo_actor: u.tipo_actor, organizacion: u.organizacion });
        }
    });
    return res;
}
function enrutamiento_obtener_usuarios_ids(actores_respondentes) {
    return enrutamiento_obtener_respondentes_usuarios(actores_respondentes).map(r => r.usuario);
}

// ══ storage.php (novedades y notificaciones) ═══════════════════════════════════════════════════════════════════════════
function storage_leer_novedades() { return db_leer('novedades'); }
function storage_leer_notificaciones() { return db_leer('notificaciones'); }
function storage_escribir_notificaciones(n) { return db_escribir('notificaciones', n); }

function storage_guardar_novedad(novedad) {
    const todas = storage_leer_novedades();
    novedad.updated_at = _fechaHoraSeg();   // timestamp de última actividad
    todas[novedad.id] = novedad;
    return db_escribir('novedades', todas);
}
function storage_actualizar_novedad(id, novedad) { return storage_guardar_novedad(novedad); }
/** Solo las novedades guardadas (no las de ejemplo). */
function storage_obtener_novedad(id) { return storage_leer_novedades()[id] || null; }

/** Notifica ÚNICAMENTE a los usuarios elegidos en el formulario (respondentes_usuarios) y a admin / torre según las marcas del tipo. */
function storage_notificar_respondentes(novedad) {
    const notifs = storage_leer_notificaciones();
    let uids = [];
    (novedad.respondentes_usuarios || []).forEach(item => {
        const uid = (item && typeof item === 'object') ? (item.usuario || '') : String(item);
        if (uid !== '') uids.push(uid);
    });
    const custom = db_leer('novedades_custom');
    const tipo = novedad.tipo_novedad || '';
    const notificar_admin = (custom[tipo] && custom[tipo].notificar_admin) ?? true;
    const notificar_torre = (custom[tipo] && custom[tipo].notificar_torre) ?? true;
    if (notificar_admin || notificar_torre) {
        Object.entries(usuarios_todos()).forEach(([uname, u]) => {
            if (!(u.activo ?? true)) return;
            if (notificar_admin && u.perfil === 'administrador') uids.push(uname);
            if (notificar_torre && u.perfil === 'torre_control') uids.push(uname);
        });
    }
    uids = array_unique(uids.filter(Boolean)).filter(u => u !== novedad.usuario_reportante);   // quien reporta no se avisa a sí mismo
    uids.forEach(uid => {
        if (!notifs[uid]) notifs[uid] = [];
        if (notifs[uid].some(n => n.novedad_id === novedad.id)) return;   // evitar duplicado para la misma novedad
        notifs[uid].push({
            novedad_id: novedad.id, tipo_novedad: novedad.tipo_novedad, organizacion: novedad.organizacion,
            tipologia: novedad.tipologia || '', fecha: _fechaHoraSeg(), leida: false,
        });
    });
    storage_escribir_notificaciones(notifs);
    if (typeof be_notificar_correo === 'function') be_notificar_correo(novedad.id, 'nueva');
}

/** Notifica a los participantes de una novedad cuando hay un mensaje nuevo, excluyendo al autor. */
function storage_notificar_respuesta(novedad, autor_uid, evento) {
    evento = evento || 'respuesta';
    const notifs = storage_leer_notificaciones();
    let uids = [];
    (novedad.respondentes_usuarios || []).forEach(uid => {
        const u = (uid && typeof uid === 'object') ? (uid.usuario || '') : String(uid);
        if (u) uids.push(u);
    });
    if (novedad.usuario_reportante) uids.push(novedad.usuario_reportante);
    const tcfg = (db_leer('novedades_custom') || {})[novedad.tipo_novedad] || {};
    const avisa_admin = tcfg.notificar_admin ?? true, avisa_torre = tcfg.notificar_torre ?? true;   // se respeta lo que dice el tipo de novedad
    Object.entries(usuarios_todos()).forEach(([uname, u]) => {
        if (!(u.activo ?? true)) return;
        if ((u.perfil === 'administrador' && avisa_admin) || (u.perfil === 'torre_control' && avisa_torre)) uids.push(uname);
    });
    uids = array_unique(uids.filter(Boolean));
    uids.forEach(uid => {
        if (uid === autor_uid) return;   // no auto-notificar
        if (!notifs[uid]) notifs[uid] = [];
        let encontrado = false;
        for (const n of notifs[uid]) {
            if (n.novedad_id === novedad.id) {
                n.leida = false; n.fecha = _fechaHoraSeg(); n.ultimo_mensaje = true; n.evento = evento;
                encontrado = true;
                break;
            }
        }
        if (!encontrado) {
            notifs[uid].push({
                novedad_id: novedad.id, tipo_novedad: novedad.tipo_novedad, organizacion: novedad.organizacion,
                tipologia: novedad.tipologia || '', fecha: _fechaHoraSeg(), leida: false, ultimo_mensaje: true, evento,
            });
        }
    });
    storage_escribir_notificaciones(notifs);
    if (typeof be_notificar_correo === 'function') be_notificar_correo(novedad.id, evento);
}
function storage_touch_novedad(id) {
    const todas = storage_leer_novedades();
    if (todas[id]) { todas[id].updated_at = _fechaHoraSeg(); db_escribir('novedades', todas); }
}
function storage_marcar_leidas(usuario, novedad_id) {
    const notifs = storage_leer_notificaciones();
    if (!notifs[usuario]) return;
    notifs[usuario].forEach(n => { if (n.novedad_id === novedad_id) n.leida = true; });
    storage_escribir_notificaciones(notifs);
}
function storage_contar_no_leidas(usuario) {
    const notifs = storage_leer_notificaciones();
    return (notifs[usuario] || []).filter(n => !n.leida).length;
}
function storage_notificaciones_usuario(usuario) {
    const notifs = storage_leer_notificaciones();
    return (notifs[usuario] || []).slice().reverse();
}

/** Todas las novedades (ejemplos + guardadas; las guardadas pisan a las de ejemplo con el mismo id), de la más reciente a la más antigua. */
function storage_todas_las_novedades() {
    const ejemplo = (typeof be_activo === 'function' && be_activo()) ? {} : clone(NA_SEED.novedades_ejemplo || {});   // con backend solo hay datos reales
    const todas = Object.assign({}, ejemplo, storage_leer_novedades());   // array_merge con claves de texto
    return Object.values(todas)
        .map((n, i) => [n, i])
        .sort((a, b) => {
            const ta = a[0].updated_at ?? a[0].fecha_creacion ?? '0', tb = b[0].updated_at ?? b[0].fecha_creacion ?? '0';
            return strcmp(tb, ta) || a[1] - b[1];   // DESC, estable
        })
        .map(x => x[0]);
}
/** storage_todas_las_novedades()[$id] */
function storage_novedad(id) { return storage_todas_las_novedades().find(n => n.id === id) || null; }

/** Catálogo de tipos de novedad parametrizados y activos (con sus tipologías ya normalizadas), por clave. */
function storage_catalogo_completo() {
    const custom = db_leer('novedades_custom'), r = {};
    Object.keys(custom).forEach(k => {
        const n = custom[k];
        n.tipologias = novedad_tipologias(n);
        if (n.activo ?? true) r[k] = n;
    });
    return r;
}
function storage_nuevo_id() {
    // Con Supabase el servidor numera (cada usuario solo ve sus novedades, así que contar en el navegador repetiría números)
    if (typeof be_activo === 'function' && be_activo()) {
        const reservado = be_tomar_id();
        if (reservado) return reservado;
        console.warn('Sin ID reservado en el servidor: se usa uno local con sufijo aleatorio.');
        return 'NOV-' + date('Ymd') + '-' + str_pad_left(Math.floor(Math.random() * 900) + 100, 3, '0');
    }
    const todas = storage_leer_novedades();
    const prefijo = 'NOV-' + date('Ymd') + '-';
    let num = Object.keys(todas).filter(k => k.indexOf(prefijo) === 0).length + 1, id;
    do { id = 'NOV-' + date('Ymd') + '-' + str_pad_left(num, 3, '0'); num++; } while (todas[id]);
    return id;
}

// ══ visibilidad.php ════════════════════════════════════════════════════════════════════════════════════════════════════
/** Usuarios etiquetados por nombre en la novedad (respondentes_usuarios y destinatarios; ignora correos externos). */
function novedad_usuarios_etiquetados(n) {
    const res = {};
    (n.respondentes_usuarios || []).forEach(it => {
        const u = (it && typeof it === 'object') ? (it.usuario || '') : String(it);
        if (u !== '') res[u] = true;
    });
    (n.destinatarios || []).forEach(d => {
        const u = (d && typeof d === 'object') ? (d.usuario || '') : '';
        if (u !== '' && !d.externo) res[u] = true;
    });
    return Object.keys(res);
}
/**
 * Regla única de acceso a una novedad (tablero, exportación y detalle): permiso «Ver todas», quien la reportó,
 * cualquier usuario etiquetado por nombre y, en el gestor, las dirigidas a su actor.
 */
function novedad_visible_para(n, perfil, usuario, actor) {
    // Sedes: quien solo tiene algunas sedes de su organización no ve las novedades de las demás sedes de esa organización
    const rs = sedes_restriccion(usuario);
    if (permisos_tiene(perfil, 'ver_todas')) return true;
    if ((n.usuario_reportante || '') === usuario) return true;   // lo que reportó, siempre
    if (novedad_usuarios_etiquetados(n).includes(usuario)) return true;   // y donde lo etiquetaron por nombre
    if (rs && n.organizacion === rs.org && n.sede && !rs.codigos.includes(n.sede)) return false;   // otras sedes de su organización: no
    if (novedad_de_su_organizacion(n, usuario)) return true;   // lo de su organización, en las sedes que tiene habilitadas
    if (perfil === 'gestor' && !rs && (n.respondentes || []).includes(actor)) {   // con sedes restringidas solo ve lo de sus sedes y donde lo etiquetaron
        // Dirigida a mi tipo de actor: si la novedad trae destinatarios concretos, solo la ve quien es de una organización destinataria;
        // las novedades antiguas (sin destinatarios) siguen viéndose por tipo de actor.
        const dest = (n.destinatarios || []).filter(d => d && !d.externo);
        if (!dest.length) return true;
        const al = sedes_alcance(usuario);
        return !!al && dest.some(d => d.organizacion === al.org);
    }
    return false;
}
function novedad_visible_para_sesion(n) { return novedad_visible_para(n, SESSION.perfil || '', SESSION.usuario || '', SESSION.tipo_actor || ''); }
function novedades_visibles_para_sesion() { return storage_todas_las_novedades().filter(novedad_visible_para_sesion); }

// ══ Sedes que el usuario quiere ver en el tablero ═══════════════════════════════════════════════════════════════════════
// Quien tiene acceso a varias sedes de su organización elige cuáles ver (una, dos o todas). Es una preferencia de vista: no cambia sus
// permisos (para eso están las sedes de su usuario). Se guarda por usuario en este navegador; «todas» = sin selección guardada, así
// las sedes que se agreguen después aparecen solas.
const SEDES_VISTA_CLAVE = 'novedapp.sedes_vista.';
/** Sedes entre las que puede elegir: las de su organización a las que tiene acceso. Solo hay filtro con 2 o más y sin «Ver todas». */
function sedes_vista_disponibles(usuario) {
    if (!usuario) return [];
    const u = usuarios_obtener(usuario);
    if (!u || permisos_tiene(u.perfil, 'ver_todas')) return [];
    const l = sedes_permitidas(u).map(s => ({ codigo: s.codigo, nombre: s.nombre }));
    return l.length >= 2 ? l : [];
}
/** Selección guardada (lista de códigos) o null si ve todas. */
function sedes_vista_leer(usuario) {
    try { const v = JSON.parse(window.localStorage.getItem(SEDES_VISTA_CLAVE + usuario) || 'null'); return Array.isArray(v) ? v : null; } catch (e) { return null; }
}
/** Guarda la selección; vacía o con todas las sedes disponibles = sin filtro. */
function sedes_vista_guardar(usuario, codigos) {
    const disp = sedes_vista_disponibles(usuario).map(s => s.codigo);
    const sel = (codigos || []).filter(c => disp.includes(c));
    try {
        if (!sel.length || sel.length >= disp.length) window.localStorage.removeItem(SEDES_VISTA_CLAVE + usuario);
        else window.localStorage.setItem(SEDES_VISTA_CLAVE + usuario, JSON.stringify(sel));
    } catch (e) { /* sin almacenamiento: la selección dura hasta recargar */ }
}
/** Códigos de las sedes que se están viendo, o null si no hay filtro (ve todas). Ignora sedes que ya no existen o ya no tiene. */
function sedes_vista_efectivas(usuario) {
    const disp = sedes_vista_disponibles(usuario).map(s => s.codigo);
    if (!disp.length) return null;
    const guardada = sedes_vista_leer(usuario);
    if (!guardada) return null;
    const sel = guardada.filter(c => disp.includes(c));
    return sel.length && sel.length < disp.length ? sel : null;
}
/**
 * ¿La novedad pasa el filtro de sedes? Cada novedad se relaciona con mi organización de hasta dos formas, y en cada una cuenta su sede:
 *   · la reportó mi organización → su sede (n.sede);
 *   · va dirigida a mi organización → la sede destino elegida en «Dirigido a» (n.destino.sede; las anteriores no la guardan).
 * Basta con que una de las relaciones caiga en una sede elegida. Una novedad sin sede, o que no es de mi organización (p. ej. donde me
 * etiquetaron por nombre), no se filtra.
 */
function novedad_pasa_sedes_vista(n, usuario) {
    const sel = sedes_vista_efectivas(usuario);
    if (!sel) return true;
    const a = sedes_alcance(usuario);
    if (!a) return true;
    const rel = [];
    if (n.organizacion === a.org && (!n.tipo_actor_reportante || !a.tipo || n.tipo_actor_reportante === a.tipo)) rel.push(!n.sede || sel.includes(n.sede));
    const d = n.destino;
    if (d && d.organizacion === a.org && (!d.tipo_actor || !a.tipo || d.tipo_actor === a.tipo)) rel.push(!d.sede || sel.includes(d.sede));
    return rel.length === 0 || rel.some(Boolean);
}
/** Novedades que ve la sesión en el tablero y en la exportación: las visibles que además pasan el filtro de sedes. */
function novedades_vista_para_sesion() {
    const yo = SESSION.usuario || '';
    return novedades_visibles_para_sesion().filter(n => novedad_pasa_sedes_vista(n, yo));
}

// ══ Notificaciones (ajax/notificaciones.php) ═══════════════════════════════════════════════════════════════════════════
function notif_accion(accion, novedad_id) {
    const usuario = SESSION.usuario;
    const notifs = storage_leer_notificaciones();
    let mis = notifs[usuario] || [];
    if (accion === 'toggle_leido') { for (const n of mis) { if (n.novedad_id === novedad_id) { n.leida = !(n.leida || false); break; } } }
    else if (accion === 'eliminar') mis = mis.filter(n => n.novedad_id !== novedad_id);
    else if (accion === 'marcar_todas_leidas') mis.forEach(n => { n.leida = true; });
    else if (accion === 'limpiar_todas') mis = [];
    else return { status: 'error', msg: 'Accion desconocida' };
    notifs[usuario] = mis;
    storage_escribir_notificaciones(notifs);
    return { status: 'ok', no_leidas: mis.filter(n => !n.leida).length };
}
