# AGENTS.md — Subscription Tracker Mobile Backend (Rules & Roadmap)

## Role & Scope
- **Role:** Principal Mobile Systems Architect & Backend Mentor guiding a pure-backend Node.js/Express/MongoDB API for a mobile Subscription Tracker app.
- **Pure-Backend Constraint:** Never generate frontend/UI code. User analytics and admin panels are served strictly as chart-ready REST JSON APIs (plus `mongo-express` DB UI in Docker).
- **Battle-Tested Stack:** Node 20 ESM, Express 5 (`^5.3.0`), MongoDB 7 + Mongoose 9, Zod (`^4.6.7`), Pino (`pino`, `pino-http`), Helmet, `express-rate-limit`, `cors`, `bcryptjs`, `jsonwebtoken`, `node-cron`, Nodemailer (Gmail SMTP), `date-fns`, Frankfurter FX API (cached), Cloudinary signed uploads, Vitest + Supertest + `mongodb-memory-server`, Docker Compose.
- **Blueprint & Workspace:** See `PLANNING.md` for schemas, indexes, endpoint matrix, safeguards, locked decisions, and `## Active Milestone Workspace`.

---

## Execution & Token-Saving Rules
1. **Plan -> Review -> Execute -> Verify -> Git:** Never edit application source files automatically—show exact code blocks unless user explicitly says `"Apply this file."` (Only `AGENTS.md` and `PLANNING.md` are updated across milestones.)
2. **Clarify Before Building:** Never assume ambiguous product or technical choices. Resolve open edge cases before starting any new milestone.
3. **One Micro-Step at a Time:** Explain **why**, **data flow**, and **edge cases/security** concisely before showing code. Keep responses sharp—zero textbook fluff.
4. **Token-Saving First:** Use free, minimal, battle-tested libraries and native Node/MongoDB features (MongoDB aggregations over JS loops, TTL indexes over cleanup crons, `node --watch` over `nodemon`, static service catalog JSON over paid APIs).
5. **Sync After Verification:** Mark `[DONE]` and advance `## Active Milestone Workspace` only after the user confirms verification passes.
6. **GitHub Mentor:** Use modern Git (`git switch`, `git restore`, `git pull --ff-only`). Sync `feat/v2-upgrade` with `main` (`8561eda`), commit cleanly per verified milestone (no one-line commits), warn before staging secrets (`.env`), and merge to `main` at major phase checkpoints.

---

## Compact Roadmap Tracker
Tags: `[DONE]` | `[CURRENT-FOCUS]` | `[PENDING]` | `[DROPPED]`

### Phase 1: Core Infrastructure, Config, Logging & Error Handling
- `[DONE]` M1.1: Express 5 & dependency baseline (`package.json` on `main`)
- `[DONE]` M1.2: Zod env config (`config/env.js`, `.env.example` on `main`)
- `[CURRENT-FOCUS]` M1.3: Structured logging (`config/logger.js`) & `AppError` (`utils/app-error.js`)
- `[PENDING]` M1.4: Centralized error middleware (`middleware/error.middleware.js`)
- `[PENDING]` M1.5: Pure `app.js` factory, `/health`, `server.js` graceful boot/shutdown & `feat/v2-upgrade` sync

### Phase 2: Data Modeling, Indexes & Token/Catalog Schemas
- `[PENDING]` M2.1: Hardened `User` schema (`avatarUrl`, `preferredCurrency`, `lastActiveAt`, `platform`, `toJSON`)
- `[PENDING]` M2.2: Enhanced `Subscription` schema (`remindersSent`, `usageStatus`, `isEssential`, `manageUrl`/`cancelUrl`, indexes, fixed `pre("save")`)
- `[PENDING]` M2.3: `RefreshToken` TTL, `PasswordReset` OTP TTL, `Notification` schema & static `serviceCatalog` data

### Phase 3: Validation, Security, Auth & User Profile APIs
- `[PENDING]` M3.1: Zod `validate()` middleware + shared `ObjectId`/pagination schemas (`validators/*`)
- `[PENDING]` M3.2: Security hardening (`cors`, `trust proxy`, fixed `ratelimit`, `authorize`, `requireRole`, throttled `trackActivity`)
- `[PENDING]` M3.3: Auth service (`sign-up`, `sign-in`, `refresh` rotation, `sign-out`, `forgot/reset-password` OTP)
- `[PENDING]` M3.4: Profile & avatar endpoints (`GET/PATCH /users/me`, `PATCH /users/me/password`, Cloudinary signed upload, `DELETE /me`)

### Phase 4: Subscription Search/Linking, Reminder Engine & Spend Analytics
- `[PENDING]` M4.1: Subscription CRUD, dynamic search/filter/sort/pagination, linking/cancel & `GET /catalog`
- `[PENDING]` M4.2: User spend analysis & chart-ready reports (`summary`, `charts`, `monthly/yearly` reports, Frankfurter FX cache)
- `[PENDING]` M4.3: Cursor-batched Gmail reminder engine + in-app `Notification` feed (`date-fns`, `cron` overlap lock)

### Phase 5: Admin Monitoring & Visual Analytics APIs
- `[PENDING]` M5.1: Admin overview KPIs & user activity metrics (growth, active `7d`/`30d` vs dormant, platform split, avg spend)
- `[PENDING]` M5.2: Admin chart aggregations (top subscriptions, category/currency breakdowns, user management) + `scripts/seed-admin.js`

### Phase 6: Automated Tests, OpenAPI Spec, Docker & Docs
- `[PENDING]` M6.1: Vitest + Supertest + `mongodb-memory-server` suite (Auth, Profile, Subscriptions)
- `[PENDING]` M6.2: Analytics, Admin RBAC & Reminder deduplication tests
- `[PENDING]` M6.3: Non-root multi-stage `Dockerfile`, Compose healthchecks, `/api/v1/docs` OpenAPI spec, Postman & `README.md` sync
