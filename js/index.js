// js/index.js
// KPIs rápidos en la pantalla de Inicio

import { getAllClients } from "../utils/storage.js";

const INVOICES_KEY = "invoices_fx"; // comprobantes (con cuotas)

document.addEventListener("DOMContentLoaded", () => {
  renderHomeKPIs();
});

function renderHomeKPIs() {
  const elTotalClientes = document.getElementById("kpiTotalClientes");
  const elPendientes = document.getElementById("kpiComprobantesPendientes");
  const elPagadas = document.getElementById("kpiComprobantesPagadas");
  const elMontoPendiente = document.getElementById("kpiMontoPendiente");

  if (!elTotalClientes && !elPendientes && !elPagadas && !elMontoPendiente) return;

  // Clientes
  const totalClientes = (getAllClients() || []).length;
  if (elTotalClientes) elTotalClientes.textContent = String(totalClientes);

  const comprobantes = safeGetComprobantes();

  // Monto pendiente: cuotas no pagadas con vencimiento <= fin del mes en curso
  const now = new Date();
  const endOfMonth = toYMD(new Date(now.getFullYear(), now.getMonth() + 1, 0));

  // Comprobantes pendientes = tienen al menos 1 cuota no pagada/anulada
  const pend = comprobantes.filter((c) => hasPendingQuotas(c));
  if (elPendientes) elPendientes.textContent = String(pend.length);

  // Comprobantes pagados del mes = todas las cuotas pagadas y última fecha de pago en mes actual
  const paidThisMonth = comprobantes.filter((c) => isComprobantePaidInCurrentMonth(c));
  if (elPagadas) elPagadas.textContent = String(paidThisMonth.length);

  // Monto pendiente por moneda (por cuotas pendientes)
  if (elMontoPendiente) {
    const byCurrency = {};
    for (const c of comprobantes) {
      for (const q of (c.cuotas || [])) {
        const status = (q.status || "PENDIENTE").toUpperCase();
        if (status === "PAGADA" || status === "ANULADA") continue;
        if (q.dueDate && String(q.dueDate) > endOfMonth) continue;
        const cur = (c.currency || "PEN").toUpperCase();
        byCurrency[cur] = (byCurrency[cur] || 0) + (Number(q.amount) || 0);
      }
    }
    elMontoPendiente.textContent = formatCurrencySummary(byCurrency);
  }
}

// ✅ Util: Date -> YYYY-MM-DD
// Nota: en versiones previas esta función faltaba y provocaba que los KPIs
// (pendientes, pagados y monto pendiente) se quedaran en "--".
function toYMD(d) {
  const dt = new Date(d);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const day = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function safeGetComprobantes() {
  try {
    const raw = localStorage.getItem(INVOICES_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function hasPendingQuotas(comprobante) {
  const qs = comprobante.cuotas || [];
  if (qs.length === 0) return (comprobante.status || "PENDIENTE") !== "PAGADA";
  return qs.some((q) => {
    const s = (q.status || "PENDIENTE").toUpperCase();
    return s !== "PAGADA" && s !== "ANULADA";
  });
}

function isComprobantePaidInCurrentMonth(comprobante) {
  const qs = comprobante.cuotas || [];
  if (qs.length === 0) return false;

  // todas pagadas
  if (!qs.every((q) => (q.status || "").toUpperCase() === "PAGADA")) return false;

  // última fecha de pago dentro del mes actual
  const lastPaidAt = qs
    .map((q) => parseISODate(q.paidAt))
    .filter(Boolean)
    .sort((a, b) => b.getTime() - a.getTime())[0];

  if (!lastPaidAt) return false;
  const now = new Date();
  return lastPaidAt.getFullYear() === now.getFullYear() && lastPaidAt.getMonth() === now.getMonth();
}

function parseISODate(value) {
  if (!value) return null;
  const d = new Date(value);
  return isNaN(d.getTime()) ? null : d;
}

function formatCurrencySummary(byCurrency) {
  const entries = Object.entries(byCurrency);
  if (entries.length === 0) return "0";

  entries.sort(([a], [b]) => {
    if (a === "PEN") return -1;
    if (b === "PEN") return 1;
    return a.localeCompare(b);
  });

  return entries.map(([cur, total]) => `${cur} ${formatNumber(total)}`).join(" · ");
}

function formatNumber(n) {
  try {
    return new Intl.NumberFormat("es-PE", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(n);
  } catch {
    return Number(n || 0).toFixed(2);
  }
}
