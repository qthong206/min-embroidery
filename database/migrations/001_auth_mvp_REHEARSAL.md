# Auth MVP migration rehearsal

## Execution result — 2026-09-21

Fresh source snapshot: `min_embroidery` (read only). Migrated disposable copy:
`min_embroidery_auth_rehearsal_20260921_141712_b7052b`. Restore-drill database:
`min_embroidery_auth_restore_20260921_142602_6c6e46`. A newly generated `authrh_*` account was granted only on the
migrated copy; its credential is ignored/owner-only and is not recorded here.

| Check | Result |
|---|---|
| Source safety | PASS: final source remains legacy schema; 3 users, 0 OTP, 2 orders, 5 addresses, 3 carts; identity digest unchanged |
| Copy | PASS: 21 tables, 3 users, 7 inbound user FKs; target name explicitly differs from source and historical copy |
| Preflight | PASS: blocker total 0 |
| Migration / verify | PASS in one MySQL connection; no `--force` |
| Existing identities | PASS: IDs 1/2/3 retained; one ADMIN and two USER; binary identity digest unchanged |
| Auth backfill | PASS: all three PENDING, version 0, verification timestamp NULL, Google password hash NULL, updated timestamp present |
| Commerce integrity | PASS: all seven FK definitions/rules, row counts, auto increments and reference digest preserved; no orphans |
| Canonical schema | PASS: 14-column users and 8-column OTP schema, identity unique indexes and canonical OTP composite index |
| Java / startup | PASS: Java 21.0.8, `auth-mvp`, Hibernate `validate`; logged JDBC URL points only to migrated copy |
| MySQL integration | 4 passed, 0 failed; every mutation ran in rollback transactions and post-test copy digest/counts matched |
| Focused backend | 143 passed, 0 failed/errors/skipped |
| Focused frontend | 83 passed, 0 failed/skipped |
| Restore drill | PASS: backup checksum unchanged; restored legacy schema/counts/identity digest/7 FKs in second disposable DB |

The MySQL integration covered all three copied Google identities, ADMIN/USER authorization, `/users/me` GET/PATCH,
new LOCAL registration and verification, local login, password reset, logout, disable/reactivate, and old-token
rejection after reset/logout/disable. It also covered non-Google provider, unverified email, UID/email conflict, revoked
Firebase token and disabled-account domain errors without relinking. Firebase Admin and email delivery were mocked; no
real Google popup/provider network call or real SMTP delivery was performed. Those two live sandbox checks remain
cutover gates.

The deprecated `BINARY expr` warning observed in this run was subsequently replaced with explicit
`CAST(... AS BINARY)` comparisons without changing null-safe, case-sensitive semantics. A fresh rehearsal is required
before production execution. Mockito dynamically loaded Byte Buddy 1.18.10 under Java 21; no agent/MockMaker
configuration was added to the repository.

## Required fresh rehearsal before canonical cutover

The 2026-09-17 result below is historical. The source database now contains three Google accounts, and the migration
guards/verification have been strengthened. Do not reuse the old copy as cutover evidence and never repoint production
at `auth_mvp_test_20260917_9fbc19`.

1. Stop application writes long enough to take a consistent encrypted/access-controlled logical backup of
   `min_embroidery`. Record source schema/data checksums without printing identity or secret values.
2. Restore into a newly named disposable database matching `auth_mvp_test_YYYYMMDD_<six hex digits>`. Use a new
   least-privilege account scoped only to that copy. Prove the source checksum/schema is unchanged after copying.
3. Run `001_auth_mvp_preflight.sql` on the copy and reconcile its aggregate counts with the 2026-09-21 audit:
   three GOOGLE rows, one ADMIN/two USER, no identity gaps/collisions/passwords, empty OTP table, seven user FKs.
4. In one mysql client connection, set the explicit confirmation/database variables, source `001_auth_mvp.sql`, then
   source `001_auth_mvp_verify.sql`. Never use `--force`; retain the full output as a non-sensitive test artefact.
5. Boot the backend with `auth-mvp`, `ddl-auto=validate`, the copy database, sandbox SMTP/test Firebase configuration,
   and secrets supplied only through the environment/private ignored files. Confirm no legacy mapping is loaded.
6. Run focused backend registration, verification, local login, Google login, password reset, profile, JWT/security,
   logout/revocation, admin-customer, and guarded MySQL startup tests. Run focused frontend auth foundation, Google,
   registration, password recovery, and profile tests.
7. Manually test: register; verification OTP including expiry/replay/attempt limits; email/password login; Google account
   selection and login; forgot/reset; GET/PATCH `/users/me`; ADMIN and USER authorization; disable/reactivate USER;
   logout; old JWT after logout, password reset and disable; pending/disabled login; and legacy JWT rejection.
8. Explicitly verify the existing ADMIN activates only through verified matching Google identity, stays ADMIN, and can
   access `/api/admin/**`; each existing USER stays USER. A UID/email mismatch must fail for manual review, not relink.
9. Confirm disabling persists `DISABLED`, increments `token_version`, blocks new login, and invalidates issued JWTs on
   their next request because JWT authentication reloads status/version/role from the DB. Reactivation requires prior
   verified email and a new login; old JWTs remain revoked. Repeat concurrency tests for logout/reset/disable.
10. Exercise backup restore into a second disposable database and measure it. Do not authorize the real migration
    until restore, monitoring, maintenance window, config/secrets, and rollback decision all pass review.

### Legacy removal gate after real cutover (not this phase)

Only after all deployments use canonical schema/runtime and compatibility clients are gone, delete
`LegacyUserProfileController`, `LegacyUserProfileService`, `LegacyLogoutController`, legacy `AuthController`,
`FirebaseAuthService`, the legacy branch/utility in `JwtAuthFilter`/`JwtUtil`, and `META-INF/legacy-auth-orm.xml`.
Merge canonical properties into the default runtime and remove `!auth-mvp`/`auth-mvp` bean splits plus legacy-only
tests/config. Remove frontend `token -> accessToken` fallback only after every supported backend returns
`accessToken`. Preserve relevant canonical regression tests when deleting legacy tests.

Date: 2026-09-17 (Asia/Ho_Chi_Minh)

## Environment

Local MySQL 8.0.33. Docker was unavailable; no software was installed or server configuration changed.
Isolated copy: `auth_mvp_test_20260917_9fbc19`. A newly generated account is scoped exclusively to this database.
Credentials are in ignored owner-only local config, never in this report or the artifact.

## Results

| Check | Result |
|---|---|
| Preflight | PASS: two GOOGLE users, one ADMIN and one USER; no normalized duplicate emails; old passwords NULL; no OTP rows |
| Migration | PASS, first attempt; unmodified 001_auth_mvp.sql |
| Verify | PASS, unmodified 001_auth_mvp_verify.sql, same client session as migration |
| User ID / role / Firebase UID / creation date | Exact before/after equality verified |
| User references | Exact row ID/user_id pairs preserved for orders, addresses, carts, reviews, chat_messages, chatbot_conversations, user_behavior_logs |
| FK rules / auto increment | Preserved; no orphan user references |
| Google users after migration | 2 |
| Google password_hash NULL | 2 |
| token_version = 0 | 2 |
| Status | PENDING_VERIFICATION; no fabricated email verification |
| Orders / addresses / carts after tests | 2 / 5 / 2 |
| Hibernate validation | PASS against migrated MySQL, ddl-auto=validate |
| Backend startup | PASS: full SpringBootTest application with embedded web server on random port, auth-mvp profile |
| Firebase compatibility | PASS: Firebase provider mocked; real controller/service and MySQL repository used for existing ADMIN; old response retained |
| Full suite | 17 tests, 0 failures, 0 errors, 0 skipped |
| Build | clean package PASS; no DDL warnings |
| Artifact secrets | No private local/test config or service-account files in JAR |
| Source protection | Deterministic source schema/data dump checksum unchanged before and after migration/startup/tests |

## Changes in Step 2.5

Added opt-in MySqlAuthMvpStartupTests, this report and README rerun instructions.
No migration SQL changes or application feature changes. No Frontend changes.

## Limits and next step

The 15 previous tests retain their isolated H2/mock environments; two added integration tests use the migrated MySQL
copy with read-only connections. This does not claim that every H2 test has been ported to MySQL.
No real Google sign-in, email or OTP sending occurred. Default application configuration still targets the existing
legacy environment; this rehearsal did not authorize production migration or auth cutover.

This historical run proves only the then-current two-user copy and SQL revision. It is not approval to migrate the
current three-user `min_embroidery`, and it does not replace the fresh rehearsal required above.
