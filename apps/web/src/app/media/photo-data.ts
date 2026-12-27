import "server-only";
import limits from "@ccraices/shared/photo.json";

export function photoData(form: FormData, field: "payload" | "profile", fields: Record<string, unknown>) {
  const data = new FormData();
  const file = form.get("image");
  const photo = form.get("photo") ?? "keep";
  let crop: unknown;
  if (photo === "replace") {
    if (!(file instanceof File) || !file.size || file.size > limits.maxBytes) {
      return { error: "Selecciona una foto de hasta 4 MB." } as const;
    }
    data.set("photo", file, "photo");
    const frame = form.get("crop");
    if (field === "payload" && typeof frame === "string") {
      try {
        crop = JSON.parse(frame);
      } catch {
        return { error: "Vuelve a ajustar el encuadre de la foto." } as const;
      }
    }
  }
  data.set(field, JSON.stringify({ ...fields, photo, crop }));
  return { data } as const;
}
