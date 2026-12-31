import type { PqrsReturnDecision, PqrsReturnOutcome, PqrsReturnProgress, PqrsReturnStep, PqrsStatus, PqrsSummary } from "@ccraices/shared/pqrs";

export const pqrsSummaryFields = { number: true, status: true, createdAt: true } as const;
export const returnProgressFields = { step: true, createdAt: true, receiptName: true } as const;

export type ReturnDecisionRow = { returnOutcome: PqrsReturnOutcome | null; response: string | null; createdAt: Date };
export type ReturnProgressRow = { step: PqrsReturnStep; createdAt: Date; receiptName: string | null };

export function summarizeReturnProgress(rows: ReturnProgressRow[]): PqrsReturnProgress {
  const received = rows.find(row => row.step === "received");
  const refund = rows.find(row => row.step === "refunded");
  return {
    receivedAt: received?.createdAt.toISOString() ?? null,
    refund: refund?.receiptName ? { confirmedAt: refund.createdAt.toISOString(), receiptName: refund.receiptName } : null,
  };
}

export function summarizeReturnDecision(row: ReturnDecisionRow | undefined): PqrsReturnDecision | null {
  return row?.returnOutcome && row.response
    ? { outcome: row.returnOutcome, reason: row.response, decidedAt: row.createdAt.toISOString() } : null;
}

export function summarizePqrs(row: { number: bigint; status: PqrsStatus; createdAt: Date }): PqrsSummary {
  return {
    reference: "RAD-" + row.number.toString().padStart(6, "0"),
    status: row.status,
    createdAt: row.createdAt.toISOString(),
  };
}
