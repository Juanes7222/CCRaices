import "server-only";

import limits from "@ccraices/shared/pqrs-attachments.json";

export function appendRequestEvidence(body: FormData, fields: FormData) {
  const evidence = fields.getAll("evidence").filter((value): value is File => value instanceof File && Boolean(value.name));
  if (evidence.length > limits.maxFiles || evidence.some(file => !file.size || file.size > limits.maxBytes)) {
    return "Adjunta hasta dos evidencias de máximo 2 MB que no estén vacías.";
  }
  body.set("evidenceNames", JSON.stringify(evidence.map(file => file.name)));
  for (const file of evidence) body.append("evidence", file, "evidence");
}
