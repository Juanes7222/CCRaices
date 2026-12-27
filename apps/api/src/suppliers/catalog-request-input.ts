import { z } from "zod";
import { photoCropSchema } from "../uploads/photo";

const name = z.string().trim().min(2).max(160);
const category = z.string().trim().min(2).max(100);
const description = z.string().trim().min(10).max(2500);
const reason = z.string().trim().min(10).max(500);
const priceCop = z.string().regex(/^[1-9]\d{0,9}$/);
const onHand = z.string().regex(/^(0|[1-9]\d{0,5})$/);
const kg = z.string().regex(/^\d{1,4}(\.\d{1,3})?$/).refine(value => Number(value) > 0);
const cm = z.string().regex(/^\d{1,3}(\.\d{1,2})?$/).refine(value => Number(value) > 0);

const specs = {
  sku: z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9-]{2,63}$/),
  name, category, description, priceCop, onHand,
  weightKg: kg, packedWeightKg: kg, lengthCm: cm, widthCm: cm, heightCm: cm,
  leadTime: z.string().trim().min(2).max(80),
  variants: z.string().trim().min(2).max(400).refine(input => {
    const labels = input.split(",").map(value => value.trim());
    return labels.length <= 15 && labels.every(value => value.length >= 2 && value.length <= 80)
      && new Set(labels.map(value => value.toLocaleLowerCase("es"))).size === labels.length;
  }),
};

export const proposalSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("SOL-01"),
    values: z.strictObject({ ...specs, reason }).refine(values => Number(values.packedWeightKg) >= Number(values.weightKg)),
  }),
  z.strictObject({ kind: z.literal("SOL-02"), values: z.strictObject({ name, category, description, reason }) }),
  z.strictObject({ kind: z.literal("SOL-03"), values: z.strictObject({ priceCop, reason }) }),
  z.strictObject({ kind: z.literal("SOL-04"), values: z.strictObject({ onHand, reason }) }),
  z.strictObject({ kind: z.literal("SOL-13"), values: z.strictObject({ reason }) }),
]);

export const directSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("SOL-01"),
    values: z.strictObject(specs).refine(values => Number(values.packedWeightKg) >= Number(values.weightKg)),
  }),
  z.strictObject({ kind: z.literal("SOL-02"), values: z.union([
    z.strictObject({ name, category, description }), z.strictObject({ category }),
  ]) }),
  z.strictObject({ kind: z.literal("SOL-03"), values: z.strictObject({ priceCop }) }),
  z.strictObject({ kind: z.literal("SOL-04"), values: z.strictObject({ onHand }) }),
  z.strictObject({ kind: z.literal("SOL-13"), values: z.strictObject({}) }),
]);

export const saveCatalogRequestSchema = z.strictObject({
  photo: z.enum(["keep", "replace", "restore"]).default("keep"),
  crop: photoCropSchema.optional(),
  id: z.uuidv4(),
  revision: z.int().nonnegative(),
  sku: z.string().max(64).optional(),
  proposal: z.strictObject({
    kind: z.enum(["SOL-01", "SOL-02", "SOL-03", "SOL-04", "SOL-13"]),
    values: z.record(z.string().max(32), z.string().trim().max(2500)),
  }).refine(({ kind, values }) => {
    const fields = proposalSchema.options.find(option => option.shape.kind.safeParse(kind).success)?.shape.values.shape;
    return fields && Object.keys(values).every(key => Object.hasOwn(fields, key));
  }),
});
