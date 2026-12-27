BEGIN;

CREATE UNIQUE INDEX "order_lines_order_id_id_key" ON "order_lines" ("order_id", "id");

ALTER TABLE "pqrs_cases"
    ADD COLUMN "order_line_id" UUID,
    ADD COLUMN "payment_outcome" "simulated_payment_outcome",
    ADD CONSTRAINT "pqrs_cases_target_check" CHECK (
        ("order_line_id" IS NULL AND "payment_outcome" IS NULL)
        OR ("order_id" IS NOT NULL AND num_nonnulls("order_line_id", "payment_outcome") = 1)
    ),
    ADD CONSTRAINT "pqrs_cases_order_id_order_line_id_fkey"
        FOREIGN KEY ("order_id", "order_line_id") REFERENCES "order_lines" ("order_id", "id")
        ON DELETE RESTRICT ON UPDATE RESTRICT,
    ADD CONSTRAINT "pqrs_cases_order_id_payment_outcome_fkey"
        FOREIGN KEY ("order_id", "payment_outcome") REFERENCES "simulated_payments" ("order_id", "outcome")
        ON DELETE RESTRICT ON UPDATE RESTRICT;

COMMIT;
