/* tools/js/catalogo.js — Genera site/data/catalogo.js (tipos de novedad parametrizados) desde el libro «CAPTURA NOVEDADES V6.x.xlsm».
 * Reemplaza a generar_catalogo.py. Lee las hojas:
 *   TIPIFICACION NOVEDADES  eje / tipo 1 / tipo 2 / novedad / tipología (columna L «P»; vacía = la del catálogo anterior o OPR)
 *   NOVED_ACTOR             actores a los que va cada novedad (respondentes)
 *   ACTOR_REPORTA           novedades que puede reportar cada actor
 *   CAUSAS                  causales por novedad
 *   DATOS NECESARIOS        datos a pedir y qué adjuntar
 * No se copian correos, cédulas ni placas: el archivo generado solo tiene el catálogo y se puede subir a git.
 * El libro (.xlsx/.xlsm) es un ZIP con XML: aquí se abre con DecompressionStream, sin librerías. */
'use strict';
(function (raiz, fabrica) {
    const nucleo = typeof require === 'function' && typeof module === 'object' ? require('./nucleo.js') : raiz.NATools;
    if (typeof module === 'object' && module.exports) module.exports = fabrica(nucleo);
    else raiz.NATools = Object.assign(raiz.NATools || {}, fabrica(nucleo));
})(typeof self !== 'undefined' ? self : this, function (N) {

    const ACTORES_VALIDOS = ['7K', 'AdA', 'AdC', 'BDS', 'CECO', 'CEDI', 'EAI', 'EAI_TERCEROS', 'EI', 'ENTIDADES_GOBIERNO', 'EXTERNO', 'GHT', 'OCA', 'OCM', 'OSL', 'OSV',
        'OTA', 'OTM', 'OTT', 'OTT_TERCEROS', 'SPX', 'TTE_INBOUND_DESTINO', 'UC'];
    // BDS (Breakdown Services) ya no es una tipología: es un actor que atiende los tipos que antes la usaban.
    const TIPOLOGIAS = ['SST', 'OPR', 'SEG'];   // OSL es un actor, no una tipología   // GC (Gestión de Calidad) se eliminó: sus tipos ya no se generan
    const GRUPOS = {
        terrestre: ['ott', 'placa', 'conductor', 'auxiliar', 'cedula', 'ota', 'uc', 'eai'],
        aereo: ['mawb', 'hawb', 'num_vuelo', 'ota_aereo', 'piezas_reservadas', 'cajas_reservadas', 'piezas_recibidas', 'cajas_recibidas'],
    };
    const EN_MODAL = { terrestre: new Set(['ott', 'conductor', 'auxiliar', 'cedula', 'placa', 'eai', 'eais', 'uc', 'ota']), aereo: new Set(['mawb', 'hawb', 'vuelo']) };
    const ACRONIMOS = new Set(['EAI', 'EC', 'MAWB', 'HAWB', 'OTT', 'OTT-A', 'OCA', 'OTA', 'UC', 'SST', 'AWB', 'CC', 'ARL', 'ADC', 'USDA', 'FO', 'ICA', 'CEDI', 'CECO', "EAI'S", 'DIAN', 'CBP', 'AMS']);

    // ── Lectura del libro de Excel (ZIP + XML) ────────────────────────────────────────────────────────────────
    // Topes contra libros malformados o maliciosos (zip bomb): un libro real de catálogo pesa pocos MB.
    const MAX_LIBRO = 50 * 1024 * 1024, MAX_PARTE = 200 * 1024 * 1024;
    async function inflar(datos) {
        const lector = new Blob([datos]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
        const trozos = []; let total = 0;
        for (;;) {
            const { done, value } = await lector.read();
            if (done) break;
            total += value.length;
            if (total > MAX_PARTE) { await lector.cancel(); throw new Error('El libro descomprime a un tamaño excesivo; se rechaza por seguridad.'); }
            trozos.push(value);
        }
        const salida = new Uint8Array(total); let p = 0;
        trozos.forEach(t => { salida.set(t, p); p += t.length; });
        return salida;
    }
    /** Devuelve Map nombre-de-archivo → () => Promise<Uint8Array> con el contenido descomprimido. */
    function abrirZip(bytes) {
        if (bytes.length > MAX_LIBRO) throw new Error('El archivo supera los ' + (MAX_LIBRO / 1048576) + ' MB; no parece un libro de catálogo.');
        const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        let fin = -1;
        for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { fin = i; break; }
        if (fin < 0) throw new Error('El archivo no es un libro de Excel válido (no se encontró el directorio del ZIP).');
        const n = dv.getUint16(fin + 10, true); let p = dv.getUint32(fin + 16, true);
        const archivos = new Map(), dec = new TextDecoder('utf-8');
        for (let i = 0; i < n; i++) {
            if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('Directorio del ZIP dañado.');
            const metodo = dv.getUint16(p + 10, true), tam = dv.getUint32(p + 20, true);
            const lNom = dv.getUint16(p + 28, true), lExtra = dv.getUint16(p + 30, true), lCom = dv.getUint16(p + 32, true), desp = dv.getUint32(p + 42, true);
            const nombre = dec.decode(bytes.subarray(p + 46, p + 46 + lNom));
            archivos.set(nombre, async () => {
                const ln = dv.getUint16(desp + 26, true), le = dv.getUint16(desp + 28, true), ini = desp + 30 + ln + le;
                const crudo = bytes.subarray(ini, ini + tam);
                if (metodo === 0) return crudo;
                if (metodo === 8) return inflar(crudo);
                throw new Error('Método de compresión no soportado en el libro: ' + metodo);
            });
            p += 46 + lNom + lExtra + lCom;
        }
        return archivos;
    }
    const aTexto = u8 => new TextDecoder('utf-8').decode(u8);
    const textosT = xml => { const o = []; const re = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>|<t\s*\/>/g; let m; while ((m = re.exec(xml))) o.push(m[1] == null ? '' : N.decodificarEntidades(m[1])); return o.join(''); };
    function numeroColumna(ref) { let n = 0; const m = ref.match(/^[A-Z]+/)[0]; for (let i = 0; i < m.length; i++) n = n * 26 + m.charCodeAt(i) - 64; return n - 1; }
    const atributo = (cad, nombre) => { const m = cad.match(new RegExp('(?:^|\\s)' + nombre + '="([^"]*)"')); return m ? N.decodificarEntidades(m[1]) : null; };

    /** Devuelve Map nombre-de-hoja → filas (listas de texto). */
    async function leerLibro(bytes) {
        const z = abrirZip(bytes);
        const leer = async nombre => { if (!z.has(nombre)) return null; return aTexto(await z.get(nombre)()); };
        const compartidas = [];
        const xmlSS = await leer('xl/sharedStrings.xml');
        if (xmlSS) { const re = /<si(?:\s[^>]*)?>([\s\S]*?)<\/si>|<si\s*\/>/g; let m; while ((m = re.exec(xmlSS))) compartidas.push(m[1] == null ? '' : textosT(m[1])); }
        const wb = await leer('xl/workbook.xml'); if (!wb) throw new Error('El libro no tiene xl/workbook.xml.');
        const rels = new Map();
        const relXml = await leer('xl/_rels/workbook.xml.rels');
        const reRel = /<Relationship\b([^>]*?)\/?>/g; let mr;
        while ((mr = reRel.exec(relXml || ''))) { const id = atributo(mr[1], 'Id'); if (id) rels.set(id, atributo(mr[1], 'Target')); }
        const hojas = new Map();
        const reHoja = /<sheet\b([^>]*?)\/?>/g; let ms;
        while ((ms = reHoja.exec(wb))) {
            const nombre = atributo(ms[1], 'name'), rid = (ms[1].match(/(?:^|\s)r:id="([^"]*)"/) || [])[1];
            let t = String(rels.get(rid) || '').replace(/^\/+/, ''); t = t.startsWith('xl/') ? t : 'xl/' + t;
            const xml = await leer(t); const filas = [];
            if (xml) {
                const reFila = /<row\b[^>]*?(?:\/>|>([\s\S]*?)<\/row>)/g; let mf;
                while ((mf = reFila.exec(xml))) {
                    if (mf[1] == null) continue;
                    const vals = new Map();
                    const reCel = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g; let mc;
                    while ((mc = reCel.exec(mf[1]))) {
                        const attrs = mc[1], cuerpo = mc[2] == null ? '' : mc[2], tp = atributo(attrs, 't'), ref = atributo(attrs, 'r');
                        if (!ref) continue;
                        const v = cuerpo.match(/<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/);
                        let x;
                        if (tp === 'inlineStr') x = textosT(cuerpo);
                        else if (!v) continue;
                        else if (tp === 's') x = compartidas[parseInt(N.decodificarEntidades(v[1]), 10)];
                        else x = N.decodificarEntidades(v[1]);
                        vals.set(numeroColumna(ref), typeof x === 'string' ? x.trim() : (x == null ? '' : x));
                    }
                    if (vals.size) {
                        let m = 0; vals.forEach((_, c) => { if (c >= m) m = c + 1; });   // sin spread: no revienta con filas muy anchas
                        const fila = [];
                        for (let i = 0; i < m; i++) fila.push(vals.has(i) ? vals.get(i) : '');
                        filas.push(fila);
                    }
                }
            }
            hojas.set(nombre, filas);
        }
        return hojas;
    }

    function legible(s) {
        const partes = String(s).split(' ').map(t => {
            const n = N.recortarCaracteres(t, '().,;');
            if (!ACRONIMOS.has(n.toUpperCase())) return t.toLowerCase();
            const m = t.match(/[).,;]+$/);
            return (t.startsWith('(') ? '(' : '') + n.toUpperCase() + (m ? m[0] : '');
        });
        return partes.join(' ').replace(/[a-záéíóúñ]/, c => c.toUpperCase());
    }
    const sumar = (m, k) => m.set(k, (m.get(k) || 0) + 1);

    /**
     * hojas: resultado de leerLibro(); semillaTexto: contenido de site/data/seed.js (trae catalogo_novedades y taxonomia).
     * Devuelve { js, version, log }.
     */
    function generarCatalogo(hojas, semillaTexto, ahoraFecha) {
        const ahoraD = ahoraFecha || new Date();
        const log = [];
        const seed = JSON.parse(semillaTexto.slice(semillaTexto.indexOf('{'), semillaTexto.lastIndexOf('}') + 1));
        const base = {}; Object.keys(seed.catalogo_novedades || {}).forEach(k => { base[N.normClave(k)] = seed.catalogo_novedades[k]; });
        const canon = {};
        Object.keys(seed.taxonomia || {}).forEach(eje => {
            canon[N.normClave(eje)] = eje;
            Object.keys(seed.taxonomia[eje]).forEach(tipo => {
                canon[N.normClave(tipo)] = tipo;
                (seed.taxonomia[eje][tipo] || []).forEach(sub => { canon[N.normClave(sub)] = sub; });
            });
        });
        canon[N.normClave('UNIDAD EMPAQUE')] = 'Unidad de Empaque'; canon[N.normClave('EMPACHE')] = 'Empaque';

        const hoja = prefijo => {
            for (const [k, v] of hojas) if (k.toUpperCase().startsWith(prefijo)) return v;
            throw new Error('Falta la hoja «' + prefijo + '» en el libro de Excel.');
        };
        const tip = hoja('TIPIFICACION'), na = hoja('NOVED_ACTOR'), ar = hoja('ACTOR_REPORTA'), ca = hoja('CAUSAS'), dn = hoja('DATOS NECESARIOS');

        const filas = tip.slice(1).filter(r => r.length > 10 && r[10]).map(r => r.concat(Array(Math.max(0, 16 - r.length)).fill('')));
        const titulos = new Map(), duplicadas = [];
        filas.forEach(r => {
            const t = String(r[10]).trim();
            if (titulos.has(N.normClave(t))) { duplicadas.push(t); return; }
            titulos.set(N.normClave(t), r);
        });
        const nombreDe = new Map(); titulos.forEach((r, k) => nombreDe.set(k, String(r[10]).trim()));

        // respondentes: columna «X_ACTOR» → actores de las filas de abajo
        const resp = new Map(), descartados = new Map();
        (na[0] || []).forEach((cab, j) => {
            if (!cab) return;
            const k = N.normClave(String(cab).replace(/_ACTOR$/, ''));
            const lista = [];
            na.slice(1).forEach(r => {
                const v = r.length > j ? r[j] : '';
                String(v).split(/[,;/\s]+/).forEach(tok0 => {
                    const tok = tok0.trim().replace(/-/g, '_');
                    if (!tok) return;
                    const ok = ACTORES_VALIDOS.find(a => a.toLowerCase() === tok.toLowerCase());
                    if (ok) { if (!lista.includes(ok)) lista.push(ok); }
                    else if (!titulos.has(N.normClave(tok)) && tok.length <= 14) sumar(descartados, tok);
                });
            });
            resp.set(k, lista);
        });
        // reportantes: cada columna es un actor y debajo sus novedades
        const rep = new Map();
        (ar[0] || []).forEach((cab, j) => {
            const a = String(cab).replace(/_REPOR$/, '').trim();
            const ok = ACTORES_VALIDOS.find(x => x.toLowerCase() === a.toLowerCase());
            if (!ok) { if (a) sumar(descartados, a + ' (reporta)'); return; }
            ar.slice(1).forEach(r => {
                const v = r.length > j ? r[j] : '';
                if (v && titulos.has(N.normClave(v))) { const k = N.normClave(v); if (!rep.has(k)) rep.set(k, []); if (!rep.get(k).includes(ok)) rep.get(k).push(ok); }
            });
        });
        // causas
        const causas = new Map();
        (ca[0] || []).forEach((cab, j) => {
            const k = N.normClave(cab);
            if (titulos.has(k)) {
                const vistos = [];
                ca.slice(1).forEach(r => { const v = r.length > j ? String(r[j]).trim() : ''; if (v && !vistos.includes(v)) vistos.push(v); });
                causas.set(k, vistos);
            }
        });
        // datos necesarios / adjuntar
        const datos = new Map();
        dn.slice(1).forEach(r => {
            if (r.length > 1 && titulos.has(N.normClave(r[1])) && !datos.has(N.normClave(r[1]))) datos.set(N.normClave(r[1]), [r.length > 2 ? r[2] : '', r.length > 3 ? r[3] : '']);
        });

        const ahora = N.fechaHoraTexto(ahoraD);
        const tipos = {}, sinResp = []; let tipOtro = 0; const resumen = { campos: 0, adjuntar: 0, causas: 0 };
        titulos.forEach((r, k) => {
            const titulo = nombreDe.get(k);
            const prev = base[k] || {};
            const L = String(r[11]).trim().toUpperCase();
            if (L === 'GC') return;   // tipología eliminada: no se genera el tipo
            const tipologia = TIPOLOGIAS.includes(L) ? L : (TIPOLOGIAS.includes(prev.tipologia) ? prev.tipologia : 'OPR');
            if (L && L !== 'BDS' && !TIPOLOGIAS.includes(L)) tipOtro++;
            const eje = canon[N.normClave(r[5])] || N.titulo(r[5]), tcls = canon[N.normClave(r[7])] || N.titulo(r[7]), sub = canon[N.normClave(r[9])] || N.titulo(r[9]);
            let respondentes = (resp.get(k) && resp.get(k).length) ? resp.get(k) : (prev.respondentes || []).filter(a => ACTORES_VALIDOS.includes(a));
            if (L === 'BDS' && !respondentes.includes('BDS')) respondentes = respondentes.concat('BDS');   // lo que antes era tipología BDS lo atiende el actor BDS
            const reportantes = (rep.get(k) && rep.get(k).length) ? rep.get(k) : (prev.actores_reportantes || []).filter(a => ACTORES_VALIDOS.includes(a));
            const [dTxt0, adj0] = datos.get(k) || ['', ''];
            const dTxt = String(dTxt0), adj = String(adj0);
            const partes = [];
            dTxt.split(/[\n/]+/).forEach(p0 => {
                let p = p0.replace(/\s+/g, ' ').trim().replace(/\.+$/, '');
                p = p.replace(/\s*COPIAR A.*$/i, '').trim();
                if (p && !partes.includes(p)) partes.push(p);
            });
            const claves = new Set(partes.map(p => p.toLowerCase().replace(/[^a-z0-9]/g, '')));
            const tiene = (...xs) => xs.some(x => claves.has(x));
            const terr = Boolean(prev.involucra_terrestre) || tiene('ott', 'conductor', 'placa');
            const vuelo = Boolean(prev.involucra_vuelo) || tiene('mawb', 'hawb');
            const campos = [];
            const pideDespacho = tiene('fechadespacho');   // «Fecha despacho»: no es un campo de texto, activa Despacho en el encabezado del formulario
            partes.forEach(p => {
                const c = p.toLowerCase().replace(/[^a-z0-9]/g, '');
                if (c === 'fechadespacho') return;
                if (terr && EN_MODAL.terrestre.has(c)) return;
                if (vuelo && EN_MODAL.aereo.has(c)) return;
                campos.push({ nombre: legible(p), tipo: 'text', requerido: false });
            });
            const adjTxt = adj.replace(/\n/g, ' ').replace(/\s+/g, ' ').replace(/\s*\/\s*/g, ' / ').trim().replace(/\.+$/, '');
            // Los campos de cada grupo son los que el tipo pide en «datos necesarios» (el formulario exige todos los habilitados):
            // nunca los 8 de golpe. Sin datos explícitos: lo mínimo (empresa, placa, conductor) o (MAWB, HAWB).
            const tMap = { ott: 'ott', placa: 'placa', conductor: 'conductor', auxiliar: 'auxiliar', cedula: 'cedula', ota: 'ota', uc: 'uc', eai: 'eai', eais: 'eai' };
            const aMap = { mawb: 'mawb', hawb: 'hawb', vuelo: 'num_vuelo', numerodevuelo: 'num_vuelo' };
            const cg = {};
            if (terr) {
                const ft = Object.keys(tMap).filter(k2 => claves.has(k2)).map(k2 => tMap[k2]);
                cg.terrestre = ft.length ? GRUPOS.terrestre.filter(x => ft.includes(x) || x === 'ott') : ['ott', 'placa', 'conductor'];   // la empresa (OTT) siempre; se rellena sola
            }
            if (vuelo) {
                const fa = Object.keys(aMap).filter(k2 => claves.has(k2)).map(k2 => aMap[k2]);
                const sel = GRUPOS.aereo.filter(x => fa.includes(x));
                cg.aereo = sel.length ? sel : ['mawb', 'hawb'];
            }
            const listaCausas = (causas.get(k) && causas.get(k).length) ? causas.get(k) : (prev.causales || []);
            if (campos.length) resumen.campos++;
            if (adjTxt) resumen.adjuntar++;
            if (listaCausas.length) resumen.causas++;
            if (!respondentes.length) sinResp.push(titulo);
            tipos[titulo] = {
                titulo, eje, tipo_cls: tcls, subtipo: sub,
                tipo_operacion: ['exportacion', 'importacion', 'mvcs'],
                tipologia, tipologias: [tipologia], descripcion: '',
                requiere_respuesta: respondentes.length > 0, requiere_adjunto: false,
                adjuntar_texto: adjTxt ? legible(adjTxt) : '',
                involucra_terrestre: terr, involucra_vuelo: vuelo, involucra_tiempos: false,
                notificar_admin: true, notificar_torre: true,
                actores_reportantes: reportantes, actores_respondentes: respondentes, actores_etiquetables: respondentes,
                causales: listaCausas, campos_grupo: cg, campos, info_necesaria: pideDespacho ? [{ nombre: 'Despacho', tipo: 'text' }] : [],
                activo: true, datos_minimos: campos.map(c => c.nombre).join(', '),
                creado_por: 'catalogo V6.19', fecha_creacion: ahora,
            };
        });

        const version = N.fechaCompacta(ahoraD);
        const js = "/* GENERADO por tools/index.html (herramienta «Catálogo de novedades») desde CAPTURA NOVEDADES V6.19 (hoja TIPIFICACION NOVEDADES y complementos).\n" +
            " * Solo catálogo de tipos de novedad: sin correos, cédulas ni placas. Agrega los tipos que aún no existan; no pisa los ya parametrizados. */\n" +
            "(function () {\n  var c = " + JSON.stringify({ version, tipos }) + ";\n" +
            "  window.NA_CATALOGO = { version: c.version, total: Object.keys(c.tipos).length };\n" +
            "  window.NA_SEED = window.NA_SEED || {};\n" +
            "  var s = window.NA_SEED.storage_novedades_custom;\n" +
            "  if (!s || Array.isArray(s)) s = window.NA_SEED.storage_novedades_custom = {};\n" +
            "  Object.keys(c.tipos).forEach(function (k) { if (!s[k] || s[k].creado_por === 'catalogo V6.19') s[k] = c.tipos[k]; });\n" +
            "  try {   // almacén del navegador ya sembrado: se agregan solo los tipos que falten (no se borra nada)\n" +
            "    var ls = window.localStorage, kk = 'novedapp.v1.novedades_custom';\n" +
            "    if (ls.getItem('novedapp.catalogo.version') !== c.version) {\n" +
            "      var raw = ls.getItem(kk);\n" +
            "      if (raw !== null) {\n" +
            "        var o = JSON.parse(raw); if (!o || Array.isArray(o)) o = {};\n" +
            "        Object.keys(c.tipos).forEach(function (k) { if (!o[k] || o[k].creado_por === 'catalogo V6.19') o[k] = c.tipos[k]; });\n" +
            "        ls.setItem(kk, JSON.stringify(o));\n" +
            "      }\n" +
            "      ls.setItem('novedapp.catalogo.version', c.version);\n" +
            "    }\n" +
            "  } catch (e) { /* sin almacenamiento: queda la siembra en memoria */ }\n" +
            "})();\n";
        const nTipos = Object.keys(tipos).length;
        log.push('Tipos generados: ' + nTipos + ' | filas en la hoja: ' + filas.length + ' | repetidas descartadas: ' + duplicadas.length);
        log.push('Ya estaban en el catálogo anterior: ' + Object.keys(tipos).filter(k => base[N.normClave(k)]).length + ' | nuevos: ' + Object.keys(tipos).filter(k => !base[N.normClave(k)]).length);
        log.push('Con campos: ' + resumen.campos + ' | con qué adjuntar: ' + resumen.adjuntar + ' | con causas: ' + resumen.causas);
        log.push('Sin respondentes (Torre de Control los define): ' + sinResp.length);
        const desc = Array.from(descartados.entries()).sort((a, b) => b[1] - a[1]);
        log.push('Actores del libro que no existen en NovedApp (omitidos): ' + (desc.length ? desc.map(([k, n]) => k + ' ×' + n).join(', ') : 'ninguno'));
        if (duplicadas.length) log.push('Repetidas: ' + Array.from(new Set(duplicadas)).sort().join(', '));
        return { js, version, log, tipos };
    }

    return { leerLibro, generarCatalogo };
});
