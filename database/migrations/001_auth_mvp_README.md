# Authentication MVP migration 001

## Status and scope

Manual scripts only. No startup runner, Flyway or Liquibase is installed. Nothing in Maven executes these scripts.
Do not run on the real database during the audit/design phase. Read-only audit on 2026-09-21 found MySQL 8.0.33,
InnoDB, 3 GOOGLE users (1 ADMIN, 2 USER), all legacy passwords NULL, and `otp_tokens` empty. There were no
missing/blank emails or Firebase UIDs, overlong identities, normalized-email/UID duplicate groups, unexpected
roles/providers, or email values needing normalization. Recheck everything with writers stopped before execution;
these counts are evidence for this design, not assumptions in application code.

This remains migration `001_auth_mvp`: it is not applied to `min_embroidery`, and it is the schema foundation that
canonical auth requires. `002_payment_status` is reserved by the untouched `wip-payment3-backend` stash. Do not
rename, pop, drop, or edit that stash, and do not create a second migration numbered 002.

## Compatibility modes

Default mode loads META-INF/legacy-auth-orm.xml. New User fields are transient there; the existing users schema
and Firebase response remain usable. OTP and AuthUserRepository are intentionally absent in default mode.
UserRepository remains available for all existing services. Do not interpret the in-memory default status/version
in legacy mode as persisted security state. Version enforcement, new JWT lifetime and logout are not implemented yet.

The auth-mvp profile removes the legacy XML mapping and enables the new-schema repositories. Use it ONLY with
an explicitly migrated test/copy database. ddl-auto remains validate in both production configurations.
Do not enable this profile against the old database. The full auth cutover is a later task; pending Google users
become ACTIVE and receive `email_verified_at` only after canonical Google login verifies a current, non-revoked
Firebase token whose provider is `google.com`, whose email is verified, and whose UID/email match the stored identity.

## Exact schema delta to canonical auth

`users`: rename nullable `password varchar(255)` to nullable `password_hash varchar(255)`; extend
`auth_provider enum('PHONE','GOOGLE')` to `enum('PHONE','GOOGLE','LOCAL')`; add non-null
`status enum('PENDING_VERIFICATION','ACTIVE','DISABLED') default 'PENDING_VERIFICATION'`, nullable
`email_verified_at datetime(6)`, non-null `token_version bigint default 0`, and non-null `updated_at datetime(6)`.
Existing primary key, unique single-column indexes on `email` and `firebase_uid`, role enum/default, timestamps,
and seven inbound foreign keys are preserved.

`otp_tokens`: because the table is empty, replace plaintext `code`, nullable `used`, and `expired_at` with
`purpose enum('VERIFY_EMAIL','RESET_PASSWORD')`, `code_hash varchar(64) ascii_bin`, non-null `attempt_count int`
default 0, non-null `created_at datetime(6)`, renamed non-null `expires_at datetime(6)`, and nullable
`consumed_at datetime(6)`. Replace the old email-only index with
`idx_otp_email_purpose_created(email,purpose,created_at,id)`. Any OTP row, trigger, or inbound OTP FK stops the
migration rather than guessing purpose or reusing plaintext codes.

## Backfill semantics

- Preserve IDs, roles, Firebase UIDs, providers, creation timestamps, references, FK rules, and auto increment.
- Normalize email only after proving the normalization creates no collision. Never merge accounts automatically.
- Existing rows start `PENDING_VERIFICATION`, `email_verified_at=NULL`, and `token_version=0`.
- Existing Google email strings are not proof of current Firebase verification. Canonical Google reauthentication
  supplies that proof and activates the matching account. No ADMIN or USER is privileged by the backfill rule.
- Rename `password` only when every value is NULL. A non-NULL value stops for format/provenance review; it is never
  relabeled as a trusted password hash. Existing Google accounts remain `password_hash=NULL`.
- Set `updated_at` to the UTC migration instant because historical last-update time is unknown. Do not copy
  `created_at` and present it as an observed update time.
- Preserve GOOGLE. Any PHONE/non-Google account, missing/blank email or UID, UID over 128 characters, invalid name,
  unexpected role/provider, or duplicate identity stops for a separate reviewed transition rule. Never infer LOCAL
  merely from an email or password-shaped value.

## Local configuration

Run Maven/application from minembroidery-backend. Optional config/application-local.properties is ignored by Git.
A private compatibility copy was created without changing the existing secret values. Environment variables override
its values. Files are owner-readable only. A new checkout must provision its own private config from
src/main/resources/application-example.properties or environment variables.

Environment variables: DB_URL, DB_USERNAME, DB_PASSWORD, JWT_SECRET, FIREBASE_CREDENTIALS_PATH (file: URI),
OTP_HMAC_SECRET, AUTH_EMAIL_ENABLED, SMTP_FROM/HOST/PORT/USERNAME/PASSWORD, AUTH_JWT_TTL_SECONDS,
AUTH_JWT_ISSUER, AUTH_JWT_AUDIENCE, GHTK_API_TOKEN, GHTK_PICK_PROVINCE, GHTK_PICK_DISTRICT, VIETQR_BANK_ID,
VIETQR_ACCOUNT_NO, VIETQR_ACCOUNT_NAME. Legacy `JWT_EXPIRATION_MS` remains relevant only before cutover.
Canonical mail remains off unless `AUTH_EMAIL_ENABLED=true`; rehearsal must use a sandbox sender.

JWT signing secret and GHTK token previously existed in a tracked file: rotate both before deployment/cutover.
Git history is not rewritten by this step. Check past distribution of service account/JARs and rotate the Firebase
private key if exposed. No claim is made that the old key was committed. The original ignored service-account
file is retained to avoid deleting user data, but Maven excludes it and runtime reads the private external copy.
Bank account fields are externalized configuration, not treated as authentication secrets.

## Canonical password policy

At least 8 Unicode code points, at least one letter and one digit; do not trim; at most 72 UTF-8 bytes for BCrypt.
Reject embedded NUL. Registration, local login and reset enforce the applicable validation/eligibility rules.
DelegatingPasswordEncoder writes `{bcrypt}` hashes. Tests verify whitespace is significant.

## Preconditions

1. Stop application writers. Take encrypted/access-controlled schema and data backup; rehearse restore on a copy.
2. Run 001_auth_mvp_preflight.sql. Inspect columns, indexes and all seven FK definitions.
3. Verify all existing passwords are NULL. Non-NULL (even empty) stops migration: never infer hash format.
4. Resolve normalized email collisions manually with the owner; never merge accounts or change identity automatically.
5. PHONE/non-Google accounts or missing/overlong Firebase UID require a separately reviewed transition; migration stops.
6. Missing/blank email stops migration and is never fabricated. Canonical Google login deliberately refuses to repair
   or relink an incomplete stored identity. Never mark email verified just because an email string exists.
7. Verify existing ADMIN Google access before planning actual cutover. Keep its ID, role and firebase_uid.
8. otp_tokens must be empty. If not, STOP. Separately approve renaming the old table to a restricted archive and
   creating the new table. Old OTPs must never be reused or assigned a guessed purpose. Archive retention/deletion
   requires explicit handling; these scripts never delete legacy OTP rows.
9. No triggers on users/otp_tokens or FKs referencing otp_tokens; verify no concurrent schema changes.

## Test/copy execution only, until separately approved

Use a mysql client connected explicitly to the TEST database, not application connection defaults.
Do not use --force. Keep one connection open so verification can compare temporary snapshots.

```sql
SOURCE database/migrations/001_auth_mvp_preflight.sql;
SET @auth_mvp_confirmation = 'MIGRATE_AUTH_MVP';
SET @auth_mvp_database = 'YOUR_EXPLICIT_TEST_DATABASE';
SOURCE database/migrations/001_auth_mvp.sql;
SOURCE database/migrations/001_auth_mvp_verify.sql;
```

Scripts create temporary before/after snapshots containing identity data and FK references; they never print those
values. Do not export snapshots to Git. A full backup is still required: snapshots disappear when the connection closes.
The guard procedures require CREATE ROUTINE privileges; failure stops the run. On an error a procedure may remain:
inspect the exact failure and schema before removing the named procedure. Do not blindly rerun or continue.

The migration updates users in place, renames only the unused password column, appends LOCAL provider, normalizes
email, adds pending status/version metadata and updates the empty OTP schema. No user is inserted/deleted; id, role,
firebase_uid, created_at, provider and referring rows are unchanged. All old JWTs will be invalidated only at the later
JWT cutover, not by this foundation step.

## Canonical cutover gates

Do not point default runtime at canonical auth until a fresh disposable-copy rehearsal passes: migration/verify in one
connection, Hibernate `validate`, focused auth/security/account tests, and every manual flow in the rehearsal plan.
Production configuration must have a strong JWT secret, distinct strong OTP HMAC secret, correct Firebase project,
working SMTP policy, correct issuer/audience/TTL and allowed frontend origin. The current ADMIN must successfully
reauthenticate on the copy and retain ADMIN authorization; both USER rows must remain USER. Confirm restore timing,
maintenance/write freeze, observability and an explicit rollback decision before separately authorizing real migration.

After the real schema migration and canonical runtime cutover, remove the legacy ORM mapping and profile split only
after confirming no deployment can start without `auth-mvp`, no client depends on the legacy `{token,...}` envelope,
legacy JWTs are rejected, canonical `/users/me` GET/PATCH and revoking logout are live, and rollback no longer targets
the legacy runtime. The removable code set is documented in the rehearsal plan; nothing is removed in this phase.

## Verification and rollback

Verification compares exact IDs, binary UID/role, creation timestamps, normalized emails, every row ID/user_id pair
for orders, addresses, carts, reviews, chat_messages, chatbot_conversations, user_behavior_logs; it also checks FK rules,
auto_increment and backfill values. Run Hibernate validate with auth-mvp on the test copy afterward.

MySQL ALTER TABLE implicitly commits. ROLLBACK does not undo DDL. If a step fails, keep writers stopped, inspect and
restore the rehearsed backup or apply a reviewed forward recovery. Never drop auth columns containing new data as a
shortcut rollback. Do not disable foreign_key_checks. A partial/already applied migration deliberately refuses rerun.

## Tests

./mvnw test uses H2 memory databases and mocked Firebase. Test resources never import private config.
These tests validate mapping/repositories/security/errors; H2 is not evidence that MySQL migration SQL was executed.
Only a separately isolated MySQL test instance/copy may be used for migration rehearsal.


## Historical Step 2.5 MySQL rehearsal (2026-09-17)

Completed on local MySQL 8.0.33 using an isolated database `auth_mvp_test_20260917_9fbc19`.
A dedicated `auth25_*` account has privileges only on that test database. The current database was read using
single-transaction, non-locking mysqldump; schema/data were imported to the test database without saving a dump file.
No current-database migration or account data changes were performed. Source dump checksums before/after matched.

Preflight, migration and verify all succeeded on the first attempt in the same mysql client connection.
No SQL script changes were needed. Detailed non-sensitive results are in `001_auth_mvp_REHEARSAL.md`.

The opt-in MySqlAuthMvpStartupTests reads ignored `config/step25-test.properties` (owner-only permissions).
Required keys: database, host, port, username, password. Do not commit credentials. Its guards accept only loopback,
a database matching either the historical `auth_mvp_test_YYYYMMDD_<six hex digits>` or current
`min_embroidery_auth_rehearsal_YYYYMMDD_HHMMSS_<six hex digits>` pattern, and an account matching its corresponding
scoped `auth25_*` or `authrh_*` pattern.
Provision the account with grants limited to that database. Do not reuse a production-capable account.
The test forces MySQL driver, auth-mvp, Hibernate validate, empty legacy mapping list, read-only Hikari connections,
and mocked Firebase. It starts the embedded web server on a random port; no Google/email calls are made.

To rerun all tests including MySQL startup against the retained copy:

```sh
AUTH_MVP_MYSQL_REHEARSAL=true ./mvnw clean package
```

Without the environment flag, existing H2/mock tests run and MySQL-only tests are skipped. The test copy and its
scoped account were retained for further approved testing. It contains copied personal data: keep it local, do not
export or publish it, and retire it under an explicit cleanup task when no longer needed. Backend normal/default
configuration was not changed to point at this copy. The test server exits after Maven finishes.
