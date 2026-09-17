# Step 6 — Google sign-in transition to auth-mvp

## Checkpoint and scope

Step 5 committed as `6185111`: `feat(auth): add forgot and reset password flow`.
Only its 14 reviewed source/test/documentation files were committed. No private
config/credentials, database test data, backend Node files or generated output;
no remote push. Step 6 remains uncommitted for review.

No schema change or migration. No frontend, profile API, linking, phone OTP,
refresh/session, email change or Firebase removal.

## Endpoint and trust boundary

POST /api/auth/firebase-login, request `{ "idToken": "<Firebase ID token>" }`.
Unknown client fields (including role/provider/status) are rejected by strict DTO.
Under auth-mvp, GoogleAuthController and GoogleAuthService own this endpoint.
FirebaseAuthService and AuthController are enabled only outside auth-mvp.

The installed Firebase Admin 9.4.1 SDK supports verifyIdToken(idToken, true).
The true flag enables revoked-token and disabled-Firebase-user checks, in addition
to signature/expiry/project validation by Firebase. Verification happens before
the database transaction. Only firebase.sign_in_provider == google.com is accepted;
identity email must be verified and valid. Email is trimmed/lowercased; UID is not
normalized and must match exactly. Limits: 60 requests/IP/minute, before Firebase.
No token, credential or decoded payload is logged by the new flow.

## Matching rules

1. UID already exists: lock that user. DISABLED stays disabled (403). A non-GOOGLE
   provider, missing DB email, normalized email mismatch or non-exact UID match
   requires manual identity review (409). PENDING_VERIFICATION Google users become
   ACTIVE; missing emailVerifiedAt is filled from UTC Clock. Existing verified time
   is preserved. No email/name/avatar/password/role/provider/UID/ID overwrite.
2. UID unknown, email unclaimed: create USER / GOOGLE / ACTIVE with verifiedAt now,
   null passwordHash, tokenVersion 0 and verified normalized email. Name defaults
   when absent; optional HTTPS avatar is stored only when it fits the existing field.
   Frontend/token role claims never grant ADMIN.
3. UID unknown, email claimed by any account: 409 ACCOUNT_EMAIL_CONFLICT. Never
   link/merge by email. Existing account remains unchanged.

UID and email database unique constraints remain in place. A concurrent insert
constraint failure rolls back before re-reading the winner: matching UID is then
validated normally, claimed email yields conflict. H2 concurrent same-UID test
confirms one user, preserving the single identity.

## JWT and response

Success: 200, Cache-Control: no-store, same LoginResponse as local login:
`{ "accessToken": "<JWT>", "tokenType": "Bearer", "expiresIn": 3600,
"user": { "id": 1, "fullName": "Example", "email": "user@example.test", "role": "USER" } }`.

MvpJwtService is reused without a second signing/validation implementation. Claims
are sub=user ID, tokenVersion, iat, exp, iss, aud; TTL defaults 3600 seconds and uses
existing external configuration. No passwordHash, firebaseUid, tokenVersion or
Firebase token is returned in the response user object.

Google and local JWTs use the same JwtAuthFilter/MvpJwtService database checks.
Authorities come from current DB role; Cart/Address/Order principal stays Long ID.
Logout increments tokenVersion and invalidates all old Google/local JWTs. Subsequent
Google login issues the current version. Google-only accounts remain ineligible
for local forgot/reset password.

## Errors

Common code/message/fieldErrors JSON:
- 400 VALIDATION_ERROR: bad body or unknown fields.
- 401 FIREBASE_TOKEN_INVALID: invalid/expired/revoked token or malformed identity.
- 403 AUTH_PROVIDER_NOT_ALLOWED: non-Google/missing provider.
- 403 EMAIL_NOT_VERIFIED: Firebase email not verified.
- 403 ACCOUNT_DISABLED: disabled Firebase account or backend user.
- 409 ACCOUNT_EMAIL_CONFLICT: different UID already owns the email.
- 409 ACCOUNT_IDENTITY_REVIEW_REQUIRED: existing UID identity mismatch.
- 429 RATE_LIMITED: login IP quota, Retry-After included.
- 503 IDENTITY_PROVIDER_UNAVAILABLE: other FirebaseAuthException, safe generic text.

Conflicts return no details about the existing account. They require user-approved
manual resolution; this step intentionally provides no linking or email-update API.

## Legacy compatibility

Outside auth-mvp, the prior AuthController/FirebaseAuthService/JwtUtil pipeline and
old AuthResponse token/userId/role contract remain. Legacy Firebase verification and
JWT behavior are not broadly refactored. Within auth-mvp, legacy controller/service
beans are absent, so firebase-login has one response contract and only issues MVP
JWTs. JwtUtil remains available for the legacy branch of the shared filter, but no
auth-mvp login endpoint uses it. JWTs lacking tokenVersion are still rejected.

Historical limitations in AUTH_STEP4.md and AUTH_STEP5.md about unusable Google
legacy tokens within auth-mvp are superseded by this step.

## Test environment and preservation

Default Google integration tests use isolated H2 and mocked Firebase; no real
Google ID token, Firebase RPC or SMTP. Existing fake/test credentials are reused.

The guarded MySQL copy startup test still requires the pre-existing loopback
rehearsal database/account pattern and keeps ddl-auto=validate. Its activation test
now permits writes ONLY on this copy within a test transaction that always rolls
back. It snapshots both users and all rows from orders, addresses, carts, reviews,
chat_messages, chatbot_conversations and user_behavior_logs in memory. It mocks
valid verified Google identities for the actual two copied users, asserts each
retains ID/role/UID/passwordHash/tokenVersion, transitions ACTIVE, receives MVP JWT,
and ADMIN is authorized while USER is forbidden at the admin orders endpoint.

After rollback, exact user and related-table snapshots must match again. This test
changes no source/current DB and writes no snapshot/dump to the repository. The
old Step 2.5/4/5 reports describe the earlier read-only rehearsal; Step 6 uses a
rollback write test to actually exercise activation.

## Remaining limits

- Requires Firebase Admin network access/permission for revocation checks; real
  Google sign-in has not been smoke-tested here.
- Frontend has not yet been changed to consume the auth-mvp response contract.
- Identity/email conflicts require a later reviewed resolution workflow.
- Rate limits are single-instance/in-memory; trusted proxy configuration is a
  deployment concern.
- Already authenticated in-flight requests are not cancelled by token revocation.

## Commands

Focused: `./mvnw -q -Dtest=GoogleAuthIntegrationTests,FirebaseCompatibilityTests,SecurityErrorContractTests test`

Full including guarded MySQL copy transition/startup:
`AUTH_MVP_MYSQL_REHEARSAL=true ./mvnw -q clean package`

## Executed result

2026-09-17: compile passed. Google H2 suite 17/17 passed; guarded MySQL startup
and rollback transition 2/2 passed. Full clean package: 95 tests, 0 failures,
0 errors, 0 skipped. Prior 78 regression tests remain, with the MySQL Firebase
test updated for the new MVP response and activation/rollback behavior.
Hibernate validate and git diff --check passed. JAR inspection found no private
local config/credential files. No schema migration, source/current DB writes,
real Firebase login, SMTP send or remote push.
