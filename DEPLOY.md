# Eventora — Docker দিয়ে চালানো, ব্যাকআপ ও VPS-এ ডিপ্লয়

> **কার জন্য:** শিক্ষক, পরীক্ষক বা যেকোনো ট্যুর ব্যবসার মালিক। প্রোগ্রামিং জানা লাগবে না। নিচের কমান্ডগুলো কপি করে টার্মিনালে চালালেই হবে।
>
> **এক লাইনে:** `.env` ফাইল বানান, তারপর `docker compose up -d --build`। এতে ডাটাবেস, API আর ওয়েবসাইট একসাথে চালু হবে। মাইগ্রেশন আর ডেমো ডাটা নিজে থেকেই চলবে।

---

## সূচিপত্র
1. [Docker কেন লাগে](#১-docker-কেন-লাগে)
2. [নিজের কম্পিউটারে চালানো (৫ মিনিট)](#২-নিজের-কম্পিউটারে-চালানো-৫-মিনিট)
3. [প্রতিদিনের কমান্ড](#৩-প্রতিদিনের-কমান্ড)
4. [ব্যাকআপ ও রিস্টোর](#৪-ব্যাকআপ-ও-রিস্টোর)
5. [স্বাস্থ্য পরীক্ষা (Health check) ও লগ](#৫-স্বাস্থ্য-পরীক্ষা-health-check-ও-লগ)
6. [VPS-এ আসল ডোমেইনে ডিপ্লয়](#৬-vps-এ-আসল-ডোমেইনে-ডিপ্লয়)
7. [আপডেট করা](#৭-আপডেট-করা)
8. [সমস্যা ও সমাধান](#৮-সমস্যা-ও-সমাধান)

---

## ১. Docker কেন লাগে

Docker ছাড়া এই প্রজেক্ট চালাতে আলাদা করে Node.js, pnpm আর PostgreSQL ইনস্টল করতে হয়। তারপর দুইটা `.env` ফাইল ঠিক করা, মাইগ্রেশন চালানো, সিড চালানো আর দুইটা সার্ভার আলাদা টার্মিনালে চালু রাখার কাজ থাকে। একটা ভার্সন না মিললেই কাজ আটকে যায়।

Docker-এ এই সবকিছু একটা "বাক্সে" (container) বাঁধা থাকে:

| কন্টেইনার | কী করে |
|---|---|
| `db` | PostgreSQL 16 ডাটাবেস। ডাটা `pgdata` ভলিউমে থাকে, তাই কন্টেইনার মুছলেও ডাটা থেকে যায় |
| `api` | Express সার্ভার। চালু হওয়ার সময় `prisma migrate deploy` নিজে থেকেই চলে |
| `web` | Next.js ওয়েবসাইট |
| `seed` | একবার চলে থেমে যায়: অ্যাডমিন অ্যাকাউন্ট আর (চাইলে) ডেমো ডাটা তৈরি করে |

যেকোনো কম্পিউটারে (Windows, Mac, Linux) একই ফলাফল পাওয়া যায়। VPS-এও ঠিক একই কমান্ড চলে।

---

## ২. নিজের কম্পিউটারে চালানো (৫ মিনিট)

### ধাপ ১: Docker ইনস্টল
- **Windows / Mac:** [Docker Desktop](https://www.docker.com/products/docker-desktop/) ইনস্টল করে চালু করুন। (Windows-এ WSL2 চালু করতে বলবে, হ্যাঁ দিন।)
- **Linux (Ubuntu):** `curl -fsSL https://get.docker.com | sh`

ঠিকমতো ইনস্টল হয়েছে কিনা দেখতে:
```bash
docker --version
docker compose version
```
দুইটাতেই ভার্সন নম্বর দেখালে ঠিক আছে (Compose **2.20 বা নতুন** লাগবে)।

### ধাপ ২: সেটিংস ফাইল (`.env`) তৈরি
প্রজেক্টের মূল ফোল্ডারে (যেখানে `docker-compose.yml` আছে):
```bash
cp .env.docker.example .env
```
Windows PowerShell-এ: `Copy-Item .env.docker.example .env`

এরপর `.env` ফাইলটা Notepad বা VS Code-এ খুলে **অন্তত এগুলো বদলান:**

| সেটিং | কী দেবেন |
|---|---|
| `POSTGRES_PASSWORD` | ডাটাবেসের পাসওয়ার্ড। **শুধু ইংরেজি অক্ষর আর সংখ্যা** দিন (চিহ্ন দিলে কানেকশন URL ভেঙে যায়) |
| `BETTER_AUTH_SECRET`, `ACCESS_TOKEN_SECRET`, `REFRESH_TOKEN_SECRET` | প্রতিটায় আলাদা লম্বা র‍্যান্ডম লেখা। বানাতে চালান: `openssl rand -hex 32` |
| `ADMIN_EMAIL` | অ্যাডমিনের ইমেইল |
| `ADMIN_PASSWORD` | ⚠️ **শক্ত পাসওয়ার্ড লাগবে:** কমপক্ষে ১২ অক্ষর, বড় হাতের ও ছোট হাতের অক্ষর, সংখ্যা আর চিহ্ন (যেমন `Cox#Wave2026!Sea`)। ডিফল্ট `change-me-strong-password` রাখলে অ্যাডমিন তৈরি **হবে না** |
| `EMAIL_SENDER_SMTP_*` | সাইন-আপের OTP ইমেইল পাঠাতে আসল SMTP লাগবে (Gmail হলে App Password) |
| `CLOUDINARY_*` | ছবি আপলোডের জন্য (ফ্রি অ্যাকাউন্ট যথেষ্ট) |

Stripe আর Google-এর মান placeholder রেখে দিলেও সার্ভার চালু হবে। শুধু ওই দুইটা ফিচার কাজ করবে না।

> 💡 ক্লাসে দেখানোর জন্য শুধু ডেমো ডাটা দিয়ে লগইন করলে SMTP বা Cloudinary ছাড়াও চলবে। নতুন সাইন-আপ আর ছবি আপলোডের জন্য এগুলো লাগবে।

### ধাপ ৩: চালু করুন
```bash
docker compose up -d --build
```
প্রথমবার ইমেজ বানাতে ৫ থেকে ১০ মিনিট লাগতে পারে (ইন্টারনেট লাগবে)। পরের বার কয়েক সেকেন্ডে চালু হবে।

অবস্থা দেখতে:
```bash
docker compose ps
```
`db`, `api` আর `web` তিনটার পাশে **`healthy`** লেখা এলে সব প্রস্তুত। `seed` একবার চলে `exited (0)` হয়ে যাবে, এটাই স্বাভাবিক।

### ধাপ ৪: ব্রাউজারে খুলুন
| কী | ঠিকানা |
|---|---|
| ওয়েবসাইট | http://localhost:3000 |
| API | http://localhost:5000/api/v1 |
| স্বাস্থ্য পরীক্ষা | http://localhost:5000/api/v1/health/ready |

**লগইন:**
- অ্যাডমিন: `.env`-এ দেওয়া `ADMIN_EMAIL` / `ADMIN_PASSWORD`
- ডেমো ওনার আর কাস্টমারের ইমেইল `seed`-এর লগে দেখা যাবে: `docker compose logs seed`
  (ওনারের পাসওয়ার্ড `Owner@12345`, কাস্টমারের পাসওয়ার্ড `Customer@123`)

> ⚠️ ডেমো অ্যাকাউন্টের পাসওয়ার্ড সবাই জানে। **আসল ব্যবসার সার্ভারে `.env`-এ `SEED_DEMO=false` দিন।**

---

## ৩. প্রতিদিনের কমান্ড

সব কমান্ড মূল ফোল্ডার থেকে চালাবেন। (pnpm থাকলে ডান পাশের ছোট কমান্ডও কাজ করবে।)

| কাজ | কমান্ড | pnpm দিয়ে |
|---|---|---|
| চালু | `docker compose up -d --build` | `pnpm start` |
| বন্ধ (ডাটা থাকবে) | `docker compose down` | `pnpm stop` |
| লগ দেখা | `docker compose logs -f --tail=100 api web` | `pnpm logs` |
| অ্যাডমিন বা ডেমো ডাটা আবার চালানো | `docker compose run --rm seed` | `pnpm seed` |
| ব্যাকআপ | `sh scripts/backup.sh` | `pnpm backup` |
| রিস্টোর | `sh scripts/restore.sh <ফাইল>` | `pnpm restore <ফাইল>` |
| ডাটাবেসে সরাসরি ঢোকা | `docker compose exec db psql -U eventora eventora` | |

> ⚠️ `docker compose down -v` চালাবেন না। `-v` দিলে **সব ডাটা মুছে যায়।** একদম নতুন করে শুরু করতে চাইলে আগে ব্যাকআপ নিন।

---

## ৪. ব্যাকআপ ও রিস্টোর

### ব্যাকআপ নেওয়া
```bash
sh scripts/backup.sh
```
- ফাইল তৈরি হয় `backups/eventora-YYYYMMDD-HHMMSS.dump` নামে (`pg_dump` custom format, কমপ্রেস করা)।
- সবচেয়ে নতুন **১৪টা** ব্যাকআপ রাখা হয়, পুরনোগুলো নিজে থেকেই মুছে যায়। সংখ্যা বদলাতে: `BACKUP_KEEP=30 sh scripts/backup.sh`
- অন্য ফোল্ডারে রাখতে: `BACKUP_DIR=/srv/eventora-backups sh scripts/backup.sh`
- Windows-এ Git Bash বা WSL থেকে চালান (`sh` কমান্ড সেখানে আছে)।

> 💡 একই সার্ভারে রাখা ব্যাকআপ সার্ভার নষ্ট হলে কাজে আসবে না। মাঝে মাঝে `backups/` ফোল্ডারটা Google Drive বা অন্য কম্পিউটারে কপি করে রাখুন।

### প্রতিদিন নিজে থেকে ব্যাকআপ (VPS, cron)
```bash
crontab -e
```
নিচের লাইনটা যোগ করুন (প্রতিদিন রাত ২:৩০-এ):
```
30 2 * * * cd /opt/eventora && sh scripts/backup.sh >> backups/backup.log 2>&1
```

### রিস্টোর (ব্যাকআপ থেকে ফেরত আনা)
```bash
sh scripts/restore.sh backups/eventora-20261224-023000.dump
```
- স্ক্রিপ্ট নিশ্চিত হতে চাইবে। `restore` লিখে Enter চাপলে রিস্টোর শুরু হবে।
- ⚠️ এখনকার **সব ডাটা মুছে** ব্যাকআপের ডাটা বসানো হবে। তাই আগে একটা নতুন ব্যাকআপ নিয়ে রাখুন।
- রিস্টোরের সময় `api` আর `web` কিছুক্ষণ বন্ধ থাকবে, তারপর নিজে থেকে আবার চালু হবে।
- পুরো রিস্টোর একটা transaction-এ চলে। মাঝপথে ভুল হলে ডাটাবেস আগের অবস্থাতেই থাকে।

---

## ৫. স্বাস্থ্য পরীক্ষা (Health check) ও লগ

| Endpoint | কী বলে | কখন 200 দেয় |
|---|---|---|
| `GET /api/v1/health` | প্রসেস চালু আছে কিনা (liveness) | সার্ভার চালু থাকলেই |
| `GET /api/v1/health/ready` | কাজ করার জন্য প্রস্তুত কিনা (readiness) | ডাটাবেস ৩ সেকেন্ডের মধ্যে সাড়া দিলে। না দিলে **503** |

```bash
curl http://localhost:5000/api/v1/health/ready
# {"success":true,"status":"ready","checks":{"database":{"status":"up","latencyMs":3}},...}
```

- Docker নিজেও প্রতি ১৫ সেকেন্ডে এটা পরীক্ষা করে। `docker compose ps`-এ `healthy` বা `unhealthy` দেখা যায়।
- **বিনামূল্যে আপটাইম মনিটরিং:** [UptimeRobot](https://uptimerobot.com) বা [Better Stack](https://betterstack.com)-এ `https://api.আপনার-ডোমেইন/api/v1/health/ready` যোগ করুন। সাইট বন্ধ হলে ইমেইল বা SMS পাবেন।

**লগ:** API প্রতিটা রিকোয়েস্টের জন্য এক লাইন JSON লেখে:
```json
{"time":"2026-12-24T08:00:00.000Z","level":"info","msg":"request","method":"GET","path":"/api/v1/event","status":200,"durationMs":12.4,"bytes":5120,"ip":"..."}
```
- দেখতে: `docker compose logs -f api`
- শুধু এরর দেখতে: `docker compose logs api | grep '"level":"error"'`
- পাসওয়ার্ড, কুকি, টোকেন বা query string লগে **লেখা হয় না**। health check-এর রিকোয়েস্টও লগ হয় না।
- লগ ফাইল নিজে থেকে ঘোরে (rotate হয়): প্রতি কন্টেইনারে সর্বোচ্চ ৫টা ফাইল, প্রতিটা ১০MB। তাই ডিস্ক ভরে যাবে না।
- বন্ধ করতে চাইলে `.env`-এ `REQUEST_LOG=off` দিন।

---

## ৬. VPS-এ আসল ডোমেইনে ডিপ্লয়

উদাহরণ: ওয়েবসাইট `coxwave.com`, API `api.coxwave.com`।

### ধাপ ১: সার্ভার নিন
- যেকোনো Ubuntu 22.04 বা 24.04 VPS (DigitalOcean, Hetzner, Vultr, অথবা বাংলাদেশি হোস্টিং)।
- কমপক্ষে **2 GB RAM** (ইমেজ বানানোর সময় Next.js-এর মেমরি লাগে) আর 20 GB ডিস্ক।

### ধাপ ২: ডোমেইনের DNS
ডোমেইন প্যানেলে দুইটা **A record** যোগ করুন। দুইটাই VPS-এর IP-তে যাবে:
```
coxwave.com       A   <VPS-IP>
api.coxwave.com   A   <VPS-IP>
```

### ধাপ ৩: Docker ইনস্টল আর কোড আনা
```bash
ssh root@<VPS-IP>
curl -fsSL https://get.docker.com | sh
mkdir -p /opt/eventora && cd /opt/eventora
# কোড আনুন (git clone অথবা zip আপলোড করে unzip)
```

### ধাপ ৪: `.env` (প্রোডাকশন)
```bash
cp .env.docker.example .env
nano .env
```
লোকালের সেটিংসের সাথে এগুলোও বদলান:
```
PUBLIC_API_URL=https://api.coxwave.com/api/v1
PUBLIC_SITE_URL=https://coxwave.com
FRONTEND_URL=https://coxwave.com
PRODUCTION_APP_URL=https://coxwave.com
PRODUCTION_SERVER_URL=https://api.coxwave.com
BETTER_AUTH_URL=https://api.coxwave.com
GOOGLE_CALLBACK_URL=https://api.coxwave.com/api/auth/callback/google
BIND_ADDRESS=127.0.0.1
SEED_DEMO=false
```
সব secret নতুন করে বানান (`openssl rand -hex 32`)। `ADMIN_PASSWORD` অবশ্যই শক্ত হতে হবে।

### ধাপ ৫: চালু
```bash
docker compose up -d --build
docker compose ps
```

### ধাপ ৬: HTTPS (Caddy দিয়ে, ফ্রি SSL নিজে থেকে)
কন্টেইনারগুলো শুধু `127.0.0.1`-এ শোনে, তাই বাইরে থেকে সরাসরি ঢোকা যায় না। বাইরের সব ট্রাফিক Caddy হয়ে আসবে। Caddy নিজেই Let's Encrypt সার্টিফিকেট নেয় আর রিনিউ করে।
```bash
apt install -y caddy
nano /etc/caddy/Caddyfile
```
ফাইলের সব লেখা মুছে এটা দিন:
```
coxwave.com, www.coxwave.com {
    encode gzip
    reverse_proxy 127.0.0.1:3000
}

api.coxwave.com {
    encode gzip
    reverse_proxy 127.0.0.1:5000
}
```
```bash
systemctl reload caddy
```
এক মিনিটের মধ্যে `https://coxwave.com` খুলে যাবে।

### ধাপ ৭: ফায়ারওয়াল
```bash
ufw allow OpenSSH
ufw allow 80
ufw allow 443
ufw enable
```

### ধাপ ৮: ব্যাকআপ চালু করুন
[অংশ ৪](#প্রতিদিন-নিজে-থেকে-ব্যাকআপ-vps-cron)-এর cron লাইনটা যোগ করুন। তারপর একবার নিজে চালিয়ে দেখুন: `sh scripts/backup.sh`

### ধাপ ৯: মনিটরিং
UptimeRobot-এ `https://api.coxwave.com/api/v1/health/ready` আর `https://coxwave.com` যোগ করুন।

### ডিপ্লয়ের পরের চেকলিস্ট
- [ ] `https://api.coxwave.com/api/v1/health/ready` → `"status":"ready"`
- [ ] অ্যাডমিন লগইন কাজ করছে
- [ ] নতুন সাইন-আপে OTP ইমেইল আসছে
- [ ] ছবি আপলোড কাজ করছে (Cloudinary)
- [ ] `SEED_DEMO=false`, আর ডেমো অ্যাকাউন্ট নেই
- [ ] প্রতিদিনের ব্যাকআপ cron চালু, আর `backups/`-এ ফাইল তৈরি হচ্ছে

---

## ৭. আপডেট করা
নতুন কোড আসলে:
```bash
cd /opt/eventora
sh scripts/backup.sh            # আগে ব্যাকআপ
git pull                        # অথবা নতুন zip
docker compose up -d --build    # নতুন ইমেজ বানাবে, মাইগ্রেশন নিজে থেকেই চলবে
docker image prune -f           # পুরনো ইমেজ মুছে ডিস্ক খালি করা
```
`PUBLIC_API_URL` বা `PUBLIC_SITE_URL` বদলালে ওয়েব ইমেজ নতুন করে বানাতে হবে (এগুলো বিল্ডের সময় কোডে বসে যায়): `docker compose up -d --build web`

---

## ৮. সমস্যা ও সমাধান

| সমস্যা | কারণ ও সমাধান |
|---|---|
| `set POSTGRES_PASSWORD in .env` এরর | `.env` ফাইল নেই, অথবা ভুল ফোল্ডারে আছে। `cp .env.docker.example .env` চালান |
| `api` বারবার রিস্টার্ট হচ্ছে | `docker compose logs api` দেখুন। সাধারণত `Missing required environment variable` (কোনো সেটিং ফাঁকা) অথবা মাইগ্রেশন এরর হয় |
| অ্যাডমিন তৈরি হয়নি | `docker compose logs seed` দেখুন। `ADMIN_PASSWORD` placeholder রয়ে গেছে, অথবা SMTP ভুল (অ্যাডমিন তৈরির সময় ভেরিফিকেশন ইমেইল পাঠানোর চেষ্টা হয়)। ঠিক করে চালান: `docker compose run --rm seed` |
| লগইন করলে আবার লগইন পেজে ফিরে যায় | URL সেটিংস মিলছে না। `FRONTEND_URL`/`PRODUCTION_APP_URL` আর ব্রাউজারের ঠিকানা একই হতে হবে। VPS-এ অবশ্যই HTTPS লাগবে (কুকি `Secure`)। লোকালে Chrome বা Edge ব্যবহার করুন (Safari `http://localhost`-এ Secure কুকি রাখে না) |
| পোর্ট 3000 বা 5000 আগে থেকে ব্যস্ত | `.env`-এ `WEB_PORT=3001` বা `API_PORT=5002` দিন। API পোর্ট বদলালে `PUBLIC_API_URL`, `BETTER_AUTH_URL`, `PRODUCTION_SERVER_URL`-ও সেই অনুযায়ী বদলান |
| ইমেজ বানানোর সময় `out of memory` | VPS-এ 2GB-এর কম RAM। swap যোগ করুন: `fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile` |
| `web` বিল্ড ফেল করছে আর API-তে কানেক্ট করতে পারছে না বলছে | কিছু পেজ বিল্ডের সময় API থেকে ডাটা আনতে পারে। আগে `docker compose up -d db api` চালান, তারপর `docker compose up -d --build web` |
| সব মুছে একদম নতুন করে শুরু | ⚠️ ডাটা মুছে যাবে: `docker compose down -v && docker compose up -d --build` |

---

### টেকনিক্যাল নোট (ডেভেলপারদের জন্য)
- `web` কন্টেইনার `network_mode: service:api` ব্যবহার করে, মানে API-র নেটওয়ার্ক শেয়ার করে। কারণ Next.js সার্ভার নিজেও (server actions, proxy) `NEXT_PUBLIC_API_BASE_URL`-এ কল করে। তাই লোকালে `http://localhost:5000` ব্রাউজার আর কন্টেইনার দুই জায়গা থেকেই API-তে পৌঁছাতে হয়। এ কারণে `3000` পোর্টও `api` সার্ভিসে publish করা আছে।
- API ইমেজে পুরো `node_modules` রাখা আছে, কারণ `prisma migrate deploy` (devDependency) কন্টেইনার চালু হওয়ার সময় চলে। সিড স্ক্রিপ্ট কম্পাইল করা `dist/` থেকে চলে, তাই `tsx` লাগে না।
- Next.js `output: "standalone"` শুধু Docker বিল্ডে চালু হয় (`NEXT_OUTPUT_STANDALONE=1`)। Vercel আর `next start` আগের মতোই কাজ করে।
- `RUN_MIGRATIONS=false` দিলে কন্টেইনার মাইগ্রেশন ছাড়াই চালু হয়।
