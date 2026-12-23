# SDD de NovedApp

NovedApp es el aplicativo web que **reemplaza el Excel de gestión de novedades de GHT** para la cadena de exportación/importación y MVCS. El Excel cansa y no es amigable con el usuario. Contexto general del proyecto: [`intent.md`](../../../intent.md).

Paquete de **Spec-Driven Development** de NovedApp. Tiene **dos ambientes** (ver la tabla de abajo): el **destino** es **Azure**, y la **versión de pruebas** ya publicada usa **GitHub Pages + Supabase**. El destino es: **Azure App Service (una aplicación: sitio y Web API) + Azure SQL Database + Azure Blob Storage (adjuntos) + Key Vault + Application Insights + Azure Communication Services (correo, diferido)**, con el código en **GitHub**. El lenguaje es **JavaScript**: el sitio es el actual y el Web API se escribe en **Node.js**, ambos en una sola App Service. **No hay PHP.**

**Versión 2.8 — 2026-12-23** (la versión de pruebas con GitHub Pages y Supabase entra al SDD como ambiente propio; sedes destino y filtro de sedes en el tablero; datos de ERC desde Turso; catálogo de tipologías ajustado; permisos «Según cuenta» para todos los perfiles; formulario de novedad rediseñado). Antes: **versión 2.7** (propósito alineado con `intent.md`). Antes: **versión 2.6** (2026-11-25: herramientas de datos en HTML/CSS/JS, GHT y EAI_TERCEROS como tipos de actor, usuarios sin empresa en «SIN ORGANIZACIÓN DEFINIDA», cargos y ajustes de interfaz). Antes: **versión 2.5** (500 usuarios activos, cerca de 50 simultáneos; corrige la 2.4). Antes: **versión 2.3** (una sola App Service, decisión D-014). Antes: **versión 2.2** (sobre la 2.1: diseño de adjuntos, decisión D-013, tareas T-070/T-073/T-074, tabla `Novedad_Adjunto` ampliada). Antes: **versión 2.1.** Parte de la v1.3 (Azure) y de `NovedApp_Infraestructura_Azure.docx`, y conserva todo lo funcional construido en noviembre en el prototipo:

- Login con usuarios de ERC y **primer filtro por sigla** (empresa o sede). Sin «nodo» de ERC.
- **Organizaciones con varias sedes** y **sedes con acceso por usuario**; visibilidad y tableros por organización y sedes.
- **Catálogo de 434 tipos de novedad** (`CAPTURA NOVEDADES V6.19.xlsm`).
- **Obligatorios terrestres:** empresa (OTT), placa y conductor; el resto opcional.
- Cédula editable, conductores de ERC, indicadores personales, flujo de estados endurecido.

## Ambientes

| Ambiente | Para qué | Dónde corre | Datos | Estado |
|----------|----------|-------------|-------|--------|
| **Demostración** | Mostrar la interfaz sin backend | GitHub Pages, rama `main`, raíz del sitio; datos en el `localStorage` del navegador | Ficticios (`seed.js`); no se comparten entre personas | Publicada |
| **Pruebas** *(v2.8)* | Probar de forma compartida, con un backend real, antes de Azure | **GitHub Pages** (`/pruebas/`, rama `mejoras-ui-y-herramientas-de-datos`) + **Supabase** (Postgres con RLS, Auth, Storage, Edge Functions) + Resend para correo | Catálogo real; usuarios y datos de prueba **sin datos de ERC** | En uso; sus límites están en `infraestructura.md` §14 |
| **Producción (destino)** | Operación real de GHT | **Azure** (App Service + Azure SQL + Blob + Key Vault + App Insights + ACS) | Reales | Por construir (Fases 0 a 4 del plan) |

La versión de pruebas **no es el destino**: sirve para validar funcionalidad con usuarios y para fijar las reglas que luego se reescriben en el Web API. Sus tablas, políticas RLS y funciones tienen una traducción directa a Azure SQL y al Web API (`plan.md` §«Ambiente de pruebas (v2.8) y traducción a Azure»). Las reglas del SDD (constitución, spec) valen en ambos ambientes; el stack aprobado vale para producción. El v2.0 (que adoptaba Supabase como destino) sigue sin vigencia.

| Artefacto | Qué responde |
|-----------|--------------|
| [`constitution.md`](constitution.md) | Principios no negociables y gobierno del stack (Azure, Node.js) |
| [`specs/001-novedapp/spec.md`](specs/001-novedapp/spec.md) | **Qué** hace el sistema (US-001…US-018, requisitos, brechas, bitácora) |
| [`specs/001-novedapp/plan.md`](specs/001-novedapp/plan.md) | **Cómo** se lleva a Azure (arquitectura, decisiones D-001…D-012, fases, riesgos) |
| [`specs/001-novedapp/infraestructura.md`](specs/001-novedapp/infraestructura.md) | Recursos por ambiente, red, CI/CD con GitHub, correo, **costos**, orden de aprovisionamiento y **§14 ambiente de pruebas (GitHub Pages + Supabase)** |
| [`specs/001-novedapp/research.md`](specs/001-novedapp/research.md) | Investigación de Azure App Service, Azure SQL y acceso desde Node.js (lo no confirmado, marcado) |
| [`specs/001-novedapp/data-model.md`](specs/001-novedapp/data-model.md) | Modelo funcional, esquema Azure SQL (T-SQL) con sedes/sigla/cédula/cola de correo, mapeo de migración y **apéndice D: esquema de pruebas en Supabase (migraciones 0001 a 0009)** |
| [`specs/001-novedapp/contracts/api-spec.json`](specs/001-novedapp/contracts/api-spec.json) | Contrato OpenAPI 3.0 del Web API (por ampliar con sedes, cédula y login ERC) |
| [`specs/001-novedapp/tasks.md`](specs/001-novedapp/tasks.md) | Línea base construida + tareas por fase con trazabilidad |
| [`specs/001-novedapp/checklists/requirements.md`](specs/001-novedapp/checklists/requirements.md) | Lista de calidad, decisiones y pendientes |
| [`../plantillas/Plantilla_Carga_Masiva_NovedApp_v1.1.xlsx`](../plantillas/Plantilla_Carga_Masiva_NovedApp_v1.1.xlsx) | Plantilla de carga masiva (alternativa a los cargadores de `tools/`) |

## Parámetros que se fijan en la migración
Política de contraseñas, límites de adjuntos e integración de correo son **parámetros de configuración** (decisión del PO, 2026-10-22), guardados en la tabla `Configuracion` y leídos desde el Web API.

Código del ambiente de pruebas (versionado en el repositorio): `NovedAPP/site/` (sitio), `NovedAPP/supabase/` (migraciones, funciones, carga; guía en `supabase/README.md`), `.github/workflows/pages.yml` (publicación) y `NovedAPP/tools/` (herramientas de datos, incluidas las de Turso).

## Por resolver
- **T-110 a T-115:** endurecer la versión de pruebas antes de abrirla a más gente (claves de demostración, copias de seguridad, adición atómica de mensajes, dominio de correo).- **T-002:** prueba de concepto Node.js → Azure SQL con Managed Identity (plan B: API en .NET 8).
- **D-010 a D-012:** correo y DNS, producción mínima o «según SDD», región y red privada (ver `infraestructura.md` §13).
