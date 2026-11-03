const STORAGE_PREFIX = "novedapp-static-v1";
const SESSION_KEY = "novedapp-static-profile-v1";
const ACTORS = ["7K", "AdA", "AdC", "BDS", "CECO", "CEDI", "EAI", "EAI_TERCEROS", "EI", "ENTIDADES_GOBIERNO", "EXTERNO", "GHT", "OCA", "OSL", "OTA", "OTM", "OTT", "OTT_TERCEROS", "SPX", "TTE_INBOUND_DESTINO", "UC"];
const STATUS_LABELS = { reporte: "Reporte", abierta: "Abierta", en_gestion: "En gestión", resuelta: "Resuelta" };

const profiles = {
  reportante: { label: "Reportante · EAI", name: "Reportante EAI Manuelita", actor: "EAI" },
  gestor: { label: "Gestor · Operaciones", name: "Gestor de operaciones", actor: "GHT" },
  torre: { label: "Torre de control", name: "Torre de control GHT", actor: "GHT" },
  admin: { label: "Administrador", name: "Administrador de demostración", actor: "GHT" },
};

const initialReports = [
  { id: "NOV-001", type: "CAJA_FALTANTE", actor: "EAI", organization: "Finca Manuelita", reporter: "Reportante EAI", status: "resuelta", createdAt: "2026-09-01T08:23:00", description: "Se reportan 3 cajas faltantes en el despacho EC-2345. El transportador no reportó novedad al momento del recibo.", messages: [{ author: "Reportante EAI", at: "2026-09-01T08:23:00", text: "Se reportan 3 cajas faltantes en el despacho EC-2345." }, { author: "Gestor OSL", at: "2026-09-01T10:05:00", text: "Cajas localizadas en bodega de tránsito. Novedad resuelta." }] },
  { id: "NOV-002", type: "ARRIBO_DEMORA", actor: "CEDI", organization: "BG-Tocancipá", reporter: "Reportante CEDI", status: "en_gestion", createdAt: "2026-09-03T11:15:00", description: "Vehículo con demora de 2 horas por tráfico en vía Bogotá-Tocancipá.", messages: [{ author: "Reportante CEDI", at: "2026-09-03T11:15:00", text: "Se solicita confirmar la hora estimada de llegada." }, { author: "Gestor OSL", at: "2026-09-03T11:40:00", text: "Contactado el conductor. ETA estimado 13:30." }] },
  { id: "NOV-003", type: "EPP_AUSENTE", actor: "EAI", organization: "Finca Manuelita", reporter: "Reportante EAI", status: "abierta", createdAt: "2026-09-05T07:30:00", description: "Operario en área de postcosecha sin guantes ni tapabocas. Se solicitó suspensión inmediata de actividad.", messages: [{ author: "Reportante EAI", at: "2026-09-05T07:30:00", text: "Se detectó operario de empresa contratista trabajando sin EPP básico." }] },
  { id: "NOV-004", type: "AVION_FALLA_MECANICA", actor: "AdC", organization: "EXP BOG", reporter: "Reportante AdC", status: "resuelta", createdAt: "2026-09-02T14:00:00", description: "Aeronave reporta falla hidráulica. Carga debe ser reprogramada.", messages: [{ author: "Reportante AdC", at: "2026-09-02T14:00:00", text: "Vuelo cancelado por falla mecánica. Se solicita activar el protocolo." }, { author: "Gestor OCA", at: "2026-09-02T18:20:00", text: "Carga reubicada y vuelo alterno programado. Novedad resuelta." }] },
  { id: "NOV-005", type: "CARTON_DANADO", actor: "EAI", organization: "Finca Manuelita", reporter: "Reportante EAI", status: "en_gestion", createdAt: "2026-09-04T09:00:00", description: "12 cartones con daño por humedad identificados al momento del descargue.", messages: [{ author: "Reportante EAI", at: "2026-09-04T09:00:00", text: "Se reportan 12 cartones con daño por humedad detectados al descargue." }] },
  { id: "NOV-006", type: "CONDUCTOR_NO_COINCIDE", actor: "CEDI", organization: "BG-FD", reporter: "Reportante CEDI", status: "abierta", createdAt: "2026-09-06T06:45:00", description: "El conductor presentado no coincide con el registrado en el manifiesto de carga.", messages: [{ author: "Reportante CEDI", at: "2026-09-06T06:45:00", text: "El vehículo está retenido en portería mientras se valida el manifiesto." }] },
  { id: "NOV-007", type: "BANDA_FALLA", actor: "OCA", organization: "OCA Bogotá", reporter: "Gestor OCA", status: "reporte", createdAt: "2026-09-04T16:20:00", description: "Banda transportadora línea 3 presenta falla intermitente. Mantenimiento programado.", messages: [{ author: "Gestor OCA", at: "2026-09-04T16:20:00", text: "Se registra novedad de seguimiento para la banda transportadora." }] },
];

const defaultCatalogs = {
  types: [
    "CAJA_FALTANTE", "ARRIBO_DEMORA", "EPP_AUSENTE", "AVION_FALLA_MECANICA",
    "CARTON_DANADO", "CONDUCTOR_NO_COINCIDE", "BANDA_FALLA",
  ].map((title) => ({ id: title, title, typology: "OPR", operations: ["exportacion"], description: "", reportableActors: [...ACTORS], responderActors: ["GHT", "OCA"], causes: [], fields: [], requiresResponse: true, requiresAttachment: false, active: true })),
  typologies: [
    { id: "OPR", code: "OPR", name: "Operativa", description: "", active: true },
    { id: "SEG", code: "SEG", name: "Seguridad", description: "", active: true },
    { id: "SST", code: "SST", name: "Salud y Seguridad", description: "", active: true },
    { id: "BDS", code: "BDS", name: "Breakdown Services", description: "", active: true },
    { id: "GC", code: "GC", name: "Gestión de Calidad", description: "", active: true },
    { id: "OSL", code: "OSL", name: "Operaciones Logísticas", description: "", active: true },
  ],
  operations: [
    { id: "exportacion", code: "EXP", key: "exportacion", name: "Exportación", description: "", active: true },
    { id: "importacion", code: "IMP", key: "importacion", name: "Importación", description: "", active: true },
    { id: "mvcs", code: "MVCS", key: "mvcs", name: "MVCS", description: "", active: true },
  ],
  organizations: [
    { id: "Finca Manuelita", name: "Finca Manuelita", location: "Valle del Cauca", actor: "EAI", active: true },
    { id: "BG-Tocancipá", name: "BG-Tocancipá", location: "Tocancipá", actor: "CEDI", active: true },
    { id: "EXP BOG", name: "EXP BOG", location: "Bogotá", actor: "AdC", active: true },
    { id: "OCA Bogotá", name: "OCA Bogotá", location: "Bogotá", actor: "OCA", active: true },
    { id: "BG-FD", name: "BG-FD", location: "Bogotá", actor: "CEDI", active: true },
  ],
  users: [
    { id: "admin", username: "admin", name: "Administrador de demostración", permission: "administrador", actor: "GHT", organization: "GHT", active: true },
    { id: "reportante", username: "reportante", name: "Reportante EAI Manuelita", permission: "reportante", actor: "EAI", organization: "Finca Manuelita", active: true },
    { id: "gestor", username: "gestor", name: "Gestor de operaciones", permission: "gestor", actor: "GHT", organization: "GHT", active: true },
    { id: "torre", username: "torre", name: "Torre de control GHT", permission: "torre_control", actor: "GHT", organization: "TORRE DE CONTROL", active: true },
  ],
};

const resourceConfig = {
  types: {
    title: "Tipos de novedad",
    columns: [["title", "Tipo"], ["typology", "Tipología"], ["operations", "Operaciones"], ["reportableActors", "Reportantes"], ["active", "Estado"]],
    fields: [
      ["title", "Nombre del tipo", "text", true], ["typology", "Código de tipología", "text", true],
      ["operations", "Operaciones (separadas por coma)", "text", true],
      ["description", "Descripción", "textarea", false],
      ["reportableActors", "Actores que pueden reportar (separados por coma)", "textarea", false],
      ["responderActors", "Actores que pueden responder (separados por coma)", "textarea", false],
      ["causes", "Causales (una por línea)", "textarea", false],
      ["fields", "Campos adicionales (uno por línea)", "textarea", false],
      ["requiresResponse", "Requiere respuesta", "checkbox", false],
      ["requiresAttachment", "Requiere adjunto", "checkbox", false],
      ["active", "Activo", "checkbox", false],
    ],
  },
  typologies: {
    title: "Tipologías",
    columns: [["code", "Código"], ["name", "Nombre"], ["description", "Descripción"], ["active", "Estado"]],
    fields: [["code", "Código", "text", true], ["name", "Nombre", "text", true], ["description", "Descripción", "textarea", false], ["active", "Activa", "checkbox", false]],
  },
  operations: {
    title: "Tipos de operación",
    columns: [["code", "Código"], ["name", "Nombre"], ["key", "Clave"], ["active", "Estado"]],
    fields: [["code", "Código", "text", true], ["name", "Nombre", "text", true], ["key", "Clave", "text", true], ["description", "Descripción", "textarea", false], ["active", "Activa", "checkbox", false]],
  },
  organizations: {
    title: "Organizaciones",
    columns: [["name", "Nombre"], ["actor", "Actor"], ["location", "Ubicación"], ["active", "Estado"]],
    fields: [["name", "Nombre", "text", true], ["actor", "Actor", "select-actor", true], ["location", "Ubicación", "text", false], ["active", "Activa", "checkbox", false]],
  },
  users: {
    title: "Usuarios de demostración",
    columns: [["username", "Usuario"], ["name", "Nombre"], ["permission", "Permiso"], ["actor", "Actor"], ["active", "Estado"]],
    fields: [["username", "Usuario", "text", true], ["name", "Nombre", "text", true], ["permission", "Permiso", "select-permission", true], ["actor", "Actor", "select-actor", true], ["organization", "Organización", "text", false], ["active", "Activo", "checkbox", false]],
  },
};

const elements = {
  login: document.querySelector("#login-view"),
  app: document.querySelector("#app-view"),
  profileName: document.querySelector("#current-profile"),
  rows: document.querySelector("#report-rows"),
  empty: document.querySelector("#empty-state"),
  count: document.querySelector("#visible-count"),
  search: document.querySelector("#search-input"),
  status: document.querySelector("#status-filter"),
  reportDialog: document.querySelector("#report-dialog"),
  reportForm: document.querySelector("#report-form"),
  reportType: document.querySelector("#report-type"),
  reportOrganization: document.querySelector("#report-organization"),
  detailDialog: document.querySelector("#detail-dialog"),
  detail: document.querySelector("#detail-content"),
  adminNav: document.querySelector("#admin-nav"),
  adminView: document.querySelector("#admin-view"),
  adminTable: document.querySelector("#admin-table"),
  adminCount: document.querySelector("#admin-count"),
  manageDialog: document.querySelector("#manage-dialog"),
  manageForm: document.querySelector("#manage-form"),
  manageFields: document.querySelector("#manage-fields"),
};

let activeProfile = null;
let activeStatus = "todos";
let activeReportId = null;
let activeResource = "types";
let editingId = null;
let adminFilters = { states: [], actor: "", typology: "", operation: "", from: "", to: "" };
let reportPage = 1;
let reportSort = { key: "createdAt", direction: "desc" };
const REPORTS_PER_PAGE = 25;

function showNotice(message, isError = false) {
  let notice = document.querySelector("#app-notice");
  if (!notice) {
    notice = document.createElement("p");
    notice.id = "app-notice";
    notice.setAttribute("role", "status");
    document.querySelector(".workspace").prepend(notice);
  }
  notice.className = isError ? "app-notice app-notice--error" : "app-notice";
  notice.textContent = message;
  notice.hidden = false;
}

function runSafely(action) {
  try {
    action();
  } catch (error) {
    showNotice(error instanceof Error ? error.message : "Ocurrió un error inesperado.", true);
  }
}

function storeKey(name) {
  return name === "reports" ? "novedapp-static-reports-v1" : `${STORAGE_PREFIX}-${name}`;
}

function readArray(name, initialValue) {
  let raw;
  try {
    raw = localStorage.getItem(storeKey(name));
    if (raw === null) {
      localStorage.setItem(storeKey(name), JSON.stringify(initialValue));
      return structuredClone(initialValue);
    }
  } catch {
    throw new Error("No se pudo acceder al almacenamiento local de este navegador.");
  }
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) throw new Error();
    return parsed;
  } catch {
    throw new Error(`Los datos locales de «${name}» no son válidos. Restablece la demo para continuar.`);
  }
}

function writeArray(name, values) {
  try {
    localStorage.setItem(storeKey(name), JSON.stringify(values));
  } catch {
    throw new Error("No se pudieron guardar los cambios en el navegador. Comprueba el espacio disponible.");
  }
}

function getReports() {
  return readArray("reports", initialReports);
}

function saveReports(reports) {
  writeArray("reports", reports);
}

function getCatalog(resource) {
  return readArray(resource, defaultCatalogs[resource]);
}

function saveCatalog(resource, entries) {
  writeArray(resource, entries);
}

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
}

function formatDate(value) {
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? "Fecha inválida" : new Intl.DateTimeFormat("es-CO", { day: "2-digit", month: "short", year: "numeric" }).format(date);
}

function labelForStatus(status) {
  return STATUS_LABELS[status] ?? status;
}

function reportTypology(report, typesByTitle) {
  return report.typology || typesByTitle.get(report.type)?.typology || "";
}

function reportOperations(report, typesByTitle) {
  const operations = report.operation || report.operations || typesByTitle.get(report.type)?.operations || [];
  return Array.isArray(operations) ? operations : [operations];
}

function visibleReports() {
  const query = elements.search.value.trim().toLocaleLowerCase("es");
  const isAdmin = activeProfile === "admin";
  const typesByTitle = new Map(getCatalog("types").map((type) => [type.title, type]));
  return getReports().filter((report) => {
    const canSee = activeProfile !== "reportante" || report.actor === profiles[activeProfile].actor;
    const matchesStates = isAdmin && adminFilters.states.length
      ? adminFilters.states.includes(report.status)
      : activeStatus === "todos" || activeStatus === "todas"
        ? true
        : activeStatus === "activas"
          ? ["abierta", "en_gestion"].includes(report.status)
          : report.status === activeStatus;
    const operations = reportOperations(report, typesByTitle);
    const day = String(report.createdAt || "").slice(0, 10);
    const matchesQuery = !query || [report.id, report.type, report.actor, report.organization, report.reporter, report.description].some((value) => String(value).toLocaleLowerCase("es").includes(query));
    return canSee
      && matchesStates
      && matchesQuery
      && (!isAdmin || !adminFilters.actor || report.actor === adminFilters.actor)
      && (!isAdmin || !adminFilters.typology || reportTypology(report, typesByTitle) === adminFilters.typology)
      && (!isAdmin || !adminFilters.operation || operations.includes(adminFilters.operation))
      && (!isAdmin || !adminFilters.from || day >= adminFilters.from)
      && (!isAdmin || !adminFilters.to || day <= adminFilters.to);
  }).sort((a, b) => {
    const value = (report, key) => {
      if (key === "operation") return reportOperations(report, typesByTitle).join(", ");
      return report[key] ?? "";
    };
    const left = value(a, reportSort.key);
    const right = value(b, reportSort.key);
    const comparison = reportSort.key === "createdAt"
      ? String(left).localeCompare(String(right))
      : String(left).localeCompare(String(right), "es", { numeric: true, sensitivity: "base" });
    return reportSort.direction === "asc" ? comparison : -comparison;
  });
}

function refreshAdminFilterOptions(reports) {
  const selected = {
    actor: document.querySelector("#admin-filter-actor").value,
    typology: document.querySelector("#admin-filter-typology").value,
    operation: document.querySelector("#admin-filter-operation").value,
  };
  const types = getCatalog("types");
  const operations = getCatalog("operations");
  const values = {
    actor: [...new Set([...ACTORS, ...reports.map((report) => report.actor).filter(Boolean)])].sort((a, b) => a.localeCompare(b, "es")),
    typology: [...new Set([...getCatalog("typologies").map((item) => item.code), ...reports.map((report) => reportTypology(report, new Map(types.map((item) => [item.title, item])))).filter(Boolean)])].sort(),
    operation: [...new Set([...operations.map((item) => item.key), ...reports.flatMap((report) => reportOperations(report, new Map(types.map((item) => [item.title, item]))))])].sort(),
  };
  const config = [
    ["actor", "Todos los actores", (item) => item],
    ["typology", "Todas las tipologías", (item) => item],
    ["operation", "Todas las operaciones", (item) => operations.find((operation) => operation.key === item)?.name || item],
  ];
  for (const [key, placeholder, label] of config) {
    const select = document.querySelector(`#admin-filter-${key}`);
    select.innerHTML = `<option value="">${placeholder}</option>${values[key].map((value) => `<option value="${escapeHtml(value)}">${escapeHtml(label(value))}</option>`).join("")}`;
    if (values[key].includes(selected[key])) select.value = selected[key];
  }
}

function updateAdminFilterCount() {
  const count = adminFilters.states.length + [adminFilters.actor, adminFilters.typology, adminFilters.operation, adminFilters.from, adminFilters.to].filter(Boolean).length;
  const badge = document.querySelector("#admin-filter-count");
  badge.textContent = String(count);
  badge.hidden = count === 0;
}

function renderAdminTable(filtered) {
  const count = filtered.length;
  const pages = Math.max(1, Math.ceil(count / REPORTS_PER_PAGE));
  reportPage = Math.min(Math.max(1, reportPage), pages);
  const pageItems = filtered.slice((reportPage - 1) * REPORTS_PER_PAGE, reportPage * REPORTS_PER_PAGE);
  const typesByTitle = new Map(getCatalog("types").map((type) => [type.title, type]));
  const columns = [
    ["id", "ID"],
    ["type", "Novedad"],
    ["actor", "Actor"],
    ["organization", "Organización"],
    ["operation", "Operación"],
    ["status", "Estado"],
    ["createdAt", "Creada"],
  ];
  const sortMark = (key) => reportSort.key === key ? `<span class="sort-direction" aria-hidden="true">${reportSort.direction === "asc" ? "↑" : "↓"}</span>` : "";
  document.querySelector("#report-head").innerHTML = `${columns.map(([key, label]) => `<th scope="col" aria-sort="${reportSort.key === key ? (reportSort.direction === "asc" ? "ascending" : "descending") : "none"}"><button class="sortable-heading" type="button" data-sort="${key}">${label}${sortMark(key)}</button></th>`).join("")}<th scope="col">Tiempo abierta</th><th scope="col"><span class="sr-only">Abrir</span></th>`;
  elements.rows.innerHTML = pageItems.map((report) => {
    const isOpen = ["abierta", "en_gestion"].includes(report.status);
    const elapsed = new Date(report.createdAt).getTime();
    const daysOpen = isOpen && Number.isFinite(elapsed) ? Math.max(0, Math.floor((Date.now() - elapsed) / 86400000)) : null;
    const age = daysOpen === null ? "—" : daysOpen === 0 ? "Hoy" : `${daysOpen} ${daysOpen === 1 ? "día" : "días"}`;
    const operations = reportOperations(report, typesByTitle).map((key) => getCatalog("operations").find((operation) => operation.key === key)?.name || key).join(", ");
    return `<tr>
      <td><span class="report-id">${escapeHtml(report.id)}</span></td>
      <td><span class="report-type">${escapeHtml(String(report.type).replaceAll("_", " "))}</span><span class="report-description">${escapeHtml(reportTypology(report, typesByTitle))}</span></td>
      <td>${escapeHtml(String(report.actor || "").replaceAll("_", " "))}</td>
      <td>${escapeHtml(report.organization)}</td>
      <td>${escapeHtml(operations || "—")}</td>
      <td><span class="state-badge state--${escapeHtml(report.status)}">${escapeHtml(labelForStatus(report.status))}</span></td>
      <td>${escapeHtml(String(report.createdAt || "").slice(0, 10))}</td>
      <td><span class="age-badge ${daysOpen !== null && daysOpen >= 7 ? "age-badge--late" : ""}">${age}</span></td>
      <td><button class="open-report" type="button" data-open="${escapeHtml(report.id)}" aria-label="Abrir ${escapeHtml(report.id)}">↗</button></td>
    </tr>`;
  }).join("");
  const pagination = document.querySelector("#admin-pagination");
  pagination.hidden = pages <= 1;
  pagination.innerHTML = `<span>Página ${reportPage} de ${pages} · ${count} novedades</span><span class="admin-pagination-links"><button type="button" data-page="${reportPage - 1}" ${reportPage <= 1 ? "disabled" : ""}>Anterior</button>${Array.from({ length: pages }, (_, index) => index + 1).map((page) => `<button type="button" data-page="${page}" ${page === reportPage ? 'aria-current="page"' : ""}>${page}</button>`).join("")}<button type="button" data-page="${reportPage + 1}" ${reportPage >= pages ? "disabled" : ""}>Siguiente</button></span>`;
}

function renderReports() {
  const reports = getReports();
  const profileReports = reports.filter((report) => activeProfile !== "reportante" || report.actor === profiles[activeProfile].actor);
  const filtered = visibleReports();
  const isAdmin = activeProfile === "admin";
  const counts = {
    todas: profileReports.length,
    abierta: profileReports.filter((item) => item.status === "abierta").length,
    en_gestion: profileReports.filter((item) => item.status === "en_gestion").length,
    reporte: profileReports.filter((item) => item.status === "reporte").length,
    resuelta: profileReports.filter((item) => item.status === "resuelta").length,
  };
  document.querySelector("#count-all").textContent = counts.todas;
  document.querySelector("#count-open").textContent = counts.abierta;
  document.querySelector("#count-progress").textContent = counts.en_gestion;
  document.querySelector("#count-report").textContent = counts.reporte;
  document.querySelector("#count-done").textContent = counts.resuelta;
  elements.count.textContent = `${filtered.length} ${filtered.length === 1 ? "resultado" : "resultados"}`;
  document.querySelector("#dashboard-eyebrow").textContent = isAdmin ? "ADMINISTRACIÓN / NOVEDADES" : "OPERACIONES / NOVEDADES";
  document.querySelector("#dashboard-title").textContent = isAdmin ? "Dashboard de administración" : "Centro de novedades";
  document.querySelector("#dashboard-subtitle").textContent = isAdmin ? "Supervisa y filtra todas las novedades registradas." : "Seguimiento operativo, en un solo lugar.";
  document.querySelector("#list-title").textContent = isAdmin ? "Novedades de todas las operaciones" : "Registro operativo";
  document.querySelector("#admin-advanced-filters").hidden = !isAdmin;
  elements.status.value = activeStatus;
  if (isAdmin) {
    refreshAdminFilterOptions(reports);
    updateAdminFilterCount();
    renderAdminTable(filtered);
  } else {
    document.querySelector("#report-head").innerHTML = "<th>ID / FECHA</th><th>NOVEDAD</th><th>ORGANIZACIÓN</th><th>REPORTANTE</th><th>ESTADO</th><th><span class=\"sr-only\">Abrir</span></th>";
    document.querySelector("#admin-pagination").hidden = true;
    elements.rows.innerHTML = filtered.map((report) => `
      <tr>
        <td><span class="report-id">${escapeHtml(report.id)}</span><span class="report-date">${escapeHtml(formatDate(report.createdAt))}</span></td>
        <td><span class="report-type">${escapeHtml(report.type)}</span><span class="report-description">${escapeHtml(report.description)}</span></td>
        <td>${escapeHtml(report.organization)}</td>
        <td>${escapeHtml(report.reporter)}</td>
        <td><span class="state-badge state--${escapeHtml(report.status)}">${escapeHtml(labelForStatus(report.status))}</span></td>
        <td><button class="open-report" type="button" data-open="${escapeHtml(report.id)}" aria-label="Abrir ${escapeHtml(report.id)}">↗</button></td>
      </tr>`).join("");
  }
  elements.empty.hidden = filtered.length !== 0;
  document.querySelectorAll(".metric").forEach((metric) => metric.classList.toggle("is-selected", !adminFilters.states.length && metric.dataset.status === activeStatus));
}

function renderAdmin() {
  const config = resourceConfig[activeResource];
  const entries = getCatalog(activeResource);
  document.querySelector("#admin-list-title").textContent = config.title;
  elements.adminCount.textContent = `${entries.length} ${entries.length === 1 ? "registro" : "registros"}`;
  elements.adminTable.innerHTML = `
    <table class="admin-data-table">
      <thead><tr>${config.columns.map(([, title]) => `<th>${escapeHtml(title)}</th>`).join("")}<th>Acciones</th></tr></thead>
      <tbody>${entries.map((entry) => `
        <tr class="${entry.active === false ? "is-inactive" : ""}">
          ${config.columns.map(([key]) => `<td>${formatCell(key, entry[key])}</td>`).join("")}
          <td class="admin-actions">
            <button type="button" class="button button--outline button--sm" data-edit="${escapeHtml(entry.id)}">Editar</button>
            <button type="button" class="button button--outline button--sm" data-toggle="${escapeHtml(entry.id)}">${entry.active === false ? "Activar" : "Desactivar"}</button>
            <button type="button" class="button button--danger button--sm" data-delete="${escapeHtml(entry.id)}">Eliminar</button>
          </td>
        </tr>`).join("")}</tbody>
    </table>`;
}

function formatCell(key, value) {
  if (key === "active") return `<span class="state-badge ${value === false ? "state--reporte" : "state--resuelta"}">${value === false ? "Inactivo" : "Activo"}</span>`;
  if (Array.isArray(value)) return escapeHtml(value.join(", ") || "—");
  return escapeHtml(value || "—");
}

function enterApp(profile) {
  if (!profiles[profile]) return;
  activeProfile = profile;
  activeStatus = profile === "admin" ? "activas" : "todos";
  reportPage = 1;
  adminFilters = { states: [], actor: "", typology: "", operation: "", from: "", to: "" };
  reportSort = { key: "createdAt", direction: "desc" };
  elements.search.value = "";
  elements.status.value = activeStatus;
  document.querySelectorAll("[data-admin-state]").forEach((input) => { input.checked = false; });
  document.querySelector("#admin-filter-actor").value = "";
  document.querySelector("#admin-filter-typology").value = "";
  document.querySelector("#admin-filter-operation").value = "";
  document.querySelector("#admin-filter-from").value = "";
  document.querySelector("#admin-filter-to").value = "";
  document.querySelector("#admin-advanced-filters").open = false;
  try {
    sessionStorage.setItem(SESSION_KEY, profile);
  } catch {
    showNotice("La sesión de demostración no se recordará al cerrar esta pestaña.");
  }
  elements.login.hidden = true;
  elements.app.hidden = false;
  elements.profileName.textContent = profiles[profile].label;
  elements.adminNav.hidden = profile !== "admin";
  document.querySelectorAll(".main-nav [data-view]").forEach((button) => {
    button.hidden = button.dataset.view === "admin-view" && profile !== "admin";
  });
  runSafely(() => {
    renderReports();
    if (profile === "admin") renderAdmin();
  });
}

function showLogin() {
  activeProfile = null;
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    showNotice("No se pudo limpiar la sesión temporal del navegador.", true);
  }
  elements.app.hidden = true;
  elements.login.hidden = false;
}

function openDetail(id) {
  const report = getReports().find((item) => item.id === id);
  if (!report) return;
  activeReportId = id;
  const isOperator = ["gestor", "torre", "admin"].includes(activeProfile);
  const messages = (report.messages || []).map((message) => `
    <article class="thread-item"><div class="thread-head"><strong>${escapeHtml(message.author)}</strong><time>${escapeHtml(formatDate(message.at))}</time></div><p>${escapeHtml(message.text)}</p></article>`).join("");
  elements.detail.innerHTML = `
    <div class="detail-wrap">
      <div class="detail-top"><div><p class="eyebrow">${escapeHtml(report.id)} · ${escapeHtml(report.actor)}</p><h2>${escapeHtml(report.type)}</h2><p class="detail-meta">${escapeHtml(report.organization)} · ${escapeHtml(formatDate(report.createdAt))}</p></div><button class="icon-button" type="button" data-close="detail-dialog" aria-label="Cerrar">×</button></div>
      <p class="detail-description">${escapeHtml(report.description)}</p>
      <div class="thread" aria-label="Conversación">${messages || "<p class=\"muted-copy\">Sin respuestas.</p>"}</div>
      <form id="reply-form" class="reply-form"><label class="sr-only" for="reply-text">Escribe una respuesta</label><input id="reply-text" name="message" required maxlength="500" placeholder="Escribe una respuesta..."><button class="button button--primary" type="submit">Responder</button></form>
      <div class="detail-bottom">${isOperator ? `<label>Estado<select id="detail-status">${Object.entries(STATUS_LABELS).map(([value, label]) => `<option value="${value}" ${report.status === value ? "selected" : ""}>${label}</option>`).join("")}</select></label>` : "<span class=\"muted-copy\">Vista de seguimiento</span>"}<button class="button button--outline detail-close" type="button" data-close="detail-dialog">Cerrar</button></div>
    </div>`;
  elements.detailDialog.showModal();
}

function openManageDialog(id = null) {
  const config = resourceConfig[activeResource];
  const existing = id === null ? null : getCatalog(activeResource).find((entry) => String(entry.id) === id);
  if (id !== null && !existing) throw new Error("No se encontró el registro que quieres editar.");
  editingId = existing ? String(existing.id) : null;
  document.querySelector("#manage-title").textContent = `${existing ? "Editar" : "Crear"}: ${config.title}`;
  elements.manageFields.innerHTML = config.fields.map(([key, label, type, required]) => {
    const value = existing?.[key];
    if (type === "checkbox") return `<label class="check-field"><input name="${key}" type="checkbox" ${value === undefined ? (key === "active" ? "checked" : "") : value ? "checked" : ""}>${escapeHtml(label)}</label>`;
    if (type === "textarea") {
      const text = Array.isArray(value) ? value.join("\n") : value || "";
      return `<label>${escapeHtml(label)}<textarea name="${key}" rows="3" ${required ? "required" : ""}>${escapeHtml(text)}</textarea></label>`;
    }
    if (type === "select-actor" || type === "select-permission") {
      const options = type === "select-actor" ? ACTORS : ["administrador", "torre_control", "gestor", "reportante"];
      return `<label>${escapeHtml(label)}<select name="${key}" ${required ? "required" : ""}><option value="">Selecciona...</option>${options.map((option) => `<option value="${escapeHtml(option)}" ${value === option ? "selected" : ""}>${escapeHtml(option)}</option>`).join("")}</select></label>`;
    }
    return `<label>${escapeHtml(label)}<input name="${key}" type="text" value="${escapeHtml(Array.isArray(value) ? value.join(", ") : value || "")}" ${required ? "required" : ""} maxlength="500"></label>`;
  }).join("");
  elements.manageDialog.showModal();
}

function normalizeManageForm(form) {
  const data = new FormData(form);
  const result = {};
  for (const [key, , type] of resourceConfig[activeResource].fields) {
    if (type === "checkbox") result[key] = form.elements.namedItem(key).checked;
    else if (activeResource === "types" && ["reportableActors", "responderActors", "operations"].includes(key)) {
      result[key] = String(data.get(key) || "").split(",").map((value) => value.trim()).filter(Boolean);
    } else if (activeResource === "types" && ["causes", "fields"].includes(key)) {
      result[key] = String(data.get(key) || "").split("\n").map((value) => value.trim()).filter(Boolean);
    } else result[key] = String(data.get(key) || "").trim();
  }
  return result;
}

function recordId(resource, record) {
  if (resource === "types") return record.title.trim().toLocaleUpperCase("es").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Z0-9]+/g, "_").replace(/^_|_$/g, "");
  if (resource === "typologies") return record.code.trim().toLocaleUpperCase("es");
  if (resource === "operations") return record.key.trim().toLocaleLowerCase("es");
  if (resource === "users") return record.username.trim().toLocaleLowerCase("es");
  return record.name.trim().toLocaleLowerCase("es");
}

function saveManagedRecord(event) {
  event.preventDefault();
  const entries = getCatalog(activeResource);
  const values = normalizeManageForm(event.currentTarget);
  if (activeResource === "types") values.title = values.title.trim().replaceAll(" ", "_").replaceAll("-", "_").toLocaleUpperCase("es");
  const candidateId = recordId(activeResource, values);
  const duplicate = entries.some((entry) => String(entry.id) !== editingId && recordId(activeResource, entry) === candidateId);
  if (duplicate) throw new Error("Ya existe un registro con ese código o nombre.");
  const id = editingId || candidateId;
  if (!id) throw new Error("El identificador del registro es obligatorio.");
  const updated = { ...values, id };
  const index = entries.findIndex((entry) => String(entry.id) === editingId);
  if (index >= 0) entries[index] = updated;
  else entries.unshift(updated);
  saveCatalog(activeResource, entries);
  elements.manageDialog.close();
  renderAdmin();
  showNotice("Cambios guardados en este navegador.");
}

function toggleRecord(id) {
  const entries = getCatalog(activeResource);
  const item = entries.find((entry) => String(entry.id) === id);
  if (!item) throw new Error("No se encontró el registro seleccionado.");
  item.active = item.active === false;
  saveCatalog(activeResource, entries);
  renderAdmin();
}

function deleteRecord(id) {
  const entries = getCatalog(activeResource);
  const item = entries.find((entry) => String(entry.id) === id);
  if (!item) throw new Error("No se encontró el registro seleccionado.");
  const name = item.title || item.name || item.code || item.id;
  if (!window.confirm(`¿Eliminar «${name}» del catálogo local? Los reportes ya creados se conservarán.`)) return;
  saveCatalog(activeResource, entries.filter((entry) => String(entry.id) !== id));
  renderAdmin();
}

function openReportDialog() {
  const types = getCatalog("types").filter((entry) => entry.active !== false);
  const organizations = getCatalog("organizations").filter((entry) => entry.active !== false);
  elements.reportType.innerHTML = types.map((type) => `<option value="${escapeHtml(type.title)}">${escapeHtml(type.title.replaceAll("_", " "))}</option>`).join("");
  elements.reportOrganization.innerHTML = organizations.map((organization) => `<option value="${escapeHtml(organization.name)}">${escapeHtml(organization.name)}</option>`).join("");
  if (!types.length || !organizations.length) {
    showNotice("Activa al menos un tipo de novedad y una organización antes de crear un reporte.", true);
    return;
  }
  elements.reportDialog.showModal();
}

function exportCsv() {
  const reports = visibleReports();
  const typesByTitle = new Map(getCatalog("types").map((type) => [type.title, type]));
  const rows = [
    ["ID", "Tipo", "Tipología", "Organización", "Actor", "Operación", "Reportante", "Estado", "Fecha", "Descripción"],
    ...reports.map((item) => [
      item.id,
      item.type,
      reportTypology(item, typesByTitle),
      item.organization,
      item.actor,
      reportOperations(item, typesByTitle).join(", "),
      item.reporter,
      labelForStatus(item.status),
      item.createdAt,
      item.description,
    ]),
  ];
  const csv = rows.map((row) => row.map((field) => `"${String(field).replaceAll('"', '""')}"`).join(",")).join("\r\n");
  const link = document.createElement("a");
  const url = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }));
  link.href = url;
  link.download = "novedades.csv";
  link.click();
  URL.revokeObjectURL(url);
}

document.querySelector("#login-form").addEventListener("submit", (event) => {
  event.preventDefault();
  enterApp(document.querySelector("#profile-select").value);
});
document.querySelector("#switch-profile").addEventListener("click", showLogin);
document.querySelector("#new-report").addEventListener("click", () => runSafely(openReportDialog));
document.querySelector("#export-csv").addEventListener("click", () => runSafely(exportCsv));
document.querySelector("#create-record").addEventListener("click", () => runSafely(() => openManageDialog()));
document.querySelector("#report-form").addEventListener("submit", (event) => runSafely(() => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  const reports = getReports();
  const date = new Date();
  const datePart = date.toISOString().slice(0, 10).replaceAll("-", "");
  const sequence = String(reports.filter((report) => report.id.startsWith(`NOV-${datePart}-`)).length + 1).padStart(3, "0");
  const type = getCatalog("types").find((item) => item.title === data.get("type"));
  const description = String(data.get("description")).trim();
  reports.push({
    id: `NOV-${datePart}-${sequence}`,
    type: String(data.get("type")),
    typology: type?.typology || "",
    operation: type?.operations || [],
    actor: String(data.get("actor")),
    organization: String(data.get("organization")).trim(),
    reporter: profiles[activeProfile].name,
    status: type?.requiresResponse === false ? "reporte" : "abierta",
    createdAt: date.toISOString(),
    description,
    messages: [{ author: profiles[activeProfile].name, at: date.toISOString(), text: description }],
  });
  saveReports(reports);
  event.currentTarget.reset();
  elements.reportDialog.close();
  activeStatus = activeProfile === "admin" ? "activas" : "todos";
  elements.status.value = activeStatus;
  reportPage = 1;
  renderReports();
  showNotice("Novedad creada en el almacenamiento local.");
}));
document.querySelector("#report-organization").addEventListener("change", (event) => {
  const organization = getCatalog("organizations").find((item) => item.name === event.target.value);
  if (organization) document.querySelector("#report-form [name=actor]").value = organization.actor;
});

document.querySelectorAll(".metric").forEach((metric) => metric.addEventListener("click", () => runSafely(() => {
  activeStatus = metric.dataset.status;
  adminFilters.states = [];
  document.querySelectorAll("[data-admin-state]").forEach((input) => { input.checked = false; });
  elements.status.value = activeStatus;
  reportPage = 1;
  renderReports();
})));
elements.search.addEventListener("input", () => runSafely(() => {
  reportPage = 1;
  renderReports();
}));
elements.status.addEventListener("change", () => runSafely(() => {
  activeStatus = elements.status.value;
  adminFilters.states = [];
  document.querySelectorAll("[data-admin-state]").forEach((input) => { input.checked = false; });
  reportPage = 1;
  renderReports();
}));
document.querySelector("#apply-admin-filters").addEventListener("click", () => runSafely(() => {
  const from = document.querySelector("#admin-filter-from").value;
  const to = document.querySelector("#admin-filter-to").value;
  if (from && to && from > to) throw new Error("La fecha Desde no puede ser posterior a la fecha Hasta.");
  adminFilters = {
    states: [...document.querySelectorAll("[data-admin-state]:checked")].map((input) => input.dataset.adminState),
    actor: document.querySelector("#admin-filter-actor").value,
    typology: document.querySelector("#admin-filter-typology").value,
    operation: document.querySelector("#admin-filter-operation").value,
    from,
    to,
  };
  reportPage = 1;
  renderReports();
}));
document.querySelector("#clear-admin-filters").addEventListener("click", () => runSafely(() => {
  adminFilters = { states: [], actor: "", typology: "", operation: "", from: "", to: "" };
  document.querySelectorAll("[data-admin-state]").forEach((input) => { input.checked = false; });
  document.querySelector("#admin-filter-actor").value = "";
  document.querySelector("#admin-filter-typology").value = "";
  document.querySelector("#admin-filter-operation").value = "";
  document.querySelector("#admin-filter-from").value = "";
  document.querySelector("#admin-filter-to").value = "";
  elements.search.value = "";
  activeStatus = "activas";
  elements.status.value = activeStatus;
  reportPage = 1;
  renderReports();
}));
elements.rows.addEventListener("click", (event) => {
  const sortButton = event.target.closest("[data-sort]");
  if (sortButton && activeProfile === "admin") {
    runSafely(() => {
      const { sort: key } = sortButton.dataset;
      reportSort = { key, direction: reportSort.key === key && reportSort.direction === "asc" ? "desc" : "asc" };
      reportPage = 1;
      renderReports();
    });
    return;
  }
  const pageButton = event.target.closest("[data-page]");
  if (pageButton && activeProfile === "admin") {
    reportPage = Number(pageButton.dataset.page);
    runSafely(renderReports);
    return;
  }
  const button = event.target.closest("[data-open]");
  if (button) runSafely(() => openDetail(button.dataset.open));
});
document.querySelector("#admin-pagination").addEventListener("click", (event) => {
  const button = event.target.closest("[data-page]");
  if (!button || button.disabled) return;
  runSafely(() => {
    reportPage = Number(button.dataset.page);
    renderReports();
  });
});

elements.detail.addEventListener("submit", (event) => runSafely(() => {
  if (event.target.id !== "reply-form") return;
  event.preventDefault();
  const reports = getReports();
  const report = reports.find((item) => item.id === activeReportId);
  if (!report) throw new Error("No se encontró la novedad.");
  report.messages ||= [];
  report.messages.push({ author: profiles[activeProfile].name, at: new Date().toISOString(), text: String(new FormData(event.target).get("message")).trim() });
  if (report.status === "abierta") report.status = "en_gestion";
  saveReports(reports);
  openDetail(activeReportId);
  renderReports();
}));
elements.detail.addEventListener("change", (event) => runSafely(() => {
  if (event.target.id !== "detail-status") return;
  const reports = getReports();
  const report = reports.find((item) => item.id === activeReportId);
  if (!report) throw new Error("No se encontró la novedad.");
  report.status = event.target.value;
  saveReports(reports);
  openDetail(activeReportId);
  renderReports();
}));

document.querySelectorAll(".main-nav [data-view]").forEach((button) => button.addEventListener("click", () => runSafely(() => {
  if (button.dataset.view === "admin-view" && activeProfile !== "admin") throw new Error("Esta vista solo está disponible en el perfil de demostración administrador.");
  document.querySelectorAll(".app-page").forEach((page) => { page.hidden = page.id !== button.dataset.view; });
  document.querySelectorAll(".main-nav [data-view]").forEach((item) => item.classList.toggle("is-current", item === button));
  if (button.dataset.view === "admin-view") renderAdmin();
})));
document.querySelectorAll(".admin-tab").forEach((button) => button.addEventListener("click", () => runSafely(() => {
  activeResource = button.dataset.resource;
  document.querySelectorAll(".admin-tab").forEach((tab) => tab.classList.toggle("is-current", tab === button));
  renderAdmin();
})));
elements.adminTable.addEventListener("click", (event) => runSafely(() => {
  const button = event.target.closest("[data-edit], [data-toggle], [data-delete]");
  if (!button) return;
  if (button.dataset.edit) openManageDialog(button.dataset.edit);
  else if (button.dataset.toggle) toggleRecord(button.dataset.toggle);
  else deleteRecord(button.dataset.delete);
}));
elements.manageForm.addEventListener("submit", (event) => runSafely(() => saveManagedRecord(event)));

document.addEventListener("click", (event) => {
  const closeButton = event.target.closest("[data-close]");
  if (closeButton) document.getElementById(closeButton.dataset.close).close();
});
document.querySelector("#reset-demo").addEventListener("click", () => runSafely(() => {
  if (!window.confirm("Se eliminarán los cambios guardados en este navegador y se restaurarán los datos iniciales. ¿Continuar?")) return;
  for (const name of ["reports", ...Object.keys(defaultCatalogs)]) localStorage.removeItem(storeKey(name));
  renderReports();
  if (activeProfile === "admin") renderAdmin();
  showNotice("La demo se restableció con los datos iniciales.");
}));

try {
  const rememberedProfile = sessionStorage.getItem(SESSION_KEY);
  if (rememberedProfile && profiles[rememberedProfile]) enterApp(rememberedProfile);
} catch {
  showNotice("No se pudo recuperar la sesión temporal; selecciona un perfil para continuar.", true);
}
