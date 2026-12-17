-- Bazar products: an optional price (৳) for the usual quantity, shown when a customer picks one
-- and copied onto the order line (staff confirm it in the quote).
ALTER TABLE "Product" ADD COLUMN "price" INTEGER;
