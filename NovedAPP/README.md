# Sistema de Gestión de Novedades Operativas — Demo estática

La demo compatible con GitHub Pages está en [`site/`](site/). No requiere PHP, Apache, base de datos ni configuración regional del servidor. La entrada es `site/index.html`; la interfaz y la lógica se cargan desde archivos estáticos relativos, sin parámetros de servidor ni reescrituras de URL.

Abre `site/index.html` o publica `site/` mediante GitHub Actions. El workflow del repositorio publica solamente esta carpeta y no incluye los PHP, catálogos ni archivos internos del prototipo.

La aplicación de demostración permite consultar y filtrar novedades, crear reportes, responder, actualizar estados, exportar CSV y administrar tipos de novedad, tipologías, operaciones, organizaciones y usuarios de demostración. El panel del administrador incluye indicadores por estado, filtros combinables, ordenamiento, paginación de 25 registros y exportación de los resultados filtrados. Los datos se guardan en `localStorage` del navegador.

## Límites de la demo estática

- El selector de perfil solo cambia la vista de demostración; no autentica ni protege información. Las credenciales y permisos no se validan en un servidor.
- Los datos y catálogos son privados de ese navegador y no se sincronizan entre usuarios o dispositivos. Borrar los datos del navegador los elimina.
- No hay notificaciones compartidas, correo, adjuntos, sesión segura ni almacenamiento centralizado.
- No introduzcas datos reales, personales o sensibles.

La versión anterior basada en PHP se conserva fuera del directorio publicado como referencia. GitHub Pages no ejecuta sus archivos `.php` ni sus escrituras en `storage/`.
