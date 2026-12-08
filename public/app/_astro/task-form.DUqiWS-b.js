import { a as esc, d as errorMessage, l as toast, o as openModal, s as setLoading, u as request } from "./ui.CJdB5Grl.js";
import { p as today } from "./format.BIwoWcf9.js";

let meta = null;

async function loadMeta() {
  if (!meta) {
    meta = (await request("/meta")).data;
  }
  return meta;
}

function optionsHtml(rows, selected, placeholder) {
  return (
    `<option value="">${placeholder}</option>` +
    rows
      .map(
        (row) =>
          `<option value="${row.id}" ${String(row.id) === String(selected ?? "") ? "selected" : ""}>${esc(row.name ?? row.title ?? "")}</option>`
      )
      .join("")
  );
}

export async function openTaskForm(options = {}) {
  const data = await loadMeta();
  const task = options.task ?? null;
  const isEdit = Boolean(task?.id);
  const projectId = task?.project_id ?? options.projectId ?? "";
  const project = (data.projects ?? []).find((row) => String(row.id) === String(projectId));
  const lockProject = Boolean(options.lockProject && projectId);
  const assignedTo = task?.assigned_to ?? options.assignedTo ?? "";
  const leadId = task?.lead_id ?? options.leadId ?? "";
  const dueDate = task?.due_date ?? (isEdit ? "" : today());

  const projectField = lockProject
    ? `<input type="hidden" name="project_id" value="${projectId}" />
       <div class="input flex items-center bg-cream/60 text-muted">${esc(project?.name ?? "Proyecto")}</div>`
    : `<select id="task-project" name="project_id" class="select">${optionsHtml(data.projects ?? [], projectId, "Sin proyecto")}</select>`;

  const dialog = openModal({
    title: isEdit ? "Editar tarea" : "Nueva tarea",
    subtitle: isEdit
      ? lockProject
        ? `Tarea del proyecto «${project?.name ?? "seleccionado"}».`
        : "Actualiza los datos, la fecha o el responsable de la tarea."
      : lockProject
        ? `Se añadirá al proyecto «${project?.name ?? "seleccionado"}».`
        : "Planifica el siguiente paso y asígnalo a una persona del equipo.",
    width: "min(94vw, 620px)",
    body: `
      <form id="task-form" class="space-y-4">
        <div>
          <label class="field-label" for="task-title">Título *</label>
          <input id="task-title" name="title" class="input" maxlength="180" value="${esc(task?.title ?? "")}" placeholder="Ej. Llamar para validar el alcance" required autofocus />
        </div>
        <div class="grid gap-4 sm:grid-cols-2">
          <div>
            <label class="field-label" for="task-due">Fecha límite</label>
            <input id="task-due" name="due_date" type="date" class="input" value="${esc(dueDate)}" />
          </div>
          <div>
            <label class="field-label" for="task-priority">Prioridad</label>
            <select id="task-priority" name="priority" class="select">
              ${["baja", "media", "alta"]
                .map(
                  (priority) =>
                    `<option value="${priority}" ${(task?.priority ?? "media") === priority ? "selected" : ""}>${priority.charAt(0).toUpperCase() + priority.slice(1)}</option>`
                )
                .join("")}
            </select>
          </div>
        </div>
        <div class="grid gap-4 sm:grid-cols-2">
          <div>
            <label class="field-label" for="task-assigned">Asignada a</label>
            <select id="task-assigned" name="assigned_to" class="select">${optionsHtml(data.users ?? [], assignedTo, "Sin asignar")}</select>
          </div>
          <div>
            <label class="field-label" for="task-status">Estado</label>
            <select id="task-status" name="status" class="select">
              ${[
                ["pendiente", "Pendiente"],
                ["en_progreso", "En progreso"],
                ["completada", "Completada"],
              ]
                .map(
                  ([value, label]) =>
                    `<option value="${value}" ${(task?.status ?? "pendiente") === value ? "selected" : ""}>${label}</option>`
                )
                .join("")}
            </select>
          </div>
        </div>
        <div class="grid gap-4 sm:grid-cols-2">
          <div>
            <label class="field-label" for="task-lead">Lead relacionado</label>
            <select id="task-lead" name="lead_id" class="select">${optionsHtml(data.leads ?? [], leadId, "Sin lead")}</select>
          </div>
          <div>
            <label class="field-label" for="task-project">Proyecto</label>
            ${projectField}
          </div>
        </div>
        <div>
          <label class="field-label" for="task-description">Descripción</label>
          <textarea id="task-description" name="description" class="textarea" rows="3" placeholder="Contexto, acuerdos o siguiente paso…">${esc(task?.description ?? "")}</textarea>
        </div>
      </form>`,
    footer: `
      <button type="button" class="btn btn-secondary" data-cancel>Cancelar</button>
      <button type="submit" form="task-form" class="btn btn-primary" data-submit>${isEdit ? "Guardar cambios" : "Crear tarea"}</button>`,
    onMount: (element) => {
      element.querySelector("[data-cancel]")?.addEventListener("click", () => element.close());
      const form = element.querySelector("#task-form");
      form?.addEventListener("submit", async (event) => {
        event.preventDefault();
        const submit = element.querySelector("[data-submit]");
        if (!submit || !form) return;
        const values = new FormData(form);
        const payload = {
          title: values.get("title"),
          description: values.get("description"),
          due_date: values.get("due_date"),
          priority: values.get("priority"),
          status: values.get("status"),
          assigned_to: values.get("assigned_to") || null,
          lead_id: values.get("lead_id") || null,
          project_id: values.get("project_id") || null,
        };
        setLoading(submit, true, isEdit ? "Guardando…" : "Creando…");
        try {
          if (isEdit) {
            await request(`/tasks/${task.id}`, { method: "PATCH", body: payload });
            toast("Tarea actualizada.");
          } else {
            await request("/tasks", { method: "POST", body: payload });
            toast("Tarea creada correctamente.");
          }
          element.close();
          options.onSaved?.();
        } catch (error) {
          toast(errorMessage(error), "error");
          setLoading(submit, false);
        }
      });
    },
  });

  return dialog;
}

export { openTaskForm as t };
