# Usuarios de ERC en NovedApp (entorno local)

La herramienta **«Usuarios de ERC»** de [`tools/index.html`](../index.html) convierte el `usuarios.json` de ERC en un archivo **local** (`site/data/erc.local.js`) para probar NovedApp con esas cuentas. Ya no se usa PHP: es JavaScript en el navegador (código en [`../js/erc.js`](../js/erc.js)).

## Pasos
1. Abre `tools/index.html` en Chrome o Edge y elige la carpeta `NovedAPP` (paso 1).
2. En «Usuarios de ERC» elige:
   - el **`usuarios.json`** de ERC,
   - los **`.json` de la carpeta `storage`** del almacén de NovedApp (por ejemplo `C:\xampp\htdocs\NovedAPP\storage`; selecciónalos todos con Ctrl+A): `organizaciones`, `usuarios`, `tipologias`, `tipos_operacion`, `novedades_custom`, `novedades`, `notificaciones`,
   - *(opcional)* el CSV `Listado_Novedades_Operativas`.
3. **Simular** muestra cuántos usuarios y organizaciones saldrían sin escribir nada. **Generar** escribe `site/data/erc.local.js`.
4. Abre la app desde `localhost` (o `file://`); si el archivo cambió, la app vuelve a sembrar el almacén del navegador.

- `site/data/erc.local.js` **no se sube a git** (`.gitignore`) y `index.html` solo lo carga desde `localhost` o `file://`. En GitHub Pages no existe.
- Las contraseñas de ERC vienen en texto plano en el JSON; aquí se guardan solo como hash con sal (`s256$sal$hash`, el mismo formato de `store.js`).
- El archivo fuerza el modo local (sin Supabase) y vuelve a sembrar el almacén del navegador cuando cambia.

## Reglas de conversión
| ERC | NovedApp |
|---|---|
| `usuario` `SIGLA-NOMBRE` | minúsculas (el login acepta mayúsculas); la sigla identifica la empresa |
| `tipo_actor = TDC` o `SEG` | tipo de actor **GHT**, organización «TORRE DE CONTROL» o «SEGURIDAD» (son áreas de GHT, no tipos de actor propios) |
| `rol = TDC` | permiso Torre de Control |
| `tipo_actor = CONDUCTOR` | permiso Reportante (sección «Conductores» en Parametrización → Usuarios) |
| el resto | permiso Gestor (reportan y gestionan) |
| EAI / AdC | finca por `relacion_siglas.json`; sin relación → organización provisional «SIGLA (por asignar)» |
| cuenta de empresa OTT (usuario de 2-3 letras) | su nombre es la empresa transportadora; se enlaza con la organización OTT del mismo nombre o se crea; sus conductores la heredan por la sigla |

`relacion_siglas.json` es editable: poner el nombre exacto de la organización en una sigla con `null` y volver a generar.
Cuando Jorge entregue la tabla de nodos de ERC (sigla → nombre de la finca) se reemplaza esta relación por la oficial.

## Completar los tipos de novedad con el CSV de Operativas (opcional)
Si eliges el CSV `Listado_Novedades_Operativas`, cada tipo del catálogo que aparezca en él recibe:
- sus **datos necesarios** como «campos del formulario» **opcionales** (en Parametrización → Tipos de Novedad se marcan los que deben bloquear el envío);
- su texto de **qué adjuntar**, que se muestra junto a «Adjuntar evidencia».

Los datos que ya tienen campo en un grupo habilitado (conductor, placa, EAI en Terrestre; MAWB, HAWB en Aéreo) no se repiten. La instrucción «copiar a SST de su empresa» no es un campo y no se importa.
