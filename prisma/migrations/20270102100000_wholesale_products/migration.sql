-- কাঁচা বাজার's পাইকারি and খুচরা sell different goods (owner's request): every bazar product is sold
-- খুচরা, and the ones staff choose on /admin/products also পাইকারি. None is at first.
ALTER TABLE "Product" ADD COLUMN     "wholesale" BOOLEAN NOT NULL DEFAULT false;

-- Only bazar has the two kinds.
ALTER TABLE "Product" ADD CONSTRAINT "Product_wholesale_check" CHECK (NOT "wholesale" OR "service" = 'bazar');

-- The shop, organisation or house a পাইকারি order goes to (groceries and restaurants buy most of them).
ALTER TABLE "Order" ADD COLUMN     "placeName" TEXT;

-- Only a wholesale order has one. Orders from before it, and from apps without the box, have none.
ALTER TABLE "Order" ADD CONSTRAINT "Order_placeName_check" CHECK ("placeName" IS NULL OR "wholesale");
