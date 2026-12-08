import { a as esc, l as toast, o as openModal } from "./ui.CJdB5Grl.js";
import { t as formatDate } from "./format.BIwoWcf9.js";
import { request } from "./crm-extras.js";

const TYPES = {
  consultoria: {
    label: "Consultoría",
    hint: "Formato de propuesta de consultoría: alcance, metodología y entregables.",
  },
  desarrollo_web: {
    label: "Desarrollo web",
    hint: "Formato de proyecto web: alcance, fases y entregables.",
  },
  mantenimiento: {
    label: "Mantenimiento",
    hint: "Formato de mantenimiento: servicios recurrentes, SLA y periodicidad.",
  },
};

const prompted = new Set();
const eur = new Intl.NumberFormat("es-ES", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function money(value) {
  return eur.format(Number(value) || 0);
}

function today() {
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  return now.toISOString().slice(0, 10);
}

function normalize(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function isQualified(name) {
  return normalize(name) === "cualificado";
}

function itemRow() {
  return `
    <tr data-item>
      <td class="py-1.5 pr-2">
        <input name="description" class="input h-9" maxlength="190" placeholder="Servicio, fase o entregable" />
      </td>
      <td class="w-20 py-1.5 px-1">
        <input name="quantity" type="number" min="0.001" step="0.001" value="1" class="input h-9 text-right" />
      </td>
      <td class="w-28 py-1.5 px-1">
        <input name="unit_price" type="number" min="0" step="0.01" value="0" class="input h-9 text-right" />
      </td>
      <td class="w-24 py-1.5 px-1 text-right text-[12px] font-semibold tabular-nums" data-line>0,00 €</td>
      <td class="w-8 py-1.5 pl-1">
        <button type="button" data-remove-row class="icon-btn h-8 w-8 text-muted hover:border-red-200 hover:text-red-600" aria-label="Quitar línea">×</button>
      </td>
    </tr>`;
}

function recalc(form) {
  let subtotal = 0;
  form.querySelectorAll("[data-item]").forEach((row) => {
    const quantity = Number(row.querySelector('[name="quantity"]')?.value || 0);
    const price = Number(row.querySelector('[name="unit_price"]')?.value || 0);
    const line = quantity * price;
    subtotal += line;
    const lineCell = row.querySelector("[data-line]");
    if (lineCell) lineCell.textContent = money(line);
  });

  const discountPercent = Math.min(100, Math.max(0, Number(form.querySelector('[name="discount_percent"]')?.value || 0)));
  const vatRate = Math.min(100, Math.max(0, Number(form.querySelector('[name="vat_rate"]')?.value || 0)));
  const discount = subtotal * discountPercent / 100;
  const base = subtotal - discount;
  const vat = base * vatRate / 100;
  const total = base + vat;

  form.querySelector("[data-subtotal]").textContent = money(subtotal);
  form.querySelector("[data-discount]").textContent = "-" + money(discount);
  form.querySelector("[data-vat]").textContent = money(vat);
  form.querySelector("[data-total]").textContent = money(total);
  return { subtotal, discount, vat, total };
}

function renderSuccess(dialog, quote) {
  const body = dialog.querySelectorAll(".dialog-panel > div")[1];
  if (body) {
    body.innerHTML = `
      <div class="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 text-center">
        <span class="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-emerald-600 text-white">
          <svg class="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
        </span>
        <p class="mt-3 font-display text-lg font-bold text-emerald-900">Presupuesto ${esc(quote.number)} guardado</p>
        <p class="mt-1 text-[13px] text-emerald-900/80">${esc(quote.project_type_label || TYPES[quote.project_type]?.label || "")} · ${esc(money(quote.total))}</p>
        <p class="mt-3 text-[11px] leading-relaxed text-emerald-900/70">Se ha iniciado la descarga del PDF y el presupuesto queda vinculado al lead. Puedes volver a descargarlo desde la ficha del lead.</p>
      </div>`;
  }
  const footer = dialog.querySelector(".dialog-panel > div:last-child");
  if (footer) {
    footer.innerHTML = `
      <button type="button" class="btn btn-secondary" data-close>Ver ficha</button>
      <button type="button" class="btn btn-primary" data-again>Descargar de nuevo</button>`;
    footer.querySelector("[data-close]")?.addEventListener("click", () => dialog.close());
    footer.querySelector("[data-again]")?.addEventListener("click", () => downloadQuote(quote.id));
  }
  window.setTimeout(() => downloadQuote(quote.id), 250);
}

function updateLeadValue(dialog, total) {
  const target = dialog.querySelector("[data-lead-value]");
  if (target) target.textContent = money(total);
  const convert = dialog.querySelector("[data-lead-budget]");
  if (convert) {
    const url = new URL(convert.getAttribute("href") || "", window.location.origin);
    url.searchParams.set("budget", String(Number(total) || 0));
    convert.setAttribute("href", url.pathname + url.search);
  }
}

function downloadQuote(id) {
  const link = document.createElement("a");
  link.href = `/api/quotes/${id}/pdf`;
  link.download = "";
  document.body.appendChild(link);
  link.click();
  link.remove();
}

async function resolveLead(leadOrId) {
  if (leadOrId && typeof leadOrId === "object") return leadOrId;
  const id = Number(leadOrId);
  const result = await request(`/leads/${id}`);
  return result.data?.lead ?? result.data;
}

export async function openQuoteDialog(leadOrId, options = {}) {
  let lead;
  try {
    lead = await resolveLead(leadOrId);
  } catch (error) {
    toast(error.message, "error");
    return;
  }
  if (!lead?.id) return;

  const typeOptions = Object.entries(TYPES)
    .map(([value, type]) => `<option value="${value}">${esc(type.label)}</option>`)
    .join("");
  const clientName = lead.contact_name || lead.title || "";
  const clientCompany = lead.company || lead.contact_company || "";
  const clientEmail = lead.contact_email || "";

  const dialog = openModal({
    title: "Nuevo presupuesto",
    subtitle: `Lead: ${lead.title || `#${lead.id}`}. El número se asigna automáticamente al guardar.`,
    width: "min(96vw, 860px)",
    body: `
      <form id="quote-form" class="space-y-5">
        <div data-form-error class="hidden rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] font-medium text-red-700" role="alert" aria-live="polite"></div>
        <div class="grid gap-4 sm:grid-cols-2">
          <div>
            <label class="field-label" for="quote-type">Tipo de proyecto</label>
            <select id="quote-type" name="project_type" class="select">${typeOptions}</select>
            <p class="mt-1 text-[10px] leading-relaxed text-muted" data-type-hint>${esc(TYPES.consultoria.hint)}</p>
          </div>
          <div class="rounded-2xl border border-line bg-cream/60 px-4 py-3">
            <p class="text-[12px] font-semibold">Numeración automática</p>
            <p class="mt-1 text-[11px] leading-relaxed text-muted">El presupuesto se numera como <span class="font-semibold text-ink">2026/001</span> y se guarda vinculado a este lead. El PDF se genera al guardar.</p>
          </div>
        </div>

        <div>
          <h3 class="font-display text-base font-bold">Datos del cliente</h3>
          <div class="mt-2 grid gap-3 sm:grid-cols-2">
            <div>
              <label class="field-label" for="quote-client-name">Nombre de contacto</label>
              <input id="quote-client-name" name="client_name" class="input" maxlength="190" value="${esc(clientName)}" />
            </div>
            <div>
              <label class="field-label" for="quote-client-company">Empresa</label>
              <input id="quote-client-company" name="client_company" class="input" maxlength="190" value="${esc(clientCompany)}" />
            </div>
            <div>
              <label class="field-label" for="quote-client-tax">NIF / CIF</label>
              <input id="quote-client-tax" name="client_tax_id" class="input" maxlength="40" placeholder="B12345678" />
            </div>
            <div>
              <label class="field-label" for="quote-client-email">Correo</label>
              <input id="quote-client-email" name="client_email" type="email" class="input" maxlength="190" value="${esc(clientEmail)}" />
            </div>
            <div class="sm:col-span-2">
              <label class="field-label" for="quote-client-address">Dirección fiscal</label>
              <input id="quote-client-address" name="client_address" class="input" maxlength="255" placeholder="Calle, número, CP y ciudad" />
            </div>
          </div>
        </div>

        <div>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 class="font-display text-base font-bold">Servicios y precios</h3>
              <p class="mt-0.5 text-[11px] text-muted">Las sumas, el descuento y el IVA se calculan automáticamente.</p>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" data-add-row>Añadir línea</button>
          </div>
          <div class="mt-2 overflow-x-auto">
            <table class="w-full min-w-[600px] text-[12px]" style="table-layout:fixed">
              <thead>
                <tr class="border-b border-line text-[10px] uppercase tracking-wide text-muted">
                  <th class="pb-2 text-left font-semibold">Descripción</th>
                  <th class="w-20 pb-2 text-right font-semibold">Cant.</th>
                  <th class="w-28 pb-2 text-right font-semibold">Precio unit.</th>
                  <th class="w-24 pb-2 text-right font-semibold">Importe</th>
                  <th class="w-8"></th>
                </tr>
              </thead>
              <tbody data-items>${itemRow()}${itemRow()}</tbody>
            </table>
          </div>
        </div>

        <div class="grid gap-4 sm:grid-cols-2">
          <div>
            <label class="field-label" for="quote-notes">Observaciones del presupuesto</label>
            <textarea id="quote-notes" name="notes" class="textarea" rows="5" maxlength="3000" placeholder="Condiciones, validez, forma de pago…"></textarea>
          </div>
          <div class="rounded-2xl border border-line bg-cream/40 p-4">
            <div class="flex items-center justify-between text-[12px]">
              <span class="text-muted">Subtotal</span>
              <span class="font-semibold tabular-nums" data-subtotal>0,00 €</span>
            </div>
            <div class="mt-2 flex items-center justify-between gap-3 text-[12px]">
              <label for="quote-discount" class="text-muted">Descuento (%)</label>
              <input id="quote-discount" name="discount_percent" type="number" min="0" max="100" step="0.01" value="0" class="input h-9 w-24 text-right" />
            </div>
            <div class="flex items-center justify-between text-[11px] text-muted">
              <span>Importe del descuento</span>
              <span class="tabular-nums" data-discount>-0,00 €</span>
            </div>
            <div class="mt-2 flex items-center justify-between gap-3 text-[12px]">
              <label for="quote-vat" class="text-muted">IVA (%)</label>
              <input id="quote-vat" name="vat_rate" type="number" min="0" max="100" step="0.01" value="21" class="input h-9 w-24 text-right" />
            </div>
            <div class="flex items-center justify-between text-[11px] text-muted">
              <span>Cuota de IVA</span>
              <span class="tabular-nums" data-vat>0,00 €</span>
            </div>
            <div class="mt-3 flex items-baseline justify-between border-t border-line pt-3">
              <span class="text-[12px] font-semibold">Total</span>
              <span class="font-display text-lg font-bold tabular-nums" data-total>0,00 €</span>
            </div>
          </div>
        </div>
      </form>`,
    footer: `
      <button type="button" class="btn btn-secondary" data-cancel>Cancelar</button>
      <button type="submit" form="quote-form" class="btn btn-primary" data-save>Guardar y descargar PDF</button>`,
    onMount: (element) => {
      const form = element.querySelector("#quote-form");
      const items = element.querySelector("[data-items]");
      const typeSelect = element.querySelector("#quote-type");
      const hint = element.querySelector("[data-type-hint]");
      const save = element.querySelector("[data-save]");
      if (!form || !items) return;

      const errorBox = form.querySelector("[data-form-error]");
      const clearFormError = () => {
        if (!errorBox) return;
        errorBox.classList.add("hidden");
        errorBox.textContent = "";
        form.querySelectorAll('[aria-invalid="true"]').forEach((field) => {
          field.removeAttribute("aria-invalid");
          field.style.borderColor = "";
          field.style.boxShadow = "";
        });
      };
      const showFormError = (message, field = null) => {
        clearFormError();
        if (!errorBox) {
          toast(message, "error");
          field?.focus();
          return;
        }
        errorBox.textContent = message;
        errorBox.classList.remove("hidden");
        if (field) {
          field.setAttribute("aria-invalid", "true");
          field.style.borderColor = "#fca5a5";
          field.style.boxShadow = "0 0 0 2px #fee2e2";
          field.focus({ preventScroll: true });
        }
        errorBox.scrollIntoView({ block: "nearest", behavior: "smooth" });
      };

      recalc(form);

      form.addEventListener("input", () => {
        clearFormError();
        recalc(form);
      });
      form.addEventListener("change", () => {
        clearFormError();
        recalc(form);
      });

      typeSelect?.addEventListener("change", () => {
        if (hint) hint.textContent = TYPES[typeSelect.value]?.hint ?? "";
        recalc(form);
      });

      element.querySelector("[data-add-row]")?.addEventListener("click", () => {
        items.insertAdjacentHTML("beforeend", itemRow());
        items.lastElementChild?.querySelector('[name="description"]')?.focus();
      });

      items.addEventListener("click", (event) => {
        const remove = event.target.closest("[data-remove-row]");
        if (!remove) return;
        const rows = items.querySelectorAll("[data-item]");
        const row = remove.closest("[data-item]");
        if (!row) return;
        if (rows.length <= 1) {
          row.querySelectorAll("input").forEach((input) => {
            input.value = input.name === "quantity" ? "1" : input.name === "unit_price" ? "0" : "";
          });
        } else {
          row.remove();
        }
        recalc(form);
      });

      element.querySelector("[data-cancel]")?.addEventListener("click", () => element.close());

      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (!save) return;
        clearFormError();
        const rows = Array.from(items.querySelectorAll("[data-item]"));
        const quoteItems = [];
        for (const [index, row] of rows.entries()) {
          const description = String(row.querySelector('[name="description"]')?.value ?? "").trim();
          const quantity = Number(row.querySelector('[name="quantity"]')?.value ?? 0);
          const unitPrice = Number(row.querySelector('[name="unit_price"]')?.value ?? 0);
          // Las filas que solo conservan los valores por defecto quedan vacías
          // y no deben impedir guardar el presupuesto.
          if (description === "" && unitPrice === 0) continue;
          if (description === "") {
            showFormError(
              `La línea ${index + 1} necesita una descripción.`,
              row.querySelector('[name="description"]')
            );
            return;
          }
          if (!(quantity > 0)) {
            showFormError(
              `La cantidad de la línea ${index + 1} debe ser mayor que cero.`,
              row.querySelector('[name="quantity"]')
            );
            return;
          }
          quoteItems.push({ description, quantity, unit_price: unitPrice });
        }
        if (quoteItems.length === 0) {
          showFormError(
            "Añade al menos un servicio al presupuesto.",
            rows[0]?.querySelector('[name="description"]')
          );
          return;
        }

        const data = new FormData(form);
        const payload = {
          lead_id: Number(lead.id),
          project_type: data.get("project_type"),
          client_name: data.get("client_name"),
          client_company: data.get("client_company"),
          client_tax_id: data.get("client_tax_id"),
          client_address: data.get("client_address"),
          client_email: data.get("client_email"),
          discount_percent: Number(data.get("discount_percent") || 0),
          vat_rate: Number(data.get("vat_rate") || 0),
          notes: data.get("notes"),
          items: quoteItems,
        };

        save.disabled = true;
        save.textContent = "Guardando…";
        try {
          const result = await request("/quotes", { method: "POST", body: payload });
          const quote = result.data;
          renderSuccess(element, quote);
          if (typeof options.onCreated === "function") {
            options.onCreated(quote);
          }
          window.dispatchEvent(new CustomEvent("crm:quote-created", {
            detail: { leadId: Number(lead.id), total: Number(quote.total) || 0 },
          }));
        } catch (error) {
          showFormError(error.message || "No se pudo guardar el presupuesto.");
          save.disabled = false;
          save.textContent = "Guardar y descargar PDF";
        }
      });
    },
  });

  return dialog;
}

export async function mountQuotePanel(dialog, leadId) {
  const body = dialog.querySelectorAll(".dialog-panel > div")[1];
  if (!body || body.querySelector("[data-quote-panel]")) return;

  const section = document.createElement("div");
  section.className = "mt-6 rounded-2xl border border-line p-4";
  section.dataset.quotePanel = "1";
  section.innerHTML = `
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h3 class="font-display text-base font-bold">Presupuestos</h3>
        <p class="mt-0.5 text-[11px] text-muted">Documentos guardados con este lead. El PDF se descarga en formato A4.</p>
      </div>
      <button type="button" class="btn btn-secondary btn-sm" data-new-quote>Crear presupuesto</button>
    </div>
    <div class="mt-3 space-y-2" data-quote-list>
      <p class="text-[12px] text-muted">Cargando presupuestos…</p>
    </div>`;

  const activityHeading = Array.from(body.querySelectorAll("h3")).find(
    (heading) => heading.textContent.trim() === "Actividad"
  );
  if (activityHeading?.parentElement) {
    body.insertBefore(section, activityHeading.parentElement);
  } else {
    body.appendChild(section);
  }

  const list = section.querySelector("[data-quote-list]");
  const render = async () => {
    try {
      const rows = (await request("/quotes", { params: { lead_id: leadId } })).data;
      if (!Array.isArray(rows) || rows.length === 0) {
        list.innerHTML = '<p class="rounded-xl border border-dashed border-line px-3 py-3 text-[12px] text-muted">Todavía no hay presupuestos para este lead.</p>';
        return;
      }
      list.innerHTML = rows
        .map(
          (quote) => `
          <div class="flex flex-wrap items-center gap-3 rounded-xl border border-line px-3 py-2.5">
            <div class="min-w-0 flex-1">
              <p class="truncate text-[12.5px] font-semibold">${esc(quote.number)} · ${esc(quote.project_type_label || TYPES[quote.project_type]?.label || "")}</p>
              <p class="text-[10px] text-muted">${esc(formatDate(quote.created_at))} · ${esc(quote.created_by_name || "Sistema")}</p>
            </div>
            <span class="text-[12.5px] font-bold tabular-nums">${esc(money(quote.total))}</span>
            <a class="btn btn-secondary btn-sm" href="/api/quotes/${quote.id}/pdf" download>PDF</a>
          </div>`
        )
        .join("");
    } catch (error) {
      list.innerHTML = `<p class="text-[12px] text-red-600">${esc(error.message)}</p>`;
    }
  };

  section.querySelector("[data-new-quote]")?.addEventListener("click", () => {
    openQuoteDialog(leadId, {
      onCreated: (quote) => {
        void render();
        updateLeadValue(dialog, quote.total);
      },
    });
  });

  await render();
}

/**
 * Detecta cambios de estado en cualquier vista (tabla, formulario o Kanban)
 * observando la respuesta de la API. Si el lead pasa a Cualificado y todavía
 * no tiene presupuesto, abre el formulario.
 */
export function installLeadStatusWatcher() {
  if (window.__crmQuoteWatcherInstalled) return;
  window.__crmQuoteWatcherInstalled = true;
  const originalFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const response = await originalFetch(input, init);
    try {
      const url = typeof input === "string" ? input : input?.url ?? "";
      const method = String(init?.method ?? "GET").toUpperCase();
      const isLeadWrite =
        (method === "POST" && /\/api\/leads\/?$/.test(url)) ||
        (method === "PATCH" && /\/api\/leads\/\d+\/?$/.test(url));
      if (isLeadWrite && response.ok) {
        response
          .clone()
          .json()
          .then((payload) => {
            const lead = payload?.data;
            if (lead?.id) void maybePromptQuote(lead);
          })
          .catch(() => undefined);
      }
    } catch {
      // La respuesta original sigue su curso aunque falle la inspección.
    }
    return response;
  };
}

async function maybePromptQuote(lead) {
  const id = Number(lead?.id);
  if (!id || prompted.has(id) || !isQualified(lead.status_name)) return;
  prompted.add(id);
  try {
    const rows = (await request("/quotes", { params: { lead_id: id } })).data;
    if (Array.isArray(rows) && rows.length === 0) {
      await openQuoteDialog(lead);
    }
  } catch {
    // Sin acceso al lead o error de red: no se interrumpe el cambio de estado.
  }
}

export { isQualified, money };
