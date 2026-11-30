// js/modal_a11y.js — Accesibilidad de teclado para los modales hechos con <div class="modal-overlay">.
// Al abrir: lleva el foco dentro, mantiene Tab dentro del modal y cierra con Esc.
// Al cerrar: devuelve el foco al elemento que abrió el modal.
// Los modales con <dialog> ya hacen esto de forma nativa y no usan este archivo.
(function () {
    'use strict';

    const FOCUSABLES = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
    const estado = new WeakMap();
    const abiertos = [];   // pila de modales abiertos; el último es el que atrapa el foco

    // Si el foco se salió del modal (clic en un texto o en el fondo lo deja en <body>), el keydown del overlay ya no se entera:
    // este listener de document devuelve el foco al modal superior en cuanto se pulsa Tab. Escape sigue en el overlay.
    function onTabFuera(e) {
        if (e.key !== 'Tab' || !abiertos.length) return;
        const overlay = abiertos[abiertos.length - 1];
        if (overlay.contains(document.activeElement)) return;   // dentro: lo maneja el listener del overlay
        const lista = enfocables(overlay);
        if (!lista.length) { e.preventDefault(); return; }
        e.preventDefault();
        (e.shiftKey ? lista[lista.length - 1] : lista[0]).focus();
    }

    function enfocables(raiz) {
        return Array.from(raiz.querySelectorAll(FOCUSABLES)).filter(function (el) { return el.getClientRects().length > 0; });
    }

    // overlay: el .modal-overlay ya visible. opts.alCerrar: función que cierra el modal (se llama con Esc).
    function abrir(overlay, opts) {
        if (!overlay || estado.has(overlay)) return;
        const alCerrar = opts && opts.alCerrar;
        const previo = document.activeElement;

        function onKeydown(e) {
            if (e.key === 'Escape') {
                if (alCerrar) { e.stopPropagation(); alCerrar(); }
                return;
            }
            if (e.key !== 'Tab') return;
            const lista = enfocables(overlay);
            if (!lista.length) { e.preventDefault(); return; }
            const primero = lista[0], ultimo = lista[lista.length - 1];
            if (e.shiftKey && (document.activeElement === primero || !overlay.contains(document.activeElement))) { e.preventDefault(); ultimo.focus(); }
            else if (!e.shiftKey && (document.activeElement === ultimo || !overlay.contains(document.activeElement))) { e.preventDefault(); primero.focus(); }
        }
        overlay.addEventListener('keydown', onKeydown);
        estado.set(overlay, { previo: previo, onKeydown: onKeydown });
        if (!abiertos.length) document.addEventListener('keydown', onTabFuera);
        abiertos.push(overlay);

        // Foco inicial: primer campo del cuerpo; si no hay, el primer elemento enfocable; si tampoco, la propia caja.
        const cuerpo = overlay.querySelector('.modal-body');
        const inicial = (cuerpo && enfocables(cuerpo)[0]) || enfocables(overlay)[0];
        if (inicial) inicial.focus();
        else { const caja = overlay.querySelector('.modal-box'); if (caja) { caja.setAttribute('tabindex', '-1'); caja.focus(); } }
    }

    function cerrar(overlay) {
        const st = overlay && estado.get(overlay);
        if (!st) return;
        overlay.removeEventListener('keydown', st.onKeydown);
        estado.delete(overlay);
        const i = abiertos.indexOf(overlay); if (i !== -1) abiertos.splice(i, 1);
        if (!abiertos.length) document.removeEventListener('keydown', onTabFuera);
        if (st.previo && document.contains(st.previo) && typeof st.previo.focus === 'function') st.previo.focus();
    }

    window.NA_Modal = { abrir: abrir, cerrar: cerrar };
})();
