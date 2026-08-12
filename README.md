# B2B Stock Ordering & Inventory Management Platform

A full-stack B2B ordering platform built with Next.js (App Router), PostgreSQL,
and Prisma. Two roles — **Admin** and **B2B Customer** — with the core
differentiator being **customer-specific pricing**: every customer can see a
different price for the same product, resolved server-side and never exposed
to other customers.

---

## 1. Tech Stack

| Layer | Choice |
|---|---|
| Frontend | Next.js 14 (App Router), React 18, Tailwind CSS |
| Backend | Next.js Route Handlers (`app/api/**`) — RESTful JSON APIs |
| Database | PostgreSQL via Prisma ORM |
| Auth | Username/password auth (usernames assigned by admin, no self-registration), bcrypt password hashing, JWT session cookie (httpOnly) |
| Charts | Recharts |
| Icons | lucide-react |
| PDF invoices | PDFKit |
| CSV import/export | PapaParse |

---

## 2. Project Structure

```
prisma/schema.prisma        Full relational schema (18 models)
prisma/seed.ts               Demo data: 3 customers, 7 products, per-customer prices
lib/
  auth.ts                    Password hashing, JWT sign/verify (Node runtime), route guards
  auth-edge.ts                Edge-compatible JWT verify (used by middleware.ts)
  prisma.ts                   Prisma client singleton
  pricing.ts                  getCustomerPrice() — the single source of truth for pricing
  orders.ts                   placeOrderFromCart() / cancelOrder() — transactional business logic
  invoice-pdf.ts               PDFKit invoice renderer
  validators.ts                Zod schemas for every API input
  audit.ts                     Audit log + notification helpers
  client-api.ts                Client-side fetch wrapper used by pages
middleware.ts                 Edge route protection for /admin/* and /customer/*
app/api/**                    All REST endpoints (see section 4)
app/(admin)/**                Admin console pages
app/(customer)/**             Customer portal pages
components/**                 Shared UI (sidebars, tables, cards, modals, status badges)
```

---

## 3. Getting Started (local development)

### Prerequisites
- Node.js 20+
- PostgreSQL 14+ (or use the provided `docker-compose.yml` for just the DB)

### Steps

```bash
# 1. Install dependencies
npm install

# 2. Configure environment
cp .env.example .env
# edit .env — set DATABASE_URL and a long random JWT_SECRET

# 3. Create the database schema
npx prisma migrate dev --name init

# 4. Seed demo data (3 customers, 7 products, differentiated pricing)
npm run seed

# 5. Run the dev server
npm run dev
```

Visit `http://localhost:3000`. Demo accounts (created by the seed script):

| Role | Username | Password | Notes |
|---|---|---|---|
| Admin | admin | Admin@1234 | Full access |
| Customer | abc-tech | Customer@1234 | ACTIVE — can log in and order |
| Customer | xyz-computers | Customer@1234 | ACTIVE |
| Customer | global-it | Customer@1234 | PENDING — demonstrates the approval gate |

**There is no self-registration.** Admins create every customer account
(Admin → Customers → Add Customer), choosing the username and an initial
password themselves, then share those credentials with the customer
out-of-band. Admins can also reset a customer's password at any time from
the customer's detail page — there's no email-based "forgot password" flow
since login doesn't use email.

The seed data gives the **Dell PowerEdge Server** (default price ₹50,000)
three different customer prices — ₹46,000 (ABC), ₹47,500 (XYZ), ₹45,500
(Global) — so you can log in as different customers and see the
customer-specific pricing feature immediately.

---

## 4. Deployment (VPS / Docker)

```bash
docker compose up -d --build
```

This starts Postgres and the app together, runs `prisma migrate deploy`
automatically on container start, and serves the app on port 3000. Put this
behind Nginx/Caddy with TLS for production, and set a strong `JWT_SECRET`.

To deploy without Docker on a bare VPS: install Node 20 + Postgres, set
`.env`, run `npx prisma migrate deploy`, `npm run build`, `npm run start`
(ideally under `pm2` or `systemd`), and reverse-proxy it.

---

## 5. Core Business Logic — Where To Look

- **Customer-specific pricing resolution**: `lib/pricing.ts` (`getCustomerPrice`,
  `getCustomerPriceMap`). Every product-facing API route calls through this —
  never queries `CustomerPrice` directly — so cost price and other customers'
  prices can never leak into customer-facing responses.
- **Order placement (atomic)**: `lib/orders.ts` (`placeOrderFromCart`). Runs in
  a single Prisma `$transaction`: validates MOQ and stock, snapshots the
  price-at-purchase into `OrderItem`, decrements stock, logs an
  `InventoryMovement`, generates the order number (`ORD-2026-000001` format),
  clears the cart, updates the customer's outstanding balance, and notifies
  all admins.
- **Order cancellation / stock restore**: `lib/orders.ts` (`cancelOrder`).
- **IDOR protection**: `lib/auth.ts` (`assertOwnsResource`). Every order,
  invoice, and customer-profile route calls this before returning data, so a
  customer can never view another customer's order by editing the ID in the
  URL — even though admins bypass it intentionally.
- **Account status gating**: `requireActiveCustomer` in `lib/auth.ts` blocks
  cart/checkout actions for `PENDING`, `SUSPENDED`, or `BLOCKED` accounts.

---

## 6. Security Notes

- Passwords hashed with bcrypt (cost factor 12).
- Sessions are httpOnly, sameSite=lax JWT cookies — not accessible to JS, not
  sent cross-site.
- `middleware.ts` blocks `/admin/*` and `/customer/*` at the edge before any
  page renders; every API route re-checks role + ownership independently
  (defense in depth — the middleware alone is not the security boundary).
- All mutating endpoints validate input with Zod (`lib/validators.ts`) before
  touching the database.
- Stock/order mutations use Prisma transactions to prevent race conditions
  (e.g. two customers buying the last unit simultaneously).

---

## 7. Known Gaps / Suggested Next Steps

This is a complete, working architecture, but a few things are intentionally
left as extension points rather than fully built out, given the size of the
original spec:

- **Payments**: the `Payment` model and outstanding-balance tracking exist,
  but there's no payment gateway integration or a UI to record a manual
  payment against an order — outstanding amounts currently only move via
  order placement/cancellation.
- **Settings page**: `/admin/settings` is a placeholder UI; wire it to the
  `Setting` table via a small `PATCH /api/settings` route if you want it to
  persist.
- **Rate limiting / CSRF**: sameSite cookies mitigate CSRF for this app's
  shape, but add an edge rate-limiter (e.g. Upstash) before internet-facing
  production use.
- **Image uploads**: products take an `imageUrl` (link) rather than a file
  upload — add S3/Cloudinary if you need direct uploads.
- **Audit log viewer**: writes happen (`lib/audit.ts`) but there's no admin
  UI to browse `AuditLog` yet.

Everything else in the original spec — customer-specific pricing (incl. bulk
CSV import/export), MOQ/stock enforcement, order status timeline, invoice
PDF generation, inventory movement history, sales/stock/customer reports,
notifications, and role-based access control — is implemented and wired
end-to-end.
