// Genera site/data/erc_actores.local.js con los tipos de actor y las siglas de la tabla erc_empresas de Turso (solo lectura).
//   node NovedAPP/tools/turso/generar_actores.mjs
// La parametrización de usuarios usa ese archivo para sus listas «Tipo de actor» y «Actor» (sigla). No se sube a git.
// Lee TURSO_DATABASE_URL y TURSO_AUTH_TOKEN del .env de la raíz del repositorio. Sin dependencias (Node 18 o superior).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const aqui = dirname(fileURLToPath(import.meta.url));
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

const r = await fetch('https://' + url.replace(/^libsql:\/\//, '') + '/v2/pipeline', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ requests: [{ type: 'execute', stmt: { sql: "SELECT tipo_actor, sigla, razon_social, municipio_departamento FROM erc_empresas WHERE TRIM(tipo_actor) <> '' AND TRIM(sigla) <> '' ORDER BY tipo_actor, sigla" } }, { type: 'close' }] }),
});
if (!r.ok) { console.error('Turso respondió HTTP ' + r.status); process.exit(1); }
const res = (await r.json()).results[0];
if (res.type === 'error') { console.error(res.error.message); process.exit(1); }

// Los tipos de ERC se guardan con el código que ya usa la app cuando es el mismo tipo con otro nombre.
const CODIGO_APP = { 'EAI-TERCERO': 'EAI_TERCEROS' };
const actores = {}, tipos = new Map();   // actores: codigo app → [{sigla, razon}] sin siglas repetidas
res.response.result.rows.forEach(f => {
    const [tipoErc, sigla, razon, ubi] = f.map(c => (c.value == null ? '' : String(c.value).trim()));
    const cod = CODIGO_APP[tipoErc] || tipoErc;
    const lista = actores[cod] = actores[cod] || [];
    if (!lista.some(x => x.sigla.toUpperCase() === sigla.toUpperCase())) lista.push({ sigla, razon, ubi });
    tipos.set(cod, tipoErc);
});

const version = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
const salida = { version, tipos: Array.from(tipos, ([codigo, erc]) => ({ codigo, erc })), actores };
const destino = resolve(aqui, '..', '..', 'site', 'data', 'erc_actores.local.js');
writeFileSync(destino,
    '/* GENERADO por tools/turso/generar_actores.mjs desde erc_empresas (Turso) — NO SUBIR A GIT.\n' +
    ' * Se carga solo desde localhost / file://. Alimenta las listas «Tipo de actor» y «Actor» (sigla) de Parametrización → Usuarios. */\n' +
    'window.NA_ERC_ACTORES = ' + JSON.stringify(salida) + ';\n');
console.log('Escrito ' + destino);
console.table(salida.tipos.map(t => ({ tipo: t.codigo, 'en ERC': t.erc, siglas: actores[t.codigo].length })));
