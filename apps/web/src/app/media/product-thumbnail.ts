export function productThumbnail(image: string) {
  return image.startsWith("/media/productos/") ? image + "?size=small" : image;
}
