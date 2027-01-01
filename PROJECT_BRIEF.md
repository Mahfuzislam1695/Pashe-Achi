# Kingfisher BD24: project brief and workflow

Kingfisher BD24 (কিংফিশার BD24) is a home-service business run through a website and a mobile app, in Bangla and English. Customers order five services: fresh market shopping, house shifting, emergency medicine, parcel delivery and LPG gas. Staff price, book and deliver those orders from one admin panel.

- **Part 1** (sections 1–7) explains the business in plain language: the services, how an order moves, and who does what.
- **Part 2** (sections 8–16) is for developers: how it is built, run, changed and released.

Written on 29 December 2026. The live site is <https://kingfisherbd24.com>. In the code the project is also called by its first name, *Pashe Achi* (পাশে আছি).

---

# Part 1: The business

## 1. What the project includes

| Part | Who uses it | What it does |
|---|---|---|
| **Website** | Customers | Place orders, confirm prices, follow orders, see offers. Works on phones and computers. |
| **Mobile app** (Kingfisher) | Customers | The same services and prices as the website. Android is offered as a download from the website; the iPhone version is set up but not published. |
| **Admin panel** (`/admin`) | Staff | Handle orders, set prices and products, manage customers, offers, the home page and staff. |

All three share one database, so an order placed in the app appears in the admin panel at once.

## 2. The five services

| Service | What the customer gives | How the price is set | What the bill contains |
|---|---|---|---|
| **কাঁচা বাজার** (Fresh market) | A shopping list with quantities, address, mobile, delivery type | Staff price the list, then the customer confirms | Goods + shopping fee + delivery |
| **বাসা বদল** (House shifting) | Loading and unloading areas, vehicle, number of labourers, floors, date and time | Staff set the vehicle rent by distance, then the customer confirms | Vehicle rent + labour + floors |
| **জরুরী ঔষুধ** (Emergency medicine) | A prescription photo or a medicine list (or both), address, mobile, delivery type | Staff price the medicines, then the customer confirms | Medicines + delivery |
| **পণ্য আদান প্রদান** (Parcel delivery) | What is being sent, pickup and delivery addresses, receiver's mobile, date and time | Fixed charge, known at once | Delivery charge |
| **LPG** | Gas company, cylinder size and count; or a new cylinder, regulator or pipe; address, mobile, delivery type | Exact price from the product list, known at once | Items + delivery |

**Starting charges.** The system was set up with these amounts. Staff can change every one of them, so the admin panel always has the current figures.

| Charge | Starting amount |
|---|---|
| Fresh market shopping fee | ৳150 |
| Normal delivery (নরমাল) | ৳80 fresh market, ৳60 medicine, ৳80 LPG |
| Emergency delivery (ইমার্জেন্সি) | ৳200 for each of those three |
| Parcel delivery | ৳60 |
| House shifting | ৳150 per labourer, ৳50 per floor loading, ৳20 per floor unloading, vehicles from ৳1200 |

A later price change never alters an old order. Each order keeps its own copy of the prices it was placed with.

## 3. The customer's journey

1. **Sign up** with a name, mobile number and address.
2. **Choose a service** and fill in the form. The list forms suggest products as the customer types.
3. **Send the order.** It gets a code such as PA-1042.
4. **Get the price** (fresh market, medicine and shifting only). A notification shows the whole bill.
5. **Confirm or cancel.** Nothing is booked until the customer confirms.
6. **Receive the order.** Each step sends a notification, and the order stays in the customer's history.

Customers can also save their location, browse today's offers, switch language, contact support by chat or call, and delete their own account.

## 4. How an order moves

```mermaid
stateDiagram-v2
    state "Pending (অপেক্ষমাণ)" as PENDING
    state "Price sent (দাম জানানো হয়েছে)" as QUOTED
    state "Booked (বুক করা হয়েছে)" as BOOKED
    state "In progress (চলমান)" as IN_PROGRESS
    state "Completed (সম্পন্ন)" as COMPLETED
    [*] --> PENDING : Customer sends the order
    PENDING --> QUOTED : Staff send the price (market, medicine, shifting)
    PENDING --> BOOKED : Staff book it (parcel, LPG)
    QUOTED --> BOOKED : Customer confirms
    BOOKED --> IN_PROGRESS : Staff start the work
    IN_PROGRESS --> COMPLETED : Staff finish
    COMPLETED --> [*]
```

An order can also be **Cancelled** (বাতিল) on the way, as the table shows.

| Status | What it means | Who acts next | Who can cancel |
|---|---|---|---|
| **Pending** | The order has arrived | Staff: send the price, or book a parcel or LPG order | Customer or staff |
| **Price sent** | Waiting for the customer's answer | Customer: confirm or cancel. Staff may send a new price. | Customer or staff |
| **Booked** | Price agreed; the bill is locked | Staff: start the work (or complete it directly) | Staff only |
| **In progress** | Being bought, moved or delivered | Staff: complete it | Staff only |
| **Completed** / **Cancelled** | Finished | Nobody; it cannot be reopened | – |

### Rules worth knowing

- **The customer only pays a bill they have seen.** If staff send a new price while the customer is looking at the old one, the old one can no longer be confirmed.
- **Charges can change in the price.** For a far address, for example, staff can raise the delivery charge. The customer is told what changed (৳80 → ৳120) before confirming.
- **Fresh market has two kinds.** খুচরা (retail) is the normal one. পাইকারি (wholesale) needs at least 10 kg in the whole list and shows no product prices, because the listed prices are retail.
- **Product prices on a retail list are estimates.** They help the customer and staff, but staff still check and send the final price.
- **Emergency delivery** is marked এখনই (as soon as possible). The customer picks no date or time, and staff see a red এখনই badge.
- **LPG prices are exact.** If a price changes while the customer is ordering, the order is stopped and the new bill is shown first.
- **Delivery hours are information only.** The customer may still choose any time.

## 5. The staff's work

### A normal day

1. **Watch for new orders.** The panel shows a message and plays a sound. The dashboard's *Right now* row shows what needs action.
2. **Price the waiting orders.** Open the order, fill in the prices, change a charge if needed, add a note and send.
   - Fresh market and medicine: price every line. Lines can be removed or added, for example from a prescription.
   - Shifting: enter the vehicle rent. When both addresses have a map pin, a link opens the route in Google Maps.
3. **Book parcel and LPG orders.** Their price is already final.
4. **Wait for the customer.** A confirmed price moves the order to Booked by itself and alerts staff.
5. **Deliver.** Print or download the **Order slip** for the rider, move the order to In progress, then to Completed.

### Regular upkeep

- **LPG prices, every month.** The official (BERC) rate changes monthly, and customers are charged exactly what the product list says. Most new-cylinder prices in the starting list are estimates, so check them too.
- **Fresh market prices.** Keep product prices and varieties close to the market.
- **Offers and home page.** Post offers with a start and end date, and refresh the banners.
- **Backup.** Download a database backup from the System page (section 15).

### What each admin page is for

| Page | Use it to |
|---|---|
| **Dashboard** | See what needs action, revenue, trends, top customers and staff activity, for any period up to a year |
| **Orders** | Find, price, move and cancel orders; print the order slip |
| **Customers** | See a customer's orders and history; block or unblock; set points |
| **Pricing & vehicles** | Change fees, delivery types, vehicles, delivery hours, the support phone and WhatsApp, and whether customers need a password |
| **Products** | Manage market and medicine suggestions, varieties, pictures, and the LPG price list |
| **Today's offers** (আজকের অফার) | Post offers with a picture and notify customers |
| **Home page** | Manage the banners, categories, service pictures and headings customers see first |
| **Notifications** | Read alerts; send an announcement to every customer |
| **History** | See who changed what, and when |
| **Staff** | Add staff, give a role, disable an account, reset a password |
| **Roles & permissions** | Decide what each role can do |
| **System** | Download a database backup; upload a new version of the Android app |

Revenue counts only orders the customer has agreed to: Booked, In progress and Completed.

## 6. Who can do what

Each staff member has one role. These nine are ready to use. All except Super admin can be edited or deleted, and new ones can be made, so the live roles may differ from this table. Every one of the nine also sees the dashboard.

| Role | What it starts with |
|---|---|
| **Super admin** | Everything, always. This role cannot be changed. |
| **Manager** | Everything except staff, roles, system and the customer password setting |
| **Operator** | Price orders and change their status; view customers, prices and offers |
| **Customer support** | View orders and customers; set customers' points |
| **Pricing desk** | View orders and send prices |
| **Dispatcher** | View orders and customers; change order status |
| **Marketing** | Manage offers and the home page; send announcements; view customers |
| **Accounts** | View only: dashboard, staff activity, orders, customers, prices and history |
| **Staff admin** | Add staff, assign roles, reset passwords (never a Super admin's) |

There is always at least one active Super admin, and nobody can change their own role.

## 7. Who gets notified, and when

| What happens | Who is told |
|---|---|
| A customer places an order | Staff who can view orders |
| Staff send a price, or a new price | The customer, with the whole bill, changed charges and staff note |
| The customer confirms or cancels | Staff who can view orders |
| Staff change an order's status | The customer, with the staff note |
| Staff announce an offer or send an announcement | Every customer |

Notifications show in the bell and pop up while the website or app is open. They can also reach a closed browser or app, once push is set up on the server (section 13) and the person allows it. SMS and email are not used.

---

# Part 2: The technical side

## 8. Architecture

One Node.js process on one port serves the website, the admin panel, the API and the live connection. The mobile app is a separate client of the same API.

```mermaid
flowchart LR
    B["Browser: customer site and admin panel"]
    M["Mobile app (Flutter)"]
    subgraph S["One Node.js server, one port"]
        N["NestJS API: /api/v1"]
        W["Socket.IO: /ws"]
        X["Next.js pages: / and /admin"]
    end
    D[("PostgreSQL")]
    F["Uploads folder"]
    P["Browser push and Firebase"]
    B --> X
    B --> N
    B <--> W
    M --> N
    M <--> W
    N --> D
    N --> F
    N --> P
```

| Address | What answers |
|---|---|
| `/`, `/home`, `/bazar`, `/orders` … | Customer website (Next.js) |
| `/admin` … | Admin panel (the same Next.js app) |
| `/api/v1` … | REST API (NestJS) |
| `/api/docs` | API documentation (Swagger) |
| `/socket.io/`, namespace `/ws` | Live updates (Socket.IO) |

| Layer | Technology |
|---|---|
| Server | Node.js 20.19+, NestJS 11, TypeScript 5.9 |
| Pages | Next.js 16, React 19, Tailwind CSS 4, TanStack Query 5 |
| Database | PostgreSQL 14+ (UTF8), Prisma 7 |
| Validation | Zod 4, shared by the server and both front ends |
| Live updates and push | Socket.IO 4, Web Push, Firebase Cloud Messaging |
| Mobile app | Flutter 3.47, Riverpod, go_router, dio (app version 1.0.5) |
| Tests | Vitest, Jest, Supertest, Flutter test |

Because NestJS serves the pages too, the project needs a normal Node.js server. It cannot run on Vercel.

## 9. Folders, and where to change things

```
src/
  server/       NestJS API, one folder per module (orders, catalog, products, auth …)
  app/          Next.js routes: (customer)/ and (admin)/admin/
  customer/     customer website: features/ (screens), components/, lib/
  admin/        admin panel: components/, lib/
  shared/       rules used everywhere: schemas, prices, statuses, labels, messages, permissions
  api-client/   browser client for the API and live updates
prisma/         database schema, migrations, seed files
test/           API end-to-end tests
public/         images, icons, service worker, bundled APK
mobile/         the Flutter app, with its own README
```

| To change | Start in | Also change in the app (`mobile/lib/`) |
|---|---|---|
| How a bill is calculated | `src/shared/pricing.ts` | `core/pricing.dart` |
| Order statuses and allowed moves | `src/shared/enums.ts`, `src/server/orders/` | `core/domain.dart` |
| A form's rules | `src/shared/schemas/` | `core/validation.dart` |
| An error message | `src/shared/messages.ts` | `core/messages.dart` |
| A customer screen | `src/customer/features/` | `features/` |
| An admin screen | `src/app/(admin)/admin/(panel)/` | – |
| An API route | `src/server/<module>/` | `core/data.dart`, `core/models.dart` |
| A table or column | `prisma/schema.prisma`, then a migration | – |
| A permission | `src/shared/permissions.ts` and `labels.ts`, `@Can()` on the route, `can()` in the panel | – |

## 10. Main data

| Tables | What they hold |
|---|---|
| `User` | Customers: mobile, one location, points, language, blocked or deleted |
| `Admin`, `Role` | Staff, kept apart from customers. Each has one role, a list of permissions. |
| `RefreshToken` | Sign-in sessions for both, stored as hashes |
| `Order` | One order of any service: status, address, delivery type, and the bill as it was |
| `OrderItem` | The lines of a market, medicine or LPG order |
| `ShiftingDetail`, `ParcelDetail` | The extra details of those two services, one row per order |
| `OrderStatusEvent` | The order's timeline |
| `Upload` | Prescription files, linked to their customer and order |
| `Product`, `ProductVariant` | Products with their varieties or cylinder sizes and prices |
| `Pricing`, `Vehicle`, `DeliveryOption`, `Setting` | Fees, vehicles, delivery types, support line and other settings |
| `Offer`, `HomeBanner`, `HomeCategory` | Offers and home page content |
| `Notification`, `PushSubscription`, `DeviceToken` | Notifications, and the browsers and phones that receive push |
| `AuditLog` | The history log: who changed what |

Orders store copies of names and prices, not only links. Editing or deleting a product, vehicle or delivery type never changes an old order.

## 11. How one order travels through the code

A fresh market order, from the form to the confirmed price:

```mermaid
sequenceDiagram
    actor C as Customer
    participant A as API (orders.service.ts)
    participant D as PostgreSQL
    participant N as Notifications
    actor S as Staff
    C->>A: POST /orders/bazar
    A->>A: Validate, work out the fees
    A->>D: Save order, lines, timeline and history together
    A->>N: orderCreated
    N->>S: New order (live, bell, push)
    S->>A: PUT /admin/orders/:id/quote
    A->>D: Lock the order, save prices, raise quoteVersion
    A->>N: orderQuoted
    N->>C: Price ready, with the whole bill
    C->>A: POST /orders/:id/confirm (quoteVersion and total)
    A->>D: Move to BOOKED only if both still match
    A->>N: orderStatusChanged
    N->>S: Customer confirmed
```

- **The server decides every price.** The front ends use the same functions for the preview, but the API never trusts an amount from the client.
- **Each change is one database transaction**, including its timeline and history rows.
- **Notifications go out after the save.** If one fails, it is logged and the order stays as it is.
- **Two people cannot change the same status at once.** The update applies only if the order is still in the expected status.
- **Shifting** uses `PUT /admin/orders/:id/shifting-quote`. **Parcel and LPG** skip the quote; staff use `PATCH /admin/orders/:id/status`.

## 12. Sign-in and security

- **Sessions.** Customers and staff have separate tables, secrets and cookies. Access tokens last 15 minutes and are renewed with refresh tokens, which change on every use. The app sends `Authorization: Bearer`; browsers use cookies.
- **How long they last.** Customer sessions do not expire by time. Staff sessions end after `REFRESH_TOKEN_TTL_DAYS`.
- **Customer password is optional.** It is off by default, and only the Super admin can switch it on at first. See the warning in section 16.
- **Permissions are checked by the API** on every request, so blocking a customer or changing a role works immediately.
- **Uploads** are checked by their content, not their file name. Customers can open only their own prescriptions.
- **Rate limits** apply to the whole API, with a stricter one on sign-in and sign-up.
- **History.** Changes are logged with who, when and what. Passwords are never stored in the log.
- **Secrets** live only in `.env`, which is not in git. The repository is public, so never commit keys, customer data or backups.

## 13. Setup

Full steps are in [README.md](README.md). In short, with Node.js and PostgreSQL installed:

```bash
npm install
# create a UTF8 database, then copy .env.example to .env and fill it in
npm run db:migrate      # create the tables
npm run db:seed         # fees, vehicles, roles and the first Super admin
npm run db:seed:demo    # optional, for a developer's computer only: sample customers and orders
npm run dev             # http://localhost:3000
```

| Command | What it does |
|---|---|
| `npm run dev` | Runs everything with hot reload |
| `npm run typecheck` | Checks all TypeScript |
| `npm test` | Unit tests |
| `npm run test:e2e` | API tests on a separate `_test` database, emptied on each run |
| `npm run build`, `npm start` | Builds, then runs the production version |
| `npm run db:studio` | Opens the database in a browser |
| `npm run db:seed:lpg` | Loads the LPG price list; never changes a price staff typed |

| Setting in `.env` | Purpose |
|---|---|
| `PORT` | The one port (3000 by default) |
| `DATABASE_URL` | The PostgreSQL connection |
| `JWT_ACCESS_SECRET`, `ADMIN_JWT_ACCESS_SECRET` | Two different random secrets, 32 characters or more |
| `ACCESS_TOKEN_TTL_MINUTES`, `REFRESH_TOKEN_TTL_DAYS` | How long access tokens and staff sessions last |
| `UPLOAD_DIR` | Where uploaded files are stored |
| `VAPID_*` | Browser push; empty means off |
| `FCM_SERVICE_ACCOUNT` | App push through Firebase; empty means off |
| `PG_DUMP_PATH` | Optional: where `pg_dump` is. With it, backups are `.dump` files; without it, `.sql`. |
| `SEED_ADMIN_*` | The first Super admin |
| `LOG_LEVEL` | How much the server logs |

The server refuses to start if a setting is missing or wrong, and lists every problem.

## 14. Development workflow

1. **Read the rules** for the area you are changing in [CLAUDE.md](CLAUDE.md). It records the owner's decisions and the reasons.
2. **Change the shared part first** (`src/shared`), then the server, then the screens.
3. **Database change?** Edit `prisma/schema.prisma`, run `npm run db:migrate`, then `npm run db:generate`.
4. **Update the app** if a shared rule changed. Dart cannot import TypeScript, so `mobile/lib/core` holds hand-written copies.
5. **Check** with `npm run typecheck`, `npm test`, `npm run test:e2e` and `npm run build`. For the app, run `flutter analyze` and `flutter test` in `mobile/`.
6. **Try it** in the browser, in both Bangla and English, on a phone width and a wide screen.

GitHub runs checks automatically for the mobile app only. Website and server checks must be run by hand.

**Rules to keep**

- One `package.json`, one `.env`, one server, one port. Add npm packages at exact versions.
- Every visible text needs Bangla and English. Error texts go in `src/shared/messages.ts`.
- Never accept a price from the client.
- Old app versions stay on people's phones. Keep the API fields they read, and make new request fields optional.
- Every change staff or customers make must write a history entry.

## 15. Going live

### Website and server

The server needs Node.js, PostgreSQL and a reverse proxy (such as Nginx) that provides HTTPS and passes WebSocket connections through. For each update:

1. Download a backup from **System** in the admin panel.
2. Get the new code and run `npm install` (with the dev dependencies; the build needs them).
3. Run `npm run db:deploy` to apply new migrations.
4. Run `npm run build`.
5. Restart the server (`npm start`).
6. Check the home page, the admin panel and a test order.

On a new server, also run `npm run db:seed` and `npm run db:seed:lpg` after step 3. Never run the demo seed on the live site.

### Backup and restore

**System → Download backup** gives one file with the whole database. It holds every customer's data, so store it safely. **It does not include uploaded files** (prescriptions, pictures, the APK), so copy the `UPLOAD_DIR` folder as well.

- A `.sql` file is restored into a new, empty UTF8 database with `psql`.
- A `.dump` file is restored with `pg_restore`.

The exact commands are under *Hosting* in [README.md](README.md).

### Mobile app

1. Raise the version in `mobile/pubspec.yaml`.
2. Build the APK, on the build PC or with GitHub Actions.
3. Test it on a phone with the release checklist.
4. Upload it on **System** in the admin panel. The download page serves it immediately, with no website update.

Every release must be signed with the same key. If the key is lost, installed apps can never be updated, so keep a backup of it. Building, signing, push setup and the store checklists are in [mobile/README.md](mobile/README.md).

## 16. Known limits and next steps

| Today | Next step |
|---|---|
| **While the customer password is off, anyone who knows a mobile number can open that customer's account.** | Add SMS code (OTP) sign-in, which is the planned replacement. Until then, the password can be switched on in **Pricing & vehicles**. |
| The app is not on Google Play or the App Store. | Follow the store checklists. The iPhone version needs a Mac and an Apple Developer account. |
| App notifications reach a closed phone only when Firebase is set up. | Set it up before publishing; the store listing promises these notifications. |
| Addresses for map pins come from OpenStreetMap's free service, limited to one lookup a second. | Move to a paid service when usage grows. |
| Payments are not taken or recorded in the system. | Decide whether online payment is wanted. |
| Points are set by staff by hand; orders do not earn them. | Decide on a points rule, if wanted. |
| The website and server have no automatic checks on GitHub. | Add a workflow that runs the tests on every push. |

## More documents

| File | For |
|---|---|
| [README.md](README.md) | Setup, commands and hosting |
| [mobile/README.md](mobile/README.md) | Building and publishing the app |
| [mobile/store/listing.md](mobile/store/listing.md), [mobile/store/data-safety.md](mobile/store/data-safety.md) | Google Play texts and privacy answers |
| [CLAUDE.md](CLAUDE.md) | Every technical rule in detail |
| [.env.example](.env.example) | Every setting, explained |
