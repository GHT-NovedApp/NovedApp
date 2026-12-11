#!/usr/bin/env node
/* Genera supabase/seed/seed.completo.local.js (ignorado por git) para probar NovedApp contra un proyecto Supabase de pruebas
 * SIN usar datos de ERC (ni erc_empresas, ni erc_personas, ni usuarios de ERC).
 *
 * Fuentes (todas ya están en el repositorio):
 *   site/data/seed.js      tipologías y actores por operación
 *   site/data/catalogo.js  catálogo de tipos de novedad (sin correos, cédulas ni placas)
 *   site/data/sedes.js     empresas, siglas y sedes
 * Los usuarios son inventados (correos @example.invalid). No se escribe nada en la red.
 *
 *   node generar_local.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const sitio = path.join(aqui, '../../site/data');
globalThis.window = {};
await import(pathToFileURL(path.join(sitio, 'seed.js')).href);
await import(pathToFileURL(path.join(sitio, 'sedes.js')).href);
new Function('window', fs.readFileSync(path.join(sitio, 'catalogo.js'), 'utf8'))(window);   // agrega storage_novedades_custom
const S = window.NA_SEED, SEDES = window.NA_SEDES;
delete globalThis.window;

const ahora = '2026-01-01 00:00:00';
const OPERACIONES = { exportacion: ['EXP', 'Exportación'], importacion: ['IMP', 'Importación'], mvcs: ['MVCS', 'MVCS'] };
const tipos_actor = Object.keys(S.actores_por_operacion);

// Organizaciones: las empresas de sedes.js (con sigla y sedes) + una organización de ejemplo por cada otro tipo de actor
const orgs = SEDES.empresas.map((e, i) => ({ id: i + 1, tipo_actor: 'EAI', nombre: e.nombre, ubicacion: '', activo: true, sigla: e.sigla,
    sedes: e.sedes.map(s => ({ codigo: s.codigo, nombre: s.nombre, activa: s.activa !== false })) }));
tipos_actor.filter(t => t !== 'EAI').forEach(t => orgs.push({ id: orgs.length + 1, tipo_actor: t, nombre: 'ACTOR DE PRUEBA ' + t, ubicacion: '', activo: true }));

const tipologias = Object.entries(S.tipologias_taxonomia).map(([codigo, texto], i) => ({
    id: i + 1, codigo, nombre: String(texto).replace(/^[^—]*—\s*/, ''), descripcion: '', estado: 1, fecha_creacion: ahora }));
const tipos_operacion = Object.entries(OPERACIONES).map(([clave, [codigo, nombre]], i) => ({ id: i + 1, codigo, clave, nombre, descripcion: '', estado: 1, fecha_creacion: ahora }));

// Usuarios inventados: uno por perfil, más un gestor y un reportante en la primera empresa con sedes
const base = SEDES.empresas.find(e => e.sedes.length > 1) || SEDES.empresas[0];
const u = (nombre, perfil, tipo_actor, organizacion, extra) => Object.assign({ password_hash: 'x', correo: nombre.toLowerCase().replace(/\s+/g, '.') + '@example.invalid',
    nombre, rol_organizacional: '', perfil, tipo_actor, organizacion, activo: true, puede_parametrizar: perfil === 'administrador', fecha_creacion: ahora }, extra || {});
const usuarios = {
    'admin.prueba': u('Admin Prueba', 'administrador', 'GHT', 'ACTOR DE PRUEBA GHT'),
    'torre.prueba': u('Torre Prueba', 'torre_control', 'GHT', 'ACTOR DE PRUEBA GHT'),
    'gestor.prueba': u('Gestor Prueba', 'gestor', 'EAI', base.nombre, { sigla: base.sigla, sedes: [] }),
    'reportante.prueba': u('Reportante Prueba', 'reportante', 'EAI', base.nombre, { sigla: base.sigla, sedes: [] }),
};
if (!tipos_actor.includes('GHT')) { Object.values(usuarios).forEach(x => { if (x.tipo_actor === 'GHT') { x.tipo_actor = 'EAI'; x.organizacion = base.nombre; x.sigla = base.sigla; } }); orgs.splice(orgs.findIndex(o => o.nombre === 'ACTOR DE PRUEBA GHT'), 1); }

const salida = { ...S, storage_organizaciones: orgs, storage_tipologias: tipologias, storage_tipos_operacion: tipos_operacion,
    storage_usuarios: usuarios, storage_novedades: {}, storage_notificaciones: {} };
delete salida.novedades_ejemplo;
const destino = path.join(aqui, 'seed.completo.local.js');
fs.writeFileSync(destino, '/* GENERADO por generar_local.mjs. Datos de prueba sin ERC. No se sube al repositorio. */\nwindow.NA_SEED = ' + JSON.stringify(salida) + ';\n');
console.log(`Escrito ${path.relative(process.cwd(), destino)}: ${orgs.length} organizaciones, ${tipologias.length} tipologías, ${tipos_operacion.length} tipos de operación, ${Object.keys(S.storage_novedades_custom).length} tipos de novedad, ${Object.keys(usuarios).length} usuarios.`);
