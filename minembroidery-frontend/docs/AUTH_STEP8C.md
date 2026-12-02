# Step 8C — Register / Verify Email / Resend

Builds on checkpoint `5335a7c`; only frontend changes. No package additions.

## Public routes and requests

- `/register`: fullName, email, password, confirmPassword. POST `/auth/register` sends only fullName/email/password. Success navigates to `/verify-email` with email in router state.
- `/verify-email`: editable email and six-character numeric OTP. POST `/auth/verify-email`; success navigates to Login with success notice and email prefill. No automatic login.
- Resend on Verify uses POST `/auth/resend-verification`, sends only email, displays the generic server message unchanged. Countdown is driven only by a 429 response's actual Retry-After.
- Login links to Register and, on EMAIL_NOT_VERIFIED, Verify Email.

No password, confirmation or OTP is placed in storage, router state or URL. These endpoints do not change AuthContext, JWT or cart state. Public auth requests opt out of global session-401 handling.

## Validation and errors

Password is preserved verbatim; at least eight Unicode code points, one Unicode letter and decimal digit, maximum 72 UTF-8 bytes, no NUL. Confirmation must match. Name is trimmed and required (max 255); email is trimmed and validated. Backend remains authoritative.

Field errors are rendered next to the relevant input. Known business codes have Vietnamese messages. EMAIL_DELIVERY_UNAVAILABLE explains possible pending account creation and links to Verify/Resend. No raw Axios exception/config is rendered or logged. Shared request hook blocks duplicate requests and ignores results after unmount. Forms use labels, error descriptions and a narrow responsive layout.

## Checks

- `npm run build`
- `npm run lint`: four existing baseline warnings; no new warnings/errors.
- `node --test tests/*.test.js`: 23 tests (19 foundation + 4 registration).
- `git diff --check`

E2E uses the existing migrated MySQL test/copy with auth-mvp and ddl-auto=validate. A disposable SMTP sink binds only to loopback, retains mail in memory and does not log OTP or send external email. Runtime settings and fixtures are not committed. Production/current DB is not used.

## Deferred

Forgot/reset UI, Google integration (button remains disabled), Profile, Admin, Checkout/MyOrders work and Cart PUT mismatch remain outside this step.

## Manual E2E result

Passed using MySQL copy `auth_mvp_test_20260917_9fbc19` and the packaged Backend with auth-mvp/validate:

1. Browser Register redirects to Verify; DB read-only assertion confirms LOCAL / USER / PENDING_VERIFICATION and a password hash exists.
2. Login before Verify is rejected with EMAIL_NOT_VERIFIED and a working Verify link.
3. Wrong OTP shows an inline error. Resend returns the generic message; an early resend returns a real Retry-After countdown.
4. A later resend delivers a new code. Previous code is rejected; new code verifies successfully and redirects to Login with success notice.
5. Login succeeds; /me supplies Header profile. Reload restores authenticated cart.
6. Add one product, then logout: cart disappears from UI, /cart redirects to Login, old JWT receives 401, backend cart remains intact.
7. Invalid credentials still show the intended inline message. Reload Verify retains an editable email field and validates empty email/OTP.
8. Read-only DB assertion confirms ACTIVE, emailVerifiedAt set, tokenVersion incremented after logout.

OTP was read from the disposable SMTP inbox, never from DB and never printed to logs. Test fixture and its cart/OTP rows were removed afterwards. Both original Google users match the pre-test snapshot. Temporary servers were stopped and temporary credential/token files removed. No Backend source changes or schema migration.
