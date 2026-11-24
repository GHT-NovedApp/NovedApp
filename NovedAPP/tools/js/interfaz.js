/* tools/js/interfaz.js — Conecta la página tools/index.html con las herramientas (erc.js, sedes.js, catalogo.js).
 * Lee los archivos que eliges, ejecuta la herramienta y escribe el resultado en site/data/ (si elegiste la carpeta del proyecto)
 * o lo descarga. Nada se envía a ningún servidor. */
'use strict';
(function () {
    const T = window.NATools;
    const $ = id => document.getElementById(id);
    const soportaCarpeta = typeof window.showDirectoryPicker === 'function';
    let proyecto = null;   // FileSystemDirectoryHandle de la carpeta NovedAPP

    // ── Carpeta del proyecto ───────────────────────────────────────────────────────────────────────────────────
    async function subcarpeta(raiz, ruta) {
        let d = raiz;
        for (const parte of ruta.split('/').filter(Boolean)) d = await d.getDirectoryHandle(parte);
        return d;
    }
    async function leerProyecto(ruta) {   // texto del archivo o null si no existe
        const partes = ruta.split('/'), nombre = partes.pop();
        try {
            const dir = await subcarpeta(proyecto, partes.join('/'));
            return await (await (await dir.getFileHandle(nombre)).getFile()).text();
        } catch (e) { if (e && e.name === 'NotFoundError') return null; throw e; }
    }
    async function escribirProyecto(ruta, texto) {
        const partes = ruta.split('/'), nombre = partes.pop();
        const dir = await subcarpeta(proyecto, partes.join('/'));
        const w = await (await dir.getFileHandle(nombre, { create: true })).createWritable();
        await w.write(texto); await w.close();
    }
    function descargar(nombre, texto) {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([texto], { type: 'text/javascript;charset=utf-8' }));
        a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }
    /** Escribe en el proyecto o descarga. Devuelve el mensaje para el registro. */
    async function entregar(nombre, texto, ruta) {
        const kb = Math.round(new Blob([texto]).size / 1024) + ' KB';
        if (proyecto) { await escribirProyecto(ruta, texto); return '✔ Escrito en ' + ruta + ' (' + kb + ')'; }
        descargar(nombre, texto);
        return '✔ Descargado ' + nombre + ' (' + kb + '). Cópialo a NovedAPP/' + ruta + '.';
    }
    function refrescarCarpeta() {
        document.querySelectorAll('[data-sin-carpeta]').forEach(el => el.classList.toggle('oculto', !!proyecto));
        const e = $('estado-carpeta');
        e.textContent = proyecto ? 'Carpeta elegida: ' + proyecto.name + ' ✓ — el resultado se escribe en site/data/' : 'Sin carpeta elegida: los archivos se descargarán.';
        e.classList.toggle('estado--ok', !!proyecto);
    }
    $('nota-soporte').hidden = soportaCarpeta;
    if (!soportaCarpeta) $('btn-carpeta').disabled = true;
    $('btn-carpeta').addEventListener('click', async () => {
        try {
            const h = await window.showDirectoryPicker({ id: 'novedapp-proyecto', mode: 'readwrite' });
            try { await subcarpeta(h, 'site/data'); await subcarpeta(h, 'tools'); }
            catch (e) { $('estado-carpeta').textContent = 'Esa carpeta no parece NovedAPP (debe contener «site/data» y «tools»). Elige la carpeta NovedAPP.'; $('estado-carpeta').classList.remove('estado--ok'); return; }
            proyecto = h; refrescarCarpeta();
        } catch (e) { if (!e || e.name !== 'AbortError') $('estado-carpeta').textContent = 'No se pudo abrir la carpeta: ' + (e && e.message); }
    });
    refrescarCarpeta();

    // ── Utilidades de la interfaz ──────────────────────────────────────────────────────────────────────────────
    const quitarBom = t => (t.charCodeAt(0) === 0xFEFF ? t.slice(1) : t);
    function leerJson(texto, nombre) {
        try { return JSON.parse(quitarBom(texto)); } catch (e) { throw new Error('«' + nombre + '» no es un JSON válido (' + e.message + ').'); }
    }
    function pintar(log, lineas, esError) {
        log.hidden = false; log.classList.toggle('log--error', !!esError);
        log.textContent = lineas.join('\n');
        log.scrollTop = 0;
    }
    async function ejecutar(botones, idLog, trabajo) {
        const log = $(idLog);
        botones.forEach(b => { b.disabled = true; });
        pintar(log, ['Procesando…'], false);
        try { pintar(log, await trabajo(), false); }
        catch (e) { console.error(e); pintar(log, ['✖ No se pudo completar: ' + (e && e.message ? e.message : e)], true); }
        finally { botones.forEach(b => { b.disabled = false; }); }
    }
    async function textoDe(idInput, obligatorio, mensaje) {
        const f = $(idInput).files[0];
        if (!f) { if (obligatorio) throw new Error(mensaje); return ''; }
        return f.text();
    }

    // ── Usuarios de ERC ────────────────────────────────────────────────────────────────────────────────────────
    async function trabajoErc(simular) {
        const ercTxt = await textoDe('erc-json', true, 'Elige el JSON de usuarios de ERC.');
        const archivos = Array.from($('erc-almacen').files);
        if (!archivos.length) throw new Error('Elige los archivos .json de la carpeta «storage» del almacén de NovedApp (organizaciones, usuarios, tipologias, …).');
        const almacen = {};
        for (const f of archivos) almacen[f.name.replace(/\.json$/i, '').toLowerCase()] = leerJson(await f.text(), f.name);
        if (!almacen.organizaciones) throw new Error('Entre los archivos del almacén falta «organizaciones.json».');
        let relTxt;
        if (proyecto) { relTxt = await leerProyecto('tools/erc/relacion_siglas.json'); if (relTxt === null) throw new Error('No se encontró tools/erc/relacion_siglas.json en la carpeta elegida.'); }
        else relTxt = await textoDe('erc-relacion', true, 'Elige relacion_siglas.json (o elige la carpeta del proyecto en el paso 1).');
        const operCsv = await textoDe('erc-oper', false);
        const r = T.importarErc({
            erc: leerJson(ercTxt, $('erc-json').files[0].name), relacion: leerJson(relTxt, 'relacion_siglas.json'),
            orgsSeed: almacen.organizaciones, usuariosDemo: almacen.usuarios,
            almacen: { tipologias: almacen.tipologias, tipos_operacion: almacen.tipos_operacion, novedades_custom: almacen.novedades_custom, novedades: almacen.novedades, notificaciones: almacen.notificaciones },
            operCsv,
        });
        const lineas = r.log.slice();
        const faltan = ['usuarios', 'tipologias', 'tipos_operacion', 'novedades_custom', 'novedades', 'notificaciones'].filter(k => !almacen[k]);
        if (faltan.length) lineas.push('AVISO: no se eligieron estos archivos del almacén y quedan vacíos: ' + faltan.join(', ') + '.');
        if (simular) { lineas.push('', '(simulación: no se escribió nada)'); return lineas; }
        if (!window.confirm('Se reemplazará erc.local.js y la app reiniciará el almacén local del navegador (se pierden las pruebas guardadas en él). ¿Continuar?')) { lineas.push('', 'Cancelado: no se escribió nada.'); return lineas; }
        lineas.push('', await entregar('erc.local.js', r.js, 'site/data/erc.local.js'));
        return lineas;
    }
    $('erc-simular').addEventListener('click', () => ejecutar([$('erc-simular'), $('erc-generar')], 'log-erc', () => trabajoErc(true)));
    $('erc-generar').addEventListener('click', () => ejecutar([$('erc-simular'), $('erc-generar')], 'log-erc', () => trabajoErc(false)));

    // ── Empresas y sedes ───────────────────────────────────────────────────────────────────────────────────────
    $('sedes-generar').addEventListener('click', () => ejecutar([$('sedes-generar')], 'log-sedes', async () => {
        const csv = await textoDe('sedes-csv', true, 'Elige el CSV de empresas y sedes.');
        const r = T.generarSedes(csv);
        return r.log.concat(['', await entregar('sedes.js', r.js, 'site/data/sedes.js')]);
    }));

    // ── Empresas de ERC ────────────────────────────────────────────────────────────────────────────────────────
    $('emp-generar').addEventListener('click', () => ejecutar([$('emp-generar')], 'log-emp', async () => {
        const csv = await textoDe('emp-csv', true, 'Elige el CSV de empresas de ERC (erc_empresas.csv).');
        const r = T.generarEmpresasErc(csv);
        if (!Object.keys(r.siglas).length) return ['✖ No se escribió nada: no se reconoció ninguna empresa. ¿Es el archivo erc_empresas.csv (columnas sigla, razon_social, tipo_actor)?'];
        return r.log.concat(['', await entregar('empresas_erc.local.js', r.js, 'site/data/empresas_erc.local.js')]);
    }));

    // ── Catálogo de novedades ──────────────────────────────────────────────────────────────────────────────────
    $('cat-generar').addEventListener('click', () => ejecutar([$('cat-generar')], 'log-cat', async () => {
        const f = $('cat-libro').files[0];
        if (!f) throw new Error('Elige el libro de Excel (CAPTURA NOVEDADES …).');
        let semilla;
        if (proyecto) { semilla = await leerProyecto('site/data/seed.js'); if (semilla === null) throw new Error('No se encontró site/data/seed.js en la carpeta elegida.'); }
        else semilla = await textoDe('cat-seed', true, 'Elige seed.js (o elige la carpeta del proyecto en el paso 1).');
        const hojas = await T.leerLibro(new Uint8Array(await f.arrayBuffer()));
        const r = T.generarCatalogo(hojas, semilla);
        const lineas = r.log.slice();
        const n = Object.keys(r.tipos).length;
        if (n < 50) {   // un libro con otra distribución de columnas da casi cero tipos: no se sobrescribe el catálogo actual
            return ['✖ No se escribió nada: solo se generaron ' + n + ' tipos, es muy poco. Probablemente este libro tiene otra distribución de columnas en la hoja «TIPIFICACION NOVEDADES» (la novedad debe estar en la columna K y la tipología en la L). Prueba con otra versión del libro.', ''].concat(lineas);
        }
        lineas.push('', await entregar('catalogo.js', r.js, 'site/data/catalogo.js'));
        return lineas;
    }));
})();
