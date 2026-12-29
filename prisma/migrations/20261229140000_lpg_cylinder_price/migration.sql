-- A gas company's size now has both prices in one row: the refill ("price") and a new cylinder full of
-- gas ("cylinderPrice", for a customer with no empty one to hand back). The LPG form's নতুন সিলিন্ডার row
-- is filled from these, by company and size.
ALTER TABLE "ProductVariant" ADD COLUMN "cylinderPrice" INTEGER;

ALTER TABLE "ProductVariant" ADD CONSTRAINT "ProductVariant_cylinderPrice_check" CHECK ("cylinderPrice" > 0);

-- So the lpg_orders migration's own নতুন সিলিন্ডার product has no use. It goes if it never had a price;
-- one that staff priced (and customers may have ordered) is only switched off.
DELETE FROM "Product" AS p
WHERE p."id" = 'lpg_new_cylinder' AND NOT EXISTS (SELECT 1 FROM "ProductVariant" AS v WHERE v."productId" = p."id" AND v."price" IS NOT NULL);

UPDATE "Product" SET "isActive" = false, "updatedAt" = CURRENT_TIMESTAMP WHERE "id" = 'lpg_new_cylinder';
