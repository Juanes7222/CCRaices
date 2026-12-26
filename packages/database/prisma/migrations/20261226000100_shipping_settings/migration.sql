CREATE TABLE "shipping_settings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "freight_cop" INTEGER NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "shipping_settings_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "shipping_settings_singleton" CHECK ("id" = 1),
    CONSTRAINT "shipping_settings_positive_freight" CHECK ("freight_cop" > 0)
);
