import { createHash } from "node:crypto";
import { BadRequestException } from "@nestjs/common";
import limits from "@ccraices/shared/pqrs-attachments.json";
import { z } from "zod";

export type UploadedFile = { buffer: Buffer; size: number };

const upload = z.strictObject({
  submission: z.unknown(),
  names: z.array(z.string()).min(1).max(limits.maxFiles),
});
const safeName = z.string().trim().min(1).max(limits.maxNameLength).regex(/^[^\p{Cc}\p{Cf}/\\]+$/u);
const pdfSignature = Buffer.from("%PDF-");
const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const jpegSignature = Buffer.from([0xff, 0xd8, 0xff]);
const signatures = new Map([
  [".pdf", pdfSignature], [".png", pngSignature], [".jpg", jpegSignature], [".jpeg", jpegSignature],
]);

export function readPqrsUpload(payload: unknown, files: UploadedFile[]) {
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
  const attachments = files.map(({ buffer, size }, position) => {
    const name = safeName.safeParse(parsed.data.names[position].normalize("NFC"));
    if (!name.success) throw new BadRequestException("Revisa el nombre del archivo adjunto.");
    const extension = name.data.slice(name.data.lastIndexOf(".")).toLowerCase();
    const signature = signatures.get(extension);
    if (!signature || !buffer.subarray(0, signature.length).equals(signature)) {
      throw new BadRequestException("Adjunta archivos PDF, JPG o PNG que correspondan a su extensión.");
    }
    if (size !== buffer.length || size > limits.maxBytes) {
      throw new BadRequestException("Cada archivo puede pesar hasta 2 MB.");
    }
    return {
      name: name.data, position, byteSize: size,
      digest: createHash("sha256").update(buffer).digest("hex"), content: new Uint8Array(buffer),
    };
  });
  return { body: parsed.data.submission, attachments };
}

export type NewPqrsAttachment = ReturnType<typeof readPqrsUpload>["attachments"][number];
