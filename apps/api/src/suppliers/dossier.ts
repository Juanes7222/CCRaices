import departments from "@ccraices/shared/colombia.json";
import { z } from "zod";

function text(min: number, max: number) {
  return z.string().trim().min(min).max(max).regex(/^[^\p{Cc}]+$/u);
}

const contact = z.strictObject({
  contactName: text(2, 100),
  phone: z.string().trim().regex(/^\+?[0-9][0-9 ()-]{6,22}$/)
    .refine(value => /^\d{7,15}$/.test(value.replace(/\D/g, ""))),
  legalKind: z.enum(["natural", "juridica"]),
});

const location = z.strictObject({
  departmentCode: z.string().regex(/^\d{2}$/),
  municipalityCode: z.string().regex(/^\d{5}$/),
  address: text(5, 160),
  dispatchPoint: text(5, 160),
}).refine(({ departmentCode, municipalityCode }) => departments
  .find(item => item.code === departmentCode)?.municipalities.some(item => item.code === municipalityCode));

const business = z.strictObject({
  businessName: text(2, 120),
  reason: z.string().trim().overwrite(value => value.replace(/\r\n?/g, "\n"))
    .regex(/^[^\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]+$/u).min(10).max(500),
  product: text(2, 120),
  monthlyCapacity: z.string().trim().regex(/^[1-9]\d{0,5}$/),
});

export const dossierSchema = z.strictObject({ contact, location, business });
export const draftSchema = dossierSchema.partial();
export const draftUpdate = z.discriminatedUnion("section", [
  z.strictObject({ section: z.literal("contact"), values: contact, revision: z.int().nonnegative() }),
  z.strictObject({ section: z.literal("location"), values: location, revision: z.int().nonnegative() }),
  z.strictObject({ section: z.literal("business"), values: business, revision: z.int().nonnegative() }),
]);
export const dossierSubmission = z.strictObject({ draftId: z.uuid(), revision: z.int().positive(), confirmed: z.literal(true) });
