// Explorador de solo lectura de la base de Turso (sin dependencias; requiere Node 18 o superior).
//   node NovedAPP/tools/turso/ver_tablas.mjs                    lista las tablas con su número de filas
//   node NovedAPP/tools/turso/ver_tablas.mjs usuarios           columnas y primeras 10 filas de «usuarios»
//   node NovedAPP/tools/turso/ver_tablas.mjs usuarios 50        primeras 50 filas
// Lee TURSO_DATABASE_URL y TURSO_AUTH_TOKEN del archivo .env de la raíz del repositorio (no se sube a git).
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

function cargarEnv() {
    let dir = dirname(fileURLToPath(import.meta.url));
    for (let i = 0; i < 6; i++, dir = resolve(dir, '..')) {
        const ruta = join(dir, '.env');
        if (!existsSync(ruta)) continue;
        for (const linea of readFileSync(ruta, 'utf8').split(/\r?\n/)) {
            const m = linea.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
            if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
        }
        return ruta;
    }
    return null;
}
cargarEnv();
const { TURSO_DATABASE_URL: url, TURSO_AUTH_TOKEN: token } = process.env;
if (!url || !token) { console.error('Faltan TURSO_DATABASE_URL y TURSO_AUTH_TOKEN (créalos en el .env de la raíz; ver .env.example).'); process.exit(1); }
const base = 'https://' + url.replace(/^libsql:\/\//, '');

/** Ejecuta una sentencia y devuelve { cols, filas } con los valores ya convertidos. */
async function ejecutar(sql, args = []) {
    const r = await fetch(base + '/v2/pipeline', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ requests: [{ type: 'execute', stmt: { sql, args: args.map(v => ({ type: 'text', value: String(v) })) } }, { type: 'close' }] }),
    });
    if (!r.ok) throw new Error('Turso respondió HTTP ' + r.status + (r.status === 401 ? ' (token inválido o vencido)' : ''));
    const res = (await r.json()).results[0];
    if (res.type === 'error') throw new Error(res.error.message);
    const { cols, rows } = res.response.result;
    const valor = c => (c.type === 'null' ? null : c.type === 'blob' ? '<blob>' : c.type === 'integer' || c.type === 'float' ? Number(c.value) : c.value);
    return { cols: cols.map(c => c.name), filas: rows.map(f => Object.fromEntries(f.map((c, i) => [cols[i].name, valor(c)]))) };
}

const q = s => '"' + s.replace(/"/g, '""') + '"';   // identificador entre comillas
const [tabla, limiteArg] = process.argv.slice(2);

try {
    const { filas: tablas } = await ejecutar("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name");
    if (!tabla) {
        const salida = [];
        for (const { name } of tablas) salida.push({ tabla: name, filas: (await ejecutar('SELECT COUNT(*) AS n FROM ' + q(name))).filas[0].n });
        console.table(salida);
        console.log(salida.length + ' tablas. Para ver una: node NovedAPP/tools/turso/ver_tablas.mjs <tabla> [filas]');
    } else {
        if (!tablas.some(t => t.name === tabla)) { console.error('No existe la tabla «' + tabla + '». Tablas: ' + tablas.map(t => t.name).join(', ')); process.exit(1); }   // el nombre solo se usa si está en la lista real
        const limite = Math.min(Math.max(parseInt(limiteArg, 10) || 10, 1), 1000);
        const cols = await ejecutar('PRAGMA table_info(' + q(tabla) + ')');
        console.log('Columnas de ' + tabla + ':');
        console.table(cols.filas.map(c => ({ columna: c.name, tipo: c.type, obligatoria: c.notnull ? 'sí' : '', clave: c.pk ? 'PK' : '' })));
        const datos = await ejecutar('SELECT * FROM ' + q(tabla) + ' LIMIT ' + limite);
        console.log('Primeras ' + datos.filas.length + ' filas:');
        console.table(datos.filas);
    }
} catch (e) { console.error('Error: ' + e.message); process.exit(1); }
