# Herramientas de datos

Página web (HTML, CSS y JavaScript, sin instalar nada) que convierte los archivos de ERC y de Excel en los archivos que usa la app dentro de `site/data/`. **Todo se procesa en el navegador**: ningún archivo sale del equipo.

## Cómo se usa
1. Abre **`tools/index.html`** en Chrome o Edge (doble clic, o desde `http://localhost/NovedAPP/tools/`).
2. *(Recomendado)* Paso 1: **Elegir carpeta NovedAPP**. Con ella la página lee sola los archivos de apoyo y **escribe el resultado directo en `site/data/`**. Sin carpeta, el resultado se descarga y lo copias a mano a `site/data/`.
3. Elige el archivo de la herramienta que necesites y pulsa **Generar**.

| Herramienta | Entrada | Genera | Se sube a git |
|---|---|---|---|
| **Usuarios de ERC** | `usuarios.json` de ERC + los `.json` de la carpeta `storage` del almacén + (opcional) CSV «Listado_Novedades_Operativas» | `site/data/erc.local.js` | **No** (datos de personas) |
| **Empresas y sedes** | `sedes-empresas.csv` | `site/data/sedes.js` | Sí |
| **Catálogo de novedades** | `CAPTURA NOVEDADES V6.x.xlsm` (usa `site/data/seed.js`) | `site/data/catalogo.js` | Sí |
| **Empresas de ERC** | `erc_empresas.csv` (sigla → razón social) | `site/data/empresas_erc.local.js` | **No** (local) |

Más detalle de las reglas de los usuarios de ERC en [`erc/README.md`](erc/README.md).

### Desde Turso (Node, sin instalar nada; lee el `.env` de la raíz)
| Comando | Qué hace |
|---|---|
| `node NovedAPP/tools/turso/ver_tablas.mjs [tabla] [filas]` | Lista las tablas o muestra columnas y filas de una (solo lectura). |
| `node NovedAPP/tools/turso/generar_actores.mjs` | `erc_empresas` → `site/data/erc_actores.local.js` (listas «Tipo de actor» y «Actor» de Parametrización y «Completar desde ERC»). |
| `node NovedAPP/tools/turso/generar_usuarios.mjs [--simular]` | `usuarios` + `erc_personas` + `erc_empresas` → `site/data/erc.local.js`: cuentas con su persona (nombre, correo, teléfono, cédula, cargo) y organización por sigla. Conserva del archivo actual lo que no son cuentas de ERC. |

La organización de cada cuenta es la razón social de su empresa en `erc_empresas` (las de persona natural conservan su nombre); en pantalla se ve como **«SIGLA - Organización»**.

## Cómo está hecho
```
tools/
  index.html            página con las tres herramientas
  css/herramientas.css  estilos
  js/
    nucleo.js           utilidades comunes: texto, CSV, hash de claves, fechas
    erc.js              usuarios de ERC → erc.local.js
    sedes.js            empresas y sedes → sedes.js
    catalogo.js         libro de Excel → catalogo.js (lee el .xlsm sin librerías)
    empresas.js         erc_empresas.csv → empresas_erc.local.js (ubica a los usuarios «por asignar»)
    interfaz.js         conecta la página con las herramientas (archivos, carpeta, descargas)
  erc/relacion_siglas.json   tabla editable sigla → finca
```
Los módulos de `js/` no tocan la página: reciben los datos y devuelven el texto del archivo generado, así que también se pueden probar desde Node (`require('./js/erc.js')`).

## Importante
- `erc.local.js`, `cargos.local.js` y `empresas_erc.local.js` **no se suben a git** (`.gitignore`); la app los carga solo desde `localhost` o `file://`.
- Al reemplazar `erc.local.js`, la app reinicia el almacén local del navegador (se pierden las pruebas guardadas en él). La página pide confirmación antes. Antes de borrar, el archivo generado deja **una copia del almacén anterior** en la clave `na_respaldo_erc` de localStorage (solo la última; si no cabe, se omite). Para recuperarla, en la consola del navegador (F12): `var r = JSON.parse(localStorage.getItem('na_respaldo_erc')); Object.keys(r.datos).forEach(function (k) { if (k !== 'novedapp.erc.version') localStorage.setItem(k, r.datos[k]); });` y recarga la página. Se omite la clave `novedapp.erc.version` a propósito: si se restaurara, la app volvería a sembrar y a borrar en la siguiente carga.
- **Esto no es seguridad real.** Los permisos y la autenticación de la app viven en el navegador (JavaScript y localStorage): cualquiera puede alterarlos desde la consola. Es una limitación de la demo estática; la protección real debe ser la del servidor (políticas de acceso del backend).
- **Hash de claves de demostración.** `hashClave` (`js/nucleo.js`) usa SHA-256 con sal y una sola iteración, y la app acepta `password` en texto plano en las cuentas sembradas. Sirve para no guardar claves legibles en `erc.local.js`, no para resistir un ataque. Si este código llegara a producción sin backend, hay que pasar a PBKDF2 (o similar) y migrar los hashes.
- La herramienta de catálogo rechaza libros de más de 50 MB y partes que descompriman a más de 200 MB.
- El libro de Excel debe tener la hoja «TIPIFICACION NOVEDADES» con la novedad en la columna K y la tipología en la L. Si el libro no encaja, la herramienta lo avisa y **no sobrescribe** `catalogo.js`.
