# SDD de NovedApp

NovedApp es el aplicativo web que **reemplaza el Excel de gestión de novedades de GHT** para la cadena de exportación/importación y MVCS. El Excel cansa y no es amigable con el usuario. Contexto general del proyecto: [`intent.md`](../../../intent.md).

Paquete de **Spec-Driven Development** de NovedApp, alineado con el alojamiento en **Azure**: **Azure App Service (una aplicación: sitio y Web API) + Azure SQL Database + Azure Blob Storage (adjuntos) + Key Vault + Application Insights + Azure Communication Services (correo, diferido)**, con el código en **GitHub**. El lenguaje es **JavaScript**: el sitio es el actual y el Web API se escribe en **Node.js**, ambos en una sola App Service. **No hay PHP.**

**Versión 2.6 — 2026-11-25** (herramientas de datos en HTML/CSS/JS, GHT y EAI_TERCEROS como tipos de actor, usuarios sin empresa en «SIN ORGANIZACIÓN DEFINIDA», cargos y ajustes de interfaz). Antes: **versión 2.5** (500 usuarios activos, cerca de 50 simultáneos; corrige la 2.4). Antes: **versión 2.3** (una sola App Service, decisión D-014). Antes: **versión 2.2** (sobre la 2.1: diseño de adjuntos, decisión D-013, tareas T-070/T-073/T-074, tabla `Novedad_Adjunto` ampliada). Antes: **versión 2.1.** Parte de la v1.3 (Azure) y de `NovedApp_Infraestructura_Azure.docx`, y conserva todo lo funcional construido en noviembre en el prototipo:

- Login con usuarios de ERC y **primer filtro por sigla** (empresa o sede). Sin «nodo» de ERC.
- **Organizaciones con varias sedes** y **sedes con acceso por usuario**; visibilidad y tableros por organización y sedes.
- **Catálogo de 434 tipos de novedad** (`CAPTURA NOVEDADES V6.19.xlsm`).
- **Obligatorios terrestres:** empresa (OTT), placa y conductor; el resto opcional.
- Cédula editable, conductores de ERC, indicadores personales, flujo de estados endurecido.

Supabase y GitHub Pages se usaron solo en el prototipo y **no forman parte del diseño**. El v2.0 (que los adoptaba) fue sustituido por esta versión.

| Artefacto | Qué responde |
|-----------|--------------|
| [`constitution.md`](constitution.md) | Principios no negociables y gobierno del stack (Azure, Node.js) |
| [`specs/001-novedapp/spec.md`](specs/001-novedapp/spec.md) | **Qué** hace el sistema (US-001…US-018, requisitos, brechas, bitácora) |
| [`specs/001-novedapp/plan.md`](specs/001-novedapp/plan.md) | **Cómo** se lleva a Azure (arquitectura, decisiones D-001…D-012, fases, riesgos) |
| [`specs/001-novedapp/infraestructura.md`](specs/001-novedapp/infraestructura.md) | Recursos por ambiente, red, CI/CD con GitHub, correo, **costos** y orden de aprovisionamiento |
| [`specs/001-novedapp/research.md`](specs/001-novedapp/research.md) | Investigación de Azure App Service, Azure SQL y acceso desde Node.js (lo no confirmado, marcado) |
| [`specs/001-novedapp/data-model.md`](specs/001-novedapp/data-model.md) | Modelo funcional, esquema Azure SQL (T-SQL) con sedes/sigla/cédula/cola de correo y mapeo de migración |
| [`specs/001-novedapp/contracts/api-spec.json`](specs/001-novedapp/contracts/api-spec.json) | Contrato OpenAPI 3.0 del Web API (por ampliar con sedes, cédula y login ERC) |
| [`specs/001-novedapp/tasks.md`](specs/001-novedapp/tasks.md) | Línea base construida + tareas por fase con trazabilidad |
| [`specs/001-novedapp/checklists/requirements.md`](specs/001-novedapp/checklists/requirements.md) | Lista de calidad, decisiones y pendientes |
| [`../plantillas/Plantilla_Carga_Masiva_NovedApp_v1.1.xlsx`](../plantillas/Plantilla_Carga_Masiva_NovedApp_v1.1.xlsx) | Plantilla de carga masiva (alternativa a los cargadores de `tools/`) |

## Parámetros que se fijan en la migración
Política de contraseñas, límites de adjuntos e integración de correo son **parámetros de configuración** (decisión del PO, 2026-10-22), guardados en la tabla `Configuracion` y leídos desde el Web API.

## Por resolver
- **T-002:** prueba de concepto Node.js → Azure SQL con Managed Identity (plan B: API en .NET 8).
- **D-010 a D-012:** correo y DNS, producción mínima o «según SDD», región y red privada (ver `infraestructura.md` §13).
