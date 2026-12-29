# Eventora — অডিট রিপোর্ট (বাংলা)

> **তারিখ:** ২৩ ডিসেম্বর ২০২৬
> **ধরন:** সব ফিক্সের পরে সাইট লোকালি চালিয়ে লাইভ টেস্ট ও অডিট
> নিচে আগের ইংরেজি রিপোর্টটি ("Full Project Audit Report") যেমন ছিল তেমনই রাখা আছে।

---

## ১. সারসংক্ষেপ

পুরো সাইট (ফ্রন্টএন্ড + ব্যাকএন্ড + ডাটাবেস) লোকালি চালিয়ে আসল রিকোয়েস্ট পাঠিয়ে টেস্ট করা হয়েছে।

| বিষয় | ফলাফল |
|---|---|
| ডাটাবেস মাইগ্রেশন (১০টি) | ✅ সব সফলভাবে চলেছে, স্কিমার সাথে কোনো অমিল নেই |
| সিকিউরিটি টেস্ট (১৩টি) | ✅ ১৩টিই পাস |
| বুকিং ও পেমেন্ট লজিক টেস্ট (৯টি) | ✅ ৯টিই পাস |
| ফ্রন্টএন্ড পেজ (১৬টি রুট) | ✅ সব ঠিকমতো লোড হয় |
| রোল অনুযায়ী ড্যাশবোর্ড অ্যাক্সেস | ✅ ঠিক আছে |
| একসাথে ১০টি বুকিং (race test) | ✅ ওভারবুকিং হয়নি (সতর্কতা: নিচে দেখুন) |
| নতুন পাওয়া সমস্যা | ⚠️ ৩টি ছোট সমস্যা (অংশ ৬) |

**মোট মূল্যায়ন:** আগের অডিটের **ক্রিটিক্যাল ও হাই** সমস্যাগুলো লাইভ টেস্টে আর পাওয়া যায়নি। সাইট এখন অনেক নিরাপদ ও স্থিতিশীল। তবে প্রোডাকশনে দেওয়ার আগে আসল ক্রেডেনশিয়াল (Stripe, ইমেইল, Cloudinary, Google) দিয়ে একবার পুরো ফ্লো টেস্ট করতে হবে।

---

## ২. কীভাবে চালানো হয়েছে

| অংশ | কীভাবে |
|---|---|
| ডাটাবেস | `prisma dev` দিয়ে লোকাল Postgres (পোর্ট 51214) |
| ব্যাকএন্ড | Node 25 দিয়ে `http://localhost:5001` |
| ফ্রন্টএন্ড | প্রোডাকশন বিল্ড (`next build` + `next start`) দিয়ে `http://localhost:3000` |
| টেস্ট ডাটা | ১ জন অ্যাডমিন, ১ জন কাস্টমার, ১ জন ওনার, ৪টি ইভেন্ট (ফ্রি, পেইড, পেন্ডিং, race test) |

> D: ড্রাইভে জায়গা প্রায় নেই (~১১০ MB), তাই ফ্রন্টএন্ডের বিল্ড C: ড্রাইভে একটা কপিতে করা হয়েছে। আসল প্রজেক্ট ফোল্ডারে কোনো পরিবর্তন করা হয়নি।
>
> Stripe, SMTP, Cloudinary ও Google-এর আসল key ছিল না, তাই এসব জায়গায় ডামি ভ্যালু দেওয়া হয়েছিল।

### লোকাল টেস্ট অ্যাকাউন্ট (শুধু লোকাল ডাটাবেসে)
| রোল | ইমেইল | পাসওয়ার্ড |
|---|---|---|
| অ্যাডমিন | admin@example.com | LocalTest@2026 |
| কাস্টমার | cust1@example.com | Customer@123 |
| ওনার | owner1@example.com | Owner@12345 |

---

## ৩. সিকিউরিটি টেস্ট

| # | টেস্ট | প্রত্যাশা | ফলাফল |
|---|---|---|---|
| ১ | ভুল পাসওয়ার্ড দিয়ে লগইন | 401 | ✅ 401 "Invalid email or password" |
| ২ | ইমেইল ভেরিফাই না করে লগইন | আটকাবে | ✅ 403 "Email not verified" |
| ৩ | `/api/auth/update-user` দিয়ে নিজেকে ADMIN বানানো (আগে ক্রিটিক্যাল ছিল) | আটকাবে | ✅ 404, রুটটাই বন্ধ |
| ৪ | Better Auth sign-up-এ `role: ADMIN` পাঠানো | আটকাবে | ✅ 404 |
| ৫ | লগইন ছাড়া `create-owner` (আগে ক্রিটিক্যাল ছিল) | 401 | ✅ 401 |
| ৬ | কাস্টমার দিয়ে অ্যাডমিন রুট (`/owner`) | 403 | ✅ 403 |
| ৭ | ওনার নিজের ইভেন্ট নিজে APPROVE করা | আটকাবে | ✅ 403 |
| ৮ | পাবলিক API-তে ওনারের ব্যাংক অ্যাকাউন্ট, ট্রেড লাইসেন্স বা ফোন | থাকবে না | ✅ নেই |
| ৯ | পেন্ডিং (অনুমোদনহীন) ইভেন্ট পাবলিকভাবে দেখা | 404 | ✅ API 404 দেয় |
| ১০ | `sortBy=password&limit=999999&page=-3` | ক্র্যাশ করবে না | ✅ 200, limit ১০০-তে সীমিত |
| ১১ | লগআউটের পর পুরোনো কুকি দিয়ে API | 401 | ✅ 401 |
| ১২ | কুকি `httpOnly` ও রেসপন্স বডিতে টোকেন | বডিতে টোকেন থাকবে না | ✅ শুধু কুকিতে |
| ১৩ | রিফ্রেশ টোকেন | নতুন সেশন | ✅ 200 |

---

## ৪. বুকিং ও পেমেন্ট টেস্ট

| # | টেস্ট | ফলাফল |
|---|---|---|
| ১ | `seats: -50` দিয়ে বুকিং (আগে সিট বেড়ে যেত) | ✅ 400 "Seats must be at least 1" |
| ২ | ২ সিটের ইভেন্টে ৩ সিট বুকিং | ✅ 409 "Not enough seats" |
| ৩ | ফ্রি ইভেন্টে ২ সিট বুকিং | ✅ 201, সরাসরি `CONFIRMED` + `PAID`, Stripe লাগেনি |
| ৪ | এরপর বাকি সিট | ✅ ০ (সঠিক) |
| ৫ | সিট শেষ হওয়ার পর বুকিং | ✅ 409 |
| ৬ | পেইড ইভেন্ট, Stripe ফেল করলে | ✅ 502, বুকিং `CANCELLED`, সিট ফেরত (৫ = ৫) |
| ৭ | বুকিং ছাড়া রিভিউ দেওয়া | ✅ 403 "confirmed booking লাগবে" |
| ৮ | বুকিং থাকলে রিভিউ | ✅ 201, `PENDING` (অ্যাডমিন অনুমোদন লাগবে) |
| ৯ | ১ সিটের ইভেন্টে একসাথে ১০টি রিকোয়েস্ট | ✅ শুধু ১টি বুকিং হয়েছে, সিট ০, ওভারবুকিং হয়নি |

> ⚠️ **race test-এর সতর্কতা:** ১০টি রিকোয়েস্টের মধ্যে ১টি 404 আর ১টি 500 (`P2039: portal does not exist`) এসেছে। এরর লগ দেখে মনে হচ্ছে এটা লোকাল `prisma dev` ডাটাবেসের (PGlite) সীমাবদ্ধতা, কারণ এটা একসাথে অনেক কানেকশন ভালো সামলাতে পারে না। আসল Postgres-এ এটা হওয়ার কথা নয়, তবে **আসল ডাটাবেসে একবার race test করে নিশ্চিত হয়ে নিন।**

---

## ৫. ফ্রন্টএন্ড টেস্ট

| পেজ | স্ট্যাটাস | মন্তব্য |
|---|---|---|
| `/` হোম | ✅ 200 (০.০৭ সেকেন্ড) | সার্ভার HTML-এ পুরো কনটেন্ট আছে (আগে খালি আসত) |
| `/event` | ✅ 200 | ডাটাবেস থেকে আসল ইভেন্ট দেখায়, পেন্ডিং ইভেন্ট দেখায় না |
| `/event/[id]` | ✅ 200 | পেজের টাইটেল `Paid Surf Lesson · Eventora`, দাম ৳-এ, সিট শেষ হলে "Sold out" |
| `/about`, `/contact`, `/faq`, `/privacy-policy` | ✅ 200 | |
| `/login`, `/register`, `/forgot-password` | ✅ 200 | |
| `/payment/payment-success`, `/payment/payment-failed` | ✅ 200 | |
| `/booking` (লগইন ছাড়া) | ✅ 307 → `/login?redirect=/booking` | |
| `/admin-dashboard` (লগইন ছাড়া) | ✅ 307 → `/login` | |
| ভুল URL | ✅ 404 | |

**রোল অনুযায়ী ড্যাশবোর্ড:**
| ইউজার | গেলেন | ফলাফল |
|---|---|---|
| অ্যাডমিন | `/admin-dashboard/*` (event, owner, booking, review, account) | ✅ সব খোলে, নাম "System Administrator" দেখায় |
| অ্যাডমিন | `/customer-dashboard` | ✅ নিজের ড্যাশবোর্ডে ফেরত পাঠায় |
| কাস্টমার | `/customer-dashboard/booking` | ✅ "My Bookings" দেখায় |
| কাস্টমার | `/admin-dashboard` | ✅ আটকে দিয়ে নিজের ড্যাশবোর্ডে পাঠায় |

---

## ৬. নতুন পাওয়া সমস্যা (লাইভ টেস্টে)

| # | গুরুত্ব | সমস্যা | সমাধান |
|---|---|---|---|
| ১ | 🟡 মাঝারি | পেন্ডিং বা না-থাকা ইভেন্টের পেজ (`/event/<id>`) **404-এর বদলে 200 দেয়**, আর সার্ভার HTML-এ শুধু হেডার আর ফুটার থাকে। এতে SEO-তে ভুল সিগন্যাল যায়। | `event/[id]/page.tsx`-এ `getEventByIdResult(id)` দিয়ে চেক করে `statusCode === 404` হলে `notFound()` কল করুন |
| ২ | 🟢 কম | হেডারে লোগোর লেখা "Eventora" (ফাঁকা সহ), অথচ বাকি সব জায়গায় "Eventora" | হেডারের লোগোর টেক্সট বা alt ঠিক করুন |
| ৩ | 🟢 কম | ডেভেলপমেন্ট মোডে API এরর রেসপন্সে `stack` থাকে | প্রোডাকশনে এটা লুকানো থাকে, আগের টেস্টে দেখা গেছে। শুধু নিশ্চিত হোন যে ডিপ্লয়ে `NODE_ENV=production` আছে |

---

## ৭. যা টেস্ট করা যায়নি

- **আসল Stripe পেমেন্ট:** চেকআউট, webhook, রিফান্ড। ডামি key থাকায় Stripe 502 দিয়েছে। এতে শুধু এরর হ্যান্ডলিং আর সিট ফেরত যাচাই হয়েছে।
- **ইমেইল:** OTP, পাসওয়ার্ড রিসেট, কন্টাক্ট ফর্ম আর নিউজলেটারের মেইল যাওয়া। SMTP ডামি ছিল।
- **ছবি আপলোড** (Cloudinary), তাই ওনার তৈরি আর ইভেন্ট তৈরির ফর্ম পুরো টেস্ট হয়নি।
- **Google লগইন।**
- **ব্রাউজারে দেখে ভিজ্যুয়াল টেস্ট:** মোবাইল মেনু, ডিজাইন, অ্যানিমেশন। এখানে কোনো ব্রাউজার টুল ছিল না। লগইন ফর্ম সার্ভার অ্যাকশন হওয়ায় সেটাও curl দিয়ে টেস্ট করা যায়নি। তবে লগইন কুকি দিয়ে ড্যাশবোর্ড খোলা যাচাই করা হয়েছে।

---

## ৮. প্রোডাকশনের আগে যা করবেন

1. আসল ডাটাবেসের **ব্যাকআপ নিয়ে** `pnpm migrate:deploy` চালান।
2. দুই প্রজেক্টের `.env.example` দেখে আসল `.env` বানান। ক্লায়েন্টের `JWT_ACCESS_SECRET` আর সার্ভারের `ACCESS_TOKEN_SECRET` **একদম একই** হতে হবে।
3. Stripe টেস্ট মোডে বুকিং → পেমেন্ট → webhook → ক্যানসেল → রিফান্ড পুরোটা একবার চালিয়ে দেখুন।
4. আসল ডাটাবেসে race test (একসাথে অনেক বুকিং) আবার করুন।
5. অংশ ৬-এর ১ নম্বর সমস্যা (ইভেন্ট পেজের 404) ঠিক করুন।
6. সার্ভারের জন্য Node 22 বা তার বেশি লাগবে। D: ড্রাইভে জায়গা খালি করুন।

---
---

# Eventora — Full Project Audit Report (English, আগের রিপোর্ট)

**Audit date:** 2026-12-23
**Scope:** `backend` (Express + Prisma + Better Auth + Stripe) ও `frontend` (Next.js 16 + Tailwind + shadcn)

## ✅ Fix Status (2026-12-23)

Nicher report-er prae shob finding fix kora hoyeche. Fix-er age-er code `_backup_before_fixes/` folder-e ache.

| Check | Age | Ekhon |
|---|---|---|
| Server `tsc` | ❌ 55 error | ✅ 0 |
| Server ESLint | ✅ 0 | ✅ 0 |
| Server test | ❌ Kono test nai | ✅ 21/21 pass (vitest) |
| Server build | ❌ | ✅ (Node ≥20.19 lagbe) |
| Server `pnpm audit` | 113 (4 critical) | ✅ 0 |
| Client `tsc` | ✅ 0 | ✅ 0 |
| Client ESLint | ❌ script bhanga | ✅ 0 problem |
| Client build | ✅ | ✅ (Next 16.5.3) |
| Client `pnpm audit` | 109 (7 critical) | ✅ 0 |
| SSR HTML (SEO) | ❌ Faka | ✅ Pura content |
| Production smoke test | – | ✅ Shob public page 200, protected route-e `/login` redirect, 404 thik |

**Ja fix kora hoyni / baki ache:**
- **Database migration chalano hoyni.** 3 ta notun migration ache (`20261223120000_*`, `…120100_*`, `…120200_hardening`). Deploy-er age database-er backup niye `pnpm migrate:deploy` chalan. `PROCESSING` booking gulo `PENDING` hobe, ar negative seat 0 hobe.
- **DB, Stripe, SMTP, Google login end-to-end test kora hoyni**, karon credentials nai. Real `.env` diye login, booking ar payment flow test korun.
- **Event-e date/time field add kora hoyni.** Eta product decision.
- **`Auth.mp4` (2.7 MB) compress kora hoyni**, karon ffmpeg nai. Unsplash-er stock chhobi-o theke geche.
- Unpaid booking release cron Vercel Hobby plan-e din-e ekbar chole.
- **API contract bodleche.** Token ekhon shudhu cookie-te, response body-te nai. Client-o sheta onujayi update kora hoyeche. Production-e client ar server alada domain-e thakle cookie flow abar test korun.
- **Env variable notun ba bodleche:**
  - Client: `JWT_ACCESS_SECRET` (server-er `ACCESS_TOKEN_SECRET`-er shathe same hote hobe), `GROQ_API_KEY`, `NEXT_PUBLIC_SITE_URL`.
  - Server: `CRON_SECRET`.
  - Pura list dui project-er `.env.example`-e.
- **Node version:** server chalate Node 22+ lagbe.
- **D: drive full (~110 MB khali).** Local-e build ba run korar age jayga khali korun.

---

## Summary
| Area | Critical | High | Medium | Low |
|---|---|---|---|---|
| Server (security/logic) | 2 | 15 | 18 | ~10 |
| Client (logic/security) | 2 | 6 | 13 | ~12 |
| Design / UI / UX | – | 19 | ~30 | ~20 |
| Dependencies | 11 critical CVE | 85 high CVE | | |

**Shobcheye boro jhuki:** (1) je keu nijeke ADMIN banate pare, (2) login chhara OWNER account toiri kora jay, (3) `next@16.2.3`-e RCE advisory, (4) shob page-er SSR HTML faka (SEO zero), (5) overbooking ar double payment.
Pura priority list → [Section 5](#5-priority-action-list).

---

## 1. Test & Build Result (nije chaliye dekha)

| Check | Server | Client |
|---|---|---|
| `pnpm install --frozen-lockfile` | ✅ Pass | ✅ Pass |
| TypeScript (`tsc --noEmit`) | ❌ 55 error (prisma generate na hole) | ✅ 0 error |
| ESLint | ✅ 0 error | ⚠️ `next lint` Next 16-e nai, script kaj kore na |
| Production build | ❌ `prisma generate` fail (Node version) | ✅ Pass (env deoar por) |
| Automated tests | ❌ Kono test nai | ❌ Kono test nai |
| `pnpm audit --prod` | ❌ 113 vuln (4 critical, 35 high) | ❌ 109 vuln (7 critical, 50 high) |

### 1.1 Server build fail — Node version
- Local Node **v20.9.0**, kintu Prisma 7.4 lage `^20.19 || ^22.12 || >=24`.
- Fol: `prisma generate` → `ERR_REQUIRE_ESM`, `src/generated/prisma` toiri hoy na, tai shob `../../generated/prisma/*` import-e TS2307 error (55 ta).
- **Fix:** Node 22 LTS (ba ≥20.19) install korun. `package.json`-e add korun:
  ```json
  "engines": { "node": ">=22.12" }
  ```

### 1.2 Client build — env variable chhara fail
- `API_BASE_URL` / `NEXT_PUBLIC_API_BASE_URL` na thakle build `/event/[id]` page-e crash kore.
- Client-e **kono `.env.example` nai**. Lage: `NEXT_PUBLIC_API_BASE_URL`, `JWT_ACCESS_SECRET`, `GROQ_API_KEY`.
- **Fix:** `frontend/.env.example` banan.

### 1.3 Server `.env.example` incomplete / bhul
Code-e use hoy kintu `.env.example`-e nai: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL`, `PRODUCTION_APP_URL`, `PRODUCTION_SERVER_URL`, `EMAIL_USER`.
Aro shomossha:
- Real-looking admin email + weak password (`admin1234`) `.env.example`-e commit kora. Placeholder din.
- `CLOUDINARY_API_KEY=3243254353 //comment` — `.env`-e `//` comment kaj kore na, value-r part hoye jabe.
- Client `JWT_ACCESS_SECRET` ar server `ACCESS_TOKEN_SECRET` — naam alada, same secret dite hobe, document korun.

### 1.4 Dependency vulnerabilities (urgent update)
**Client — CRITICAL:** `next@16.2.3`-e multiple *Unauthenticated Remote Code Execution* advisory. → `pnpm up next@latest` **shobcheye age korun.**
**Server — critical/high:**
- `better-auth` — OAuth account takeover, refresh-token replay, magic-link misuse → latest-e update
- `multer` — multiple DoS → latest
- `nodemailer` — TLS validation, ReDoS → latest
- `zod`, `body-parser`, `path-to-regexp`, `proxy-addr` (express transitive) → `pnpm update`
- `hono` (Prisma dev dependency theke) — dev-only, kom jhuki

Command: `pnpm update --latest` tarpor `pnpm audit` abar chalan, ar app test korun.

### 1.5 package.json issues
- Server: `"eventora-server": "link:"` — nijer upor nije dependency, muche felun.
- Server: `"test"` script shudhu error dey; `"lint": "pnpm eslint ./src/**/*"` Windows-e glob expand hoy na → `eslint src` din.
- Server: `.DS_Store` file repo-te ache → delete + `.gitignore`-e add.
- Client: package name `"rpc-client"` → `"eventora-client"`.
- Client: `"lint": "next lint"` Next 16-e remove hoyeche → ESLint config + `"lint": "eslint ."`.
- Client: `@tanstack/react-devtools`, `@tanstack/react-form-devtools` `dependencies`-e → `devDependencies`-e nin.

---

## 2. Server Code Audit (Security / Logic)

> Path gulo `backend/src/app/` theke. Code pore check kora (better-auth-er behaviour installed library-r source-er shathe milano); live server-e exploit kore test kora hoyni.

### 2.1 🔴 CRITICAL

**C1. Je keu nijeke ADMIN banate pare** — `lib/auth.ts:44-75`
- Better Auth `additionalFields`-e `role`, `status`, `isDeleted`, `needPasswordChange`-e `input: false` deya nai. Tai `/api/auth/update-user` ba `/api/auth/sign-up/email`-e body-te `{"role":"ADMIN"}` pathale DB-te role bodle jay. `bearer()` plugin on, ar login response-e token ashe, tai kaj-ta shohoj.
- Blocked/deleted user-o `status:"ACTIVE"` pathiye nijeke unblock korte pare.
- **Fix:** oi 5 ta field-e `input: false` din. `user.service.ts`-e role `signUpEmail`-e na diye, sign-up-er por `prisma.user.update` kore set korun.

**C2. `POST /api/v1/user/create-owner`-e kono auth nai** — `module/user/user.route.ts:10-18`
- Je keu approved + email-verified OWNER account banate pare, ar Cloudinary-te file upload korte pare.
- **Fix:** `checkAuth(Role.ADMIN)` add korun.

### 2.2 🟠 HIGH
| # | File | Issue | Fix |
|---|---|---|---|
| H1 | `auth.service.ts:12-66`, `checkAuth.ts` | Register korlei JWT pawa jay, email verify na korei. Session cookie `"j:null"`, kintu `checkAuth` JWT-te fallback kore access dey. `emailVerified` kokhono check hoy na. | Verify-er age token deben na. `checkAuth`-e valid DB session **required** korun. |
| H2 | `checkAuth.ts:18-93` | Session delete/block/soft-delete korar por-o JWT expire na hoa porjonto (1 din) access thake | Protiti request-e DB theke user status check korun |
| H3 | `auth.service.ts:125-187` | Refresh token: expired session abar chalu kore, session-user match kore na, role/status puran token theke nay, token rotate hoy na | `expiresAt`, `userId` check; DB theke role; rotation |
| H4 | `event.validation.ts:30-36`, `event.service.ts:208` | **Owner nijer event nije APPROVE korte pare** (`status`, `isActive` update schema-te ache, payload spread hoy) | Allow-list; status shudhu ADMIN |
| H5 | `event.route.ts:57-61` | `/:id/active-status`: comment-e "Admin Only" lekha, kintu `Role.OWNER` dewa, ar ownership check nai. Je kono owner onno owner-er event off korte pare. | Ownership check ba ADMIN |
| H6 | `event.service.ts:230-253` | `imagesToDelete`-e onno owner-er image URL dile Cloudinary theke delete hoye jay | Shudhu ei event-er image delete korun |
| H7 | `event.service.ts:77,171`, `review.route.ts:26` | Public API owner-er **bank account, trade license, phone** ar customer-er email/phone leak kore. PENDING/REJECTED review-o public. | `select` diye safe field + APPROVED filter |
| H8 | `dashboard.route.ts` | Je kono OWNER pura platform-er revenue, shob customer-er naam/email dekhte pare | Owner-wise scope ba ADMIN only |
| H9 | `config/multer.config.ts:43` | Upload-e size limit ba file type filter nai (`resource_type: auto`) | `limits: {fileSize: 5MB}` + `fileFilter` |
| H10 | `booking.service.ts:22-57` | **Overbooking race:** seat transaction-er baire pora hoy, ar absolute value likha hoy | `updateMany where remaining_seats >= seats` + `decrement` |
| H11 | `booking.route.ts:19` | `/booking/pay-later`-e validation nai. `seats:-50` dile event-er seat **bere jay**. | `validateRequest` add korun |
| H12 | `booking.service.ts:186-249`, `payment.service.ts` | Ek booking-e onek Stripe session, tai double charge hoy. Cancelled booking-o PAID hoy. Payment-er por booking CONFIRMED hoy na. | Session id store/expire, webhook-e state check |
| H13 | `booking.service.ts:402-416` | Paid booking cancel korle refund hoy na (TODO). Owner je kono status set korte pare. | `stripe.refunds.create` + status state machine |
| H14 | `app.ts:46-55` | Unpaid booking chirodin seat dhore rakhe (cron comment kora, `session.expired` shudhu log kore) | Expired-e cancel + seat release; Vercel Cron |
| H15 | `auth.controller.ts:17`, `user.controller.ts:21`, `seedAdmin.ts:69` | **Plaintext password console-e log hoy** | Log remove korun |

### 2.3 🟡 MEDIUM
1. **Error handler** (`globalErrorHandler.ts:61-71`): bhul password, duplicate email shob 500 dey, ar production-e Prisma-r message leak kore. → P2002 dile 409, P2025 dile 404, Better Auth `APIError`-er statusCode use korun.
2. **`JSON.parse` try/catch chhara** (`validateRequest.ts:9`): bhul JSON dile 500 → 400 din.
3. **Sort/limit injection** (`calculatePagination.ts`): je kono `sortBy`, `limit=1000000`, `page=-1` dile 500 ba DoS. → whitelist korun, limit 1–100.
4. **Session 60 din** (`auth.ts:114`): `60*60*60*24` = 60 din, comment-e lekha "1 day". → `60*60*24`.
5. **Stripe call Prisma transaction-er bhitore** (`booking.service.ts:40-112`): timeout ar orphan session hoy.
6. **Taka Float-e rakha**: `unit_amount` non-integer hoy, Stripe reject kore. Free event (`price 0`) checkout-e jete pare na.
7. **Success/cancel URL inconsistent**: `bookingId` vs `booking_id`, `PRODUCTION.APP_URL` vs `FRONTEND_URL`.
8. **COMPLETED status-e seat ferot jay**. Owner payment chharai CONFIRMED korte pare. Concurrent cancel-e double seat release.
9. **Soft-delete leak**: deleted event book kora jay, `getEventById` deleted/pending event dey, owner delete korle tar event active thake.
10. **`average_rating` bhul**: PENDING/REJECTED review gone, update/delete-e recalc hoy na. Review dite booking lage na.
11. **Profile email change `user.email`-e sync hoy na**, ar Google login Customer khoje email diye (account mix-up).
12. **User enumeration + rate limit nai**: forget-password-e "user does not exist" dekhay, auth/OTP/subscribe-e `express-rate-limit` nai.
13. **Token JSON body-te return hoy**, tai `httpOnly` cookie-r labh nai.
14. **`/email/subscribe` open mail relay**: auth nai, `EMAIL_USER` undefined.
15. **CORS production-eo localhost allow kore**, `SameSite=None` + CSRF protection nai.
16. **Owner approval** shudhu `true` set kora jay, reject kora jay na. Create korlei already approved.
17. **`deleteBooking` hard delete**: payment record-o muche jay (cascade).
18. **Dashboard chart**: exact timestamp diye group kore, alada bochhorer eki mash mishe jay, `limit=abc` dile 500.

### 2.4 🟢 LOW
- `server.ts`: `botstrap` typo; `unhandledRejection`/`SIGTERM` handler nai.
- `cancelUnpaidBookings` dead code, ar logic-o bhul (shob event-e mot seat add kore).
- Register-e naam min 5 char ("Ali" reject hoy), password max 20. Phone regex duto alada. Login/verify/reset/change-password-e zod nai.
- Puran profile picture Cloudinary theke delete hoy na.
- Dead code: `uploadFileToCloudinary`, `decodeToken`, `BookingStatus.PROCESSING`, `Owner.rating` (kokhono update hoy na).
- Header `X-Session_Expires-At`, ar CORS `exposedHeaders`-e nai.

### 2.5 Database schema
- **`Event`-e date/time field nai.** Tai past event-e booking atkano jay na, date onujayi sort kora jay na, booking auto-complete kora jay na. Eta boro domain gap.
- CHECK constraint nai (`remaining_seats >= 0`, `seats > 0`, rating 1–5).
- `Event.title @unique` global, tai duijon owner eki title rakhte pare na, ar conflict hole 500 dey.
- Index missing: `event.owner_id`, `(status, isActive, isDeleted)`. Email/title-e duplicate index.
- Booking/Payment `onDelete: Cascade`, tai payment history muche jay. → `Restrict` + soft delete.
- `PaymentStatus`-e `FAILED` / `REFUNDED` nai. Stripe session id / payment intent id store hoy na.
- Migration `20260412174849_payment` `transaction_id` drop kore abar `NOT NULL` add kore, tai data thakle fail korbe.

### 2.6 Build / Deploy
- `fix-imports.js` ekta hack: shudhu `from "./x"` rewrite kore, `import "./x"` / `export *` miss kore. → `module: NodeNext` + `.js` extension, ba tsup/esbuild.
- `vercel.json` legacy `builds` use kore, `server.ts` `export default app` kore na. EJS template (`src/app/templates`) bundle-e na-o thakte pare, tahole OTP email fail korbe *(verify korte hobe)*.
- `"main": "index.js"` file nai.

### 2.7 API Route Map
| Method | Path | Role |
|---|---|---|
| ALL | `/api/auth/*` | Better Auth (sign-up, **update-user**, OTP, social) |
| POST | `/webhook` | Stripe signature |
| POST | `/api/v1/auth/register`, `/login`, `/refresh-token`, `/verify-email`, `/forget-password`, `/reset-password` | Public |
| POST | `/api/v1/auth/change-password`, `/logout` | Any logged in |
| GET | `/api/v1/auth/login/google`, `/google/success`, `/oauth/error` | Public |
| POST | `/api/v1/user/create-owner` | ⚠️ **NONE** |
| GET/PATCH | `/api/v1/owner/profile` | OWNER |
| GET | `/api/v1/owner`, `/owner/:id` | ADMIN |
| PATCH/DELETE | `/api/v1/owner/approval/:id`, `/owner/:id` | ADMIN |
| GET | `/api/v1/event`, `/event/:id` | Public |
| GET | `/api/v1/event/auth` | OWNER, ADMIN |
| POST | `/api/v1/event` | OWNER |
| PATCH/DELETE | `/api/v1/event/:id` | OWNER, ADMIN |
| PATCH | `/api/v1/event/:id/status` | ADMIN |
| PATCH | `/api/v1/event/:id/active-status` | ⚠️ OWNER (ownership check nai) |
| POST/PATCH | `/api/v1/review`, `/review/:id` | CUSTOMER |
| GET | `/api/v1/review` | Any logged in |
| GET | `/api/v1/review/:id` | ⚠️ Public |
| PATCH | `/api/v1/review/:id/status` | ADMIN |
| DELETE | `/api/v1/review/:id` | CUSTOMER, ADMIN |
| POST | `/api/v1/booking`, `/booking/pay-later`, `/booking/initiate-payment/:id` | CUSTOMER |
| GET | `/api/v1/booking`, `/booking/:id` | Any logged in (scoped) |
| PATCH | `/api/v1/booking/:id/status` | Any logged in |
| DELETE | `/api/v1/booking/:id` | ADMIN |
| GET/PATCH | `/api/v1/customer/profile` | CUSTOMER |
| GET/PATCH | `/api/v1/admin/profile` | ADMIN |
| POST | `/api/v1/email/subscribe` | ⚠️ Public |
| GET | `/api/v1/dashboard/overview`, `/charts`, `/recent-bookings` | ⚠️ ADMIN, OWNER (platform-wide data) |

## 3. Client Code Audit (Logic / Security)

> Path gulo `frontend/src/` theke.

### 3.1 🔴 CRITICAL
**C1. Shob page-er server HTML faka (SEO zero, blank first paint)** — `components/Provider/MainProvider.tsx:13`
- `<PersistGate loading={null}>` pura app-ke wrap kore. Server-e redux-persist rehydrate hoy na, tai SSR-e `null` render hoy.
- **Nije check korechi:** build kora `index.html` ar `about.html`-e `<title>` chhara kono lekha nai.
- Fol: Google ba Facebook preview faka page dekhe. ~1 MB JS load na hoa porjonto user blank screen dekhe. Server prefetch (`HydrationBoundary`) bekar hoye jay.
- **Fix:** `PersistGate` remove korun. Auth Redux/localStorage-e rakhben na (3.2 H1 dekhun).

**C2. `/api/chat` — login chhara, limit chhara paid LLM proxy** — `app/(withCommonLayout)/api/chat/route.ts`
- Groq API call kore, kintu auth, rate limit, message length check ba `max_tokens` nai. `response.ok` check kore na, ar error message 200 status diye leak kore.
- Fol: je keu script diye Groq quota/bill shesh kore dite pare.
- **Fix:** zod (1–1000 char), IP rate limit, `max_tokens: 300`, timeout, proper status code.

### 3.2 🟠 HIGH
| # | File | Issue | Fix |
|---|---|---|---|
| H1 | `module/auth/LoginForm.tsx:61`, `Redux/store.ts` | Access token **localStorage-e (`persist:auth`) plain text-e save hoy**, tai httpOnly cookie-r labh thake na. XSS hole token churi. | Token client state-e rakhben na |
| H2 | `Authentication/logoutUser.ts` | Logout shudhu local cookie delete kore, server `/auth/logout` call kore na. Refresh token kokhono use hoy na, tai token expire hole majhpothe `/login`-e pathiye dey. | Logout API call + 401-e refresh |
| H3 | `proxy.ts:8-21` | `JWT_ACCESS_SECRET` na thakle login "success" dekhay, kintu tarpor loop kore `/login`-e ferot ashe, kono error dekhay na. Server-e ei secret-er naam `ACCESS_TOKEN_SECRET`. | `.env.example` + startup-e fail-fast |
| H4 | `LoginForm.tsx:31,74` | **Open redirect:** `/login?redirect=https://evil.com` dile login-er por attacker-er site-e pathay | Shudhu `/` diye shuru (ar `//` na) path allow korun |
| H5 | `app/(withCommonLayout)/contact/page.tsx` | Contact form kichu pathay na, ar "Become an Owner"-er ekmattro path eta-i. Tai owner onboarding bhanga. | Server action connect korun |
| H6 | `components/services/*.ts`, `src/app` | Service gulo `throw` kore, production-e Next message lukiye fele. Tai backend-er error toast-e ashe na. `notFound()` check gulo unreachable, bhul id dile crash. `error.tsx` nai. | Service `{success:false}` return korbe + `error.tsx` |

### 3.3 🟡 MEDIUM
1. **Redux `userInfo` cookie-r shathe sync thake na**: password change/reset-er por `logOut()` dispatch hoy na, tai header-e ekhono "Welcome, name" dekhay (`ChangePasswordForm.tsx:58`, `ResetPasswordForm.tsx:57`).
2. **`UpdateProfile.tsx:77-84`**: error hoar por `return` nai, tai fail korleo success toast ar redirect hoy. Shathe 2 second-er fake delay.
3. **Password rule mile na**: owner create-e min 6, login-e min 8, ar server-e max 20. 6–7 char password-er owner login korte pare na.
4. **Stale cache**: event/owner create korar por list query invalidate hoy na, tai notun item 60 second porjonto dekhay na.
5. **Admin review list** shudhu prothom page dekhay, pagination nai (`DashBoardReviewList.tsx`).
6. **`DashboardEventDetails.tsx:84`**: error hole skeleton chirodin thake, refetch-e flash kore.
7. **`next.config.ts` `hostname: "**"`**: `/_next/image` open proxy hoye jay. → Shudhu `res.cloudinary.com`, `images.unsplash.com` allow korun.
8. **Image upload server action-er moddhe diye jay** (5 MB limit, browser-e size check nai). 3 ta phone photo dilei fail kore.
9. **Dead dependency**: RTK Query (`baseApi.ts`, use hoy na, `Bearer${token}`-e space nai), `react-hook-form`, `@hookform/resolvers`, 3 ta TanStack devtools/nextjs package, `react-query-next-experimental`, `sidebarSlice`, faka `customer.services.ts`.
10. **`lib/cookie.utils.ts`, `lib/token.utils.ts`-e `"use server"`**: `getCookie`/`setCookie` public server action hishebe register hoy. → `import "server-only"` use korun.
11. **`useSearchParams()` `<Suspense>` chhara** (Login, Reset, EventList), tai page prerender hoy na.
12. **First-load JS ~0.87–1.23 MB**, ar 55 ta `"use client"` file. FAQ/policy page gulo shudhu animation-er jonno client component.
13. **Parallel route (`@admin/@customer/@owner`)**: URL alada holeo slot lagano, tai complexity bare. Unknown role hole owner slot-e jay.

### 3.4 🟢 LOW
- Cookie `secure: true` hard-coded, tai Safari-te localhost-e login hoy na.
- `VerifyOtpModal` plaintext password state-e rakhe. Resend timer dead code. Reset-password-e email URL-e jay.
- `booking/page.tsx`: `event_id` na thakle `GET /event/` (list) call hoy, ar `no_of_guests=abc` dile `NaN` seat.
- `EventDetails.tsx`: carousel listener cleanup hoy na. Image na thakle `src=undefined`.
- `page=abc` dile `NaN` API-te jay.
- `toLocaleString()` timezone/locale fix kora nai, tai hydration mismatch-er jhuki → `timeZone: 'Asia/Dhaka'`.
- ChatBot: request cholar shomoy Enter chaplei abar pathay, conversation history pathay na.
- 26 ta `any`. `IAdmin`/`ICustomer` duplicate.
- Naming: `QueryPeovider.tsx`, `CorePiler.tsx`, `_action.ts` vs `_actions.ts`. Shared form `@admin` folder theke import kore.
- Broken link: `CustomerBookingDashboard.tsx:116` → `/events` (thik path `/event`).
- 8 jaygay raw `<img>` (Cloudinary image), `next/image` na.

### 3.5 ✅ Ja thik ache
- `proxy.ts`-e `jwt.verify` kore (shudhu decode na). Kono secret `NEXT_PUBLIC_` diye expose hoy na.
- Login cookie `httpOnly + Secure + SameSite=Strict`.
- Auth server action-e zod validation ache. TypeScript strict-e 0 error.

## 4. Design / UI / UX Audit (Client)

> Path gulo `frontend/src/` theke. Shob code pore check kora; app browser-e chaliye dekha hoyni.
> Mot: **High 19, Medium ~30, Low ~20.** App code-e (shadcn `ui/` bade) ekta-o `aria-label` nai, ar shudhu root layout-e `metadata` ache.

### 4.1 Global design system
| Sev | File | Issue | Fix |
|---|---|---|---|
| 🔴 High | `tailwind.config.ts:12-21` vs `globals.css` | Duto color system eksathe cholche. Tailwind `primary` hex (`#0284C7`), kintu `primary-foreground` / `secondary-foreground` define kora nai. Tai shadcn `<Button>`-er text color kaj kore na, blue-er upor dark text dekhay (jemon Review list-er "Update Status"). | `primary: { DEFAULT, foreground: '#fff', light, dark }` add korun, ba Tailwind-ke CSS variable-e map korun |
| 🟠 Med | `tailwind.config.ts:3`, `globals.css` | Dark mode config ache, kintu toggle nai, ar color hard-coded (`bg-white`). Pura app-e `dark:` class mattro 1 ta. | Dark mode config muche felun, ba `next-themes` + token use korun |
| 🟠 Med | `app/layout.tsx`, `globals.css` | Font load hoy na. Geist download hoy kintu `fontFamily`-te nai, tai system font dekhay. Amazon Ember-er **34 ta file (~4.4 MB)** pore ache, ekta-o use hoy na (license-er jhuki-o ache). | `fontFamily.sans`-e `var(--font-geist-sans)` din, unused font delete korun |
| 🟠 Med | Pura codebase | Grey scale mixed: `slate` ×247, `neutral` ×170, `gray` ×12. Radius-o mixed: `rounded-2xl/xl/[2rem]/[2.5rem]/[3rem]/[5rem]`. Hex hard-coded (`#0835A8`, `#FAFAFA`). | Ekta scale + theme token + shared card/button variant (cva) banan |
| 🟠 Med | `Common/UserDropDown.tsx:81-189` | Onno project-er class: `text-Black`, `border-stroke_1`, `text-body_text`, `hover:bg-primary_light`. Egulo config-e nai, tai kono style lage na. | `text-neutral-900`, `border-neutral-200`, `hover:bg-primary/5` |
| 🟢 Low | Hero, PopularEvent, Review, Partnership, payment pages | Bhul ba undefined class: `animate-bounce-slow`, `scrollbar-hide`, `text-w`, `items-`, `leading-tied`, `button-hover-one`, `"min-h-screen ]"` | Typo thik korun |
| 🟢 Low | `tailwind.config.ts:25` | `neutral-300: #CBD5F5` typo | `#CBD5E1` |
| 🟢 Low | `Common/Skeleton.tsx` | Duplicate component, kothao use hoy na | Delete korun |

### 4.2 Header / Footer / ChatBot
| Sev | File | Issue | Fix |
|---|---|---|---|
| 🔴 High | `Header.tsx:62` (`z-[999]`) vs `ui/sheet.tsx` (`z-50`) | **Mobile menu khulle header tar upor chole ashe.** Close (X) button dhaka pore jay. | Header-ke `z-40` korun, ba Sheet-ke `z-[1000]` |
| 🔴 High | `UserDropDown.tsx:79` | `src={'i.svg'}` (shamne `/` nai), tai user icon break korte pare. Clickable `<div>`, mobile-e keyboard diye khola jay na. | `src="/i.svg"`, `<button aria-expanded>` ba shadcn DropdownMenu |
| 🔴 High | `Footer.tsx:24-35` | Footer link-er page nai: `/story`, `/careers`, `/events/beach`, `/events/water`… (404) | Remove korun, ba `/event?searchTerm=` din |
| 🔴 High | `Footer.tsx:68-72` | Social icon `href="#"`, accessible name nai | Real URL + `aria-label` |
| 🔴 High | `Footer.tsx:80-87` | Newsletter form-e `<form>` ba handler nai, kichui pathay na | Action-er shathe connect korun, ba remove korun |
| 🟠 Med | `Footer.tsx:123` vs `contact/page.tsx:65` | Footer ar contact page-e alada phone/email (`+880 1234 567 890` placeholder) | Ek jaygay constant + `tel:` / `mailto:` |
| 🟠 Med | `Header.tsx:118`, `faq/page.tsx:78` | `outline-none`-er bodle kono focus ring nai | `focus-visible:ring-2 ring-primary` |
| 🟠 Med | `ChatBot.tsx` | Icon button-e aria-label nai, `aria-live` nai, `!res.ok` check nai (error hole "undefined" message dekhay). "Live Support" lekha, kintu eta AI. | aria + error handling + "AI Assistant" label |
| 🟢 Low | `(withCommonLayout)/layout.tsx:10` | `mt-[94px]` magic number, mobile-e header ~72px, tai faka jayga thake | `pt-[72px] md:pt-[94px]` |

### 4.3 Home page
| Sev | File | Issue | Fix |
|---|---|---|---|
| 🔴 High | `Hero.tsx:41-49` | **"Explore Events" ar "Watch Story" button kichui kore na** (main CTA) | `<Link href="/event">` |
| 🔴 High | `Hero`, `AboutBanner`, `Partnership`, `Location` | Fake ar porosporbirodhi stats: "12k+ Tourists", "50+ Hotels" vs "45+ providers", "6 locations" (list-e ache 4 ta) | API theke real count anun, ba remove korun |
| 🔴 High | `LiveFeed.tsx` | "Happening Right Now" pura static: fake "Active Now", random pravatar avatar. Heart button kichu kore na. | Real data din, ba section-ta remove korun |
| 🔴 High | `Review.tsx:8-49` | Testimonial `MOCK_REVIEWS` theke ashe (fake manush), kintu API-te real review ache | Approved review fetch korun |
| 🟠 Med | `PopularEvent.tsx:81,135` | Clickable `<div onClick>` + bhitore `<Link><Button>`. Keyboard-e kaj kore na, ar duibar navigate hoy. | Stretched `<Link>` + `<Button asChild>` |
| 🟠 Med | `PopularEvent.tsx` | Loading / empty / error state nai | Skeleton + "No events yet" |
| 🟠 Med | `PopularEvent.tsx:97`, `EventCard.tsx:34`, `EventDetails.tsx:129` | Rating na thakle `\|\| "4.9"` / `"5.0"` dekhay, mane notun event-o 4.9 star pay | "New" badge dekhan |
| 🟠 Med | `Location.tsx` | Event count hard-coded, arrow button kichu kore na | Card-ke `<Link>` korun |
| 🟢 Low | `PopularEvent.tsx:56,151-188` | `~~Explore` typo, `MOCK_EVENTS` dead code | Thik korun / delete korun |

### 4.4 About / Contact / FAQ
| Sev | File | Issue | Fix |
|---|---|---|---|
| 🔴 High | `contact/page.tsx:42-54` | **Address bhul:** "Dhaka Office"-e **New York, USA**-r address, "Cox's Bazar Office"-e **Farmgate, Dhaka** | Label ar address thik korun |
| 🔴 High | `contact/page.tsx:83-125` | Contact form kichui pathay na (`onSubmit` / action nai). Submit korle page reload hoy, data hariye jay. | Server action + zod + toast |
| 🟠 Med | `contact`, `faq`, policy pages | Pura page `'use client'`, tai `metadata` export kora jay na | Page-ke server component korun, interactive ongsho child component-e |
| 🟠 Med | `faq/page.tsx` | Accordion-e `aria-expanded` nai. Answer-e emon feature-er kotha ache ja app-e nai ("Popular Picks", "Private Group", SMS). | Radix Accordion + copy thik korun |
| 🟠 Med | `AboutBanner.tsx:17` | `object-fill`, tai chhobi stretch hoye jay | `object-cover` |
| 🟠 Med | `TimeLine.tsx` | Banano itihash ("founded 2022", "5,000 customers", "Achieved & Verified") | Real tottho din |
| 🟢 Low | `BecomeOwner.tsx` | Grammar: "Request to admin for create account", "convinents" | Notun kore likhun |
| 🟢 Low | Bibhinno | Brand-er naam tin rokom: Eventora / Eventora / Eventora | Shob jaygay "Eventora" |

### 4.5 Event list / details
| Sev | File | Issue | Fix |
|---|---|---|---|
| 🔴 High | `EventCard.tsx:15,81` | **`<Link>`-er bhitore `<Link>`** (nested `<a>`): invalid HTML, hydration error, "Book Now" bhul page-e jete pare | Outer element `<div>` + stretched link |
| 🔴 High | `EventDetails.tsx:71` | Sticky sub-nav `top-0 z-[60]`, tai fixed header-er niche dhaka pore jay | `top-[72px] md:top-[94px]` |
| 🔴 High | `EventDetails.tsx:172` | `/default-avatar.png` `public/`-e nai, tai owner image break kore | Asset add korun, ba initials avatar |
| 🟠 Med | `EventDetails.tsx:249-270` | Seat 0 holeo "Available" dekhay, Slider-e `max=0`, CTA active thake | "Sold out" badge + disabled CTA |
| 🟠 Med | `EventDetails.tsx:79-80,109-116` | Share/Favourite button kichu kore na. Carousel autoplay hoy, pause kora jay na (WCAG 2.2.2). | Implement korun / remove korun, `stopOnInteraction:true` |
| 🟠 Med | `EventList.tsx:74-83` | Protiti refetch-e pura grid skeleton hoye jay (flash) | Skeleton shudhu `isLoading`-e, baki shomoy `keepPreviousData` |
| 🟠 Med | `EventBanner.tsx:122-172` | Search/select-e label nai, `appearance-none`-er por arrow nai, 10px low-contrast text | shadcn `Select` + aria-label |
| 🟠 Med | `Common/Pagination.tsx` | Shob page number ekshathe dekhay (30 page = 30 button), mobile-e overflow, `aria-current` nai | Ellipsis window + `<nav>` |

### 4.6 Booking / Payment
| Sev | File | Issue | Fix |
|---|---|---|---|
| 🔴 High | `BookingForm.tsx:96` | `/placeholder.jpg` nai, tai image break kore | Asset add korun |
| 🔴 High | `payment-success/page.tsx` | Booking reference, amount ba "View booking" link kichui nai. Thank-you text **`text-red-500`**. `<button>` `<Link>`-er bhitore, tai duibar navigate. | Booking summary + `<Link href="/customer-dashboard/booking">` |
| 🔴 High | `payment-failed/page.tsx` | "Opp! Your Payment Was Failed!" + "Thank you for choosing". **Retry button nai.** | "Payment failed. You have not been charged." + Try again |
| 🟠 Med | `BookingForm.tsx`, `booking/page.tsx` | `event_id` bhul hole blank form ar "Pay ৳0" dekhay. Seat sonkhya `remaining_seats`-er shathe validate hoy na. | Not-found state + zod-e max check |
| 🟠 Med | `BookingForm.tsx:313` | "Terms & Conditions" lekha, kintu link na; 10px font | `/terms-and-conditions`-e link |

### 4.7 Auth pages
| Sev | File | Issue | Fix |
|---|---|---|---|
| 🔴 High | `LoginForm.tsx:159,194`, `RegisterForm.tsx` | `{...field.state}` input-e spread kora, tai `meta="[object Object]"` DOM-e jay. Password input-e `id` nai, label-e `htmlFor` nai. | `value`, `name`, `id` alada kore din |
| 🟠 Med | `public/BackgroundFile/Auth.mp4` | **2.72 MB video** 4 ta auth page-e autoplay hoy. `playsInline` nai (iOS-e chole na). `poster="/placeholder.svg"` file nai. | Compress (<1MB/webm), `playsInline`, `motion-reduce:hidden` |
| 🟠 Med | `VerifyOtpModal.tsx` | OTP modal bondho kora jay na (Esc/outside block). `DialogTitle` nai. "Resend code" button nai. Image flaticon CDN theke hotlink. | Close button + Resend + DialogTitle |
| 🟠 Med | Forgot/Reset vs Login/Register | Duto alada design. Mobile-e `h1` nai. | Ekta `AuthShell` component |
| 🟠 Med | `LoginForm.tsx:201` | Password show/hide-e aria nai, icon ulta dekhay | Fix |

### 4.8 Dashboards
| Sev | File | Issue | Fix |
|---|---|---|---|
| 🔴 High | `src/app/**` | **Kono `error.tsx` / `global-error.tsx` nai.** API fail korle white screen crash. | `app/error.tsx`, `(withDashboardLayout)/error.tsx` + null guard |
| 🔴 High | `BookingDetailsCustomer.tsx:113-122` | **"Cancel Booking" confirmation chharai shathe shathe cancel kore** | AlertDialog confirm |
| 🟠 Med | Bibhinno | `loading.tsx` nai: owner account, shob change-password, account/update, about, faq, contact, payment | Add korun |
| 🟠 Med | `EventDashboard`, `OwnerEventDashboard`, `CustomerBookingDashboard` | Table `overflow-hidden`, tai 768–1100px-e column kete jay | `overflow-x-auto` + `min-w-[860px]` |
| 🟠 Med | `AppSidebar.tsx:72` | `pathname === item.url`, tai detail page-e sidebar-e kono item active dekhay na | `startsWith` |
| 🟠 Med | `UserNav.tsx:74-81` | Profile/Settings menu kichu kore na. Fallback `user@example.com`. | Link din |
| 🟠 Med | Admin Owner/Review vs Event/Booking | Duto dashboard style (font, radius, filter UI alada) | Shared `DashboardPageHeader`, `DataTableCard`, `FilterSelect` |
| 🟠 Med | `EventDashboard.tsx` (admin) | Admin view-e owner-er copy ("My Events") | Title prop din |
| 🟠 Med | `OwnerEventCreate.tsx:171-188` | Upload zone `<div onClick>`, preview nai, remove button mobile-e invisible | `<label>` + preview + always visible |
| 🟠 Med | `CreateReview.tsx` | Star rating-e aria nai | `aria-label` + `aria-pressed` |
| 🟢 Low | `(withDashboardLayout)/default.tsx` | Debug text "This is root default" + purple border | `return null` |
| 🟢 Low | `OwnerProfile.tsx` | Bank account number purata plain text-e dekhay | Mask korun (`****1234`) |
| 🟢 Low | Bibhinno | `console.log` roye geche (VerifyOtpModal, UserDropDown, UserNav) | Remove korun |

### 4.9 SEO / Assets
| Sev | File | Issue | Fix |
|---|---|---|---|
| 🟠 Med | `app/layout.tsx` | Shob page-er title/description eki. OG/Twitter card nai. `event/[id]`-e `generateMetadata` nai. | Title template + per-page metadata |
| 🟢 Low | favicon | Tin ta favicon (`app/favicon.ico` default Next icon priority pay). Next starter SVG roye geche. | Ekta icon set rakhun |
| 🟢 Low | Hero/About/Event | Generic Unsplash beach chhobi (Cox's Bazar na), ekta chhobi 4 bar repeat | Real local photo + `next/image` |
| 🟢 Low | `not-found.tsx` | Header/footer nai, Wikipedia-style text, `h1` nai | Helpful copy + navigation |

## 5. Priority Action List

### 🚨 Ekhon-i (security — production live thakle aj-i)
1. `next` latest-e update korun (RCE advisory) — client
2. `auth.ts` additionalFields-e `input: false` din (ADMIN escalation) — server C1
3. `/user/create-owner`-e `checkAuth(Role.ADMIN)` — server C2
4. Event update theke `status`/`isActive` shorano, `active-status` route-e ownership check — server H4, H5
5. `checkAuth`-e DB session required, email verify chhara token deben na — server H1, H2
6. Password log remove korun — server H15
7. Public API theke bank/PII leak bondho (`select`) — server H7, H8
8. `better-auth`, `multer`, `nodemailer` update + multer size/type limit — server H9
9. Open redirect fix, `/api/chat` rate limit — client H4, C2
10. Token localStorage theke shorano (`PersistGate` + redux-persist remove) — client H1, C1

### 📌 Ei shoptahe (business logic)
11. Booking seat atomic decrement + `pay-later` validation — server H10, H11
12. Stripe: double payment, webhook state check, CONFIRMED status, refund, expired session-e seat release — server H12–H14
13. Error handler (409/404, prod-e message lukano) + client `error.tsx` — server M1, client H6
14. Contact form connect (owner onboarding) — client H5
15. Session 60 din → 1 din, rate limiting, CORS production fix
16. Node 22 + `.env.example` (server + client) thik kora — section 1

### 🎨 Design (porer sprint)
17. Tailwind `primary-foreground` fix + font (Geist) wire up, Amazon Ember delete
18. Header z-index (mobile menu), EventCard nested link, broken image (`i.svg`, placeholder, avatar)
19. Fake content shorano: stats, LiveFeed, mock review, 4.9 rating fallback, contact address (New York!)
20. Dead button/link: Hero CTA, footer route, newsletter, social `#`
21. Cancel Booking confirm dialog, payment success/failed page notun kore banano
22. Accessibility pass (aria-label, label/htmlFor, focus ring, reduced motion)
23. Per-page metadata + OG, dashboard table `overflow-x-auto`, shared component

### 🧹 Cleanup
24. Dead dependency/file remove, `fix-imports.js`-er bodle NodeNext/tsup
25. Event-e date/time field add, DB CHECK constraint, index
26. Test likhun (booking/payment/auth flow diye shuru korun)

---

## 6. Kivabe audit kora hoyeche
- `pnpm install --frozen-lockfile`, `tsc --noEmit`, `eslint`, `next build` (dummy env diye), `pnpm audit --prod`: shob nije chaliye dekha.
- Server, client logic ar client design: tin bhage pura source code line-by-line pora.
- Critical ar High finding gulo abar code khule cross-check kora (jemon `auth.ts` additionalFields, `user.route.ts`, faka build HTML, contact address, nested Link).
- **Ja kora hoyni:** live server-e exploit test (database/env nai), browser-e visual test, Stripe test mode-e payment flow.
