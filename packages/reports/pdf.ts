import { PDFDocument, PageSizes, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import type { SalesRank, SalesReport } from "@ccraices/shared/reports";
import { dateRange, dayLabel, distributions, download, format, fullDate, labels, summarize, type Metric, type Segment } from "./metrics";

function color(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return rgb((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

const ink = "#39261c", clay = "#a44d26", green = "#416a57", muted = "#70655e";
const cream = "#faf5ed", rule = "#e4dbd1", white = "#ffffff";

// Build a print layout from the same snapshot as the dashboard, independent of screen size.
export async function exportPdf(report: SalesReport, metric: Metric) {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage(PageSizes.A4);
  const [body, bold, display] = await Promise.all(
    [StandardFonts.Helvetica, StandardFonts.HelveticaBold, StandardFonts.TimesRomanBold].map(font => pdf.embedFont(font)),
  );
  const height = page.getHeight();
  const scope = report.storeName ?? "Todas las tiendas";
  const current = report.daily.slice(report.days);
  const previous = report.daily.slice(0, report.days);
  const now = summarize(current), before = summarize(previous);
  const { orders, shipping, inventory } = distributions(report);
  pdf.setTitle("Reporte de ventas - " + scope + " - " + dateRange(current));
  pdf.setAuthor("Raíces");
  pdf.setLanguage("es-CO");

  const characters = new Set(body.getCharacterSet());
  function text(value: string, x: number, y: number, size = 10, font: PDFFont = body, fill = ink,
    align: "left" | "right" | "center" = "left", maxWidth = 523) {
    let str = Array.from(value.normalize().replace(/\s+/g, " "), c => characters.has(c.codePointAt(0)!) ? c : "?").join("");
    const width = () => font.widthOfTextAtSize(str, size);
    if (width() > maxWidth) {
      size = Math.max(8, size * maxWidth / width());
      while (width() > maxWidth) str = str.slice(0, -2) + "…";
    }
    const offset = align === "right" ? width() : align === "center" ? width() / 2 : 0;
    page.drawText(str, { x: x - offset, y: height - y, size, font, color: color(fill) });
  }
  function rect(x: number, y: number, width: number, h: number, fill: string) {
    if (width > 0) page.drawRectangle({ x, y: height - y - h, width, height: h, color: color(fill) });
  }
  function line(x: number, y: number, end: number, stroke = rule, thickness = .7, dashed = false) {
    page.drawLine({ start: { x, y: height - y }, end: { x: end, y: height - y },
      thickness, color: color(stroke), dashArray: dashed ? [4, 3] : undefined });
  }

  rect(0, 0, page.getWidth(), 5, clay);
  const logo = { x: 36, y: height - 25, scale: .72 };
  page.drawSvgPath("M17 1Q5 11 17 19Q29 11 17 1ZM1 10Q1 24 15 23Q14 12 1 10ZM33 10Q33 24 19 23Q20 12 33 10Z",
    { ...logo, color: color(clay) });
  page.drawSvgPath("M17 17V35M17 23C17 30 8 25 3 31M17 23C17 30 26 25 31 31M17 26Q17 31 10 34M17 26Q17 31 24 34",
    { ...logo, borderColor: color(clay), borderWidth: 2 });
  text("Raíces", 66, 45, 23, display);
  text("REPORTE DE VENTAS", 559, 38, 9, bold, clay, "right");
  text(dateRange(current), 559, 53, 10, body, muted, "right");
  line(36, 66, 559);
  text(scope, 36, 96, 24, display);
  text("Comparación con " + dateRange(previous), 36, 114, 10, body, muted);
  text("COP sin envío", 559, 114, 10, bold, muted, "right");

  rect(36, 129, 523, 69, cream);
  (Object.keys(labels) as Metric[]).forEach((key, i) => {
    const left = 36 + i * 131;
    if (key === metric) rect(left, 129, 130, 2.5, clay);
    if (i) rect(left, 141, .7, 45, rule);
    text(labels[key], left + 11, 148, 9.5, bold, key === metric ? clay : muted);
    text(format(now[key], key), left + 11, 170, 16, bold, ink, "left", 110);
    const comparison = key === "average" && !before.paid ? "Sin promedio previo" : "Anterior  " + format(before[key], key);
    text(comparison, left + 11, 186, 8.5, body, muted, "left", 110);
  });

  text(labels[metric] + " por día", 36, 226, 14, bold);
  line(413, 222, 430, clay, 2);
  text("Actual", 436, 225, 9);
  line(496, 222, 513, green, 1.5, true);
  text("Anterior", 519, 225, 9);
  const series = [current, previous].map(days => days.map(day => summarize([day])[metric]));
  const max = Math.max(...series.flat());
  if (max) {
    const step = Math.pow(10, Math.floor(Math.log10(max)) - 1);
    const tick = Math.ceil(Math.ceil(max / (4 * step)) * step);
    const top = 246, bottom = 354;
    const y = (v: number) => bottom - v * (bottom - top) / (tick * 4);
    const x = (i: number) => 95 + 447 * i / Math.max(1, report.days - 1);
    for (let t = 0; t <= 4; t++) {
      const value = tick * t;
      text(format(value, metric, true), 85, y(value) + 3, 8.5, body, muted, "right", 49);
      line(95, y(value), 542);
    }
    if (report.days === 1) {
      series.forEach(([v], i) => {
        const mid = 208 + i * 221;
        rect(mid - 36, y(v), 72, bottom - y(v), i ? green : clay);
        text(format(v, metric), mid, y(v) - 6, 9, bold, ink, "center");
        text(fullDate((i ? previous : current)[0].date), mid, 370, 9, body, muted, "center");
      });
    } else {
      const paths = series.map(points => "M" + points.map((v, i) => x(i) + " " + y(v)).join("L"));
      page.drawSvgPath(paths[0] + "L542 354L95 354Z", { y: height, color: color(clay), opacity: .11 });
      page.drawSvgPath(paths[1], { y: height, borderWidth: 1.4, borderColor: color(green), borderDashArray: [4, 3] });
      page.drawSvgPath(paths[0], { y: height, borderWidth: 1.8, borderColor: color(clay) });
      const intervals = Math.min(6, report.days - 1);
      for (let t = 0; t <= intervals; t++) {
        const i = Math.round(t * (report.days - 1) / intervals);
        text(dayLabel(current[i].date), x(i), 370, 8.5, body, muted, "center");
      }
    }
  } else {
    text("Sin ventas en los dos períodos", 297, 302, 11, body, muted, "center");
  }

  line(36, 389, 559);
  text("Estado de los pedidos", 36, 412, 13, bold);
  const total = orders.reduce((sum, [, n]) => sum + n, 0);
  const center = { x: 82, y: height - 476 };
  page.drawCircle({ ...center, size: 44, color: color(rule) });
  let angle = -Math.PI / 2;
  orders.forEach(([label, count, fill], i) => {
    if (count) {
      const arc = Math.PI * 2 * count / total;
      const steps = Math.ceil(arc * 24);
      let path = "M0 0";
      for (let j = 0; j <= steps; j++) {
        const a = angle + arc * j / steps;
        path += "L" + (44 * Math.cos(a)).toFixed(3) + " " + (44 * Math.sin(a)).toFixed(3);
      }
      page.drawSvgPath(path + "Z", { ...center, color: color(fill) });
      angle += arc;
    }
    const y = 443 + i * 18;
    rect(140, y - 7, 7, 7, fill);
    text(label, 153, y, 9);
    text(String(count), 272, y, 9.5, bold, ink, "right");
  });
  page.drawCircle({ ...center, size: 33, color: color(white) });
  text(String(total), 82, 478, 18, bold, ink, "center", 52);
  text(total === 1 ? "pedido" : "pedidos", 82, 491, 8.5, body, muted, "center");

  function distribution(items: Segment[], title: string, y: number) {
    text(title, 305, y, 12, bold);
    rect(305, y + 9, 254, 7, rule);
    const sum = items.reduce((n, [, value]) => n + value, 0);
    let start = 305;
    items.forEach(([label, n, fill], i) => {
      const w = sum ? 254 * n / sum : 0;
      rect(start, y + 9, w, 7, fill);
      start += w;
      const x = 305 + i % 2 * 133;
      const baseline = y + 31 + Math.floor(i / 2) * 14;
      rect(x, baseline - 6, 6, 6, fill);
      text(label, x + 10, baseline, 8.5);
      text(String(n), x + 121, baseline, 9, bold, ink, "right");
    });
  }
  distribution(shipping, "Despacho de pedidos pagados", 412);
  distribution(inventory, "Inventario al " + fullDate(report.today), 479);
  line(36, 543, 559);

  function ranking(rows: SalesRank[], x: number, width: number, stores: boolean) {
    const key = stores ? "sales" : "units";
    text(stores ? "Tiendas con más ventas" : "Productos más vendidos", x, 569, 13, bold);
    text(stores ? "Ventas en COP" : "Unidades vendidas", x, 584, 9, body, muted);
    if (!rows.length) text("Sin pedidos pagados en este período.", x, 616, 10, body, muted);
    rows.forEach((row, i) => {
      const y = 607 + i * 33;
      text(row.name, x, y, 10, bold, ink, "left", width - (stores ? 88 : 54));
      text(format(row[key], key), x + width, y, 10, bold, stores ? green : clay, "right", stores ? 84 : 50);
      const detail = stores ? row.units + (row.units === 1 ? " unidad" : " unidades") : report.store ? format(row.sales, "sales") : row.shop;
      text(detail ?? "", x, y + 10, 8.5, body, muted, "left", width);
      rect(x, y + 15, width, 3, rule);
      rect(x, y + 15, width * row[key] / (rows[0][key] || 1), 3, stores ? green : clay);
    });
  }
  if (!report.store) ranking(report.leaders, 36, 245, true);
  ranking(report.products, report.store ? 36 : 305, report.store ? 523 : 254, false);
  line(36, 773, 559);
  text("Pedidos por fecha de creación en Colombia. Solo se incluyen pagos simulados aprobados en las ventas.", 36, 791, 9, body, muted);
  text("Datos al " + fullDate(report.today) + (current.at(-1)!.date === report.today ? "  /  Día en curso" : ""), 36, 808, 9, body, muted);
  text("1 / 1", 559, 808, 9, bold, muted, "right");
  download(report, new Blob([new Uint8Array(await pdf.save())], { type: "application/pdf" }), "pdf");
}
