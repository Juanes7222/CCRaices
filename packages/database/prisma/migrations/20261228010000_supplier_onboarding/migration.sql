CREATE TABLE "supplier_onboardings" (
    "application_id" UUID PRIMARY KEY REFERENCES "supplier_applications" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "store_id" UUID NOT NULL UNIQUE REFERENCES "stores" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "created_by" UUID REFERENCES "customers" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX "supplier_onboardings_created_by_idx" ON "supplier_onboardings" ("created_by");
