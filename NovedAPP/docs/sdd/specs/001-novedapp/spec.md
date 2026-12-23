<!-- SDD Artifact | Version: 2.8 | Phase: Specify | Updated: 2026-12-23 -->
<!-- Project: NovedApp | Feature: 001-novedapp -->
<!-- Change Log:
  v1.0 - Especificación "as-built" reconstruida leyendo el código v1 (PHP + JSON) y alineada con el
         stack objetivo (Azure App Service + Azure SQL). No se encontró un SDD previo dentro del proyecto.
  v1.1 - Decisiones funcionales del PO: exportación por visibilidad, panel propio de la torre, carga masiva (plantilla),
         listado completo de actores al etiquetar, metas de éxito, catálogo de causas (vía plantilla).
  v1.2 - Resueltas CL-001 (cuentas propias), CL-002 (adjuntos en Azure Blob) y CL-003 (envío de correo diferido).
  v1.3 - Política de contraseñas, límites de adjuntos y envío de correo se tratan como parámetros de configuración definidos en la migración (no como decisiones abiertas).
  v2.0 - Funcionalidad construida en el prototipo (sitio estático). Nuevas historias US-014…US-018 (identidad ERC y login por sigla, sedes, catálogo de 434 tipos,
         conductores y cédula, indicadores personales). US-002 con obligatorios terrestres mínimos. FR-053 con visibilidad por sedes.
         Brechas, supuestos, alcance y bitácora actualizados. Sin cambios de intención en US-001…US-013 salvo los marcados «v2.0».
  v2.1 - Alojamiento de vuelta en Azure (App Service Web Site + Web API, Azure SQL, Blob, Communication Services), como en la v1.3 y en
         NovedApp_Infraestructura_Azure.docx. Código en JavaScript (front y Web API en Node.js); sin PHP. Supabase queda solo como prototipo.
  v2.2 - US-013: criterios de validación por contenido, enlace de descarga temporal y retención; decisión 28 (adjuntos a través del API).
  v2.3 - Alojamiento: una sola App Service (decisión 29).
  v2.4 - SC-010 sube a más de 500 usuarios simultáneos; decisión 30.
  v2.5 - SC-010: 500 usuarios activos y más de 50 simultáneos (corrige la v2.4); decisión 30 reescrita.
  v2.6 - Ajustes del prototipo (2026-11-25): GHT como tipo de actor (TDC y SEG son áreas), tipo EAI_TERCEROS, cargo precargado desde ERC, usuarios sin empresa conocida, UI móvil y accesible, Tipo de novedad buscable, filtros en cascada en Parametrización; decisiones 31-34.
  v2.7 - Propósito y problema alineados con intent.md: NovedApp reemplaza el Excel de gestión de novedades de GHT (exportación/importación y MVCS).
  v2.8 - Versión de pruebas (GitHub Pages + Supabase) como ambiente (decisiones 35…40, sección «Ambientes»). Nuevas US-019 (destino por sede y filtro de sedes en el tablero) y US-020 (ambiente de pruebas), FR-060…FR-066.
         Cambios de diciembre: tipologías OPR/SEG/SST (BDS pasa a actor, GC y OSL se eliminan), causales obligatorias, «Despacho» según el tipo, «Según cuenta» para todos los perfiles,
         formulario de novedad rediseñado, «Tipo de actor / Actor» de ERC en Parametrización, catálogo de 428 tipos.
-->

# Especificación Funcional: NovedApp — Gestión de Novedades Operativas

## Resumen

| Campo | Valor |
|-------|-------|
| Funcionalidad | Sistema de gestión de novedades operativas y eventos de riesgo |
| Número | 001 |
| Fecha | 2026-11-24 |
| Autor | Reconstruido del proyecto + indicaciones del PO y de ERC |
| Estado | **Vigente (v2.8) — destino en Azure; la funcionalidad se valida hoy en la versión de pruebas (GitHub Pages + Supabase)** |

### Planteamiento del problema
NovedApp es el aplicativo web que **reemplaza el Excel de gestión de novedades de GHT** para la cadena de
exportación/importación y MVCS (fincas, centros de distribución, agencias de carga, transportadores, torre de control).
El Excel es una herramienta que cansa y no es amigable con el usuario.

### Solución propuesta
Una aplicación web interna donde cualquier actor autorizado **registra** una novedad con la información que su
tipo exige, la **dirige** a los actores responsables, y estos la **gestionan** en una conversación hasta
**resolverla**. Un módulo de **Parametrización** permite a la administración definir, sin tocar código, los
tipos de operación, las tipologías, los tipos de novedad (con sus permisos y campos), los usuarios y las
organizaciones.

### Ambientes (v2.8)
La especificación funcional es **la misma en todos los ambientes**; cambia dónde corre y qué datos tiene:
- **Demostración** (GitHub Pages, raíz): sin backend, datos ficticios en el navegador de cada persona.
- **Pruebas** (GitHub Pages `/pruebas/` + Supabase): backend real compartido (cuentas, base de datos con seguridad por filas, adjuntos, correo de aviso). Sin datos de ERC ni datos reales (D-017).
- **Producción** (Azure): el destino; ver `plan.md`.
Donde un requisito dice «en Azure…», en pruebas lo cumple Supabase con su equivalente (ver `plan.md`). Ver US-020.

### Usuarios objetivo

| Persona | Permiso del sistema | Qué necesita |
|---------|--------------------|--------------|
| **Administrador** | `administrador` | Ver todo, parametrizar y gestionar usuarios; recibir avisos de novedades |
| **Torre de Control** | `torre_control` | Ver todo y supervisar alertas; parametrizar solo si un administrador se lo otorga |
| **Gestor / Respondiente** | `gestor` | Responder y gestionar las novedades dirigidas a su actor o a él |
| **Reportante** | `reportante` | Crear sus novedades y hacerles seguimiento |

> **Rol en la empresa ≠ permisos del sistema.** El *rol en la empresa* es el cargo real (p. ej. "Analista SST"
> en una finca) y sirve de contexto; los *permisos del sistema* determinan lo que la persona puede hacer en
> la aplicación.

---

## Historias de Usuario

> Estado de cada historia respecto al código actual (v1): **Implementada**, **Parcial**, **Pendiente**.

### US-001: Ingresar y salir de forma segura — *Implementada (con deuda de seguridad)*
**Como** usuario del sistema, **quiero** iniciar sesión con mi usuario y contraseña, **para** acceder solo a lo que mi permiso permite.

**Criterios de aceptación**
- Dado un usuario activo con credenciales correctas, cuando inicia sesión, entonces llega a su panel según su permiso.
- Dado un usuario inactivo, cuando intenta ingresar o ya estaba conectado, entonces pierde el acceso y se le informa.
- Dado un usuario sin el permiso requerido, cuando intenta abrir una pantalla restringida, entonces es redirigido.
- Los cambios de permisos o de estado se aplican en la siguiente petición, sin esperar a que cierre sesión.
- Las reglas de contraseña (largo, complejidad, caducidad, intentos, bloqueo, recuperación) son un **parámetro de configuración** que se fija en la migración; la aplicación las lee de la configuración y no las tiene fijas.
- *(v2.0)* Los usuarios de ERC (`SIGLA-nombre`) y las cuentas propias (admin, torre, demostración) inician sesión por la misma pantalla; ver US-014.
- *(v2.8)* El panel de marca del login muestra solo el nombre; el tablero se llama **«Panel de Novedades»**. En pruebas, la sesión la gestiona Supabase Auth (el usuario se convierte en `usuario@novedapp.local`, solo como identificador interno).

**Prueba independiente:** inactivar un usuario conectado y verificar que su siguiente clic lo envía al login.
**Prioridad:** Must Have

### US-002: Registrar una novedad o evento de riesgo — *Implementada (adjuntos y correo pendientes)*
**Como** reportante (o administrador / torre), **quiero** registrar una novedad con su clasificación, descripción,
datos del evento y destinatarios, **para** que quien debe actuar la reciba con la información completa.

**Criterios de aceptación**
- Dado que elijo un **tipo de operación** activo, cuando elijo la **tipología** (activa) y luego el **tipo de novedad**,
  entonces solo veo los tipos que pertenecen a esa tipología.
- Dado un reportante, entonces solo ve los tipos de novedad cuyo "Puede reportar" incluye su actor;
  **administrador y torre de control ven todos**.
- Dado un tipo con **causales**, entonces debo elegir una causal.
- Dado un tipo con **información necesaria**, cuando intento guardar sin completarla, entonces el sistema lo impide
  y me indica qué falta.
- Dado un tipo con el **grupo Terrestre** habilitado, cuando al menos un usuario de "Dirigido a" (principal o
  etiquetado) es de actor **OTT u OTT_TERCEROS**, entonces los datos terrestres parametrizados se habilitan. *(v2.0)* Son **obligatorios solo empresa (OTT), placa y conductor**; el resto es opcional aunque el tipo lo tenga habilitado. En cualquier otro caso no se piden. *(Quien reporta no influye en esta regla.)*
- *(v2.0)* Los errores se muestran **en línea** (sin ventanas del navegador): el modal de datos terrestres marca en rojo lo que falta y no se cierra hasta completarlo; con Esc se cierra. Guardar con doble clic crea **una sola** novedad.
- *(v2.0)* Si la organización de quien reporta tiene sedes, la **sede** es obligatoria y se guarda con la novedad.
- *(v2.0)* El **usuario principal** es obligatorio cuando el tipo exige respuesta y hay usuarios a quienes dirigirla; al cambiar de tipo o de actor se limpian los destinatarios anteriores.
- Dado un tipo con grupos Aéreo o Tiempos, entonces se habilitan sus campos parametrizados.
- Dado que elijo **Actor responsable** y **Usuario principal** (obligatorios), cuando pulso "Etiquetar otro actor",
  entonces puedo agregar usuarios y correos externos. Si el tipo define actores **etiquetables** se ofrecen esos; si no define
  ninguno, se despliega el **listado completo de actores** con usuarios activos (los externos a la novedad).
- *(v2.8)* **Formulario rediseñado:** el título y los textos dicen «novedad» (no «evento»); «Dirigido a» se elige por **Tipo de actor / Actor**; la **causa** va junto a la descripción; **EXP ID** y **Despacho** quedan a la derecha y solo si el tipo los pide; las horas (despacho y tiempos logísticos) van en 24 h; la distribución evita el desplazamiento vertical en pantallas normales.
- Al guardar, la novedad recibe un identificador único `NOV-AAAAMMDD-NNN`, queda en estado **Abierta** (o
  **Reporte** si el tipo es solo informativo) y se notifica a los destinatarios y, según el tipo, a administrador y torre.
- La novedad conserva **todas las tipologías** de su tipo, con la elegida por quien reporta como principal.

**Prueba independiente:** registrar una novedad con un destinatario OTT y verificar que sin datos terrestres no se guarda.
**Prioridad:** Must Have

### US-003: Gestionar una novedad en una conversación — *Implementada*
**Como** gestor, **quiero** responder una novedad y resolverla, **para** cerrar el caso con trazabilidad.

**Criterios de aceptación**
- Dado un gestor cuyo actor está entre los respondentes del tipo (o un administrador/torre), cuando responde,
  entonces el mensaje queda en el hilo con autor y fecha y una novedad *Abierta* pasa a *En gestión*.
- Dado el reportante, cuando replica, entonces su mensaje queda en el hilo y se notifica a los participantes.
- Dado un usuario autorizado, cuando marca **resolver** (con confirmación), entonces la novedad pasa a *Resuelta*,
  se guarda quién y cuándo, y se notifica el cierre.
- Las novedades de tipo informativo (*Reporte*) no requieren respuesta.

**Prueba independiente:** responder, replicar y resolver una novedad y revisar el hilo completo.
**Prioridad:** Must Have

### US-004: Recibir avisos dentro de la aplicación — *Implementada*
**Como** usuario, **quiero** ver mis notificaciones, **para** enterarme de novedades nuevas y respuestas.

**Criterios de aceptación**
- La campana muestra el número de no leídas y la lista (todas / sin leer).
- Puedo marcar una como leída o no leída, eliminarla, marcar todas como leídas o limpiarlas (con confirmación).
- Se generan al registrar, responder, replicar y resolver.

**Prioridad:** Should Have

### US-005: Ver y filtrar mis novedades en un panel — *Implementada*
**Como** usuario de cualquier perfil, **quiero** un panel con indicadores y una lista filtrable, **para** saber qué requiere atención.

**Criterios de aceptación**
- Administrador y torre ven **todas** las novedades; el gestor ve las dirigidas a su actor o a él y las que reportó;
  el reportante ve las que reportó. *(v2.0)* Además cada usuario ve lo de **su organización limitado a las sedes que tiene habilitadas** (reportante y gestor); los KPIs, listas e indicadores del tablero reflejan exactamente esas sedes.
- Los indicadores (Abiertas, En gestión, Reportes, Resueltas, Total) **son clicables** y filtran la lista.
- Al entrar se muestran las **Activas** (abiertas + en gestión); puedo combinar estados a la vez.
- El panel del administrador permite buscar por ID, novedad u organización; filtrar por actor, tipología,
  operación y fechas; **ordenar por columna**, **paginar** (25 por página) y ver el **tiempo abierta** de cada caso.
- Cada fila abre el detalle; todo funciona con teclado y desde un celular.

**Prioridad:** Must Have

### US-006: Consultar el detalle de una novedad — *Implementada*
**Como** participante, **quiero** ver todos los datos del evento y su conversación, **para** entender el caso completo.

**Criterios de aceptación:** muestra estado, tipologías, operación, datos del evento, causal, destinatarios y el hilo
(reporte, respuesta, réplica, cierre, cada uno identificado por texto y no solo por color).
**Prioridad:** Must Have

### US-007: Parametrizar los tipos de operación — *Implementada*
**Como** administrador, **quiero** crear, editar, inactivar y eliminar tipos de operación, **para** adaptarme sin cambios de código.

**Criterios de aceptación**
- Cada tipo tiene sigla única, nombre único, descripción opcional y estado activo/inactivo.
- Solo los **activos** se ofrecen al registrar una novedad y en los filtros.
- No se puede eliminar un tipo usado por novedades (se sugiere inactivarlo) ni dejar el sistema sin ninguno activo.
- Los tipos originales son Exportación, Importación y MVCS.
**Prioridad:** Must Have

### US-008: Parametrizar las tipologías — *Implementada*
**Como** administrador, **quiero** gestionar las tipologías (hoy **OPR, SEG y SST** y las que se agreguen; *v2.8:* BDS y OSL dejaron de ser tipologías y son **actores**, y GC se eliminó), **para** agrupar los tipos de novedad.

**Criterios de aceptación:** mismas reglas que US-007; además la **sigla no se puede cambiar** si ya la usan tipos de novedad o novedades.
- *(v2.8)* **BDS (Breakdown Services)** es un actor: sus gestores atienden y pueden ser etiquetados en los 24 tipos que antes eran de la tipología BDS, que pasan a OPR. **OSL (Operador de Servicios Logísticos)** es un actor que reporta novedades puntuales; sus tipos pasan a OPR. La tipología **GC** (Gestión de Calidad) y sus tipos se eliminaron; las novedades ya registradas se conservan como historial.
**Prioridad:** Must Have

### US-009: Parametrizar los tipos de novedad — *Implementada*
**Como** administrador, **quiero** definir cada tipo de novedad con su clasificación, permisos y campos, **para** que el formulario de registro se adapte al tipo.

**Criterios de aceptación** (asistente de 4 pasos)
1. **Clasificación:** tipos de operación (varios), eje, tipo, subtipo, nombre (acción + complemento), **tipologías (varias)**, descripción y causales.
2. **Permisos:** actores que **pueden reportar**, **pueden responder** y **etiquetables**; notificaciones automáticas a administrador y/o torre; estado activo.
3. **Características:** requiere respuesta, requiere adjunto y grupos de información (Terrestre, Aéreo, Tiempos).
4. **Campos:** qué campos de cada grupo se piden, información necesaria obligatoria y campos personalizados.
- *(v2.8)* **Causales obligatorias:** al crear o editar un tipo hay que elegir al menos una.
- *(v2.8)* **Despacho** (fecha y hora, en formato de 24 h) deja de estar siempre en el formulario: solo aparece en los tipos cuya información necesaria incluye «Despacho» (hoy los tres de avión).
- Se puede editar, activar/desactivar y eliminar un tipo; al editar se cargan sus valores actuales.
**Prioridad:** Must Have

### US-010: Administrar usuarios — *Implementada*
**Como** administrador, **quiero** crear y mantener usuarios, **para** controlar quién accede y con qué permisos.

**Criterios de aceptación**
- Cada usuario tiene: nombre, usuario, **rol en la empresa**, **tipo de actor**, **organización/finca** (filtrada por actor) y **permisos del sistema**.
- Acciones: crear, **editar**, **cambiar contraseña** e **inactivar/activar**.
- El nombre de usuario no se puede cambiar si ya tiene novedades o notificaciones asociadas.
- No se puede inactivar la propia cuenta ni dejar el sistema sin administrador activo.
- Un usuario de Torre de Control con permiso de parametrizar **no** puede crear ni editar cuentas de administrador o torre, ni asignar esos permisos.
- Los permisos se distinguen con etiquetas de color y el cargo con una etiqueta neutra.
**Prioridad:** Must Have

### US-011: Administrar fincas y organizaciones — *Implementada*
**Como** administrador, **quiero** mantener el catálogo de organizaciones por tipo de actor, **para** asociar a cada usuario con su finca u organización.

**Criterios de aceptación:** crear, editar, activar/inactivar; búsqueda y filtro por tipo de actor y estado; paginación;
si se renombra una organización se actualiza en sus usuarios; las inactivas no se ofrecen al crear usuarios.
**Prioridad:** Must Have

### US-012: Exportar novedades — *Implementada*
**Como** usuario de cualquier perfil, **quiero** exportar a Excel lo que veo con los filtros aplicados, **para** analizarlo fuera del sistema.

**Criterios de aceptación**
- Cualquier usuario puede exportar, **limitado a las novedades que puede ver**: el reportante y el gestor exportan solo las suyas;
  **administrador y torre de control exportan todas**.
- El archivo respeta los mismos filtros del panel (estado, "Activas" por defecto, estados múltiples, búsqueda, actor, tipología, operación, fechas).
- Las tipologías de cada novedad salen todas en una columna.

**Prueba independiente:** exportar con un reportante y verificar que el archivo solo contiene sus novedades.
**Prioridad:** Should Have

### US-013: Adjuntar evidencia — *Pendiente en Azure (T-070): Azure Blob privado con URL SAS de vida corta; en la versión de pruebas ya funciona con Supabase Storage (bucket privado, 10 MB, enlaces de 2 min) y en modo demostración solo guarda el nombre (P-08)*
**Como** reportante, **quiero** adjuntar fotos y documentos a la novedad, **para** respaldar el reporte.

**Criterios de aceptación**
- Dado un reportante, cuando registra una novedad, entonces puede adjuntar archivos permitidos; si el tipo exige adjunto ("Requiere adjunto"), no puede guardar sin al menos uno.
- Los archivos se guardan de forma privada: solo los pueden ver o descargar quienes pueden ver la novedad.
- Los archivos no permitidos o que superan el tamaño máximo se rechazan con un mensaje claro.
- Quien responde o replica también puede adjuntar a su mensaje del hilo.
- El tipo de archivo se valida por su contenido real, no solo por la extensión; un archivo renombrado a una extensión permitida se rechaza.
- Para ver o descargar un archivo se entrega un enlace que vence en pocos minutos; pasado ese tiempo hay que pedirlo de nuevo y se vuelve a comprobar el permiso.
- Los archivos se conservan según la retención definida (referencia: mientras exista la novedad); los que no quedaron asociados a ninguna novedad se eliminan automáticamente.

**Parámetros configurables (se fijan en la migración):** tipos de archivo permitidos, tamaño máximo, cantidad por mensaje y retención. *Valores de referencia para el arranque:* imágenes (JPG, PNG), PDF, Excel y Word —los que ya admite el formulario—, 10 MB por archivo y 5 por mensaje, conservados mientras exista la novedad.
**Estado:** en **pruebas (Supabase)** el archivo se almacena en privado; en **demostración** el control existe pero el archivo no se almacena; en **Azure** queda por construir (T-070).
**Prioridad:** Should Have

### US-014: Ingresar con usuarios de ERC y filtro por sigla — *Implementada en el prototipo; validación en el Web API pendiente (T-026)* — v2.0
**Como** usuario de ERC, **quiero** entrar con mi usuario `SIGLA-nombre`, **para** que el sistema sepa a qué empresa y sedes pertenezco.

**Criterios de aceptación**
- La **sigla** (parte del usuario antes del primer guion) es el **primer filtro del login** y define la organización; puede ser la sigla de una empresa o de una de sus sedes.
- Los usuarios de ERC entran con perfil automático (reportan y gestionan); `rol = TDC` es torre de control (las cuentas de Torre de Control y de Seguridad pertenecen al tipo de actor **GHT**, como organizaciones de GHT; v2.6); no se crean administradores desde ERC; los conductores entran como Reportante y se gestionan en la sección «Conductores».
- Las cuentas propias de NovedApp (admin, torre, demostración) **no llevan sigla** y no pasan por el filtro.
- *(v2.6)* La empresa de cada usuario se ubica así: (1) tabla de sedes por sigla; (2) tabla de empresas de ERC (`erc_empresas`), donde el tipo de empresa EAI, EAI-TERCERO (organización de tipo **EAI_TERCEROS**, usuario EAI), OTT, GHT o AdC define el tipo de la organización y las empresas GHT pasan a sus usuarios al tipo GHT (alias DAWN → DWF); (3) si la sigla empieza por GHT, la organización GHT; (4) el resto va a la organización **«SIN ORGANIZACIÓN DEFINIDA»** del tipo del usuario, que el administrador reasigna en Parametrización.
- *(v2.8)* **Tipo de actor y Actor desde ERC:** en Parametrización → Usuarios los campos «Tipo de actor» y «Actor» (sigla) se llenan desde la tabla de empresas de ERC; las organizaciones se muestran como **«SIGLA - Organización»**; en Fincas y Organizaciones, **«Completar desde ERC»** agrupa por nombre, asigna sigla y agrega las filas «SEDE» como sedes.
- *(v2.8)* Los datos de personas y empresas de ERC se leen **desde su base Turso, en solo lectura**, con scripts de Node (`tools/turso/`); los archivos generados son locales y no se versionan ni se publican (D-016). La versión de pruebas no los usa.
- El **nodo** de ERC no se usa en NovedApp.
- Las contraseñas de ERC se guardan solo como hash con sal en un archivo local (`erc.local.js`) que no se sube a git; en Azure el login lo valida el Web API (Node.js) contra ERC con un token de solo lectura guardado en Key Vault, con error genérico.

**Prioridad:** Must Have

### US-015: Organizaciones con varias sedes y sedes por usuario — *Implementada en el prototipo* — v2.0
**Como** administrador, **quiero** definir las sedes de cada organización y las sedes que ve cada usuario, **para** que cada persona vea solo su alcance.

**Criterios de aceptación**
- Una organización tiene sigla y una o más sedes (código, nombre, activa), cargadas desde `sedes-empresas.csv` (36 empresas, 75 sedes) y editables en Fincas y Organizaciones; códigos y siglas únicos entre organizaciones.
- Renombrar una organización actualiza sus usuarios y novedades.
- En Parametrización → Usuarios, «Sedes con acceso» (marcar/quitar todas, contador). **Vacío = todas las sedes, incluso futuras.**
- Un filtro múltiple por organización aparece al elegir el tipo de actor.
- Un usuario con sedes restringidas ve de su organización solo esas sedes; lo que reportó o donde lo etiquetaron lo ve siempre.

**Prioridad:** Must Have

### US-016: Catálogo real de tipos de novedad — *Implementada en el prototipo; carga a Azure SQL en T-014* — v2.0
**Como** administrador, **quiero** los tipos de novedad reales de `CAPTURA NOVEDADES V6.19`, **para** operar con la tipificación vigente.

**Criterios de aceptación:** *(v2.8: el catálogo de la versión de pruebas es de **428 tipos** —V6.19 con los cambios de BDS, GC, OSL, Despacho y causales—, cargado a Supabase con cuatro scripts SQL que agregan los que faltan sin tocar los parametrizados.)* 434 tipos generados por `la herramienta «Catálogo de novedades» (`tools/index.html`)` (hoja de tipificación; la columna L «P» es la tipología); cada tipo con sus actores, causales, grupos y campos tomados de «datos necesarios»; los generados llevan `creado_por = «catalogo V6.19»` y se reemplazan al regenerar; editar un tipo en Parametrización lo marca como propio.
**Prioridad:** Must Have

### US-017: Conductores y cédula — *Implementada* — v2.0
**Como** administrador, **quiero** editar la cédula de usuarios y conductores, **para** que aparezca en los datos terrestres.
**Criterios de aceptación:** campo editable en Parametrización → Usuarios y Conductores; al etiquetar una OTT en «Dirigido a» se ofrece la lista de sus conductores de ERC (enlazados por sigla) y se rellenan conductor y cédula. Las cédulas no se muestran ni registran fuera de lo necesario.
**Prioridad:** Should Have

### US-018: Indicadores personales — *Implementada* — v2.0
**Como** usuario, **quiero** un panel «Mis indicadores», **para** saber qué reporto, qué me reportan y qué está sin respuesta.
**Criterios de aceptación:** reporto / me reportan / en copia; tiempo promedio de respuesta (hora de Bogotá); novedades sin respuesta después de X días; cada indicador lleva a su lista; respeta las sedes habilitadas.
**Prioridad:** Should Have

### US-019: Dirigir a una sede y filtrar el tablero por sedes — *Implementada en el prototipo y en pruebas* — v2.8
**Como** reportante, **quiero** dirigir la novedad a la empresa o sede que debe atenderla, y como usuario **quiero** elegir qué sedes veo en el tablero, **para** no recibir ni ver lo que no me corresponde.

**Criterios de aceptación**
- En «Nueva novedad», el **Usuario Principal** se elige de una lista con búsqueda que muestra **empresa/sede con su sigla**; la novedad llega a **todos los usuarios de esa sede** y cada uno responde según su permiso. La **sede destino** se guarda con la novedad.
- El tablero tiene el botón **«Sedes»** en la franja verde: el usuario marca qué sedes ver (se recuerda por usuario) y el filtro afecta a los KPIs, los indicadores y la exportación.
- El filtro **nunca amplía** lo que el usuario puede ver (FR-053): solo reduce dentro de sus sedes habilitadas.

**Prioridad:** Should Have

### US-020: Probar con un backend real antes de Azure — *Implementada (ambiente de pruebas)* — v2.8
**Como** equipo de producto y de Transformación Digital, **quiero** una versión de pruebas publicada en un enlace permanente y con cuentas, base de datos, adjuntos y correo reales, **para** validar con usuarios y fijar las reglas antes de construir Azure.

**Criterios de aceptación**
- Existe un enlace estable (`/pruebas/` en GitHub Pages) que se actualiza al publicar la rama de pruebas, sin reemplazar la demostración de `main`.
- Con la conexión a Supabase configurada, la app inicia sesión con Supabase Auth, descarga solo lo que la seguridad por filas permite ver, guarda los cambios por fila, sube adjuntos privados y avisa por correo si el interruptor `correo.habilitado` está activo; sin conexión vuelve al modo demostración.
- Las cuentas se crean solo desde Parametrización → Usuarios (función `usuarios`); el registro público está cerrado.
- Si el servidor rechaza un cambio, la app lo avisa y recarga el estado real.
- No contiene datos de ERC ni datos reales (D-017) y sus límites están documentados (`infraestructura.md` §14.6).

**Prioridad:** Must Have (mientras Azure no exista)

> **Envío de correo — diferido en Azure; activo en pruebas (v2.8).** En **Azure**, "Enviar copia por correo" y el aviso a correos externos de "Dirigido a" se incorporarán **más adelante** con Azure Communication Services (CL-003, D-010). En la **versión de pruebas** ya existe el **aviso por correo** (nueva novedad, respuesta y resolución, un correo por persona, a quienes aparecen en la campana) mediante Resend, apagado por defecto y limitado a la dirección registrada en Resend hasta verificar un dominio. La copia a correos externos sigue fuera de alcance.

---

## Requisitos Funcionales

### Acceso y permisos
- **FR-001:** El sistema DEBE autenticar con usuario y contraseña y rechazar cuentas inactivas. *(Implementado)*
- **FR-002:** El sistema DEBE validar permisos y estado del usuario en **cada** petición. *(Implementado)*
- **FR-003:** El sistema DEBE aplicar cuatro permisos: administrador, torre de control, gestor y reportante, con la bandera adicional "puede parametrizar" solo para torre de control. *(Implementado)*
- **FR-004:** El sistema DEBE ocultar y bloquear la Parametrización a quien no sea administrador ni torre con permiso. *(Implementado)*
- **FR-005:** El sistema DEBERÍA proteger todos los formularios contra falsificación de peticiones y limitar los intentos fallidos de ingreso. *(Parcial: solo Parametrización)*
- **FR-006:** La política de contraseñas, los límites de adjuntos y la integración de correo DEBEN ser **parámetros de configuración** (no valores fijos en el código), definidos al migrar según sus requerimientos. *(Parámetro de migración)*

### Registro de novedades
- **FR-010:** El sistema DEBE ofrecer solo tipos de operación y tipologías **activos**. *(Implementado)*
- **FR-011:** El sistema DEBE filtrar los tipos de novedad por tipología y, para reportantes, por su actor. *(Implementado)*
- **FR-012:** El sistema DEBE exigir descripción, actor responsable y usuario principal. *(Implementado)*
- **FR-013:** El sistema DEBE exigir la **información necesaria** definida en el tipo de novedad, validando también en el servidor. *(Implementado)*
- **FR-014:** El sistema DEBE habilitar y exigir los **datos terrestres** parametrizados cuando el tipo los permite y un usuario de "Dirigido a" es OTT/OTT_TERCEROS, validando en el servidor con el actor registrado del usuario. *(Implementado)*
- **FR-015:** El sistema DEBE permitir **etiquetar** usuarios y correos externos: los actores etiquetables del tipo o, si no hay, el listado completo de actores. *(Implementado)*
- **FR-016:** El sistema DEBE asignar un identificador único y estado inicial (Abierta / Reporte) y registrar fecha de creación y de despacho. *(Implementado)*
- **FR-017:** El sistema DEBE guardar con la novedad todas las tipologías del tipo, con la elegida como principal. *(Implementado)*
- **FR-018:** El sistema DEBE permitir adjuntar evidencia a la novedad y a los mensajes del hilo, guardada en privado. *(Pendiente; ver US-013)*

### Gestión y seguimiento
- **FR-020:** El sistema DEBE registrar cada mensaje del hilo con autor, fecha y tipo (reporte, respuesta, réplica, cierre). *(Implementado)*
- **FR-021:** Solo pueden responder administrador, torre y gestores cuyo actor sea respondente del tipo. *(Implementado)*
- **FR-022:** Solo el reportante puede replicar. *(Implementado)*
- **FR-023:** El sistema DEBE permitir resolver con confirmación, guardando quién y cuándo. *(Implementado)*
- **FR-024:** El sistema DEBE notificar a los participantes en cada evento relevante. *(Implementado)*

### Paneles
- **FR-030:** Cada perfil DEBE ver únicamente las novedades que le corresponden (ver US-005). *(Implementado)*
- **FR-031:** Los indicadores por estado DEBEN ser clicables y el filtro por defecto DEBE ser "Activas". *(Implementado)*
- **FR-032:** El panel del administrador DEBE ofrecer búsqueda, filtros, ordenación, paginación y tiempo abierta. *(Implementado)*
- **FR-033:** Los paneles DEBEN usarse completos desde un celular. *(Implementado)*
- **FR-034:** La torre de control DEBE usar **su propio panel**, con las opciones (p. ej. Parametrización) que el administrador le haya otorgado. *(Implementado)*

### Parametrización
- **FR-040:** DEBE gestionar tipos de operación (sigla/nombre únicos, estado, descripción; protección por uso). *(Implementado)*
- **FR-041:** DEBE gestionar tipologías con las mismas reglas y sigla inmutable si está en uso. *(Implementado)*
- **FR-042:** DEBE gestionar tipos de novedad con el asistente de 4 pasos descrito en US-009. *(Implementado)*
- **FR-043:** Un tipo de novedad DEBE pertenecer a **una sola tipología** y poder aplicar a **varios tipos de operación**. *(Implementado)*
- **FR-044:** DEBE gestionar usuarios (crear, editar, contraseña, estado) con las reglas de US-010. *(Implementado)*
- **FR-045:** DEBE gestionar organizaciones con las reglas de US-011. *(Implementado)*
- **FR-046:** Toda acción destructiva DEBE pedir confirmación que nombre el objeto y la consecuencia. *(Implementado)*
- **FR-047:** Toda acción de Parametrización DEBE mostrar un aviso de éxito o de error entendible. *(Implementado)*
- **FR-048:** Los cambios de Parametrización DEBERÍAN quedar auditados (quién, qué, cuándo). *(Pendiente)*
- **FR-052:** Las capacidades de cada permiso del sistema DEBEN ser editables desde Parametrización → Permisos: pestañas del menú (tablero, «+ Nueva Novedad»), acciones sobre novedades (ver todas, reportar cualquier tipo, responder, responder cualquiera, cambiar estado) y acceso por sección de Parametrización con nivel «sin acceso / solo ver / ver y editar». La pestaña Parametrización se muestra si hay acceso a al menos una sección. Los valores por defecto equivalen al comportamiento original. Administrador conserva siempre el tablero y «Usuarios» y «Permisos» con edición; quien no es administrador solo edita Gestor y Reportante y no otorga más de lo que su permiso tiene. La marca por cuenta se conserva como modo «Según cuenta» *(v2.8: disponible para todos los permisos salvo administrador, FR-060)*. El servidor rechaza los envíos en secciones de solo lectura. *(Implementado en el prototipo; en Azure vive en la tabla `PermisoCapacidad` de Azure SQL)*
- **FR-053:** El acceso a una novedad (tablero, exportación y detalle, incluido el panel lateral) DEBE seguir una única regla: permiso con «Ver todas las novedades»; quien la reportó; cualquier usuario etiquetado por nombre (solo él, no todo su actor); el alcance de su **organización limitado a las sedes habilitadas del usuario** (vacío = todas); y, para el gestor, las dirigidas a su actor **solo si no tiene sedes restringidas** y la novedad no va dirigida a otra organización. La restricción de sedes bloquea las de otras sedes de su organización, pero no lo que reportó ni donde lo etiquetaron. Quien no cumple la regla recibe la misma respuesta que ante una novedad inexistente. *(Implementado en el cliente; en Azure el Web API la aplica en cada consulta: T-057)*
- **FR-054 (v2.0):** El login DEBE filtrar por sigla (empresa o sede) y registrar la sigla en la sesión; las cuentas sin sigla no se filtran. *(Implementado en el prototipo; en Azure lo valida el Web API)*
- **FR-055 (v2.0):** Una organización DEBE poder tener varias sedes con código único y estado; la sigla es única entre organizaciones. *(Implementado)*
- **FR-056 (v2.0):** Cada usuario DEBE poder tener un subconjunto de sedes de su organización; vacío = todas. Solo cuentan las sedes activas al comparar con «todas». *(Implementado)*
- **FR-057 (v2.0):** Los datos terrestres obligatorios son únicamente **empresa (OTT), placa y conductor**; el resto es opcional. *(Implementado)*
- **FR-058 (v2.0):** Las transiciones de estado DEBEN validarse: no se responde ni se resuelve una novedad ya resuelta; la réplica se registra como réplica; quien reporta no se notifica a sí mismo; administrador y torre reciben aviso solo si el tipo lo indica. *(Implementado)*
- **FR-059 (v2.0):** Los indicadores de tiempo DEBEN calcularse en hora de Bogotá, tolerando respuestas en el mismo minuto. *(Implementado)*

- **FR-060 (v2.8):** «Según cuenta» DEBE poder usarse en **cualquier permiso salvo administrador**: la marca «puede parametrizar» de la cuenta decide si ese permiso edita la sección. Administrador conserva siempre edición en Usuarios y Permisos. *(Implementado; en pruebas, migración 0005 y `app_nivel`)*
- **FR-061 (v2.8):** La novedad DEBE guardar la **sede destino** y llegar a todos los usuarios de esa sede (US-019). *(Implementado)*
- **FR-062 (v2.8):** El tablero DEBE ofrecer el filtro «Sedes» por usuario, que afecta KPIs, indicadores y exportación y no amplía el alcance. *(Implementado)*
- **FR-063 (v2.8):** Los tipos de novedad DEBEN tener al menos una causal; «Despacho» solo se pide si el tipo lo incluye. *(Implementado)*
- **FR-064 (v2.8):** BDS y OSL DEBEN tratarse como **actores**, no como tipologías; GC no existe. *(Implementado; migraciones 0006 a 0008)*
- **FR-065 (v2.8):** En el ambiente de pruebas, la regla de visibilidad y los permisos DEBEN aplicarse en el servidor mediante RLS (equivalente a FR-002 y FR-053), y las cuentas SOLO se crean con la función `usuarios`. *(Implementado)*
- **FR-066 (v2.8):** Los datos de personas, claves y tokens NUNCA se publican en GitHub Pages ni se versionan (Art. IV y VII). *(Implementado: `.gitignore` y flujo de publicación)*

### Notificaciones
- **FR-050:** DEBE mostrar contador de no leídas y permitir gestionar cada aviso. *(Implementado)*
- **FR-051:** DEBE notificar a administrador y/o torre solo si el tipo de novedad lo indica. *(Implementado)*

### Exportación
- **FR-070:** DEBE exportar las novedades que el usuario puede ver, con los filtros activos (incluidos estados múltiples y "Activas"). *(Implementado)*
- **FR-071:** Reportante y gestor DEBEN exportar solo sus novedades; administrador y torre de control, todas. *(Implementado)*

### Experiencia de usuario
- **FR-080:** La interfaz DEBE estar en español, ser accesible (contraste, foco, teclado) y mantener la identidad GHT. *(Implementado)*

---

## Resumen de Entidades

- **Usuario:** persona con acceso; tiene nombre, usuario, cargo (rol en la empresa), actor, organización, permiso del sistema, estado y —si es torre— si puede parametrizar.
- **Organización (finca):** entidad que pertenece a un **tipo de actor** (EAI, EAI_TERCEROS, GHT, CEDI, AdC, OTT…), con estado, **sigla** y una o más **sedes** (v2.0).
- **Sede:** unidad de una organización (código, nombre, activa) que limita la visibilidad de los usuarios (v2.0).
- **Tipo de actor:** categoría de participante en la cadena; determina quién reporta, responde o es etiquetado.
- **Tipo de operación:** modalidad de la operación (Exportación, Importación, MVCS…).
- **Tipología:** agrupación de tipos de novedad (Operativa, Seguridad, SST…).
- **Tipo de novedad (catálogo):** definición de un evento reportable: clasificación, tipologías, operaciones, permisos por actor, causales, grupos de información, campos y notificaciones.
- **Causa:** motivo que se elige al registrar una novedad; se gestiona como catálogo central y cada tipo de novedad selecciona las que le aplican.
- **Novedad:** instancia reportada de un tipo; tiene estado, datos del evento, destinatarios e hilo.
- **Mensaje del hilo:** reporte, respuesta, réplica o cierre, con autor y fecha.
- **Notificación:** aviso a un usuario sobre una novedad, leído o no.

---

## Criterios de Éxito

*(Medibles y agnósticos de tecnología. Las cifras marcadas ⚠ son propuestas a validar con el PO.)*

- **SC-001:** Un reportante registra una novedad completa en menos de **2 minutos** ⚠.
- **SC-002:** El **100 %** de las respuestas, réplicas y cierres queda en el hilo con autor y fecha.
- **SC-003:** Un administrador agrega un tipo de operación o una tipología nueva en menos de **1 minuto** y sin intervención técnica.
- **SC-004:** Ninguna novedad con destinatario OTT y tipo terrestre se guarda sin los datos terrestres obligatorios (0 excepciones).
- **SC-005:** El **90 %** de los usuarios completa su tarea principal (registrar, responder o consultar) al primer intento ⚠ *(umbral propuesto; la meta de usabilidad definida por el PO es SC-009)*.
- **SC-006:** Un cambio de permisos o de estado de un usuario se refleja en su siguiente acción (sin esperar al cierre de sesión).
- **SC-007:** Todas las pantallas se usan sin desplazamiento horizontal desde un celular de 375 px y cumplen contraste AA.
- **SC-008 (meta del PO):** **Todas** las novedades operativas se registran por NovedApp (cero novedades operativas gestionadas fuera del sistema).
- **SC-009 (meta del PO):** La aplicación es fácil de usar: un usuario nuevo completa su tarea principal sin capacitación previa (se mide con SC-005 y con observación de los primeros usuarios de prueba).
- **SC-010 (meta del PO):** La base es de **500 usuarios activos**; **más de 50 personas** pueden usarla al mismo tiempo sin degradación perceptible.

---

## Supuestos y Dependencias

### Supuestos
- Es una herramienta **interna** de GHT y sus socios operativos; el uso es diario.
- Los tipos de actor son un conjunto relativamente estable (21 hoy); las organizaciones (más de 1 000) cambian con más frecuencia.
- Una novedad pertenece a un tipo de operación, y su tipo pertenece a una sola tipología.
- *(v2.0)* El catálogo operativo es el de **434 tipos** generado desde `CAPTURA NOVEDADES V6.19.xlsm` (455 filas de tipificación). La plantilla de carga masiva v1.1 queda como alternativa; hoy catálogo y sedes se generan con `tools/`.
- *(v2.0)* Los usuarios vienen de **ERC** (469 usuarios en el JSON de origen) y las sedes de `sedes-empresas.csv`; se cargan a Azure SQL con los cargadores de `tools/` (T-014, T-015).
- *(v2.8)* La versión de pruebas puede usarse con **usuarios de prueba**; los datos reales de GHT no se cargan hasta tener respaldo y plan de pago de Supabase (D-017).
- *(v2.0)* La autenticación usa usuarios de ERC (sigla en el nombre) y **cuentas propias** de NovedApp (admin, torre, demostración); no hay SSO por ahora.

### Dependencias
- *(v2.8)* Ambiente de pruebas: GitHub Pages (sitio), Supabase (Postgres, Auth, Storage, Edge Functions) y Resend (correo); ERC en Turso, solo lectura, para generar archivos locales.
- Azure App Service (una aplicación con sitio y Web API en Node.js), Azure SQL Database (repositorio y cuentas propias), Azure Blob Storage (adjuntos), Key Vault y Application Insights.
- ERC: JSON de usuarios (local) y, después, token de solo lectura de su base (Jorge Murcia).
- *(Diferido hasta que el PO lo active)* Azure Communication Services Email con dominio propio (SPF, DKIM, DMARC); falta definir quién configura el DNS (D-010).

---

## Límites del Alcance

### Dentro del alcance (versión actual y migración)
- Todo lo descrito en US-001 a US-020.
- *(v2.8)* Mantener la versión de pruebas (GitHub Pages + Supabase) hasta que Azure la reemplace.
- Migración a Azure (plan v2.1): sitio y Web API en una sola App Service, Azure SQL con sedes/sigla/cédula, carga del catálogo y las sedes, y login con ERC en el Web API.

### Fuera del alcance
- Aplicación móvil nativa.
- Integraciones con sistemas externos de trazabilidad de carga.
- Notificaciones push/SMS.
- **Envío de correos a direcciones externas** (copia por correo y aviso a correos de «Dirigido a»): se incorporará más adelante. *(El aviso por correo a usuarios existe en pruebas, ver US-020.)*
- Reportes analíticos avanzados / tableros de BI.

### Consideraciones futuras
- Pantalla en Parametrización para **editar el catálogo de Causas** (hoy se carga con la plantilla; el modelo de datos ya lo contempla).
- Auditoría completa y bitácora de cambios.
- SLA y alertas por antigüedad de novedades abiertas.

---

## Deuda y brechas detectadas en el código actual

| # | Brecha | Efecto | Destino |
|---|--------|--------|---------|
| G-1 | Adjuntos: el campo de archivo existe pero no se guarda | Se pierde la evidencia | US-013 |
| G-2 | "Copia por correo": no se envía | Expectativa no cumplida | US-013 |
| ~~G-3~~ | ~~Exportación leía datos de ejemplo~~ | **Resuelta**: exporta las novedades reales según la visibilidad del usuario | US-012 |
| G-4 | Credenciales de demostración en el código publicado (`LOGIN_FILAS`, admin/admin123) y contraseñas de ERC en texto plano en el JSON de origen | Riesgo de seguridad | T-015, T-090 |
| ~~G-5~~ | ~~Persistencia en JSON sin transacciones~~ | **Se resuelve** al pasar a Azure SQL con transacciones (T-012); el prototipo sigue en localStorage | Plan |
| ~~G-6~~ | ~~Novedades de ejemplo mezcladas~~ | **Resuelta**: no se migran | Plan |
| G-7 | Sin auditoría de cambios | Sin trazabilidad administrativa | FR-048, T-075 |
| G-8 | Sin pruebas automatizadas | Riesgo de regresión | Constitución III, T-007, T-087 |
| G-9 | La visibilidad por sedes solo existe en el cliente; en Azure debe aplicarla el Web API y el esquema necesita sigla, sedes y cédula | Visibilidad incorrecta en servidor | T-010, T-057 |
| G-10 | Panel lateral no refresca KPIs; alerta de respuesta ignora autor; sin avisos a compañeros de organización | UX / avisos incompletos | P-01…P-03 |
| G-11 | Causal nunca obligatoria; adjuntos se descartan en modo local; Cancelar sin confirmación | Calidad de datos | P-05, P-08, P-06 |
| G-13 | *(v2.8)* Versión de pruebas: plan gratuito de Supabase (se pausa, sin copias), `seed.js` con claves de demostración y datos de ejemplo en un sitio público, hilo guardado por novedad completa (se pisa si responden a la vez) | Riesgo de pérdida y de exposición si se cargaran datos reales | T-110, T-111, T-112 |
| G-14 | *(v2.8)* Las reglas de visibilidad y permisos existen en `store.js` y en RLS; pueden divergir | Visibilidad distinta entre modo demostración y pruebas | T-007, T-057 |
| G-12 | *(v2.6)* Quedaron 16 usuarios de ERC sin empresa conocida (TZ, COO, GRSAC, PRUEBA, GRTSS, TEC, ADC; GHTL y GHTGH pasan a GHT): están en «SIN ORGANIZACIÓN DEFINIDA»; `FF-BQ` con guion | Usuarios sin sede ni empresa real | T-018 |

---

## Clarificaciones Pendientes

Ninguna funcional. Pendientes de negocio y de infraestructura: D-010, D-011, D-012 y la confirmación de D-016 (ver `checklists/requirements.md`).

## Parámetros que se definen en la migración

Por decisión del PO (2026-10-22), estos tres puntos **no son decisiones abiertas**: son **parámetros de configuración** que se fijan en el momento de la migración, según los requerimientos de la migración, para que todo sea compatible y no haya inconsistencias ni cambios grandes después al conectar APIs o herramientas.

| Parámetro | Qué incluye | Dónde vive | Efecto en el producto |
|-----------|-------------|------------|-----------------------|
| **Política de contraseñas** | Largo, complejidad, caducidad, intentos, bloqueo y recuperación | Configuración del API (tabla `Configuracion` o App Settings) | US-001, US-010; el sitio lee las reglas del API, no las repite |
| **Límites de adjuntos** | Tipos permitidos, tamaño máximo, cantidad por mensaje y retención | Configuración del API | US-013; mismos límites en cliente y servidor |
| **Integración de correo** | Proveedor/API, remitente y si está habilitada (hoy: no) | Configuración del API + interfaz de notificación con implementación nula | Copia por correo y correos externos se activan sin tocar el sistema cuando se conecte la API |

Mientras no se fijen, la aplicación usa los **valores de referencia** de este documento (contraseña mínima de 6 caracteres con hash; límites de US-013; correo deshabilitado).

## Bitácora de Clarificaciones

| # | Pregunta | Respuesta | Fecha | Impacto |
|---|----------|-----------|-------|---------|
| 1 | ¿Qué plataforma de cómputo y datos se usará? | Azure App Service (Web Site y Web API) y Azure SQL Database *(ajustada: una sola App Service, ver fila 29)* | 2026-10-21 | `constitution.md`, `plan.md`, `data-model.md` |
| 2 | ¿Qué hacer si una cuenta OTT reporta? | No influye en la obligatoriedad de datos terrestres; solo cuenta el usuario etiquetado | 2026-10 | FR-014 |
| 3 | ¿Admin/torre ven todos los tipos de novedad al registrar? | Sí | 2026-10 | US-002 |
| 4 | ¿Un tipo de novedad puede pertenecer a varias tipologías? | No: una sola (se revirtió la selección múltiple, 2026-10-22) | 2026-10-22 | FR-043 |
| 5 | ¿Quién puede exportar y qué? | Cualquier usuario, solo lo que ve; administrador y torre exportan todo | 2026-10-21 | US-012, FR-070/071 |
| 6 | ¿Qué panel usa la torre de control? | Su propio panel, con los permisos que le otorgue el administrador | 2026-10-21 | FR-034 |
| 7 | ¿Qué hacer con el catálogo heredado de 471 tipos y los demás datos maestros? | Se entregan completos en una plantilla de carga masiva antes de las pruebas funcionales | 2026-10-21 | Plan, `docs/plantillas/`, tareas T-017 y T-018 |
| 8 | Política de contraseñas | Parámetro de configuración; se fija en la migración (PO, 2026-10-22) | 2026-10-22 | FR-006, constitución Art. IV |
| 9 | ¿Qué actores se ofrecen al etiquetar si el tipo no define etiquetables? | El listado completo de actores externos a la novedad | 2026-10-21 | US-002, FR-015 |
| 10 | Metas de éxito | Todas las novedades operativas por NovedApp; facilidad de uso; más de 50 usuarios simultáneos *(se precisa con la base de 500 usuarios activos, ver fila 30)* | 2026-10-21 | SC-008, SC-009, SC-010; Art. VIII |
| 11 | ¿Catálogo editable de Causas? | Se carga primero con la plantilla; si será campo editable se decide más adelante | 2026-10-21 | Entidad Causa, `data-model.md` |
| 12 | CL-001 · ¿Cómo inician sesión los usuarios? | **Solo cuentas propias** de NovedApp | 2026-10-21 | US-001, US-010, constitución Art. VII, plantilla (hoja Usuario) |
| 13 | CL-002 · ¿Se implementan los adjuntos? | **Sí**, guardados en Azure Blob Storage | 2026-10-21 | US-013, FR-018, plan D-003 |
| 14 | CL-003 · ¿Qué se hace con "enviar copia por correo" y los correos externos? | **Se incorpora más adelante**, cuando se conecte una API para esa función | 2026-10-21 | Alcance, US-013 (nota) |
| 15 | D-001 · ¿Lenguaje del Web API y del Web Site? | ~~PHP en ambos~~ **Reemplazada el 2026-11-24:** JavaScript (Node.js) en el Web API y en el sitio; sin PHP | 2026-10-21 | Plan, constitución |
| 16 | ¿Qué hacer con los límites de adjuntos y el envío de correo? | También son **parámetros de configuración** que se definen al migrar, según sus requerimientos; el correo se integra detrás de una interfaz | 2026-10-22 | FR-006, US-013, plan §Parámetros |
| 17 | ¿Plataforma? *(ratifica la fila 1)* | **Azure** (una App Service con sitio y Web API, Azure SQL, Blob, Key Vault, App Insights, Communication Services). Supabase fue solo el prototipo *(hoy: ambiente de pruebas, fila 35)* | 2026-11-24 | Constitución enmienda 6, plan D-004 |
| 18 | ¿Cómo se identifican los usuarios de ERC? | Usuario `SIGLA-nombre`; la sigla es la empresa; carga inicial desde JSON con hash y luego token de solo lectura en el Web API | 2026-11-05 | US-014, D-005 |
| 19 | ¿Se usa el nodo de ERC? | **No**, no es para NovedApp | 2026-11-11 | US-014, D-006 |
| 20 | ¿Cómo se modelan las sedes? | Organización con varias sedes; usuario con sedes con acceso (vacío = todas); selector de sede en Nueva novedad | 2026-11-11 | US-015, FR-053…056 |
| 21 | ¿Qué ve cada usuario? | Lo de su organización limitado a sus sedes, para reportante y gestor; lo que reportó o donde lo etiquetaron, siempre | 2026-11-19 | FR-053 |
| 22 | ¿Qué es obligatorio en datos terrestres? | Solo empresa (OTT), placa y conductor; el resto opcional | 2026-11-19 | FR-057, D-009 |
| 23 | ¿Qué catálogo se usa? | 434 tipos de `CAPTURA NOVEDADES V6.19.xlsm` | 2026-11-11 | US-016 |
| 24 | ¿Correo y visibilidad por empresa? | Correo con Resend y dominio de GHT (falta el DNS); visibilidad por empresa «puede ser», sin cerrar | 2026-11-05 | D-010, D-011 |
| 25 | ¿Lenguaje del Web API sin PHP? | **Node.js** (JavaScript/TypeScript), el mismo lenguaje del front | 2026-11-24 | D-001, plan |
| 26 | ¿Qué pasa con Supabase? | Sale del diseño **de producción**: Postgres→Azure SQL, Auth→cuentas propias con hash, Storage→Blob, funciones→Web API. *(Precisada el 2026-12-23, fila 35: sigue como ambiente de pruebas.)* | 2026-11-24 | Plan D-004 |
| 27 | ¿Cómo se aloja el Web Site y qué proveedor de correo? | App Service propio (Node sirve el sitio estático) *(ajustada por la fila 29)*; correo con Azure Communication Services | 2026-11-24 | Plan, `infraestructura.md` |
| 28 | ¿Cómo se implementan los adjuntos? | Subida a través del Web API (validación por contenido, límites de `Configuracion`), Blob privado con nombre GUID, descarga con URL SAS corta, ciclo de vida para huérfanos y retención; antivirus opcional (costo sin verificar); subida directa con SAS queda como evolución | 2026-11-24 | US-013, FR-018, plan D-013, `infraestructura.md` §3b |
| 29 | ¿Dos aplicaciones (Web Site y Web API) o una? *(reemplaza la fila 27 en lo del Web Site)* | **Una sola App Service** que sirve el sitio estático y el Web API; separación solo en el código (opción A) | 2026-11-24 | Plan D-014, constitución enmienda 7, `infraestructura.md` |
| 30 | ¿Cuántos usuarios usarán NovedApp y cuántos a la vez? | **500 usuarios activos**, con **cerca de 50 simultáneos** (más de 50 sin degradación); prueba de carga con 75; costos en `infraestructura.md` §10 | 2026-11-24 | SC-010, Art. VIII, enmienda 8, T-091 |
| 31 | ¿Qué tipo de actor tienen Torre de Control y Seguridad? | **GHT** (TDC y SEG son áreas de GHT, organizaciones del tipo GHT); sus permisos no cambian | 2026-11-25 | US-014, constitución enmienda 9 |
| 32 | ¿Cómo se tratan las empresas «EAI-TERCERO» de ERC? | Organización de tipo **EAI_TERCEROS**; los usuarios siguen siendo EAI. Solo las empresas GHT (p. ej. VCA) pasan sus usuarios al tipo GHT | 2026-11-25 | US-014 |
| 33 | ¿Y los usuarios cuya empresa no se conoce? | Sigla que empieza por GHT → organización GHT; el resto → «SIN ORGANIZACIÓN DEFINIDA» (del tipo del usuario), para reasignar | 2026-11-25 | US-014, G-12 |
| 34 | ¿Cómo se completa el cargo y qué ajustes de pantalla se hicieron? | El cargo (rol en la empresa, solo informativo, hasta 80 caracteres) se precarga desde «ERC Personas» sin pisar lo escrito a mano. Se añadieron el menú móvil del encabezado, la vista horizontal sin recortes, Tipo de novedad en orden alfabético y con búsqueda, y filtros en cascada (tipo de actor → organización) en Parametrización | 2026-11-24 | US-002, US-007…US-011 |
| 35 | ¿Qué papel tienen Supabase y GitHub Pages? | **Ambiente de pruebas**, no el destino: Pages publica la demo de `main` en `/` y la versión de pruebas en `/pruebas/`; Supabase da backend real. Azure sigue siendo producción (corrige la fila 26, que los daba por fuera del diseño) | 2026-12-23 | Constitución enmienda 10, plan D-015, `infraestructura.md` §14, US-020 |
| 36 | ¿Qué datos lleva la versión de pruebas? | Catálogo real (428 tipos), sedes y usuarios/organizaciones inventados; sin datos de ERC ni reales | 2026-12 | Plan D-017, `supabase/seed/generar_local.mjs` |
| 37 | ¿De dónde salen los datos de ERC? | De su base Turso, en solo lectura, con `tools/turso/`; archivos locales no versionados. *Por confirmar:* que es la base del token de D-005 | 2026-12-02 | Plan D-016, US-014 |
| 38 | ¿BDS, GC y OSL siguen siendo tipologías? | **No.** BDS y OSL son actores (sus tipos pasan a OPR); GC y sus tipos se eliminan. Tipologías vigentes: OPR, SEG, SST | 2026-12-18 | US-008, FR-064, migraciones 0006…0008 |
| 39 | ¿Quién puede parametrizar? | «Según cuenta» y la marca «puede parametrizar» aplican a todos los permisos salvo administrador | 2026-12-18 | FR-052, FR-060, migración 0005 |
| 40 | ¿Cómo se dirige una novedad y qué ve cada sede? | Usuario principal por empresa/sede con sigla; llega a todos los usuarios de la sede; se guarda la sede destino; el tablero tiene filtro «Sedes» por usuario | 2026-12-02 | US-019, FR-061, FR-062 |
