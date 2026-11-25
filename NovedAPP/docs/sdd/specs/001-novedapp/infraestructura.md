<!-- SDD Artifact | Version: 2.6 | Phase: Plan | Updated: 2026-11-25 -->
<!-- Project: NovedApp | Feature: 001-novedapp -->
<!-- v2.2: sección 3b (adjuntos) · v2.3: opción A, una sola App Service (D-014) · v2.4: costos para 500 usuarios (corregido) · v2.5: 500 usuarios activos, ~50 simultáneos -->
<!-- Fuente: NovedApp_Infraestructura_Azure.docx (2026-11-23), adaptado a JavaScript/Node.js (sin PHP) -->

# Infraestructura en Azure con código en GitHub

> **Nota sobre los costos.** Solo el precio del correo (Azure Communication Services) se confirmó en la documentación de Microsoft. Los demás son precios de lista de referencia (región EE. UU., Linux) y deben validarse en la calculadora de Azure antes de aprobar presupuesto.

## 1. Resumen
Lleva NovedApp a Azure con el código en GitHub y sigue las decisiones del PO: **una sola aplicación** en Azure App Service (Node.js) que sirve el **Web API** (`/api/v1`) y el sitio estático (decisión D-014, «opción A»), base en **Azure SQL**, cuentas propias con hash fuerte, adjuntos en **Blob Storage** y correo diferido detrás de una interfaz. **El código es JavaScript**: el sitio estático actual (`web/`) lo sirve la misma aplicación que ejecuta el Web API en **Node.js** (`api/`). El prototipo guarda datos en el navegador (y, en una prueba, en Supabase); todo el almacenamiento definitivo pasa a Azure SQL.

## 2. Arquitectura

```
GitHub (código + Actions)
   |  OIDC (sin secretos)
   v
Azure - un Resource Group por ambiente (dev / test / prod)
   +- App Service NovedApp (Node.js, Linux)        <- una sola aplicación
   |     /        sitio estático (web/)
   |     /api/v1  Web API (api/)                  Managed Identity
   |                       +--------------+-----------------+----------------+
   |                  Azure SQL DB    Key Vault    Blob Storage     Communication Services
   |                  (datos, cuentas) (secretos,   (adjuntos)       (correo, diferido)
   |                                    token ERC)
   +- Application Insights + Log Analytics (logs, métricas, alertas)
```

## 3. Por qué esta arquitectura
**Una sola aplicación (decisión D-014, opción A).** El Web API y el sitio estático se despliegan juntos en un App Service: un plan, un despliegue y un solo origen (sin CORS). La separación se mantiene **en el código** (`api/` y `web/`, `shared/`), de modo que se pueden separar en dos aplicaciones más adelante sin reescribir. Seguridad: solo el código del servidor (`api/`) tiene credenciales para llegar a los datos; el sitio son archivos estáticos sin secretos. Reglas en un solo lugar: permisos, visibilidad por sedes, regla Terrestre/OTT, validaciones, notificaciones y exportación. *Contrapartida:* el sitio y el API escalan y se despliegan juntos; para ~50 usuarios no es una limitación. *Reemplaza* la definición anterior de dos aplicaciones (requiere ADR del PO).
**Storage Account (Blob).** Aloja los adjuntos (no en SQL por costo y lentitud, ni en el disco del App Service). Contenedor privado; el API entrega URL SAS temporales. Si el PO pospone los adjuntos, el recurso se crea después.

## 3b. Adjuntos (diseño)
Los archivos viven en **Azure Blob Storage** (contenedor privado); en SQL solo se guarda el registro de cada adjunto (`Novedad_Adjunto`, ver `data-model.md`).
1. **Subida a través del Web API (primera versión).** El navegador envía el archivo al API (`POST /novedades/{id}/adjuntos`, multipart). El API verifica que el usuario puede ver la novedad, valida el **tipo por el contenido real** (firma del archivo, no solo la extensión) y el tamaño contra `Configuracion` (referencia: JPG, PNG, PDF, XLSX y DOCX; 10 MB por archivo; 5 por mensaje), lo guarda en Blob con la Managed Identity bajo un nombre GUID (nunca el original) y registra la fila. Con unos 50 usuarios y archivos de 10 MB no hay problema de carga.
2. **Descarga con URL SAS de vida corta.** El API comprueba el permiso y devuelve una URL SAS (referencia: 120 segundos) firmada con la identidad administrada. El navegador descarga directo desde Blob; el contenedor nunca es público.
3. **Límites como parámetros** (`adjuntos.tipos_permitidos`, `adjuntos.tamano_max_mb`, `adjuntos.max_por_mensaje`, `adjuntos.retencion_dias`, `adjuntos.sas_vida_segundos`), iguales en cliente y servidor.
4. **Ciclo de vida.** Regla de ciclo de vida en el Storage Account para borrar huérfanos (blobs sin fila en SQL) y aplicar la retención que defina el PO.
5. **Antivirus (opcional).** Microsoft Defender for Storage puede analizar los archivos subidos; su costo **no está verificado** y debe validarse antes de decidir. Sin él, la validación por contenido y los límites reducen el riesgo.
6. **Evolución posible.** Con archivos grandes o mucho volumen, pasar a subida directa del navegador a Blob con una SAS de solo escritura emitida por el API, que confirma después. Es más rápido pero más complejo.
*Pendientes del PO:* tipos y tamaños definitivos, meses de retención y quién puede descargar (hoy: quienes pueden ver la novedad).

## 4. Recursos por ambiente

| Recurso | Dev / Test | Producción |
|---------|-----------|-----------|
| App Service Plan (Linux) | 1 plan, B1/S1 | 1 plan, Premium v3 (P0v3 o P1v3 de partida) |
| Web App NovedApp (sitio + Web API) | Node.js LTS | Node.js LTS + slot staging |
| Azure SQL Database | Base única, General Purpose serverless (pausa automática) | General Purpose provisionado 2–4 vCores; respaldo 7–35 días |
| Key Vault | Estándar | Estándar, soft-delete y purge protection |
| Storage Account (Blob) | LRS, contenedor privado | ZRS/GRS, contenedor privado, Managed Identity y URL SAS corta |
| Application Insights + Log Analytics | Sí | Sí, con alertas |
| Azure Communication Services (Email) | Opcional, deshabilitado | Con dominio propio, cuando el PO lo active |

La versión exacta de Node.js se confirma con `az webapp list-runtimes --os linux`. Los tamaños se ajustan tras la prueba de carga con 75 usuarios simultáneos (cerca de 50 + margen).

## 5. Seguridad y red
- **Identidad:** la App Service usa Managed Identity; el código del API accede a SQL, Key Vault, Blob y correo sin contraseñas. El navegador nunca recibe credenciales.
- **SQL:** usuario contenido para la identidad del API (Entra ID); firewall cerrado salvo IPs de administración; TDE activo.
- **Red en producción:** VNet con integración regional y Private Endpoints para SQL, Key Vault y Blob; la aplicación es pública solo por HTTPS (sin otra aplicación detrás); un WAF o Front Door es opcional y su costo no está verificado.
- **Contenido estático público:** los archivos de `web/` los puede leer cualquiera; no deben incluir datos reales ni de ERC (`erc.local.js`, `seed.js`): los catálogos, sedes y usuarios se sirven desde el API según el permiso.
- **TLS:** solo HTTPS, TLS 1.2 mínimo, certificado administrado y dominio propio.
- **Secretos:** en Key Vault (incluido el token de solo lectura de ERC), referenciados desde App Settings.
- **Contraseñas:** las de ERC llegan en texto plano en el JSON de origen; al migrar quedan solo como hash (Argon2id) y no llegan a producción cuentas como `admin/admin123`.

## 6. GitHub y CI/CD
- Monorepo: `web/` (sitio), `api/` (Node.js), `infra/` (Bicep), `db/` (migraciones), `tools/` (erc, catálogo, sedes, carga) y `docs/sdd/`. `main` protegida con PR y revisión; ramas `feature/*`; ambientes `dev`, `test`, `prod` (prod con aprobación manual); federación OIDC.
- Workflows: `ci.yml` (lint, pruebas, Bicep what-if), `infra.yml`, `deploy-app.yml` (construye `web/` y `api/`, copia el sitio a la carpeta pública del API, publica al slot staging, pruebas de humo `/health` y `/health/ready`, swap), `db-migrate.yml` (migraciones SQL antes del API).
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
> **Valores sin verificar.** Los precios de lista de App Service, Azure SQL, Log Analytics y Storage no se pudieron confirmar en las páginas oficiales; solo el del correo está confirmado (Microsoft Learn). Valídalos en la calculadora de Azure y con la prueba de carga antes de aprobar presupuesto.

**Supuestos:**
- **500 usuarios activos** (registrados y que usan el sistema), de los cuales **cerca de 50 simultáneos** en el pico. Los 500 usuarios casi no cambian el costo: son pocas filas de cuentas y notificaciones, y lo que dimensiona el cómputo y la base es la concurrencia.
- Escrituras: 100 líneas/día en la base (≈ 36 500 filas/año, < 100 MB/año). Las notificaciones por usuario añaden filas, pero siguen siendo un volumen pequeño.
- Adjuntos: volumen bajo; se cuenta en GB al mes.
- Correo: 100 novedades/día × 3 destinatarios = 9 000 correos/mes.
- La capacidad se **confirma con la prueba de carga** (75 usuarios simultáneos); lo de abajo es el punto de partida.

| Componente | Dev / Test | Prod mínima | Prod según SDD |
|-----------|-----------|-------------|----------------|
| App Service (una app: sitio + API) | 1 plan B1: ~13 | 1 plan P0v3: ~55–65 | 1 plan P1v3: ~125 |
| Azure SQL | Serverless o S0: ~5–15 | S1 o serverless: ~30–40 | General Purpose 2 vCore: ~370 |
| Blob Storage (adjuntos) | ~1 | ~1–5 | ~2–5 |
| Key Vault | ~0–1 | ~1 | ~1 |
| Application Insights / Logs | 0 (5 GB gratis) | ~0–10 | ~5–10 |
| Correo ACS (activado) | ~0–1 | ~2–3 | ~2–3 |
| Private Endpoints (3) + VNet | — | — | ~22 + tráfico |
| **Total aproximado** | **~20–35** | **~90–120** | **~530–560** |

Correo: USD 0,00025 por mensaje y USD 0,00012 por MB (confirmado en Microsoft Learn): 9 000 × 0,00025 = USD 2,25/mes.
**Recomendación:** para arrancar basta «Prod mínima» (~USD 90–120/mes): 500 usuarios activos con ~50 simultáneos caben en un plan P0v3 con una instancia, aunque sin alta disponibilidad (una sola instancia). Si el PO exige continuidad, usar P1v3 con 2 instancias (~USD 250). «Según SDD» (P1v3, SQL de 2 vCores y red privada) es holgada; elegir la mínima requiere un ADR. Para bajar más: reservas de 1 o 3 años y SQL serverless con pausa en dev/test. *(Un uso de 500 usuarios simultáneos, no el previsto, costaría unos USD 420–450 la mínima y unos USD 1 150–1 200 la «según SDD».)*

## 11. Operación
Application Insights en la aplicación con alertas (disponibilidad < 99 %, 5xx > 2 % en 5 min, p95 > 1 s); autoescalado por CPU con mínimo de 2 instancias en producción si el PO exige alta disponibilidad; alertas de presupuesto; respaldo PITR (geo-replicación opcional en una segunda fase).

## 12. Orden de aprovisionamiento
1. Repositorio en GitHub, protecciones y OIDC. 2. Bicep del ambiente dev (Resource Group, plan, app, SQL, Key Vault, Blob, Application Insights). 3. Prueba de concepto T-002 (Node.js + SQL + Managed Identity). 4. Esquema SQL (`data-model.md`) y carga de datos. 5. Desplegar la aplicación (API y sitio juntos); probar `/health`. 6. Repetir en test y prod (VNet y Private Endpoints en prod). 7. Activar el correo (T-071) cuando el PO lo apruebe.

## 13. Decisiones pendientes

| Decisión | Respuesta / responsable |
|----------|------------------------|
| Región de Azure (para Colombia: Brazil South o East US 2) | |
| Suscripción y tenant disponibles | |
| Dominio propio y certificado | |
| Red privada obligatoria en producción o en segunda fase | |
| Prod mínima o prod según SDD (ADR si es la mínima) | |
| Tipos, tamaño y retención de adjuntos; antivirus sí/no | |
| Fecha de activación del correo y proveedor | |
| Quién configura el DNS (SPF, DKIM, DMARC) | |
