# Step 8D — Forgot / Reset Password UI

Step 8C checkpoint: `75d2ac1`. Frontend only; no new dependency or Backend/schema changes.

## Contract and navigation

- `/forgot-password` is public. POST `/auth/forgot-password` sends `{email}`; render the server's generic message verbatim, then offer a link to `/reset-password` with email in router state. No inference about account existence/provider/status.
- `/reset-password` is public and always has an editable email field, including direct entry/reload. POST `/auth/reset-password` sends only `{email, otp, newPassword}`. Confirmation is client-only.
- Resend reset uses the same `forgotPassword` call. Both actions share a pending lock. Countdown only uses actual 429 Retry-After.
- Login has Forgot and Register links. Reset success redirects to Login with email and `passwordReset: true` in router state.

## Validation and privacy

Register and Reset share `authValidation.js`: password >=8 Unicode code points, letter and decimal digit, <=72 UTF-8 bytes, no NUL. Password is never trimmed. Email is trimmed. OTP is a six-digit string, including leading zero.

No password/OTP/token is placed in URL/router state. These pages do not persist form data or log payloads/errors. They reuse centralized Axios/apiError and field error display. New-password errors attach to `newPassword`. SMTP/provider diagnostics are not rendered.

## Reset session cleanup

After the reset API succeeds, `clearLocalSession()` clears token and user, increments the session generation, and publishes anonymous state. Existing CartContext ownership then clears cart memory without DELETE cart. There is no logout request and no /me hydration. Pending old login/hydration responses cannot resurrect the session. Cleanup runs even if the Reset page unmounts while its request is pending. Conservative policy: clear the current tab's session after any successful reset performed by that tab.

Other tabs retain their sessionStorage until a protected request gets 401; server tokenVersion already rejects their old tokens. Cross-tab session synchronization remains outside this MVP.

## Manual E2E result

Passed against the migrated MySQL test/copy with `auth-mvp`, `ddl-auto=validate`, and a loopback-only disposable SMTP inbox:

1. Step 8C regression created, resent, and verified a new LOCAL user through the browser; the user became ACTIVE.
2. The old password logged in and its JWT accessed `/users/me` before reset.
3. Forgot returned the same generic 202 response for a Google-only account and a nonexistent email, with no SMTP delivery for either.
4. Wrong reset OTP was rejected. An early resend displayed the actual Retry-After countdown; the later resend delivered a new code. The previous code was rejected.
5. Reset with the new code succeeded. The tab immediately cleared its JWT, user, and cart memory without calling logout.
6. The JWT issued before reset returned 401 from `/users/me`; tokenVersion moved from 0 to 1.
7. The old password failed and the new password logged in. Reload restored the new session through `/users/me` and reloaded the backend cart.
8. Logout of the new session succeeded; tokenVersion moved to 2, the UI cart cleared, and `/cart` redirected to Login.
9. Direct reload of `/reset-password` retained an editable email field without router state.

OTP values were read only from the in-memory SMTP inbox for browser entry, never from the database and never printed. The test fixture and related rows were removed afterward; both original Google users matched the pre-test snapshot.

## Validation commands

`npm run build`, `npm run lint`, `node --test tests/*.test.js`, `git diff --check`.

29 Node tests: 23 previous + 4 recovery contract/validation tests + 2 session cleanup/race tests. Four existing lint warnings remain; no new warnings.

## Scope deferred

Google remains disabled. Profile, Admin, Cart PUT mismatch and Checkout/MyOrders are unchanged. No external SMTP delivery. No production DB or migration.
