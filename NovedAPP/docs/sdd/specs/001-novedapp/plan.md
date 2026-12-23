<!-- SDD Artifact | Version: 2.8 | Phase: Plan | Updated: 2026-12-23 -->
<!-- Project: NovedApp | Feature: 001-novedapp -->
<!-- Spec: specs/001-novedapp/spec.md -->
<!-- Change Log:
  v1.0-1.3 - Plan de migración a Azure App Service + Azure SQL (con PHP).
  v2.0 - (no vigente) Plan sobre Supabase.
  v2.1 - Azure vuelve a ser el alojamiento (como v1.3 y NovedApp_Infraestructura_Azure.docx). Lenguaje: JavaScript / Node.js, sin PHP.
         Se suman sedes, sigla, cédula, login ERC, catálogo de 434 tipos y correo con Azure Communication Services.
  v2.2 - D-013: adjuntos a través del Web API; ADR D-001…D-013.
  v2.3 - Opción A: una sola aplicación App Service (Node.js) que sirve el Web API (/api/v1) y el sitio estático; se retiran el Web Site como app separada, los dos planes y el deploy-web (decisión D-014).
  v2.4 - Meta de concurrencia 500 usuarios simultáneos (antes 50): costos recalculados, pruebas de carga con 600.
  v2.5 - Corrige la v2.4: la base son 500 usuarios ACTIVOS (registrados); los simultáneos son cerca de 50. Costos y pruebas de carga vuelven a la escala de 50 simultáneos.
  v2.6 - Riesgo de siglas sin empresa actualizado; tipos de actor GHT y EAI_TERCEROS.
  v2.8 - Ambiente de pruebas (GitHub Pages + Supabase + Resend) como parte del plan: D-004 precisada, D-015…D-017, Fase T (hecha), traducción Supabase → Azure, riesgos y tareas T-100…T-115.
-->

# Plan de Implementación: NovedApp en Azure

## Metadatos

| Campo | Valor |
|-------|-------|
| Funcionalidad | 001-novedapp |
| Fecha | 2026-11-24 |
| Spec | [spec.md](./spec.md) |
| Constitución | [constitution.md](../../constitution.md) |
| Modelo de datos | [data-model.md](./data-model.md) |
| Contrato de API | [contracts/api-spec.json](./contracts/api-spec.json) |
| Infraestructura y costos | [infraestructura.md](./infraestructura.md) |

**Dos ambientes (v2.8).** Este plan construye **producción en Azure**. En paralelo existe y se mantiene el **ambiente de pruebas** (GitHub Pages + Supabase, D-015), descrito en `infraestructura.md` §14 y en la Fase T de abajo.

**Objetivo.** Llevar NovedApp, hoy un prototipo en JavaScript (datos en el navegador), a **una aplicación en Azure App Service** (sitio estático y Web API en **Node.js**) sobre **Azure SQL Database**, con adjuntos en **Blob Storage**, código en **GitHub** y despliegue por Actions. Se conserva el comportamiento de la especificación y se cierran las brechas G-1 a G-12. **El lenguaje de programación no cambia: JavaScript; no hay PHP.**

---

## Decisiones de arquitectura e identidad

| ID | Decisión | Estado |
|----|----------|--------|
| **D-001** ✅ | Lenguaje: **JavaScript** en el sitio y **Node.js** en el Web API. *Reemplaza la decisión de PHP.* Condición: la prueba T-002 valida Node.js → Azure SQL con Managed Identity (driver `mssql`/`tedious`, sin ODBC). Plan B: .NET 8 solo si T-002 falla | Decidida 2026-11-24 |
| **D-002** ✅ | Identidad: cuentas propias en Azure SQL con hash fuerte (Argon2id) **y** usuarios de ERC (`SIGLA-nombre`); sin SSO por ahora | Decidida |
| **D-003** ✅ | Adjuntos en Azure Blob Storage (contenedor privado, Managed Identity, URL SAS corta) | Decidida |
| **D-004** ✅ | Plataforma de **producción**: **Azure** (una App Service con sitio y Web API, Azure SQL, Blob, Key Vault, Application Insights, Communication Services). *(v2.8)* Supabase y GitHub Pages **no son el destino**, pero sí el **ambiente de pruebas** (D-015) | Decidida 2026-11-24; precisada 2026-12-23 |
| **D-005** ✅ | Login con usuarios de ERC: primero carga inicial desde JSON con hash; después el Web API valida con el token de solo lectura (Key Vault) | Acordada con Jorge Murcia, 2026-11-05 |
| **D-006** ✅ | No se usa el nodo de ERC | PO, 2026-11-11 |
| **D-007** ✅ | Organización con varias sedes; usuario con sedes con acceso (vacío = todas) | PO, 2026-11-11 |
| **D-008** ✅ | Visibilidad por sede (reportante y gestor); lo que reportó o donde lo etiquetaron, siempre | PO, 2026-11-19 |
| **D-009** ✅ | Obligatorios terrestres: empresa (OTT), placa y conductor | PO, 2026-11-19 |
| **D-010** ⏳ | Correo con Azure Communication Services; falta proveedor/dominio final y quién configura el DNS | Pendiente |
| **D-011** ⏳ | Visibilidad por empresa (sigla) frente a «principal responde, copia observa» | «Puede ser», sin cerrar |
| **D-012** ⏳ | Producción: «mínima» (~USD 90–120/mes) o «según SDD» (~USD 530–560/mes); región y red privada | Pendiente (ADR) |
| **D-013** ✅ | Adjuntos: subida a través del Web API con validación por contenido; Blob privado con nombre GUID; descarga con URL SAS corta; ciclo de vida para huérfanos y retención; antivirus opcional; subida directa con SAS como evolución | Recomendada, pendiente de ratificación del PO |
| **D-015** ✅ | **Ambiente de pruebas:** sitio en **GitHub Pages** (la demo de `main` en la raíz y la versión de pruebas en `/pruebas/`, un solo workflow) y backend en **Supabase** (Postgres + RLS, Auth, Storage, Edge Functions) con correo por **Resend**. Sirve para validar con un backend real mientras se construye Azure; no recibe datos reales de GHT (ver D-017) | Vigente desde 2026-12 (requiere ADR) |
| **D-016** ✅ | Los datos de personas y empresas de ERC se leen **desde su base Turso (libSQL), en solo lectura**, con scripts de Node (`tools/turso/`) y un token en `.env`; el resultado son archivos `*.local.js` que **no se versionan ni se publican**. En Azure este paso lo reemplazan los cargadores `tools/carga/` y el login contra ERC (D-005). *Por confirmar con Jorge Murcia:* que esta base es la misma del token de D-005 | Vigente en pruebas; confirmación pendiente |
| **D-017** ✅ | Qué datos entran a pruebas: catálogo real (V6.19), sedes y usuarios/organizaciones **inventados** (`supabase/seed/generar_local.mjs`, sin datos de ERC). Datos de ERC o de operación real solo con plan de pago de Supabase y copias de seguridad (T-111) | Vigente |
| **D-014** ✅ | Alojamiento de cómputo: **una sola App Service** (Node.js) que sirve el sitio estático y el Web API (`/api/v1`); un plan, un despliegue (`deploy-app`), sin CORS; separación `web/` y `api/` en el código. *Reemplaza la definición de dos aplicaciones* | Decidida 2026-11-24 (requiere ADR) |

---

## Parámetros de configuración (se fijan en la migración)
Política de contraseñas, límites de adjuntos y envío de correo son parámetros (decisión del PO, 2026-10-22): el Web API los guarda en la tabla `Configuracion`, los valida y los publica en `GET /configuracion/politicas`; el sitio los lee y no los duplica. Correo detrás de la interfaz `NotificadorCorreo` (implementación nula hoy); adjuntos detrás de una interfaz de almacenamiento con Azure Blob. Valores de referencia: contraseña mínima de 6; adjuntos JPG/PNG/PDF/Excel/Word, 10 MB y 5 por mensaje; correo deshabilitado.

## Compuertas previas (constitución)
- [x] Art. I Modularidad · [x] Art. II Contratos · [ ] Art. III Pruebas (solo manuales en el prototipo) · [x] Art. IV Configuración · [x] Art. V Errores · [x] Art. VI Observabilidad · [ ] Art. VII Seguridad (cuentas propias con hash, ERC en el API, retiro de credenciales demo) · [x] Art. VIII Rendimiento · [x] Art. IX Documentación · [x] Art. X UX.

---

## Arquitectura

Ver el diagrama y los recursos por ambiente en [infraestructura.md](./infraestructura.md). Resumen:

| Componente | Responsabilidad |
|-----------|-----------------|
| **Sitio estático** (`web/`, servido por la misma App Service) | El sitio actual (`index.html`, `css/`, `js/`, `js/pages/`); un cliente del API (`api_cliente.js`) reemplaza a `backend.js`. Sin acceso a SQL ni datos reales embebidos |
| **Web API** (`api/`, misma App Service, ruta `/api/v1`) | Único acceso a Azure SQL, Key Vault, Blob y correo. Autenticación (propias + ERC), RBAC, **visibilidad por organización y sedes**, validaciones (Terrestre/OTT, obligatorios, transiciones), notificaciones, exportación, WebJob de correo |
| **Azure SQL** | Catálogos, usuarios, organizaciones y sedes, novedades, hilo, notificaciones, auditoría, configuración, cola de correo |
| **Key Vault** | Secretos y token de ERC |
| **Blob Storage** | Adjuntos privados |
| **Communication Services** | Correo (diferido) |
| **Application Insights** | Logs, métricas, trazas y alertas |

### Ambiente de pruebas (v2.8) y traducción a Azure

```
GitHub (código + Actions: pages.yml)            Navegador
   |  main  -> Pages /            (demo, localStorage)          |
   |  rama de pruebas -> Pages /pruebas/   -- sitio estático ---+
                                                                 |  HTTPS, clave publishable
                                                                 v
                                   Supabase: Auth · Postgres (RLS) · Storage 'adjuntos'
                                             Edge Functions: usuarios · notificar-correo --> Resend
Turso (ERC, solo lectura) --tools/turso (Node, token en .env)--> archivos *.local.js (no versionados)
```

El sitio usa `site/js/backend.js` (cliente de Supabase con caché en memoria) cuando `site/js/supabase-config.js` trae `url`; sin `url` vuelve al modo demostración. `backend-map.js` convierte entre el formato del front y las filas.

| Pieza en pruebas | Se convierte en (Azure) | Qué se reutiliza tal cual |
|------------------|-------------------------|--------------------------|
| Tablas `public.*` (0001, 0004) | Tablas T-SQL de `data-model.md` | Columnas, claves naturales y reglas de validación |
| RLS: `app_perfil`, `app_nivel`, `novedad_visible` (0002, 0005) | Web API: RBAC y visibilidad en el `WHERE` (T-057) | La **regla** (FR-052, FR-053); se reescribe en JavaScript compartido |
| `siguiente_id_novedad`, `sync_secuencias` | `NOV-AAAAMMDD-NNN` en una transacción | Formato del ID |
| Auth `usuario@novedapp.local` | Cuentas propias (Argon2id) + ERC | El usuario como identificador |
| Storage `adjuntos` + enlaces de 2 min | Blob + SAS de 120 s | Límites de tamaño y tipos |
| Edge `usuarios` | `POST/PUT /usuarios` del Web API | Jerarquía de quién crea a quién |
| Edge `notificar-correo` + `configuracion.correo.*` | Cola `CorreoPendiente` + ACS | A quién se avisa = la campana |
| `0006…0009` y `seed/catalogo/*.sql` | Migraciones y cargador del catálogo (T-014) | El catálogo (428 tipos) |

**Reglas compartidas.** Las reglas puras de `store.js` (visibilidad por sede, transiciones, obligatorios terrestres, numeración) se extraen a un módulo JavaScript que usan el prototipo y el Web API, para no reescribirlas ni dejarlas divergir.

### Flujo — registrar una novedad
1. El usuario inicia sesión (`POST /auth/login`); la sigla de su usuario fija empresa y sedes permitidas.
2. El sitio carga catálogos filtrados (operación → tipología → tipo por actor) y la sede (obligatoria si la organización tiene sedes).
3. «Dirigido a»: actor responsable y usuario principal; con un destinatario OTT y tipo terrestre se piden empresa, placa y conductor (lista de conductores de la OTT).
4. `POST /novedades`: el API valida todo de nuevo y guarda novedad, destinatarios, datos, sede y primer mensaje **en una transacción**; asigna `NOV-AAAAMMDD-NNN`.
5. Crea notificaciones y, según el tipo, avisa a administrador y torre; encola correos si el parámetro está activo.

---

## Estructura del repositorio (propuesta)

```
novedapp/
├── infra/            # Bicep: App Service, SQL, Key Vault, Blob, ACS, App Insights
├── db/               # migraciones SQL versionadas + semillas
├── api/              # Web API (Node.js): Identidad · Catálogos · Organizaciones/Sedes · Novedades · Notificaciones · Correo · Reportes
├── web/              # Sitio estático actual (css/, js/, js/pages/, data/)
├── shared/           # reglas puras compartidas (JavaScript)
├── tools/            # erc/ · catalogo/ · sedes/ · carga/ (cargadores a Azure SQL)
├── docs/             # SDD, ADR
└── .github/workflows # ci, infra, deploy-app, db-migrate
```

---

## Fases

### Fase T — Ambiente de pruebas (hecha, 2026-11 → 2026-12; mantenimiento continuo)
- **Publicación:** `pages.yml` arma un solo sitio (demo de `main` en `/`, rama de pruebas en `/pruebas/`) en cada push a esas ramas; si la rama de pruebas se borra, publica solo la demo.
- **Backend:** migraciones `0001…0009` (esquema, RLS, Storage, sigla y sedes, «Según cuenta», BDS/GC/OSL, despacho según tipo), funciones `usuarios` y `notificar-correo`, carga inicial (`seed/cargar.mjs`) y SQL del catálogo en cuatro partes (`seed/catalogo/`).
- **Datos:** herramientas de Turso (`ver_tablas`, `generar_actores`, `generar_usuarios`) y `generar_local.mjs` para datos de prueba sin ERC.
- **Pendiente para endurecerla (T-110…T-115):** claves de demostración fuera de `seed.js`, `pg_dump` periódico, adición atómica de mensajes, dominio de correo en Resend, `APP_URL` y pausa del plan gratuito.

### Hecho (prototipo en JavaScript, 2026-11-02 → 2026-11-19; commits locales sin push)
Pantallas y reglas completas; usuarios de ERC, conductores e indicadores; cédula; catálogo de 434 tipos; login por sigla; sedes por organización y por usuario; visibilidad y tablero por sedes; obligatorios terrestres mínimos; flujo de estados endurecido. Verificado a mano en el navegador.

### Fase P — Pendientes del prototipo (corto plazo, independientes de Azure)
P-01…P-08 (ver `tasks.md`): refresco del panel lateral, alerta de respuesta, avisos a compañeros, `correo_copia`, causal, confirmación al cancelar, `info_necesaria`, adjuntos en local.

### Fase 0 — Fundamentos
ADR de D-001…D-014; **prueba de concepto T-002** (Node.js + Azure SQL + Managed Identity); repositorio, Bicep del ambiente dev, identidades, App Settings, pipelines con OIDC; E2E de la línea base sobre el prototipo.

### Fase 1 — Datos
Esquema Azure SQL (`data-model.md`, incluidas sedes, sigla, cédula y cola de correo); semillas; **carga** del catálogo de 434 tipos, 36 empresas / 75 sedes y usuarios de ERC (solo hash); informe de carga y validación post-carga; gate de aprobación del PO antes de pruebas funcionales.

### Fase 2 — Web API (por historia)
Identidad y usuarios (incluido login ERC) → catálogos, organizaciones y sedes → tipos de novedad → novedades y visibilidad por sede → notificaciones y paneles → exportación → adjuntos en Blob → correo (interfaz y cola; activación diferida).

### Fase 3 — Sitio (cliente del API)
`api_cliente.js` reemplaza a `backend.js`; las pantallas conservan comportamiento y accesibilidad; validaciones críticas en el API; batería E2E en verde.

### Fase 4 — Endurecimiento y salida
Seguridad (CSP, cabeceras, intentos de login, rotar/retirar credenciales demo, saneo CSV), rendimiento con 75 usuarios simultáneos, alertas, accesibilidad, ensayo de migración, *cutover*.

---

## Evaluación de riesgos

| Riesgo | Impacto | Prob. | Mitigación |
|--------|---------|-------|-----------|
| T-002 (Node.js + SQL con Managed Identity) falla o se retrasa | Alto | Baja | Se hace primero en la Fase 0; plan B: .NET 8 solo para el API |
| Contraseñas de ERC en texto plano en `usuarios.json` | Alto | Alta | No subir ni mostrar el JSON; cargar solo hash (Argon2id); avisar a Jorge; pasar a validación contra ERC |
| Credenciales de demostración (`LOGIN_FILAS`, admin/admin123) | Alto | Alta | No llegan a producción; cuentas nuevas en la carga |
| La visibilidad por sedes solo existe en el cliente | Alto | Media | Aplicarla en el `WHERE` del API y probarla por perfil (T-057) |
| 16 usuarios de ERC en «SIN ORGANIZACIÓN DEFINIDA» (siglas sin empresa conocida); `FF-BQ` con guion | Bajo | Alta | Reasignarlos con el PO antes del gate de datos (T-018) |
| Parámetros escritos en el código | Medio | Media | Tabla `Configuracion` desde el inicio |
| Dos usuarios responden a la vez y se pisan el mensaje | Medio | Baja | Inserción atómica de mensajes en una transacción |
| Costos de Azure no dimensionados | Medio | Media | Empezar con «prod mínima»; alertas de presupuesto; ADR (D-012) |
| Correos a spam sin SPF/DKIM/DMARC | Medio | Media | Definir quién administra el DNS antes de activar (D-010) |
| La versión de pruebas recibe datos reales sin respaldo ni plan de pago (Supabase gratuito: sin copias automáticas, pausa tras ~1 semana sin uso) | Alto | Media | D-017: solo datos de prueba; `pg_dump` periódico y plan Pro antes de cargar algo real (T-111) |
| El sitio de Pages es público y `seed.js` aún trae claves de demostración y datos de ejemplo | Alto | Media | Quitar `storage_*` de `seed.js` una vez confirmada la migración (T-110); los `*.local.js` están en `.gitignore` |
| Dos personas responden a la vez en pruebas: la última escritura pisa a la anterior (cada novedad se guarda completa) | Medio | Media | Función SQL que agregue el mensaje (T-112); en Azure, inserción atómica |
| La regla de visibilidad existe tres veces (`store.js`, RLS y, luego, el API) y puede divergir | Medio | Media | Módulo compartido (Art. I) y pruebas por perfil (T-007, T-057) |
| Carga concurrente > 50 usuarios (base de 500 activos) | Medio | Baja | Paginación e índices; autoescalado; prueba con 75 |

## Seguimiento de complejidad

| Componente | Estimación | Confianza | Notas |
|-----------|-----------|-----------|-------|
| Infraestructura + CI/CD (Bicep, OIDC, slot) | M | Media | Depende de T-002 y de la región/suscripción |
| Ambiente de pruebas (Pages + Supabase) | S (mantenimiento) | Alta | Ya construido; endurecimiento T-110…T-115 |
| Esquema SQL + cargadores (catálogo, sedes, ERC) | M | Alta | Estructuras y datos de origen ya generados |
| API Identidad/RBAC + ERC | M | Media | Token de ERC en Key Vault |
| API Parametrización (+ sedes) | L | Alta | Reglas ya especificadas y probadas en el prototipo |
| API Novedades + visibilidad por sedes + notificaciones | L | Alta | Reglas compartidas en JavaScript |
| Adaptación del sitio | M | Alta | Mismo código; cambia la capa de acceso |
| Adjuntos (Blob) y correo (ACS) | M | Media | Correo diferido |
| Endurecimiento + rendimiento | M | Media | |
