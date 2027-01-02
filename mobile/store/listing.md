# Google Play listing

Texts for the Play Console store listing, in both languages. Play's limits are noted for each field. The texts say only what the app does; there are no ratings, counts or promises that aren't true.

## App name (30 characters at most)

- English: `Kingfisher: Bazar & Delivery`
- বাংলা: `কিংফিশার: বাজার ও ডেলিভারি`

"Kingfisher" alone is also the name of unrelated companies. The longer title helps people find this app and avoids confusion with them.

## Short description (80 characters at most)

- English: `Groceries, medicine, parcels and house moves. See the price before you confirm.`
- বাংলা: `কাঁচা বাজার, ঔষুধ, পার্সেল আর বাসা বদল। দাম দেখে তবেই কনফার্ম করুন।`

## Full description (4000 characters at most)

### English

Kingfisher does your fresh market shopping, brings emergency medicine and LPG, delivers parcels and moves your home, all from one app.

- **Fresh market (কাঁচা বাজার):** write your list with quantities. We shop and bring it home.
- **Emergency medicine (জরুরী ঔষুধ):** add a photo of your prescription or list the medicines. We deliver them to your address.
- **Parcel delivery (পণ্য আদান প্রদান):** we pick a parcel up from one address and deliver it to another, for a fixed charge.
- **House shifting (বাসা বদল):** choose a vehicle, the labourers and the floors. We price the vehicle by the distance.
- **LPG:** gas refills, regulators, new cylinders and pipes at fixed prices, brought to your home.

**You see the price before you pay.** For groceries, medicine and house moves, we check the prices and send you the whole bill. Your order is booked only after you confirm it.

**Know the moment it changes.** You get a notification when your price is ready, when the order is booked, and when it is on the way.

**Just type your address.** Write it once with your house or flat number, and every order starts with it.

**Invite friends.** Share your code; when enough of your friends order, you get free deliveries. The app shows the current offer.

**বাংলা and English**, with one tap. Chat on WhatsApp or call us from any screen.

### বাংলা

কিংফিশার একটি অ্যাপেই কাঁচা বাজার করে দেয়, জরুরী ঔষুধ ও LPG পৌঁছে দেয়, পার্সেল আদান প্রদান করে আর বাসা বদলে সাহায্য করে।

- **কাঁচা বাজার:** পরিমাণসহ বাজারের লিস্ট লিখুন। আমরা বাজার করে বাসায় পৌঁছে দেব।
- **জরুরী ঔষুধ:** প্রেসক্রিপশনের ছবি দিন অথবা ঔষুধের নাম লিখুন। ঔষুধ পৌঁছে যাবে আপনার ঠিকানায়।
- **পণ্য আদান প্রদান:** এক ঠিকানা থেকে পণ্য নিয়ে আরেক ঠিকানায় পৌঁছে দিই, নির্দিষ্ট খরচে।
- **বাসা বদল:** গাড়ী, লেবার আর ফ্লোর বেছে নিন। দূরত্ব দেখে গাড়ী ভাড়া জানিয়ে দেব।
- **LPG:** গ্যাস রিফিল, রেগুলেটর, নতুন সিলিন্ডার ও পাইপ, নির্দিষ্ট দামে বাসায় পৌঁছে দিই।

**দাম দেখে তবেই কনফার্ম।** বাজার, ঔষুধ আর বাসা বদলের দাম যাচাই করে আমরা পুরো বিল পাঠাই। আপনি কনফার্ম করলে তবেই অর্ডার বুক হয়।

**প্রতিটি ধাপে নোটিফিকেশন।** দাম জানালে, অর্ডার বুক হলে আর রওনা হলে ফোনে নোটিফিকেশন পাবেন।

**ঠিকানা লিখে দিন।** বাসা বা ফ্ল্যাট নম্বরসহ একবার ঠিকানা লিখুন, প্রতিটি অর্ডারে তা আগে থেকেই বসানো থাকবে।

**বন্ধুদের আনুন।** আপনার কোড শেয়ার করুন; বন্ধুরা অর্ডার করলে পাবেন ফ্রি ডেলিভারি। এখনকার অফার অ্যাপেই দেখা যায়।

**বাংলা ও English** এক ট্যাপে। যেকোনো স্ক্রিন থেকে WhatsApp-এ চ্যাট বা কল করুন।

## Other fields

- **Category:** Shopping
- **Tags:** Grocery delivery, Delivery, Pharmacy
- **Contact:**
  - Website: `https://kingfisherbd24.com`
  - Phone: the support number from the admin panel's Catalog
  - Email: required by Play; use the business email
- **Privacy policy:** `https://kingfisherbd24.com/privacy`

## Graphics

| Asset | File |
|---|---|
| App icon, 512×512 | `store/icon-512.png` |
| Feature graphic, 1024×500 | `store/feature-graphic.png` |
| Phone screenshots, 2 to 8 | `store/screenshots/`: eight, 1080×1920 |

The screenshots were taken on the app itself (Android 16, the demo data from `npm run db:seed:demo`), in this order:

1. Welcome (বাংলা)
2. Home with today's offer
3. A price to confirm, with the staff note
4. A price arriving as a phone popup
5. House shifting, step by step
6. Picking a location on the map (`06-map-bn.png`): **out of date since 1.0.8, which has no map.** Leave it out, or take a new one of Profile → আমার লোকেশন.
7. Home in English
8. A price to confirm, in English

Upload 1–5 to the Bangla listing and 7–8 (or all seven) to the English one.
