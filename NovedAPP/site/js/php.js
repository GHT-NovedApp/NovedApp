/* js/php.js — Utilidades que reemplazan las funciones de PHP usadas por la aplicación original.
 * Todo lo que aquí se define es global (se carga como script clásico, sin módulos, para que
 * funcione igual abriendo index.html directamente o publicado en GitHub Pages). */
'use strict';

window.NA = window.NA || {};
NA.pages = NA.pages || {};   // registro de páginas (cada archivo de js/pages/ añade las suyas)

const NA_TZ = 'America/Bogota';   // config_regional.php: zona horaria única de la aplicación

/** htmlspecialchars (ENT_QUOTES). */
function h(s) {
    return String(s === null || s === undefined ? '' : s)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#039;');
}
/** nl2br(htmlspecialchars($s)) */
function nl2br_h(s) { return h(s).replace(/\r?\n/g, '<br>\n'); }
function ucfirst(s) { s = String(s ?? ''); return s.charAt(0).toUpperCase() + s.slice(1); }
function trim(s) { return String(s === null || s === undefined ? '' : s).trim(); }
function str_replace(a, b, s) { return String(s ?? '').split(a).join(b); }
function mb_strlen(s) { return Array.from(String(s ?? '')).length; }
function mb_strtolower(s) { return String(s ?? '').toLowerCase(); }
function stripos(hay, needle) { return String(hay ?? '').toLowerCase().indexOf(String(needle ?? '').toLowerCase()); }
function in_array(v, arr) { return Array.isArray(arr) && arr.includes(v); }
function is_array(v) { return Array.isArray(v); }
function count(v) { return Array.isArray(v) ? v.length : Object.keys(v || {}).length; }
function array_unique(a) { return Array.from(new Set(a)); }
function array_filter_vals(a) { return a.filter(v => v !== '' && v !== null && v !== undefined && v !== false); }
function strcasecmp(a, b) { a = String(a ?? '').toLowerCase(); b = String(b ?? '').toLowerCase(); return a < b ? -1 : a > b ? 1 : 0; }
function strcmp(a, b) { a = String(a ?? ''); b = String(b ?? ''); return a < b ? -1 : a > b ? 1 : 0; }
/** sort($a, SORT_NATURAL | SORT_FLAG_CASE) */
function sort_natural_ci(arr) {
    return arr.slice().sort((a, b) => String(a).localeCompare(String(b), 'en', { numeric: true, sensitivity: 'base' }));
}
function str_pad_left(n, len, ch) { return String(n).padStart(len, ch || '0'); }

/** Texto para mostrar (ya escapado): sin guiones bajos (EAI_TERCEROS → EAI TERCEROS). */
function texto_visible(s) { return h(String(s ?? '').replace(/_/g, ' ')); }

// ── Fechas (siempre en hora de Bogotá, UTC-5 sin horario de verano) ──────────────────────────────────────────────
function _partes_bogota(ms) {
    const f = new Intl.DateTimeFormat('en-CA', { timeZone: NA_TZ, hour12: false, year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const p = {};
    f.formatToParts(new Date(ms)).forEach(x => { p[x.type] = x.value; });
    if (p.hour === '24') p.hour = '00';
    return p;
}
/** date('Y-m-d H:i:s' | 'Y-m-d H:i' | 'Ymd' | 'Y' …) con soporte de los códigos Y m d H i s. */
function date(fmt, ts) {
    const p = _partes_bogota(ts === undefined ? Date.now() : ts * 1000);
    const mapa = { Y: p.year, m: p.month, d: p.day, H: p.hour, i: p.minute, s: p.second };
    return String(fmt).replace(/[YmdHis]/g, c => mapa[c]);
}
/** strtotime('YYYY-MM-DD[ HH:MM[:SS]]') interpretado en hora de Bogotá. Devuelve segundos, o false. */
function strtotime(str) {
    const m = String(str ?? '').match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?/);
    if (!m) return false;
    return Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0) + 5, +(m[5] || 0), +(m[6] || 0)) / 1000;
}
function time() { return Math.floor(Date.now() / 1000); }

// ── Query strings (http_build_query / parse_str) ─────────────────────────────────────────────────────────────────
/** http_build_query: los arrays se codifican como clave[]=valor. Omite undefined/null. */
function http_build_query(obj) {
    const out = [];
    const enc = s => encodeURIComponent(String(s)).replace(/%20/g, '+').replace(/%5B/gi, '[').replace(/%5D/gi, ']');
    Object.keys(obj || {}).forEach(k => {
        const v = obj[k];
        if (v === undefined || v === null) return;
        if (Array.isArray(v)) v.forEach(x => out.push(enc(k) + '[]=' + enc(x)));
        else if (typeof v === 'object') Object.keys(v).forEach(kk => out.push(enc(k + '[' + kk + ']') + '=' + enc(v[kk])));
        else out.push(enc(k) + '=' + enc(v === true ? 1 : v === false ? 0 : v));
    });
    return out.join('&');
}
/** parse_str: «a[]=1&a[]=2&b[x]=3» → { a:['1','2'], b:{x:'3'} } */
function parse_str(qs) {
    const res = {};
    String(qs || '').replace(/^\?/, '').split('&').forEach(par => {
        if (!par) return;
        const i = par.indexOf('=');
        const dec = s => { try { return decodeURIComponent(s.replace(/\+/g, ' ')); } catch (e) { return s; } };
        const k = dec(i < 0 ? par : par.slice(0, i)), v = i < 0 ? '' : dec(par.slice(i + 1));
        const m = k.match(/^([^\[]+)((?:\[[^\]]*\])*)$/);
        if (!m || !m[2]) { res[k] = v; return; }
        const base = m[1], claves = m[2].slice(1, -1).split('][');
        if ([base].concat(claves).some(c => c === '__proto__' || c === 'constructor' || c === 'prototype')) return;
        let cur = res, key = base;
        claves.forEach(c => {
            if (cur[key] === undefined || typeof cur[key] !== 'object') cur[key] = c === '' ? [] : {};
            cur = cur[key];
            key = c === '' ? (Array.isArray(cur) ? cur.length : Object.keys(cur).length) : c;
        });
        cur[key] = v;
    });
    return res;
}
/** array_filter($q, fn($v) => $v !== '' && $v !== null) sobre un objeto. */
function sin_vacios(obj) {
    const r = {};
    Object.keys(obj || {}).forEach(k => {
        const v = obj[k];
        if (v === '' || v === null || v === undefined) return;
        if (Array.isArray(v) && !v.length) return;
        r[k] = v;
    });
    return r;
}
/** Enlace interno de la aplicación: R('dashboard_admin', {estado:'abierta'}) → '#/dashboard_admin?estado=abierta' */
function R(ruta, params) {
    const q = http_build_query(params || {});
    return '#/' + ruta + (q ? '?' + q : '');
}
/** Igual que R pero parte de «ruta?query» ya armado. */
function R_str(rutaQuery) { return '#/' + String(rutaQuery).replace(/^#?\/?/, ''); }

/** Copia profunda. */
function clone(v) { return v === undefined ? v : JSON.parse(JSON.stringify(v)); }

/** Excepción de control: equivale a header('Location: …'); exit; */
class NARedirect extends Error {
    constructor(ruta) { super('redirect:' + ruta); this.ruta = ruta; }
}
function redirigir(ruta) { throw new NARedirect(ruta); }
