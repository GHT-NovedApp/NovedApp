# Usuarios de ERC en NovedApp (entorno local)

`importar_erc.php` convierte el `usuarios.json` de ERC en un archivo **local** para probar NovedApp con esas cuentas.

```bash
php importar_erc.php "C:/ruta/usuarios.json" --base="C:/xampp/htdocs/NovedAPP/storage" --simular   # solo cuenta
php importar_erc.php "C:/ruta/usuarios.json" --base="C:/xampp/htdocs/NovedAPP/storage"             # escribe site/data/erc.local.js
php -S 127.0.0.1:8099 -t NovedAPP/site                                                              # y abre http://127.0.0.1:8099
```

- `site/data/erc.local.js` **no se sube a git** (`.gitignore`) y `index.html` solo lo carga desde `localhost` o `file://`. En GitHub Pages no existe.
- Las contraseñas de ERC vienen en texto plano en el JSON; aquí se guardan solo como hash con sal (`s256$sal$hash`, el mismo formato de `store.js`).
- El archivo fuerza el modo local (sin Supabase) y vuelve a sembrar el almacén del navegador cuando cambia.

## Reglas de conversión
| ERC | NovedApp |
|---|---|
| `usuario` `SIGLA-NOMBRE` | minúsculas (el login acepta mayúsculas); la sigla identifica la empresa |
| `rol = TDC` | permiso Torre de Control |
| `tipo_actor = CONDUCTOR` | permiso Reportante (sección «Conductores» en Parametrización → Usuarios) |
| el resto | permiso Gestor (reportan y gestionan) |
| EAI / AdC | finca por `relacion_siglas.json`; sin relación → organización provisional «SIGLA (por asignar)» |
| cuenta de empresa OTT (usuario de 2-3 letras) | su nombre es la empresa transportadora; se enlaza con la organización OTT del mismo nombre o se crea; sus conductores la heredan por la sigla |

`relacion_siglas.json` es editable: poner el nombre exacto de la organización en una sigla con `null` y volver a ejecutar el importador.
Cuando Jorge entregue la tabla de nodos de ERC (sigla → nombre de la finca) se reemplaza esta relación por la oficial.

## Completar los tipos de novedad con el CSV de Operativas (opcional)
Agrega `--oper="C:/ruta/Listado_Novedades_Operativas.csv"` al importador y cada tipo del catálogo que aparezca en el CSV recibe:
- sus **datos necesarios** como «campos del formulario» **opcionales** (en Parametrización → Tipos de Novedad se marcan los que deben bloquear el envío);
- su texto de **qué adjuntar**, que se muestra junto a «Adjuntar evidencia».

Los datos que ya tienen campo en un grupo habilitado (conductor, placa, EAI en Terrestre; MAWB, HAWB en Aéreo) no se repiten. La instrucción «copiar a SST de su empresa» no es un campo y no se importa.
