import type { DailySales, SalesReport } from "@ccraices/shared/reports";

export const labels = { sales: "Ventas", paid: "Pedidos pagados", units: "Unidades vendidas", average: "Ticket promedio" };
export type Metric = keyof typeof labels;

const number = new Intl.NumberFormat("es-CO", { maximumFractionDigits: 2 });
const compact = new Intl.NumberFormat("es-CO", { notation: "compact", maximumFractionDigits: 1 });
const shortDate = new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", timeZone: "UTC" });

export function format(value: number, metric: Metric, short = false) {
  const amount = (short ? compact : number).format(value);
  return metric === "sales" || metric === "average" ? "$" + amount : amount;
}

export function dayLabel(date: string) {
  return shortDate.format(new Date(date));
}

export function fullDate(date: string) {
  return dayLabel(date) + " " + date.slice(0, 4);
}

export function dateRange(rows: DailySales[]) {
  const start = rows[0].date;
  const end = rows.at(-1)!.date;
  const year = (d: string) => d.slice(0, 4);
  if (start === end) return fullDate(end);
  return dayLabel(start) + (year(start) === year(end) ? "" : " " + year(start)) + " - " + dayLabel(end) + " " + year(end);
}

export type Segment = [label: string, count: number, color: string];

export function distributions({ payments, fulfillment, stock }: SalesReport): Record<"orders" | "shipping" | "inventory", Segment[]> {
  return {
    orders: [
      ["Pagados", payments.paid, "#416a57"], ["Pendientes de pago", payments.pending, "#dba342"],
      ["Pago rechazado", payments.rejected, "#a74341"], ["Vencidos", payments.expired, "#b4a99b"],
      ["Cancelados", payments.cancelled, "#c57747"],
    ],
    shipping: [
      ["Por preparar", fulfillment.waiting, "#dba342"], ["En preparación", fulfillment.preparing, "#c57747"],
      ["Para despachar", fulfillment.ready, "#637e99"], ["Enviados", fulfillment.shipped, "#416a57"],
    ],
    inventory: [
      ["Más de 3 unidades", stock.available, "#416a57"], ["De 1 a 3 unidades", stock.low, "#dba342"],
      ["Agotados", stock.empty, "#a74341"],
    ],
  };
}

export function summarize(days: DailySales[]) {
  let sales = 0, paid = 0, units = 0;
  for (const day of days) {
    sales += day.sales;
    paid += day.paid;
    units += day.units;
  }
  return { sales, paid, units, average: paid ? sales / paid : 0 };
}

export function exportDaily(report: SalesReport) {
  const rows = report.daily.map((day, index) => [
    index < report.days ? "Anterior" : "Actual", day.date, day.sales.toFixed(2).replace(".", ","),
    day.paid, day.units, summarize([day]).average.toFixed(2).replace(".", ","),
  ].join(";"));
  const csv = ["Periodo;Fecha;Ventas (COP);Pedidos pagados;Unidades vendidas;Ticket promedio (COP)", ...rows].join("\r\n");
  download(report, new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }), "csv");
}

export function download(report: SalesReport, blob: Blob, extension: "csv" | "pdf") {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `ventas-${report.store ?? "raices"}-${report.daily[report.days].date}-${report.daily.at(-1)!.date}.${extension}`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
