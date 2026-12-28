-- LPG orders. The form sells products (service 'lpg'): gas refills by brand and cylinder size (the
-- sizes are ProductVariant rows, each with an exact price) and accessories. An order line links to the
-- product it was ordered from and keeps the count and unit price it was billed with.
CREATE TYPE "LpgKind" AS ENUM ('GAS', 'ACCESSORY');

ALTER TABLE "Product" ADD COLUMN     "lpgKind" "LpgKind";

-- LPG products, and only they, have a kind.
ALTER TABLE "Product" ADD CONSTRAINT "Product_lpgKind_check" CHECK (("service" = 'lpg') = ("lpgKind" IS NOT NULL));

ALTER TABLE "OrderItem" ADD COLUMN     "count" INTEGER,
ADD COLUMN     "productId" TEXT,
ADD COLUMN     "unitPrice" INTEGER;

CREATE INDEX "OrderItem_productId_idx" ON "OrderItem"("productId");

-- Deleting a product keeps its order lines, which have their own copy of the name, size and prices.
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- A counted line has both numbers, and its price is exactly their product.
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_count_check" CHECK (
  ("count" IS NULL AND "unitPrice" IS NULL)
  OR ("count" IS NOT NULL AND "unitPrice" IS NOT NULL AND "price" IS NOT NULL AND "count" > 0 AND "unitPrice" > 0 AND "price" = "unitPrice" * "count")
);

-- Delivery types like the other lists', at the same starting charges. Here rather than in the seed, so
-- one staff delete doesn't come back.
INSERT INTO "DeliveryOption" ("id", "service", "nameBn", "nameEn", "fee", "asap", "sortOrder", "updatedAt") VALUES
  ('delivery_lpg_normal', 'lpg', 'নরমাল', 'Normal', 80, false, 0, CURRENT_TIMESTAMP),
  ('delivery_lpg_emergency', 'lpg', 'ইমার্জেন্সি', 'Emergency', 200, true, 1, CURRENT_TIMESTAMP);

-- The sketch's list. Off until staff enter the prices on /admin/products: the sketch has none.
INSERT INTO "Product" ("id", "service", "lpgKind", "nameBn", "nameEn", "keywords", "isActive", "sortOrder", "updatedAt") VALUES
  ('lpg_igas', 'lpg', 'GAS', 'আই গ্যাস', 'iGas', 'igas, i gas', false, 1, CURRENT_TIMESTAMP),
  ('lpg_jamuna', 'lpg', 'GAS', 'যমুনা গ্যাস', 'Jamuna Gas', 'jamuna, jomuna', false, 2, CURRENT_TIMESTAMP),
  ('lpg_regulator', 'lpg', 'ACCESSORY', 'রেগুলেটর', 'Regulator', 'regulator', false, 3, CURRENT_TIMESTAMP),
  ('lpg_new_cylinder', 'lpg', 'ACCESSORY', 'নতুন সিলিন্ডার', 'New cylinder', 'cylinder, silinder', false, 4, CURRENT_TIMESTAMP),
  ('lpg_pipe', 'lpg', 'ACCESSORY', 'পাইপ', 'Pipe', 'pipe, hose', false, 5, CURRENT_TIMESTAMP);

INSERT INTO "ProductVariant" ("id", "productId", "position", "variety", "price") VALUES
  ('pv_lpg_igas_12', 'lpg_igas', 0, '12 kg', NULL),
  ('pv_lpg_jamuna_15', 'lpg_jamuna', 0, '15 kg', NULL);
