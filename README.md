# NovedApp

## Demo estática en GitHub Pages

**Abrir la demo publicada:** [https://ght-novedapp.github.io/NovedApp/](https://ght-novedapp.github.io/NovedApp/)

El código fuente está en [`NovedAPP/site`](NovedAPP/site): migración completa de la aplicación PHP a HTML/JavaScript estático (tableros por permiso, filtros por usuario, parametrización, permisos, notificaciones, formulario dinámico y exportación). Ver [`NovedAPP/README.md`](NovedAPP/README.md). No necesita PHP, Apache, parámetros de servidor ni reescrituras de URL.

Para habilitar el despliegue, en GitHub abre **Settings → Pages** y selecciona **GitHub Actions** como fuente. Después de subir cambios a `main`, el workflow publica el sitio.

Los datos se guardan en el almacenamiento local del navegador (no se comparten entre personas ni dispositivos) y la sesión no es seguridad real: no introduzcas datos reales o sensibles. La versión PHP original queda en el historial de git.
