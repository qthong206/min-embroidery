# Step 8E — Google Sign-In to Auth MVP

Step 8D checkpoint: `8321c46` (`feat(auth): add forgot and reset password UI`). No remote push. Frontend changes only; Firebase project/config, Backend source and database schema are unchanged.

## Flow

The existing GoogleAuthProvider and Firebase config are reused. `firebaseIdentity` sets `browserSessionPersistence`, opens `signInWithPopup`, and obtains the Firebase ID token solely for POST `/auth/firebase-login` with `{idToken}`. The application does not explicitly store this ID token or put Firebase user/profile into AuthContext. Firebase SDK manages its own SESSION persistence internally.

Both local and Google login call the same internal `establish` helper: store only `accessToken` with authStorage, call `/users/me`, and publish authenticated state using that profile. The legacy `{token,userId}` envelope is rejected. Redirects continue through safeReturnTo. Reload uses the Backend token and `/me`; Firebase state alone cannot authenticate the app. No onAuthStateChanged dependency.

## Failure and concurrency

- Popup cancellation gets a neutral inline status. Popup blocked, unsupported domain, provider unavailable and the Backend Google error codes get safe Vietnamese messages. No raw SDK/Axios error is rendered or logged.
- Backend exchange failure signs out Firebase, removes any prior Backend token, and leaves the app anonymous. Conflict errors never trigger linking or email-based merging.
- `/me` failure uses the same behavior as local login: 401 removes the token; network/5xx enters blocked error state with the Backend token retained for retry. Firebase is signed out after the failed Google establishment. Protected content stays hidden.
- A Google operation lock covers popup, exchange and cleanup. Generation checks prevent late popup/exchange/hydration responses from restoring an older session. Another Google attempt cannot start during Firebase cleanup.
- Logout calls Backend with the current token, clears token/user/cart ownership, then signs out Firebase. Backend network failure preserves the existing revoke-warning message. Firebase signOut failure cannot restore Backend/local auth; it is caught without exposing SDK details. Cart data is not deleted on the Backend.

## Verification

- Frontend build passes with no new build warnings.
- Lint has the same four baseline warnings, no errors/new warnings.
- 45 Node tests pass: 29 previous tests + 16 Google tests covering SDK order, payload, MVP envelope, profile source, reload, safe errors, conflict cleanup, logout failures, double-click and stale operations.
- Backend `clean package` passes: 112 tests executed, two opt-in MySQL tests initially skipped.
- Separate opt-in MySQL test run: 2/2 pass with auth-mvp/ddl-auto=validate. Firebase is mocked; both original Google ADMIN/USER identities retain ID/role/UID, receive MVP JWTs and hydrate `/me`. Activation/profile changes roll back, and related tables match the original snapshot.
- Existing Backend Google integration tests cover conflict/no merge, business endpoint role checks, logout revocation and relogin tokenVersion.
- Manual local regression on the real Backend + migrated MySQL copy passes: login, Header from `/me`, protected cart, reload restore, logout and redirect. Pre-logout JWT returns 401 afterward. A disposable LOCAL fixture was activated only in the guarded copy for this regression; SMTP was disabled. Fixture rows were removed and original Google user rows matched the pre-test snapshot.

## Real Google E2E limitation

Clicking the real Google button entered the expected loading/disabled state, but the in-app browser did not expose a Google popup that could be operated and the SDK promise remained pending. No real Google sign-in success or Firebase signOut of a real Google session is claimed. Reload returned the app to anonymous state. No Firebase project/config was changed to bypass this limitation.

Before accepting the real-provider E2E, run the app in a browser that can complete the popup with an authorized Google identity against the test-copy Backend, and verify exchange, `/me`, Header/cart, reload, logout and old JWT rejection. The legacy ADMIN/USER results above are mocked-Firebase integration results, not real Google account logins.

## Deferred

Profile, Admin, account linking, Phone OTP, Cart PUT mismatch, Checkout/MyOrders and UI redesign remain out of scope. No package added. Session synchronization across tabs remains unchanged from the earlier MVP steps.

Firebase API reference used: https://firebase.google.com/docs/reference/js/auth
