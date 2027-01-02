-- পাইকারি has its own price (owner's request): beside each variety's খুচরা price, one for the same amount
-- bought পাইকারি. None at first, so a পাইকারি line without one is still priced by staff.
ALTER TABLE "ProductVariant" ADD COLUMN "wholesalePrice" INTEGER;

ALTER TABLE "ProductVariant" ADD CONSTRAINT "ProductVariant_wholesalePrice_check" CHECK ("wholesalePrice" > 0);
