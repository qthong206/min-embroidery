# Step 5 — Forgot/reset password using email OTP

> Historical checkpoint: the Google/legacy limitation in this document is superseded by [Step 6](AUTH_STEP6.md).

## Checkpoint and scope

Checkpoint through Step 4: `8b8473b` —
`feat(auth): establish auth MVP foundation through login and JWT`.
59 reviewed files were committed. Private config/credentials, database dumps/copies,
node_modules, backend package.json and package-lock.json were excluded. No push.
Step 5 changes remain uncommitted for review.

No schema changes or migrations. Both endpoints exist only in auth-mvp; use an
already migrated test/copy database with ddl-auto=validate. No frontend, Google
linking/login change, profile API, refresh/session, phone OTP or real email testing.

## Contract

### POST /api/auth/forgot-password

Request: `{ "email": "user@example.test" }` (trim + lowercase).

202 Accepted, Cache-Control: no-store:
`{ "message": "Nếu tài khoản phù hợp tồn tại, mã đặt lại mật khẩu sẽ được gửi." }`

Only LOCAL, ACTIVE accounts with a non-null passwordHash receive a challenge/email.
Unknown, Google-only, pending, disabled and no-password accounts use the identical
response. No password is created for a Google account. SMTP MailException also
returns the same 202 and logs only a fixed internal message, without exception,
recipient, OTP or credentials. It leaves the challenge committed for later retry.

Limits are applied before account lookup for every normalized email/IP:
20 requests/IP/hour; 1/email/60 seconds; 5/email/hour. Limits return 429 RATE_LIMITED
with Retry-After, independent of account eligibility. Invalid request data returns
400 VALIDATION_ERROR. Persisted cooldown suppresses duplicate send after restart
with generic 202. Limits do not use arbitrary forwarded headers.

### POST /api/auth/reset-password

Request: `{ "email": "user@example.test", "otp": "012345", "newPassword": "NewPassword123" }`

200 OK, Cache-Control: no-store:
`{ "message": "Mật khẩu đã được đặt lại thành công." }`
No JWT or automatic login. The password is never trimmed. Existing PasswordPolicy
requires at least 8 characters, a letter and a digit, max 72 UTF-8 bytes and no NUL.
Unknown fields are rejected by the existing strict request DTO mechanism.

Error format stays `{ "code": "...", "message": "...", "fieldErrors": {} }`:
- 400 VALIDATION_ERROR, with newPassword field error when applicable.
- 400 OTP_INVALID_OR_EXPIRED: absent/incorrect/expired/consumed challenge or unknown email.
- 429 OTP_ATTEMPTS_EXCEEDED: fifth incorrect attempt and subsequent use of that challenge.
- 409 AUTH_STATE_CONFLICT: correct challenge but account no longer eligible.
- 429 RATE_LIMITED with Retry-After: 60 reset attempts/IP/minute, 20/email/minute.
Account conflict is checked only after proof of the correct reset OTP. No response
includes credentials, HMAC, passwordHash, tokenVersion, stack traces or SMTP detail.

## Shared OTP and email implementation

OtpChallenges extracts common issuance, cooldown, validation, attempt counting and
purpose-scoped invalidation from RegistrationService. It owns no transaction;
both caller services hold a transaction and lock the User first (new registration
owns its newly inserted user). VerificationOtpCodec remains the single SecureRandom
six-digit/HMAC-SHA256 implementation, binding the code to normalized email and purpose.
Leading zeroes are retained. Every challenge expires after 5 minutes with max 5
incorrect attempts. Issuance avoids repeating the immediately previous code for
that purpose. Only the latest challenge for that email/purpose is accepted.

Repository bulk consumption filters by BOTH email and purpose. New forgot/reset
requests consume RESET_PASSWORD challenges only. VERIFY_EMAIL is untouched.
No second OTP table, crypto implementation, or SMTP client was introduced.

VerificationEmailSender now accepts a purpose; its original two-argument method
still dispatches VERIFY_EMAIL. SmtpVerificationEmailSender shares delivery logic,
choosing simple subject/body text by purpose. Reset email explicitly identifies
password reset and the 5-minute lifetime. No password is passed to the sender.
Existing SMTP_* and OTP_HMAC_SECRET configuration is reused without new secrets.
Tests use fake/mock delivery only; no real SMTP smoke test was run.

## Transactions and concurrency

Forgot: lock user, verify eligibility/cooldown, invalidate old RESET_PASSWORD,
insert new HMAC challenge, commit; then send SMTP outside the transaction.

Reset: lock user with PESSIMISTIC_WRITE, load latest reset challenge, validate;
on success encode the new password, update passwordHash and tokenVersion, consume
all open reset challenges, and commit as one transaction. Role/status/provider,
user ID, firebaseUid and user relationships are untouched.

Incorrect validation RETURNS AuthFlowException from the transaction; the service
throws it only AFTER commit, so attemptCount is durable. Unexpected failures throw
inside the transaction and roll back the reset. Fifth wrong attempt locks the
challenge; a new forgot request after cooldown is required.

The same User row lock serializes concurrent reset/forgot/verification operations.
Two resets of one code yield exactly one success. Reset increments the managed
version while holding that lock; logout uses its existing atomic UPDATE on the
same row, so neither can overwrite the other's increment. A concurrent test expects two increments and the new password preserved,
regardless of which operation acquires the lock first.
Old JWTs fail version enforcement; a fresh local login uses the new version.

## Limits and deployment notes

- Single-instance in-memory quotas reset on process restart; DB cooldown and OTP
  attempt/consumption state persist.
- SMTP is synchronous after commit, with no outbox/retry worker. A send failure or
  process crash can leave a challenge without delivery; request again after cooldown.
- Uniform status/body is not a guarantee of equal timing: real SMTP and account
  lookup can have different latency. No constant-time claim is made.
- Already authenticated in-flight requests are not cancelled by token revocation.
- Existing Google/legacy compatibility boundary from Step 4 is unchanged.

## Tests

Focused: `./mvnw -q -Dtest=PasswordResetIntegrationTests,RegistrationIntegrationTests,VerificationEmailSenderTests test`

Full with guarded read-only MySQL test-copy startup:
`AUTH_MVP_MYSQL_REHEARSAL=true ./mvnw -q clean package`

All mutations in reset tests run against dedicated H2; the MySQL startup rehearsal
uses only its pre-existing restricted test account and read-only connection with
Hibernate validate. No database dump/copy is committed.

## Executed result

2026-09-17: compile passed. Focused reset/registration/email suite: 37 passed.
Full clean package: 78 passed, 0 failures, 0 errors, 0 skipped, preserving all
57 prior tests plus 21 new tests. Guarded MySQL test startup and Hibernate validate
passed. git diff --check passed. No private local config/credential files were
packaged in the JAR. No SMTP was sent, migration run, or current DB changed.
