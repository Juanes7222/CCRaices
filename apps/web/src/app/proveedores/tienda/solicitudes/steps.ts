import type { CatalogRequestKind } from "@ccraices/shared/supplier-catalog";
import { fieldNames } from "../request-fields";
import { productError } from "./product-fields";

export type Step = { title: string; fields: string[] };
export function proposalSteps(kind: CatalogRequestKind, direct = false): Step[] {
  if (kind !== "SOL-01") return [{ title: "Cambios", fields: fieldNames[kind].filter(name => !direct || name !== "reason") }];
  return [
    { title: "Ficha", fields: ["name", "category", "sku", "description", "variants"] },
    { title: "Venta", fields: ["priceCop", "onHand", "leadTime"] },
    { title: "Envío", fields: ["weightKg", "packedWeightKg", "lengthCm", "widthCm", "heightCm", ...(direct ? [] : ["reason"])] },
  ];
}

export function nextIncomplete(steps: Step[], values: Record<string, string>) {
  const creation = steps.some(step => step.fields.includes("sku"));
  return steps.findIndex(step => step.fields.some(key => creation ? productError(key, values) : !values[key]?.trim()));
}
