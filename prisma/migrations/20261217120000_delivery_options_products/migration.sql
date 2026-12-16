-- Delivery types for the bazar and medicine forms (নরমাল, ইমার্জেন্সি, …), made by staff in Catalog,
-- and the products those lists suggest as the customer types (/admin/products).
ALTER TYPE "AuditAction" ADD VALUE 'DELIVERY_OPTION_CREATED';
ALTER TYPE "AuditAction" ADD VALUE 'DELIVERY_OPTION_UPDATED';
ALTER TYPE "AuditAction" ADD VALUE 'DELIVERY_OPTION_DELETED';
ALTER TYPE "AuditAction" ADD VALUE 'PRODUCT_CREATED';
ALTER TYPE "AuditAction" ADD VALUE 'PRODUCT_UPDATED';
ALTER TYPE "AuditAction" ADD VALUE 'PRODUCT_DELETED';

ALTER TYPE "AuditEntity" ADD VALUE 'DELIVERY_OPTION';
ALTER TYPE "AuditEntity" ADD VALUE 'PRODUCT';

CREATE TABLE "DeliveryOption" (
    "id" TEXT NOT NULL,
    "service" "ServiceId" NOT NULL,
    "nameBn" TEXT NOT NULL,
    "nameEn" TEXT NOT NULL,
    "fee" INTEGER NOT NULL,
    "asap" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DeliveryOption_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Product" (
    "id" TEXT NOT NULL,
    "service" "ServiceId" NOT NULL,
    "nameBn" TEXT NOT NULL,
    "nameEn" TEXT,
    "quantity" TEXT,
    "variety" TEXT,
    "company" TEXT,
    "category" TEXT,
    "keywords" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Product_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "DeliveryOption_service_sortOrder_idx" ON "DeliveryOption"("service", "sortOrder");
CREATE INDEX "Product_service_isActive_sortOrder_idx" ON "Product"("service", "isActive", "sortOrder");
CREATE UNIQUE INDEX "Product_service_nameBn_key" ON "Product"("service", "nameBn");

ALTER TABLE "Order" ADD COLUMN     "deliveryAsap" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "deliveryOptionBn" TEXT,
ADD COLUMN     "deliveryOptionEn" TEXT,
ADD COLUMN     "deliveryOptionId" TEXT;

ALTER TABLE "Order" ADD CONSTRAINT "Order_deliveryOptionId_fkey" FOREIGN KEY ("deliveryOptionId") REFERENCES "DeliveryOption"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Each service starts with নরমাল at the delivery charge it has today, and ইমার্জেন্সি (এখনই) at 200
-- (the owner's numbers). Here rather than in the seed, so a type staff delete doesn't come back.
INSERT INTO "DeliveryOption" ("id", "service", "nameBn", "nameEn", "fee", "asap", "sortOrder", "updatedAt") VALUES
  ('delivery_bazar_normal', 'bazar', 'নরমাল', 'Normal', COALESCE((SELECT "bazarDeliveryFee" FROM "Pricing" WHERE "id" = 1), 80), false, 0, CURRENT_TIMESTAMP),
  ('delivery_bazar_emergency', 'bazar', 'ইমার্জেন্সি', 'Emergency', 200, true, 1, CURRENT_TIMESTAMP),
  ('delivery_medicine_normal', 'medicine', 'নরমাল', 'Normal', COALESCE((SELECT "medicineDeliveryFee" FROM "Pricing" WHERE "id" = 1), 60), false, 0, CURRENT_TIMESTAMP),
  ('delivery_medicine_emergency', 'medicine', 'ইমার্জেন্সি', 'Emergency', 200, true, 1, CURRENT_TIMESTAMP);

-- The charges now live on the delivery types.
ALTER TABLE "Pricing" DROP COLUMN "bazarDeliveryFee",
DROP COLUMN "medicineDeliveryFee";
