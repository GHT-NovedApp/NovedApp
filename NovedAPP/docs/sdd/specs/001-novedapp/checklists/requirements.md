<!-- SDD Artifact | Version: 2.6 | Phase: Clarify | Updated: 2026-11-25 -->
<!-- Project: NovedApp | Feature: 001-novedapp -->

# Lista de Calidad de la Especificación

| # | Criterio | Resultado | Observación |
|---|----------|-----------|-------------|
| 1 | Sin detalles de implementación en `spec.md` | ✅ | La tecnología vive en `plan.md`, `infraestructura.md` y la constitución |
| 2 | Secciones obligatorias completas | ✅ | Resumen, historias, requisitos, entidades, éxito, supuestos, alcance, bitácora |
| 3 | Sin `[NEEDS CLARIFICATION]` sin resolver | ✅ | Pendientes de negocio listados abajo (D-010, D-011, D-012) |
| 4 | Criterios de éxito medibles | ✅ | Cifras con ⚠ a validar |
| 5 | Escenarios de aceptación | ✅ | Cada historia con criterios |
| 6 | Casos límite | ✅ | Sedes restringidas, sigla de sede, usuario sin sigla, doble clic, estados repetidos, hora de Bogotá |
| 7 | Alcance acotado | ✅ | Dentro / fuera / futuro |
| 8 | Trazabilidad requisito → historia → tarea | ✅ | `tasks.md` |
| 9 | Cumplimiento de la constitución | ⚠️ | Arts. III, VI, VII y VIII dependen de las Fases 2 a 4 |
| 10 | Coherencia entre documentos | ✅ | v2.1: Azure + Node.js en todos los artefactos; sin PHP; Supabase solo como prototipo |

## Decisiones cerradas el 2026-11-24
- **Alojamiento:** Azure (una App Service con sitio y Web API, Azure SQL, Blob, Key Vault, Application Insights, Communication Services), según `NovedApp_Infraestructura_Azure.docx`.
- **Lenguaje:** JavaScript en el sitio y **Node.js** en el Web API; el lenguaje del código actual no cambia; sin PHP.
- **Supabase:** fuera del diseño (solo prototipo).
- **Cómputo:** una sola App Service (sitio + API), opción A; no Static Web Apps ni dos apps (D-014). **Correo:** Azure Communication Services.

## Decisiones funcionales vigentes (noviembre)
Identidad ERC por sigla y sin nodo; sedes por organización y por usuario; visibilidad por sede; obligatorios terrestres = empresa, placa y conductor; catálogo de 434 tipos de `CAPTURA NOVEDADES V6.19.xlsm`.

## Pendientes de negocio
1. **D-010** Dominio de correo y quién configura el DNS (SPF, DKIM, DMARC).
2. **D-011** Visibilidad por empresa (sigla) frente a la regla actual.
3. **D-012** Producción «mínima» o «según SDD»; región (Brazil South / East US 2); red privada ahora o en segunda fase; suscripción y tenant; dominio y certificado.
4. Causales obligatorias (P-05) y avisos a compañeros de organización (P-03).
5. Siglas sin resolver: 28 organizaciones y 45 usuarios (T-018).

## Por resolver al construir
- Resultado de la prueba de concepto **T-002** (Node.js → Azure SQL con Managed Identity).
- Versión LTS de Node.js disponible en App Service Linux (`az webapp list-runtimes --os linux`).
- **Adjuntos:** tipos y tamaños definitivos, meses de retención, quién puede descargar y si se activa antivirus (ver plan D-013, `infraestructura.md` §3b).
