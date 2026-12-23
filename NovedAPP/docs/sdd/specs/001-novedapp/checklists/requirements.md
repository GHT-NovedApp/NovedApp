<!-- SDD Artifact | Version: 2.8 | Phase: Clarify | Updated: 2026-12-23 -->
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
| 10 | Coherencia entre documentos | ✅ | v2.8: Azure + Node.js como destino; GitHub Pages + Supabase como **ambiente de pruebas** (constitución enmienda 10, plan D-015, `infraestructura.md` §14); sin PHP |
| 11 | Ambiente de pruebas documentado (v2.8) | ✅ | Arquitectura, publicación, secretos, costo, límites y salida a producción en `infraestructura.md` §14; esquema en `data-model.md` apéndice D |
| 12 | Secretos y datos de personas fuera de git y de Pages (v2.8) | ⚠️ | `.gitignore` cubre `*.local.js`, `.env` y credenciales; **falta** quitar `storage_*` de `seed.js` (T-110) |

## Decisiones cerradas el 2026-11-24
- **Alojamiento:** Azure (una App Service con sitio y Web API, Azure SQL, Blob, Key Vault, Application Insights, Communication Services), según `NovedApp_Infraestructura_Azure.docx`.
- **Lenguaje:** JavaScript en el sitio y **Node.js** en el Web API; el lenguaje del código actual no cambia; sin PHP.
- **Supabase:** fuera del diseño de **producción**; desde el 2026-12-23 es el **ambiente de pruebas** (ver abajo).
- **Cómputo:** una sola App Service (sitio + API), opción A; no Static Web Apps ni dos apps (D-014). **Correo:** Azure Communication Services.

## Decisiones cerradas el 2026-12-23
- **Ambiente de pruebas:** GitHub Pages (`/` demo, `/pruebas/` pruebas) + Supabase + Resend (D-015). Azure sigue siendo el único destino de producción; Supabase no se promueve (enmienda 10).
- **Datos de pruebas:** catálogo real y usuarios/organizaciones inventados; sin datos de ERC ni reales (D-017).
- **ERC:** datos leídos desde Turso en solo lectura con scripts de Node y archivos locales (D-016; confirmación pendiente, T-114).
- **Catálogo y permisos:** tipologías OPR/SEG/SST (BDS y OSL son actores, GC eliminada); «Según cuenta» para todos los perfiles salvo administrador; causales obligatorias; Despacho según el tipo; sede destino y filtro de sedes en el tablero.

## Decisiones funcionales vigentes (noviembre)
Identidad ERC por sigla y sin nodo; sedes por organización y por usuario; visibilidad por sede; obligatorios terrestres = empresa, placa y conductor; catálogo de 434 tipos de `CAPTURA NOVEDADES V6.19.xlsm`.

## Pendientes de negocio
1. **D-010** Dominio de correo y quién configura el DNS (SPF, DKIM, DMARC).
2. **D-011** Visibilidad por empresa (sigla) frente a la regla actual.
3. **D-012** Producción «mínima» o «según SDD»; región (Brazil South / East US 2); red privada ahora o en segunda fase; suscripción y tenant; dominio y certificado.
4. Causales obligatorias (P-05) y avisos a compañeros de organización (P-03).
5. Siglas sin resolver: 28 organizaciones y 45 usuarios (T-018).
6. **Pruebas (v2.8):** T-110 (claves de demostración en `seed.js`), T-111 (copias de seguridad y plan de Supabase), T-112 (mensajes atómicos), T-113 (dominio de correo en Resend), T-114 (confirmar la base Turso de ERC), T-115 (E2E sobre `/pruebas/`).

## Por resolver al construir
- Resultado de la prueba de concepto **T-002** (Node.js → Azure SQL con Managed Identity).
- Versión LTS de Node.js disponible en App Service Linux (`az webapp list-runtimes --os linux`).
- **Adjuntos:** tipos y tamaños definitivos, meses de retención, quién puede descargar y si se activa antivirus (ver plan D-013, `infraestructura.md` §3b).
