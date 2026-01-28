// js/facturas.js
// Vista: Comprobantes (seguimiento por cuotas)

import { getAllClients } from "../utils/storage.js";

const INVOICES_KEY = "invoices_fx"; // mantenemos key para no romper data previa
const DASH_SELECTED_INVOICE_KEY = "dashboard_selected_invoice_fx"; // ahora guarda cuotaId

const state = {
  currentPage: 1,
  itemsPerPage: 5,
  filteredRows: null, // rows = cuotas (flatten)
  selectedCuotaId: null,
  // cuotas temporales al registrar un comprobante
  tempCuotas: null,
  payModalCuotaId: null,
};

document.addEventListener("DOMContentLoaded", () => {
  initComprobantesPage();
});

function initComprobantesPage() {
  const form = document.getElementById("invoiceForm");
  const clearBtn = document.getElementById("invoiceClearBtn");
  const searchInput = document.getElementById("invoiceSearchInput");
  const clientSelect = document.getElementById("invoiceClientSelect");
  const docAuto = document.getElementById("invoiceRucAuto");
  const docTypeHint = document.getElementById("invoiceDocTypeHint");
  const comprobanteTypeAuto = document.getElementById("invoiceComprobanteTypeAuto");
  const installmentsInput = document.getElementById("invoiceInstallmentsInput");
  const dueInput = document.getElementById("invoiceDueDateInput");
  const installmentsSummary = document.getElementById("invoiceInstallmentsSummary");
  const tableBody = document.getElementById("invoicesTableBody");
  const followupForm = document.getElementById("followupForm");

  // Modal pago de cuota
  const payModal = document.getElementById("payModal");
  const payClose = document.getElementById("payModalClose");
  const payCancel = document.getElementById("payModalCancel");
  const paySave = document.getElementById("payModalSave");
  const payDateInput = document.getElementById("payDateInput");

  if (payDateInput) payDateInput.value = toISODate(new Date());

  if (payClose) payClose.addEventListener("click", closePayModal);
  if (payCancel) payCancel.addEventListener("click", closePayModal);
  if (payModal) payModal.addEventListener("click", (e) => { if (e.target === payModal) closePayModal(); });
  if (paySave) paySave.addEventListener("click", savePayModal);


  if (!form || !clientSelect || !tableBody) return;

  loadClientsIntoSelect(clientSelect);

  clientSelect.addEventListener("change", () => {
    const client = getAllClients().find((c) => c.id === clientSelect.value);
    if (!client) {
      docAuto.value = "";
      if (docTypeHint) docTypeHint.textContent = "Tipo: —";
      if (comprobanteTypeAuto) comprobanteTypeAuto.value = "";
      return;
    }

    docAuto.value = client.ruc || "";
    const dt = client.docType || (String(client.ruc || "").trim().length === 8 ? "DNI" : "RUC");
    if (docTypeHint) docTypeHint.textContent = `Tipo: ${dt}`;
    if (comprobanteTypeAuto) comprobanteTypeAuto.value = dt === "RUC" ? "Factura" : "Boleta";
  });

  // Cuotas
  if (installmentsInput) {
    installmentsInput.addEventListener("change", () => {
      const n = clampInt(installmentsInput.value, 1, 120);
      installmentsInput.value = String(n);
      if (installmentsSummary) installmentsSummary.textContent = `Cuotas: ${n}`;

      if (n === 1) {
        state.tempCuotas = null;
        setDueEditable(true);
        return;
      }

      // n > 1
      setDueEditable(false);
      // No abrimos automáticamente: se abre al hacer click en la fecha de vencimiento
      // (así el usuario decide cuándo detallar cuotas).
    });

    // init
    const n = clampInt(installmentsInput.value, 1, 120);
    installmentsInput.value = String(n);
    if (installmentsSummary) installmentsSummary.textContent = `Cuotas: ${n}`;
    setDueEditable(n === 1);
  }

  // Abrir modal de cuotas al intentar definir vencimiento (solo si n > 1)
  if (dueInput && installmentsInput) {
    const openIfInstallments = () => {
      const n = clampInt(installmentsInput.value, 1, 120);
      if (n > 1) {
        // Si aún no definió el monto total, igual permitimos abrir para ingresar fechas,
        // pero el guardado validará la sumatoria.
        openInstallmentsModal(n);
      }
    };

    dueInput.addEventListener("click", openIfInstallments);
    dueInput.addEventListener("focus", openIfInstallments);
  }

  // Registrar comprobante
  form.addEventListener("submit", onSubmitComprobante);

  if (clearBtn) {
    clearBtn.addEventListener("click", () => {
      form.reset();
      if (docAuto) docAuto.value = "";
      if (docTypeHint) docTypeHint.textContent = "Tipo: —";
      if (comprobanteTypeAuto) comprobanteTypeAuto.value = "";
      if (installmentsSummary) installmentsSummary.textContent = "Cuotas: 1";
      state.tempCuotas = null;
      setDueEditable(true);
    });
  }

  if (searchInput) {
    searchInput.addEventListener("input", (e) => {
      const q = String(e.target.value || "").trim().toLowerCase();
      state.currentPage = 1;

      if (!q) {
        state.filteredRows = null;
        renderTable();
        return;
      }

      const rows = buildCuotaRows(getAllComprobantes());
      state.filteredRows = rows.filter((r) =>
        r.displayId.toLowerCase().includes(q) ||
        r.comprobanteNumber.toLowerCase().includes(q) ||
        r.clientName.toLowerCase().includes(q) ||
        r.clientDocLabel.toLowerCase().includes(q)
      );

      renderTable();
    });
  }

  tableBody.addEventListener("click", onTableClick);

  if (followupForm) {
    followupForm.addEventListener("submit", onFollowupSubmit);
  }

  renderTable();
  renderSelectedCard();
  renderFollowupHistory([]);

  pickCuotaFromDashboard();

  // Modal bindings
  bindInstallmentsModal();
}

function setDueEditable(editable) {
  const dueInput = document.getElementById("invoiceDueDateInput");
  const hint = document.getElementById("invoiceDueHint");
  if (!dueInput) return;

  if (editable) {
    dueInput.disabled = false;
    dueInput.readOnly = false;
    dueInput.classList.remove("cursor-pointer");
    dueInput.classList.remove("bg-slate-50");
    if (hint) hint.textContent = "Si hay más de 1 cuota, este vencimiento se calcula desde la última cuota.";
  } else {
    // Importante: NO lo deshabilitamos, porque queremos que sea clickeable
    // para abrir el modal de detalle de cuotas.
    dueInput.disabled = false;
    dueInput.readOnly = true;
    dueInput.classList.add("bg-slate-50");
    dueInput.classList.add("cursor-pointer");
    if (hint) hint.textContent = "Haz click en este campo para detallar cuotas. El vencimiento del comprobante se calculará con la última cuota.";
  }
}

function pickCuotaFromDashboard() {
  try {
    const cuotaId = localStorage.getItem(DASH_SELECTED_INVOICE_KEY);
    if (!cuotaId) return;

    const { cuota } = getCuotaById(cuotaId) || {};
    if (!cuota) {
      localStorage.removeItem(DASH_SELECTED_INVOICE_KEY);
      return;
    }

    state.selectedCuotaId = cuotaId;
    renderSelectedCard();
    renderFollowupHistory(cuota.followups || []);

    localStorage.removeItem(DASH_SELECTED_INVOICE_KEY);

    const card = document.getElementById("selectedInvoiceCard");
    if (card) card.scrollIntoView({ behavior: "smooth", block: "start" });
  } catch {
    // noop
  }
}

/**
 * =========================
 * DATA (localStorage)
 * =========================
 */
function getAllComprobantes() {
  try {
    return JSON.parse(localStorage.getItem(INVOICES_KEY)) || [];
  } catch {
    return [];
  }
}

function saveAllComprobantes(list) {
  localStorage.setItem(INVOICES_KEY, JSON.stringify(list));
}

function addComprobante(comp) {
  const list = getAllComprobantes();
  list.unshift(comp);
  saveAllComprobantes(list);
}

function updateComprobante(compId, changes) {
  const list = getAllComprobantes();
  const idx = list.findIndex((c) => c.id === compId);
  if (idx === -1) return;
  list[idx] = { ...list[idx], ...changes };
  saveAllComprobantes(list);
}

function deleteComprobante(compId) {
  const list = getAllComprobantes().filter((c) => c.id !== compId);
  saveAllComprobantes(list);

  if (state.selectedCuotaId && state.selectedCuotaId.startsWith(compId + "::")) {
    state.selectedCuotaId = null;
    renderSelectedCard();
    renderFollowupHistory([]);
  }
}

function getCuotaById(cuotaId) {
  if (!cuotaId) return null;
  const [compId, idxStr] = cuotaId.split("::");
  const cuotaIdx = Number(idxStr);
  const comp = getAllComprobantes().find((c) => c.id === compId);
  if (!comp) return null;

  const cuotas = Array.isArray(comp.cuotas) ? comp.cuotas : [];
  let cuota = cuotas.find((q) => (q.idx ?? q.index) === cuotaIdx);

  // fallback: índice de arreglo
  if (!cuota && cuotas[cuotaIdx]) cuota = cuotas[cuotaIdx];

  if (!cuota) return null;
  // aseguramos idx para consistencia
  if (cuota.idx == null) cuota.idx = cuotaIdx;
  return { comp, cuota };
}


function updateCuota(cuotaId, changes) {
  const [compId, idxStr] = cuotaId.split("::");
  const cuotaIdx = Number(idxStr);
  const comps = getAllComprobantes();
  const cidx = comps.findIndex((c) => c.id === compId);
  if (cidx === -1) return;

  const cuotas = Array.isArray(comps[cidx].cuotas) ? comps[cidx].cuotas : [];

  let qidx = cuotas.findIndex((q) => (q.idx ?? q.index) === cuotaIdx);
  if (qidx === -1 && cuotas[cuotaIdx]) qidx = cuotaIdx;
  if (qidx === -1) return;

  // Normaliza idx
  if (cuotas[qidx].idx == null) cuotas[qidx].idx = cuotaIdx;

  cuotas[qidx] = { ...cuotas[qidx], ...changes };

  comps[cidx].cuotas = cuotas;
  // ✅ Persistencia correcta en localStorage
  // (antes llamaba a una función inexistente "saveComprobantes", por eso no se guardaban pagos/seguimientos)
  saveAllComprobantes(comps);
}


/**
 * =========================
 * CLIENTES (select)
 * =========================
 */
function loadClientsIntoSelect(selectEl) {
  const clients = getAllClients();
  selectEl.innerHTML = `<option value="">Seleccionar cliente...</option>`;

  if (!clients || clients.length === 0) {
    const opt = document.createElement("option");
    opt.value = "";
    opt.disabled = true;
    opt.textContent = "No hay clientes registrados (ve a Clientes)";
    selectEl.appendChild(opt);
    return;
  }

  clients.forEach((client) => {
    const dt = client.docType || (String(client.ruc || "").trim().length === 8 ? "DNI" : "RUC");
    const opt = document.createElement("option");
    opt.value = client.id;
    opt.textContent = `${client.razonSocial} (${dt}: ${client.ruc})`;
    selectEl.appendChild(opt);
  });
}

/**
 * =========================
 * SUBMIT (nuevo comprobante)
 * =========================
 */
function onSubmitComprobante(e) {
  e.preventDefault();

  const clientSelect = document.getElementById("invoiceClientSelect");
  const comprobanteNumberInput = document.getElementById("invoiceNumberInput");
  const amountInput = document.getElementById("invoiceAmountInput");
  const issueInput = document.getElementById("invoiceIssueDateInput");
  const dueInput = document.getElementById("invoiceDueDateInput");
  const currencySelect = document.getElementById("invoiceCurrencySelect");
  const installmentsInput = document.getElementById("invoiceInstallmentsInput");

  const client = getAllClients().find((c) => c.id === clientSelect.value);

  if (!client) return alert("Selecciona un cliente.");
  if (!comprobanteNumberInput.value.trim()) return alert("Ingresa el número de comprobante.");
  if (!amountInput.value || Number(amountInput.value) <= 0) return alert("Ingresa un monto válido.");
  if (!issueInput.value) return alert("Selecciona la fecha de emisión.");

  const nCuotas = clampInt(installmentsInput?.value, 1, 120);

  // cuotas
  let cuotas = [];
  if (nCuotas === 1) {
    if (!dueInput.value) return alert("Selecciona la fecha de vencimiento.");
    cuotas = [
      {
        idx: 0,
        amount: round2(Number(amountInput.value)),
        dueDate: dueInput.value,
        status: "PENDIENTE",
        followups: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    ];
  } else {
    if (!state.tempCuotas || state.tempCuotas.length !== nCuotas) {
      return alert("Registra primero el detalle de cuotas (vencimiento y monto).\nHaz clic en el campo 'N° de cuotas'.");
    }
    cuotas = state.tempCuotas.map((q, i) => ({
      idx: i + 1,
      amount: round2(q.amount),
      dueDate: q.dueDate,
      status: "PENDIENTE",
      followups: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }));

    // vencimiento del comprobante = vencimiento de la última cuota
    const lastDue = cuotas.reduce((max, q) => (!max || q.dueDate > max ? q.dueDate : max), null);
    if (lastDue) dueInput.value = lastDue;
  }

  // Validación sumatoria
  const total = round2(Number(amountInput.value));
  const sumCuotas = round2(cuotas.reduce((a, q) => a + Number(q.amount || 0), 0));
  if (sumCuotas !== total) {
    return alert(`La suma de cuotas (${sumCuotas}) debe ser igual al monto total (${total}).`);
  }

  const clientDocType = client.docType || (String(client.ruc || "").trim().length === 8 ? "DNI" : "RUC");
  const comprobanteType = clientDocType === "RUC" ? "FACTURA" : "BOLETA";

  const comp = {
    id: generateId(),
    clientId: client.id,
    clientName: client.razonSocial,
    clientDocNumber: String(client.ruc || "").trim(),
    clientDocType,
    comprobanteType,
    comprobanteNumber: comprobanteNumberInput.value.trim(),
    totalAmount: total,
    currency: currencySelect.value,
    issueDate: issueInput.value,
    dueDate: dueInput.value || null,
    cuotasCount: nCuotas,
    cuotas,
    createdAt: new Date().toISOString(),
  };

  addComprobante(comp);

  // reset
  e.currentTarget.reset();
  state.tempCuotas = null;
  setDueEditable(true);

  const docAuto = document.getElementById("invoiceRucAuto");
  const docTypeHint = document.getElementById("invoiceDocTypeHint");
  const comprobanteTypeAuto = document.getElementById("invoiceComprobanteTypeAuto");
  const installmentsSummary = document.getElementById("invoiceInstallmentsSummary");
  if (docAuto) docAuto.value = "";
  if (docTypeHint) docTypeHint.textContent = "Tipo: —";
  if (comprobanteTypeAuto) comprobanteTypeAuto.value = "";
  if (installmentsSummary) installmentsSummary.textContent = "Cuotas: 1";

  state.currentPage = 1;
  state.filteredRows = null;

  renderTable();
  alert("Comprobante registrado correctamente ✅");
}

/**
 * =========================
 * TABLA (cuotas)
 * =========================
 */
function buildCuotaRows(comps) {
  const today = toISODate(new Date());
  const rows = [];

  for (const comp of comps) {
    const cuotas = Array.isArray(comp.cuotas) ? comp.cuotas : [];
    cuotas.forEach((q, i) => {
      const idx = (q.idx ?? q.index ?? i); // fallback si data antigua no trae idx
      const computedStatus = computeCuotaStatus({ ...q, idx }, today);

      const docType = comp.clientDocType || (String(comp.clientDocNumber || "").trim().length === 11 ? "RUC" : "DOC");
      const docNumber = comp.clientDocNumber || "—";

      rows.push({
        cuotaId: `${comp.id}::${idx}`,
        cuotaIdx: idx,
        displayId: `${comp.comprobanteNumber}-${idx}`,
        comprobanteNumber: comp.comprobanteNumber,
        issueDate: comp.issueDate || comp.createdAt || "—",
        clientName: comp.clientName,
        clientDocType: docType,
        clientDocNumber: docNumber,
        clientDocLabel: `${docType}: ${docNumber}`,
        currency: comp.currency,
        amount: q.amount,
        dueDate: q.dueDate,
        paidAt: q.paidAt || null,
        paidAmount: q.paidAmount ?? (q.status === "PAGADA" ? q.amount : 0),
        status: computedStatus,
        compId: comp.id,
      });
    });
  }

  // Orden: más próximo a vencer primero (seguimiento)
  rows.sort((a, b) => (a.dueDate || "").localeCompare(b.dueDate || ""));
  return rows;
}

function computeCuotaStatus(q, todayISO) {
  const status = (q.status || "PENDIENTE").toUpperCase();
  if (status !== "PENDIENTE") return status;
  if (q.dueDate && q.dueDate < todayISO) return "VENCIDA";
  return "PENDIENTE";
}

function getRowsForView() {
  const rows = buildCuotaRows(getAllComprobantes());
  if (state.filteredRows !== null) return state.filteredRows;
  return rows;
}

function paginate(list) {
  const totalItems = list.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / state.itemsPerPage));
  if (state.currentPage > totalPages) state.currentPage = totalPages;
  const start = (state.currentPage - 1) * state.itemsPerPage;
  const slice = list.slice(start, start + state.itemsPerPage);
  return { totalItems, totalPages, slice };
}

function renderTable() {
  const tbody = document.getElementById("invoicesTableBody");
  const counter = document.getElementById("invoiceTableCounter");
  const pagination = document.getElementById("invoicePaginationControls");

  if (!tbody) return;

  const rows = getRowsForView();
  const { totalItems, totalPages, slice } = paginate(rows);

  if (counter) {
    counter.textContent = `${totalItems} cuota(s)`;
  }

  tbody.innerHTML = "";

  if (slice.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="6" class="py-8 text-center text-slate-500">
          No hay registros.
        </td>
      </tr>
    `;
    if (pagination) pagination.innerHTML = "";
    return;
  }

  for (const r of slice) {
    const tr = document.createElement("tr");
    tr.className = "border-b border-slate-100 hover:bg-slate-50";
    tr.dataset.cuotaId = r.cuotaId;

    tr.innerHTML = `
      <td class="py-3 font-bold text-slate-900 text-center">${escapeHtml(r.displayId)}</td>
      <td class="py-3 text-center">${escapeHtml(r.clientName)}</td>
      <td class="py-3 text-center">${escapeHtml(r.clientDocLabel)}</td>
      <td class="py-3 text-center">${escapeHtml(r.issueDate || "—")}</td>
      <td class="py-3 text-center">
        <div class="leading-tight">
          <div class="text-[11px] font-bold text-slate-400">Vence</div>
          <div class="font-semibold text-slate-700">${escapeHtml(r.dueDate || "—")}</div>
        </div>
      </td>
      <td class="py-3 text-center">${formatMoney(r.amount, r.currency)}</td>
      <td class="py-3 text-center">
        <span class="inline-flex px-2 py-1 rounded-lg text-xs font-bold ${statusBadgeClass(r.status)}">
          ${r.status}
        </span>
      </td>
      <td class="py-3 text-center">
        <div class="flex justify-center gap-2">
          <button title="Ver / seguimiento" data-action="select" data-id="${r.cuotaId}" class="h-9 w-9 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-center">
            <span class="material-symbols-outlined text-slate-700">touch_app</span>
          </button>
          <button data-action="mark-paid" data-id="${r.cuotaId}" class="h-9 px-3 rounded-xl bg-primary text-white hover:opacity-90 text-sm font-bold">Pagar</button>
          <button data-action="anular" data-id="${r.cuotaId}" class="h-9 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-bold">Anular</button>
        </div>
      </td>
    `;

    tbody.appendChild(tr);
  }

  if (pagination) renderPagination(pagination, totalPages);
}

function renderPagination(container, totalPages) {
  container.innerHTML = "";
  if (totalPages <= 1) return;

  const mkBtn = (label, page, disabled = false) => {
    const btn = document.createElement("button");
    btn.textContent = label;
    btn.disabled = disabled;
    btn.className =
      "h-9 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-bold disabled:opacity-50 disabled:hover:bg-white";
    btn.addEventListener("click", () => {
      state.currentPage = page;
      renderTable();
    });
    return btn;
  };

  container.appendChild(mkBtn("«", 1, state.currentPage === 1));
  container.appendChild(mkBtn("‹", Math.max(1, state.currentPage - 1), state.currentPage === 1));

  const info = document.createElement("span");
  info.className = "text-sm font-bold text-slate-500 px-2";
  info.textContent = `Página ${state.currentPage} / ${totalPages}`;
  container.appendChild(info);

  container.appendChild(mkBtn("›", Math.min(totalPages, state.currentPage + 1), state.currentPage === totalPages));
  container.appendChild(mkBtn("»", totalPages, state.currentPage === totalPages));
}

function onTableClick(e) {
  const btn = e.target.closest("button[data-action]");
  if (!btn) return;

  const action = btn.dataset.action;
  const cuotaId = btn.dataset.id;

  if (action === "select") {
    selectCuota(cuotaId);
    return;
  }

  if (action === "mark-paid") {
    openPayModal(cuotaId);
    return;
  }

  if (action === "anular") {
    const ok = confirm("¿Anular esta cuota?");
    if (!ok) return;
    updateCuota(cuotaId, { status: "ANULADA" });
    if (state.selectedCuotaId === cuotaId) {
      renderSelectedCard();
      const { cuota } = getCuotaById(cuotaId) || {};
      renderFollowupHistory(cuota?.followups || []);
    }
    renderTable();
    return;
  }
}

function selectCuota(cuotaId) {
  const found = getCuotaById(cuotaId);
  if (!found) return;
  state.selectedCuotaId = cuotaId;
  renderSelectedCard();
  renderFollowupHistory(found.cuota.followups || []);
}

/**
 * =========================
 * SELECCION + SEGUIMIENTO
 * =========================
 */
function renderSelectedCard() {
  const el = document.getElementById("selectedInvoiceCard");
  if (!el) return;

  if (!state.selectedCuotaId) {
    el.innerHTML = `
      <p class="text-sm font-bold text-slate-900">Ningún comprobante/cuota seleccionado</p>
      <p class="text-xs text-slate-500">Selecciona una cuota del listado para registrar una gestión.</p>
    `;
    return;
  }

  const { comp, cuota } = getCuotaById(state.selectedCuotaId) || {};
  if (!comp || !cuota) {
    state.selectedCuotaId = null;
    return renderSelectedCard();
  }

  const today = toISODate(new Date());
  const st = computeCuotaStatus(cuota, today);
  const displayId = `${comp.comprobanteNumber}-${cuota.idx}`;

  el.innerHTML = `
    <div class="space-y-2">
      <p class="text-sm font-black text-slate-900">${escapeHtml(displayId)}</p>
      <p class="text-xs text-slate-600">${escapeHtml(comp.clientName)} · ${escapeHtml(comp.clientDocType)} ${escapeHtml(comp.clientDocNumber)} · ${escapeHtml(comp.comprobanteType)}</p>
      <div class="flex items-center justify-between">
        <p class="text-xs text-slate-500">Vence: ${escapeHtml(cuota.dueDate || "—")}</p>
        <span class="px-2 py-1 rounded-lg text-xs font-bold ${statusBadgeClass(st)}">${st}</span>
      </div>
      <p class="text-xs text-slate-500">Monto cuota: <span class="font-bold text-slate-900">${formatMoney(cuota.amount, comp.currency)}</span></p>
    </div>
  `;
}

function onFollowupSubmit(e) {
  e.preventDefault();
  if (!state.selectedCuotaId) return alert("Selecciona una cuota para registrar una gestión.");

  const dateInput = document.getElementById("followupDateInput");
  const channelSelect = document.getElementById("followupChannelSelect");
  const commentInput = document.getElementById("followupCommentInput");

  if (!dateInput.value) return alert("Selecciona la fecha de gestión.");
  if (!channelSelect.value) return alert("Selecciona el medio.");
  if (!commentInput.value.trim()) return alert("Ingresa un comentario.");

  const entry = {
    id: generateId(),
    date: dateInput.value,
    channel: channelSelect.value,
    comment: commentInput.value.trim(),
    createdAt: new Date().toISOString(),
  };

  const { cuota } = getCuotaById(state.selectedCuotaId) || {};
  const current = Array.isArray(cuota?.followups) ? cuota.followups : [];
  const updated = [entry, ...current];

  updateCuota(state.selectedCuotaId, { followups: updated });
  renderFollowupHistory(updated);

  e.currentTarget.reset();
  alert("Gestión registrada ✅");
}

function renderFollowupHistory(history) {
  const container = document.getElementById("followupHistory");
  if (!container) return;

  const list = Array.isArray(history) ? history : [];

  if (list.length === 0) {
    container.innerHTML = `
      <div class="rounded-xl border border-slate-200 bg-white p-4">
        <p class="text-sm font-bold text-slate-900">Sin gestiones</p>
        <p class="text-xs text-slate-500">Aún no hay registros de seguimiento para esta cuota.</p>
      </div>
    `;
    return;
  }

  container.innerHTML = list
    .map(
      (f) => `
      <div class="rounded-xl border border-slate-200 bg-white p-4">
        <div class="flex items-center justify-between">
          <p class="text-sm font-bold text-slate-900">${escapeHtml(f.channel)}</p>
          <p class="text-xs text-slate-500">${escapeHtml(f.date)}</p>
        </div>
        <p class="text-sm text-slate-700 mt-2">${escapeHtml(f.comment)}</p>
      </div>
    `
    )
    .join("\n");
}

/**
 * =========================
 * MODAL CUOTAS
 * =========================
 */

function openPayModal(cuotaId) {
  const modal = document.getElementById("payModal");
  const subtitle = document.getElementById("payModalSubtitle");
  const dateInput = document.getElementById("payDateInput");
  const amountInput = document.getElementById("payAmountInput");
  const hint = document.getElementById("payAmountHint");

  const data = getCuotaById(cuotaId);
  if (!data) return;

  const { cuota, comp } = data;
  const idx = cuota?.idx ?? cuota?.index ?? 0;
  const displayId = `${comp.comprobanteNumber}-${idx}`;

  state.payModalCuotaId = cuotaId;

  if (subtitle) subtitle.textContent = `${displayId} · ${comp.clientName}`;
  if (dateInput) dateInput.value = cuota?.paidAt || toISODate(new Date());
  if (amountInput) amountInput.value = Number(cuota?.amount ?? 0).toFixed(2);
  if (amountInput) { amountInput.readOnly = true; amountInput.disabled = true; }
  if (hint) hint.textContent = `Monto de la cuota: ${formatMoney(cuota?.amount ?? 0, comp.currency)}`;

  if (modal) {
    modal.classList.remove("hidden");
    modal.classList.add("flex");
  }
}

function closePayModal() {
  const modal = document.getElementById("payModal");
  if (modal) {
    modal.classList.add("hidden");
    modal.classList.remove("flex");
  }
  state.payModalCuotaId = null;
}

function savePayModal() {
  const cuotaId = state.payModalCuotaId;
  if (!cuotaId) return;

  const dateInput = document.getElementById("payDateInput");
  const amountInput = document.getElementById("payAmountInput");

  const payDate = dateInput?.value || toISODate(new Date());

  const data = getCuotaById(cuotaId);
  if (!data) return;

  const { cuota } = data;
  const cuotaAmount = Number(cuota?.amount ?? 0);

  if (!payDate) {
    alert("Selecciona una fecha de pago.");
    return;
  }
    const payAmount = cuotaAmount;

  updateCuota(cuotaId, { status: "PAGADA", paidAt: payDate, paidAmount: payAmount });

  closePayModal();

  if (state.selectedCuotaId === cuotaId) {
    renderSelectedCard();
    const { cuota: c2 } = getCuotaById(cuotaId) || {};
    renderFollowupHistory(c2?.followups || []);
  }
  renderTable();
}


function bindInstallmentsModal() {
  const modal = document.getElementById("installmentsModal");
  const closeBtn = document.getElementById("installmentsCloseBtn");
  const cancelBtn = document.getElementById("installmentsCancelBtn");
  const saveBtn = document.getElementById("installmentsSaveBtn");

  if (!modal) return;

  const close = () => {
    modal.classList.add("hidden");
  };

  if (closeBtn) closeBtn.addEventListener("click", close);
  if (cancelBtn) cancelBtn.addEventListener("click", () => {
    // si cancela, vuelve a 1 cuota
    const installmentsInput = document.getElementById("invoiceInstallmentsInput");
    if (installmentsInput) installmentsInput.value = "1";
    state.tempCuotas = null;
    setDueEditable(true);
    const summary = document.getElementById("invoiceInstallmentsSummary");
    if (summary) summary.textContent = "Cuotas: 1";
    close();
  });

  if (saveBtn) saveBtn.addEventListener("click", () => {
    const n = Number(modal.dataset.count || "0");
    const rows = Array.from(modal.querySelectorAll("tr[data-idx]"));

    const cuotas = rows.map((tr) => {
      const due = tr.querySelector("input[data-field='due']")?.value;
      const amt = tr.querySelector("input[data-field='amount']")?.value;
      return { dueDate: due, amount: round2(Number(amt || 0)) };
    });

    if (cuotas.some((q) => !q.dueDate)) return alert("Completa el vencimiento de todas las cuotas.");
    if (cuotas.some((q) => !q.amount || q.amount <= 0)) return alert("Completa el monto de todas las cuotas (mayor a 0).");

    // validar sumatoria contra monto total
    const totalEl = document.getElementById("invoiceAmountInput");
    const total = round2(Number(totalEl?.value || 0));
    if (!total || total <= 0) return alert("Primero ingresa el monto total del comprobante.");

    const sum = round2(cuotas.reduce((a, q) => a + q.amount, 0));
    if (sum !== total) return alert(`La suma de cuotas (${sum}) debe ser igual al monto total (${total}).`);

    state.tempCuotas = cuotas;

    // set dueDate = last cuota
    const lastDue = cuotas.reduce((max, q) => (!max || q.dueDate > max ? q.dueDate : max), null);
    const dueInput = document.getElementById("invoiceDueDateInput");
    if (dueInput && lastDue) dueInput.value = lastDue;

    close();
  });
}

function openInstallmentsModal(count) {
  const modal = document.getElementById("installmentsModal");
  // IDs reales en el HTML
  const tbody = document.getElementById("installmentsTbody");
  const subtitle = document.getElementById("installmentsSubtitle");
  const sumHint = document.getElementById("installmentsSumHint");

  if (!modal || !tbody) return;
  modal.dataset.count = String(count);
  if (subtitle) subtitle.textContent = `Completa vencimientos y montos para ${count} cuota(s). La suma debe igualar el monto total.`;

  // construir tabla
  tbody.innerHTML = "";
  for (let i = 1; i <= count; i++) {
    const tr = document.createElement("tr");
    tr.className = "border-b border-slate-100";
    tr.dataset.idx = String(i);
    tr.innerHTML = `
      <td class="py-3 font-bold text-slate-900">${i}</td>
      <td class="py-3"><input data-field="due" type="date" class="h-10 w-full rounded-xl border border-slate-200 px-3" /></td>
      <td class="py-3"><input data-field="amount" type="number" step="0.01" min="0" class="h-10 w-full rounded-xl border border-slate-200 px-3" placeholder="0.00" /></td>
    `;
    tbody.appendChild(tr);
  }

  // recalcular sumatoria al vuelo
  const recalc = () => {
    const rows = Array.from(modal.querySelectorAll("tr[data-idx]"));
    const sum = round2(
      rows.reduce((acc, tr) => acc + Number(tr.querySelector("input[data-field='amount']")?.value || 0), 0)
    );
    const total = round2(Number(document.getElementById("invoiceAmountInput")?.value || 0));
    if (sumHint) sumHint.textContent = total > 0 ? `Suma: ${sum}  |  Total: ${total}` : `Suma: ${sum}`;
  };

  tbody.querySelectorAll("input").forEach((inp) => inp.addEventListener("input", recalc));
  recalc();

  modal.classList.remove("hidden");
}

/**
 * =========================
 * HELPERS
 * =========================
 */
function generateId() {
  return `id_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function toISODate(d) {
  const dt = new Date(d);
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function clampInt(val, min, max) {
  const n = Number.parseInt(val, 10);
  if (Number.isNaN(n)) return min;
  return Math.min(max, Math.max(min, n));
}

function round2(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

function formatMoney(amount, currency) {
  const n = Number(amount || 0);
  try {
    return new Intl.NumberFormat("es-PE", {
      style: "currency",
      currency: currency || "PEN",
      minimumFractionDigits: 2,
    }).format(n);
  } catch {
    return `${currency || "PEN"} ${n.toFixed(2)}`;
  }
}

function escapeHtml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function statusBadgeClass(status) {
  switch (String(status).toUpperCase()) {
    case "PAGADA":
      return "bg-emerald-50 text-emerald-700 border border-emerald-100";
    case "VENCIDA":
      return "bg-rose-50 text-rose-700 border border-rose-100";
    case "ANULADA":
      return "bg-slate-100 text-slate-600 border border-slate-200";
    default:
      return "bg-amber-50 text-amber-700 border border-amber-100";
  }
}
