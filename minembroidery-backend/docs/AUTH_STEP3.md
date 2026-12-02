# Step 3 registration and email verification

## Scope and safe environment

Only POST /api/auth/register, /verify-email and /resend-verification are implemented, under the auth-mvp profile.
No local login, reset password, logout/version enforcement, new Google flow or Frontend change is included.
Never enable auth-mvp against the unchanged current database. Use a migrated disposable/test copy or H2 tests.
No migration is added or executed by this step. Default legacy mapping/Firebase response remains unchanged.
The implicit Spring Security generated-password user is disabled: there is no default login credential to print.

## Request and response contracts

Register accepts fullName, email, password. Email is trimmed/lowercased (Locale.ROOT); password is never trimmed.
Password requires at least 8 Unicode code points, a letter and a digit, at most 72 UTF-8 bytes and no NUL.
Unknown fields (including role/status/provider/authProvider) are rejected, not bound.
Successful registration: HTTP 201 with message only. Duplicate normalized email: 409 EMAIL_ALREADY_REGISTERED.
Existing users, including pending accounts, are never overwritten. Use resend for another challenge.

Verify accepts email and otp (a string of exactly six ASCII digits, including leading zero).
Success: HTTP 200 with message only. No JWT, password hash or OTP is returned by any Step 3 endpoint.
Invalid/wrong-purpose/expired/used OTP: 400 OTP_INVALID_OR_EXPIRED.
Fifth failed attempt and subsequent attempts: 429 OTP_ATTEMPTS_EXCEEDED. Correct codes are rejected after lockout.

Resend accepts email. Eligible LOCAL/PENDING_VERIFICATION accounts receive mail; unknown, Google, active or disabled
accounts do not. Response remains HTTP 202 and exactly:
"Nếu tài khoản phù hợp tồn tại, mã xác minh sẽ được gửi."
Mail failure during resend also returns this response. Rate limits are applied before account lookup for every email.
Validation errors use 400 VALIDATION_ERROR and the shared {code,message,fieldErrors} contract.
Rate limits use 429 RATE_LIMITED and Retry-After.

## Transactions and delivery

TransactionTemplate owns each DB unit of work. Registration persists a USER/LOCAL/PENDING_VERIFICATION user with
PasswordEncoder hash, and an OTP challenge, atomically. SMTP runs only after the transaction commits.
If SMTP fails: return 503 EMAIL_DELIVERY_UNAVAILABLE; the pending account/challenge remain, and resend is the recovery.
Delivery exceptions are never logged with their payload; only a fixed generic warning is emitted.

Verify locks the user row (pessimistic write), reads the latest VERIFY_EMAIL challenge, checks expiry/attempts/HMAC,
and consumes it + activates the account + sets emailVerifiedAt atomically. Wrong attempts return an error object out
of the transaction; only AFTER commit is it thrown for HTTP mapping. No rollback silently erases attemptCount.
Concurrent verify/resend operations serialize on that same user row. OTP timestamps use a UTC Clock (controllable in tests).

Codes use SecureRandom and six-digit zero-padded formatting. HMAC-SHA-256 binds normalized email, purpose and OTP,
with a required external secret of at least 32 bytes. Only the 64-character digest is persisted. Constant-time digest
comparison is used. Challenges expire at 5 minutes (the exact expiration instant is already invalid).
Resend closes every open VERIFY_EMAIL challenge, never RESET_PASSWORD, and creates a new challenge with a fresh code
that differs from the immediate previous code. Used challenges are never reused as fallback.

## Single-instance limits

- Registration: 20 requests/IP/hour and 5/email/hour.
- Resend: 20/IP/hour, 5/email/hour, at least 60 seconds between accepted send requests.
- Verification: 60/IP/minute and 20/email/minute, plus the persisted 5 wrong guesses per challenge.
- Bounded in-memory window map with expired-entry cleanup; capacity exhaustion fails closed with 429.
- Registration primes the resend cooldown even if SMTP fails.
- After restart, the database createdAt still prevents an early resend. That suppressed resend returns generic 202,
  avoiding disclosure of account existence; no new mail is sent. Other in-memory quotas restart with the process.
- Uses servlet remote address, not arbitrary X-Forwarded-For. A deployment behind a proxy needs an explicit trusted
  proxy configuration; otherwise all clients may share a limit. Response uniformity is not constant-time enumeration defense.

SMTP is synchronous after commit, with finite timeouts. There is no durable outbox/retry queue in this MVP; resend is
manual recovery. Crash between commit and send can leave a pending account without delivered mail. Delivery can arrive
out of order, but only the latest non-consumed challenge is accepted.

## Private configuration

For a manually launched auth-mvp backend, set DB_URL/DB_USERNAME/DB_PASSWORD to the migrated TEST database only.
The retained Step 2.5 credentials are in ignored config/step25-test.properties; do not paste them into documentation.
Set these environment variables privately:

- OTP_HMAC_SECRET: cryptographically random secret, at least 32 bytes, separate from JWT_SECRET.
- AUTH_EMAIL_ENABLED: false by default; set true only for an explicitly intended live SMTP smoke test.
- SMTP_HOST, SMTP_PORT (default 587), SMTP_USERNAME, SMTP_PASSWORD (provider app-password if applicable).
- SMTP_FROM: authorized sender address.

No real SMTP credentials were added by Step 3. application-example.properties contains placeholders only.
STARTTLS is enabled and required; SMTP authentication is enabled; connection/read/write timeouts are 5 seconds;
mail debug is false. Missing/disabled mail produces the safe register 503/resend 202 behavior rather than fake success.
Do not enable mail debug or log request bodies. Do not include passwords in verification emails.
Rotating OTP_HMAC_SECRET invalidates outstanding challenges; users must request a new one.

## Verification commands

Default isolated tests, fake/mock mail only:

    ./mvnw clean package

Include the opt-in read-only migrated MySQL startup/Firebase tests from Step 2.5:

    AUTH_MVP_MYSQL_REHEARSAL=true ./mvnw clean package

Registration tests use H2 only; no default test sends email or modifies the MySQL copy/current DB.
Firebase compatibility stays at mock level. Real SMTP smoke testing is separate and was NOT performed.
Future Step 4 must deliberately enforce status/tokenVersion; this step does not change the old JWT lifecycle.

## Executed verification

2026-09-17: compile and clean package passed. With AUTH_MVP_MYSQL_REHEARSAL=true, 37 tests ran with zero failures,
errors or skipped tests. This includes 14 registration integration tests, codec/template/rate-limit tests and all
prior regressions, including two read-only migrated-MySQL startup/Firebase tests. No DDL warnings occurred.
The final log contains no generated Spring Security password. JAR inspection found no private configuration,
service account or test OTP HMAC secret. No real SMTP smoke test or real-database migration was performed.
