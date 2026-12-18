/* tools/js/empresas.js — Genera site/data/empresas_erc.local.js desde «erc_empresas.csv» (tabla de empresas de ERC: sigla → razón social).
 * La app lo usa para ubicar a los usuarios de ERC cuya sigla no está en la tabla de sedes (organizaciones «SIGLA (por asignar)»).
 * Reglas:
 *   · Tipo de la organización según el tipo de empresa en ERC: EAI → EAI, EAI-TERCERO → EAI_TERCEROS, OTT → OTT, GHT → GHT, AdC → AdC.
 *     (Otros tipos de empresa —OTA, UC, OCA…— no se usan para ubicar usuarios y se omiten.)
 *   · Empresa de tipo GHT: sus usuarios pasan al tipo de actor GHT (como Torre de Control y Seguridad).
 *   · Alias: algunas siglas de usuarios no coinciden con la de la tabla (DAWN → DWF «DAWN FLOWERS SAS»).
 * Es un archivo LOCAL (no se sube a git): algunas «empresas» son personas naturales. */
'use strict';
(function (raiz, fabrica) {
    const nucleo = typeof require === 'function' && typeof module === 'object' ? require('./nucleo.js') : raiz.NATools;
    if (typeof module === 'object' && module.exports) module.exports = fabrica(nucleo);
    else raiz.NATools = Object.assign(raiz.NATools || {}, fabrica(nucleo));
})(typeof self !== 'undefined' ? self : this, function (N) {

    const TIPO_ORG = { 'EAI': 'EAI', 'EAI-TERCERO': 'EAI_TERCEROS', 'OTT': 'OTT', 'GHT': 'GHT', 'ADC': 'AdC' };
    const ALIAS = { DAWN: 'DWF' };   // sigla del usuario → sigla en la tabla de empresas

    function generarEmpresasErc(csvTexto, ahora) {
        ahora = ahora || new Date();
        const filas = N.leerCsvConEncabezados(csvTexto, ',');
        const log = [], siglas = {}, omitidos = {};
        let sinNombre = 0;
        filas.forEach(f => {
            const sigla = String(f.sigla || '').trim().toUpperCase();
            const org = String(f.razon_social || '').trim().replace(/\s+/g, ' ').toUpperCase();
            const tipoErc = String(f.tipo_actor || '').trim().toUpperCase();
            if (!sigla) return;
            if (!org) { sinNombre++; return; }
            const tipoOrg = TIPO_ORG[tipoErc];
            if (!tipoOrg) { omitidos[tipoErc || '(vacío)'] = (omitidos[tipoErc || '(vacío)'] || 0) + 1; return; }
            if (Object.prototype.hasOwnProperty.call(siglas, sigla)) return;   // la primera fila de cada sigla manda
            const e = { org, tipo_org: tipoOrg };
            if (tipoOrg === 'GHT') e.tipo_usuario = 'GHT';
            siglas[sigla] = e;
        });
        Object.keys(ALIAS).forEach(a => {
            if (siglas[ALIAS[a]] && !siglas[a]) { siglas[a] = Object.assign({}, siglas[ALIAS[a]]); log.push('Alias: ' + a + ' → ' + ALIAS[a] + ' (' + siglas[a].org + ')'); }
        });
        const version = N.fechaCompacta(ahora);
        const js = "/* GENERADO por tools/index.html (herramienta «Empresas de ERC») desde erc_empresas.csv — NO SUBIR A GIT.\n" +
            " * Se carga solo desde localhost / file://. La app lo aplica una vez por versión a los usuarios de ERC que quedaron «por asignar». */\n" +
            "window.NA_EMPRESAS_ERC = " + JSON.stringify({ version, siglas }) + ";\n";
        const porTipo = {}; Object.values(siglas).forEach(e => { porTipo[e.tipo_org] = (porTipo[e.tipo_org] || 0) + 1; });
        log.unshift('Empresas con sigla y tipo reconocido: ' + Object.keys(siglas).length + ' ' + JSON.stringify(porTipo));
        if (Object.keys(omitidos).length) log.push('Omitidas por tipo de empresa sin uso (' + Object.values(omitidos).reduce((a, b) => a + b, 0) + '): ' + JSON.stringify(omitidos));
        if (sinNombre) log.push('Sin razón social: ' + sinNombre);
        return { js, version, siglas, log };
    }

    return { generarEmpresasErc };
});
