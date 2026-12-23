<!-- SDD Artifact | Version: 2.8 | Phase: Constitution | Updated: 2026-12-23 -->
<!-- Project: NovedApp -->
<!-- Change Log:
  v1.0-1.3 - Constitución para Azure App Service + Azure SQL (con PHP).
  v2.0 - (no vigente) Se había adoptado Supabase; se revierte.
  v2.1 - Alojamiento en Azure como en la v1.3 y en NovedApp_Infraestructura_Azure.docx. Lenguaje: JavaScript en el Web Site y Node.js en el Web API (sin PHP).
         Se incorporan los acuerdos funcionales de noviembre: identidad ERC por sigla, sedes, obligatorios terrestres mínimos (enmienda 6).
  v2.3 - Enmienda 7: una sola aplicación App Service (Web API + sitio estático), opción A (D-014); se retiran deploy-web y el Web Site como app separada.
  v2.4 - Enmienda 8: concurrencia objetivo 500 usuarios simultáneos; pruebas de carga con 600.
  v2.5 - Corrige la v2.4: la base son 500 usuarios ACTIVOS (registrados); los simultáneos son cerca de 50. Costos y pruebas de carga vuelven a la escala de 50 simultáneos.
  v2.6 - Art. I: las herramientas de datos de `tools/` son una página HTML/CSS/JS (sin PHP ni Python); enmienda 9.
  v2.7 - Preámbulo alineado con intent.md: NovedApp reemplaza el Excel de gestión de novedades.
  v2.8 - Enmienda 10: la versión de pruebas (GitHub Pages + Supabase) es un ambiente reconocido, no el destino; Art. IV y VII con las reglas de ese ambiente; el stack retirado pasa a «stack de pruebas».
-->

# Constitución del Proyecto: NovedApp

## Preámbulo

NovedApp es el aplicativo web que **reemplaza el Excel de gestión de novedades** de GHT para la cadena de exportación/importación y MVCS (fincas, CEDI, agencias de carga, transportadores, torre de control): gestiona novedades operativas y eventos de riesgo. El Excel cansa y no es amigable con el usuario. Toda especificación, plan, tarea e implementación DEBE cumplir estos artículos. Las excepciones se documentan en el *Seguimiento de complejidad* del plan.

> **Dos ambientes (v2.8).** **Producción** = Azure (stack aprobado, abajo). **Pruebas** = GitHub Pages + Supabase (ver «Ambiente de pruebas»). Los artículos obligan a ambos; donde una regla solo se puede cumplir en Azure se marca ➜ y en pruebas se aplica su equivalente.
>
> **Nota de origen.** ✔ = ya se cumple en el prototipo actual (sitio en JavaScript). ➜ = meta del stack Azure, que se materializa en `plan.md` y `tasks.md`. ⚠ = propuesta pendiente de confirmar con el PO.

---

## Artículo I: Modularidad
- ✔ El front separa reglas y persistencia (`js/store.js`), sesión (`js/auth.js`), enrutador (`js/app.js`) y una pantalla por archivo (`js/pages/`). Los datos oficiales se generan con herramientas versionadas en `tools/` (`erc`, `catalogo`, `sedes`, `empresas`), hechas solo con HTML, CSS y JavaScript que se ejecutan en el navegador (sin PHP ni Python), más tres scripts de Node en `tools/turso/` que leen la base de ERC (solo lectura). En `supabase/` viven, versionados, el esquema, la seguridad RLS, las funciones y la carga del ambiente de pruebas.
- ➜ En Azure: una **sola aplicación** App Service sirve el **Web API** (`/api/v1`) y el sitio estático; la separación entre presentación (`web/`) y reglas de negocio y acceso a datos (`api/`, `shared/`) se mantiene **en el código**. El navegador NO consulta Azure SQL directamente.
- ➜ El Web API se organiza por dominio: Identidad, Catálogos, Organizaciones y sedes, Novedades, Notificaciones, Correo, Reportes.
- ➜ Las reglas puras (visibilidad por sede, transiciones de estado, obligatorios terrestres) se escriben **una sola vez en JavaScript** y se comparten entre el prototipo y el Web API para que no diverjan.

## Artículo II: Contratos primero
- ➜ Todo endpoint se define en `contracts/api-spec.json` (OpenAPI 3.0) **antes** de implementarse; los cambios que rompen compatibilidad se versionan (`/api/v1`, `/api/v2`).
- ➜ Las integraciones externas (correo, ERC, almacenamiento de adjuntos) se consumen detrás de una **interfaz propia**; conectar o cambiar un proveedor es cambiar una implementación, no el sistema.
- ✔ Los identificadores estables (`clave` de operación, `codigo` de tipología, nombre de usuario, `codigo` de sede, `sigla` de organización) son parte del contrato de datos: no se renombran si hay historial.

## Artículo III: Pruebas
- ➜ Pruebas unitarias de reglas de negocio ⚠ cobertura mínima **70 %** en el Web API.
- ➜ Pruebas de integración contra una Azure SQL de pruebas (o contenedor SQL Server) para cada repositorio, incluida la visibilidad por sedes con distintos perfiles.
- ➜ Pruebas E2E de los flujos críticos: login, registrar novedad, responder/replicar/resolver, parametrizar.
- ➜ Ningún PR se fusiona con pruebas en rojo ni con regresiones de reglas de permisos.
- Deuda actual: el prototipo se verificó a mano en el navegador; no hay suite automática (tarea T-007).

## Artículo IV: Configuración y secretos
- ➜ Nada de cadenas de conexión, claves ni contraseñas en el repositorio. Configuración en **App Settings**; secretos en **Azure Key Vault** (referencias desde App Settings), incluido el **token de solo lectura de ERC**.
- ➜ Acceso a Azure SQL con **Managed Identity** (Microsoft Entra ID), sin usuario/contraseña de base de datos.
- ➜ GitHub se autentica en Azure con **federación OIDC**; no se guardan credenciales en GitHub.
- ➜ **Parámetros configurables** (decisión del PO, 2026-10-22): política de contraseñas, límites de adjuntos e integración de correo no se escriben en el código; viven en la tabla `Configuracion` y se leen desde el API. Valores de referencia: contraseña mínima 6; adjuntos jpg/png/pdf/xlsx/docx de 10 MB; correo deshabilitado hasta que el PO lo active.
- ✔ Ignorados por git: `site/data/erc.local.js`, `cargos.local.js`, `empresas_erc.local.js`, `erc_actores.local.js`, `tools/erc/*.local.*`, `tools/erc/usuarios*.json`, `.env` y `.env.*` (salvo `.env.example`), `supabase/seed/seed.completo.local.js`, `supabase/seed/credenciales.local.csv` y `.claude/`.
- ✔ **Pruebas (Supabase):** en el navegador solo van la URL del proyecto y la clave *publishable* (públicas por diseño; las protege RLS). La clave `service_role`/*secret*, el token de Turso (`TURSO_AUTH_TOKEN`) y la clave de Resend (`RESEND_API_KEY`) viven en variables de entorno de la terminal o en secretos de la función, **nunca** en el código ni en git.

## Artículo V: Manejo de errores
- ➜ El Web API responde errores con `application/problem+json` (RFC 9457): código, mensaje accionable y `traceId`.
- ✔ Mensajes de usuario en español que nombran el problema y la acción de recuperación; errores de formulario **en línea**, sin `alert()`; el modal no se cierra mientras falten datos.
- ✔ Los errores internos no exponen trazas, rutas ni consultas; el login responde con un mensaje genérico.

## Artículo VI: Observabilidad
- ➜ **Application Insights** en la aplicación (sitio y API): logs estructurados, trazas con `traceId`, métricas de disponibilidad y tiempos.
- ➜ `/health` (liveness) y `/health/ready` (incluye Azure SQL).
- ➜ Alertas: disponibilidad < 99 %, errores 5xx > 2 % en 5 min, latencia p95 > 1 s ⚠; alertas de presupuesto en la suscripción.
- ➜ **Auditoría de negocio**: quién creó/modificó usuarios, permisos, catálogos, sedes y estados de novedades (hoy no existe).

## Artículo VII: Seguridad
- ✔ **Autorización (RBAC)** con cuatro permisos: `administrador`, `torre_control` (+ «puede parametrizar»), `gestor`, `reportante`, con capacidades editables en Parametrización → Permisos; se valida **en el servidor** en cada petición.
- ✔ **Visibilidad de novedades**: permiso «ver todas»; quien reporta; etiquetado por nombre; alcance por organización limitado por las **sedes habilitadas** del usuario; gestor por regla de actor. ➜ En Azure la aplica el Web API en la consulta (`WHERE`), no el navegador.
- ➜ **Identidad:** cuentas propias en Azure SQL con **hash fuerte** (Argon2id) y usuarios de ERC (`SIGLA-nombre`, la sigla es la empresa y el primer filtro del login). El Web API valida contra ERC con un token de solo lectura (Key Vault) y responde con error genérico. Sin SSO por ahora. El nodo de ERC no se usa.
- ➜ Las contraseñas de ERC llegan en texto plano en el JSON de origen: no se publican, no se suben y se cargan solo como hash.
- ➜ Protección contra falsificación de peticiones, HTTPS obligatorio (HSTS, TLS 1.2), cookies `Secure; HttpOnly; SameSite`, CSP y `X-Content-Type-Options`; límite de intentos de login con bloqueo temporal.
- ➜ Nunca llegan a producción cuentas de demostración (`admin/admin123`, `LOGIN_FILAS`); saneo de fórmulas en exportaciones CSV.
- ➜ Escaneo de dependencias (`npm audit`, Dependabot) en cada PR.
- Datos personales (nombre, cédula, teléfono, correo): TLS en tránsito y TDE en reposo; no se imprimen en logs ni se suben a git.
- ✔ **Pruebas (Supabase):** la seguridad real es **RLS** en Postgres (funciones `app_perfil`, `app_nivel`, `novedad_visible`) y las Edge Functions, no el JavaScript del navegador; el registro público de Auth está cerrado y las cuentas las crea solo la función `usuarios`. El **sitio de GitHub Pages es público**: no puede contener datos de personas ni claves (los archivos `*.local.js` nunca se publican) y la carga inicial usa claves temporales aleatorias, no las de demostración. El **modo demostración** (sin backend) no es seguridad: no se usan datos reales.
- ✔ El plan gratuito de Supabase no incluye copias de seguridad automáticas y se pausa por inactividad: **no se cargan datos reales de GHT** en la versión de pruebas hasta tener plan y respaldo (T-111).

## Artículo VIII: Rendimiento
- Metas ⚠: dashboards **p95 < 2 s** con 10 000 novedades; lecturas del API **p95 < 500 ms**, escrituras **p95 < 800 ms**.
- Listados paginados en servidor (hoy el prototipo filtra en memoria); consultas con índices definidos en `data-model.md`; prohibido leer tablas completas para filtrar en la aplicación.
- Concurrencia objetivo (meta del PO): **500 usuarios activos y más de 50 simultáneos** sin degradación; pruebas de carga con 75 ⚠.

## Artículo IX: Documentación
- OpenAPI vigente en `contracts/api-spec.json`; el SDD se actualiza con cada cambio de alcance; `infraestructura.md` describe recursos, costos y orden de aprovisionamiento.
- Decisiones relevantes → ADR en `docs/adr/`. README del repo: cómo ejecutar local, variables y cómo desplegar.

## Artículo X: Experiencia de usuario y accesibilidad
- Interfaz **en español**, herramienta interna de uso diario: prima la escaneabilidad y la consistencia.
- Identidad GHT: verde oscuro (`#20431D`) y blanco; tokens en `css/main.css`; login con el estilo de GHT TMS.
- **WCAG 2.2 AA**: contraste ≥ 4.5:1, foco visible, objetivos táctiles ≥ 36–44 px, tablas con semántica, diálogos accesibles. **Responsive** desde 375 px sin desplazamiento horizontal.
- Acciones destructivas con confirmación que nombra el objeto y la consecuencia.
- Obligatorio solo lo imprescindible: en datos terrestres, **empresa (OTT), placa y conductor**.

---

## Gobierno del Stack Tecnológico

### Stack aprobado

| Capa | Tecnología | ¿No negociable? |
|------|-----------|-----------------|
| Cómputo | **Azure App Service** (una Web App Linux, **Node.js**) que sirve el sitio estático HTML + CSS + JavaScript y el Web API (`/api/v1`) | **Sí** |
| Separación sitio / API | Dos carpetas en el mismo repositorio y la misma aplicación (`web/`, `api/`); separable en dos Web Apps más adelante sin reescribir | No |
| Lenguaje | **JavaScript** (front) y **Node.js** (Web API, JavaScript/TypeScript); el lenguaje del código actual no cambia; sin PHP | **Sí** (decisión del PO, 2026-11-24) |
| Repositorio de datos | **Azure SQL Database** | **Sí** |
| Adjuntos | **Azure Blob Storage** (contenedor privado, Managed Identity, URL SAS corta) | Sí |
| Identidad | Cuentas propias en Azure SQL + usuarios de ERC validados por el Web API | Sí |
| Correo | **Azure Communication Services Email** (cola `CorreoPendiente` + WebJob); diferido hasta que el PO lo active | No |
| Secretos | Azure Key Vault | No |
| Observabilidad | Application Insights / Log Analytics | No |
| Infraestructura como código | Bicep | No |
| Código y CI/CD | **GitHub** + GitHub Actions con OIDC (`ci`, `infra`, `deploy-app`, `db-migrate`) | No |

### Ambiente de pruebas (v2.8)
Existe para validar con usuarios antes de construir Azure. **No es el destino ni un stack alternativo de producción** (enmienda 10).

| Capa | Tecnología de pruebas | Equivalente en producción |
|------|----------------------|---------------------------|
| Sitio | **GitHub Pages**: la demo de `main` en la raíz y la versión de pruebas en `/pruebas/`, publicadas por `.github/workflows/pages.yml` | App Service (sitio estático) |
| Datos y reglas de acceso | **Supabase Postgres** con *Row Level Security* (`supabase/migrations/`) | Azure SQL + Web API (RBAC y visibilidad en el `WHERE`) |
| Identidad | **Supabase Auth** (`usuario@novedapp.local` como identificador; registro público cerrado) | Cuentas propias con Argon2id + ERC |
| Adjuntos | **Supabase Storage** (bucket privado `adjuntos`, enlaces firmados de 2 min) | Azure Blob + SAS |
| Lógica de servidor | **Edge Functions** (`usuarios`, `notificar-correo`) | Web API Node.js |
| Correo | **Resend** (plan gratuito) con interruptor en la tabla `configuracion` | Azure Communication Services |
| Datos de ERC | Herramientas `tools/turso/` (Node) leen la base Turso en solo lectura con un token del `.env` y generan archivos locales | Cargadores `tools/carga/` y login contra ERC en el Web API |

### Stack retirado
- PHP + Apache (XAMPP) con JSON en `storage/` (v1); se conserva solo como referencia funcional.
- Supabase como **destino de producción** (v2.0, enmienda 5): sigue descartado; solo se usa en el ambiente de pruebas.

### Proceso de cambio de stack
Un cambio en el stack aprobado requiere: (1) ADR, (2) análisis de impacto sobre las especificaciones, (3) enmienda de esta constitución si afecta elementos no negociables.

---

## Enmiendas

| # | Fecha | Descripción | Justificación |
|---|-------|-------------|---------------|
| 1 | 2026-10-21 | Constitución inicial (Azure) | Marco antes de planear la migración |
| 2 | 2026-10-21 | Concurrencia > 50 usuarios | Metas del PO |
| 3 | 2026-10-21 | Cuentas propias, Blob, correo diferido, PHP | Respuestas CL-001/002/003, D-001 |
| 4 | 2026-10-22 | Parámetros de configuración fijados en la migración | Compatibilidad con APIs futuras |
| 5 | 2026-11-19 | *(Revertida)* Cambio a sitio estático + Supabase | Prototipo; no se adopta como destino |
| 6 | 2026-11-24 | **Alojamiento en Azure** (App Service, SQL, Blob, Key Vault, ACS) y **JavaScript/Node.js sin PHP**; identidad ERC por sigla; sedes; obligatorios terrestres mínimos; Supabase solo prototipo | Decisión del PO y `NovedApp_Infraestructura_Azure.docx` |
| 7 | 2026-11-24 | **Una sola aplicación App Service** (Web API + sitio estático) en lugar de dos Web Apps y dos planes; la separación pasa a ser de código | Decisión del PO (opción A, D-014): menor costo y complejidad con ~50 usuarios simultáneos |
| 8 | 2026-11-24 | **Base de 500 usuarios activos** con **cerca de 50 simultáneos** (se mantiene la meta de más de 50 simultáneos); pruebas de carga con 75. *Corrige un cambio previo (v2.4) que había subido la concurrencia a 500* | Aclaración de la meta para el dimensionamiento; el PO debe ratificarla |
| 9 | 2026-11-25 | **Herramientas de datos en JavaScript** (página `tools/index.html`, sin PHP ni Python); TDC y SEG pasan a ser áreas del tipo de actor **GHT**; nuevo tipo de organización **EAI_TERCEROS** | Coherencia con la decisión de no usar PHP (D-001) y con la estructura real de ERC |
| 10 | 2026-12-23 | **Ambiente de pruebas reconocido:** GitHub Pages (`/pruebas/`) + Supabase (RLS, Auth, Storage, Edge Functions) + Resend, con sus reglas de secretos y seguridad (Art. IV y VII). Azure sigue siendo el único destino de producción; Supabase no se promueve a producción | La versión de pruebas ya está publicada y se usa para validar; el SDD antes la trataba solo como un prototipo ya retirado |
