import type { ShipmentFileKind } from "@ccraices/shared/orders";
import limits from "@ccraices/shared/supplier-documents.json";
import { BadRequestException } from "@nestjs/common";
import { FileFieldsInterceptor } from "@nestjs/platform-express";
import { z } from "zod";
import { readPrivateDocument, type UploadedDocument } from "../uploads/private-document";

export type ShipmentUploads = { receipt?: UploadedDocument[]; evidence?: UploadedDocument[] };

export const ShipmentRecordUpload = FileFieldsInterceptor([
  { name: "receipt", maxCount: 1 }, { name: "evidence", maxCount: 1 },
], { limits: { files: 2, fileSize: limits.maxBytes + 1, fields: 3, fieldSize: 1024, parts: 6 } });

export const shipmentFileKind = z.enum(["carrier_receipt", "delivery_evidence"]);

const input = z.strictObject({
  actualCostCop: z.string().regex(/^\d{1,12}$/).transform(Number).optional(),
  receiptName: z.string().optional(),
  evidenceName: z.string().optional(),
});

type ShipmentRecord = { kind: "actual_cost"; actualCostCop: number }
  | ({ kind: ShipmentFileKind } & ReturnType<typeof readPrivateDocument>);

export function parseShipmentRecords(body: unknown, files: ShipmentUploads): ShipmentRecord[] {
  const parsed = input.safeParse(body);
  if (!parsed.success) throw new BadRequestException("Revisa el costo del envío. Ingresa un valor en pesos enteros, incluido cero si corresponde.");
  const { actualCostCop, receiptName, evidenceName } = parsed.data;
  const records: ShipmentRecord[] = [];
  if (actualCostCop !== undefined) records.push({ kind: "actual_cost", actualCostCop });
  const documents = [
    { kind: "carrier_receipt", name: receiptName, file: files.receipt?.[0] },
    { kind: "delivery_evidence", name: evidenceName, file: files.evidence?.[0] },
  ] as const;
  for (const { kind, name, file } of documents) {
    if (name === undefined && !file) continue;
    if (!file) throw new BadRequestException("Selecciona el archivo que quieres adjuntar.");
    records.push({ kind, ...readPrivateDocument(name, file, limits) });
  }
  if (!records.length) throw new BadRequestException("Ingresa el costo real o adjunta un archivo.");
  return records;
}
