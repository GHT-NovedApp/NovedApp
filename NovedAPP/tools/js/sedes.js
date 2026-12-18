/* tools/js/sedes.js — Genera site/data/sedes.js desde «sedes-empresas.csv» (EntityType, FarmGroup, Sede, EntityName, Empresa, ComapanyName).
 * Reemplaza a generar_sedes.py. Una empresa (columna Empresa = sigla) agrupa varias sedes (columna Sede = código de la sede).
 * El archivo generado solo trae nombres de empresas y sedes: se puede subir a git. */
'use strict';
(function (raiz, fabrica) {
    const nucleo = typeof require === 'function' && typeof module === 'object' ? require('./nucleo.js') : raiz.NATools;
    if (typeof module === 'object' && module.exports) module.exports = fabrica(nucleo);
    else raiz.NATools = Object.assign(raiz.NATools || {}, fabrica(nucleo));
})(typeof self !== 'undefined' ? self : this, function (N) {

    const limpiar = s => String(s == null ? '' : s).trim().replace(/\s+/g, ' ');

    function generarSedes(csvTexto, ahora) {
        ahora = ahora || new Date();
        const filas = N.leerCsvConEncabezados(csvTexto, ',');
        const log = [];
        const empresas = new Map();
        filas.forEach(f => {
            const sigla = String(f.Empresa || '').trim().toUpperCase();
            const cod = String(f.Sede || '').trim().toUpperCase();
            if (!sigla || !cod) return;
            if (!empresas.has(sigla)) {
                empresas.set(sigla, { sigla, nombre: limpiar(f.ComapanyName || f.CompanyName), grupo: String(f.FarmGroup || '').trim(), tipo: String(f.EntityType || '').trim(), sedes: [] });
            }
            const e = empresas.get(sigla);
            if (e.sedes.some(s => s.codigo === cod)) return;
            e.sedes.push({ codigo: cod, nombre: limpiar(f.EntityName), activa: true });
        });
        // un código de sede no puede pertenecer a dos empresas distintas
        const dueno = {};
        empresas.forEach(e => e.sedes.forEach(s => {
            if (dueno[s.codigo] && dueno[s.codigo] !== e.sigla) log.push('AVISO: la sede ' + s.codigo + ' aparece en ' + dueno[s.codigo] + ' y ' + e.sigla);
            dueno[s.codigo] = e.sigla;
        }));
        empresas.forEach(e => { if (e.sigla.includes('-')) log.push('AVISO: la sigla ' + e.sigla + ' lleva guion; el login corta el usuario en el primer guion y no la reconocerá'); });
        const version = N.fechaCompacta(ahora);
        const lista = Array.from(empresas.values()).sort((a, b) => (a.sigla < b.sigla ? -1 : a.sigla > b.sigla ? 1 : 0));
        const js = "/* GENERADO por tools/index.html (herramienta «Empresas y sedes») desde sedes-empresas.csv. Empresas (sigla) y sus sedes. */\n" +
            "window.NA_SEDES = " + JSON.stringify({ version, empresas: lista }) + ";\n";
        log.push('Empresas: ' + lista.length + ' | sedes: ' + lista.reduce((a, e) => a + e.sedes.length, 0) + ' | con varias sedes: ' + lista.filter(e => e.sedes.length > 1).length);
        return { js, version, log };
    }

    return { generarSedes };
});
