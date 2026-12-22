# NovedApp — Intent

> Documento de contexto del proyecto: qué es NovedApp, para quién, cómo está construido, cómo se ejecuta y hacia dónde va. Resume el código y el paquete SDD (`NovedAPP/docs/sdd/`), que es la fuente detallada. Estado al 2026-12-22, rama `mejoras-ui-y-herramientas-de-datos`.

## 1. Propósito

NovedApp es el aplicativo web que **reemplaza el Excel de gestión de novedades de GHT** para la cadena de exportación/importación y MVCS. Gestiona novedades operativas y eventos de riesgo entre fincas, CEDI, agencias de carga, transportadores y torre de control.

**Problema.** El Excel es una herramienta que cansa y no es amigable con el usuario.

**Solución.** Una aplicación web interna donde un actor autorizado:
1. **Registra** una novedad con la información que su tipo exige.
2. La **dirige** a los actores responsables.
3. Ellos la **gestionan** en una conversación hasta **resolverla**.

Un módulo de **Parametrización** permite a la administración definir, sin tocar código, tipos de operación, tipologías, tipos de novedad (con permisos y campos), usuarios y organizaciones.

## 2. Usuarios y permisos

| Permiso | Persona | Qué hace |
|---|---|---|
| `administrador` | Administración | Ve todo, parametriza, gestiona usuarios, recibe avisos |
| `torre_control` | Torre de Control | Ve todo, supervisa alertas; parametriza solo si un administrador se lo otorga |
| `gestor` | Gestor / respondiente | Responde y gestiona novedades dirigidas a su actor o a él (también reporta) |
| `reportante` | Reportante | Crea sus novedades y les hace seguimiento (incluye conductores) |

El **rol en la empresa** (cargo real) es solo contexto; lo que manda son los **permisos del sistema**. Parametrización tiene niveles de acceso por capacidad: ninguno / ver / editar.

## 3. Conceptos del dominio

- **Tipo de operación → Tipología → Tipo de novedad.** Jerarquía de clasificación. El catálogo real tiene **434 tipos de novedad** (origen: `CAPTURA NOVEDADES V6.19.xlsm`, hoja «TIPIFICACION NOVEDADES»).
- **Tipo de novedad:** define quién puede reportar, quién responde, a quién se puede etiquetar, causales, información necesaria, si requiere respuesta o adjunto, si notifica a admin/torre y qué grupos de campos habilita (terrestre, aéreo, tiempos).
- **Actor / tipo de actor:** categoría de la organización (p. ej. OTT, OTT_TERCEROS, GHT, EAI_TERCEROS, CONDUCTOR). TDC (Torre de Control) y SEG (Seguridad) son **áreas de GHT**, no tipos de actor propios.
- **Organización:** tiene `sigla` única y puede tener varias **sedes**. Cada usuario puede tener sedes con acceso (vacío = todas). En pantalla se ve como «SIGLA - Organización».
- **Novedad:** `NOV-AAAAMMDD-NNN` (numeración por día). Estados: `abierta` → `en_gestion` → `resuelta`; `reporte` si el tipo es solo informativo. Tiene hilo de conversación con mensajes de tipo reporte / respuesta / réplica / cierre.
- **Obligatorios terrestres** (si algún destinatario es OTT u OTT_TERCEROS y el tipo habilita el grupo Terrestre): solo **empresa (OTT), placa y conductor**; lo demás es opcional.
- **Visibilidad** (`novedad_visible_para`): ver-todas (admin/torre) · reportante · etiquetado · alcance por organización limitado por sedes · gestor por actor. Lo que uno reportó o donde lo etiquetaron se ve siempre.
- **Login con usuarios de ERC:** `SIGLA-nombre`; la sigla es el primer filtro. Las cuentas propias (admin, torre, demo) no llevan sigla. Usuarios sin empresa conocida van a «SIN ORGANIZACIÓN DEFINIDA».

## 4. Funcionalidad (historias US-001…US-018)

Login y sesión · registro de novedad con formulario dinámico y errores en línea · gestión en conversación (responder, replicar, resolver) · notificaciones en la app (campana) · tableros por permiso con KPIs, filtros, búsqueda, orden, paginación · detalle en panel lateral · parametrización completa (tipos de operación, tipologías, tipos de novedad, usuarios, organizaciones/sedes, permisos) · exportación CSV según visibilidad · adjuntos · login ERC y filtro por sigla · sedes · catálogo de 434 tipos · conductores y cédula · indicadores personales.

Detalle y criterios de aceptación: [`NovedAPP/docs/sdd/specs/001-novedapp/spec.md`](NovedAPP/docs/sdd/specs/001-novedapp/spec.md).

## 5. Arquitectura actual (prototipo)

Aplicación **100 % HTML + CSS + JavaScript**, sin build ni framework. Migrada desde una versión PHP (sigue en el historial git, commit `35ec5ec` y anteriores).

```
NovedApp/
├── index.html                    Redirige a NovedAPP/site/ conservando el #/ruta
├── .github/workflows/pages.yml   Publica main en / y la rama de pruebas en /pruebas/
├── .env.example                  TURSO_DATABASE_URL / TURSO_AUTH_TOKEN (solo para tools/turso)
└── NovedAPP/
    ├── site/                     La aplicación
    │   ├── index.html            Entrada; rutas por hash (#/dashboard_admin?estado=abierta)
    │   ├── js/
    │   │   ├── store.js          Reglas de negocio y persistencia (~1400 líneas)
    │   │   ├── auth.js           Sesión y permisos
    │   │   ├── app.js            Enrutador, cabecera/pie, notificaciones, login, exportación
    │   │   ├── backend.js / backend-map.js / supabase-config.js   Capa Supabase
    │   │   ├── panel_detalle.js, confirmar.js, modal_a11y.js, php.js (helpers)
    │   │   └── pages/            dashboards, detalle_novedad, nueva_novedad,
    │   │                         admin_novedades, admin_parametrizacion
    │   ├── css/                  Un archivo por pantalla + main.css
    │   ├── data/                 seed.js, catalogo.js (434 tipos), sedes.js (36 empresas, 75 sedes)
    │   └── vendor/               supabase-js 2.57.4 (local)
    ├── supabase/                 Backend real (ver §6)
    ├── tools/                    Herramientas de datos (ver §7)
    └── docs/                     SDD (sdd/), plantilla de carga masiva, zips de versiones SDD
```

### Dos modos de ejecución
| Modo | Cuándo | Persistencia | Seguridad |
|---|---|---|---|
| **Demostración** | `url` vacío en `supabase-config.js`, o GitHub Pages sin backend | `localStorage` sembrado desde `seed.js` | **Ninguna real**: sesión y claves se validan en el navegador |
| **Supabase** | `url` y `key` configurados | Postgres + RLS | RLS, Supabase Auth, Storage privado |

> Actualmente `site/js/supabase-config.js` apunta al proyecto `oskqsytouvlhcpgkzdig`. **No publiques en `main` con `url` configurado hasta aplicar migraciones y carga inicial**, o el login no podrá conectar.

## 6. Backend en Supabase (`NovedAPP/supabase/`)

Fuente de verdad del backend, versionada en git y portable a otro proyecto repitiendo los pasos.

- **Migraciones** (`migrations/`, ejecutar en orden): `0001` esquema · `0002` seguridad RLS · `0003` bucket privado `adjuntos` · `0004` sedes y siglas · `0005` parametriza por cuenta · `0006` breakdown actor (`array_append`) · `0007` elimina tipología GC · `0008` quita tipología OSL · `0009` despacho según tipo.
- **Edge Functions:** `usuarios` (alta, edición, renombre y cambio de clave con la clave de administración de Auth) y `notificar-correo` (avisos con Resend).
- **Seed** (`seed/`): `cargar.mjs` (carga desde `seed.js`: 1.047 organizaciones, 3 tipos de operación, 6 tipologías, 7 tipos de novedad, 26 usuarios, 24 novedades, 81 notificaciones; `--simular` valida sin red; `--clave-demo` solo para pruebas locales), `generar_local.mjs`, y `catalogo/catalogo_N_de_4.sql` para cargar el catálogo por SQL.
- **Seguridad:** la clave *publishable* es pública por diseño; los datos los protege RLS (las reglas de visibilidad replicadas en SQL). Registro público de Auth desactivado. Login: el usuario se transforma en `usuario@novedapp.local` (solo identificador). El **Correo** real del usuario se usa únicamente para avisos.
- **ID de novedad:** lo asigna el servidor (`siguiente_id_novedad`).
- **Adjuntos:** Storage privado, máx. 10 MB (jpg, png, pdf, xlsx, docx), enlaces firmados de 2 minutos.
- **Correo (Resend):** gratis 100/día, 3.000/mes; modo prueba entrega solo al correo del registro; para todos se necesita dominio verificado. Se activa con `configuracion.correo.habilitado` y `correo.remitente`.
- **Límites conocidos:** última escritura gana si dos personas responden al mismo instante (pendiente mover «agregar mensaje» a función SQL con `append`); el plan gratuito pausa el proyecto tras ~1 semana y no tiene backups; `seed.js` aún contiene `storage_*` con claves demo en texto plano.

Guía completa de puesta en marcha: [`NovedAPP/supabase/README.md`](NovedAPP/supabase/README.md).

## 7. Herramientas de datos (`NovedAPP/tools/`)

Página `tools/index.html` (Chrome/Edge, todo se procesa en el navegador) que convierte archivos de ERC y Excel en los de `site/data/`:

| Herramienta | Entrada | Genera | ¿A git? |
|---|---|---|---|
| Usuarios de ERC | `usuarios.json` de ERC + JSON del almacén `storage` | `erc.local.js` | **No** |
| Empresas y sedes | `sedes-empresas.csv` | `sedes.js` | Sí |
| Catálogo de novedades | `CAPTURA NOVEDADES V6.x.xlsm` | `catalogo.js` | Sí |
| Empresas de ERC | `erc_empresas.csv` | `empresas_erc.local.js` | **No** |

Scripts Node contra Turso (lee `.env`): `turso/ver_tablas.mjs`, `turso/generar_actores.mjs` (→ `erc_actores.local.js`), `turso/generar_usuarios.mjs` (→ `erc.local.js`). Regla editable sigla → finca en `tools/erc/relacion_siglas.json`.

Archivos `*.local.js` contienen datos de personas: están en `.gitignore` y la app solo los carga desde `localhost` o `file://`. Al reemplazar `erc.local.js` la app reinicia el almacén local (deja respaldo en `na_respaldo_erc`).

## 8. Despliegue actual

GitHub Pages vía GitHub Actions (`pages.yml`): un solo sitio con la demo de `main` en `/` y la versión de pruebas (`mejoras-ui-y-herramientas-de-datos`) en `/pruebas/`. Demo: <https://ght-novedapp.github.io/NovedApp/>. Los `*.local.js` nunca llegan a Pages.

## 9. Dirección objetivo (SDD v2.6)

Supabase y GitHub Pages son **solo el prototipo**. El diseño objetivo, según el SDD, es **Azure**:

- **Una sola App Service** (Node.js) que sirve el sitio estático y el Web API (`/api/v1`) — decisión D-014.
- **Azure SQL Database** (acceso con Managed Identity), **Blob Storage** para adjuntos (URL SAS corta), **Key Vault**, **Application Insights**, **Azure Communication Services** para correo (diferido). Código en GitHub con despliegue por Actions (OIDC).
- **Escala:** 500 usuarios activos, ~50 simultáneos.
- **Lenguaje:** JavaScript en sitio y API; **sin PHP**. Las reglas puras (visibilidad por sede, transiciones, obligatorios terrestres) se escriben una vez y se comparten entre prototipo y API.

**Decisiones clave:** D-001 Node.js (condicionada a la prueba T-002 Node → Azure SQL con Managed Identity; plan B .NET 8) · D-002 cuentas propias (Argon2id) + usuarios ERC · D-005 login ERC · D-006 sin nodo de ERC · D-007/008 sedes y visibilidad por sede · D-009 obligatorios terrestres · D-013 adjuntos vía API con validación por contenido.

**Pendientes abiertos:** D-010 correo/DNS · D-011 visibilidad por sigla vs. «principal responde, copia observa» · D-012 producción «mínima» (~USD 90–120/mes) o «según SDD» (~USD 530–560/mes), región y red privada.

## 9b. Incógnitas abiertas: guardado de archivos y envío de correos

Son las dos decisiones de infraestructura que **aún no están cerradas**. Lo que existe hoy es solo el prototipo; el destino en Azure está diseñado pero no construido.

| | Adjuntos (guardado de archivos) | Correos |
|---|---|---|
| **Hoy (prototipo)** | Supabase Storage, bucket privado `adjuntos`, máx. 10 MB, enlaces firmados de 2 min. En modo demostración solo se guarda el nombre | Edge Function `notificar-correo` con Resend; gratis 100/día y 3.000/mes. Sin dominio propio solo entrega al correo con que se registró la cuenta (`onboarding@resend.dev`) |
| **Destino (SDD)** | **Azure Blob Storage** privado, nombre GUID, subida a través del Web API con validación por contenido, descarga con URL SAS corta, borrado de huérfanos y retención (D-013, tareas T-070 y T-073) | **Azure Communication Services Email**, cola `CorreoPendiente` y WebJob con reintentos, detrás de la interfaz `NotificadorCorreo` (D-010, T-071 y T-072) |
| **Estado en Azure** | **Recomendada, pendiente de ratificación del PO.** No implementada | **Diferida.** La interfaz existe con implementación nula y `correo.habilitado = false` |
| **Qué falta decidir** | Tipos, tamaño y retención definitivos; antivirus sí/no; si la subida directa con SAS será una evolución | Proveedor final (alternativas: SendGrid o Microsoft Graph), dominio propio, **quién configura el DNS (SPF, DKIM, DMARC)** y la fecha de activación |
| **Valores de referencia** | JPG, PNG, PDF, Excel y Word; 10 MB por archivo; 5 por mensaje; se conservan mientras exista la novedad. Son parámetros de la tabla `Configuracion`, no código | Correo deshabilitado hasta que el PO lo active; un correo por persona (nadie ve las direcciones de los demás) cuando hay novedad nueva, respuesta o resolución |
| **Bloquea el avance?** | No: son parámetros (T-024) | No: se puede salir con el correo apagado, solo con avisos dentro de la app |

Dependencias de estas decisiones: región de Azure, suscripción y tenant, dominio propio y certificado, y red privada en producción (D-012). Detalle en `infraestructura.md` §3b, §9 y §13.

## 10. Principios no negociables (constitución)

Modularidad (front separado en store/auth/app/pages) · contratos primero (OpenAPI antes de implementar; identificadores estables no se renombran con historial) · pruebas (meta 70 % de cobertura en el API; hoy el prototipo se verificó a mano, sin suite automática, T-007) · sin secretos en el repo (App Settings + Key Vault) · errores en español, en línea, sin `alert()`, sin exponer trazas · observabilidad (`/health`, `/health/ready`, alertas, auditoría de negocio) · seguridad por RBAC y cuatro permisos · accesibilidad y UI móvil.

## 11. Cómo ejecutarlo

- **Demo local:** abrir `NovedAPP/site/index.html` (o servir con cualquier servidor estático). Con `url` vacío en `supabase-config.js` funciona en modo demostración; el pie tiene «Restablecer datos de demostración».
- **Con backend:** seguir `supabase/README.md` (migraciones 0001…0009 → desactivar registro → desplegar funciones y secretos → `node cargar.mjs`).
- **Herramientas de datos:** abrir `NovedAPP/tools/index.html`.
- **Publicar:** push a `main` (o a la rama de pruebas); Settings → Pages → Source: GitHub Actions.

## 12. Documentación de referencia

| Documento | Contenido |
|---|---|
| `NovedAPP/README.md` | Visión general y modo demostración |
| `NovedAPP/supabase/README.md` | Backend, puesta en marcha, correo, límites |
| `NovedAPP/tools/README.md`, `tools/erc/README.md` | Herramientas y reglas de conversión de ERC |
| `NovedAPP/docs/sdd/constitution.md` | Principios y gobierno del stack |
| `…/specs/001-novedapp/spec.md` | Historias, requisitos, brechas, bitácora |
| `…/plan.md`, `infraestructura.md`, `research.md` | Arquitectura Azure, costos, investigación |
| `…/data-model.md`, `contracts/api-spec.json` | Modelo de datos y contrato OpenAPI |
| `…/tasks.md`, `checklists/requirements.md` | Tareas y lista de calidad |
| `NovedAPP/docs/plantillas/Plantilla_Carga_Masiva_NovedApp_v1.1.xlsx` | Carga masiva |

## 13. Advertencias

- El modo demostración **no es seguridad real**: no uses datos reales o sensibles.
- Nunca pongas la clave `service_role`/*secret* en el código ni en git.
- Las claves demo (`admin123`…) están en el repo; no las uses contra la base real.
- Las contraseñas de ERC vienen en texto plano en el origen; en la app se guardan con hash con sal (SHA-256, una iteración: solo para demo; pasar a PBKDF2/Argon2id antes de producción).
