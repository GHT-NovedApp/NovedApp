/* tools/js/nucleo.js — Utilidades compartidas por las herramientas de datos (normalización de texto, CSV, hash de claves, fechas).
 * JavaScript puro, sin librerías. Funciona en el navegador (window.NATools) y en Node (require), para poder probarlo. */
'use strict';
(function (raiz, fabrica) {
    if (typeof module === 'object' && module.exports) module.exports = fabrica();
    else raiz.NATools = Object.assign(raiz.NATools || {}, fabrica());
})(typeof self !== 'undefined' ? self : this, function () {

    // ── Texto ────────────────────────────────────────────────────────────────────────────────────────────────────
    const ACENTOS = { 'Á': 'A', 'É': 'E', 'Í': 'I', 'Ó': 'O', 'Ú': 'U', 'Ü': 'U', 'Ñ': 'N' };

    /** Mayúsculas sin tildes, solo A-Z, 0-9 y espacios simples (para comparar nombres de empresas). */
    function normEspacios(s) {
        const t = String(s == null ? '' : s).toUpperCase().replace(/[ÁÉÍÓÚÜÑ]/g, c => ACENTOS[c]);
        return t.replace(/[^A-Z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
    }
    /** Mayúsculas sin tildes ni símbolos ni espacios (clave de comparación de títulos). */
    function normClave(x) {
        return String(x == null ? '' : x).toUpperCase().replace(/[ÑÁÉÍÓÚÜ]/g, c => 'NAEIOUU'['ÑÁÉÍÓÚÜ'.indexOf(c)]).replace(/[^A-Z0-9]/g, '');
    }
    /** Python str.title(): primera letra de cada palabra en mayúscula y el resto en minúscula. */
    function titulo(s) {
        return String(s == null ? '' : s).replace(/\p{L}+/gu, w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
    }
    /** Quita de los extremos cualquiera de los caracteres indicados (como trim($t, '().,;') de PHP). */
    function recortarCaracteres(s, chars) {
        let a = 0, b = s.length;
        while (a < b && chars.indexOf(s[a]) !== -1) a++;
        while (b > a && chars.indexOf(s[b - 1]) !== -1) b--;
        return s.slice(a, b);
    }
    const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú', ntilde: 'ñ',
        Aacute: 'Á', Eacute: 'É', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', Ntilde: 'Ñ', uuml: 'ü', Uuml: 'Ü' };
    /** Decodifica entidades HTML/XML (&amp; &#225; &#xE1; …). */
    function decodificarEntidades(s) {
        return String(s).replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, (m, e) => {
            if (e[0] === '#') {
                const cp = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
                return isNaN(cp) ? m : String.fromCodePoint(cp);
            }
            return Object.prototype.hasOwnProperty.call(ENTIDADES, e) ? ENTIDADES[e] : m;
        });
    }

    // ── CSV (RFC 4180: comillas dobles, saltos de línea dentro de comillas) ───────────────────────────────────────
    function leerCsv(texto, delimitador) {
        const d = delimitador || ',';
        let t = String(texto == null ? '' : texto);
        if (t.charCodeAt(0) === 0xFEFF) t = t.slice(1);
        const filas = []; let fila = [], campo = '', comillas = false, hayCampo = false;
        for (let i = 0; i < t.length; i++) {
            const c = t[i];
            if (comillas) {
                if (c === '"') { if (t[i + 1] === '"') { campo += '"'; i++; } else comillas = false; }
                else campo += c;
            } else if (c === '"' && campo === '') { comillas = true; hayCampo = true; }
            else if (c === d) { fila.push(campo); campo = ''; hayCampo = true; }
            else if (c === '\n' || c === '\r') {
                if (c === '\r' && t[i + 1] === '\n') i++;
                if (hayCampo || campo !== '' || fila.length) { fila.push(campo); filas.push(fila); }
                fila = []; campo = ''; hayCampo = false;
            } else { campo += c; hayCampo = true; }
        }
        if (hayCampo || campo !== '' || fila.length) { fila.push(campo); filas.push(fila); }
        return filas;
    }
    /** Como csv.DictReader: la primera fila son los nombres de columna. */
    function leerCsvConEncabezados(texto, delimitador) {
        const filas = leerCsv(texto, delimitador);
        if (!filas.length) return [];
        const cab = filas[0];
        return filas.slice(1).map(f => { const o = {}; cab.forEach((c, i) => { o[c] = f[i]; }); return o; });
    }

    // ── SHA-256 y hash de claves (mismo formato s256$sal$hash que verifica la app en js/store.js) ──────────────
    const K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
        0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
        0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
        0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
    function sha256Hex(msg) {
        const bytes = Array.from(new TextEncoder().encode(msg));
        const bitLen = bytes.length * 8;
        bytes.push(0x80);
        while (bytes.length % 64 !== 56) bytes.push(0);
        for (let i = 7; i >= 0; i--) bytes.push(i >= 4 ? 0 : (bitLen >>> (i * 8)) & 0xff);
        let H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
        const rotr = (x, n) => (x >>> n) | (x << (32 - n));
        for (let o = 0; o < bytes.length; o += 64) {
            const w = new Array(64);
            for (let i = 0; i < 16; i++) w[i] = (bytes[o + 4 * i] << 24) | (bytes[o + 4 * i + 1] << 16) | (bytes[o + 4 * i + 2] << 8) | bytes[o + 4 * i + 3];
            for (let i = 16; i < 64; i++) {
                const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3), s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
                w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
            }
            let [a, b, c, d, e, f, g, hh] = H;
            for (let i = 0; i < 64; i++) {
                const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25), ch = (e & f) ^ (~e & g), t1 = (hh + S1 + ch + K[i] + w[i]) | 0;
                const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22), mj = (a & b) ^ (a & c) ^ (b & c), t2 = (S0 + mj) | 0;
                hh = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
            }
            H = [(H[0] + a) | 0, (H[1] + b) | 0, (H[2] + c) | 0, (H[3] + d) | 0, (H[4] + e) | 0, (H[5] + f) | 0, (H[6] + g) | 0, (H[7] + hh) | 0];
        }
        return H.map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
    }
    /** s256$sal$hash con sal aleatoria de 8 bytes (la clave nunca se guarda en texto plano). */
    function hashClave(clave) {
        const sal = Array.from(crypto.getRandomValues(new Uint8Array(8))).map(b => b.toString(16).padStart(2, '0')).join('');
        return 's256$' + sal + '$' + sha256Hex(sal + clave);
    }

    // ── Fechas ───────────────────────────────────────────────────────────────────────────────────────────────────
    const p2 = n => String(n).padStart(2, '0');
    function fechaCompacta(d) { return '' + d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()) + p2(d.getHours()) + p2(d.getMinutes()) + p2(d.getSeconds()); }
    function fechaHoraTexto(d) { return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()) + ':' + p2(d.getSeconds()); }
    function fechaIso(d) { return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + 'T' + p2(d.getHours()) + ':' + p2(d.getMinutes()) + ':' + p2(d.getSeconds()); }

    return { normEspacios, normClave, titulo, recortarCaracteres, decodificarEntidades, leerCsv, leerCsvConEncabezados, sha256Hex, hashClave, fechaCompacta, fechaHoraTexto, fechaIso };
});
