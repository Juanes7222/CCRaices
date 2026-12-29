import { BadRequestException, StreamableFile } from "@nestjs/common";
import { privateDocumentType } from "@ccraices/shared/private-files";
import { z } from "zod";

export type UploadedDocument = { buffer: Buffer; size: number };

const safeName = z.string().trim().min(1).regex(/^[^\p{Cc}\p{Cf}\p{Cs}/\\]+$/u);

export function readPrivateDocument(name: unknown, file: UploadedDocument, limits: { maxNameLength: number; maxBytes: number }) {
  const parsed = safeName.max(limits.maxNameLength).safeParse(typeof name === "string" ? name.normalize("NFC") : name);
  if (!parsed.success) throw new BadRequestException("Revisa el nombre del archivo adjunto.");
  if (!privateDocumentType(parsed.data, file.buffer)) {
    throw new BadRequestException("Adjunta archivos PDF, JPG o PNG que correspondan a su extensión.");
  }
  if (file.size !== file.buffer.length || file.size > limits.maxBytes) {
    throw new BadRequestException("Cada archivo puede pesar hasta 2 MB.");
  }
  return { name: parsed.data, byteSize: file.size, content: new Uint8Array(file.buffer) };
}

export function downloadPrivateDocument(file: { name: string; byteSize: number; content: Uint8Array }) {
  const name = encodeURIComponent(file.name).replace(/['()*]/g, char => "%" + char.charCodeAt(0).toString(16));
  return new StreamableFile(file.content, {
    type: "application/octet-stream",
    disposition: "attachment; filename*=UTF-8''" + name,
    length: file.byteSize,
  });
}
