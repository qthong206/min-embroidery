# Step 7 — Current user profile API

Step 6 checkpoint: `40719cd` — `feat(auth): migrate Google sign-in to auth MVP`.
Only reviewed source/tests/docs were committed, with no private credential/config,
database copies, backend Node files or generated files. No remote push.
Step 7 changes remain uncommitted for review.

## Scope

Backend only. Both endpoints exist only under auth-mvp and require a valid MVP JWT.
Existing SecurityConfig already protects them; no public matcher was added.
No schema/migration, frontend, Address API change, linking, phone OTP, password/email
change, refresh token or session table.

## GET /api/users/me

Response 200, Cache-Control: no-store:
```json
{
  "id": 1,
  "fullName": "Example User",
  "email": "user@example.test",
  "phone": "+84901234567",
  "avatar": null,
  "role": "USER",
  "authProvider": "LOCAL",
  "emailVerified": true
}
```
The response has exactly these eight fields. No persistence entity is serialized.
emailVerified means emailVerifiedAt is non-null, independently of provider/role.
No status, passwordHash, firebaseUid, tokenVersion, OTP or internal timestamps.
LOCAL/GOOGLE and USER/ADMIN share the same behavior.

## PATCH /api/users/me

Editable fields: fullName and phone only. Response 200 is the same current profile
DTO as GET, with Cache-Control: no-store.

```json
{ "fullName": "  Updated Name  ", "phone": "+84901234567" }
```

```json
{ "phone": null }
```

- Omitted field: unchanged.
- fullName present: must be a string, non-null, trimmed, nonblank, <=255 Unicode
  code points. Null, blank or overlong values fail.
- phone present: null clears the phone. Otherwise must be a string, trimmed,
  8–15 ASCII digits, optionally prefixed by +. Spaces/dashes/parentheses within
  the number and empty strings are rejected. This is syntax validation, not phone
  ownership verification, E.164 country validation or a uniqueness requirement.
- Empty object, absent/null/malformed body or wrong JSON value types: 400.
- Any field outside the contract is rejected, including id/userId/email/role/status/
  provider/authProvider/firebaseUid/tokenVersion/password/passwordHash/
  emailVerifiedAt/emailVerified/avatar. No silently ignored security fields.

Read-only response fields: id, email, avatar, role, authProvider, emailVerified.
An avatar URL can be returned if already stored, but cannot be edited here.

## Authentication and authorization

The ID comes only from Authentication.getPrincipal(), the Long ID installed by the
existing verified JWT security pipeline. Query parameters, GET bodies or custom
headers never select the user; they are not bound as identity inputs. Attempts to
include an ID in PATCH JSON are rejected. No PATCH /api/users/{id} endpoint exists.
ADMIN also updates only itself through /me; customer administration is separate.

401 UNAUTHENTICATED for anonymous requests; invalid/legacy/revoked/deleted-user
JWTs follow the existing filter's TOKEN_INVALID/TOKEN_EXPIRED contract. Disabled
accounts detected by the filter receive 403 ACCOUNT_DISABLED. If a user disappears
between authentication and the profile DB operation, return 401 TOKEN_INVALID,
not a new competing 404 identity contract. A nonexistent arbitrary-user route
returns ordinary 404 when authenticated.

Errors retain code/message/fieldErrors. Validation failures use 400 VALIDATION_ERROR;
fieldErrors names fullName/phone, or body for an empty patch. No raw values, secrets
or stack traces are returned by the new code.

## Data/concurrency

GET uses a read-only transaction. PATCH validates everything before one
column-scoped JPQL UPDATE, limited to fullName, phone and updatedAt. CASE expressions
preserve omitted fields using the database's current values. The persistence
context is cleared before reloading the response. No generic entity mapping/save
can accidentally write role, status, provider, UID, tokenVersion, password or email.

Updates serialize at the DB row while affecting only the intended columns.
Concurrent independent name/phone patches preserve both changes; logout's atomic
version increment cannot be overwritten by profile updates. Competing edits of
one profile field follow last-writer-wins. JWTs remain valid after a profile edit
unless independently revoked, expired or the account is disabled. Requests already
authenticated before a concurrent logout may still finish, as in previous steps.

## Tests and environment

Default profile tests use a dedicated H2 database and mocked Firebase, without
SMTP or real credentials. They cover role/provider combinations, safe response,
PATCH presence/null/validation, read-only field rejection, identity tampering,
JWT continuity, independent concurrent patches and concurrent logout preservation.

The guarded existing MySQL copy startup test also exercises GET/name-only PATCH/
phone-null PATCH for both copied Google users inside its rollback transaction.
It keeps ddl-auto=validate and verifies the exact user and seven related-table
snapshots are restored after rollback. No current database or schema is modified.

Commands:
- `./mvnw -q -Dtest=UserProfileIntegrationTests test`
- `AUTH_MVP_MYSQL_REHEARSAL=true ./mvnw -q clean package`

## Executed result

2026-09-17: compile passed; 17 focused profile tests passed. Full clean package:
112 tests, 0 failures, 0 errors, 0 skipped, including all 95 prior regression tests
and the extended guarded MySQL profile/activation rollback test. Hibernate validate
and rollback snapshot checks passed. git diff --check passed. No private local
configuration/credential files found in the packaged JAR. No current database or
schema modification, real SMTP/Firebase call or remote push.
