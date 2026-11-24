// js/modal_a11y.js — Accesibilidad de teclado para los modales hechos con <div class="modal-overlay">.
// Al abrir: lleva el foco dentro, mantiene Tab dentro del modal y cierra con Esc.
// Al cerrar: devuelve el foco al elemento que abrió el modal.
// Los modales con <dialog> ya hacen esto de forma nativa y no usan este archivo.
(function () {
    'use strict';

    const FOCUSABLES = 'a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
    const estado = new WeakMap();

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
        if (st.previo && document.contains(st.previo) && typeof st.previo.focus === 'function') st.previo.focus();
    }

    window.NA_Modal = { abrir: abrir, cerrar: cerrar };
})();
