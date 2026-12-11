/* js/backend-map.js — Traducción entre las «colecciones» que usa el front (store.js) y las tablas de Supabase.
 *
 * Se usa en dos sitios con el mismo código: el navegador (backend.js) y el script de carga inicial (supabase/seed/cargar.mjs),
 * así lo que se migra y lo que la app guarda/lee siempre tienen la misma forma.
 *
 * Cada colección: { tabla, tipo: 'mapa' | 'lista' | 'anidado', pk, cols }.
 *   mapa     → objeto { clave: registro }         (usuarios, novedades, novedades_custom, permisos)
 *   lista    → arreglo de registros                (organizaciones, tipologias, tipos_operacion)
 *   anidado  → { usuario: [registro, …] }          (notificaciones)
 * Tipos de columna: t texto (nunca null) · tn texto o null · b booleano · i entero · ts fecha-hora o null ·
 *                   d fecha ('' ↔ null) · tm hora ('' ↔ null) · a arreglo de texto · j jsonb
 */
(function (root) {
    'use strict';

    const COLS = {
        usuarios: [['nombre', 't'], ['rol_organizacional', 't'], ['perfil', 't'], ['puede_parametrizar', 'b'], ['tipo_actor', 't'],
            ['organizacion', 't'], ['correo', 'tn'], ['activo', 'b'], ['fecha_creacion', 'ts'], ['sigla', 't'], ['actor_sigla', 't'], ['sedes', 'a']],
        organizaciones: [['tipo_actor', 't'], ['nombre', 't'], ['ubicacion', 't'], ['activo', 'b'], ['sigla', 't'], ['sedes', 'j', []], ['editada', 'b']],
        tipologias: [['codigo', 't'], ['nombre', 't'], ['descripcion', 't'], ['estado', 'i'], ['fecha_creacion', 'ts']],
        tipos_operacion: [['codigo', 't'], ['clave', 't'], ['nombre', 't'], ['descripcion', 't'], ['estado', 'i'], ['fecha_creacion', 'ts']],
        novedades_custom: [['eje', 't'], ['tipo_cls', 't'], ['subtipo', 't'], ['descripcion', 't'], ['tipologia', 't'], ['tipologias', 'a'],
            ['tipo_operacion', 'a'], ['requiere_respuesta', 'b'], ['requiere_adjunto', 'b'], ['involucra_terrestre', 'b'], ['involucra_vuelo', 'b'],
            ['involucra_tiempos', 'b'], ['notificar_admin', 'b'], ['notificar_torre', 'b'], ['actores_reportantes', 'a'], ['actores_respondentes', 'a'],
            ['actores_etiquetables', 'a'], ['causales', 'a'], ['campos_grupo', 'j', {}], ['campos', 'j', []], ['info_necesaria', 'j', []],
            ['datos_minimos', 't'], ['activo', 'b'], ['creado_por', 'tn'], ['fecha_creacion', 'ts']],
        novedades: [['tipo_novedad', 't'], ['tipologia', 't'], ['tipologias', 'a'], ['tipo_operacion', 'a'], ['tipo_actor_reportante', 't'],
            ['organizacion', 't'], ['usuario_reportante', 't'], ['estado', 't'], ['fecha_creacion', 'ts'], ['fecha_despacho', 'd'], ['hora_despacho', 'tm'],
            ['causal', 'tn'], ['causal2', 'tn'], ['datos', 'j', {}], ['involucra_terrestre', 'b'], ['involucra_vuelo', 'b'], ['respondentes', 'a'],
            ['respondentes_usuarios', 'j', []], ['destinatarios', 'j', []], ['hilo', 'j', []], ['resuelto_por', 'tn'], ['fecha_resolucion', 'ts'], ['updated_at', 'ts']],
        notificaciones: [['tipo_novedad', 't'], ['organizacion', 't'], ['tipologia', 't'], ['fecha', 'ts'], ['leida', 'b'], ['ultimo_mensaje', 'b'], ['evento', 't']],
        permisos: [['capacidades', 'j', {}], ['actualizado_por', 't'], ['actualizado_en', 'ts']],
    };
    // Columnas no nulas con valor por defecto en la base: si el registro no las trae, se envía la hora actual
    const AHORA = new Set(['fecha_creacion', 'updated_at', 'fecha', 'actualizado_en']);
    // Colecciones con campo `extra` jsonb para claves que no tienen columna propia
    const CON_EXTRA = new Set(['novedades_custom', 'novedades']);
    // Campos del registro que nunca viajan a la base (la clave en texto plano pasa por la Edge Function, no por la tabla)
    const TRANSITORIOS = new Set(['password', 'password_hash', '_clave', 'titulo', 'id', 'usuario']);

    const DEF = {
        usuarios: { tabla: 'usuario', tipo: 'mapa', pk: ['nombre_usuario'] },
        organizaciones: { tabla: 'organizacion', tipo: 'lista', pk: ['id'] },
        tipologias: { tabla: 'tipologia', tipo: 'lista', pk: ['id'] },
        tipos_operacion: { tabla: 'tipo_operacion', tipo: 'lista', pk: ['id'] },
        novedades_custom: { tabla: 'tipo_novedad', tipo: 'mapa', pk: ['titulo'] },
        novedades: { tabla: 'novedad', tipo: 'mapa', pk: ['id'] },
        notificaciones: { tabla: 'notificacion', tipo: 'anidado', pk: ['usuario', 'novedad_id'] },
        permisos: { tabla: 'permisos', tipo: 'mapa', pk: ['perfil'] },
    };
    Object.keys(DEF).forEach(k => { DEF[k].cols = COLS[k]; });

    const ahora = () => {
        const d = new Date(), p = n => String(n).padStart(2, '0');
        return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
    };
    const ts_out = v => (v === null || v === undefined) ? null : String(v).replace('T', ' ').replace(/(\.\d+)?(Z|[+-]\d\d(:?\d\d)?)?$/, '');
    const clon = v => JSON.parse(JSON.stringify(v));

    /** Valor del front → valor de la columna. */
    function entrada(tipo, v, def, nombre) {
        switch (tipo) {
            case 't': return v === null || v === undefined ? '' : String(v);
            case 'tn': return v === null || v === undefined || v === '' ? null : String(v);
            case 'b': return !!v;
            case 'i': return parseInt(v, 10) || 0;
            case 'ts': return (v === null || v === undefined || v === '') ? null : String(v);
            case 'd': case 'tm': return v === null || v === undefined || v === '' ? null : String(v);
            case 'a': return Array.isArray(v) ? v.map(String) : (v === null || v === undefined || v === '' ? [] : [String(v)]);
            case 'j': return v === null || v === undefined ? clon(def) : clon(v);
        }
        return v;
    }
    /** Valor de la columna → valor del front. */
    function salida(tipo, v) {
        switch (tipo) {
            case 't': return v === null || v === undefined ? '' : v;
            case 'ts': return ts_out(v);
            case 'd': return v === null || v === undefined ? '' : String(v);
            case 'tm': return v === null || v === undefined ? '' : String(v).slice(0, 5);
            case 'a': return v || [];
        }
        return v;
    }

    /** Registro del front → fila. `ctx` aporta las claves que no están dentro del registro (clave del mapa, usuario del anidado). */
    function aFila(nombre, reg, ctx) {
        const d = DEF[nombre], fila = {};
        d.pk.forEach(c => { fila[c] = ctx[c]; });
        if (nombre === 'organizaciones' || nombre === 'tipologias' || nombre === 'tipos_operacion') fila.id = parseInt(reg.id, 10);
        if (nombre === 'notificaciones') fila.novedad_id = reg.novedad_id;
        const conocidas = new Set(d.pk.concat(d.cols.map(c => c[0])));
        d.cols.forEach(([c, t, def]) => {
            let v = entrada(t, reg[c], def, c);
            if (t === 'ts' && v === null && AHORA.has(c)) v = ahora();
            fila[c] = v;
        });
        if (CON_EXTRA.has(nombre)) {
            const extra = {};
            Object.keys(reg).forEach(k => { if (!conocidas.has(k) && !TRANSITORIOS.has(k)) extra[k] = reg[k]; });
            fila.extra = clon(extra);
        }
        return fila;
    }
    /** Fila → registro del front. */
    function deFila(nombre, fila) {
        const d = DEF[nombre], reg = {};
        if (nombre === 'organizaciones' || nombre === 'tipologias' || nombre === 'tipos_operacion') reg.id = fila.id;
        if (nombre === 'novedades') reg.id = fila.id;
        if (nombre === 'novedades_custom') reg.titulo = fila.titulo;
        if (nombre === 'notificaciones') reg.novedad_id = fila.novedad_id;
        d.cols.forEach(([c, t]) => { reg[c] = salida(t, fila[c]); });
        if (CON_EXTRA.has(nombre) && fila.extra) Object.assign(reg, fila.extra);
        return reg;
    }

    /** Colección del front → lista de { clave, fila } (la clave identifica la fila para comparar cambios). */
    function aFilas(nombre, valor) {
        const d = DEF[nombre], salida = [];
        const clave = f => d.pk.map(c => String(f[c])).join('|');
        if (d.tipo === 'lista') {
            (Array.isArray(valor) ? valor : []).forEach(r => { const f = aFila(nombre, r, {}); salida.push({ clave: clave(f), fila: f }); });
        } else if (d.tipo === 'mapa') {
            Object.keys(valor || {}).forEach(k => {
                const r = valor[k]; if (!r || typeof r !== 'object') return;
                const f = aFila(nombre, r, { [d.pk[0]]: k }); salida.push({ clave: clave(f), fila: f });
            });
        } else {
            Object.keys(valor || {}).forEach(u => {
                (valor[u] || []).forEach(r => { const f = aFila(nombre, r, { usuario: u }); salida.push({ clave: clave(f), fila: f }); });
            });
        }
        return salida;
    }
    /** Filas de la base → colección del front. */
    function deFilas(nombre, filas) {
        const d = DEF[nombre];
        if (d.tipo === 'lista') return filas.map(f => deFila(nombre, f));
        const r = {};
        if (d.tipo === 'mapa') { filas.forEach(f => { r[f[d.pk[0]]] = deFila(nombre, f); }); return r; }
        filas.forEach(f => { (r[f.usuario] = r[f.usuario] || []).push(deFila(nombre, f)); });
        return r;
    }
    /** JSON con claves ordenadas: jsonb no conserva el orden de las claves, así que no sirve JSON.stringify directo para comparar. */
    function estable(v) {
        if (Array.isArray(v)) return '[' + v.map(estable).join(',') + ']';
        if (v && typeof v === 'object') return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + estable(v[k])).join(',') + '}';
        return JSON.stringify(v);
    }

    root.NA_MAP = { DEF, aFilas, deFilas, aFila, deFila, estable, ts_out, ahora };
})(typeof window !== 'undefined' ? window : globalThis);
