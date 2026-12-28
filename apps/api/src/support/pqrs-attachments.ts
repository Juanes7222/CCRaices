import { createHash } from "node:crypto";
import { BadRequestException } from "@nestjs/common";
import limits from "@ccraices/shared/pqrs-attachments.json";
import { z } from "zod";
import { readPrivateDocument, type UploadedDocument } from "../uploads/private-document";

const upload = z.strictObject({
  submission: z.unknown(),
  names: z.array(z.string()).min(1).max(limits.maxFiles),
});
export function readPqrsUpload(payload: unknown, files: UploadedDocument[]) {
  if (typeof payload !== "string") throw new BadRequestException("Faltan los datos de la solicitud.");
  let document: unknown;
  try {
    document = JSON.parse(payload);
  } catch {
    throw new BadRequestException("No pudimos leer los datos de la solicitud.");
  }
  const parsed = upload.safeParse(document);
  if (!parsed.success || parsed.data.names.length !== files.length) {
    throw new BadRequestException("Adjunta hasta dos archivos para esta solicitud.");
  }
  const attachments = files.map((file, position) => ({
    ...readPrivateDocument(parsed.data.names[position], file, limits),
    position, digest: createHash("sha256").update(file.buffer).digest("hex"),
  }));
  return { body: parsed.data.submission, attachments };
}

export type NewPqrsAttachment = ReturnType<typeof readPqrsUpload>["attachments"][number];
