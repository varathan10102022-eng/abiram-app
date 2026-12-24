# Furniture Shop Management System

Web application for a furniture manufacturer & retailer: public customer website plus dashboards for
sellers/branch staff, the product catalog admin, production staff and the master admin.

Workflows this is built from: [`docs/`](docs/) — `full workflow of website.jpeg` and
`furniture_all_user_dashboard_workflows.pdf`.

## Stack

- **Next.js 16** (App Router, Cache Components, Server Actions) + TypeScript + Tailwind CSS 4
- **PostgreSQL 17** (Docker) via **Prisma 6**
- OTP login with a signed session cookie (`jose`)

## Getting started

Requirements: Node 22+, Docker Desktop.

```bash
npm install
cp .env.example .env          # then set SESSION_SECRET to a long random string
npm run db:up                 # starts Postgres on localhost:5433
npm run db:migrate            # creates the tables
npm run db:seed               # loads dummy data (wipes existing data)
npm run dev                   # http://localhost:3000
```

## Dummy OTP login

There is no SMS provider yet. With `OTP_MODE="dummy"` the OTP is a fixed value (`DUMMY_OTP`, default
`123456`) that is stored in the `OtpCode` table when a user asks for it. Wrong attempts, expiry
(`OTP_TTL_MINUTES`) and a 30-second resend cooldown are still enforced.

| Mobile       | Role                                  |
| ------------ | ------------------------------------- |
| 9000000001   | Master Admin                          |
| 9000000002   | Product Catalog Admin                 |
| 9000000003   | Sales Person - Onangudi               |
| 9000000004   | Sales Person - Aranthangi             |
| 9000000005   | Production Staff                      |
| 9000000006   | Customer                              |
| 9000000007   | Seller waiting for approval (blocked) |
| 9000000008   | Suspended seller (blocked)            |
| 9000000009   | Accountant (all showrooms)            |

Any other valid Indian mobile number signs up as a new customer. To switch to real SMS, set
`OTP_MODE` to something else and implement `sendSms()` in `src/lib/otp.ts`.

The login page no longer shows these numbers or the OTP — they are listed here for local development only.

## Live site on Vercel (hosted trial)

The live site runs on **Vercel**, with the database on **Neon** (Postgres) and photos in **Vercel Blob**.
Everyone signs in with their mobile number + a **6-digit PIN** you choose, e.g. `121212`
(`OTP_MODE="code"`) — the dummy OTP never works on Vercel. Customers can also shop and order without an account.

1. **Push the code** to GitHub (`git push`).
2. **Neon** (neon.tech) → New project → name `abirami-home-furniture`, Postgres **17**, region
   **AWS Asia Pacific (Singapore)**. Under **Connect**, copy two strings:
   - *pooled* (Connection pooling ON) → for Vercel, add `&pgbouncer=true` at the end
   - *direct* (Connection pooling OFF) → for the copy script in step 5
3. **Vercel** (vercel.com) → Add New → Project → import the GitHub repo → **Project Name:
   `abirami-home-furniture`** (the address becomes `abirami-home-furniture.vercel.app` if it's free).
   Environment Variables:
   | Name | Value |
   | --- | --- |
   | `DATABASE_URL` | Neon *pooled* string + `&pgbouncer=true` |
   | `SESSION_SECRET` | output of `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
   | `OTP_MODE` | `code` |

   Click **Deploy**.
4. **Photos:** Vercel → project → **Storage** → Create → **Blob** → connect it to the project (this adds
   `BLOB_READ_WRITE_TOKEN`). Then **Deployments → ⋯ → Redeploy** so the site picks it up.
5. **Copy your data, photos and make staff codes** (Docker Desktop running):
   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts\move-to-cloud.ps1
   ```
   It asks for the Neon *direct* string and the Blob token (Blob store → `.env.local` tab), then prints
   one access code per staff member. **Copy them — they are shown only once.**
6. Open the site, sign in with a staff number + code, and share the link.

After the trial starts, the live site's data is the real data — don't re-run step 5 (it asks before
replacing anything).

**Updating the live site later** (new code with a database change, and/or new PINs) — run this first,
then `git push`:
```powershell
powershell -ExecutionPolicy Bypass -File scripts\update-cloud.ps1 9000000001=121212 9000000003=363636 9000000006=454545
```
It asks for the Neon *direct* string, applies database changes (keeps all data) and sets the PINs listed
(`mobile=PIN`; leave them out to only update the database).

Notes: the site is hidden from Google until `ALLOW_INDEXING=1` is set. Vercel's free Hobby plan is
for non-commercial use; use Pro if the site is used for real business.

## Who does what

- **Sellers** see their own showroom's stock (and the other showroom's, as a separate tab, to ask for a
  transfer), make quotations and bills, follow ongoing orders, send/receive delivery challans, send the
  daily report and mark attendance. They can add products (for review) but can't change stock.
- **Pieces not in the showroom:** a quotation can include them, but the invoice waits. Made-to-order
  pieces: the seller taps **Ask production**; production answers *Yes, N days* or *No, reason* under
  **Can we make it?** on their page. Bought-in pieces must be transferred in first. On a quotation they can **📞 Call** the customer or open **WhatsApp** with the
  enquiry message ready (each product link shows its photo).
- **Catalog admin** adds products, edits them, changes stock and prices (Stock sheet → Bulk edit) and
  runs Bulk import — the same pages the master admin uses (`/admin/stock`, `/admin/products`, `/admin/import`).

## Adding products (seller, catalog admin)

Sellers go to **Add product** (`/seller/products/new`); the catalog admin to `/catalog/products/new`.
A product has one name, category, type (e.g. 3-seater, King), size, material, MRP and selling price,
and one or more **colours**. Each colour has its own quantity (at the adder's showroom) and needs
**4 photos — front, right side, left side and isometric** — plus up to 4 optional extras (close-up,
room view, back, other). It is saved as *Pending review*.

The catalog admin opens it, downloads the photos, edits them and uploads **2 to 10 catalog photos per
colour**; a **white background** front and a **room view** are required before **Approve & publish**.
The website only shows catalog photos.

Photos are uploaded one by one to `/api/uploads`, checked (JPG/PNG/WebP, at least 600 px, max 15 MB),
auto-rotated, resized to 1600 px and saved as WebP in `./uploads` (git-ignored), served from
`/media/...`. Back this folder up with the database.

## Bulk import (master admin, catalog admin)

**Bulk import** (Stock sheet → ⬆ Bulk import) loads many products from a Google Sheet:

1. Download the template (it has a stock column for each branch) and fill one row per colour or size.
   Rows with the same category + product name become one product. If those rows have different **Size**s,
   each size becomes its own option with its own price and stock (the website shows "from <lowest price>").
2. Put the photo file names in the **Image** column, separated by `;` for more than one
   (at least 600 px; the first photo is the main one).
3. In Google Sheets: File → Download → CSV. Select the CSV and all the photos, check the preview, click Import.

Imported products are published straight away (the 4-angle photo rule applies only to seller uploads).
Products that already exist (same category + name) are skipped, so re-importing a sheet is safe.

## Project layout

```
prisma/schema.prisma     database schema (users, branches, catalog, stock, quotations,
                         bookings, production, resources, deliveries, notifications)
prisma/seed.ts           dummy data
src/proxy.ts             redirects signed-out users / wrong roles (optimistic check)
src/lib/auth.ts          session cookie + requireRole() used by every protected page
src/lib/otp.ts           OTP issue/verify
src/app/page.tsx         public website (offers, categories, products)
src/app/login/           OTP login
src/app/admin|seller|catalog|production|account/   role dashboards
```

## Scripts

| Script               | What it does                          |
| -------------------- | ------------------------------------- |
| `npm run dev`        | Dev server                            |
| `npm run build`      | Production build                      |
| `npm run typecheck`  | TypeScript check                      |
| `npm run lint`       | ESLint                                |
| `npm run db:up`      | Start the Postgres container          |
| `npm run db:migrate` | Apply / create migrations             |
| `npm run db:seed`    | Reload dummy data                     |
| `npm run db:reset`   | Drop, re-migrate and re-seed          |
| `npm run db:studio`  | Browse the database in Prisma Studio  |
