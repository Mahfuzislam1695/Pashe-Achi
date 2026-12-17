-- Bazar products get varieties, each with its own optional price (৳) for the product's quantity:
-- রুই মাছ, 1 কেজি: পুকুরের 345, নদীর 480. An order line starts from the picked variety's price
-- times the amount, and staff confirm it in the quote. A product's old variety and price become its
-- first row, then those two columns go.
CREATE TABLE "ProductVariant" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "variety" TEXT,
    "price" INTEGER,

    CONSTRAINT "ProductVariant_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ProductVariant_productId_position_idx" ON "ProductVariant"("productId", "position");

ALTER TABLE "ProductVariant" ADD CONSTRAINT "ProductVariant_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "ProductVariant" ("id", "productId", "position", "variety", "price")
SELECT 'pv_' || md5("id"), "id", 0, NULLIF(btrim("variety"), ''), "price"
FROM "Product"
WHERE "service" = 'bazar' AND (NULLIF(btrim("variety"), '') IS NOT NULL OR "price" IS NOT NULL);

ALTER TABLE "Product" DROP COLUMN "variety",
DROP COLUMN "price";
