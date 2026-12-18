/* tools/js/erc.js — Importador de usuarios de ERC → site/data/erc.local.js (entorno LOCAL para probar NovedApp con esas cuentas).
 * Reemplaza a importar_erc.php: mismas reglas, en JavaScript puro.
 *
 * Reglas (acordadas con el equipo):
 *   · usuario ERC «SIGLA-NOMBRE» → se guarda en minúsculas; la sigla (prefijo) identifica a la empresa.
 *   · rol ERC = TDC → permiso «Torre de Control». Conductores → «Reportante». Los demás → «Gestor» (reportan y gestionan).
 *   · Torre de Control (TDC) y Seguridad (SEG) son organizaciones de GHT: el tipo de actor queda GHT.
 *   · EAI / AdC: la finca sale de relacion_siglas.json (editable); sin relación → organización provisional «SIGLA (por asignar)».
 *   · Cuentas de empresa OTT (usuario de 2-3 letras sin guion): su nombre es la empresa; se busca la organización OTT de NovedApp con
 *     ese nombre y, si no existe, se crea. Sus conductores heredan la empresa por la sigla.
 *   · Las contraseñas de ERC vienen en texto plano en el JSON; aquí se guardan solo como hash con sal (s256$sal$hash).
 */
'use strict';
(function (raiz, fabrica) {
    const nucleo = typeof require === 'function' && typeof module === 'object' ? require('./nucleo.js') : raiz.NATools;
    if (typeof module === 'object' && module.exports) module.exports = fabrica(nucleo);
    else raiz.NATools = Object.assign(raiz.NATools || {}, fabrica(nucleo));
})(typeof self !== 'undefined' ? self : this, function (N) {

    const PALABRAS_VACIAS = ['SAS', 'S', 'A', 'DE', 'LA', 'EL', 'Y', 'LTDA'];
    const ACRONIMOS = ['EAI', 'EC', 'MAWB', 'HAWB', 'OTT', 'OTT-A', 'OCA', 'OTA', 'UC', 'SST', 'AWB', 'CC', 'ARL', 'ADC', 'USDA', 'FO', 'ICA', 'CEDI', 'CECO'];
    const SIN_TILDES = { 'Á': 'a', 'É': 'e', 'Í': 'i', 'Ó': 'o', 'Ú': 'u', 'Ñ': 'n', 'á': 'a', 'é': 'e', 'í': 'i', 'ó': 'o', 'ú': 'u', 'ñ': 'n' };

    const unicos = a => Array.from(new Set(a));
    const comoLista = x => Array.isArray(x) ? x : Object.values(x || {});

    function similitud(a, b) {
        const ta = unicos(N.normEspacios(a).split(' ')).filter(t => !PALABRAS_VACIAS.includes(t));
        const tb = unicos(N.normEspacios(b).split(' ')).filter(t => !PALABRAS_VACIAS.includes(t));
        const u = unicos(ta.concat(tb)).length;
        return u ? ta.filter(t => tb.includes(t)).length / u : 0;
    }
    function nombreUsuario(u, usados) {
        let x = String(u).replace(/[ÁÉÍÓÚÑáéíóúñ]/g, c => SIN_TILDES[c]).toLowerCase();
        x = x.replace(/[^a-z0-9._-]+/g, '.').replace(/^\.+|\.+$/g, '');
        const orig = x; let i = 2;
        while (usados.has(x)) x = orig + (i++);
        usados.add(x);
        return x;
    }
    /** Equivale a filter_var($c, FILTER_VALIDATE_EMAIL). */
    function correoValido(c) {
        if (!/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/.test(c)) return false;
        const local = c.split('@')[0];
        return !(local.startsWith('.') || local.endsWith('.') || local.includes('..'));
    }
    /** «Datos necesarios» y «qué adjuntar» en minúsculas legibles, conservando siglas (EAI, OTT, MAWB…). */
    function legible(s) {
        const partes = s.split(' ').map(t => {
            const n = N.recortarCaracteres(t, '().,;');
            if (!ACRONIMOS.includes(n.toUpperCase())) return t.toLowerCase();
            const z = t.match(/[).,;]+$/);
            return (t.charAt(0) === '(' ? '(' : '') + n.toUpperCase() + (z ? z[0] : '');
        });
        return partes.join(' ').replace(/\p{L}/u, c => c.toUpperCase());
    }

    /** Texto de site/data/erc.local.js a partir de las listas ya resueltas (lo usan el importador de archivos y el de Turso). */
    function generarJs(salida) {
        return "/* GENERADO por tools/index.html (herramienta «Usuarios de ERC») — NO SUBIR A GIT (contiene datos de personas y hashes de contraseñas).\n" +
        " * Se carga solo desde localhost / file://. Fuerza el modo local (sin Supabase) para probar sin tocar el servidor. */\n" +
        "(function () {\n  var d = " + JSON.stringify(salida) + ";\n" +
        "  window.NA_SEED = window.NA_SEED || {};\n" +
        "  Object.keys(d).forEach(function (k) { if (k !== 'version') window.NA_SEED[k] = d[k]; });\n" +
        "  window.NA_ERC = { version: d.version };\n" +
        "  if (window.NA_SUPABASE) window.NA_SUPABASE.url = '';   // modo local: no se toca el servidor\n" +
        "  try {   // si el archivo cambió, se vuelve a sembrar el almacén local del navegador\n" +
        "    var ls = window.localStorage;\n" +
        "    if (ls.getItem('novedapp.erc.version') !== d.version) {\n" +
        "      var claves = Object.keys(ls).filter(function (k) { return k.indexOf('novedapp.') === 0; });\n" +
        "      try {   // respaldo del último almacén (una sola copia, fuera del prefijo novedapp.): si falla o no cabe, se sigue sin él\n" +
        "        if (claves.length) {\n" +
        "          var datos = {}; claves.forEach(function (k) { datos[k] = ls.getItem(k); });\n" +
        "          ls.setItem('na_respaldo_erc', JSON.stringify({ fecha: new Date().toISOString(), version_anterior: ls.getItem('novedapp.erc.version'), datos: datos }));\n" +
        "        }\n" +
        "      } catch (e) { /* sin espacio para el respaldo */ }\n" +
        "      claves.forEach(function (k) { ls.removeItem(k); });\n" +
        "      ls.setItem('novedapp.erc.version', d.version);\n" +
        "    }\n" +
        "  } catch (e) { /* sin almacenamiento: se usa la memoria */ }\n" +
        "})();\n";
    }

    /**
     * entrada: {
     *   erc:          lista de usuarios del JSON de ERC,
     *   relacion:     contenido de relacion_siglas.json,
     *   orgsSeed:     organizaciones del almacén de NovedApp (organizaciones.json),
     *   usuariosDemo: usuarios de demostración del almacén (usuarios.json) — se conservan para entrar como administrador,
     *   almacen:      { tipologias, tipos_operacion, novedades_custom, novedades, notificaciones } (resto del almacén),
     *   operCsv:      texto del CSV «Listado_Novedades_Operativas» (opcional),
     *   ahora:        fecha de generación (opcional)
     * }
     * Devuelve { js, version, stats, log }.
     */
    function importarErc(entrada) {
        const relacion = entrada.relacion || {};
        const orgsSeed = comoLista(entrada.orgsSeed);
        const usuariosDemo = entrada.usuariosDemo || {};
        const almacen = entrada.almacen || {};
        const ahora = entrada.ahora || new Date();
        const log = [];
        if (!entrada.erc || typeof entrada.erc !== 'object') throw new Error('El archivo de ERC no es un JSON válido (se esperaba una lista de usuarios).');
        const erc = comoLista(entrada.erc);

        // 1) Cuentas de empresa OTT: sigla (usuario) → nombre de la empresa → organización OTT de NovedApp
        const orgsOtt = orgsSeed.filter(o => (o.tipo_actor || '') === 'OTT');
        const porNombreOtt = new Map(orgsOtt.map(o => [N.normEspacios(o.nombre), o.nombre]));
        const empresaDe = new Map();     // sigla (MAYÚSCULAS) → nombre de la empresa transportadora
        erc.forEach(r => {
            const u = String(r.usuario == null ? '' : r.usuario);
            if ((r.tipo_actor || '') === 'OTT' && !u.includes('-') && u.length <= 3 && String(r.nombre == null ? '' : r.nombre).trim() !== '') empresaDe.set(u.toUpperCase(), String(r.nombre).trim());
        });
        const orgOttDe = new Map();      // sigla → nombre de organización (existente o nueva)
        const nuevasOtt = new Set();
        empresaDe.forEach((empresa, sigla) => {
            let elegida = porNombreOtt.has(N.normEspacios(empresa)) ? porNombreOtt.get(N.normEspacios(empresa)) : null;
            if (elegida === null) {                                    // parecido razonable y único
                let mejor = null, seg = 0, mejorP = 0;
                orgsOtt.forEach(o => { const p = similitud(empresa, o.nombre); if (p > mejorP) { seg = mejorP; mejorP = p; mejor = o.nombre; } else if (p > seg) seg = p; });
                if (mejor !== null && mejorP >= 0.67 && mejorP - seg >= 0.2) elegida = mejor;
            }
            if (elegida === null) {                                    // el nombre de ERC está contenido en una sola organización (TRANSBEDOYA ⊂ TRANSBEDOYA VALLEJO)
                const tE = unicos(N.normEspacios(empresa).split(' ')).filter(t => !PALABRAS_VACIAS.includes(t) && t !== '');
                const solidez = tE.length > 0 && (tE.length >= 2 || tE[0].length >= 7);   // evita nombres de una sola palabra corta
                const cont = [];
                if (solidez) orgsOtt.forEach(o => { const tO = N.normEspacios(o.nombre).split(' ').filter(t => !PALABRAS_VACIAS.includes(t)); if (tE.every(t => tO.includes(t))) cont.push(o.nombre); });
                if (cont.length === 1) elegida = cont[0];
            }
            if (elegida === null) { elegida = empresa.toUpperCase(); nuevasOtt.add(elegida); }
            orgOttDe.set(sigla, elegida);
        });

        // 2) Construir usuarios y organizaciones
        const usuarios = {}, usados = new Set(), orgsNuevas = new Map();
        const stats = { total: 0, perfil: {}, org_asignada: 0, org_provisional: 0, sin_nombre: 0, sin_correo: 0 };
        const agregaOrg = (tipo, nombre, provisional) => orgsNuevas.set(tipo + '|' + nombre, { tipo_actor: tipo, nombre, provisional });
        erc.forEach(r => {
            const login = String(r.usuario == null ? '' : r.usuario); if (login === '') return;
            const tipo = String(r.tipo_actor == null ? '' : r.tipo_actor);
            const sigla = login.includes('-') ? login.split('-')[0].toUpperCase() : login.toUpperCase();
            const rol = String(r.rol == null ? '' : r.rol).trim().toUpperCase();
            const perfil = rol === 'TDC' ? 'torre_control' : (tipo === 'CONDUCTOR' ? 'reportante' : 'gestor');

            let org, prov = false;       // organización
            if (tipo === 'EAI' || tipo === 'AdC') {
                const o = (relacion[tipo] || {})[sigla];
                org = o == null ? null : o;
                if (org === null) { org = sigla + ' (por asignar)'; prov = true; agregaOrg(tipo, org, true); }
            } else if (tipo === 'OTT') {
                org = orgOttDe.has(sigla) ? orgOttDe.get(sigla) : null;
                if (org === null) { org = sigla + ' (por asignar)'; prov = true; agregaOrg('OTT', org, true); }
                else if (nuevasOtt.has(org)) agregaOrg('OTT', org, false);
            } else if (tipo === 'CONDUCTOR') {
                org = orgOttDe.has(sigla) ? orgOttDe.get(sigla) : (sigla + ' (por asignar)'); prov = !orgOttDe.has(sigla);
                agregaOrg('CONDUCTOR', org, prov);                      // los conductores se agrupan bajo el nombre de su empresa
            } else if (tipo === 'TDC') { org = 'TORRE DE CONTROL'; agregaOrg('GHT', org, false); }   // Torre de Control es una organización de GHT
            else if (tipo === 'SEG') { org = 'SEGURIDAD'; agregaOrg('GHT', org, false); }            // Seguridad también
            else { org = sigla + ' (por asignar)'; prov = true; agregaOrg(tipo, org, true); }
            stats[prov ? 'org_provisional' : 'org_asignada']++;

            let nombre = String(r.nombre == null ? '' : r.nombre).trim(); if ([...nombre].length < 3) { nombre = login; stats.sin_nombre++; }
            let correo = String(r.correo == null ? '' : r.correo).trim().toLowerCase(); if (!correoValido(correo)) { correo = ''; stats.sin_correo++; }
            const clave = String(r.contrasena == null ? '' : r.contrasena);
            usuarios[nombreUsuario(login, usados)] = {
                password_hash: N.hashClave(clave),
                correo, nombre, rol_organizacional: '', perfil, tipo_actor: (tipo === 'TDC' || tipo === 'SEG') ? 'GHT' : tipo, organizacion: org,
                activo: String(r.activo == null ? '1' : r.activo) === '1', puede_parametrizar: false, fecha_creacion: String(r.creado_en == null ? '' : r.creado_en),
                erc: true, erc_id: String(r.id == null ? '' : r.id), login_erc: login, sigla,
                cedula: String(r.cedula == null ? '' : r.cedula), telefono: String(r.telefono == null ? '' : r.telefono), permiso_erc: String(r.permiso == null ? '' : r.permiso), rol_erc: rol,
            };
            stats.total++; stats.perfil[perfil] = (stats.perfil[perfil] || 0) + 1;
        });

        // Usuarios de demostración del almacén: se conservan (para entrar como administrador) con la clave en hash con sal
        Object.keys(usuariosDemo).forEach(k => {
            if (Object.prototype.hasOwnProperty.call(usuarios, k)) return;
            const u = Object.assign({}, usuariosDemo[k]); const clave = String(u.password == null ? '' : u.password); delete u.password;
            u.password_hash = N.hashClave(clave); usuarios[k] = u;
        });
        // Organizaciones: las existentes + las nuevas/provisionales (con id consecutivo)
        const orgs = orgsSeed.slice(); let id = 0; orgs.forEach(o => { id = Math.max(id, parseInt(o.id, 10) || 0); });
        const existe = new Set(orgs.map(o => o.tipo_actor + '|' + N.normEspacios(o.nombre)));
        orgsNuevas.forEach(o => {
            if (existe.has(o.tipo_actor + '|' + N.normEspacios(o.nombre))) return;
            orgs.push({ id: ++id, tipo_actor: o.tipo_actor, nombre: o.nombre, ubicacion: '', activo: true });
        });

        // Tipos de novedad: se completan con «datos necesarios» y «qué adjuntar» del CSV de Operativas (opcional).
        // Los datos pasan a «campos del formulario» OPCIONALES; los que ya tienen campo en un modal de grupo habilitado no se repiten.
        const custom = JSON.parse(JSON.stringify(almacen.novedades_custom || {})); let enriquecidos = 0;
        if (entrada.operCsv && String(entrada.operCsv).trim() !== '') {
            const filas = N.leerCsv(entrada.operCsv, ',');
            const cab = filas.shift() || [];
            const iD = cab.indexOf('Datos_Necesarios'), iA = cab.indexOf('Adjuntar');
            if (iD === -1 || iA === -1) log.push('AVISO: el CSV de operativas no trae las columnas «Datos_Necesarios» y «Adjuntar»; no se completó nada.');
            else {
                const enModal = { terrestre: ['ott', 'conductor', 'auxiliar', 'cedula', 'placa', 'eai', 'uc', 'ota'], aereo: ['mawb', 'hawb', 'vuelo'] };
                const vistos = new Set();
                filas.forEach(f => {
                    const titulo = String(f[0] == null ? '' : f[0]).trim();
                    if (titulo === '' || !Object.prototype.hasOwnProperty.call(custom, titulo) || vistos.has(titulo)) return;
                    vistos.add(titulo); const tipo = custom[titulo];
                    let texto = N.decodificarEntidades(f[iD] == null ? '' : f[iD]).replace(/<br\s*\/?>/gi, '\n');
                    const existentes = (tipo.campos || []).map(c => N.normEspacios(c.nombre));
                    texto.split(/[\n:]+/).forEach(parte0 => {
                        let parte = parte0.replace(/\s+/g, ' ').trim().replace(/\s*COPIAR A.*$/i, '').trim();   // «copiar a SST…» es una instrucción, no un campo
                        if (parte === '') return;
                        const clave = N.normEspacios(parte).toLowerCase();
                        if (tipo.involucra_terrestre && enModal.terrestre.includes(clave)) return;
                        if (tipo.involucra_vuelo && enModal.aereo.includes(clave)) return;
                        if (existentes.includes(N.normEspacios(parte))) return;
                        (tipo.campos = tipo.campos || []).push({ nombre: legible(parte), tipo: 'text', requerido: false }); existentes.push(N.normEspacios(parte));
                    });
                    const adj = String(f[iA] == null ? '' : f[iA]).replace(/\s+/g, ' ').replace(/\s*\/\s*/g, ' / ').trim();
                    if (adj !== '' && !tipo.adjuntar_texto) tipo.adjuntar_texto = legible(adj).replace(/\.+$/, '');
                    tipo.datos_minimos = (tipo.campos || []).map(c => c.nombre).join(', ');
                    enriquecidos++;
                });
            }
        }
        log.push('Tipos de novedad completados desde el CSV: ' + enriquecidos);

        const version = N.fechaIso(ahora);
        const salida = {
            version, storage_usuarios: usuarios, storage_organizaciones: orgs,
            storage_tipologias: almacen.tipologias || [], storage_tipos_operacion: almacen.tipos_operacion || [],
            storage_novedades_custom: custom, storage_novedades: almacen.novedades || [], storage_notificaciones: almacen.notificaciones || [],
        };
        const js = generarJs(salida);
        log.push('Usuarios importados: ' + stats.total);
        log.push('Permisos: ' + JSON.stringify(stats.perfil));
        log.push('Con organización asignada: ' + stats.org_asignada + '; provisional («por asignar»): ' + stats.org_provisional);
        log.push('Sin nombre (se usa el usuario): ' + stats.sin_nombre + '; sin correo válido: ' + stats.sin_correo);
        log.push('Cuentas de empresa OTT: ' + empresaDe.size + ' (enlazadas a una organización existente: ' + (empresaDe.size - nuevasOtt.size) + '; nuevas: ' + nuevasOtt.size + ')');
        log.push('Organizaciones nuevas o provisionales: ' + orgsNuevas.size);
        return { js, version, stats, log };
    }

    return { importarErc, generarJs };
});
