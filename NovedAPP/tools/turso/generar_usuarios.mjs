// Regenera site/data/erc.local.js con los usuarios y organizaciones de ERC leídos de Turso (solo lectura):
//   usuarios (cuentas) + erc_personas (datos de la persona) + erc_empresas (organización de cada sigla).
//   node NovedAPP/tools/turso/generar_usuarios.mjs            genera el archivo
//   node NovedAPP/tools/turso/generar_usuarios.mjs --simular   solo muestra el resumen (no escribe)
// Reglas (las mismas del importador de archivos, con la organización resuelta desde erc_empresas):
//   · usuario ERC «SIGLA-NOMBRE» → minúsculas; la sigla (prefijo) identifica a la empresa en erc_empresas.
//   · organización = razón social de la empresa de esa sigla, con su tipo (EAI-TERCERO → EAI_TERCEROS). Las empresas de persona natural
//     conservan su razón social; en pantalla se ven como «SIGLA - Organización». La persona es el usuario, no la organización.
//   · de erc_personas se toman nombre, correo, teléfono, cédula y cargo (rol en la empresa) de cada cuenta.
//   · TDC y SEG son organizaciones de GHT. Conductores: organización de tipo CONDUCTOR con el nombre de su empresa transportadora.
//   · se conserva del erc.local.js actual todo lo que no son cuentas de ERC (administrador, tipologías, novedades, etc.).
// Lee TURSO_DATABASE_URL y TURSO_AUTH_TOKEN del .env de la raíz. Sin dependencias (Node 18 o superior).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const aqui = dirname(fileURLToPath(import.meta.url));
const N = require('../js/nucleo.js'), ERC = require('../js/erc.js');
const simular = process.argv.includes('--simular');

for (let dir = aqui, i = 0; i < 6; i++, dir = resolve(dir, '..')) {
    const ruta = join(dir, '.env');
    if (!existsSync(ruta)) continue;
    for (const linea of readFileSync(ruta, 'utf8').split(/\r?\n/)) {
        const m = linea.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
        if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
    }
    break;
}
const { TURSO_DATABASE_URL: url, TURSO_AUTH_TOKEN: token } = process.env;
if (!url || !token) { console.error('Faltan TURSO_DATABASE_URL y TURSO_AUTH_TOKEN (ver .env.example).'); process.exit(1); }
const base = 'https://' + url.replace(/^libsql:\/\//, '');

async function consulta(sql) {
    const r = await fetch(base + '/v2/pipeline', {
        method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ requests: [{ type: 'execute', stmt: { sql } }, { type: 'close' }] }),
    });
    if (!r.ok) throw new Error('Turso respondió HTTP ' + r.status);
    const res = (await r.json()).results[0];
    if (res.type === 'error') throw new Error(res.error.message);
    const { cols, rows } = res.response.result;
    return rows.map(f => Object.fromEntries(f.map((c, i) => [cols[i].name, c.type === 'null' ? '' : String(c.value)])));
}

const norm = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
const CODIGO_APP = { 'EAI-TERCERO': 'EAI_TERCEROS' };
const SIGLA_ORG = /^[A-Z0-9-]{1,10}$/;

const [cuentas, personas, empresasT] = await Promise.all([
    consulta('SELECT id, tipo_actor, nombre, cedula, telefono, correo, usuario, contrasena, activo, creado_en, rol, permiso FROM usuarios'),
    consulta('SELECT sigla, nombre, telefono, correo, cargo, cedula, inactivo FROM erc_personas'),
    consulta("SELECT tipo_actor, sigla, razon_social, municipio_departamento FROM erc_empresas WHERE TRIM(sigla) <> '' ORDER BY id"),
]);

// ── Lo que ya había: se conserva todo lo que no son cuentas de ERC ────────────────────────────────────────────────────────
const archivo = resolve(aqui, '..', '..', 'site', 'data', 'erc.local.js');
if (!existsSync(archivo)) { console.error('No existe ' + archivo + ': genera primero erc.local.js con tools/index.html (aporta tipologías, operaciones y novedades).'); process.exit(1); }
const w = { NA_SEED: {} };
new Function('window', readFileSync(archivo, 'utf8'))(w);
const previo = w.NA_SEED;
const usuariosPrevios = previo.storage_usuarios || {}, orgsPrevias = previo.storage_organizaciones || [];

// ── Empresas por sigla (la primera fila gana) ────────────────────────────────────────────────────────────────────────────
const empresas = new Map();
empresasT.forEach(e => { const k = e.sigla.toUpperCase(); if (!empresas.has(k)) empresas.set(k, { tipoErc: e.tipo_actor, tipo: CODIGO_APP[e.tipo_actor] || e.tipo_actor, razon: e.razon_social.trim(), ubi: e.municipio_departamento.trim() }); });

// ── Personas: se enlazan a su cuenta por correo y, si no, por nombre dentro de la misma sigla ────────────────────────────
const porCorreo = new Map(), porSiglaNombre = new Map();
personas.forEach(p => {
    const c = p.correo.trim().toLowerCase(); if (c && !porCorreo.has(c)) porCorreo.set(c, p);
    const k = p.sigla.toUpperCase() + '|' + norm(p.nombre); if (!porSiglaNombre.has(k)) porSiglaNombre.set(k, p);
});

// ── Usuarios y organizaciones ────────────────────────────────────────────────────────────────────────────────────────────
const usuarios = {}, usados = new Set(), orgsUso = new Map();   // orgsUso: tipo|nombre → {tipo, nombre, sigla, ubi, provisional}
const stats = { cuentas: 0, con_persona: 0, org_resuelta: 0, provisional: 0, persona_natural: 0, sin_correo: 0 };
const usoOrg = (tipo, nombre, sigla, ubi, provisional) => { const k = tipo + '|' + nombre; if (!orgsUso.has(k)) orgsUso.set(k, { tipo, nombre, sigla: provisional ? '' : sigla, ubi: ubi || '', provisional }); };   // una organización compartida no lleva la sigla de una sola cuenta
const nombresPersona = new Set(personas.map(p => norm(p.nombre)));   // para contar las empresas que son una persona natural
const provisionales = [];

cuentas.forEach(r => {
    const login = r.usuario.trim(); if (login === '') return;
    const tipo = r.tipo_actor.trim();
    const sigla = (login.includes('-') ? login.split('-')[0] : login).toUpperCase();
    const rolErc = r.rol.trim().toUpperCase();
    const perfil = rolErc === 'TDC' ? 'torre_control' : (tipo === 'CONDUCTOR' ? 'reportante' : 'gestor');
    const emp = empresas.get(sigla) || null;

    let org, tipoOrg, tipoUsuario = (tipo === 'TDC' || tipo === 'SEG') ? 'GHT' : tipo, prov = false, ubi = '';
    if (tipo === 'TDC') { org = 'TORRE DE CONTROL'; tipoOrg = 'GHT'; }
    else if (tipo === 'SEG') { org = 'SEGURIDAD'; tipoOrg = 'GHT'; }
    else if (tipo === 'CONDUCTOR') { if (emp) { org = emp.razon; ubi = emp.ubi; } else { org = sigla + ' (por asignar)'; prov = true; } tipoOrg = 'CONDUCTOR'; }
    else if (emp) { org = emp.razon; tipoOrg = emp.tipo; ubi = emp.ubi; if (emp.tipo === 'GHT' && tipo !== 'OTT') tipoUsuario = 'GHT'; }
    else if (tipo === 'OTT' && r.nombre.trim() !== '') { org = r.nombre.trim().toUpperCase(); tipoOrg = 'OTT'; }   // cuenta de empresa OTT sin fila en erc_empresas: su nombre es la empresa
    else { org = sigla + ' (por asignar)'; tipoOrg = tipo; prov = true; }
    if (prov) {   // sigla sin empresa en erc_empresas: las de GHT van a la organización GHT; el resto a «SIN ORGANIZACIÓN DEFINIDA» de su tipo
        provisionales.push(login);
        if (/^GHT/.test(sigla)) { org = 'GHT'; tipoOrg = 'GHT'; tipoUsuario = 'GHT'; } else org = 'SIN ORGANIZACIÓN DEFINIDA';
    }
    usoOrg(tipoOrg, org, sigla, ubi, prov);
    stats[prov ? 'provisional' : 'org_resuelta']++;
    if (emp && nombresPersona.has(norm(emp.razon))) stats.persona_natural++;

    // Datos de la persona (erc_personas) para completar la cuenta
    const correoCuenta = r.correo.trim().toLowerCase();
    const p = (correoCuenta && porCorreo.get(correoCuenta)) || porSiglaNombre.get(sigla + '|' + norm(r.nombre)) || null;
    if (p) stats.con_persona++;
    let nombre = (p && p.nombre.trim()) || r.nombre.trim(); if ([...nombre].length < 3) nombre = login;
    let correo = (r.correo.trim() || (p ? p.correo.trim() : '')).toLowerCase();
    const okCorreo = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo); if (!okCorreo) { correo = ''; stats.sin_correo++; }
    const usuario = ERC_nombreUsuario(login);
    usuarios[usuario] = {
        password_hash: N.hashClave(r.contrasena),
        correo, nombre, rol_organizacional: p ? p.cargo.trim().slice(0, 80) : '', perfil, tipo_actor: tipoUsuario, organizacion: org,
        activo: r.activo === '' ? true : r.activo === '1', puede_parametrizar: false, fecha_creacion: r.creado_en,
        erc: true, erc_id: r.id, login_erc: login, sigla,
        cedula: r.cedula.trim() || (p ? p.cedula.trim() : ''), telefono: r.telefono.trim() || (p ? p.telefono.trim() : ''), permiso_erc: r.permiso, rol_erc: rolErc,
    };
    stats.cuentas++;
});
function ERC_nombreUsuario(u) {   // igual que el importador de archivos: minúsculas, sin tildes ni espacios, único
    let x = String(u).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9._-]+/g, '.').replace(/^\.+|\.+$/g, '');
    const orig = x; let i = 2; while (usados.has(x)) x = orig + (i++); usados.add(x); return x;
}

// Del almacén anterior se conservan las cuentas que no son de ERC (administrador, demostración)
Object.keys(usuariosPrevios).forEach(k => { if (!usuarios[k] && !usuariosPrevios[k].erc) usuarios[k] = usuariosPrevios[k]; });

// Organizaciones: las anteriores sin las provisionales «(por asignar)» ni «SIN ORGANIZACIÓN DEFINIDA», más las que usan las cuentas
const esProv = o => /\(por asignar\)$/i.test(o.nombre) || o.nombre === 'SIN ORGANIZACIÓN DEFINIDA';
const orgs = orgsPrevias.filter(o => !esProv(o)).map(o => Object.assign({}, o));
let id = orgs.reduce((m, o) => Math.max(m, parseInt(o.id, 10) || 0), 0);
const siglasUsadas = new Set(orgs.map(o => String(o.sigla || '').toUpperCase()).filter(Boolean));
let nuevas = 0, completadas = 0;
orgsUso.forEach(u => {
    const existente = orgs.find(o => o.tipo_actor === u.tipo && norm(o.nombre) === norm(u.nombre));
    const sigla = (u.tipo !== 'CONDUCTOR' && SIGLA_ORG.test(u.sigla) && !siglasUsadas.has(u.sigla)) ? u.sigla : '';
    if (existente) {
        if (!existente.sigla && sigla) { existente.sigla = sigla; siglasUsadas.add(sigla); completadas++; }
        if (!String(existente.ubicacion || '').trim() && u.ubi) existente.ubicacion = u.ubi.slice(0, 60);
        return;
    }
    orgs.push({ id: ++id, tipo_actor: u.tipo, nombre: u.nombre.slice(0, 100), ubicacion: u.ubi.slice(0, 60), activo: true, sigla, sedes: [] });
    if (sigla) siglasUsadas.add(sigla);
    nuevas++;
});

console.log('Cuentas de ERC: ' + stats.cuentas + ' (con datos de erc_personas: ' + stats.con_persona + '; sin correo válido: ' + stats.sin_correo + ')');
console.log('Organización resuelta desde erc_empresas: ' + stats.org_resuelta + '; sin empresa en erc_empresas (GHT o «SIN ORGANIZACIÓN DEFINIDA»): ' + stats.provisional + '; de persona natural: ' + stats.persona_natural);
console.log('Organizaciones: ' + orgs.length + ' (nuevas: ' + nuevas + '; con sigla agregada: ' + completadas + ')');
if (provisionales.length) console.log('Siglas sin empresa en erc_empresas: ' + Array.from(new Set(provisionales.map(l => (l.includes('-') ? l.split('-')[0] : l).toUpperCase()))).join(', '));
if (simular) { console.log('(simulación: no se escribió nada)'); process.exit(0); }

const salida = {
    version: new Date().toISOString().replace(/\.\d+Z$/, ''),
    storage_usuarios: usuarios, storage_organizaciones: orgs,
    storage_tipologias: previo.storage_tipologias || [], storage_tipos_operacion: previo.storage_tipos_operacion || [],
    storage_novedades_custom: previo.storage_novedades_custom || {}, storage_novedades: previo.storage_novedades || [], storage_notificaciones: previo.storage_notificaciones || [],
};
writeFileSync(archivo, ERC.generarJs(salida));
console.log('Escrito ' + archivo + ' (versión ' + salida.version + '). Al recargar la app se reinicia el almacén local; queda copia en na_respaldo_erc.');
