import { o as openModal, l as toast, n as confirmDialog, a as esc, t as avatar } from "./ui.CJdB5Grl.js";
import { i as money, t as formatDate, u as relativeTime } from "./format.BIwoWcf9.js";
import { boot, currentUser, mountAttachments, observeDialogs, request } from "./crm-extras.js";
import { t as openTaskForm } from "./task-form.DUqiWS-b.js";

let templates = null;
let meta = null;
let activeProject = null;

function progressHint(project) {
  if (!project) return "";
  const total = Number(project.tasks_total) || 0;
  const done = Number(project.tasks_done) || 0;
  return project.progress_mode === "auto"
    ? `Calculado por tareas: ${done} de ${total} completadas.`
    : "Avance manual: el proyecto no tiene tareas.";
}

function localToday() {
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  return now.toISOString().slice(0, 10);
}

async function loadTemplates() {
  if (!templates) {
    templates = await request("/task-templates")
      .then((response) => response.data)
      .catch(() => []);
  }
  return templates;
}

async function loadMeta() {
  if (!meta) {
    meta = await request("/meta")
      .then((response) => response.data)
      .catch(() => ({ users: [] }));
  }
  return meta;
}

function hours(value) {
  const number = Number(value) || 0;
  return `${number.toLocaleString("es-ES", { maximumFractionDigits: 2 })} h`;
}

function metric(label, value, tone = "") {
  return `
    <div class="rounded-xl border border-line bg-white px-3 py-2.5">
      <p class="text-[10px] font-bold uppercase tracking-[0.08em] text-muted">${label}</p>
      <p class="mt-1 text-[14px] font-bold tabular-nums ${tone}">${value}</p>
    </div>`;
}

function renderProfitability(container, time) {
  const budgeted = Number(time.budgeted_hours) || 0;
  const logged = Number(time.hours_logged) || 0;
  const percent = budgeted > 0 ? Math.min(100, Math.round((logged / budgeted) * 100)) : 0;
  const deviation = Number(time.cost_deviation) || 0;
  const deviationTone = deviation < 0 ? "text-red-600" : "text-ink";
  container.innerHTML = `
    <div class="rounded-2xl border border-line bg-cream/50 p-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 class="font-display text-base font-bold">Rentabilidad</h3>
          <p class="mt-0.5 text-[11px] text-muted">Horas presupuestadas frente a horas reales y coste de desarrollo.</p>
        </div>
        <span class="badge ${budgeted > 0 && logged > budgeted ? "bg-red-50 text-red-600" : "bg-mint/60 text-ink"}">
          ${budgeted > 0 ? `${percent}% consumido` : "Sin presupuesto de horas"}
        </span>
      </div>
      <div class="mt-3 grid gap-2" style="grid-template-columns:repeat(2,minmax(0,1fr))">
        ${metric("Horas reales", hours(logged))}
        ${metric("Horas presupuestadas", budgeted > 0 ? hours(budgeted) : "—")}
        ${metric("Coste real", Number(time.hourly_rate) > 0 ? money(time.labor_cost) : "Sin tarifa")}
        ${metric("Desviación coste", Number(time.hourly_rate) > 0 ? money(deviation) : "—", deviationTone)}
      </div>
      ${
        budgeted > 0
          ? `<div class="mt-3">
              <div class="h-2 overflow-hidden rounded-full bg-line/70"><span class="block h-full rounded-full ${logged > budgeted ? "bg-red-500" : "bg-accent"}" style="width:${percent}%"></span></div>
              <p class="mt-1.5 text-[10px] text-muted">${hours(Math.max(0, budgeted - logged))} disponibles · tarifa ${Number(time.hourly_rate) > 0 ? money(time.hourly_rate) + "/h" : "no definida"}</p>
            </div>`
          : ""
      }
    </div>`;
}

function timeEntryRow(entry, onDelete, onEdit) {
  const canDelete =
    currentUser()?.role === "admin" || Number(entry.user_id) === Number(currentUser()?.id);
  const row = document.createElement("div");
  row.className = "flex items-start gap-3 rounded-xl border border-line px-3 py-2.5";
  row.innerHTML = `
    ${avatar(entry.user_name || "Sistema", entry.avatar_color || "#5E6472", 28)}
    <div class="min-w-0 flex-1">
      <p class="text-[12.5px] font-semibold">${esc(entry.user_name || "Sistema")} <span class="font-normal text-muted">· ${hours(entry.hours)}</span></p>
      <p class="truncate text-[11px] text-muted">${esc(entry.description || entry.task_title || "Sin descripción")}</p>
      <p class="mt-0.5 text-[10px] text-muted/70">${esc(formatDate(entry.date))} · ${esc(relativeTime(entry.created_at))}</p>
    </div>
    ${canDelete ? '<button type="button" class="icon-btn h-7 w-7" data-time-edit aria-label="Editar imputación"><svg class="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21.17 6.83a2.83 2.83 0 0 0-4-4L3 16.83V21h4.17Z"/><path d="m15 5 4 4"/></svg></button><button type="button" class="icon-btn h-7 w-7 hover:border-red-200 hover:text-red-600" data-time-delete aria-label="Eliminar imputación"><svg class="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg></button>' : ""}
    ${entry.task_title ? `<span class="badge bg-sand text-[9px] text-[#8A5A00]">${esc(entry.task_title)}</span>` : ""}`;
  row.querySelector("[data-time-delete]")?.addEventListener("click", () => onDelete(entry));
  row.querySelector("[data-time-edit]")?.addEventListener("click", () => onEdit(entry));
  return row;
}

const TASK_PRIORITY = { baja: "Baja", media: "Media", alta: "Alta" };

function projectTaskRow(task, refresh) {
  const done = task.status === "completada";
  const overdue = task.due_date && task.due_date < localToday() && !done;
  const row = document.createElement("div");
  row.className = `flex items-center gap-2.5 rounded-xl border border-line px-2.5 py-2 ${done ? "bg-cream/40" : "bg-white"}`;
  row.dataset.taskId = String(task.id);
  row.innerHTML = `
    <button type="button" data-project-task-toggle class="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${done ? "border-emerald-500 bg-emerald-500 text-white" : "border-line text-transparent hover:border-accent hover:text-accent"}" aria-label="${done ? "Reabrir tarea" : "Cerrar tarea"}">
      <svg class="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
    </button>
    <div class="min-w-0 flex-1">
      <p class="truncate text-[12.5px] font-semibold ${done ? "text-muted line-through" : ""}">${esc(task.title)}</p>
      <p class="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10.5px] text-muted">
        <span class="${overdue ? "font-semibold text-red-600" : ""}">${esc(task.due_date ? formatDate(task.due_date) : "Sin fecha")}</span>
        <span class="text-muted/50">·</span>
        <span>${esc(TASK_PRIORITY[task.priority] ?? task.priority ?? "Media")}</span>
        <span class="text-muted/50">·</span>
        <span>${esc(task.assigned_name || "Sin asignar")}</span>
      </p>
    </div>
    <button type="button" data-project-task-edit class="icon-btn h-7 w-7 shrink-0" aria-label="Editar tarea">
      <svg class="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21.17 6.83a2.83 2.83 0 0 0-4-4L3 16.83V21h4.17Z"/><path d="m15 5 4 4"/></svg>
    </button>`;

  row.querySelector("[data-project-task-toggle]")?.addEventListener("click", async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      await request(`/tasks/${task.id}`, {
        method: "PATCH",
        body: { status: done ? "pendiente" : "completada" },
      });
      toast(done ? "Tarea reabierta." : "Tarea cerrada.");
      await refresh();
    } catch (error) {
      toast(error.message, "error");
      button.disabled = false;
    }
  });

  row.querySelector("[data-project-task-edit]")?.addEventListener("click", () => {
    openTaskForm({ task, projectId: task.project_id, lockProject: true, onSaved: refresh });
  });

  return row;
}

async function openTemplateGenerator(projectId, onSaved) {
  const rows = await loadTemplates();
  if (!rows.length) {
    toast("No hay plantillas de tareas disponibles.", "error");
    return;
  }

  openModal({
    title: "Generar tareas desde plantilla",
    subtitle: "Se añadirán al proyecto las tareas de la plantilla elegida, con sus fechas relativas.",
    width: "min(94vw, 520px)",
    body: `
      <form id="project-template-form" class="space-y-4">
        <div>
          <label class="field-label" for="project-template-select">Plantilla</label>
          <select id="project-template-select" name="template_id" class="select" required>
            ${rows.map((template) => `<option value="${template.id}">${esc(template.name)} (${template.items_count} tareas)</option>`).join("")}
          </select>
        </div>
      </form>`,
    footer: `
      <button type="button" class="btn btn-secondary" data-cancel>Cancelar</button>
      <button type="submit" form="project-template-form" class="btn btn-primary" data-generate>Generar tareas</button>`,
    onMount: (element) => {
      element.querySelector("[data-cancel]")?.addEventListener("click", () => element.close());
      element.querySelector("#project-template-form")?.addEventListener("submit", async (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const submit = element.querySelector("[data-generate]");
        const data = new FormData(form);
        if (submit) {
          submit.disabled = true;
          submit.textContent = "Generando…";
        }
        try {
          const result = await request(`/projects/${projectId}/tasks-from-template`, {
            method: "POST",
            body: { template_id: data.get("template_id") },
          });
          const created = Number(result.data.created) || 0;
          toast(created === 1 ? "Se ha generado 1 tarea." : `Se han generado ${created} tareas.`);
          element.close();
          await onSaved?.();
        } catch (error) {
          toast(error.message, "error");
          if (submit) {
            submit.disabled = false;
            submit.textContent = "Generar tareas";
          }
        }
      });
    },
  });
}

function projectCommentRow(comment) {
  const visible = Number(comment.client_visible) === 1;
  const row = document.createElement("div");
  row.className = "rounded-xl border border-line bg-white px-3 py-2.5";
  row.innerHTML = `
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div class="flex min-w-0 items-center gap-2">
        <p class="truncate text-[12px] font-semibold">${esc(comment.author_name || comment.user_name || "Equipo")}</p>
        <span class="badge ${visible ? "bg-mint/60 text-[#1C6B45]" : "bg-cream text-muted"}">${visible ? "Visible para el cliente" : "Interno"}</span>
      </div>
      <span class="text-[10px] text-muted">${esc(relativeTime(comment.created_at))}</span>
    </div>
    <p class="mt-1.5 whitespace-pre-line text-[12px] leading-relaxed text-ink/80">${esc(comment.body)}</p>`;
  return row;
}

async function openShareDialog(projectId) {
  const dialog = openModal({
    title: "Compartir proyecto",
    subtitle: "Genera un enlace privado para que el cliente consulte el estado, las fases y los comentarios.",
    width: "min(94vw, 560px)",
    body: `
      <div data-share-loading class="rounded-xl border border-dashed border-line px-4 py-5 text-center text-[12px] text-muted">Cargando enlace…</div>
      <div data-share-empty class="hidden space-y-3">
        <div class="rounded-2xl border border-line bg-cream/50 p-4">
          <p class="text-[12px] font-semibold">Enlace de seguimiento para el cliente</p>
          <p class="mt-1 text-[11px] leading-relaxed text-muted">El cliente podrá ver el estado del proyecto, las fases completadas y pendientes y los comentarios marcados como visibles. No necesitará iniciar sesión.</p>
        </div>
        <button type="button" class="btn btn-primary w-full" data-share-create>Crear enlace de seguimiento</button>
      </div>
      <div data-share-active class="hidden space-y-3">
        <div>
          <label class="field-label" for="project-share-url">Enlace para el cliente</label>
          <div class="flex gap-2">
            <input id="project-share-url" class="input font-mono text-[11px]" readonly data-share-url />
            <button type="button" class="btn btn-secondary shrink-0" data-share-copy>Copiar</button>
          </div>
        </div>
        <p class="rounded-xl border border-line bg-cream/50 px-3 py-2.5 text-[11px] leading-relaxed text-muted">Cualquier persona con este enlace podrá consultar el proyecto en modo lectura. No incluye presupuesto, horas ni datos internos.</p>
        <div class="flex flex-wrap gap-2">
          <button type="button" class="btn btn-secondary btn-sm" data-share-rotate>Renovar enlace</button>
          <button type="button" class="btn btn-secondary btn-sm text-red-600" data-share-revoke>Desactivar enlace</button>
        </div>
      </div>
      <p class="hidden rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-[12px] text-red-700" data-share-error role="alert"></p>`,
    footer: `<button type="button" class="btn btn-secondary" data-cancel>Cerrar</button>`,
    onMount: (element) => {
      element.querySelector("[data-cancel]")?.addEventListener("click", () => element.close());
      const loading = element.querySelector("[data-share-loading]");
      const empty = element.querySelector("[data-share-empty]");
      const active = element.querySelector("[data-share-active]");
      const urlInput = element.querySelector("[data-share-url]");
      const errorBox = element.querySelector("[data-share-error]");
      const createButton = element.querySelector("[data-share-create]");

      const showError = (message) => {
        if (errorBox) {
          errorBox.textContent = message;
          errorBox.classList.remove("hidden");
        }
      };
      const render = (data) => {
        loading?.classList.add("hidden");
        errorBox?.classList.add("hidden");
        empty?.classList.toggle("hidden", Boolean(data.enabled));
        active?.classList.toggle("hidden", !data.enabled);
        if (urlInput && data.url) urlInput.value = data.url;
      };
      const load = async () => {
        try {
          const result = await request(`/projects/${projectId}/share`);
          render(result.data);
        } catch (error) {
          loading?.classList.add("hidden");
          showError(error.message);
        }
      };
      const create = async (rotate = false) => {
        if (rotate && !(await confirmDialog({ title: "Renovar enlace", message: "El enlace anterior dejará de funcionar. ¿Quieres generar uno nuevo?", confirmLabel: "Renovar enlace", danger: false }))) return;
        try {
          const result = await request(`/projects/${projectId}/share`, {
            method: "POST",
            body: { rotate },
          });
          render(result.data);
          toast(rotate ? "Enlace renovado." : "Enlace creado. Ya puedes compartirlo.");
        } catch (error) {
          showError(error.message);
        }
      };
      createButton?.addEventListener("click", () => create(false));
      element.querySelector("[data-share-rotate]")?.addEventListener("click", () => create(true));
      element.querySelector("[data-share-revoke]")?.addEventListener("click", async () => {
        if (!(await confirmDialog({ title: "Desactivar enlace", message: "El enlace dejará de funcionar inmediatamente para el cliente.", confirmLabel: "Desactivar" }))) return;
        try {
          const result = await request(`/projects/${projectId}/share`, { method: "DELETE" });
          render(result.data);
          toast("Enlace desactivado.");
        } catch (error) {
          showError(error.message);
        }
      });
      element.querySelector("[data-share-copy]")?.addEventListener("click", async () => {
        if (!urlInput?.value) return;
        try {
          await navigator.clipboard.writeText(urlInput.value);
        } catch (error) {
          urlInput.select();
          document.execCommand("copy");
        }
        toast("Enlace copiado.");
      });

      load();
    },
  });

  return dialog;
}

function enhanceProjectDialog(dialog) {
  const marker = dialog.querySelector("[data-project-id]");
  if (!marker || dialog.dataset.projectExtras) return;
  dialog.dataset.projectExtras = "1";
  const projectId = Number(marker.dataset.projectId);
  if (!projectId) return;

  const body = dialog.querySelectorAll(".dialog-panel > div")[1];
  if (!body) return;
  const tasksHeading = Array.from(body.querySelectorAll("h3")).find((heading) =>
    heading.textContent.trim().startsWith("Tareas")
  );
  const tasksBlock = tasksHeading?.parentElement ?? null;

  const tasksSection = document.createElement("section");
  tasksSection.className = "mt-6 rounded-2xl border border-line p-4";
  tasksSection.innerHTML = `
    <div class="flex flex-wrap items-start justify-between gap-2">
      <div>
        <h3 class="font-display text-base font-bold">Tareas del proyecto <span class="font-sans text-[11px] font-semibold text-muted" data-project-task-count></span></h3>
        <p class="mt-0.5 text-[11px] text-muted">Estas tareas se gestionan aquí, dentro del proyecto, y no aparecen en el menú Tareas.</p>
      </div>
      <div class="flex flex-wrap gap-2">
        <button type="button" class="btn btn-secondary btn-sm" data-project-template>Generar desde plantilla</button>
        <button type="button" class="btn btn-primary btn-sm" data-project-task-add>Añadir tarea</button>
      </div>
    </div>
    <div class="mt-3 space-y-1.5" data-project-task-list>
      <p class="rounded-xl border border-dashed border-line px-3 py-3 text-[12px] text-muted">Cargando tareas…</p>
    </div>`;

  const commentsSection = document.createElement("section");
  commentsSection.className = "mt-6 rounded-2xl border border-line p-4";
  commentsSection.innerHTML = `
    <div>
      <h3 class="font-display text-base font-bold">Comentarios y seguimiento</h3>
      <p class="mt-0.5 text-[11px] text-muted">Añade novedades para el equipo o para el cliente. Solo las marcadas como visibles aparecen en el enlace de seguimiento.</p>
    </div>
    <div class="mt-3 space-y-2" data-project-comments-list>
      <p class="rounded-xl border border-dashed border-line px-3 py-3 text-[12px] text-muted">Cargando comentarios…</p>
    </div>
    <form class="mt-3 space-y-2" data-project-comment-form>
      <textarea name="body" class="textarea" rows="2" maxlength="2000" placeholder="Añade una novedad, una decisión o el siguiente hito…" required></textarea>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <label class="flex items-center gap-2 text-[11px] text-muted">
          <input type="checkbox" name="client_visible" checked class="h-4 w-4 accent-[#FF5A36]" />
          Visible para el cliente
        </label>
        <button type="submit" class="btn btn-primary btn-sm">Publicar comentario</button>
      </div>
    </form>`;

  const extras = document.createElement("div");
  extras.className = "mt-6 space-y-4";
  extras.innerHTML = `
    <div data-profitability></div>
    <div class="rounded-2xl border border-line p-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 class="font-display text-base font-bold">Horas imputadas</h3>
          <p class="mt-0.5 text-[11px] text-muted">Registra el tiempo dedicado para calcular la rentabilidad.</p>
        </div>
      </div>
      <form class="mt-3 grid gap-3 sm:grid-cols-2" data-time-form>
        <div>
          <label class="field-label">Fecha</label>
          <input name="date" type="date" class="input" value="${localToday()}" required />
        </div>
        <div>
          <label class="field-label">Horas</label>
          <input name="hours" type="number" min="0.25" max="24" step="0.25" class="input" placeholder="1.5" required />
        </div>
        <div data-time-user-wrap class="hidden">
          <label class="field-label">Usuario</label>
          <select name="user_id" class="select"></select>
        </div>
        <div class="flex items-end">
          <button type="submit" class="btn btn-primary w-full">Imputar</button>
        </div>
        <div class="sm:col-span-2">
          <label class="field-label">Descripción</label>
          <input name="description" class="input" maxlength="300" placeholder="Qué se ha hecho en este tiempo" />
        </div>
      </form>
      <div class="mt-3 space-y-2" data-time-list>
        <p class="text-[12px] text-muted">Cargando horas…</p>
      </div>
    </div>`;

  if (tasksBlock) {
    tasksBlock.replaceWith(tasksSection);
    tasksSection.after(commentsSection);
    commentsSection.after(extras);
  } else {
    body.appendChild(tasksSection);
    body.appendChild(commentsSection);
    body.appendChild(extras);
  }

  const taskList = tasksSection.querySelector("[data-project-task-list]");
  const taskCount = tasksSection.querySelector("[data-project-task-count]");
  const commentList = commentsSection.querySelector("[data-project-comments-list]");
  const commentForm = commentsSection.querySelector("[data-project-comment-form]");
  const addTask = () => {
    openTaskForm({
      projectId,
      assignedTo: activeProject?.owner_id,
      leadId: activeProject?.lead_id,
      lockProject: true,
      onSaved: refresh,
    });
  };
  tasksSection.querySelector("[data-project-task-add]")?.addEventListener("click", addTask);
  tasksSection.querySelector("[data-project-template]")?.addEventListener("click", () => {
    openTemplateGenerator(projectId, refresh);
  });

  const footerAdd = dialog.querySelector("[data-add-task-footer]");
  if (footerAdd) {
    const replacement = footerAdd.cloneNode(true);
    footerAdd.replaceWith(replacement);
    replacement.addEventListener("click", addTask);
  }

  const editDetail = dialog.querySelector("[data-edit-detail]");
  const shareButton = document.createElement("button");
  shareButton.type = "button";
  shareButton.className = "btn btn-secondary";
  shareButton.textContent = "Compartir";
  shareButton.addEventListener("click", () => openShareDialog(projectId));
  if (editDetail) {
    editDetail.before(shareButton);
  } else {
    footerAdd?.parentElement?.appendChild(shareButton);
  }

  commentForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submit = commentForm.querySelector('[type="submit"]');
    const data = new FormData(commentForm);
    const body = String(data.get("body") ?? "").trim();
    if (!body) return;
    submit.disabled = true;
    try {
      await request(`/projects/${projectId}/comments`, {
        method: "POST",
        body: { body, client_visible: data.get("client_visible") === "on" },
      });
      commentForm.reset();
      const visible = commentForm.querySelector('[name="client_visible"]');
      if (visible) visible.checked = true;
      toast("Comentario publicado.");
      await refresh();
    } catch (error) {
      toast(error.message, "error");
    } finally {
      submit.disabled = false;
    }
  });

  const profitBox = extras.querySelector("[data-profitability]");
  const timeForm = extras.querySelector("[data-time-form]");
  const timeList = extras.querySelector("[data-time-list]");
  const userSelect = extras.querySelector('[name="user_id"]');

  const refresh = async () => {
    try {
      const data = await request(`/projects/${projectId}`);
      activeProject = data.data.project ?? null;
      const time = data.data.time ?? {};
      const progress = Number(activeProject?.progress) || 0;
      const progressLabel = Array.from(body.querySelectorAll("span")).find(
        (label) => label.textContent.trim() === "Avance del proyecto"
      );
      const progressBlock = progressLabel?.parentElement?.parentElement;
      if (progressBlock) {
        const percentLabel = progressLabel?.nextElementSibling;
        if (percentLabel) percentLabel.textContent = `${progress}%`;
        const progressBar = progressBlock.querySelector('[style*="width"]');
        if (progressBar) progressBar.style.width = `${progress}%`;
        progressBlock.querySelector("[data-progress-mode]")?.remove();
        const hint = document.createElement("p");
        hint.className = "mt-1.5 text-[10px] text-muted";
        hint.dataset.progressMode = "1";
        hint.textContent = progressHint(activeProject);
        progressBlock.appendChild(hint);
      }

      const projectTasks = data.data.tasks ?? [];
      if (taskCount) {
        taskCount.textContent = `(${Number(activeProject?.tasks_done) || 0}/${Number(activeProject?.tasks_total) || 0})`;
      }
      taskList.innerHTML = "";
      if (projectTasks.length === 0) {
        taskList.innerHTML = '<p class="rounded-xl border border-dashed border-line px-3 py-3 text-[12px] text-muted">Sin tareas asociadas todavía. Añade una o genera las de una plantilla.</p>';
      } else {
        projectTasks.forEach((task) => taskList.appendChild(projectTaskRow(task, refresh)));
      }

      const comments = data.data.comments ?? [];
      commentList.innerHTML = "";
      if (comments.length === 0) {
        commentList.innerHTML = '<p class="rounded-xl border border-dashed border-line px-3 py-3 text-[12px] text-muted">Todavía no hay comentarios. Añade el primero para iniciar el seguimiento.</p>';
      } else {
        comments.forEach((comment) => commentList.appendChild(projectCommentRow(comment)));
      }

      renderProfitability(profitBox, time);
      const entries = data.data.time_entries ?? [];
      timeList.innerHTML = "";
      if (entries.length === 0) {
        timeList.innerHTML = '<p class="rounded-xl border border-dashed border-line px-3 py-3 text-[12px] text-muted">Sin horas imputadas todavía.</p>';
      } else {
        entries.forEach((entry) => {
          timeList.appendChild(
            timeEntryRow(
              entry,
              async (item) => {
                if (!(await confirmDialog({ title: "Eliminar imputación", message: `Se eliminarán ${hours(item.hours)} del proyecto.`, confirmLabel: "Eliminar" }))) return;
                try {
                  await request(`/time-entries/${item.id}`, { method: "DELETE" });
                  toast("Imputación eliminada.");
                  await refresh();
                } catch (error) {
                  toast(error.message, "error");
                }
              },
              (item) => {
                openModal({
                  title: "Editar horas",
                  subtitle: `Imputación de ${item.user_name || "usuario"}`,
                  width: "min(94vw, 460px)",
                  body: `<form id="time-edit-form" class="space-y-4">
                    <div class="grid gap-4 sm:grid-cols-2">
                      <div><label class="field-label" for="time-edit-date">Fecha</label><input id="time-edit-date" name="date" type="date" class="input" value="${esc(item.date)}" required /></div>
                      <div><label class="field-label" for="time-edit-hours">Horas</label><input id="time-edit-hours" name="hours" type="number" min="0.25" max="24" step="0.25" class="input" value="${Number(item.hours)}" required /></div>
                    </div>
                    <div><label class="field-label" for="time-edit-description">Descripción</label><input id="time-edit-description" name="description" class="input" maxlength="300" value="${esc(item.description || "")}" /></div>
                  </form>`,
                  footer: `<button type="button" class="btn btn-secondary" data-cancel>Cancelar</button><button type="submit" form="time-edit-form" class="btn btn-primary">Guardar cambios</button>`,
                  onMount: (dialog) => {
                    dialog.querySelector("[data-cancel]")?.addEventListener("click", () => dialog.close());
                    dialog.querySelector("#time-edit-form")?.addEventListener("submit", async (event) => {
                      event.preventDefault();
                      const form = event.currentTarget;
                      const data = new FormData(form);
                      const submit = dialog.querySelector('[type="submit"]');
                      if (submit) submit.disabled = true;
                      try {
                        await request(`/time-entries/${item.id}`, {
                          method: "PATCH",
                          body: { date: data.get("date"), hours: data.get("hours"), description: data.get("description") },
                        });
                        toast("Imputación actualizada.");
                        dialog.close();
                        await refresh();
                      } catch (error) {
                        toast(error.message, "error");
                      } finally {
                        if (submit) submit.disabled = false;
                      }
                    });
                  },
                });
              }
            )
          );
        });
      }
    } catch (error) {
      profitBox.innerHTML = `<p class="text-[12px] text-red-600">${esc(error.message)}</p>`;
      timeList.innerHTML = "";
    }
  };

  timeForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submit = timeForm.querySelector('[type="submit"]');
    const data = new FormData(timeForm);
    submit.disabled = true;
    try {
      await request("/time-entries", {
        method: "POST",
        body: {
          project_id: projectId,
          date: data.get("date"),
          hours: data.get("hours"),
          description: data.get("description"),
          ...(currentUser()?.role === "admin" ? { user_id: data.get("user_id") } : {}),
        },
      });
      toast("Horas imputadas.");
      timeForm.querySelector('[name="hours"]').value = "";
      timeForm.querySelector('[name="description"]').value = "";
      await refresh();
    } catch (error) {
      toast(error.message, "error");
    } finally {
      submit.disabled = false;
    }
  });

  if (currentUser()?.role === "admin") {
    loadMeta().then((data) => {
      const wrap = extras.querySelector("[data-time-user-wrap]");
      wrap?.classList.remove("hidden");
      if (userSelect) {
        userSelect.innerHTML = (data.users ?? [])
          .map((user) => `<option value="${user.id}" ${Number(user.id) === Number(currentUser()?.id) ? "selected" : ""}>${esc(user.name)}</option>`)
          .join("");
      }
    });
  }

  refresh();
  mountAttachments(dialog, "project", projectId);
}

function enhanceProjectForm(dialog) {
  const form = dialog.querySelector("#project-form");
  const select = dialog.querySelector("#project-template");
  if (!form || !select || select.dataset.loaded) return;
  select.dataset.loaded = "1";

  const isEdit = dialog.textContent.includes("Editar proyecto");
  const project = isEdit ? activeProject : null;
  const slider = dialog.querySelector("#project-progress");
  const output = dialog.querySelector("#progress-output");
  if (slider && project) {
    slider.value = String(Number(project.progress) || 0);
    if (output) output.textContent = `${Number(project.progress) || 0}%`;
    if (project.progress_mode === "auto") {
      slider.disabled = true;
      slider.classList.add("opacity-50", "cursor-not-allowed");
      const hint = document.createElement("p");
      hint.className = "mt-1 text-[10px] text-muted";
      hint.textContent = progressHint(project);
      slider.insertAdjacentElement("afterend", hint);
    }
  }
  loadTemplates().then((rows) => {
    select.innerHTML =
      '<option value="">Sin plantilla</option>' +
      rows
        .map(
          (template) =>
            `<option value="${template.id}">${esc(template.name)} (${template.items_count} tareas)</option>`
        )
        .join("");
  });
}

async function init() {
  await boot();
  observeDialogs((dialog) => {
    if (dialog.querySelector("#project-form")) {
      enhanceProjectForm(dialog);
    }
    if (dialog.querySelector("[data-project-id]")) {
      enhanceProjectDialog(dialog);
    }
  });
}

init();
