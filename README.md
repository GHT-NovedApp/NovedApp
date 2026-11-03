# NovedApp

## Demo estática en GitHub Pages

La demo estática está en [`NovedAPP/site`](NovedAPP/site). Incluye panel de novedades y parametrización de catálogos de demostración, y guarda cambios en el almacenamiento local del navegador. El workflow de GitHub Pages publica únicamente esa carpeta; no necesita PHP, Apache, parámetros de servidor ni reescrituras de URL.

Para habilitar el despliegue, en GitHub abre **Settings → Pages** y selecciona **GitHub Actions** como fuente. Después de subir cambios a la rama principal, el workflow publica el sitio. También puede abrirse `NovedAPP/site/index.html` directamente en un navegador moderno.

Los perfiles son selectores de demostración, no autenticación. Novedades y catálogos se guardan en el almacenamiento local del navegador: no se comparten entre personas ni dispositivos. No se deben introducir datos reales o sensibles. La versión PHP original se conserva en `NovedAPP/` como referencia y no se despliega.