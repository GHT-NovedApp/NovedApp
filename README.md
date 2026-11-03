# NovedApp

## Demo estática en GitHub Pages

**Abrir la demo publicada:** [https://ght-novedapp.github.io/NovedApp/](https://ght-novedapp.github.io/NovedApp/)

El código fuente está en [`NovedAPP/site`](NovedAPP/site). Incluye panel de novedades y parametrización de catálogos de demostración, y guarda cambios en el almacenamiento local del navegador. El workflow publica el contenido de esa carpeta en la raíz del sitio; por eso la URL pública no lleva `/NovedAPP/site`. No necesita PHP, Apache, parámetros de servidor ni reescrituras de URL.

Para habilitar el despliegue, en GitHub abre **Settings → Pages** y selecciona **GitHub Actions** como fuente. Después de subir cambios a la rama principal, el workflow publica el sitio. También puede abrirse `NovedAPP/site/index.html` directamente en un navegador moderno.

Los perfiles son selectores de demostración, no autenticación. Novedades y catálogos se guardan en el almacenamiento local del navegador: no se comparten entre personas ni dispositivos. No se deben introducir datos reales o sensibles. La versión PHP original se conserva en `NovedAPP/` como referencia y no se despliega.