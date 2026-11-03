# NovedApp — Sistema de Gestión de Novedades Operativas (versión estática)

Aplicación 100 % HTML + CSS + JavaScript, sin PHP, Apache, base de datos ni reescrituras de URL. Se publica en GitHub Pages desde [`site/`](site/).

- **Entrada:** `site/index.html`. La navegación usa rutas dentro del hash (`index.html#/dashboard_admin?estado=abierta`), por lo que funciona en cualquier subruta de Pages (`https://usuario.github.io/repo/`) y también abriendo el archivo directamente.
- **Funcionalidad conservada de la versión PHP:** inicio de sesión por usuario, tableros por permiso (administrador, torre de control, gestor, reportante) con KPIs, filtros, búsqueda, orden, paginación y exportación CSV, panel lateral de detalle, hilo de conversación (responder, replicar, resolver), notificaciones, registro de novedades con formulario dinámico, y toda la Parametrización (tipos de operación, tipologías, tipos de novedad, usuarios, permisos por capacidad y fincas/organizaciones) con las mismas validaciones y niveles de acceso (ninguno/ver/editar).
- **Reglas de visibilidad por usuario:** idénticas a `includes/visibilidad.php` (verificadas contra el PHP original para los 26 usuarios de prueba).

## Estructura

| Ruta | Contenido |
|---|---|
| `site/data/seed.js` | Datos iniciales (usuarios, organizaciones, novedades, catálogo de tipos de novedad, etc.), volcados del almacén JSON y de `data/*.php` originales |
| `site/js/store.js` | Reglas de negocio y persistencia (equivale a `includes/*_store.php`, `storage.php`, `visibilidad.php`) |
| `site/js/auth.js` | Sesión y permisos (`auth.php`, `permisos_store.php`) |
| `site/js/app.js` | Enrutador, cabecera/pie, notificaciones, login y exportación |
| `site/js/pages/` | Una pantalla por archivo (tableros, detalle, nueva novedad, parametrización) |
| `site/css/`, `site/assets/` | Estilos e imagen originales |

## Backend (Supabase)

La app puede funcionar con un backend real en Supabase: Postgres con seguridad por filas, inicio de sesión con Supabase Auth, adjuntos en Storage y correos de aviso con Resend. Todo vive en [`supabase/`](supabase/) (migraciones, funciones y carga inicial); la guía de puesta en marcha está en [`supabase/README.md`](supabase/README.md).

- Se activa con `url` y `key` en `site/js/supabase-config.js`. Con `url` vacío, la app vuelve al modo demostración de abajo.
- **No publiques en `main` con `url` configurado hasta haber aplicado las migraciones y la carga inicial**: sin ellas el login no podrá conectar.

## Datos y límites del modo demostración (sin backend)

- Los datos se guardan en el **localStorage del navegador** (sembrados desde `seed.js` la primera vez). No se comparten entre personas ni dispositivos. El pie de página tiene «Restablecer datos de demostración».
- La sesión y las contraseñas se validan en el navegador: **no son seguridad real**. No introduzcas datos reales o sensibles.
- Los adjuntos no se almacenan (igual que en la versión PHP, solo se guardaba el nombre). Con backend sí se guardan.

## Publicar

En GitHub: **Settings → Pages → Source: GitHub Actions**. El workflow `.github/workflows/pages.yml` publica `NovedAPP/site` en cada push a `main`.

La versión PHP original sigue disponible en el historial de git (commit `35ec5ec` y anteriores).
