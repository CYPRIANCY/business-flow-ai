# PostgreSQL & Prisma Setup Guide (Supabase Free Tier)

BusinessFlow AI uses **PostgreSQL** with **Prisma ORM (v6)** configured via `url = env("DATABASE_URL")` in `prisma/schema.prisma`.

## 1. Supabase Connection Configuration
In your Supabase Dashboard, click **Connect** (top bar) -> **Connection String** -> select **Method: Session pooler**:
- **Use Session Pooler (port `5432`) for `DATABASE_URL`:**
  ```text
  postgresql://postgres.<PROJECT_REF>:<PASSWORD>@aws-0-<REGION>.pooler.supabase.com:5432/postgres
  ```
- **Why Session Pooler instead of Direct Connection?**
  Supabase Direct connections (`db.<PROJECT_REF>.supabase.co:5432`) default to IPv6 unless you enable the paid IPv4 add-on. The **Session Pooler** works over IPv4, supports Prisma prepared statements, and supports `prisma migrate deploy`—so a separate `DIRECT_URL` is **not** required.
- **`TEST_DATABASE_URL`:** Optional. Leave unset or empty during initial setup. Do not run destructive integration tests against a database holding real agency records.

## 2. Generate `SESSION_SECRET`
Generate a cryptographically random 32+ character string locally:
```bash
openssl rand -hex 32
```

## 3. Apply Migrations Safely (Non-Destructive)
Once `DATABASE_URL` is set in your environment / `.env`:
```bash
# Verify schema and migration state
npx prisma validate
npx prisma migrate status

# Apply committed migrations without dropping or resetting data
npx prisma migrate deploy
```

Expected tables created across migrations `0001_init`, `0002_enquiry_value_check`, and `0003_add_auth_sessions_email_verification`:
1. `businesses`
2. `users`
3. `sessions`
4. `email_verification_tokens`
5. `business_members`
6. `customers`
7. `enquiries` (with `enquiries_estimated_value_non_negative` CHECK constraint)
8. `tasks`
9. `follow_ups`
10. `activity_events`
*(Plus Prisma's internal `_prisma_migrations` tracking table.)*

## 4. Session & Verification Token Retention Strategy

> **Important Status Note:** Automated database cleanup is **NOT currently implemented** in the application. The cleanup strategy below is a **recommended future operational procedure** when sustained production volume warrants periodic pruning.

### Current Implemented Behavior
- **Sessions (`sessions` table):**
  - Session lifetime is **7 days** from issuance (`expires_at`).
  - Raw session tokens are never stored; only HMAC-SHA256 hashes (`token_hash`) are persisted.
  - Revoked sessions (`revoked_at IS NOT NULL`) and expired sessions (`expires_at <= NOW()`) are strictly rejected during authentication and cannot access protected endpoints.
  - Expired and revoked session rows currently remain in PostgreSQL after becoming invalid.
- **Email Verification Tokens (`email_verification_tokens` table):**
  - Verification token lifetime is **24 hours** from issuance (`expires_at`).
  - Raw tokens are never stored; only HMAC-SHA256 hashes (`token_hash`) are persisted.
  - Tokens are **single-use** (`used_at` set atomically on verification; older unused tokens for the user are marked `revoked_at`).
  - Used, revoked, and expired token rows currently remain in PostgreSQL after becoming unusable.
- **Purpose of Existing Expiry Indexes:**
  - `sessions_expires_at_idx` (`sessions("expires_at")`) and `email_verification_tokens_expires_at_idx` (`email_verification_tokens("expires_at")`) enable future index-backed range scans over expired records without sequential table scans or disrupting hot-path `token_hash` unique lookups.

### Recommended Future Cleanup Strategy (Operational Guidance)
When ready to introduce scheduled maintenance (for example, an external scheduled runner or off-peak maintenance job), follow these safeguards:
1. **Practical Retention Window (`30 days`):** Retain expired, revoked, and used records for **30 days** past their `expires_at`, `revoked_at`, or `used_at` timestamp before deletion. A 30-day buffer bounds table growth while providing safe margin for clock skew, support diagnostics (verifying whether a user's link expired vs. was superseded), and short-term security audit forensics.
2. **Preserve Active Records Strictly:**
   - **Never** delete active, unexpired, unrevoked sessions (`revoked_at IS NULL AND expires_at > NOW()`).
   - **Never** delete valid, unused, unrevoked, unexpired verification tokens (`used_at IS NULL AND revoked_at IS NULL AND expires_at > NOW()`).
3. **Bounded Batches Only:** Delete in small, bounded batches (e.g., `1,000`–`5,000` primary-key IDs per statement using `ORDER BY expires_at ASC LIMIT ...`) with short pauses between batches rather than an unbounded `DELETE` across millions of rows.
4. **Indexed Conditions & Minimal Locking:** Drive primary-batch selection via the indexed `expires_at < NOW() - INTERVAL '30 days'` predicate so PostgreSQL avoids full-table scans, long-running transactions, or lock contention against live logins. (If revoked-but-not-yet-expired volume grows significantly, evaluate adding an index on `revoked_at` before pruning early-revoked rows.)
5. **Periodic Off-Peak Scheduling:** Run on a predictable cadence (for example, once daily during low-traffic hours in `Africa/Lagos`).
6. **Privacy-Safe Monitoring & Logging:** Log only operational metrics—table name, batch count, total rows deleted, cutoff timestamp, and execution duration—and **never** log token hashes, user IDs, email addresses, IP addresses, or database credentials.

