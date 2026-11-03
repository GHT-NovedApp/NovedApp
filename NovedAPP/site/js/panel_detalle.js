// js/panel_detalle.js — Detalle de novedad en un panel lateral, sin salir del tablero (portado de includes/panel_detalle.php + js/panel_detalle.js).
// · Intercepta el clic en cualquier enlace «#/detalle_novedad?id=…»; Ctrl/⌘/Shift/clic central siguen abriendo la página completa.
// · El contenido lo da NA.detalle_parcial(id[, datos]) (antes: detalle_novedad.php?id=…&parcial=1) y las acciones se procesan sin recargar.
// · La URL del tablero lleva &ver=ID: se puede compartir y «Atrás» cierra el panel sin perder filtros ni página.
'use strict';

const PD_SVG = (d) => '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>';

/** Marcado del panel (se incluye al final de cada tablero). */
function panel_detalle_html() {
    return '<aside id="pd" class="pd" role="complementary" aria-label="Detalle de novedad" hidden><div class="pd__bar">' +
        '<button type="button" class="pd__btn pd__close" id="pd-close">' + PD_SVG('M18 6 6 18M6 6l12 12') + '<span class="pd__lbl-desktop">Cerrar</span><span class="pd__lbl-mobile">Volver a la lista</span></button>' +
        '<div class="pd__nav" role="group" aria-label="Cambiar de novedad">' +
        '<button type="button" class="pd__btn pd__btn--icon" id="pd-prev" aria-label="Novedad anterior">' + PD_SVG('m15 18-6-6 6-6') + '</button>' +
        '<span class="pd__pos" id="pd-pos" aria-live="polite"></span>' +
        '<button type="button" class="pd__btn pd__btn--icon" id="pd-next" aria-label="Novedad siguiente">' + PD_SVG('m9 18 6-6-6-6') + '</button></div>' +
        '<a class="pd__link" id="pd-full" href="#">Abrir en página completa</a></div><div class="pd__body" id="pd-body" tabindex="-1"></div></aside>';
}

(function () {
    var pd = null, body = null, main = null, actualId = null, ultimoFoco = null;
    var ancha = window.matchMedia ? window.matchMedia('(min-width:1100px)') : { matches: false };
    var SEL_ENLACE = 'a[href*="#/detalle_novedad?id="]';
    var $ = function (id) { return document.getElementById(id); };

    function idDe(a) { var q = (a.getAttribute('href') || '').split('?')[1] || ''; return parse_str(q).id || null; }
    function listaIds() {
        var ids = [], vistos = {};
        document.querySelectorAll('tbody ' + SEL_ENLACE).forEach(function (a) {
            var id = idDe(a);
            if (id && !vistos[id]) { vistos[id] = 1; ids.push(id); }
        });
        return ids;
    }
    function filaDe(id) {
        var a = document.querySelector('tbody a[href*="#/detalle_novedad?id=' + encodeURIComponent(id) + '"]');
        return a ? a.closest('tr') : null;
    }
    // URL del tablero con (o sin) el parámetro «ver»
    function historia(modo, estado, url) { try { history[modo + 'State'](estado, '', url); } catch (e) { /* p. ej. file://: se sigue sin tocar el historial */ } }
    function urlTablero(id) {
        var r = ruta_actual(), g = parse_str(r.query);
        if (id) g.ver = id; else delete g.ver;
        var qs = http_build_query(g);
        return location.pathname + location.search + '#/' + r.route + (qs ? '?' + qs : '');
    }
    function ajustarModo() {
        if (!pd) return;
        var top = document.querySelector('.site-header');
        pd.style.setProperty('--pd-top', ancha.matches && top ? Math.round(top.getBoundingClientRect().bottom) + 'px' : '0px');
        if (main) main.inert = !pd.hidden && !ancha.matches;   // en pantalla completa lo de atrás no recibe foco
    }
    function marcarFila(id) {
        document.querySelectorAll('tbody tr.pd-activa').forEach(function (tr) {
            tr.classList.remove('pd-activa');
            var l = tr.querySelector(SEL_ENLACE); if (l) l.removeAttribute('aria-current');
        });
        var tr = id ? filaDe(id) : null;
        if (!tr) return;
        tr.classList.add('pd-activa');
        var l = tr.querySelector(SEL_ENLACE); if (l) l.setAttribute('aria-current', 'true');
        if (ancha.matches && tr.scrollIntoView) tr.scrollIntoView({ block: 'nearest' });
    }
    function actualizarNavegacion() {
        var ids = listaIds(), i = ids.indexOf(actualId);
        $('pd-prev').disabled = i <= 0;
        $('pd-next').disabled = i < 0 || i >= ids.length - 1;
        $('pd-pos').textContent = i >= 0 ? (i + 1) + ' de ' + ids.length : '';
        $('pd-full').href = R('detalle_novedad', { id: actualId || '' });
    }
    function actualizarFila(id, estado) {
        var tr = filaDe(id); if (!tr || !estado) return;
        var sb = tr.querySelector('.sb');
        if (sb) {
            sb.className = 'sb sb--' + estado;
            sb.textContent = estado === 'en_gestion' ? 'En gestión' : estado.charAt(0).toUpperCase() + estado.slice(1);
        }
        var edad = tr.querySelector('.age');
        if (edad && estado !== 'abierta' && estado !== 'en_gestion') { edad.textContent = '—'; edad.classList.remove('age--late'); }
    }
    function pintar(res) {
        body.innerHTML = res.html;
        body.scrollTop = 0;
        var raiz = body.querySelector('.dn-partial');
        if (res.ok && raiz) actualizarFila(raiz.dataset.id, raiz.dataset.estado);
        if (window.notif_refrescar) notif_refrescar();   // la lectura de la novedad cambia la campana
    }
    function cargar(id, datos) {
        try { return NA.detalle_parcial(id, datos); }
        catch (e) {
            if (e instanceof NARedirect) { ir(e.ruta); return null; }
            return { ok: false, html: '<div class="pd__estado" role="alert">No se pudo cargar el detalle.</div>' };
        }
    }

    // historial: 'push' (abrir) | 'replace' (cambiar de novedad) | 'ninguno' (viene del historial)
    function abrir(id, opts) {
        opts = opts || {};
        var estabaCerrado = pd.hidden;
        actualId = id;
        pd.hidden = false;
        document.body.classList.add('pd-abierto');
        ajustarModo();
        marcarFila(id);
        actualizarNavegacion();
        if (opts.historial === 'push') historia('push', { ver: id }, urlTablero(id));
        else if (opts.historial === 'replace') historia('replace', { ver: id }, urlTablero(id));
        REQUEST.get.ver = id;
        var res = cargar(id);
        if (!res) return;
        pintar(res);
        if (estabaCerrado || opts.foco) body.focus({ preventScroll: true });
    }
    function cerrar(opts) {
        if (!pd || pd.hidden) return;
        opts = opts || {};
        pd.hidden = true;
        document.body.classList.remove('pd-abierto');
        marcarFila(null);
        if (main) main.inert = false;
        delete REQUEST.get.ver;
        if (!opts.sinHistorial) historia('push', {}, urlTablero(null));
        actualId = null;
        if (ultimoFoco && document.contains(ultimoFoco)) ultimoFoco.focus();
    }
    function vecino(delta) {
        var ids = listaIds(), i = ids.indexOf(actualId) + delta;
        if (i >= 0 && i < ids.length) abrir(ids[i], { historial: 'replace', foco: true });
    }

    // ── Escuchas globales (una sola vez; trabajan con el panel de la página que esté pintada) ──────────────────────────
    document.addEventListener('click', function (e) {
        if (!pd || !document.contains(pd)) return;
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        var a = e.target.closest && e.target.closest(SEL_ENLACE);
        if (!a || pd.contains(a) || a.target === '_blank') return;
        var id = idDe(a); if (!id) return;
        e.preventDefault();
        ultimoFoco = a.closest('tr') ? (a.closest('tr').querySelector('a.row-link') || a) : a;
        abrir(id, { historial: pd.hidden ? 'push' : 'replace', foco: true });
    });
    document.addEventListener('keydown', function (e) {
        if (e.key !== 'Escape' || !pd || pd.hidden || document.querySelector('dialog[open]')) return;
        cerrar();
    });
    window.addEventListener('resize', ajustarModo);
    if (ancha.addEventListener) ancha.addEventListener('change', ajustarModo);
    // Historial: Atrás cierra el panel, Adelante lo reabre
    window.addEventListener('popstate', function () {
        if (!pd || !document.contains(pd)) return;
        var id = parse_str(ruta_actual().query).ver;
        if (id) abrir(id, { historial: 'ninguno' });
        else cerrar({ sinHistorial: true });
    });

    // ── Se llama cada vez que se pinta un tablero ───────────────────────────────────────────────────────────────────
    window.NA.panel = {
        init: function (raiz, ctx) {
            pd = raiz.querySelector('#pd');
            if (!pd) return;
            // El panel va FUERA de <main>: en móvil se marca <main> como inerte y, si el panel estuviera dentro, tampoco respondería.
            raiz.appendChild(pd);
            body = $('pd-body'); main = document.querySelector('main.container'); actualId = null; ultimoFoco = null;
            $('pd-close').addEventListener('click', function () { cerrar(); });
            $('pd-prev').addEventListener('click', function () { vecino(-1); });
            $('pd-next').addEventListener('click', function () { vecino(1); });

            // Acciones dentro del panel (responder, replicar, resolver)
            pd.addEventListener('submit', function (e) {
                var f = e.target;
                e.preventDefault();
                e.stopPropagation();   // evita que confirmar.js / el enrutador hagan un envío normal y repinten la página
                function enviar() {
                    if (f.dataset.enviando) return;
                    f.dataset.enviando = '1';
                    var datos = parse_str(new URLSearchParams(new FormData(f)).toString());
                    var accion = datos.accion;
                    var res = cargar(actualId, datos);
                    if (!res) return;
                    pintar(res);
                    if (window.mostrarToast && res.ok) window.mostrarToast(accion === 'resolver' ? 'Novedad marcada como resuelta.' : 'Mensaje enviado.');
                }
                if (f.dataset.confirm && window.confirmarAccion) {
                    window.confirmarAccion({ title: f.dataset.confirmTitle, text: f.dataset.confirm, ok: f.dataset.confirmOk, style: f.dataset.confirmStyle }, enviar);
                } else enviar();
            }, true);

            // Enlace compartido con &ver=ID
            if (ctx && ctx.get && ctx.get.ver) abrir(ctx.get.ver, { historial: 'replace' });
        },
    };
})();
