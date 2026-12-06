# 1000HILLS E-Commerce Platform — Deployment & Operations Guide

> **SHOP SMART • LIVE BETTER** — Multi-category online marketplace built for Rwanda (`RWF` primary currency with `USD` display switcher, English & Kinyarwanda localization, MTN Mobile Money, Airtel Money, and Visa/Mastercard checkout).

---

## 1. System Architecture Overview

- **Frontend**: React 19 + TypeScript + Tailwind CSS + Recharts + Lucide icons, bundled with Vite.
- **Backend API**: Node.js + Express (`server.ts`) serving both `/api/*` endpoints and the compiled SPA (`dist/`) in production.
- **Database**: PostgreSQL via Drizzle ORM (`src/db/schema.ts`, `src/db/queries.ts`) running on Cloud SQL PostgreSQL or Supabase Postgres.
- **Authentication**:
  - Customer registration & login with `scrypt` password hashing, timing-safe comparison, HMAC-SHA256 bearer sessions (held strictly in JS memory, never `localStorage`/`sessionStorage`), email verification (`verification_tokens`), and forgot/reset password (`password_reset_tokens`).
  - Firebase Google Sign-In (`firebase-admin` server verification).
  - Protected Administrator Console (`/api/auth/admin-claim`, `/api/auth/admin-passcode`, `ADMIN_EMAILS`).
- **Payments**: Official **Flutterwave v3** integration (`src/lib/payments.ts`) supporting Rwanda MTN Mobile Money, Airtel Money, and Visa/Mastercard with server-side transaction verification and `verif-hash` webhook validation.

---

## 2. Database Schema & Migrations

1. Provision a PostgreSQL instance (Cloud SQL or Supabase Postgres).
2. Configure `DATABASE_URL` in your server environment.
3. Push the Drizzle schema:
   ```bash
   npx drizzle-kit push
   ```
4. Apply the SQL RLS and performance indexes migration if deploying onto Supabase Postgres:
   ```bash
   psql "$DATABASE_URL" -f supabase/migrations/001_supabase_rls.sql
   ```
5. Initial catalog data (10 Rwanda marketplace categories, 15 products, coupons `KIGALI10` & `HILLS20K`, customer reviews, and default delivery settings) is seeded automatically on server boot when the database tables are empty.

---

## 3. Environment Variables Reference

Copy `.env.example` to `.env` (or configure secrets in Cloud Run / hosting provider):

| Variable | Required | Description |
| :--- | :--- | :--- |
| `DATABASE_URL` | Yes (or Cloud SQL env) | PostgreSQL connection string (`postgresql://user:pass@host:5432/db`). |
| `APP_URL` / `APP_BASE_URL` | Yes (prod) | Public HTTPS origin of your storefront (used for Flutterwave `redirect_url` and password reset links). |
| `FLUTTERWAVE_SECRET_KEY` | Yes (payments) | Flutterwave Secret Key (`FLWSECK_TEST-...` for sandbox, `FLWSECK-...` for live). |
| `FLUTTERWAVE_PUBLIC_KEY` | Yes (payments) | Flutterwave Public Key. |
| `FLUTTERWAVE_SECRET_HASH` | Yes (webhooks) | Secret hash configured in Flutterwave Dashboard → Webhooks (`verif-hash` header verification). |
| `RESEND_API_KEY` | Optional | Resend API key for sending real verification, password reset, and order status emails. Without it, emails are logged in the `notifications` table and admin console. |
| `EMAIL_FROM` | Optional | Verified sender address, e.g. `orders@1000hills.rw`. |
| `ADMIN_EMAILS` | Optional | Comma-separated allowlist of administrator emails permitted to access `#admin`. |
| `ADMIN_PASSCODE` | Optional | Server administrator passcode override. If omitted, the first visitor claims it once on `#admin`. |
| `SUPABASE_URL` | Optional | Supabase project URL for persistent image storage uploads. |
| `SUPABASE_SERVICE_ROLE_KEY` | Optional | Supabase Service Role key for uploading product images to Storage. |
| `SUPABASE_STORAGE_BUCKET` | Optional | Storage bucket name (defaults to `products`). |

---

## 4. Flutterwave Rwanda Payment Integration Setup

1. Create a **Flutterwave** merchant account enabled for **Rwanda (`RWF`)**.
2. In **Settings → API Keys**, copy your **Public Key** and **Secret Key** into `FLUTTERWAVE_PUBLIC_KEY` and `FLUTTERWAVE_SECRET_KEY`.
3. In **Settings → Webhooks**:
   - **Webhook URL**: `https://<your-domain>/api/payments/webhook`
   - **Secret Hash**: Generate a strong random string and save it in both Flutterwave and `FLUTTERWAVE_SECRET_HASH`.
4. **Supported Channels**:
   - **MTN Mobile Money (`mtn_momo`)**
   - **Airtel Money (`airtel_money`)**
   - **Visa & Mastercard (`card`)**
5. **Security Rules Enforced**:
   - Card numbers and CVVs are **never** collected or stored on 1000HILLS servers.
   - Order payment status only flips to `successful` after server-side `GET /v3/transactions/:id/verify` (or `verify_by_reference`) confirms `status === 'successful'`, `currency === 'RWF'`, and `amount >= expectedAmountRwf`.
   - Product stock is decremented transactionally (`SELECT ... FOR UPDATE` / atomic decrement) only upon verified payment confirmation.

---

## 5. Transactional Email Setup (Resend)

1. Verify your sending domain (e.g. `1000hills.rw`) in **Resend**.
2. Set `RESEND_API_KEY` and `EMAIL_FROM=orders@1000hills.rw`.
3. Emails triggered automatically:
   - Account email verification codes
   - Password reset codes
   - Order confirmation receipts
   - Payment verification confirmations
   - Order delivery status updates from the Admin Console
4. All dispatched or fallback-logged emails can be audited in **Admin Console → Settings & Logs**.

---

## 6. Building & Deploying to Production

### Single-Service Full-Stack Deployment (Recommended — Cloud Run / Node VPS)
1. Install dependencies:
   ```bash
   npm install
   ```
2. Build the Vite frontend:
   ```bash
   npm run build
   ```
3. Start the production server (`NODE_ENV=production` on port `3000`):
   ```bash
   NODE_ENV=production npm start
   ```
   Express automatically serves `/api/*` routes alongside the compiled static bundle from `dist/`.

### Split Deployment (Frontend on Vercel / CDN + Backend on Cloud Run)
- **Backend**: Deploy `server.ts`, `src/db/`, `src/lib/`, `src/middleware/`, and `package.json` to Cloud Run / Railway / Render with `npm start` (`tsx server.ts`), setting `APP_BASE_URL` to your frontend domain.
- **Frontend**: Deploy `npm run build` (`dist/`) to Vercel/Netlify with API rewrites forwarding `/api/*` and `/uploads/*` to your backend Cloud Run URL.

---

## 7. Admin Console Operations

- Access the Admin Console at `#admin`.
- **Analytics**: View KPIs and switch between **Daily**, **Weekly**, and **Monthly** revenue bar charts.
- **Catalog & Categories**: Create, edit, and delete the 10+ marketplace categories; manage products, multi-image galleries, specifications, stock levels, and merchandising flags (`Featured`, `Trending`, `Best Seller`, `New Arrival`, `Special Offer`).
- **Orders & CSV Export**: Track orders across 8 workflow stages (`pending_payment`, `paid`, `processing`, `ready_for_delivery`, `shipped`, `delivered`, `cancelled`, `refunded`) and export reports via **Download Orders CSV**.
- **Rwanda Delivery Fees**: Update Kigali fee, Provincial fee, complimentary shipping threshold, slogan, and support contacts directly in **Settings & Logs**.

---

## 8. Troubleshooting

- **`Payment gateway requires Flutterwave configuration` at checkout**: Ensure `FLUTTERWAVE_SECRET_KEY`, `FLUTTERWAVE_PUBLIC_KEY`, and `FLUTTERWAVE_SECRET_HASH` are set in environment secrets and restart the server.
- **Invalid Rwanda Phone Number error**: Customer phone numbers must follow Rwanda mobile format (`+250 7xxxxxxxx`, `07xxxxxxxx`, or `2507xxxxxxxx`).
- **Webhook 401 signature failure**: Confirm the `verif-hash` configured in the Flutterwave dashboard matches `FLUTTERWAVE_SECRET_HASH` exactly.
- **Uploaded images disappear on stateless container restart**: Configure `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, and `SUPABASE_STORAGE_BUCKET` so uploads persist in Supabase Storage instead of ephemeral local disk.
