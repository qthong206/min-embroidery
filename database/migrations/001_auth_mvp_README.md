# Authentication MVP migration 001

## Status and scope

Manual scripts only. No startup runner, Flyway or Liquibase is installed. Nothing in Maven executes these scripts.
Do not run on the real database during Step 2. MySQL baseline audited in Step 1: 8.0.33, InnoDB,
2 GOOGLE users (1 ADMIN, 1 USER), password NULL for both, otp_tokens empty.
Recheck everything before execution; those counts are historical, not assumptions in application code.

## Compatibility modes

Default mode loads META-INF/legacy-auth-orm.xml. New User fields are transient there; the existing users schema
and Firebase response remain usable. OTP and AuthUserRepository are intentionally absent in default mode.
UserRepository remains available for all existing services. Do not interpret the in-memory default status/version
in legacy mode as persisted security state. Version enforcement, new JWT lifetime and logout are not implemented yet.

The auth-mvp profile removes the legacy XML mapping and enables the new-schema repositories. Use it ONLY with
an explicitly migrated test/copy database. ddl-auto remains validate in both production configurations.
Do not enable this profile against the old database. The full auth cutover is a later task; pending Google users
must be verified/reactivated by that future flow before the new status enforcement is enabled.

## Local configuration

Run Maven/application from minembroidery-backend. Optional config/application-local.properties is ignored by Git.
A private compatibility copy was created without changing the existing secret values. Environment variables override
its values. Files are owner-readable only. A new checkout must provision its own private config from
src/main/resources/application-example.properties or environment variables.

Environment variables: DB_URL, DB_USERNAME, DB_PASSWORD, JWT_SECRET, FIREBASE_CREDENTIALS_PATH (file: URI),
GHTK_API_TOKEN, GHTK_PICK_PROVINCE, GHTK_PICK_DISTRICT, VIETQR_BANK_ID, VIETQR_ACCOUNT_NO, VIETQR_ACCOUNT_NAME.
JWT_EXPIRATION_MS stays 86400000 until the dedicated JWT step. No mail is sent; SMTP/OTP secrets are not yet consumed.

JWT signing secret and GHTK token previously existed in a tracked file: rotate both before deployment/cutover.
Git history is not rewritten by this step. Check past distribution of service account/JARs and rotate the Firebase
private key if exposed. No claim is made that the old key was committed. The original ignored service-account
file is retained to avoid deleting user data, but Maven excludes it and runtime reads the private external copy.
Bank account fields are externalized configuration, not treated as authentication secrets.

## Password policy for future endpoints

At least 8 Unicode code points, at least one letter and one digit; do not trim; at most 72 UTF-8 bytes for BCrypt.
Reject embedded NUL. PasswordPolicy validates this rule but no register/local-login/reset endpoint exists in Step 2.
DelegatingPasswordEncoder writes {bcrypt} hashes. Tests verify whitespace is significant.

## Preconditions

1. Stop application writers. Take encrypted/access-controlled schema and data backup; rehearse restore on a copy.
2. Run 001_auth_mvp_preflight.sql. Inspect columns, indexes and all seven FK definitions.
3. Verify all existing passwords are NULL. Non-NULL (even empty) stops migration: never infer hash format.
4. Resolve normalized email collisions manually with the owner; never merge accounts or change identity automatically.
5. PHONE accounts or missing Firebase UID require a separately reviewed transition; main migration stops.
6. Missing/blank email is kept NULL, never fabricated. A future verified Google login may fill it for the same UID,
   after conflict checks. Never mark email verified just because an email string exists.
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


## Step 2.5 MySQL rehearsal (2026-09-17)

Completed on local MySQL 8.0.33 using an isolated database `auth_mvp_test_20260917_9fbc19`.
A dedicated `auth25_*` account has privileges only on that test database. The current database was read using
single-transaction, non-locking mysqldump; schema/data were imported to the test database without saving a dump file.
No current-database migration or account data changes were performed. Source dump checksums before/after matched.

Preflight, migration and verify all succeeded on the first attempt in the same mysql client connection.
No SQL script changes were needed. Detailed non-sensitive results are in `001_auth_mvp_REHEARSAL.md`.

The opt-in MySqlAuthMvpStartupTests reads ignored `config/step25-test.properties` (owner-only permissions).
Required keys: database, host, port, username, password. Do not commit credentials. Its guards accept only loopback,
a database matching `auth_mvp_test_YYYYMMDD_<six hex digits>`, and an account matching `auth25_<eight hex digits>`.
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
