export const photoIdPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;

function photoPath(key: string | null, folder: "tiendas" | "productos", local: RegExp) {
  if (!key) return null;
  const prefix = "media/" + folder + "/";
  return local.test(key) || (key.startsWith(prefix) && photoIdPattern.test(key.slice(prefix.length))) ? "/" + key : null;
}

export function storeImage(key: string | null) {
  return photoPath(key, "tiendas", /^imagenes\/fachadas\/[a-z0-9-]+\.webp$/);
}

export function productImage(key: string | null) {
  return photoPath(key, "productos", /^imagenes\/(?:fachadas|productos)\/[a-z0-9-]+\.webp$/);
}
