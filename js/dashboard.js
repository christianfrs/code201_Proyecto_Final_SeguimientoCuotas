// js/dashboard.js
// Dashboard: métricas, alertas y reportes (seguimiento por cuotas)

import { getAllClients } from "../utils/storage.js";

const INVOICES_KEY = "invoices_fx"; // comprobantes (con cuotas)
const DASH_SELECTED_INVOICE_KEY = "dashboard_selected_invoice_fx"; // cuotaId

const state = {
  start: null,
  end: null,
  pendingPage: 1,
  pendingPerPage: 5,
};

// Escapa texto para insertar seguro en HTML (evita XSS y HTML roto)
function escapeHtml(input) {
  const s = String(input ?? "");
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&#39;");
}


function formatMoney(value, currency = "PEN") {
  const n = Number(value);
  if (!Number.isFinite(n)) return "S/ 0.00";
  // Formato estilo Perú por defecto (S/ 1,234.56). Si el navegador soporta Intl, úsalo.
  try {
    const fmt = new Intl.NumberFormat("es-PE", { style: "currency", currency, minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return fmt.format(n);
  } catch (_) {
    // Fallback simple
    return `S/ ${n.toFixed(2)}`;
  }
}



function getFirstEl(ids) {
  for (const id of ids) {
    const el = document.getElementById(id);
    if (el) return el;
  }
  return null;
}

function getChartHost(el) {
  if (!el) return null;

  // Si el contenedor es un <svg> preexistente, usamos su padre como host
  // para poder inyectar un SVG responsive sin pelear con atributos previos.
  if (el.tagName === "svg" || el.tagName === "SVG") {
    return el.parentElement || el;
  }

  return el;
}

function normalizeChartContainer(el) {
  if (!el) return;

  // Muchos contenedores vienen con clases flex + height fija (h-48) que
  // hacen que el SVG se encoja y quede “perdido” en una esquina.
  const remove = ["flex","items-end","items-center","justify-around","justify-between","h-48","h-56","gap-4","px-4"];
  remove.forEach(c => el.classList && el.classList.remove(c));

  el.style.display = "block";
  el.style.width = "100%";
  el.style.height = "auto";
}

function showFatalError(err) {
  console.error(err);
  const targets = [
    getFirstEl(["statusBarChart","estadoBarChart","estadoCuotasChart"]),
    getFirstEl(["monthlyLineChart","recaudacionMensualChart","revenueLineChart"]),
    document.getElementById("recentInvoicesTbody"),
  ].filter(Boolean);

  targets.forEach((t) => {
    if (t.tagName === "TBODY") {
      t.innerHTML = `<tr><td colspan="8" class="py-6 text-center text-slate-500">Error al cargar dashboard. Revisa consola.</td></tr>`;
    } else {
      t.innerHTML = `<div class="w-full text-center text-slate-500 text-sm py-8">Error al cargar dashboard. Revisa consola.</div>`;
    }
  });
}

document.addEventListener("DOMContentLoaded", () => {
  try {
    bindUI();
    initDefaultRange();
    renderAll();
  } catch (err) {
    showFatalError(err);
  }
});
function bindUI() {
  // Controles de rango en la barra superior (headerActions)
  mountHeaderRangeControls();

  const exportStatusBtn = document.getElementById("exportStatusChartBtn");
  const exportRevenueBtn = document.getElementById("exportRevenueChartBtn");
  if (exportStatusBtn) exportStatusBtn.addEventListener("click", () => exportSVGFromWrapper(getFirstEl(["statusBarChart","estadoBarChart","estadoCuotasChart"])?.id || "statusBarChart", "estado-comprobantes.svg"));
  if (exportRevenueBtn) exportRevenueBtn.addEventListener("click", () => exportSVGFromWrapper(getFirstEl(["monthlyLineChart","recaudacionMensualChart","revenueLineChart"])?.id || "monthlyLineChart", "recaudacion-mensual.svg"));

  const addClientBtn = document.getElementById("quickAddClientBtn");
  const addInvoiceBtn = document.getElementById("quickAddInvoiceBtn");

  if (addClientBtn) addClientBtn.addEventListener("click", () => (window.location.href = "clientes.html"));
  if (addInvoiceBtn) addInvoiceBtn.addEventListener("click", () => (window.location.href = "facturas.html"));

  // Paginación de comprobantes pendientes
  const prevBtn = document.getElementById("pendingPrevBtn");
  const nextBtn = document.getElementById("pendingNextBtn");
  if (prevBtn) {
    prevBtn.addEventListener("click", () => {
      state.pendingPage = Math.max(1, state.pendingPage - 1);
      renderAll();
    });
  }
  if (nextBtn) {
    nextBtn.addEventListener("click", () => {
      state.pendingPage += 1;
      renderAll();
    });
  }

  // Aplicar filtro por rango
  const applyBtn = document.getElementById("applyFilterBtn");
  if (applyBtn) {
    applyBtn.addEventListener("click", () => {
      const start = document.getElementById("filterStart")?.value || "";
      const end = document.getElementById("filterEnd")?.value || "";
      if (start && end && start > end) {
        alert("El rango es inválido: 'Desde' no puede ser mayor que 'Hasta'.");
        return;
      }
      state.start = start || null;
      state.end = end || null;
      state.pendingPage = 1;
      renderAll();
    });
  }
}

function mountHeaderRangeControls() {
  const host = document.getElementById("headerActions");
  if (!host) return;

  // Evita montar dos veces
  if (document.getElementById("filterStart") && document.getElementById("filterEnd") && document.getElementById("applyFilterBtn")) return;

  host.innerHTML = `
    <div class="flex items-center gap-2 bg-white/10 rounded-2xl px-3 py-2">
      <span class="material-symbols-outlined text-white/90">calendar_today</span>
      <input id="filterStart" type="date" class="h-9 rounded-xl border border-white/20 bg-white/10 text-white placeholder-white/60 focus:ring-0 focus:border-white/30" />
      <span class="text-white/70 text-sm font-bold">–</span>
      <input id="filterEnd" type="date" class="h-9 rounded-xl border border-white/20 bg-white/10 text-white placeholder-white/60 focus:ring-0 focus:border-white/30" />
      <button id="applyFilterBtn" class="h-9 px-3 rounded-xl bg-white text-primary font-extrabold hover:bg-white/90">Aplicar</button>
    </div>
  `;
}

function initDefaultRange() {
  // Asegura que el header (main.js) ya montó los inputs.
  // Si por cualquier motivo aún no existen, los montamos aquí y salimos.
  if (!document.getElementById("filterStart") || !document.getElementById("filterEnd")) {
    mountHeaderRangeControls();
  }

  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), 1);
  const end   = new Date(now.getFullYear(), now.getMonth() + 1, 0);

  const sVal = toYMD(start);
  const eVal = toYMD(end);

  const sEl = document.getElementById("filterStart");
  const eEl = document.getElementById("filterEnd");
  if (sEl) sEl.value = sVal;
  if (eEl) eEl.value = eVal;

  state.start = sVal;
  state.end = eVal;
}


function renderAll() {
  const clients = safeGetClients();
  const comprobantes = safeGetComprobantes();

  const cuotasTodas = flattenCuotas(comprobantes);

  // El rango en dashboard se interpreta como rango de VENCIMIENTO (cuotas)
  const cuotasPeriodo = cuotasTodas.filter((q) => q.dueDate && inRange(q.dueDate, state.start, state.end));

  renderRangeLabel();
  renderStats(cuotasTodas, cuotasPeriodo);
  renderAlerts(cuotasTodas, clients);
  renderStatusChart(cuotasPeriodo);
  renderRevenueChart(cuotasTodas);
  renderOldestPendingComprobantes(comprobantes, cuotasTodas);
}

// =============================
// Data helpers
// =============================
function safeGetClients() {
  try {
    return getAllClients() || [];
  } catch {
    return [];
  }
}

function safeGetComprobantes() {
  try {
    const raw = JSON.parse(localStorage.getItem(INVOICES_KEY)) || [];
    return raw.map(normalizeComprobante);
  } catch {
    return [];
  }
}

function normalizeComprobante(c) {
  // Normaliza comprobantes antiguos y nuevos a un formato único para el dashboard.
  // Soporta:
  // - Formato "nuevo" (facturas.js): { id, clientName, clientDocNumber, issueDate, currency, cuotas:[{idx,dueDate,amount,status,paidAmount,paidAt,followups}] }
  // - Formato "antiguo": cuotas con { vencimiento, monto, estado, pagos:[{fecha,monto}], seguimientos:[{fecha,medio,comentario}] }
  // - Formato "sin cuotas": { amount, dueDate, status, followups, paidAt, ... }

  const id = c.id || c.comprobanteId || c.comprobante || c.numero || c.invoiceId || cryptoFallbackId();

  const clientName =
    c.clientName ||
    c.cliente ||
    c.customerName ||
    c.nombreCliente ||
    (c.client && c.client.name) ||
    "—";

  const clientDocNumber =
    c.clientDocNumber ||
    c.documento ||
    c.customerDoc ||
    c.numeroDocumento ||
    c.ruc ||
    c.dni ||
    c.clientRuc ||
    (c.client && (c.client.ruc || c.client.dni)) ||
    "—";

  const docDigits = String(clientDocNumber || "").replace(/\D/g, "");
  const clientDocType =
    c.clientDocType ||
    (docDigits.length === 8 ? "DNI" : docDigits.length === 11 ? "RUC" : "DOC");

  const comprobanteType =
    c.comprobanteType ||
    c.tipoComprobante ||
    c.tipo ||
    (docDigits.length === 8 ? "BOLETA" : "FACTURA");

  const comprobanteNumber =
    c.comprobanteNumber ||
    c.comprobanteNumero ||
    c.invoiceNumber ||
    c.numeroComprobante ||
    c.nroComprobante ||
    c.codigo ||
    id;

  const currency = (c.currency || c.moneda || "PEN").toUpperCase();

  const issueDate = c.issueDate || c.emision || c.fechaEmision || c.fecha || c.createdAt || null;

  if (Array.isArray(c.cuotas)) {
    const cuotas = c.cuotas.map((q, i) => normalizeCuota(q, id, i, currency));
    const installmentsCount = c.installmentsCount || c.nCuotas || c.cantidadCuotas || cuotas.length || 1;

    const dueDate =
      c.dueDate ||
      c.vencimiento ||
      c.fechaVencimiento ||
      (cuotas.length ? cuotas.map((x) => x.dueDate).filter(Boolean).sort().slice(-1)[0] : null);

    const totalAmount =
      Number(c.totalAmount ?? c.montoTotal ?? c.amount ?? c.monto ?? 0) ||
      cuotas.reduce((s, q) => s + (Number(q.amount) || 0), 0);

    return {
      id,
      clientId: c.clientId || c.clienteId || c.customerId || null,
      clientName,
      clientDocNumber,
      clientDocType,
      comprobanteType,
      comprobanteNumber,
      totalAmount,
      currency,
      issueDate,
      dueDate,
      installmentsCount,
      cuotas,
      createdAt: c.createdAt || issueDate || new Date().toISOString(),
    };
  }

  const cuota = normalizeCuota(
    {
      idx: 0,
      dueDate: c.dueDate || c.vencimiento,
      amount: c.amount ?? c.monto ?? 0,
      status: c.status || c.estado || "PENDIENTE",
      followups: c.followups || c.seguimientos || [],
      paidAt: c.paidAt || null,
      paidAmount: c.paidAmount ?? 0,
      pagos: c.pagos,
    },
    id,
    0,
    currency
  );

  return {
    id,
    clientId: c.clientId || null,
    clientName,
    clientDocNumber,
    clientDocType,
    comprobanteType,
    comprobanteNumber,
    totalAmount: Number(c.totalAmount ?? c.amount ?? c.monto ?? cuota.amount ?? 0) || 0,
    currency,
    issueDate,
    dueDate: cuota.dueDate,
    installmentsCount: 1,
    cuotas: [cuota],
    createdAt: c.createdAt || issueDate || new Date().toISOString(),
  };
}

function normalizeCuota(q, compId, fallbackIndex, currency) {
  const idx = Number(q.idx ?? q.index ?? q.correlativo ?? fallbackIndex ?? 0);

  const dueDate = q.dueDate || q.vencimiento || q.fechaVencimiento || q.fechaVenc || null;
  const amount = Number(q.amount ?? q.monto ?? q.montoCuota ?? q.total ?? 0) || 0;

  const rawStatus = (q.status || q.estado || "PENDIENTE").toString().toUpperCase();
  const status = ["PENDIENTE", "PAGADA", "VENCIDA", "ANULADA"].includes(rawStatus) ? rawStatus : "PENDIENTE";

  const pagos = Array.isArray(q.pagos) ? q.pagos : [];
  const paidAmountFromPagos = pagos.reduce((s, p) => s + (Number(p.monto ?? p.amount ?? 0) || 0), 0);
  const paidAmount = Number(q.paidAmount ?? q.montoPagado ?? 0) || paidAmountFromPagos || 0;

  const paidAt =
    q.paidAt ||
    q.fechaPago ||
    (pagos.length
      ? (pagos
          .map((p) => p.fecha || p.date)
          .filter(Boolean)
          .sort()
          .slice(-1)[0] || null)
      : null);

  const followups = Array.isArray(q.followups)
    ? q.followups
    : Array.isArray(q.seguimientos)
      ? q.seguimientos.map((s) => ({
          date: s.fecha || s.date || null,
          channel: s.medio || s.channel || "—",
          notes: s.comentario || s.notes || "",
        }))
      : Array.isArray(q.gestiones)
        ? q.gestiones
        : [];

  const cuotaId = q.cuotaId || q.id || `${compId}::${idx}`;

  return {
    idx,
    index: idx,
    cuotaId,
    dueDate,
    amount,
    status,
    currency: (q.currency || currency || "PEN").toUpperCase(),
    paidAmount,
    paidAt,
    followups,
    createdAt: q.createdAt || q.fechaEmision || q.emision || new Date().toISOString(),
  };
}

function cryptoFallbackId() {
  try {
    if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID();
  } catch {}
  return `C-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
}


function flattenCuotas(comprobantes) {
  const rows = [];
  comprobantes.forEach((c) => {
    const cuotas = Array.isArray(c.cuotas) ? c.cuotas : [];
    cuotas.forEach((q) => {
      const status = computeCuotaStatus(q);
      const idx = q.idx ?? q.index ?? 0;
      rows.push({
        comprobanteId: c.id,
        comprobanteNumber: c.comprobanteNumber,
        comprobanteType: c.comprobanteType,
        clientName: c.clientName,
        clientDocNumber: c.clientDocNumber,
        clientId: c.clientId,
        currency: c.currency,
        issueDate: c.issueDate,
        cuotaIndex: idx,
        cuotaId: q.cuotaId || `${c.id}::${idx}`,
        dueDate: q.dueDate,
        amount: Number(q.amount) || 0,
        status,
        paidAt: q.paidAt || null,
        paidAmount: Number(q.paidAmount ?? 0),
        createdAt: q.createdAt || c.createdAt,
      });
    });
  });
  // más reciente primero
  rows.sort((a, b) => (b.createdAt || "").localeCompare(a.createdAt || ""));
  return rows;
}

function computeCuotaStatus(q) {
  const st = (q.status || "PENDIENTE").toUpperCase();
  if (st !== "PENDIENTE") return st;
  const today = toYMD(new Date());
  return q.dueDate && q.dueDate < today ? "VENCIDA" : "PENDIENTE";
}

function toYMD(d) {
  const dt = new Date(d);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const day = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function inRange(dateYMD, start, end) {
  if (!dateYMD) return false;
  if (start && dateYMD < start) return false;
  if (end && dateYMD > end) return false;
  return true;
}

function sumByCurrency(rows, predicate, usePaidAmount = false) {
  const acc = {};
  rows.filter(predicate).forEach((r) => {
    const cur = (r.currency || "PEN").toUpperCase();
    const base = usePaidAmount ? (Number(r.paidAmount) || (r.status === "PAGADA" ? Number(r.amount) : 0)) : (Number(r.amount) || 0);
    acc[cur] = (acc[cur] || 0) + base;
  });
  return acc;
}

function formatCurrencySummary(byCurrency) {
  const entries = Object.entries(byCurrency);
  if (entries.length === 0) return "0";
  entries.sort(([a], [b]) => {
    if (a === "PEN") return -1;
    if (b === "PEN") return 1;
    return a.localeCompare(b);
  });
  return entries
    .map(([cur, total]) => `${cur} ${formatNumber(total)}`)
    .join(" · ");
}

function formatNumber(n) {
  try {
    return new Intl.NumberFormat("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);
  } catch {
    return Number(n || 0).toFixed(2);
  }
}

// =============================
// UI renders
// =============================
function renderRangeLabel() {
  // Sincroniza valores del selector (en header)
  const s = document.getElementById("filterStart");
  const e = document.getElementById("filterEnd");
  if (s && state.start) s.value = state.start;
  if (e && state.end) e.value = state.end;
}


function renderStats(cuotasTodas, cuotasPeriodo) {
  const end = state.end || toYMD(new Date());

  // KPI 1: cuotas pendientes que vencen dentro del rango elegido
  const cuotasPendientesEnRango = cuotasPeriodo.filter((q) => q.status === "PENDIENTE" || q.status === "VENCIDA");
  const kpi1 = document.getElementById("statTotalClientes");
  if (kpi1) kpi1.textContent = String(cuotasPendientesEnRango.length);
  const kpi1Hint = document.getElementById("statClientesHint");
  if (kpi1Hint) kpi1Hint.textContent = `Periodo: ${state.start || "—"} – ${state.end || "—"}`;

  // KPI 2: cuotas pendientes hasta la fecha FIN del rango (incluye periodos previos)
  const cuotasPendientesHastaFin = cuotasTodas.filter(
    (q) => (q.status === "PENDIENTE" || q.status === "VENCIDA") && q.dueDate && q.dueDate <= end
  );
  const kpi2 = document.getElementById("statTotalComprobantes");
  if (kpi2) kpi2.textContent = String(cuotasPendientesHastaFin.length);
  const kpi2Hint = document.getElementById("statComprobantesHint");
  if (kpi2Hint) kpi2Hint.textContent = `Solo hasta: ${end}`;

  // Montos (por cuotas)
  const montoPendiente = document.getElementById("statMontoPendiente");
  const pendingByCur = sumByCurrency(cuotasPendientesHastaFin, () => true);
  if (montoPendiente) montoPendiente.textContent = formatCurrencySummary(pendingByCur);

  const montoCobrado = document.getElementById("statMontoCobrado");
  const paidInRange = cuotasPeriodo.filter((q) => q.status === "PAGADA");
  const paidByCur = sumByCurrency(paidInRange, () => true, true);
  if (montoCobrado) montoCobrado.textContent = formatCurrencySummary(paidByCur);
}

function renderAlerts(cuotasTodas, clients) {
  const wrap = document.getElementById("alertsContainer");
  if (!wrap) return;

  const today = toYMD(new Date());
  const soonLimit = addDaysYMD(today, 5);

  const titleHint = document.getElementById("alertsTodayHint");
  if (titleHint) titleHint.textContent = `(respecto a hoy: ${today})`;

  const pending = cuotasTodas.filter((q) => q.status === "PENDIENTE" || q.status === "VENCIDA");

  const vencidas = pending.filter((q) => q.dueDate && q.dueDate < today);
  const proximas = pending.filter((q) => q.dueDate && q.dueDate >= today && q.dueDate <= soonLimit);

  const items = [...vencidas, ...proximas].slice(0, 6);

  if (items.length === 0) {
    wrap.innerHTML = `
      <div class="rounded-xl border border-slate-200 bg-white p-5">
        <p class="font-extrabold text-slate-900">Sin alertas</p>
        <p class="text-sm text-slate-500">No hay cuotas pendientes próximas a vencer ni vencidas.</p>
      </div>
    `;
    return;
  }

  wrap.innerHTML = items
    .map((q) => {
      const idx = q.cuotaIndex ?? 0;
      const displayId = `${q.comprobanteNumber}-${idx}`;
      const estado = q.dueDate && q.dueDate < today ? "VENCIDA" : "POR VENCER";
      const badge = estado === "VENCIDA" ? "bg-rose-100 text-rose-700" : "bg-amber-100 text-amber-700";

      const client = clients.find((c) => c.id === q.clientId) || null;
      const mail = client?.email || "";

      return `
        <div class="rounded-2xl border border-slate-200 bg-white p-5 flex flex-col gap-4">
          <div class="flex items-start justify-between gap-4">
            <div>
              <p class="text-lg font-extrabold text-slate-900">${escapeHtml(displayId)}</p>
              <p class="text-sm text-slate-500">${escapeHtml(q.clientName)} · Vence: ${escapeHtml(q.dueDate || "—")} · ${formatMoney(q.amount, q.currency)}</p>
            </div>
            <span class="px-3 py-1 rounded-full text-xs font-extrabold ${badge}">${estado}</span>
          </div>
          <div class="flex gap-3">
            <button data-action="go" data-id="${q.cuotaId}" class="h-10 px-5 rounded-full bg-primary text-white font-extrabold hover:opacity-90">Gestionar</button>
            <button data-action="mail" data-mail="${escapeHtml(mail)}" data-id="${q.cuotaId}" class="h-10 px-5 rounded-full border border-slate-200 bg-white font-extrabold hover:bg-slate-50">Recordatorio</button>
          </div>
        </div>
      `;
    })
    .join("");

  wrap.querySelectorAll("button[data-action='go']").forEach((btn) => {
    btn.addEventListener("click", () => {
      const cuotaId = btn.dataset.id;
      localStorage.setItem(DASH_SELECTED_INVOICE_KEY, cuotaId);
      window.location.href = "facturas.html";
    });
  });

  wrap.querySelectorAll("button[data-action='mail']").forEach((btn) => {
    btn.addEventListener("click", () => {
      const mail = btn.dataset.mail || "";
      if (!mail) {
        alert("El cliente no tiene correo registrado.");
        return;
      }
      const subject = encodeURIComponent("Recordatorio de pago");
      const body = encodeURIComponent("Hola, te recordamos que tienes una cuota pendiente de pago. Gracias.");
      window.location.href = `mailto:${mail}?subject=${subject}&body=${body}`;
    });
  });
}


function addDaysYMD(ymd, days) {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  return toYMD(dt);
}

// =============================
// Charts
// =============================
function renderStatusChart(cuotas) {
  let wrap = getFirstEl(["statusBarChart","estadoBarChart","estadoCuotasChart"]);
  wrap = getChartHost(wrap);
  if (!wrap) return;
  normalizeChartContainer(wrap);

  const counts = {
    PAGADA: 0,
    PENDIENTE: 0,
    VENCIDA: 0,
    ANULADA: 0,
  };
  cuotas.forEach((q) => {
    const st = q.status in counts ? q.status : "PENDIENTE";
    counts[st] += 1;
  });

  const data = [
    { label: "PAGADA", value: counts.PAGADA, color: "#16a34a" },
    { label: "PENDIENTE", value: counts.PENDIENTE, color: "#f59e0b" },
    { label: "VENCIDA", value: counts.VENCIDA, color: "#ef4444" },
    { label: "ANULADA", value: counts.ANULADA, color: "#94a3b8" },
  ];

  const totalCount = data.reduce((s,d)=>s+d.value,0);
  if (totalCount === 0) {
    wrap.innerHTML = `<div class="w-full text-center text-slate-500 text-sm py-8">Sin datos para el rango seleccionado.</div>`;
    return;
  }

  // --- estética / distribución ---
  // El SVG se reescala con viewBox, pero usamos un lienzo más amplio para que las etiquetas se lean.
  const max = Math.max(1, ...data.map((d) => d.value));
  const width = 760;
  const height = 320;
  const paddingL = 66;
  const paddingR = 40;
  const paddingT = 30;
  const paddingB = 70;
  const plotW = width - paddingL - paddingR;
  const plotH = height - paddingT - paddingB;

  const bars = data.length;
  const barW = Math.max(64, Math.min(110, Math.floor(plotW / (bars * 2))));
  const gap = bars > 1 ? (plotW - barW * bars) / (bars - 1) : 0;
  const baseY = paddingT + plotH;

  const axisColor = "#cbd5e1";
  const labelColor = "#0f172a";
  const subLabelColor = "#334155";
  const gridColor = "#e2e8f0";

  // Eje Y (4 líneas)
  const gridLines = 4;
  const yGrid = Array.from({ length: gridLines + 1 }, (_, i) => {
    const t = i / gridLines;
    const y = baseY - t * plotH;
    const v = Math.round(t * max);
    return {
      y,
      v,
    };
  });

  const svgBars = data
    .map((d, i) => {
      const x = paddingL + i * (barW + gap);
      const barH = Math.round((plotH * d.value) / max);
      const y = baseY - barH;
      return `
        <g>
          <text x="${x + barW / 2}" y="${y - 12}" text-anchor="middle" font-size="14" font-weight="800" fill="${labelColor}">${d.value}</text>
          <rect x="${x}" y="${y}" width="${barW}" height="${barH}" rx="14" fill="${d.color}" opacity="0.92"></rect>
          <text x="${x + barW / 2}" y="${baseY + 34}" text-anchor="middle" font-size="13" font-weight="900" fill="${subLabelColor}">${d.label}</text>
        </g>
      `;
    })
    .join("");

  const yAxis = yGrid
    .map(({ y, v }, i) => {
      const dash = i === 0 ? "" : "stroke-dasharray=\"4 6\"";
      return `
        <g>
          <line x1="${paddingL}" y1="${y}" x2="${width - paddingR}" y2="${y}" stroke="${gridColor}" stroke-width="2" ${dash}></line>
          <text x="${paddingL - 12}" y="${y + 5}" text-anchor="end" font-size="12" font-weight="700" fill="#64748b">${v}</text>
        </g>
      `;
    })
    .join("");

  wrap.style.minHeight = "340px";
  wrap.innerHTML = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="100%" height="320" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Estado de cuotas" style="display:block;width:100%;height:320px;">
      <rect x="0" y="0" width="${width}" height="${height}" fill="white"></rect>
      ${yAxis}
      <line x1="${paddingL}" y1="${baseY}" x2="${width - paddingR}" y2="${baseY}" stroke="${axisColor}" stroke-width="2"></line>
      ${svgBars}
    </svg>
    <p class="mt-4 text-sm text-slate-500">Distribución por estado (cuotas con vencimiento en rango).</p>
  `;
}


function renderRevenueChart(cuotasTodas) {
  let wrap = getFirstEl(["monthlyLineChart","recaudacionMensualChart","revenueLineChart"]);
  wrap = getChartHost(wrap);
  if (!wrap) return;
  normalizeChartContainer(wrap);

  if (!Array.isArray(cuotasTodas) || cuotasTodas.length === 0) {
    wrap.innerHTML = `<div class="w-full text-center text-slate-500 text-sm py-8">Sin datos para el rango seleccionado.</div>`;
    return;
  }

  // Curvas (últimos 6 meses) tomando como referencia el FIN del rango.
  const endRef = state.end ? new Date(state.end) : new Date();
  const months = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(endRef.getFullYear(), endRef.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    months.push({ key, label: key, expected: 0, collected: 0 });
  }
  const map = new Map(months.map((m) => [m.key, m]));

  // Esperado: por fecha de vencimiento (dueDate)
  cuotasTodas.forEach((q) => {
    if (!q.dueDate) return;
    const key = String(q.dueDate).slice(0, 7);
    if (map.has(key)) {
      map.get(key).expected += Number(q.amount || 0);
    }
  });

  // Recaudado: por fecha de pago (paidAt)
  cuotasTodas
    .filter((q) => q.status === "PAGADA" && q.paidAt)
    .forEach((q) => {
      const key = String(q.paidAt).slice(0, 7);
      if (map.has(key)) {
        map.get(key).collected += Number(q.paidAmount || q.amount || 0);
      }
    });

  const data = months;

  const width = 760;
  const height = 320;
  const paddingL = 72;
  const paddingR = 40;
  const paddingT = 24;
  const paddingB = 72;
  const plotW = width - paddingL - paddingR;
  const plotH = height - paddingT - paddingB;

  const max = Math.max(1, ...data.flatMap((d) => [d.expected, d.collected]));

  const pts = (field) =>
    data.map((d, i) => {
      const x = paddingL + (i * plotW) / (data.length - 1);
      const y = paddingT + plotH - (plotH * d[field]) / max;
      return { x, y, v: d[field], label: d.label };
    });

  const expectedPts = pts("expected");
  const collectedPts = pts("collected");

  const pathOf = (points) => points.map((p, i) => (i === 0 ? `M ${p.x} ${p.y}` : `L ${p.x} ${p.y}`)).join(" ");

  const expectedPath = pathOf(expectedPts);
  const collectedPath = pathOf(collectedPts);

  const expectedDots = expectedPts.map((p) => `<circle cx="${p.x}" cy="${p.y}" r="5" fill="#f59e0b"></circle>`).join("");
  const collectedDots = collectedPts.map((p) => `<circle cx="${p.x}" cy="${p.y}" r="5" fill="#0d46a0"></circle>`).join("");

  const xlabels = expectedPts
    .map((p) => `<text x="${p.x}" y="${height - 18}" text-anchor="middle" font-size="13" font-weight="900" fill="#0f172a">${p.label.slice(5)}</text>`)
    .join("");

  const yGridLines = 4;
  const yGrid = Array.from({ length: yGridLines + 1 }, (_, i) => {
    const t = i / yGridLines;
    const y = paddingT + plotH - t * plotH;
    const v = Math.round(t * max);
    return { y, v };
  });

  const yAxis = yGrid
    .map(({ y, v }, i) => {
      const dash = i === 0 ? "" : "stroke-dasharray=\"4 6\"";
      return `
        <g>
          <line x1="${paddingL}" y1="${y}" x2="${width - paddingR}" y2="${y}" stroke="#e2e8f0" stroke-width="2" ${dash}></line>
          <text x="${paddingL - 12}" y="${y + 5}" text-anchor="end" font-size="12" font-weight="800" fill="#475569">${formatMoney(v).replace(/^S\/\s?/, "")}</text>
        </g>
      `;
    })
    .join("");

  wrap.style.minHeight = "340px";
  wrap.innerHTML = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="100%" height="320" preserveAspectRatio="xMidYMid meet" role="img" aria-label="Recaudación (esperado vs recaudado)" style="display:block;width:100%;height:320px;">
      <rect x="0" y="0" width="${width}" height="${height}" fill="white"></rect>
      ${yAxis}
      <line x1="${paddingL}" y1="${paddingT + plotH}" x2="${width - paddingR}" y2="${paddingT + plotH}" stroke="#cbd5e1" stroke-width="2"></line>

      <!-- Esperado -->
      <path d="${expectedPath}" fill="none" stroke="#f59e0b" stroke-width="4" stroke-linecap="round" stroke-dasharray="7 7"></path>
      ${expectedDots}

      <!-- Recaudado -->
      <path d="${collectedPath}" fill="none" stroke="#0d46a0" stroke-width="4" stroke-linecap="round"></path>
      ${collectedDots}

      <!-- Leyenda -->
      <g>
        <circle cx="${paddingL + 10}" cy="${paddingT + 10}" r="5" fill="#0d46a0"></circle>
        <text x="${paddingL + 22}" y="${paddingT + 14}" font-size="12" font-weight="800" fill="#334155">Recaudado</text>
        <circle cx="${paddingL + 112}" cy="${paddingT + 10}" r="5" fill="#f59e0b"></circle>
        <text x="${paddingL + 124}" y="${paddingT + 14}" font-size="12" font-weight="800" fill="#334155">Esperado</text>
      </g>

      ${xlabels}
    </svg>
    <p class="mt-4 text-sm text-slate-500">Curvas: esperado (por vencimiento) vs recaudado (por pagos), últimos 6 meses respecto al fin del rango.</p>
  `;
}


// =============================
// Tabla: comprobantes pendientes más antiguos (paginado)
// =============================
function renderOldestPendingComprobantes(comprobantes, cuotasTodas) {
  const tbody = document.getElementById("recentInvoicesTbody");
  if (!tbody) return;

  const pageLabel = document.getElementById("pendingPageLabel");
  const prevBtn = document.getElementById("pendingPrevBtn");
  const nextBtn = document.getElementById("pendingNextBtn");

  const end = state.end || toYMD(new Date());

  const cuotasByComp = new Map();
  cuotasTodas.forEach((q) => {
    if (!cuotasByComp.has(q.comprobanteId)) cuotasByComp.set(q.comprobanteId, []);
    cuotasByComp.get(q.comprobanteId).push(q);
  });

  // Solo comprobantes que aún tienen cuotas pendientes (al menos 1), ordenados del más antiguo al más reciente.
  // "Pendiente" se interpreta como: existe cuota con estado PENDIENTE/VENCIDA y vencimiento <= fin del rango.
  const pendingCompIds = new Set(
    cuotasTodas
      .filter((q) => (q.status === "PENDIENTE" || q.status === "VENCIDA") && q.dueDate && q.dueDate <= end)
      .map((q) => q.comprobanteId)
  );

  const allPendingComps = [...comprobantes]
    .filter((c) => pendingCompIds.has(c.id))
    .sort((a, b) => (a.issueDate || a.createdAt || "").localeCompare(b.issueDate || b.createdAt || ""));

  const totalPages = Math.max(1, Math.ceil(allPendingComps.length / state.pendingPerPage));
  state.pendingPage = Math.min(state.pendingPage, totalPages);
  const startIdx = (state.pendingPage - 1) * state.pendingPerPage;
  const comps = allPendingComps.slice(startIdx, startIdx + state.pendingPerPage);

  if (pageLabel) pageLabel.textContent = `Página ${state.pendingPage} de ${totalPages}`;
  if (prevBtn) prevBtn.disabled = state.pendingPage <= 1;
  if (nextBtn) nextBtn.disabled = state.pendingPage >= totalPages;

  tbody.innerHTML = "";

  if (allPendingComps.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="8" class="px-6 py-8 text-center text-slate-500">No hay registros.</td>
      </tr>
    `;
    return;
  }

  comps.forEach((c) => {
    const cuotas = cuotasByComp.get(c.id) || [];
    const totalCuotas = cuotas.length || (Array.isArray(c.cuotas) ? c.cuotas.length : 0);

    const pagadas = cuotas.filter((q) => q.status === "PAGADA").length;
    const montoTotal = cuotas.reduce((s, q) => s + Number(q.amount || 0), 0);
    const montoPagado = cuotas.reduce((s, q) => s + Number(q.paidAmount || 0), 0);

    const vencFinal = (cuotas.map((q) => q.dueDate).filter(Boolean).sort().slice(-1)[0]) || "—";

    const estado = computeComprobanteStatus(c, cuotas);

    const tr = document.createElement("tr");
    tr.className = "border-t border-slate-100";

    tr.innerHTML = `
      <td class="px-6 py-4 text-center font-extrabold text-slate-900">${escapeHtml(c.comprobanteNumber || c.id)}</td>
      <td class="px-6 py-4 text-center">${escapeHtml(c.clientName || "—")}</td>
      <td class="px-6 py-4 text-center">${escapeHtml(vencFinal)}</td>
      <td class="px-6 py-4 text-center font-bold">${pagadas}/${totalCuotas}</td>
      <td class="px-6 py-4 text-center">${formatMoney(montoTotal, c.currency)}</td>
      <td class="px-6 py-4 text-center">${formatMoney(montoPagado, c.currency)}</td>
      <td class="px-6 py-4 text-center">
        <span class="inline-flex px-3 py-1 rounded-full text-xs font-extrabold ${statusPillClass(estado)}">${estado}</span>
      </td>
      <td class="px-6 py-4 text-center">
        <button data-action="goto-comp" data-id="${c.id}" class="h-9 px-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 font-bold">Seguimiento</button>
      </td>
    `;
    tbody.appendChild(tr);
  });

  // acciones
  tbody.querySelectorAll("button[data-action='goto-comp']").forEach((btn) => {
    btn.addEventListener("click", () => {
      const compId = btn.dataset.id;
      localStorage.setItem(DASH_SELECTED_INVOICE_KEY, `${compId}::0`);
      window.location.href = "facturas.html";
    });
  });
}

function computeComprobanteStatus(comp, cuotas) {
  const qs = cuotas.length ? cuotas : [];
  if (qs.length === 0) return "PENDIENTE";

  if (qs.every((q) => q.status === "ANULADA")) return "ANULADA";
  if (qs.every((q) => q.status === "PAGADA")) return "PAGADA";

  // Si alguna cuota está vencida (ya calculada), marcamos el comprobante como VENCIDA
  if (qs.some((q) => q.status === "VENCIDA")) return "VENCIDA";

  // Si no es todo pagado y no hay vencidas, queda como PENDIENTE
  return "PENDIENTE";
}



function exportSVGFromWrapper(wrapperId, filename) {
  const wrap = document.getElementById(wrapperId);
  if (!wrap) return;
  const svg = wrap.tagName?.toLowerCase() === "svg" ? wrap : wrap.querySelector('svg');
  if (!svg) return;

  const clone = svg.cloneNode(true);
  // asegurar namespace
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const src = new XMLSerializer().serializeToString(clone);
  const blob = new Blob([src], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function statusPillClass(status) {
  switch (status) {
    case "PAGADA":
      return "bg-emerald-100 text-emerald-700";
    case "PENDIENTE":
      return "bg-amber-100 text-amber-700";
    case "VENCIDA":
      return "bg-rose-100 text-rose-700";
    case "ANULADA":
      return "bg-slate-200 text-slate-700";
    default:
      return "bg-slate-100 text-slate-700";
  }
}
