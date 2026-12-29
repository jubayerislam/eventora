
# Eventora 
Eventora Client is a polished Next.js application for the Eventora travel and event booking platform. It delivers a tailored experience for guests, event owners, and administrators with public discovery pages, role-based dashboards, booking flows, and profile management.

## Live URLs

- Live site: [https://cox-wave-client.vercel.app/]
- Backend API: [https://cox-wave-server.vercel.app/]

## Project Description

This frontend powers a role-based booking platform centered on Cox's Bazar experiences. Visitors can browse featured events, view event details, and proceed to booking. Signed-in users can manage bookings and accounts, while owners can create and update events from a dedicated dashboard. Administrators have access to operational views for events, bookings, owners, and reviews.

## Features

- Public home page with featured events, hero section, location highlights, partner section, live feed, and reviews
- Public event catalog with server-side pagination, sorting, filtering, and search
- Event details pages with gallery images, host information, pricing, and booking access
- Booking flow with prefilled event selection and guest count support
- Customer dashboard for bookings, account updates, and password changes
- Owner dashboard for event management, event details, create, edit, and account settings
- Admin dashboard for managing events, bookings, owners, reviews, and profile settings
- Authentication pages for login, registration, forgot password, and reset password
- Form handling with TanStack Form and validation with Zod
- Data fetching and automatic cache invalidation with TanStack Query
- Responsive UI built with Tailwind CSS, Radix UI primitives, and Lucide icons

## Key Routes

- Public pages: home, events, event details, contact, FAQ, login, register, forgot password, reset password, payment success, payment failed
- Customer dashboard: overview, account, booking list, booking details, change password, account update
- Owner dashboard: overview, event list, event details, create event, edit event, booking list, booking details, account, change password
- Admin dashboard: overview, event list, event details, booking list, booking details, review list, owner management, create owner, account, change password

## Technologies Used

- Next.js 16.5
- React 19
- TypeScript
- Tailwind CSS
- TanStack Query
- TanStack Form
- Zod
- Axios
- Sonner
- Lucide React
- Radix UI

## Setup Instructions

### Prerequisites

- Node.js 20.9 or later
- pnpm 10 or later

### 1. Install dependencies

```bash
pnpm install
```

### 2. Configure environment variables

Copy the example file and fill in real values:

```bash
cp .env.example .env.local
```

| Variable | Where it's used | Notes |
|---|---|---|
| `NEXT_PUBLIC_API_BASE_URL` | server + browser | API base URL **including** `/api/v1`, e.g. `http://localhost:5000/api/v1` |
| `JWT_ACCESS_SECRET` | server only | **Must be identical to the server's `ACCESS_TOKEN_SECRET`.** Used to verify the access-token cookie in `proxy.ts` and for the logged-in user shown in the UI. If it is wrong, every login bounces back to `/login`. |

The app fails fast at startup (`src/instrumentation.ts`) when a required variable is missing, and `proxy.ts` returns a clear 500 error instead of a redirect loop. Never prefix secrets with `NEXT_PUBLIC_`.

If you deploy to Vercel, add the same variables in Project Settings → Environment Variables.

#### How authentication works

- The API sets `accessToken`, `refreshToken` and `better-auth.session_token` cookies; the login server action copies them to httpOnly cookies on the Next.js domain. No token is ever stored in `localStorage` or returned to the browser.
- `proxy.ts` protects dashboard and booking routes and transparently refreshes an expired access token using the refresh token.
- Client components read the logged-in user with `useCurrentUser()` (`src/hooks/useCurrentUser.ts`) and log out with `useLogout()` (`src/hooks/useLogout.ts`).

### 3. Run the development server

```bash
pnpm dev
```

### 4. Build for production

```bash
pnpm build
pnpm start
```

## Available Scripts

- `pnpm dev` - start the development server
- `pnpm build` - create a production build
- `pnpm start` - start the production server
- `pnpm lint` - run ESLint (flat config, `eslint-config-next`)
- `pnpm typecheck` - run the TypeScript compiler without emitting

## Deployment Notes

- This project is ready for Vercel deployment.
- Set `NEXT_PUBLIC_API_BASE_URL`, `JWT_ACCESS_SECRET` in both local and production environments.
- The app uses App Router layouts with route groups for shared, customer, owner, and admin experiences.

