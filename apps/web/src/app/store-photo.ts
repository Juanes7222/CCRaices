const photoPath = /^media\/tiendas\/([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/;

export function storePhotoId(key: string) {
  return photoPath.exec(key)?.[1];
}

export function storeImage(key: string | null) {
  return key && (/^imagenes\/fachadas\/[a-z0-9-]+\.webp$/.test(key) || storePhotoId(key)) ? "/" + key : null;
}
