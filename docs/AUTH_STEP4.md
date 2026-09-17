# Step 4 — Local login, JWT MVP, logout

> Historical checkpoint: the Google/legacy limitation in this document is superseded by [Step 6](AUTH_STEP6.md).

## Scope and profile boundary

Only `auth-mvp` enables LocalAuthController, LocalAuthService and MvpJwtService.
Use it only with an already migrated test/copy schema; keep `ddl-auto=validate`.
No SQL migration, user modification on the current database, frontend change,
SMTP smoke test, refresh token or session table is part of Step 4.

Legacy JwtUtil and FirebaseAuthService are unchanged. Outside `auth-mvp`, existing
Firebase login and token authorization keep their old behavior. Within `auth-mvp`,
the existing Firebase endpoint still returns its old response/token, but that token
cannot authorize protected requests because it lacks MVP claims. Migrated Google
users also remain PENDING_VERIFICATION. This deliberately does not activate them,
link accounts, or silently bypass tokenVersion. Google-to-MVP transition requires
its own approved implementation before deploying this profile to Google users.

## API

POST /api/auth/login (public only in auth-mvp)

Request: `{ "email": "user@example.test", "password": "example123" }`
Email is trimmed/lowercased; password is never trimmed. Unknown fields are rejected.
Only LOCAL accounts with a password hash are eligible. PasswordEncoder checks the
stored hash. No registration-strength policy is re-applied at login; BCrypt byte
limit and NUL safety are enforced. Missing/Google-only accounts use a dummy BCrypt
comparison. This reduces obvious timing differences, not a constant-time guarantee.

200 response: `{ "accessToken": "<JWT>", "tokenType": "Bearer", "expiresIn": 3600,
"user": { "id": 1, "fullName": "Example", "email": "user@example.test", "role": "USER" } }`

The user object is an explicit allowlist, never a serialized entity. Response has
Cache-Control: no-store. No passwordHash, firebaseUid, tokenVersion or OTP data.

Errors use `{ "code": "...", "message": "...", "fieldErrors": {} }`:
- 400 VALIDATION_ERROR: malformed input, unknown fields, blank fields, invalid email.
- 401 INVALID_CREDENTIALS: wrong password, missing account, non-local/no hash.
- After password succeeds: 403 EMAIL_NOT_VERIFIED or ACCOUNT_DISABLED.
- 429 RATE_LIMITED with Retry-After: 60 attempts/IP/minute, 10/email/minute.

Rate limits count successful and unsuccessful attempts; state is bounded and
single-instance, resetting on restart. Remote IP uses servlet remoteAddr, not
untrusted forwarded headers. Trusted proxy configuration is a deployment concern.

POST /api/auth/logout (protected, no request body required)

204 No Content. Atomic SQL update increments the user's tokenVersion and updatedAt.
All that user's existing JWTs are invalid on subsequent authentication. No user ID,
role, status, provider, email, firebaseUid, password or relationship is changed.
Anonymous, expired, legacy or revoked credentials receive 401; disabled/pending
accounts receive 403. There is no idempotent authenticated success for a revoked JWT.
Concurrent requests that both passed authentication can each increment the version;
a request authenticating after the first commit gets 401. Updates never overwrite
one another. Already authenticated in-flight requests are not cancelled by logout.

## Token validation

Claims: sub=user ID, integer tokenVersion, iat, exp, iss, aud. No role claim required.
Signature and parser validation precede DB lookup. Missing/invalid claims, missing
user and mismatched version return 401 TOKEN_INVALID; expiry returns TOKEN_EXPIRED.
Expiration is rejected at its exact boundary. iat cannot be in the future.
After version matching, current DB status must be ACTIVE (otherwise 403), and
current DB role constructs ROLE_USER/ROLE_ADMIN. Changing role therefore takes
effect next request. Principal remains Long userId for Cart/Order/Address.

No refresh token. Client must sign in again on expiry; frontend support is deferred.
CSRF remains disabled for this bearer-header API (no authentication cookie added).
Logout is never in public auth matchers. Login skips stale bearer tokens to allow
re-authentication, as existing register/verify/resend/Firebase endpoints do.

## External configuration

- JWT_SECRET: existing externalized signing key, unchanged and not rotated here.
- AUTH_JWT_TTL_SECONDS: defaults 3600, accepted range 1..86400.
- AUTH_JWT_ISSUER: defaults minembroidery-api.
- AUTH_JWT_AUDIENCE: defaults minembroidery-client.

No extra credentials. Existing OTP/mail profile configuration is still required
when starting auth-mvp outside test resources. Default test resources use fake
secrets and fake/mock senders. Never activate this profile on the unmigrated DB.

## Verification

Run H2 tests: `./mvnw -q -Dtest=LocalAuthIntegrationTests test`.
Full suite including guarded read-only migrated MySQL copy:
`AUTH_MVP_MYSQL_REHEARSAL=true ./mvnw -q clean package`.
The opt-in rehearsal uses existing ignored config/step25-test.properties and refuses
non-rehearsal database/account names. It starts an actual embedded server and uses
Hibernate validate. Login/logout mutation tests run on H2, not on the MySQL copy.

## Commit boundaries (proposed; not committed/pushed)

1. Checkpoint approved Steps 2/2.5/3: data/security foundation, migration SQL and
   rehearsal report, registration/verification and their tests. Those changes were
   still uncommitted at the start of Step 4 and share files, so use an explicit
   reviewed staging boundary rather than blindly staging the entire working tree.
2. Step 4 local login/JWT/logout and corresponding tests/documentation.

Do not stage ignored config/credentials, generated output, or the pre-existing
unrelated node_modules/package.json/package-lock.json in the backend directory.

## Executed result

2026-09-17: compile passed; focused H2 suite 20/20 passed; full clean package
57 tests passed, 0 failures, 0 errors, 0 skipped, including all prior 37 tests and
2 guarded MySQL read-only startup/compatibility tests. Hibernate validate passed.
`git diff --check` passed. No private local config/credential file found in the JAR.
No migration or current database write was performed. No commit or push was made.
