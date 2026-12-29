# Eventora Server

Eventora Server is the backend API for the Eventora event platform. It provides secure authentication, role-based authorization, event and booking management, payment flow, review moderation, and profile operations for Admin, Owner, and Customer roles.

## Table of Contents

- [Project Description](#project-description)
- [Live URLs](#live-urls)
- [Features](#features)
- [Technologies Used](#technologies-used)
- [Architecture Overview](#architecture-overview)
- [Setup Instructions](#setup-instructions)
- [Environment Variables](#environment-variables)
- [API Overview](#api-overview)
- [Scripts](#scripts)
- [Troubleshooting](#troubleshooting)

## Project Description

This project is built with a modular, scalable architecture using TypeScript + Express and Prisma with PostgreSQL. It includes:

- Better Auth based authentication and session flow
- OTP-based email verification and password reset
- Event lifecycle management (create, update, approve, activate, soft delete)
- Booking flow with payment integration hooks
- Review creation and moderation
- Centralized error handling and request validation

## Live URLs

- Backend (Production): https://cox-wave-server.vercel.app
- Frontend (Production): https://cox-wave-client.vercel.app
- Local API Base URL: http://localhost:5000/api/v1

## Features

- Role-based access control for Admin, Owner, and Customer
- Email OTP verification and password reset OTP
- Owner profile with media upload (profile image and trade license)
- Event management with approval and active status controls
- Seat-aware booking workflow and payment processing integration
- Review moderation with approval status
- Stripe webhook support for payment status updates
- Cloudinary integration for media storage
- Zod-based payload validation
- Structured global error response handling

## Technologies Used

- Node.js
- TypeScript
- Express.js
- Prisma ORM
- PostgreSQL
- Better Auth
- Stripe
- Cloudinary
- Multer
- Zod
- JWT
- Nodemailer
- ESLint
- PNPM

## Architecture Overview

- `src/app/module`: domain modules (`auth`, `user`, `owner`, `event`, `booking`, `review`, `customer`, `admin`, `payment`)
- `src/app/middleware`: auth guard, validation, global error handling, not-found handling
- `src/app/config`: environment, cloudinary, multer, stripe configuration
- `src/routes`: root router registration (`/api/v1`)
- `prisma/schema`: split Prisma schema files
- `prisma/migrations`: database migration history

## Setup Instructions

### 1. Clone the repository

```bash
git clone <your-repository-url>
cd eventora-server
```

### 2. Install dependencies

```bash
pnpm install
```

### 3. Create environment file

Copy `.env.example` to `.env` and update all values.

```bash
cp .env.example .env
```

### 4. Generate Prisma client

```bash
pnpm generate
```

### 5. Run migrations

```bash
pnpm migrate
```

### 6. Seed admin user (optional)

```bash
pnpm seed:admin
```

### 6b. Demo data (optional, local only)

```bash
pnpm seed:demo                 # 6 businesses, 12 customers, 14 events with slots, ~45 bookings, ~24 reviews
pnpm seed:demo --dry-run       # build everything inside a transaction and roll it back
pnpm seed:demo --top-up-slots  # demo data already present: add the next 30 days of slots
pnpm seed:demo --tickets       # demo data already present: QR e-tickets, past check-ins and a live slot for today
```

Demo logins: owners `tanvir@inanisurfclub.com` … / `Owner@12345`, customers `ayesha.siddiqua@gmail.com` … / `Customer@123`.
The script is idempotent (no-op when the demo owners exist) and refuses to run with `NODE_ENV=production` unless `--force`.

### 7. Start development server

```bash
pnpm dev
```

Server URL:

- http://localhost:5000

### 8. Build and run production mode

```bash
pnpm build
pnpm start
```

## Environment Variables

Use `.env.example` as the source of truth. The main variables are:

| Category | Variables |
| --- | --- |
| App | `NODE_ENV`, `PORT`, `FRONTEND_URL` |
| Database | `DATABASE_URL` |
| Better Auth | `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` |
| JWT | `ACCESS_TOKEN_SECRET`, `REFRESH_TOKEN_SECRET`, `ACCESS_TOKEN_EXPIRES_IN`, `REFRESH_TOKEN_EXPIRES_IN` |
| SMTP | `EMAIL_SENDER_SMTP_USER`, `EMAIL_SENDER_SMTP_PASS`, `EMAIL_SENDER_SMTP_HOST`, `EMAIL_SENDER_SMTP_PORT`, `EMAIL_SENDER_SMTP_FROM` |
| Cloudinary | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` |
| Admin seed | `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` |
| Stripe | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` |
| Optional | `CRON_SECRET`, `UNPAID_BOOKING_TTL_MINUTES`, `PAY_LATER_HOLD_HOURS`, `TICKET_SECRET` (QR e-ticket HMAC key; derived from `BETTER_AUTH_SECRET` when empty) |

## API Overview

Base path: `/api/v1`

| Module | Route Prefix | Description |
| --- | --- | --- |
| Auth | `/auth` | Register, login, token refresh, verify email, reset password |
| User | `/user` | Owner creation and user-related operations |
| Owner | `/owner` | Owner profile, approval, and owner management |
| Event | `/event` | Event CRUD, status and active-state controls |
| Slots | `/event/:id/slots`, `/slots/:id` | Event dates & time slots (single, bulk, recurring), seat counts per slot |
| Booking | `/booking` | Booking creation (`{ slot_id, seats }`), status updates, payment initiation |
| Check-in | `/check-in`, `/booking/:id/ticket` | QR e-tickets and check-in (see below) |
| Review | `/review` | Review create/read/update/delete and approval flow |
| Customer | `/customer` | Customer profile management |
| Admin | `/admin` | Admin profile and admin actions |

## Scripts

- `pnpm dev`: start development server (watch mode)
- `pnpm build`: generate Prisma client, compile TypeScript, and fix output imports
- `pnpm start`: run compiled server
- `pnpm lint`: run ESLint
- `pnpm generate`: generate Prisma client only
- `pnpm migrate`: run Prisma migration in development
- `pnpm studio`: open Prisma Studio
- `pnpm seed:admin`: seed initial admin user
- `pnpm seed:demo`: insert professional demo data (local / presentation; see above)
- `pnpm test`: run unit tests (vitest)
- `pnpm webhook:stripe`: forward Stripe webhooks to local `/webhook`

## Event slots (dates & times)

Every booking is for a **slot** (`EventSlot`: `start_at`, `end_at`, `capacity`, `remaining_seats`, `status OPEN|CANCELLED`).
Seats are counted per slot with a guarded atomic update (`remaining_seats >= seats AND status = OPEN AND start_at > now`),
so concurrent bookings can never overbook. `Event.capacity` is the default capacity for new slots; `Event.remaining_seats`
is legacy (API responses return the live total over future open slots plus `upcoming_slots`, `next_slot_at`).
Owners enter times in Cox's Bazar time (Asia/Dhaka, UTC+6); the API stores UTC.

| Method | Path | Who | Body / query |
| --- | --- | --- | --- |
| GET | `/event/:id/slots?from&to` | public (open future slots) · owner/admin (all) | `from`/`to`: `YYYY-MM-DD` or ISO |
| POST | `/event/:id/slots` | owner of event / admin | `{ date, start_time, end_time? \| duration_minutes?, capacity? }`, an array of these, or `{ start_at, end_at, capacity? }` |
| POST | `/event/:id/slots/recurring` | owner of event / admin | `{ start_date, end_date, days_of_week: [0-6], times: ["06:00"], duration_minutes, capacity? }` (max 200) |
| GET | `/slots/:id` | public | slot + event summary, `bookable` |
| PATCH | `/slots/:id` | owner of event / admin | time and/or `capacity` (never below booked seats; time only when no active bookings) |
| DELETE | `/slots/:id` | owner of event / admin | deletes an unused slot, otherwise cancels it and its bookings (seats released, paid bookings refunded) |

The hourly cron (`GET /booking/cron/release-expired`, `Authorization: Bearer $CRON_SECRET`) releases expired unpaid holds
and marks CONFIRMED bookings whose slot has ended as COMPLETED.

## QR e-tickets & check-in (A3)

A CONFIRMED booking that is paid (or free) has a QR e-ticket. The QR code holds only a signed token
`CW` + random 12-char ticket code + 12-char HMAC-SHA256 signature (Crockford base32, printed as `CW-XXXX-XXXX-…`);
no booking id or personal data. The ticket code is issued the first time the customer opens the ticket and is never
returned by other booking endpoints. Check-in verifies the signature before any database lookup, then the event owner,
the booking status and the slot window (opens 3 hours before the start, closes at the end). Check-in is atomic:
a second scan answers `409 Already checked in at … by …`.

| Method | Path | Who | Body / query |
| --- | --- | --- | --- |
| GET | `/booking/:id/ticket` | customer (own booking) | → `{ token, display_code, event, slot, seats, checked_in_at, … }`; 400 while unpaid / cancelled |
| POST | `/check-in/scan` | owner (own events) / admin | `{ token }` (scanned or typed; case, spaces and dashes ignored). Rate limited per user |
| GET | `/check-in/slots?date=YYYY-MM-DD` | owner / admin | slots of the day (Asia/Dhaka, default today) with guest and check-in counts |
| GET | `/check-in/slots/:slotId/bookings` | owner of event / admin | guest list with `can_check_in`, `can_mark_no_show` |
| PATCH | `/check-in/bookings/:id` | owner of event / admin | `{ action: "CHECK_IN" \| "NO_SHOW" \| "UNDO" }` (no-show only after the slot started) |

Smoke test: `scripts/smoke/tickets.sh` against an instance on port 5002.

## Troubleshooting

- Stripe CLI DNS/auth issue:
	- If you see `lookup api.stripe.com: no such host`, check internet, DNS, VPN/proxy, and Stripe CLI login status.
- OTP email not sending:
	- Verify SMTP host, port, sender, app password, and provider security settings.
- Prisma field/type mismatch:
	- Run `pnpm generate` after schema updates.
- Build/start module resolution issue:
	- Run `pnpm build` again to refresh generated dist imports.
