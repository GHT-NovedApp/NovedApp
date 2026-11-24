<!-- SDD Artifact | Version: 2.1 | Phase: Plan | Updated: 2026-11-24 -->
<!-- Project: NovedApp | Feature: 001-novedapp -->
<!-- Fuente: NovedApp_Infraestructura_Azure.docx (2026-11-23), adaptado a JavaScript/Node.js (sin PHP) -->

# Infraestructura en Azure con código en GitHub

> **Nota sobre los costos.** Solo el precio del correo (Azure Communication Services) se confirmó en la documentación de Microsoft. Los demás son precios de lista de referencia (región EE. UU., Linux) y deben validarse en la calculadora de Azure antes de aprobar presupuesto.

## 1. Resumen
Lleva NovedApp a Azure con el código en GitHub y sigue las decisiones del PO: dos aplicaciones separadas (**Web Site** y **Web API**) en Azure App Service, base en **Azure SQL**, cuentas propias con hash fuerte, adjuntos en **Blob Storage** y correo diferido detrás de una interfaz. **El código es JavaScript**: el Web Site es el sitio estático actual y el Web API es **Node.js**. El prototipo guarda datos en el navegador (y, en una prueba, en Supabase); todo el almacenamiento definitivo pasa a Azure SQL.

## 2. Arquitectura

```
GitHub (código + Actions)
   |  OIDC (sin secretos)
   v
Azure - un Resource Group por ambiente (dev / test / prod)
   +- App Service Web Site (Node.js, Linux; sirve el sitio estático) --HTTPS--> App Service Web API (Node.js, Linux)
   |      (sin acceso a SQL)                                                        |  Managed Identity
   |                       +--------------+-----------------+----------------+-----+
   |                  Azure SQL DB    Key Vault    Blob Storage     Communication Services
   |                  (datos, cuentas) (secretos,   (adjuntos)       (correo, diferido)
   |                                    token ERC)
   +- Application Insights + Log Analytics (logs, métricas, alertas)
```

## 3. Por qué esta arquitectura
**Web API separado del Web Site (definición del PO).** Seguridad: solo el API tiene credenciales para llegar a los datos. Reglas en un solo lugar: permisos, visibilidad por sedes, regla Terrestre/OTT, validaciones, notificaciones y exportación. Escala independiente. *Contrapartida:* dos despliegues y una llamada de red extra; una sola App Service con acceso directo a SQL sería más simple y barata, pero contradice la constitución y requeriría un ADR.
**Storage Account (Blob).** Aloja los adjuntos (no en SQL por costo y lentitud, ni en el disco del App Service). Contenedor privado; el API entrega URL SAS temporales. Si el PO pospone los adjuntos, el recurso se crea después.

## 4. Recursos por ambiente

| Recurso | Dev / Test | Producción |
|---------|-----------|-----------|
| App Service Plan (Linux) | 1 plan compartido, B1/S1 | Plan propio por app, Premium v3 (P1v3 de partida) |
| Web App — Web Site | Node.js LTS | Node.js LTS + slot staging |
| Web App — Web API | Node.js LTS | Node.js LTS + slot staging |
| Azure SQL Database | Base única, General Purpose serverless (pausa automática) | General Purpose provisionado 2–4 vCores; respaldo 7–35 días |
| Key Vault | Estándar | Estándar, soft-delete y purge protection |
| Storage Account (Blob) | LRS, contenedor privado | ZRS/GRS, contenedor privado, Managed Identity y URL SAS corta |
| Application Insights + Log Analytics | Sí | Sí, con alertas |
| Azure Communication Services (Email) | Opcional, deshabilitado | Con dominio propio, cuando el PO lo active |

La versión exacta de Node.js se confirma con `az webapp list-runtimes --os linux`. Los tamaños se ajustan tras la prueba de carga con 75 usuarios.

## 5. Seguridad y red
- **Identidad:** cada App Service usa Managed Identity; el API accede a SQL, Key Vault, Blob y correo sin contraseñas; el Web Site no toca SQL.
- **SQL:** usuario contenido para la identidad del API (Entra ID); firewall cerrado salvo IPs de administración; TDE activo.
- **Red en producción:** VNet con integración regional y Private Endpoints para SQL, Key Vault y Blob; el API acepta solo llamadas del Web Site.
- **TLS:** solo HTTPS, TLS 1.2 mínimo, certificado administrado y dominio propio.
- **Secretos:** en Key Vault (incluido el token de solo lectura de ERC), referenciados desde App Settings.
- **Contraseñas:** las de ERC llegan en texto plano en el JSON de origen; al migrar quedan solo como hash (Argon2id) y no llegan a producción cuentas como `admin/admin123`.

## 6. GitHub y CI/CD
- Monorepo: `web/` (sitio), `api/` (Node.js), `infra/` (Bicep), `db/` (migraciones), `tools/` (erc, catálogo, sedes, carga) y `docs/sdd/`. `main` protegida con PR y revisión; ramas `feature/*`; ambientes `dev`, `test`, `prod` (prod con aprobación manual); federación OIDC.
- Workflows: `ci.yml` (lint, pruebas, Bicep what-if), `infra.yml`, `deploy-api.yml` y `deploy-web.yml` (publican al slot staging, pruebas de humo `/health` y `/health/ready`, swap), `db-migrate.yml` (migraciones SQL antes del API).
- Limpieza antes de subir: quitar `.claude/skills/impeccable/` y los zip del SDD del repositorio; ignorar `storage/*.json`, `erc.local.js` y `tools/erc/usuarios*.json`; conservar `docs/sdd/`.

## 7. Acceso de Node.js a Azure SQL (punto técnico a validar)
Node.js se conecta con el paquete `mssql` (driver `tedious`), que soporta autenticación **Microsoft Entra con Managed Identity** (`azure-active-directory-default` / `azure-active-directory-msi-app-service`) sin driver nativo ni ODBC, por lo que **no hay que instalar nada extra en App Service Linux**. La prueba de concepto **T-002** valida esto primero: una Web App mínima que abra la conexión con la identidad administrada y ejecute `SELECT` e `INSERT` parametrizados. *(La compatibilidad exacta de versiones está POR VERIFICAR.)*

## 8. Datos y estado
- El catálogo de 434 tipos, las 36 empresas con 75 sedes y los usuarios de ERC se cargan a Azure SQL con los cargadores de `tools/` (`data-model.md`, mapeo de migración). Los datos de prueba del prototipo no pasan a producción salvo decisión del PO.
- Sesión del usuario: token firmado emitido por el Web API (sin estado en disco), por lo que el sitio escala a varias instancias.
- Contraseñas, límites de adjuntos y correo son parámetros (tabla `Configuracion`, T-024), no valores fijos en el código.

## 9. Envío de correos (diferido, CL-003)
- **Alcance:** «Enviar copia por correo» al registrar una novedad; aviso a los correos externos de «Dirigido a»; posibles avisos futuros (cambio de estado, recuperación de contraseña).
- **Diseño:** interfaz `NotificadorCorreo` en el API (hoy implementación nula, parámetro `correo.habilitado = false`); cola en la tabla `CorreoPendiente` y un **WebJob** del App Service del API que la despacha con reintentos (si el proveedor falla, el usuario no ve error); cada envío queda con estado (pendiente, enviado, fallido) y causa.
- **Proveedor:** **Azure Communication Services Email** (Managed Identity, dominio propio con SPF, DKIM y DMARC, pago por mensaje). Alternativas: SendGrid o Microsoft Graph.
- **Recursos nuevos:** ACS Email + dominio, tabla `CorreoPendiente`, WebJob, permiso de la Managed Identity sobre ACS.
- **Pendientes antes de activarlo:** proveedor y dominio remitente; quién configura el DNS (sin él los correos caen en spam); plantillas e idioma; si los correos externos pueden recibir datos de la novedad; límites de envío y reintentos.

## 10. Costo mensual estimado (USD, región EE. UU., Linux, lista, sin reservas)
Supuestos: 100 líneas/día en la base (≈ 36 500 filas/año, < 100 MB/año; el volumen casi no afecta el costo, lo definen la disponibilidad y los más de 50 usuarios simultáneos); correo: 100 novedades/día × 3 destinatarios = 9 000 correos/mes.

| Componente | Dev / Test | Prod mínima | Prod según SDD |
|-----------|-----------|-------------|----------------|
| App Service (Web Site + API) | 1 plan B1: ~13 | 1 plan P0v3 compartido: ~55–65 | 2 planes P1v3: ~250 |
| Azure SQL | Serverless o S0: ~5–15 | S1 o serverless: ~30–40 | General Purpose 2 vCore: ~370 |
| Blob Storage (adjuntos) | ~1 | ~1–2 | ~2–5 |
| Key Vault | ~0–1 | ~1 | ~1 |
| Application Insights / Logs | 0 (5 GB gratis) | ~0–5 | ~5–10 |
| Correo ACS (activado) | ~0–1 | ~2–3 | ~2–3 |
| Private Endpoints (3) + VNet | — | — | ~22 + tráfico |
| **Total aproximado** | **~20–35** | **~90–115** | **~650–700** |

Correo: USD 0,00025 por mensaje y USD 0,00012 por MB (confirmado en Microsoft Learn): 9 000 × 0,00025 = USD 2,25/mes.
**Recomendación:** para arrancar basta «Prod mínima» (~USD 90–115/mes para 50 usuarios). «Según SDD» está sobredimensionada para este volumen; elegir la mínima requiere un ADR porque la constitución habla de Premium v3 con planes separados. Para bajar más: reservas de 1 o 3 años y SQL serverless con pausa en dev/test.

## 11. Operación
Application Insights en ambas apps con alertas (disponibilidad < 99 %, 5xx > 2 % en 5 min, p95 > 1 s); autoescalado del API por CPU con mínimo de 2 instancias en producción; alertas de presupuesto; respaldo PITR (geo-replicación opcional en una segunda fase).

## 12. Orden de aprovisionamiento
1. Repositorio en GitHub, protecciones y OIDC. 2. Bicep del ambiente dev (Resource Group, plan, apps, SQL, Key Vault, Blob, Application Insights). 3. Prueba de concepto T-002 (Node.js + SQL + Managed Identity). 4. Esquema SQL (`data-model.md`) y carga de datos. 5. Desplegar el API y luego el Web Site; probar `/health`. 6. Repetir en test y prod (VNet y Private Endpoints en prod). 7. Activar el correo (T-071) cuando el PO lo apruebe.

## 13. Decisiones pendientes

| Decisión | Respuesta / responsable |
|----------|------------------------|
| Región de Azure (para Colombia: Brazil South o East US 2) | |
| Suscripción y tenant disponibles | |
| Dominio propio y certificado | |
| Red privada obligatoria en producción o en segunda fase | |
| Prod mínima o prod según SDD (ADR si es la mínima) | |
| Fecha de activación del correo y proveedor | |
| Quién configura el DNS (SPF, DKIM, DMARC) | |
