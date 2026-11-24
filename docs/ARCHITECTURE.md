# BusinessFlow AI — Architecture Overview (Phase 1 MVP)

## Architectural Pattern
BusinessFlow AI is built as a **Modular Monolith** following a **Modular MVC (Model–View–Controller) Architecture with a Service Layer**.

- **Frontend (`client/src`)**: React 19 + TypeScript + Vite SPA using Tailwind CSS, React Router, TanStack Query, React Hook Form, and Zod.
- **Backend (`server/src`)**: Node.js + Express.js + TypeScript REST API versioned under `/api/v1`, organized into independent feature modules (`auth`, `users`, `businesses`, `customers`, `enquiries`, `tasks`, `follow-ups`, `activity`, `dashboard`, `settings`).
- **Database (`prisma/`)**: PostgreSQL accessed strictly through Prisma ORM with relational constraints, composite workspace indexes, and Decimal(14,2) monetary precision.

## Separation of Responsibilities
1. **Model Layer (`prisma/schema.prisma`)**: Entities, primary/foreign keys, enums, constraints, and indexes.
2. **Route Layer (`*.routes.ts`)**: Express route definitions attaching authentication, workspace authorization, rate limiters, and Zod validation middleware.
3. **Controller Layer (`*.controller.ts`)**: Thin HTTP adapters extracting validated inputs, invoking services, and returning uniform JSON envelopes.
4. **Service Layer (`*.service.ts`)**: Business rules, workspace scoping (`businessId`), transaction coordination, and activity logging.
5. **Validation Layer (`*.validation.ts`)**: Zod schemas for params, queries, and bodies.
6. **Middleware Layer (`server/src/middleware/`)**: Auth, workspace isolation, request validation, rate limiting, Helmet security headers, and centralized error handling.

## Multi-Tenant Workspace Isolation & Phase 1 Scope
- Phase 1 uses a **single-owner workspace model**: each registered user owns one `Business` workspace via `BusinessMember (role = OWNER)`.
- Every business-owned entity (`Customer`, `Enquiry`, `Task`, `FollowUp`, `ActivityEvent`) stores a required `business_id` foreign key and composite indexes starting with `business_id`.
- Every protected service query and mutation scopes strictly by the authenticated user's `businessId` on the server.
- Monetary values store both `estimated_value` (`Decimal(14,2)`) and `currency` (`CurrencyCode`), and dashboard summaries group totals by currency rather than mixing currencies.

## Security Hardening Controls
- **Session Cookies (`bf_session`):** Signed, HTTP-only cookies using `SESSION_SECRET` (`>= 32` chars). `COOKIE_SAME_SITE` defaults to `lax`, and production startup requires `COOKIE_SECURE=true` as well as an `https://` `APP_URL`. `COOKIE_SAME_SITE=none` always requires `COOKIE_SECURE=true`.
- **Rate Limiting:** General `/api/v1` endpoints allow `120` requests per minute per IP (`apiRateLimiter`), `/register` and `/login` allow `20` requests per 15 minutes (`authRateLimiter`), `/resend-verification` allows `5` requests per 15 minutes (`resendVerificationRateLimiter`), and `GET /api/v1/auth/verify-email` enforces a dedicated `10` requests per 15 minutes limit (`verifyEmailRateLimiter`)—accommodating normal user retries and email security scanners while throttling token-probing attempts without leaking token existence.
- **Content Security Policy (CSP):** Disabled in development (`NODE_ENV !== 'production'`) to keep Vite's dev middleware functional, and strictly enforced via Helmet in production (`default-src 'self'`, `script-src 'self'`, `style-src 'self'`, `connect-src 'self'`, `object-src 'none'`, no `'unsafe-eval'`, no `'unsafe-inline'`, no wildcards).
- **Non-Blocking Verification & Welcome Email Dispatch:** `GET /api/v1/auth/verify-email` commits email verification inside a transaction and returns `{ verified: true, emailVerifiedAt }` immediately while triggering welcome-email delivery asynchronously post-commit (matching `/register` and `/login` recovery behavior without delaying the HTTP response or overstating delivery).

## Session & Token Retention (Current vs. Future Operations)
- **Current Implemented Behavior:** Authentication `sessions` (7-day TTL) and `email_verification_tokens` (24-hour TTL) are stored only as HMAC-SHA256 hashes (`token_hash`). Revoked, used, and expired rows are rejected at runtime and cannot authenticate or verify, while those historical rows currently remain in PostgreSQL (`sessions_expires_at_idx` and `email_verification_tokens_expires_at_idx` are already provisioned to index future cleanup scans).
- **Recommended Future Cleanup (Not Yet Implemented):** When operational volume grows, schedule a periodic bounded-batch cleanup job (for example, `30 days` post-expiry/revocation/use) rather than unbounded deletes. Detailed retention rules and operational criteria are documented in `docs/DATABASE_SETUP.md`.

