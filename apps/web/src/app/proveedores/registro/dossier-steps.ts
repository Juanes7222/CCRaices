import type { SupplierDossier } from "@ccraices/shared/suppliers";

export const applicationUrl = "/proveedores/registro?modo=postulacion";

export const steps = [
  { key: "contact", title: "Contacto" },
  { key: "location", title: "Ubicación" },
  { key: "business", title: "Negocio" },
  { key: "review", title: "Vista previa" },
] as const;

export type Section = keyof SupplierDossier;
export type Step = typeof steps[number]["key"];

export function stepUrl(step: Step) {
  return applicationUrl + "&paso=" + step;
}
