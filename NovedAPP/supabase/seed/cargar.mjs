#!/usr/bin/env node
/* Carga inicial de NovedApp en Supabase a partir de site/data/seed.js (el almacén original).
 *
 *   node cargar.mjs --simular      Solo valida y cuenta lo que se cargaría. No toca la red.
 *   node cargar.mjs                Carga de verdad. Necesita SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY en el entorno.
 *
 * Opciones:  --clave-demo   Usa las contraseñas originales del almacén (admin123…). SOLO para pruebas locales: el sitio de
 *                           GitHub Pages es público y esas claves están en el repositorio.
 *            --dominio=x    Dominio del correo sintético de Auth (por defecto, el de js/supabase-config.js).
 *
 * Es repetible: los catálogos, novedades y notificaciones se «upsertan»; los usuarios que ya existen se omiten (no se les cambia la clave).
 * Las novedades de ejemplo del PHP original (novedades_ejemplo) NO se migran, según el documento de datos (G-6).
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const args = new Set(process.argv.slice(2));
const opt = (n) => (process.argv.find((a) => a.startsWith(`--${n}=`)) || '').split('=')[1];
const SIMULAR = args.has('--simular'), CLAVE_DEMO = args.has('--clave-demo');

// Los archivos del sitio son scripts de navegador: se cargan con un `window` temporal
globalThis.window = {};
// site/data/seed.js ya no lleva los datos storage_* (incluían claves de demo); la copia completa vive solo en local (ignorada por git)
const SEED_LOCAL = path.join(aqui, 'seed.completo.local.js');
await import(pathToFileURL(fs.existsSync(SEED_LOCAL) ? SEED_LOCAL : path.join(aqui, '../../site/data/seed.js')).href);
await import(pathToFileURL(path.join(aqui, '../../site/js/backend-map.js')).href);
await import(pathToFileURL(path.join(aqui, '../../site/js/supabase-config.js')).href);
const { NA_SEED: S, NA_MAP: M, NA_SUPABASE: CFG } = window;
delete globalThis.window;

const DOMINIO = opt('dominio') || CFG.dominio || 'novedapp.local';
const correoAuth = (u) => `${u}@${DOMINIO}`;
const fuente = {
  organizaciones: S.storage_organizaciones, tipos_operacion: S.storage_tipos_operacion, tipologias: S.storage_tipologias,
  novedades_custom: S.storage_novedades_custom, usuarios: S.storage_usuarios, novedades: S.storage_novedades, notificaciones: S.storage_notificaciones,
};
const filas = Object.fromEntries(Object.entries(fuente).map(([n, v]) => [n, M.aFilas(n, v).map((x) => x.fila)]));

console.log(SIMULAR ? '== SIMULACIÓN (no se escribe nada) ==' : '== CARGA REAL ==');
Object.entries(filas).forEach(([n, f]) => console.log(`  ${M.DEF[n].tabla.padEnd(16)} ${String(f.length).padStart(5)} filas`));
const usuarios = new Set(filas.usuarios.map((u) => u.nombre_usuario));
const huerfanos = (arr, campo) => [...new Set(arr.map((x) => x[campo]).filter((v) => !usuarios.has(v)))];
console.log('  Aviso: referencias a usuarios que ya no existen (se conservan como historia, sin clave foránea):');
console.log('    reportantes de novedades:', huerfanos(filas.novedades, 'usuario_reportante').join(', ') || '—');
console.log('    dueños de notificaciones:', huerfanos(filas.notificaciones, 'usuario').join(', ') || '—');
if (SIMULAR) { console.log('\nTodo se mapeó sin errores. Para cargar: node cargar.mjs'); process.exit(0); }

// ── Carga real ────────────────────────────────────────────────────────────────────────────────────────────────────────
const url = process.env.SUPABASE_URL || CFG.url, clave = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
if (!url || !clave) { console.error('\nFalta SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY (Project Settings › API). Esa clave NO se pega en el código ni se sube al repositorio.'); process.exit(1); }
const { createClient } = await import('@supabase/supabase-js');
const sb = createClient(url, clave, { auth: { persistSession: false, autoRefreshToken: false } });
const falla = (donde, e) => { console.error(`\nError en ${donde}:`, e.message || e); process.exit(1); };

async function upsert(nombre, conflicto) {
  const d = M.DEF[nombre], lote = 500;
  for (let i = 0; i < filas[nombre].length; i += lote) {
    const { error } = await sb.from(d.tabla).upsert(filas[nombre].slice(i, i + lote), { onConflict: conflicto || d.pk.join(',') });
    if (error) falla(d.tabla, error);
  }
  console.log(`  ✔ ${d.tabla}`);
}
const alfabeto = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
const claveAleatoria = () => Array.from(crypto.randomBytes(14), (b) => alfabeto[b % alfabeto.length]).join('');

console.log('\nCatálogos…');
await upsert('organizaciones'); await upsert('tipos_operacion'); await upsert('tipologias'); await upsert('novedades_custom');

console.log('\nUsuarios (cuentas de Auth + fila en `usuario`)…');
const { data: existentes, error: e0 } = await sb.from('usuario').select('nombre_usuario');
if (e0) falla('usuario', e0);
const yaEstan = new Set(existentes.map((u) => u.nombre_usuario));
const credenciales = [['usuario', 'perfil', 'clave_temporal']];
for (const fila of filas.usuarios) {
  const u = fila.nombre_usuario;
  if (yaEstan.has(u)) { console.log(`  = ${u} ya existe, se omite`); continue; }
  const pass = CLAVE_DEMO ? S.storage_usuarios[u].password : claveAleatoria();
  let { data, error } = await sb.auth.admin.createUser({ email: correoAuth(u), password: pass, email_confirm: true, user_metadata: { usuario: u } });
  if (error && /already|registered|exists/i.test(error.message)) {   // cuenta de Auth huérfana de una carga interrumpida: se reutiliza
    const lista = await sb.auth.admin.listUsers({ page: 1, perPage: 1000 });
    const previo = lista.data?.users?.find((x) => x.email === correoAuth(u));
    if (!previo) falla(`crear ${u}`, error);
    const r = await sb.auth.admin.updateUserById(previo.id, { password: pass });
    if (r.error) falla(`actualizar ${u}`, r.error);
    data = { user: previo }; error = null;
  }
  if (error) falla(`crear ${u}`, error);
  const { error: e2 } = await sb.from('usuario').insert({ ...fila, auth_id: data.user.id });
  if (e2) { await sb.auth.admin.deleteUser(data.user.id); falla(`fila de ${u}`, e2); }
  credenciales.push([u, fila.perfil, pass]);
  console.log(`  + ${u}`);
}
if (credenciales.length > 1) {
  const archivo = path.join(aqui, 'credenciales.local.csv');
  fs.writeFileSync(archivo, credenciales.map((r) => r.join(',')).join('\n') + '\n', { mode: 0o600 });
  console.log(`\n  Claves ${CLAVE_DEMO ? 'ORIGINALES (modo demo)' : 'temporales aleatorias'} guardadas en ${archivo}`);
  console.log('  Entrégalas por un canal seguro y bórralas. El archivo está en .gitignore.');
}

console.log('\nNovedades y notificaciones…');
await upsert('novedades'); await upsert('notificaciones');
const { error: eSeq } = await sb.rpc('sync_secuencias');
if (eSeq) falla('sync_secuencias', eSeq);

console.log('\nVerificación:');
for (const n of Object.keys(filas)) {
  const { count, error } = await sb.from(M.DEF[n].tabla).select('*', { count: 'exact', head: true });
  if (error) falla(M.DEF[n].tabla, error);
  console.log(`  ${M.DEF[n].tabla.padEnd(16)} origen ${String(filas[n].length).padStart(5)} · base ${String(count).padStart(5)}`);
}
console.log('\nListo.');
