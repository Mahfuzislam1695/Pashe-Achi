-- কাঁচা বাজার categories with their products: a bazar product may belong to a Home category tile
-- (মাছ, মাংস …), whose page lists it, and may have a picture staff upload.
ALTER TABLE "Product" ADD COLUMN     "homeCategoryId" TEXT,
ADD COLUMN     "imageKey" TEXT,
ADD COLUMN     "imageMime" TEXT,
ADD COLUMN     "imageSize" INTEGER,
ADD COLUMN     "imageUpdatedAt" TIMESTAMP(3);

CREATE INDEX "Product_homeCategoryId_isActive_sortOrder_idx" ON "Product"("homeCategoryId", "isActive", "sortOrder");

ALTER TABLE "Product" ADD CONSTRAINT "Product_homeCategoryId_fkey" FOREIGN KEY ("homeCategoryId") REFERENCES "HomeCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- A starting list of common bazar items, so each category page has something on it. Here rather than in
-- the seed, so a product staff delete doesn't come back. Each group goes under its tile: the one the
-- home_page migration made, else one staff named the same (ফলমূল was made by staff on the live site).
-- With no such tile the products still work as suggestions, uncategorised; no tile is created. A product
-- staff already added keeps everything they set, and only gets a category if it has none.
WITH category ("group", "id") AS (
  SELECT 'fish', COALESCE(
    (SELECT "id" FROM "HomeCategory" WHERE "id" = 'home_cat_fish'),
    (SELECT "id" FROM "HomeCategory" WHERE "nameBn" IN ('মাছ') ORDER BY "sortOrder", "id" LIMIT 1))
  UNION ALL SELECT 'meat', COALESCE(
    (SELECT "id" FROM "HomeCategory" WHERE "id" = 'home_cat_meat'),
    (SELECT "id" FROM "HomeCategory" WHERE "nameBn" IN ('মাংস') ORDER BY "sortOrder", "id" LIMIT 1))
  UNION ALL SELECT 'vegetables', COALESCE(
    (SELECT "id" FROM "HomeCategory" WHERE "id" = 'home_cat_vegetables'),
    (SELECT "id" FROM "HomeCategory" WHERE "nameBn" IN ('সবজি', 'শাক-সবজি', 'শাকসবজি', 'শাক সবজি') ORDER BY "sortOrder", "id" LIMIT 1))
  UNION ALL SELECT 'rice', COALESCE(
    (SELECT "id" FROM "HomeCategory" WHERE "id" = 'home_cat_rice'),
    (SELECT "id" FROM "HomeCategory" WHERE "nameBn" IN ('চাল-ডাল', 'চাল ডাল', 'চাল') ORDER BY "sortOrder", "id" LIMIT 1))
  UNION ALL SELECT 'fruit',
    (SELECT "id" FROM "HomeCategory" WHERE "nameBn" IN ('ফলমূল', 'ফল-মূল', 'ফলমুল', 'ফল') ORDER BY "sortOrder", "id" LIMIT 1)
),
item ("group", "nameBn", "nameEn", "quantity", "keywords", "sortOrder") AS (VALUES
  ('fish', 'রুই মাছ', 'Rohu fish', '1 কেজি', 'rui, rohu', 1),
  ('fish', 'কাতলা মাছ', 'Catla fish', '1 কেজি', 'katla, catla', 2),
  ('fish', 'ইলিশ মাছ', 'Hilsa fish', '1 কেজি', 'ilish, hilsa', 3),
  ('fish', 'পাঙ্গাস মাছ', 'Pangas fish', '1 কেজি', 'pangas, pangash', 4),
  ('fish', 'তেলাপিয়া মাছ', 'Tilapia fish', '1 কেজি', 'telapia, tilapia', 5),
  ('fish', 'চিংড়ি মাছ', 'Prawns', '500 গ্রাম', 'chingri, prawn, shrimp', 6),
  ('fish', 'কই মাছ', 'Koi fish', '1 কেজি', 'koi', 7),
  ('fish', 'শিং মাছ', 'Shing fish', '500 গ্রাম', 'shing', 8),
  ('fish', 'মাগুর মাছ', 'Magur fish', '500 গ্রাম', 'magur', 9),
  ('fish', 'পাবদা মাছ', 'Pabda fish', '500 গ্রাম', 'pabda', 10),
  ('fish', 'টেংরা মাছ', 'Tengra fish', '500 গ্রাম', 'tengra', 11),
  ('fish', 'মৃগেল মাছ', 'Mrigal fish', '1 কেজি', 'mrigel, mrigal', 12),
  ('fish', 'বোয়াল মাছ', 'Boal fish', '1 কেজি', 'boal', 13),
  ('fish', 'সিলভার কার্প', 'Silver carp', '1 কেজি', 'silver carp', 14),
  ('fish', 'পুঁটি মাছ', 'Puti fish', '500 গ্রাম', 'puti', 15),
  ('fish', 'কাচকি মাছ', 'Kachki fish', '250 গ্রাম', 'kachki', 16),
  ('fish', 'রূপচাঁদা মাছ', 'Pomfret', '1 কেজি', 'rupchanda, pomfret', 17),
  ('fish', 'শুঁটকি মাছ', 'Dried fish', '250 গ্রাম', 'shutki, dried fish', 18),
  ('meat', 'গরুর মাংস', 'Beef', '1 কেজি', 'gorur mangsho, beef', 19),
  ('meat', 'খাসির মাংস', 'Mutton', '1 কেজি', 'khasir mangsho, mutton', 20),
  ('meat', 'ব্রয়লার মুরগি', 'Broiler chicken', '1 টি', 'broiler, murgi, chicken', 21),
  ('meat', 'দেশি মুরগি', 'Local chicken', '1 টি', 'deshi murgi, chicken', 22),
  ('meat', 'সোনালি মুরগি', 'Sonali chicken', '1 টি', 'sonali, murgi, chicken', 23),
  ('meat', 'মুরগির মাংস', 'Chicken meat', '1 কেজি', 'murgir mangsho, chicken', 24),
  ('meat', 'হাঁস', 'Duck', '1 টি', 'has, hash, duck', 25),
  ('meat', 'গরুর কলিজা', 'Beef liver', '500 গ্রাম', 'kolija, liver', 26),
  ('vegetables', 'আলু', 'Potatoes', '1 কেজি', 'alu, aloo, potato', 27),
  ('vegetables', 'পেঁয়াজ', 'Onions', '1 কেজি', 'peyaj, piyaj, onion', 28),
  ('vegetables', 'রসুন', 'Garlic', '250 গ্রাম', 'roshun, rosun, garlic', 29),
  ('vegetables', 'আদা', 'Ginger', '250 গ্রাম', 'ada, ginger', 30),
  ('vegetables', 'কাঁচা মরিচ', 'Green chillies', '250 গ্রাম', 'kacha morich, chilli', 31),
  ('vegetables', 'টমেটো', 'Tomatoes', '1 কেজি', 'tomato', 32),
  ('vegetables', 'বেগুন', 'Eggplant', '1 কেজি', 'begun, brinjal, eggplant', 33),
  ('vegetables', 'লাউ', 'Bottle gourd', '1 টি', 'lau, bottle gourd', 34),
  ('vegetables', 'মিষ্টি কুমড়া', 'Pumpkin', '1 কেজি', 'kumra, pumpkin', 35),
  ('vegetables', 'ফুলকপি', 'Cauliflower', '1 টি', 'fulkopi, cauliflower', 36),
  ('vegetables', 'বাঁধাকপি', 'Cabbage', '1 টি', 'badhakopi, cabbage', 37),
  ('vegetables', 'গাজর', 'Carrots', '500 গ্রাম', 'gajor, carrot', 38),
  ('vegetables', 'শসা', 'Cucumber', '500 গ্রাম', 'shosha, cucumber', 39),
  ('vegetables', 'পটল', 'Pointed gourd', '500 গ্রাম', 'potol', 40),
  ('vegetables', 'ঢেঁড়স', 'Okra', '500 গ্রাম', 'dherosh, okra, bhindi', 41),
  ('vegetables', 'করলা', 'Bitter gourd', '500 গ্রাম', 'korola, bitter gourd', 42),
  ('vegetables', 'লাল শাক', 'Red amaranth', '1 আঁটি', 'lal shak', 43),
  ('vegetables', 'পালং শাক', 'Spinach', '1 আঁটি', 'palong shak, spinach', 44),
  ('vegetables', 'পুঁই শাক', 'Malabar spinach', '1 আঁটি', 'pui shak', 45),
  ('vegetables', 'ধনেপাতা', 'Coriander leaves', '100 গ্রাম', 'dhonepata, coriander', 46),
  ('vegetables', 'লেবু', 'Lemons', '4 টি', 'lebu, lemon', 47),
  ('rice', 'মিনিকেট চাল', 'Miniket rice', '5 কেজি', 'miniket, chal, rice', 48),
  ('rice', 'নাজিরশাইল চাল', 'Nazirshail rice', '5 কেজি', 'nazirshail, chal, rice', 49),
  ('rice', 'আটাশ চাল', 'BR-28 rice', '5 কেজি', 'atash, br28, chal, rice', 50),
  ('rice', 'চিনিগুঁড়া চাল', 'Chinigura rice', '1 কেজি', 'chinigura, polao, chal, rice', 51),
  ('rice', 'মসুর ডাল', 'Red lentils', '1 কেজি', 'moshur dal, masoor, dal', 52),
  ('rice', 'মুগ ডাল', 'Mung dal', '1 কেজি', 'mug dal, moong, dal', 53),
  ('rice', 'বুটের ডাল', 'Chana dal', '1 কেজি', 'buter dal, chana dal', 54),
  ('rice', 'মাষকলাই ডাল', 'Black gram dal', '1 কেজি', 'mashkolai, dal', 55),
  ('rice', 'ছোলা', 'Chickpeas', '1 কেজি', 'chola, chickpeas', 56),
  ('rice', 'আটা', 'Atta flour', '2 কেজি', 'ata, atta, flour', 57),
  ('rice', 'ময়দা', 'Flour (maida)', '1 কেজি', 'moyda, maida, flour', 58),
  ('fruit', 'আম', 'Mangoes', '1 কেজি', 'aam, mango', 59),
  ('fruit', 'কলা', 'Bananas', '1 ডজন', 'kola, banana', 60),
  ('fruit', 'আপেল', 'Apples', '1 কেজি', 'apel, apple', 61),
  ('fruit', 'কমলা', 'Oranges', '1 কেজি', 'komola, orange', 62),
  ('fruit', 'মাল্টা', 'Malta', '1 কেজি', 'malta', 63),
  ('fruit', 'পেয়ারা', 'Guavas', '1 কেজি', 'peyara, guava', 64),
  ('fruit', 'পেঁপে', 'Papaya', '1 টি', 'pepe, papaya', 65),
  ('fruit', 'আনারস', 'Pineapple', '1 টি', 'anaros, pineapple', 66),
  ('fruit', 'তরমুজ', 'Watermelon', '1 টি', 'tormuj, watermelon', 67),
  ('fruit', 'আঙ্গুর', 'Grapes', '500 গ্রাম', 'angur, grapes', 68),
  ('fruit', 'ডালিম', 'Pomegranate', '500 গ্রাম', 'dalim, anar, pomegranate', 69),
  ('fruit', 'খেজুর', 'Dates', '500 গ্রাম', 'khejur, dates', 70)
)
INSERT INTO "Product" ("id", "service", "nameBn", "nameEn", "quantity", "keywords", "homeCategoryId", "sortOrder", "updatedAt")
SELECT 'prod_' || md5(item."nameBn"), 'bazar'::"ServiceId", item."nameBn", item."nameEn", item."quantity", item."keywords", category."id", item."sortOrder", CURRENT_TIMESTAMP
FROM item JOIN category ON category."group" = item."group"
ON CONFLICT ("service", "nameBn") DO UPDATE SET "homeCategoryId" = COALESCE("Product"."homeCategoryId", EXCLUDED."homeCategoryId");
