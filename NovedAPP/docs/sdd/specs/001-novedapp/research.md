<!-- SDD Artifact | Version: 2.8 | Phase: Plan | Updated: 2026-12-23 -->
<!-- Project: NovedApp | Feature: 001-novedapp -->
<!-- Change Log:
  v2.8 - Sección final sobre el ambiente de pruebas (GitHub Pages + Supabase): lo verificado en el repositorio y lo no verificado.
  v1.0 - Investigación del stack objetivo. Lo no confirmado con documentación oficial se marca "POR VERIFICAR".
  v2.1 - Vuelve a ser vigente (Azure). Se retira todo lo de PHP; el acceso a Azure SQL se investiga desde Node.js.
  v2.3 - Una sola Web App (D-014): se ajusta la tabla de App Service, la identidad y la observabilidad.
-->

# Investigación del Stack: Azure App Service + Azure SQL Database

> **Alcance de esta investigación:** solo se pudo hacer una búsqueda web limitada; ninguna cifra de versiones o de
> precios se da por confirmada. Todo lo marcado **POR VERIFICAR** debe validarse con la documentación oficial de
> Microsoft o con el comando indicado antes de fijar la decisión (Fase 0 del plan).

## 1. Azure App Service (una aplicación: sitio y Web API)

| Tema | Hallazgo | Estado |
|------|----------|--------|
| Una aplicación | El sitio estático y el Web API se despliegan juntos en una *Web App* (Express sirve `public/` y `/api/v1`) | Decisión D-014 |
| Slots de despliegue | Los planes Standard o superiores ofrecen slots (*staging*) para despliegue sin interrupción | POR VERIFICAR el nivel mínimo vigente |
| Runtimes disponibles en Linux | Comando oficial para listarlos: `az webapp list-runtimes --os linux` | Ejecutar en Fase 0 |
| ASP.NET Core (solo plan B) | Se configura con `DOTNETCORE\|8.0` (ejemplo de la documentación). La disponibilidad de versiones más nuevas se confirma con el comando anterior | POR VERIFICAR para versiones > 8 |
| Node.js | Es un runtime soportado de App Service en Linux; **qué versiones LTS exactas están disponibles hoy no se pudo confirmar** | POR VERIFICAR con `az webapp list-runtimes --os linux` |
| Salud | App Service permite configurar una ruta de *health check* | Usar `/health` |

## 2. Azure SQL Database

| Tema | Hallazgo | Estado |
|------|----------|--------|
| Autenticación sin contraseña | La app usa **Managed Identity**: se crea un usuario contenido en la base `CREATE USER [<nombre-app>] FROM EXTERNAL PROVIDER` y se le asignan roles (p. ej. `db_datareader`, `db_datawriter`). Requiere un administrador Entra configurado en el servidor SQL | Documentado por Microsoft y guías de la comunidad |
| Slots | Para usar identidad en un slot, el usuario de base de datos lleva el nombre `<app>/slots/<slot>` | Documentado en guías |
| Firewall / red | Para producción se recomienda acceso privado (VNet integration + Private Endpoint) y cerrar el acceso público | Recomendación; POR VERIFICAR costo |
| Respaldo / recuperación | Azure SQL ofrece copias automáticas y restauración a un punto en el tiempo; ajustar retención según política | POR VERIFICAR retención por defecto |

## 3. Acceso a Azure SQL desde Node.js (D-001 = JavaScript/Node.js)

| Tema | Hallazgo | Estado |
|------|----------|--------|
| Driver | Paquete `mssql` sobre el driver `tedious` (JavaScript puro): no requiere driver nativo ni ODBC en App Service Linux | POR VERIFICAR versiones vigentes |
| Managed Identity | `tedious`/`mssql` soportan autenticación Microsoft Entra (`azure-active-directory-default`, `azure-active-directory-msi-app-service`) y, en ese modo, **no** se usan usuario ni contraseña | POR VERIFICAR con la versión elegida |
| Consultas | Parametrizadas siempre (`request.input(...)`); transacciones con `sql.Transaction` para operaciones compuestas | Buena práctica |
| Hash de contraseñas | `argon2` (Argon2id) para las cuentas propias | Estándar |
| Plan B | Solo si la prueba falla: API en ASP.NET Core (`Microsoft.Data.SqlClient`, `Authentication=Active Directory Default`), manteniendo el sitio en JavaScript | Criterio de decisión de D-001 |

**Prueba de concepto requerida (T-002):** una Web App Node.js mínima que (1) obtenga la identidad administrada, (2) abra una conexión a una base de pruebas con Entra/Managed Identity, (3) ejecute un `SELECT` y un `INSERT` parametrizados. Si falla, se activa el plan B.

## 4. Identidad de usuarios (D-002 — decidido: cuentas propias)

> **Decisión del PO (2026-10-21):** solo cuentas propias de NovedApp en Azure SQL. Las demás opciones se conservan como referencia. La política de contraseñas es un parámetro que se fija en la migración.

| Opción | Cuándo conviene | Consideraciones |
|--------|-----------------|-----------------|
| **Microsoft Entra ID (SSO)** | Todos los usuarios tienen cuenta corporativa de GHT | Elimina contraseñas locales; los roles de NovedApp siguen en SQL (`Usuario.Permiso`) |
| **Cuentas locales en Azure SQL** | Usuarios externos (fincas, transportadores) sin cuenta corporativa | Hash fuerte (Argon2id/PBKDF2), recuperación de clave, bloqueo por intentos |
| **Mixta** (Entra + externos) | Mezcla de internos y externos | Mayor alcance; considerar *Microsoft Entra External ID* — POR VERIFICAR requisitos y costo |

## 5. Observabilidad y operación

- **Application Insights** (workspace-based) en la aplicación; correlación por `traceId` entre las peticiones del sitio y las del API.
- **Alertas** sugeridas en el plan (disponibilidad, 5xx, latencia p95); umbrales por validar con el PO.
- **Key Vault** con referencias desde App Settings; Managed Identity de cada app con permiso de lectura de secretos.

## 6. Mejores prácticas para esta combinación

1. Una identidad administrada para la aplicación, con permisos mínimos sobre SQL (usuario de base de datos propio); el navegador nunca recibe credenciales.
2. Migraciones de esquema versionadas y ejecutadas desde CI/CD, no a mano.
3. Despliegue a *staging*, pruebas de humo y *swap* a producción.
4. Paginación y filtros en SQL; evitar el patrón actual de leer todo y filtrar en memoria.
5. Transacciones en operaciones compuestas (registrar novedad = novedad + destinatarios + datos + mensaje + notificaciones).
6. Parámetros siempre; ninguna concatenación de SQL.

## 7. Fuentes consultadas

- [Configure an ASP.NET Core app for Azure App Service (Microsoft Learn)](https://learn.microsoft.com/en-us/AZURE/app-service/configure-language-dotnetcore)
- [Tutorial: conectar con identidad administrada a Azure SQL desde App Service (Microsoft Docs en GitHub)](https://github.com/MicrosoftDocs/azure-docs/blob/main/articles/app-service/tutorial-connect-msi-sql-database.md)
- [Service Connector: integrar SQL Database (Microsoft Learn)](https://learn.microsoft.com/en-us/azure/service-connector/how-to-integrate-sql-database)

## Ambiente de pruebas: GitHub Pages + Supabase (v2.8)
No es parte de la investigación de Azure; se deja aquí lo **verificado en el repositorio** y lo **no verificado**.

**Verificado (código del repositorio):**
- `pages.yml` publica la demo de `main` y la rama de pruebas en `/pruebas/` con `actions/checkout@v4`, `configure-pages@v5`, `upload-pages-artifact@v3` y `deploy-pages@v4`.
- Las migraciones de Supabase son aditivas y repetibles (`if not exists`, `create or replace`); una migración (0006) falló con el operador `||` sobre un literal de texto («malformed array literal») y se corrigió con `array_append`: en Postgres, para agregar a un `text[]` conviene `array_append`.
- Las Edge Functions usan `Deno.serve` y reciben `SUPABASE_URL`, `SUPABASE_ANON_KEY` y `SUPABASE_SERVICE_ROLE_KEY` inyectadas por la plataforma; `RESEND_API_KEY` y `APP_URL` son secretos propios.
- Resend sin dominio verificado entrega solo a la dirección de registro de la cuenta (según la guía `supabase/README.md`).

**POR VERIFICAR (no confirmado con documentación oficial en esta revisión):**
- Límites vigentes del plan gratuito de Supabase (pausa por inactividad y ausencia de copias, según la guía del repositorio) y precio de Supabase Pro.
- Cuotas vigentes de Resend (100 correos/día y 3 000/mes, según la guía del repositorio).
- Si la base Turso de `tools/turso/` es la misma a la que se refiere el token de ERC de D-005.
