# Auth MVP migration rehearsal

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

The migration/schema readiness gate for Step 3 is satisfied on the test copy. Registration/email OTP implementation
can be proposed next, but was not started. Full Google email verification/status enforcement remains a later feature.
