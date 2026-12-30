import { BadRequestException, ServiceUnavailableException, StreamableFile } from "@nestjs/common";
import { FileFieldsInterceptor, FileInterceptor } from "@nestjs/platform-express";
import sharp from "sharp";
import limits from "@ccraices/shared/photo.json";
import { z } from "zod";
import { scanUpload } from "./scan";

const maxPhotoBytes = limits.maxBytes;
const maxPhotoSide = 12000;
export const photoCropSchema = z.strictObject({
  left: z.int().min(0).max(maxPhotoSide),
  top: z.int().min(0).max(maxPhotoSide),
  size: z.int().min(1).max(maxPhotoSide),
});
type PhotoCrop = z.infer<typeof photoCropSchema>;
export type PhotoFile = { buffer: Buffer };
export const IdentityUpload = FileFieldsInterceptor([{ name: "photo", maxCount: 1 }, { name: "logo", maxCount: 1 }], {
  limits: { fileSize: maxPhotoBytes + 1, files: 2, fields: 1, fieldSize: 65536, parts: 4 },
});
export const PhotoUpload = FileInterceptor("photo", {
  limits: { fileSize: maxPhotoBytes + 1, files: 1, fields: 1, fieldSize: 65_536, parts: 3 },
});

export function photoPayload(input: unknown): unknown {
  if (typeof input === "string") {
    try { return JSON.parse(input); } catch { /* reject malformed multipart payloads */ }
  }
  throw new BadRequestException("Revisa los datos enviados con la foto.");
}

export function webpFile(bytes: Uint8Array) {
  return new StreamableFile(bytes, { type: "image/webp", length: bytes.byteLength });
}
const png = Buffer.from("89504e470d0a1a0a", "hex");
const jpeg = Buffer.from("ffd8ff", "hex");
let processing = 0;

function signature(bytes: Buffer) {
  if (bytes.subarray(0, 3).equals(jpeg)) return "jpeg";
  if (bytes.subarray(0, 8).equals(png)) return "png";
  if (bytes.toString("latin1", 0, 4) === "RIFF" && bytes.toString("latin1", 8, 12) === "WEBP") return "webp";
}

type Photo = { content: Uint8Array<ArrayBuffer> };
export function preparePhoto(buffer: Buffer, kind: "store" | "logo"): Promise<Photo>;
export function preparePhoto(buffer: Buffer, kind: "product", crop?: PhotoCrop): Promise<Photo & { thumbnail: Uint8Array<ArrayBuffer> }>;
export async function preparePhoto(buffer: Buffer, kind: "store" | "product" | "logo", crop?: PhotoCrop) {
  if (kind === "logo" && buffer.length > limits.maxLogoBytes) throw new BadRequestException("El logo puede pesar hasta 512 KB.");
  if (!buffer.length || buffer.length > maxPhotoBytes) throw new BadRequestException("La foto puede pesar hasta 4 MB.");
  const expected = signature(buffer);
  if (!expected || !limits.mimeTypes.includes("image/" + expected)) throw new BadRequestException("Selecciona una foto JPG, PNG o WebP.");
  await scanUpload(buffer);
  if (processing >= 3) throw new ServiceUnavailableException("Inténtalo de nuevo en unos segundos.");
  processing++;
  try {
    const source = sharp(buffer, { limitInputPixels: 24_000_000, failOn: "warning" });
    const { format, pages, width, height, autoOrient } = await source.metadata();
    if (format !== expected || (pages ?? 1) !== 1 || Math.max(width, height) > maxPhotoSide) throw new Error();
    if (crop && (crop.left + crop.size > autoOrient.width || crop.top + crop.size > autoOrient.height)) {
      throw new BadRequestException("El recorte queda fuera de la foto. Vuelve a ajustar el encuadre.");
    }
    async function encode(width: number, height: number, quality: number, limit: number) {
      const image = source.clone().autoOrient();
      if (crop) image.extract({ left: crop.left, top: crop.top, width: crop.size, height: crop.size });
      const bytes = await image
        .resize({ width, height, fit: "inside", withoutEnlargement: true })
        .webp({ quality }).timeout({ seconds: 4 }).toBuffer();
      if (bytes.length > limit) throw new BadRequestException("La imagen procesada es demasiado grande. Elige una foto más pequeña.");
      return new Uint8Array(bytes);
    }
    if (kind === "logo") return { content: await encode(400, 400, 90, limits.maxLogoBytes) };
    const content = await encode(1600, kind === "store" ? 1200 : 1600, 82, 2 * 1024 * 1024);
    if (kind === "store") return { content };
    return { content, thumbnail: await encode(560, 560, 78, 512 * 1024) };
  } catch (error) {
    if (error instanceof BadRequestException) throw error;
    throw new BadRequestException("Elige una foto estática JPG, PNG o WebP de hasta 24 megapíxeles y 12.000 píxeles por lado.");
  } finally {
    processing--;
  }
}
