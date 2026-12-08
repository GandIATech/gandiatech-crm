const root = document.getElementById("share-root");
const brandLabel = document.querySelector("[data-brand]");
const footerBrand = document.querySelector("[data-footer-brand]");
const refreshButton = document.querySelector("[data-refresh]");
const refreshLabel = document.querySelector("[data-refresh-label]");
const notice = document.querySelector("[data-share-notice]");
let loading = false;
let hasContent = false;
const dateFormatter = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", year: "numeric" });
const dateTimeFormatter = new Intl.DateTimeFormat("es-ES", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const PROJECT_STATUS = {
  planificado: { label: "Planificado", background: "#F1EFEA", color: "#5E6472" },
  en_progreso: { label: "En progreso", background: "#DCEBFF", color: "#1E4C82" },
  en_pausa: { label: "En pausa", background: "#F4EBDC", color: "#8A5A00" },
  completado: { label: "Completado", background: "#D9F2E4", color: "#1C6B45" },
  cancelado: { label: "Cancelado", background: "#FFE6DE", color: "#C7381A" },
};

const TASK_STATUS = {
  pendiente: { label: "Pendiente", className: "pending" },
  en_progreso: { label: "En progreso", className: "progress" },
  completada: { label: "Completada", className: "done" },
};

function esc(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function dateOnly(value) {
  if (!value) return "";
  const date = new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? String(value) : dateFormatter.format(date);
}

function dateTime(value) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : dateTimeFormatter.format(date);
}

function initials(name) {
  return String(name || "")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("") || "GT";
}

function renderError(message) {
  if (brandLabel) brandLabel.textContent = "Seguimiento de proyecto";
  if (footerBrand) footerBrand.textContent = "";
  root.innerHTML = `
    <section class="panel error-card">
      <div class="error-icon" aria-hidden="true">!</div>
      <h1>No podemos mostrar este proyecto</h1>
      <p>${esc(message || "El enlace no es válido o ha dejado de estar disponible.")}</p>
    </section>`;
}

function phaseRow(task) {
  const status = TASK_STATUS[task.status] ?? { label: task.status, className: "pending" };
  const done = task.status === "completada";
  const active = task.status === "en_progreso";
  const icon = done
    ? '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>'
    : active
      ? '<span style="width:6px;height:6px;border-radius:50%;background:currentColor" aria-hidden="true"></span>'
      : "";
  const dateLabel = done
    ? task.completed_at
      ? `Completada el ${dateOnly(task.completed_at.slice(0, 10))}`
      : "Completada"
    : task.due_date
      ? `Entrega prevista: ${dateOnly(task.due_date)}`
      : "Sin fecha prevista";
  return `
    <div class="phase ${done ? "done" : ""}">
      <span class="phase-icon ${done ? "done" : active ? "active" : ""}">${icon}</span>
      <div class="phase-body">
        <p class="phase-title">${esc(task.title)}</p>
        <p class="phase-meta">
          <span class="phase-status ${status.className}">${esc(status.label)}</span>
          <span>${esc(dateLabel)}</span>
        </p>
      </div>
    </div>`;
}

function commentRow(comment) {
  return `
    <article class="comment">
      <span class="comment-avatar" aria-hidden="true">${esc(initials(comment.author_name))}</span>
      <div class="comment-body">
        <div class="comment-top">
          <p class="comment-author">${esc(comment.author_name || "Equipo")}</p>
          <span class="comment-date">${esc(dateTime(comment.created_at))}</span>
        </div>
        <p class="comment-text">${esc(comment.body)}</p>
      </div>
    </article>`;
}

function render(data) {
  const project = data.project ?? {};
  const tasks = Array.isArray(data.tasks) ? data.tasks : [];
  const comments = Array.isArray(data.comments) ? data.comments : [];
  const brand = data.brand ?? {};
  const status = PROJECT_STATUS[project.status] ?? {
    label: project.status || "Sin estado",
    background: "#F1EFEA",
    color: "#5E6472",
  };
  const doneTasks = tasks.filter((task) => task.status === "completada");
  const pendingTasks = tasks.filter((task) => task.status !== "completada");
  const progress = Math.max(0, Math.min(100, Number(project.progress) || 0));
  const clientParts = [project.client_company, project.client_name].filter(Boolean);
  const clientLine = clientParts.filter((value, index, values) => values.indexOf(value) === index).join(" · ");
  const subtitle = [
    clientLine ? `Cliente: ${clientLine}` : "",
    project.owner_name ? `Responsable: ${project.owner_name}` : "",
  ].filter(Boolean).join(" · ");

  const appName = brand.app_name || "GandiaTech CRM";
  const companyName = brand.company_name || appName;
  document.title = `${project.name || "Proyecto"} · Seguimiento`;
  if (brandLabel) brandLabel.textContent = appName;
  if (footerBrand) footerBrand.textContent = `Seguimiento gestionado por ${companyName}`;

  root.innerHTML = `
    <section class="panel hero">
      <div class="hero-top">
        <div>
          <p class="eyebrow">Seguimiento del proyecto</p>
          <h1>${esc(project.name || "Proyecto")}</h1>
          ${subtitle ? `<p class="hero-sub">${esc(subtitle)}</p>` : ""}
        </div>
        <span class="status-badge" style="background:${status.background};color:${status.color}">
          <span class="status-dot" aria-hidden="true"></span>${esc(status.label)}
        </span>
      </div>

      <div class="progress-wrap">
        <div class="progress-copy">
          <p>Avance del proyecto</p>
          <strong>${progress}%</strong>
        </div>
        <div class="progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progress}" aria-label="Avance del proyecto">
          <span class="progress-fill" style="width:${progress}%"></span>
        </div>
        <p class="progress-note">${esc(project.tasks_done || 0)} de ${esc(project.tasks_total || 0)} fases completadas${project.updated_at ? ` · Actualizado el ${esc(dateTime(project.updated_at))}` : ""}</p>
      </div>

      <div class="metrics">
        <div class="metric">
          <p class="metric-label">Estado</p>
          <p class="metric-value">${esc(status.label)}</p>
        </div>
        <div class="metric">
          <p class="metric-label">Fases</p>
          <p class="metric-value">${esc(project.tasks_done || 0)} / ${esc(project.tasks_total || 0)}</p>
        </div>
        <div class="metric">
          <p class="metric-label">Inicio</p>
          <p class="metric-value">${esc(project.start_date ? dateOnly(project.start_date) : "Sin fecha")}</p>
        </div>
        <div class="metric">
          <p class="metric-label">Entrega prevista</p>
          <p class="metric-value">${esc(project.end_date ? dateOnly(project.end_date) : "Sin fecha")}</p>
        </div>
      </div>

      ${project.description ? `<p class="description">${esc(project.description)}</p>` : ""}
    </section>

    <section class="panel section">
      <div class="section-head">
        <div>
          <h2>Fases del proyecto</h2>
          <p>Lo que ya está cerrado y lo que queda por delante.</p>
        </div>
        <span class="count" aria-label="${tasks.length} fases">${tasks.length}</span>
      </div>
      <div class="phases-grid">
        <div class="phase-card">
          <h3><span aria-hidden="true">✓</span> Completadas <span class="count">${doneTasks.length}</span></h3>
          <div class="phase-list">
            ${doneTasks.length ? doneTasks.map(phaseRow).join("") : '<p class="empty">Todavía no hay fases completadas.</p>'}
          </div>
        </div>
        <div class="phase-card">
          <h3><span aria-hidden="true">•</span> Pendientes <span class="count">${pendingTasks.length}</span></h3>
          <div class="phase-list">
            ${pendingTasks.length ? pendingTasks.map(phaseRow).join("") : '<p class="empty">No quedan fases pendientes.</p>'}
          </div>
        </div>
      </div>
    </section>

    <section class="panel section">
      <div class="section-head">
        <div>
          <h2>Comentarios y seguimiento</h2>
          <p>Novedades y decisiones compartidas por el equipo.</p>
        </div>
        <span class="count" aria-label="${comments.length} comentarios">${comments.length}</span>
      </div>
      <div class="comments">
        ${comments.length ? comments.map(commentRow).join("") : '<p class="empty">Todavía no hay comentarios publicados.</p>'}
      </div>
    </section>`;
}

function setLoading(value) {
  loading = value;
  if (!refreshButton) return;
  refreshButton.disabled = value;
  refreshButton.setAttribute("aria-busy", value ? "true" : "false");
  if (refreshLabel) {
    refreshLabel.textContent = value ? (hasContent ? "Actualizando…" : "Cargando…") : "Actualizar";
  }
}

function clearNotice() {
  if (!notice) return;
  notice.hidden = true;
  notice.textContent = "";
}

function showNotice(message) {
  if (!notice) return;
  notice.textContent = message;
  notice.hidden = false;
}

async function load() {
  if (loading) return;
  const token = new URLSearchParams(window.location.search).get("token") || "";
  if (!/^[a-f0-9]{32,64}$/i.test(token)) {
    setLoading(false);
    renderError("El enlace no es válido o está incompleto.");
    return;
  }

  clearNotice();
  setLoading(true);
  try {
    const response = await fetch(`../../api/share/${encodeURIComponent(token)}`, {
      headers: { Accept: "application/json" },
      credentials: "omit",
      cache: "no-store",
    });
    let payload = null;
    try {
      payload = await response.json();
    } catch (error) {
      payload = null;
    }
    if (!response.ok || !payload?.ok) {
      const message = payload?.error?.message || "El enlace no es válido o ha dejado de estar disponible.";
      if (hasContent) {
        showNotice(message);
      } else {
        renderError(message);
      }
      return;
    }
    render(payload.data);
    hasContent = true;
  } catch (error) {
    const message = "No se pudo actualizar el seguimiento. Comprueba tu conexión e inténtalo de nuevo.";
    if (hasContent) {
      showNotice(message);
    } else {
      renderError(message);
    }
  } finally {
    setLoading(false);
  }
}

refreshButton?.addEventListener("click", () => {
  void load();
});

load();
