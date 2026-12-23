<!-- SDD Artifact | Version: 2.8 | Phase: Tasks | Updated: 2026-12-23 -->
<!-- Project: NovedApp | Feature: 001-novedapp -->
<!-- Plan: specs/001-novedapp/plan.md -->
<!-- Change Log:
  v1.0-1.3 - Tareas de migración a Azure (con PHP).
  v2.0 - (no vigente) Tareas sobre Supabase.
  v2.1 - Tareas de migración a Azure con Node.js (sin PHP); incorpora sedes, sigla, cédula, login ERC, catálogo de 434 tipos y cola de correo con ACS.
  v2.2 - T-070 detallada (subida a través del API, validación por contenido, SAS corta); nuevas T-073 (ciclo de vida y retención) y T-074 (antivirus, opcional).
  v2.3 - T-004 y T-006 para una sola Web App (deploy-app); T-090 con la regla de no publicar datos reales en el sitio estático (D-014).
  v2.4 - T-091: prueba de rendimiento con 600 usuarios simultáneos (meta 500).
  v2.5 - T-091: prueba de rendimiento con 75 usuarios simultáneos (corrige la v2.4).
  v2.8 - Línea base de diciembre y ambiente de pruebas (GitHub Pages + Supabase): Fase T (T-100…T-106 hechas, T-110…T-115 pendientes), US-019 y US-020 en la trazabilidad.
  v2.6 - Línea base: herramientas de datos en JavaScript (`tools/index.html`, sin PHP/Python), empresas de ERC, GHT y «sin organización definida», cargos, UI móvil y accesible; T-018 actualizada.
-->

# Desglose de tareas: NovedApp en Azure

Convenciones: **[P]** paralelizable · **[US-xxx]** historia · **[Dep: T-nnn]** dependencia. Rutas relativas a la raíz del repositorio objetivo (`novedapp/`, ver `plan.md`); el Web API y las herramientas son **JavaScript/Node.js**.

---

## Línea base — construido en el prototipo (JavaScript) y verificado en el navegador

| Historia | Estado | Módulos del prototipo |
|----------|--------|----------------------|
| US-001 Acceso | ✅ (validación real: T-021, T-026) | `js/auth.js`, `js/app.js` |
| US-002 Registrar | ✅ obligatorios terrestres = empresa, placa, conductor | `js/pages/nueva_novedad.js`, `store.js` |
| US-003 Gestionar | ✅ transiciones validadas | `js/pages/detalle_novedad.js` |
| US-004 Notificaciones | ✅ (sin compañeros de organización) | `app.js`, `store.js` |
| US-005 Paneles | ✅ por organización y sedes | `js/pages/dashboards.js` |
| US-006 Detalle | ✅ | `detalle_novedad.js` |
| US-007…US-011 Parametrización | ✅ con sigla, sedes, cédula y filtro múltiple de organización | `js/pages/admin_parametrizacion.js` |
| US-012 Exportar | ✅ CSV (saneo: T-065) | `app.js` |
| US-013 Adjuntos | ✅ en pruebas (Supabase Storage) · ❌ en demostración solo el nombre · Azure Blob: T-070 | `backend.js`, `0003_storage_adjuntos.sql` |
| US-014 Identidad ERC y login por sigla | ✅ con JSON local | `tools/js/erc.js`, `site/data/erc.local.js` |
| US-015 Sedes | ✅ | `tools/js/sedes.js`, `store.js` |
| US-016 Catálogo de 434 tipos | ✅ | `tools/js/catalogo.js`, `site/data/catalogo.js` |
| US-017 Conductores y cédula | ✅ | `admin_parametrizacion.js` |
| US-018 Indicadores personales | ✅ | `dashboards.js` |
| Herramientas de datos (v2.6) | ✅ página `tools/index.html` (HTML/CSS/JS, en el navegador): usuarios de ERC, sedes, catálogo y empresas de ERC | `tools/js/*.js` |
| Ubicación de usuarios de ERC (v2.6) | ✅ sigla → sedes → empresas de ERC → GHT / «SIN ORGANIZACIÓN DEFINIDA»; TDC/SEG como GHT; cargo precargado | `store.js` (`empresas_erc_sembrar`, `erc_pendientes_resolver`, `erc_areas_a_ght`, `cargos_sembrar`) |
| US-019 Sede destino y filtro de sedes (v2.8) | ✅ | `nueva_novedad.js`, `dashboards.js`, `store.js` |
| US-020 Ambiente de pruebas (v2.8) | ✅ Pages + Supabase | `.github/workflows/pages.yml`, `supabase/`, `site/js/backend.js`, `backend-map.js`, `supabase-config.js` |
| Catálogo y tipologías (v2.8) | ✅ BDS/OSL como actores, GC eliminada, causales obligatorias, Despacho según el tipo, 428 tipos | `supabase/migrations/0006…0009`, `supabase/seed/catalogo/`, `admin_parametrizacion.js` |
| Permisos «Según cuenta» (v2.8) | ✅ para todos los perfiles salvo administrador | `0005_parametriza_por_cuenta.sql`, `auth.js` |
| Formulario de novedad y login (v2.8) | ✅ Tipo de actor / Actor, EXP ID y Despacho a la derecha, horas 24 h, «Panel de Novedades» | `nueva_novedad.js`, `app.js` |
| Datos de ERC desde Turso (v2.8) | ✅ `ver_tablas`, `generar_actores`, `generar_usuarios` | `tools/turso/*.mjs` |
| Interfaz (v2.6) | ✅ menú móvil, vista horizontal, accesibilidad de diálogos, Tipo de novedad buscable, filtros en cascada | `main.css`, `modal_a11y.js`, `nueva_novedad.js`, `admin_parametrizacion.js` |

---

## Fase P — Pendientes del prototipo (independientes de Azure)
- [ ] P-01 Panel lateral: refrescar KPIs e indicadores tras responder/resolver [P] [US-005]
- [ ] P-02 Alerta «respuesta nueva»: usar autor y estado de lectura [P] [US-004]
- [ ] P-03 Notificar a compañeros de organización (decisión de negocio) [US-004]
- [ ] P-04 Usar `correo_copia` o retirarlo [P]
- [ ] P-05 Causal obligatoria cuando el tipo tiene causales [P] [US-002]
- [ ] P-06 Confirmar al cancelar con formulario lleno [P] [US-002]
- [ ] P-07 Unificar `info_necesaria` cliente/servidor sin vaciar el formulario al repintar errores [US-002]
- [ ] P-08 Adjuntos en modo local: guardar o avisar [P] [US-013]

---

## Fase T — Ambiente de pruebas (GitHub Pages + Supabase) [US-020]

Hechas:
- [x] T-100: Publicación en **GitHub Pages**: demo de `main` en `/` y versión de pruebas en `/pruebas/` con un solo flujo
  - Files: `.github/workflows/pages.yml`
  - Acceptance: un push a `main` o a la rama de pruebas publica ambos; si la rama de pruebas no existe, se publica solo la demo; los `*.local.js` no llegan al sitio
- [x] T-101: Esquema, seguridad y Storage en **Supabase**: migraciones `0001…0003`
  - Files: `NovedAPP/supabase/migrations/`
  - Acceptance: tablas, RLS (`app_perfil`, `app_nivel`, `novedad_visible`), numeración `NOV-AAAAMMDD-NNN` en el servidor y bucket privado `adjuntos`
- [x] T-102: Migraciones de diciembre `0004…0009` (sigla y sedes, «Según cuenta», BDS/GC/OSL, Despacho según tipo), aditivas y repetibles
- [x] T-103: **Edge Functions** `usuarios` (alta/edición/renombre/clave con jerarquía en el servidor) y `notificar-correo` (Resend, interruptor `correo.habilitado`)
- [x] T-104: **Carga inicial**: `seed/cargar.mjs` (con `--simular`), `generar_local.mjs` (datos inventados sin ERC) y `seed/catalogo/catalogo_N_de_4.sql` (428 tipos, `on conflict do nothing`)
- [x] T-105: Cliente en el sitio: `backend.js` (caché en memoria, cola ordenada de escritura por fila, recarga si el servidor rechaza) y `backend-map.js`; sin `url` en `supabase-config.js` vuelve a la demostración
- [x] T-106: **Herramientas de Turso** (`tools/turso/`): `ver_tablas`, `generar_actores`, `generar_usuarios` (D-016)

Pendientes para endurecerla antes de abrirla a más gente:
- [ ] T-110: Quitar `storage_*` (claves de demostración y datos de ejemplo) de `site/data/seed.js` cuando la migración esté confirmada; conservar `taxonomia`, `actores_por_operacion`, `catalogo_novedades` y `tipologias_taxonomia`; guardar copia fuera de `site/` [P]
- [ ] T-111: Copias de seguridad: `pg_dump` periódico y decisión sobre Supabase Pro antes de cargar datos reales (el gratuito se pausa y no respalda) [P]
- [ ] T-112: Mover «agregar mensaje» a una función SQL que haga el `append` (evita que la última escritura pise a la anterior) [US-003]
- [ ] T-113: Verificar un dominio en Resend (SPF/DKIM; mismo asunto que D-010) y fijar `correo.remitente`, `correo.habilitado` y `APP_URL` [Dep: D-010]
- [ ] T-114: Confirmar con Jorge Murcia que la base Turso de `tools/turso/` es la del token de D-005 y qué permisos tiene el token (D-016) [P]
- [ ] T-115: Pruebas E2E sobre `/pruebas/` por perfil (reportante, gestor con 2 de 5 sedes, torre, administrador); sirven de línea base para T-007 y T-087 [Dep: T-007]

## Fase 0: Fundamentos y línea base

- [ ] T-001: ADR de D-001 (Node.js sin PHP), D-002, D-003, D-004 (Azure), D-005…D-014 [P]
  - Files: `docs/adr/0001…0012`
  - Acceptance: ADR aprobados; contraseñas, adjuntos y correo no bloquean (son parámetros, T-024)
- [ ] T-002: **Prueba de concepto Node.js → Azure SQL con Managed Identity** [P]
  - Files: `tools/poc-sql/`
  - Acceptance: una Web App Node.js en Azure ejecuta `SELECT` e `INSERT` parametrizados con `mssql` sin contraseña; si falla, plan B (.NET 8 para el API)
- [ ] T-003: Crear el monorepo (`infra/ db/ api/ web/ shared/ tools/ docs/`) y mover el sitio actual a `web/` [P]
  - Acceptance: el sitio abre igual que hoy; `docs/sdd/` incluido; `.gitignore` con `storage/*.json`, `erc.local.js`, `tools/erc/usuarios*.json`
- [ ] T-004: Bicep: **una** Web App (Node.js, sitio + API) con slot staging, Azure SQL, Key Vault, Blob, Application Insights [Dep: T-003]
  - Files: `infra/main.bicep`, `infra/modules/*`, `infra/parameters.dev.json`
  - Acceptance: `az deployment` crea dev completo y repetible
- [ ] T-005: Managed Identity, App Settings y referencias a Key Vault [Dep: T-004]
  - Acceptance: ningún secreto en el repositorio (Art. IV)
- [ ] T-006: GitHub Actions con OIDC: `ci`, `infra`, `deploy-app` (compila `web/` y `api/`, copia el sitio a la carpeta pública del API), `db-migrate` [Dep: T-003]
  - Acceptance: un push ejecuta pruebas y despliega a staging; prod con aprobación manual
- [ ] T-007: Pruebas E2E que congelan el comportamiento del prototipo [P] [Story: US-001, 002, 003, 005, 009, 010, 015]
  - Acceptance: login por permiso y por sigla, registrar con regla Terrestre/OTT, responder→replicar→resolver, usuario con 2 de 5 sedes ve solo esas
- [ ] T-008: Inventario de datos del prototipo y de ERC [P]
  - Acceptance: conteos documentados (434 tipos de V6.19 en el prototipo; 428 en la versión de pruebas con los ajustes de BDS, GC y OSL; 36 empresas, 75 sedes, 469 usuarios ERC, organizaciones)

## Fase 1: Datos (Azure SQL)

- [ ] T-010: Migraciones: catálogos, identidad (con Sigla, Cedula, Origen), organizaciones y **sedes** (`Sede`, `Usuario_Sede`) [Dep: T-004]
- [ ] T-011: Migraciones de tipos de novedad (tabla principal + relaciones, `AdjuntarTexto`, `Origen`) [Dep: T-010]
- [ ] T-012: Migraciones de novedades (con `SedeCodigo`), hilo, destinatarios, notificaciones, auditoría, **`CorreoPendiente`** y `Configuracion` [Dep: T-011]
  - Acceptance: aplican limpias y coinciden con `data-model.md`; índices creados
- [ ] T-013: Semillas de catálogos (tipos de actor, operación, tipologías) [P] [Dep: T-010]
- [ ] T-014: **Cargador del catálogo y las sedes** (`catalogo.js` → 434 tipos; `sedes.js` → 36 empresas / 75 sedes) en Node.js [Dep: T-012, T-013]
  - Files: `tools/carga/catalogo.mjs`, `tools/carga/sedes.mjs`
  - Acceptance: conteos exactos; códigos y siglas únicos; reejecutable sin duplicar
- [ ] T-015: **Cargador de usuarios de ERC** (JSON local, **no versionado**) con hash Argon2id; cuentas propias con claves nuevas [Dep: T-012]
  - Files: `tools/carga/usuarios.mjs`
  - Acceptance: ninguna contraseña en texto plano en BD, logs ni repositorio; no se cargan `admin/admin123` ni cuentas de demostración
- [ ] T-016: Validación post-carga (conteos, huérfanos) [Dep: T-014, T-015]
- [ ] T-017: *(Opcional)* Importador de la plantilla de carga masiva v1.1 (sección C de `data-model.md`) [Dep: T-012]
- [ ] T-018: **Gate de datos:** reasignar a su empresa real los usuarios que quedaron en «SIN ORGANIZACIÓN DEFINIDA» (16 en el prototipo: TZ, COO, GRSAC, PRUEBA, GRTSS, TEC, ADC) y resolver la sigla `FF-BQ`; llevar a Azure SQL el resultado de las migraciones del prototipo (sedes, empresas de ERC, TDC/SEG→GHT); aprobar el informe de carga **antes de las pruebas funcionales** [Dep: T-016]
- [ ] T-019: Decidir si el catálogo de Causas será editable en pantalla [P]

## Fase 2: Web API (Node.js)

### Identidad y usuarios [US-001, US-010, US-014]
- [ ] T-020: Esqueleto del API: dominios, `application/problem+json`, `/health`, `/health/ready`, Application Insights [Dep: T-005, T-012]
- [ ] T-021: Autenticación de **cuentas propias** (Argon2id, límite de intentos) y revalidación de permisos/estado en cada petición [Dep: T-020, T-015]
  - Acceptance: usuario inactivado pierde acceso en la siguiente llamada (SC-006)
- [ ] T-022: RBAC (administrador, torre con `PuedeParametrizar`, gestor, reportante) y capacidades editables (FR-052) [Dep: T-021]
- [ ] T-023: Endpoints de usuarios con las reglas de US-010, incluidos **cédula y sedes con acceso** [Dep: T-022]
- [ ] T-024: **Módulo de configuración** (`Configuracion`, `GET /configuracion/politicas`) [Dep: T-020]
- [ ] T-025: **Organizaciones y sedes**: CRUD, sigla única, códigos de sede únicos, renombrado en cascada a usuarios y novedades, filtro por tipo de actor y organización [P] [Dep: T-022] [US-011, US-015]
- [ ] T-026: **Login con usuarios de ERC**: el API valida contra ERC con el token de solo lectura (Key Vault), filtra por sigla, error genérico, cuentas sin sigla sin filtro [Dep: T-021, T-015] [US-014]
  - Acceptance: el token no sale del servidor; usuario inexistente y clave mala responden igual

### Catálogos y tipos de novedad [US-007, 008, 009, 016]
- [ ] T-030: Tipos de operación [P] [Dep: T-022] · [ ] T-031: Tipologías [P] [Dep: T-022]
- [ ] T-040: Tipos de novedad con operaciones, tipología, actores, causales, campos, información necesaria y `AdjuntarTexto` [Dep: T-030, T-031]
- [ ] T-041: Consulta `paraRegistrar` (filtra por tipología/operación y actor; admin y torre ven todos) [Dep: T-040]

### Novedades [US-002, 003, 006]
- [ ] T-050: Registrar novedad (transacción única) con **sede obligatoria** si la organización tiene sedes; numeración `NOV-AAAAMMDD-NNN` sin colisiones [Dep: T-041, T-025]
- [ ] T-051: Regla **Terrestre/OTT** en el servidor: obligatorios solo empresa (OTT), placa y conductor; solo cuenta el usuario etiquetado [Dep: T-050]
- [ ] T-052: Información necesaria y campos personalizados [Dep: T-050]
- [ ] T-053: Destinatarios: principal obligatorio si el tipo exige respuesta, etiquetados y correos externos [Dep: T-050]
- [ ] T-054: Hilo: responder, replicar y resolver con transiciones validadas (no responder resueltas) [Dep: T-050]
- [ ] T-055: Guardar la tipología de la novedad [Dep: T-050]
- [ ] T-056: Detalle con permisos de acceso [Dep: T-054]
- [ ] T-057: **Visibilidad por organización y sedes en el `WHERE`** (misma regla que `novedad_visible_para`) para listado, detalle, exportación y panel lateral [Dep: T-056] [FR-053]
  - Acceptance: prueba por perfil; usuario con 2 de 5 sedes ve solo esas; lo que reportó o donde lo etiquetaron lo ve siempre; respuesta idéntica a «no existe»

### Notificaciones, paneles y exportación [US-004, 005, 012, 018]
- [ ] T-060: Notificaciones (registrar/responder/replicar/resolver; quien reporta no se avisa a sí mismo; admin/torre según el tipo) [Dep: T-054]
- [ ] T-061: Listado por perfil con estados (`activas` por defecto), filtros, orden, paginación, contadores e **indicadores personales en hora de Bogotá** [Dep: T-057]
  - Acceptance: p95 < 500 ms con 10 000 novedades; los KPIs reflejan las sedes habilitadas
- [ ] T-065: Exportación con los filtros del listado, limitada a lo visible, con saneo de fórmulas CSV [Dep: T-061]

### Adjuntos y correo [US-013]
- [ ] T-070: Adjuntos en **Azure Blob** a través del Web API: `POST /novedades/{id}/adjuntos` (multipart) con permiso por novedad, validación de tipo por contenido y de tamaño/cantidad con `Configuracion`, blob con nombre GUID vía Managed Identity y fila en `Novedad_Adjunto`; descarga `GET /adjuntos/{id}` con URL SAS de vida corta (`adjuntos.sas_vida_segundos`) [Dep: T-050, T-024]
  - Acceptance: un archivo renombrado a `.pdf` se rechaza (415); sin permiso sobre la novedad no hay enlace (403); el enlace caduca; el contenedor no es público; los límites son iguales en cliente y servidor
- [ ] T-073: Ciclo de vida de adjuntos: regla de Storage para borrar huérfanos y aplicar `adjuntos.retencion_dias` [Dep: T-070]
- [ ] T-074: *(Opcional)* Antivirus con Defender for Storage o equivalente; validar costo antes de activar [Dep: T-070]
- [ ] T-071: *(Diferida)* Correo con **Azure Communication Services**: implementación ACS de `NotificadorCorreo`, cola `CorreoPendiente`, WebJob con reintentos y registros DNS (SPF, DKIM, DMARC) [Dep: T-072, D-010]
- [ ] T-072: Interfaz `NotificadorCorreo` con implementación nula y `correo.habilitado = false` [Dep: T-024]

### Auditoría
- [ ] T-075: Auditoría de usuarios, permisos, organizaciones, sedes, catálogos y estados (FR-048) [Dep: T-023, T-025, T-040]

## Fase 3: Sitio (cliente del API)

- [ ] T-080: `api_cliente.js` y sesión con token firmado (reemplaza `backend.js`); el sitio no tiene acceso a SQL ni datos reales embebidos (`seed.js`, `erc.local.js` no se publican; catálogos, sedes y usuarios vienen del API) [Dep: T-021]
- [ ] T-081: Login (filtro por sigla), cabecera y menú; Parametrización [Dep: T-080]
- [ ] T-082: Tipos de operación, tipologías, Fincas y Organizaciones (sigla, sedes, filtro múltiple) [P] [Dep: T-081, T-030, T-031, T-025]
- [ ] T-083: Usuarios (cédula, sedes con acceso, conductores) [P] [Dep: T-081, T-023]
- [ ] T-084: Tipos de novedad (asistente de 4 pasos) [Dep: T-081, T-040]
- [ ] T-085: Nueva novedad (sede, destinatarios, datos terrestres, errores en línea, un solo envío) [Dep: T-081, T-053, T-051]
- [ ] T-086: Paneles, detalle, notificaciones, indicadores y exportación [Dep: T-081, T-061, T-054, T-060, T-065]
- [ ] T-087: Batería E2E de T-007 contra la nueva arquitectura [Dep: T-082…T-086]
  - Acceptance: 100 % de la línea base en verde

## Fase 4: Endurecimiento y salida

- [ ] T-090: Seguridad: CSP, HSTS, cookies seguras, límite de intentos de login, retiro de credenciales de demostración, `npm audit` [P]
- [ ] T-091: Prueba de rendimiento con 75 usuarios simultáneos (cerca de 50 + margen; base de 500 usuarios activos; p95 dashboards < 2 s) para dimensionar instancias y nivel de Azure SQL [P] [Dep: T-087]
- [ ] T-092: Alertas en Application Insights y de presupuesto [P] [Dep: T-087]
- [ ] T-093: Accesibilidad AA y móvil 375 px [P] [Dep: T-087]
- [ ] T-094: Ensayo de migración completa en preproducción con plan de reversión [Dep: T-016, T-087]
- [ ] T-095: *Cutover* a producción (swap de slot, verificación de humo) [Dep: T-094, T-090, T-091]
- [ ] T-096: Documentación final: README, OpenAPI, ADR y actualización del SDD [P]

---

## Trazabilidad

| Historia | Tareas |
|----------|--------|
| US-019 | T-061, T-085, T-086 (hecho en prototipo y pruebas) |
| US-020 | T-100…T-106 (hechas), T-110…T-115 |
| US-001, US-014 | T-020, T-021, T-022, T-026, T-081 |
| US-002 | T-041, T-050…T-055, T-085, P-05…P-07 |
| US-003 | T-054, T-056 |
| US-004 | T-060, T-086, P-02, P-03 |
| US-005, US-018 | T-061, T-086, P-01 |
| US-007, US-008, US-011 | T-030, T-031, T-025, T-082 |
| US-009, US-016 | T-014, T-040, T-084 |
| US-010, US-017 | T-023, T-083 |
| US-012 | T-065 |
| US-013 | T-070, T-071, P-08 |
| US-015 | T-010, T-025, T-057 |
| Transversal | T-001…T-019, T-100…T-115, T-024, T-072, T-075, T-090…T-096 |
