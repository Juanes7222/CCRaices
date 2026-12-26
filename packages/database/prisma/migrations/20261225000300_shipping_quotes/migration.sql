CREATE TABLE "shipping_quotes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "store_slug" VARCHAR(64) NOT NULL,
    "subtotal_cop" DECIMAL(14,2) NOT NULL CHECK ("subtotal_cop" > 0),
    "freight_cop" DECIMAL(14,2) NOT NULL CHECK ("freight_cop" > 0),
    "snapshot" JSONB NOT NULL CHECK (jsonb_typeof("snapshot") = 'object'),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "shipping_quotes_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "shipping_quotes_store_slug_fkey" FOREIGN KEY ("store_slug")
        REFERENCES "stores"("slug") ON DELETE RESTRICT ON UPDATE RESTRICT
);

CREATE INDEX "shipping_quotes_store_slug_created_at_idx" ON "shipping_quotes"("store_slug", "created_at");
