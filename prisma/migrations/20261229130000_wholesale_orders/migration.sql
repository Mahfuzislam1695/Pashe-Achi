-- কাঁচা বাজার is ordered পাইকারি (wholesale) or খুচরা (retail). Every order so far was retail.
ALTER TABLE "Order" ADD COLUMN     "wholesale" BOOLEAN NOT NULL DEFAULT false;

-- Only a bazar order can be wholesale.
ALTER TABLE "Order" ADD CONSTRAINT "Order_wholesale_check" CHECK (NOT "wholesale" OR "service" = 'bazar');
