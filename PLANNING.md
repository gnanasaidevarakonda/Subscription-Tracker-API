# PLANNING.md — Subscription Tracker Mobile Backend Blueprint

> **State:** `main` at `8561eda` (PRs #7–#9 merged). `feat/v2-upgrade` at `6e4e836` (synced with `main`).
> **Mode:** Pure Backend REST API for Mobile Client + Admin Chart Analytics JSON. **Status: `[LOCKED - READY FOR PHASE 1 M1.3]`**

---

## 1. Completed Baseline (`main` `8561eda`) vs. Remaining Gaps

- **Completed on `main`:** Express `5.3.0`, Zod `4.6.7`, Pino `10.4.0`, `pino-http`, `cors`, `node --watch` (`package.json`); `config/env.js` fail-fast validation; `ADMIN_kEY` removed from `signUp`; single-doc transaction & password leak fixed in `signUp`; 16-endpoint `postman/` suite; `mongo-express` local DB browser in `docker-compose.yml`.
- **Remaining Gaps to Resolve in v2:**
  - *Infra:* Finish `config/logger.js`, add `AppError`, refactor `errorMiddleware`, split `app.js` / `server.js` with `/health`, `cors()`, `trust proxy`, graceful shutdown, and fix `ratelimit` (`success: false` on `429`).
  - *Auth & Profile:* Refresh token rotation + revocation, Gmail 6-digit OTP `forgot/reset-password`, `GET/PATCH /users/me`, authenticated password change, Cloudinary signed avatar upload.
  - *Subscriptions & Reminders:* Fix `remindersSchema` -> `remindersSent`, fix `pre("save")` overwriting `canceled` -> `expired`, replace `30`/`365` days with `date-fns`, stop `Object.assign` mass assignment, add search/filter/sort/pagination, add `usageStatus`/`isEssential`/`manageUrl`/`cancelUrl`, add service catalog, cursor-batch cron, and persist in-app `Notification` records.
  - *Spend & Admin Analytics:* Multi-currency FX normalization (`preferredCurrency`), user spend summary/charts/monthly+annual reports, admin overview/charts (active users `lastActiveAt`, platform split, top subscriptions, avg spend/user), and `scripts/seed-admin.js`.
  - *Quality & Ops:* Vitest + Supertest + `mongodb-memory-server` tests, OpenAPI 3.1 spec (`/api/v1/docs`), non-root multi-stage `Dockerfile`, Compose `mongo` healthcheck.

---

## 2. Target Architecture & Folder Map

```text
├── config/          env.js, logger.js, cron.js, nodemailer.js, cloudinary.js, openapi.js
├── data/            service-catalog.json (free static catalog: icons, URLs, categories)
├── database/        mongodb.js (connect + disconnect)
├── validators/      auth, user, subscription, analytics, notification, admin (Zod v4)
├── middleware/      auth (authorize, requireRole, trackActivity), validate, ratelimit, error
├── models/          user, subscription, refreshToken, passwordReset, notification
├── services/        auth, user, subscription, analytics, admin, reminder, email, fx, catalog
├── controllers/     thin async HTTP adapters (req.validated -> service -> res)
├── routes/          auth, user, subscription, analytics, notification, admin
├── scripts/         seed-admin.js, migrate-reminders.js
├── utils/           app-error.js, pagination.js, escape-html.js
├── tests/           setup.js (MMS), auth, user, subscription, analytics, admin, reminder
├── app.js / server.js / Dockerfile / docker-compose.yml / package.json
```

**Request Pipeline:** `trust proxy -> helmet -> cors -> pino-http -> json(16kb) -> cookieParser -> globalLimiter -> validate(Zod -> req.validated) -> authorize -> trackActivity(15m throttle) -> requireRole -> controller -> service -> Mongoose(indexed) -> errorMiddleware`.

---

## 3. Battle-Tested Tooling & Safeguards

- **Core Stack:** Express 5 (`^5.3.0`), Mongoose 9 (`^9.9.4`), Zod (`^4.6.7`), Pino (`pino`, `pino-http`), Helmet, `express-rate-limit`, `cors`, `bcryptjs`, `jsonwebtoken`, `date-fns` (drop `dayjs` in M4.3), `node-cron`, Nodemailer.
- **Avatar Uploads (Cloudinary Free Tier):** Backend generates signed upload params (`timestamp`, `folder`, `signature` via `node:crypto` + `CLOUDINARY_*` keys—no heavy SDK needed or lightweight signed URL). Mobile uploads directly to Cloudinary; backend saves `avatarUrl` + `avatarPublicId`. Optional in `env.js` so local/tests boot without Cloudinary keys.
- **FX Rates (`api.frankfurter.app`):** Free ECB JSON (`USD`, `GBP`, `INR`, `EUR`) cached 24h in memory with hardcoded fallback rates so analytics never fail offline.
- **Gmail Quota Guard:** Wrap `nodemailer` behind `email.service.js` (`sendMail({ to, subject, text, html })`) so swapping to Resend/Brevo free tier later is a 1-file change. Escape HTML in email bodies.
- **Activity Tracking Without Write Storms:** `trackActivity` updates `User.lastActiveAt` only when missing or older than 15 minutes (fire-and-forget non-blocking update).

---

## 4. Schemas & MongoDB Indexes

1. **`User` (`models/user.model.js`):**
   - Fields: `name`, `email` (`unique`), `password` (`select: false`), `role` (`"user"|"admin"`, default `"user"`), `avatarUrl`, `avatarPublicId`, `preferredCurrency` (`"USD"|"GBP"|"INR"|"EUR"`, default `"INR"`), `timezone` (`"Asia/Kolkata"`), `lastActiveAt` (`Date`), `lastPlatform` (`"ios"|"android"|"web"|"unknown"`), `appVersion`, `isActive` (`true`).
   - Hooks/Methods: `toJSON` / `toObject` transform strips `password` and `__v`.
   - Indexes: `{ email: 1 }` unique, `{ createdAt: -1 }`, `{ lastActiveAt: -1 }`.
2. **`RefreshToken` (`models/refreshToken.model.js`):**
   - Fields: `user` (ObjectId ref `User`), `tokenHash` (SHA-256 hex, unique), `deviceInfo`, `expiresAt` (`Date`), `revokedAt` (`Date|null`), `replacedByHash`.
   - Indexes: `{ user: 1, revokedAt: 1 }`, `{ expiresAt: 1 }` with `expireAfterSeconds: 0` (Mongo TTL auto-cleanup).
3. **`PasswordReset` (`models/passwordReset.model.js`):**
   - Fields: `email` (indexed), `otpHash` (SHA-256), `attempts` (`0`, max `5`), `expiresAt` (10m TTL `expireAfterSeconds: 0`), `usedAt`.
4. **`Subscription` (`models/subscription.model.js`):**
   - Fields: `user` (ObjectId ref `User`), `name`, `providerSlug`, `price` (`min: 0`), `currency` (`USD|GBP|INR|EUR`), `frequency` (`daily|weekly|monthly|yearly`), `category` (`Entertainment|Education|Productivity|Health & Fitness|Food|Other` — normalize `"food"`), `paymentMethod` (`Credit Card|Debit Card|PayPal|Bank Transfer|UPI|Other`), `status` (`active|paused|canceled|expired`), `usageStatus` (`active_use|rarely_used|unused`, default `"active_use"`), `isEssential` (`Boolean`, default `false`), `startDate` (future dates allowed), `renewalDate`, `reminderDays` (`[Number]`, default `[7, 3, 1]`), `remindersSent` (`[Number]`, default `[]`), `manageUrl`, `cancelUrl`, `notes`, `canceledAt`, `cancelReason`.
   - `pre("save")`: Compute `renewalDate` via `date-fns` (`addDays`/`addWeeks`/`addMonths`/`addYears`) when unset; flip `status = "expired"` **only** when `this.status === "active" && this.renewalDate < new Date()`.
   - Indexes: `{ user: 1, status: 1, renewalDate: 1 }`, `{ status: 1, renewalDate: 1 }`, `{ user: 1, category: 1 }`, `{ providerSlug: 1 }`.
5. **`Notification` (`models/notification.model.js`):**
   - Fields: `user` (ref `User`), `subscription` (ref `Subscription`), `type` (`"renewal_reminder"|"system"`), `title`, `message`, `daysBefore`, `channel` (`"email"|"in_app"`), `readAt` (`Date|null`), `expiresAt` (optional 90d TTL).
   - Indexes: `{ user: 1, readAt: 1, createdAt: -1 }`.

---

## 5. Complete Pure-Backend API Contract

- **Health & Docs:** `GET /health` (`dbState`, `uptime`), `GET /api/v1/docs.json`, `GET /api/v1/docs` (dev/staging Swagger UI).
- **Auth (`/api/v1/auth`):**
  - `POST /sign-up` -> creates `user`, returns `{ accessToken, refreshToken, user }`
  - `POST /sign-in` -> verifies creds, captures `X-App-Platform`/`X-App-Version`, updates `lastActiveAt`, issues `{ accessToken, refreshToken, user }`
  - `POST /refresh` -> verifies + rotates `refreshToken` (revokes whole user family on reuse)
  - `POST /sign-out` -> revokes provided `refreshToken` (or all sessions with `?all=true`)
  - `POST /forgot-password` -> emails 6-digit OTP (always `200` anti-enumeration)
  - `POST /reset-password` -> verifies OTP (max 5 tries), hashes new password, revokes all refresh tokens
- **Profile (`/api/v1/users` — `authorize`):**
  - `GET /me`, `PATCH /me` (`name`, `preferredCurrency`, `timezone`), `PATCH /me/password` (verifies `currentPassword`), `POST /me/avatar-signature` (returns Cloudinary signed params), `PATCH /me/avatar` (saves `avatarUrl`, `avatarPublicId`), `DELETE /me` (deletes subscriptions, tokens, notifications, user)
  - Keep legacy owner/admin `GET /:id`, `PUT /:id`, `DELETE /:id` compatible where needed; `GET /` moved/aliased under admin RBAC.
- **Subscriptions (`/api/v1/subscriptions` — `authorize`):**
  - `GET /catalog` (public or authed list from `data/service-catalog.json` with `manageUrl`/`cancelUrl`/icons)
  - `POST /` (explicit DTO allowlist, auto-fills catalog URLs if `providerSlug` provided, runs immediate reminder check if within window)
  - `GET /` (user's own subscriptions paginated + `?search=&status=&category=&frequency=&usageStatus=&isEssential=&sortBy=&order=&page=1&limit=20`)
  - `GET /upcoming-renewals?days=7`
  - `GET /user/:id` (self or admin, paginated), `GET /:id` (owner or admin), `PUT|PATCH /:id` (allowlisted fields only; recalculates `renewalDate` on `frequency`/`startDate` change), `PUT /:id/cancel` (sets `canceled`, `canceledAt`, `cancelReason`), `DELETE /:id`
- **User Spend Analytics (`/api/v1/analytics` — `authorize`):**
  - `GET /summary` -> `{ preferredCurrency, totals: { activeCount, pausedCount, canceledCount, expiredCount, monthlySpend, annualSpend, essentialMonthlySpend, wastedMonthlySpend, unusedCount }, upcoming7dTotal, upcoming30dTotal }`
  - `GET /charts` -> `{ byCategory: [{ label, amount, percentage, count }], byUsage: [...], byPaymentMethod: [...], byFrequency: [...] }`
  - `GET /reports?period=monthly|yearly&year=2026` -> 12-month bar/line series + yearly breakdown + optional `?format=csv`
- **Notifications (`/api/v1/notifications` — `authorize`):**
  - `GET /` (paginated + `unreadCount`), `PATCH /:id/read`, `PATCH /read-all`
- **Admin Monitoring (`/api/v1/admin` — `authorize` + `requireRole("admin")`):**
  - `GET /overview` -> `{ users: { total, active7d, active30d, dormant, newLast30d }, subscriptions: { totalActive, avgPerUser }, spend: { totalMonthlyPlatform, avgMonthlyPerUser, avgPerSubscription, currency } }`
  - `GET /charts?range=30d|12m` -> `{ userGrowth: [...], platformSplit: [...], topSubscriptions: [...], categoryBreakdown: [...], currencyDistribution: [...] }`
  - `GET /users` (paginated + search + status filter), `PATCH /users/:id/status` (`isActive` toggle), `GET /subscriptions` (paginated + filterable)

---

## 6. Execution Phases & Milestones

- **Phase 1 (Core Infra):** `[DONE]` M1.1, `[DONE]` M1.2 -> **M1.3** (`config/logger.js`, `utils/app-error.js`) -> **M1.4** (`middleware/error.middleware.js`) -> **M1.5** (`database/mongodb.js`, pure `app.js` + `/health`, `server.js` graceful shutdown, `feat/v2-upgrade` sync).
- **Phase 2 (Models & Indexes):** **M2.1** (`User` schema + transforms) -> **M2.2** (`Subscription` schema + indexes + `date-fns` `pre("save")` + `scripts/migrate-reminders.js`) -> **M2.3** (`RefreshToken`, `PasswordReset`, `Notification`, `data/service-catalog.json`).
- **Phase 3 (Security, Auth & Profile):** **M3.1** (`validate.middleware.js` + `validators/*`) -> **M3.2** (`ratelimit` fix, `cors`, `trust proxy`, `requireRole`, `trackActivity`) -> **M3.3** (`auth.service.js` rotation + OTP reset) -> **M3.4** (`user.service.js` `/me`, password change, Cloudinary avatar flow).
- **Phase 4 (Subscriptions, Analytics & Reminders):** **M4.1** (`subscription.service.js` search/filter/paginate/linking/catalog) -> **M4.2** (`fx.service.js` + `analytics.service.js` aggregations & chart reports) -> **M4.3** (`reminder.service.js` cursor + `Notification` persistence + `email.service.js` + `cron.js` lock + drop `dayjs`).
- **Phase 5 (Admin Panel APIs):** **M5.1** (`admin.service.js` overview KPIs & activity metrics) -> **M5.2** (admin chart aggregations, user management, `scripts/seed-admin.js`).
- **Phase 6 (Tests, OpenAPI, Docker & Docs):** **M6.1–M6.2** (Vitest + Supertest + `mongodb-memory-server` covering auth, profile, subscriptions, mass-assignment, analytics, admin RBAC, reminder dedupe) -> **M6.3** (non-root multi-stage `Dockerfile`, Compose `mongo` healthcheck, `/api/v1/docs` OpenAPI spec, Postman & `README.md` sync).

---

## 7. Locked Product & Architecture Decisions

1. **Avatar Upload:** Cloudinary free-tier signed upload (`POST /users/me/avatar-signature` + `PATCH /users/me/avatar`); keys optional in `config/env.js`.
2. **Password Recovery:** 6-digit hashed OTP via Gmail (`POST /auth/forgot-password`, `/reset-password`, 10m TTL, max 5 attempts) + authenticated `PATCH /users/me/password`.
3. **Link & Cancel:** Curated free static `data/service-catalog.json` (`GET /subscriptions/catalog`) + `manageUrl`/`cancelUrl` deep links + in-app `canceled` lifecycle.
4. **Multi-Currency Spend:** Normalize to user's `preferredCurrency` (`INR` default) via cached Frankfurter ECB FX API (`24h` TTL) + static fallback map.
5. **Notifications:** Gmail SMTP alerts + persistent in-app `Notification` collection (`GET /notifications`, mark read).
6. **Active User Tracking:** `User.lastActiveAt` (15m throttled middleware) + `X-App-Platform` / `X-App-Version` headers.
7. **API Docs:** OpenAPI 3.1 JSON (`/api/v1/docs.json`) + Swagger UI (`/api/v1/docs`) + updated Postman suite.

---

## Active Milestone Workspace

### `[CURRENT-FOCUS]` Milestone 1.3: Structured Logging (`config/logger.js`) & `AppError` (`utils/app-error.js`)

- **Pre-Step (Git Sync):** Run `git merge main` on `feat/v2-upgrade` (`713e2b0` -> merge `8561eda` so PR #8 & PR #9 are included; resolve `.env.example` cleanly keeping both `MONGO_EXPRESS_*` and `LOG_LEVEL`).
- **Step 1 — Finish `config/logger.js`:** Fix draft from `713e2b0` (remove unused `timeStamp`, fix `pino.stdTimeFunctions.isoTime`, fix `res.headers['set-cookie']`, add `NODE_ENV === "development"` `pino-pretty` transport, export `httpLogger` with `genReqId` & `/health` ignore).
- **Step 2 — Create `utils/app-error.js`:** Export `AppError(message, statusCode, { code, details } = {})` with `isOperational = true` and `Error.captureStackTrace`.
- **Verification Criteria:**
  - `config/logger.js` logs pretty output with `[REDACTED]` secrets in `development` and single-line JSON in `production`.
  - `new AppError("Not found", 404, { code: "NOT_FOUND" })` preserves `statusCode`, `code`, `isOperational`, and stack trace.
