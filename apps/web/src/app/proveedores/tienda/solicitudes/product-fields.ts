export type ProductValues = Record<string, string>;

export function productError(key: string, values: ProductValues) {
  const value = values[key]?.trim() ?? "";
  if (!value) return key === "category" ? "Selecciona o crea una categoría." : "Completa este campo.";
  switch (key) {
    case "name":
      if (value.length < 2 || value.length > 160) return "Usa entre 2 y 160 caracteres.";
      break;
    case "sku":
      if (!/^[a-z0-9][a-z0-9-]{2,63}$/i.test(value)) return "Usa de 3 a 64 letras sin tildes, números o guiones. Empieza con una letra o un número.";
      break;
    case "description":
    case "reason":
      if (value.length < 10) return "Escribe al menos 10 caracteres.";
      if (key === "reason" && value.length > 500) return "Usa hasta 500 caracteres.";
      break;
    case "variants": {
      const names = value.split(",").map(item => item.trim().toLocaleLowerCase("es"));
      if (names.length > 15 || value.length > 400) return "Usa hasta 15 opciones y 400 caracteres en total.";
      if (names.some(name => name.length < 2 || name.length > 80)) return "Cada opción debe tener entre 2 y 80 caracteres.";
      if (new Set(names).size !== names.length) return "Hay opciones repetidas. Cambia el nombre o elimina una.";
      break;
    }
    case "priceCop":
      if (!/^[1-9]\d{0,9}$/.test(value)) return "Escribe un precio en pesos enteros, de 1 a 10 dígitos.";
      break;
    case "onHand":
      if (!/^(0|[1-9]\d{0,5})$/.test(value)) return "Indica entre 0 y 999.999 unidades, sin decimales.";
      break;
    case "leadTime":
      if (value.length < 2 || value.length > 80) return "Escribe el tiempo y la unidad en un máximo de 80 caracteres.";
      break;
    case "weightKg":
    case "packedWeightKg":
      if (!/^\d{1,4}(\.\d{1,3})?$/.test(value) || Number(value) <= 0) return "Usa un peso mayor que 0 y menor que 10.000 kg, con hasta 3 decimales.";
      if (key === "packedWeightKg" && Number(value) < Number(values.weightKg)) return "El paquete debe pesar al menos lo mismo que el producto.";
      break;
    case "lengthCm":
    case "widthCm":
    case "heightCm":
      if (!/^\d{1,3}(\.\d{1,2})?$/.test(value) || Number(value) <= 0) return "Usa una medida mayor que 0 y menor que 1.000 cm, con hasta 2 decimales.";
  }
}

export function suggestSku(name: string, id: string) {
  const slug = name.normalize("NFD").toLowerCase().replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").slice(0, 32).replace(/^-+|-+$/g, "");
  return (slug || "ref") + "-" + id.slice(0, 6);
}
