# Step 8B — Frontend auth foundation + local login

Baseline: a6f4eca, chore: checkpoint frontend before auth MVP integration.
The baseline excludes node_modules/dist/private env/credentials. Firebase public
web config is unchanged. Step 8B changes are uncommitted; no remote push.

## Development

Use http://localhost:5173 (the existing Backend CORS allowlist uses this origin).
VITE_API_BASE_URL defaults to /api; .env.example contains only that public setting.
Vite proxies /api to http://localhost:8080. No Backend CORS/code change.
Backend must explicitly run auth-mvp with the already migrated test/copy and
hibernate ddl-auto=validate. Never enable this profile on the unmigrated current DB.
The E2E backend was bound to loopback, used the restricted test account and disabled
SMTP. Runtime credentials/config and the temporary fixture script live outside Git.

## State and storage

Only sessionStorage["auth.accessToken"] persists. Legacy localStorage token and
authUser are removed on initialization; no legacy JWT is reused. The eight-field
user profile comes from GET /users/me and stays in memory, never from LoginResponse.user.
Passwords stay only in the form/request and are cleared after submission.
No token, password, Firebase ID token or profile JSON is logged/stored elsewhere.

AuthContext statuses: initializing, authenticated, anonymous, error. Startup with
no token is anonymous; with a token it hydrates /me. A 401 clears the session;
network/5xx (and account-state 403) block protected content and allow retry without
silently deleting the token. Auth operation generations ignore old login/hydration
responses after logout, unmount or another login. StrictMode cleanup invalidates
pending work and unsubscribes the global unauthorized callback.

Axios uses one request interceptor and attaches the current token to requests.
Response handling compares the request's storage revision with the current revision.
Login/logout/hydration handle errors locally; other matching 401 responses expire
only an authenticated current session. 403 never globally logs the user out.
Error parsing is centralized (status/code/message/fieldErrors/retryAfter), with no
raw Axios config/header logs. AuthProvider registers a callback without circular imports.

## Routes and UI

/login is public with email/password. Email is trimmed, password is not trimmed.
After login: save accessToken -> /me -> authenticated -> safe internal return path
or /. Unknown/external return paths are rejected. Phone placeholder is removed.
Google button is deliberately disabled until its own integration step; no legacy
Google exchange runs against the MVP context. Register/verify/reset/profile links
are not exposed as broken navigation.

RequireAuth wraps /cart, /checkout, /orders. Initializing and error never render
protected children. Anonymous users go to Login with their internal destination.
Checkout and MyOrders remain unchanged placeholders. ProductDetail stays public,
disables add while auth is unresolved, and remembers its route when asking to login.
Header reads backend profile from context and awaits logout; no Firebase auth source.

## Logout and cart

Logout sends POST /auth/logout with the current JWT. Frontend hides protected state
immediately; final cleanup runs whether the request succeeds or fails. Network/server
failure warns that server revocation was not confirmed. Logout never DELETEs the cart.
No Firebase signOut/refactor is introduced in this local-only step.

Cart memory is tied to session generation + user ID, not the user object's identity.
Switching session replaces the cart store and disposes pending responses. Only the
latest request can update the active cart; logout clears memory, including in-flight
response races. Updating profile/name alone does not create another cart store.
Cart PUT quantity JSON behavior is intentionally unchanged, including the known
mismatch with Backend's query parameter contract.

## Verification

Commands: npm run build; npm run lint; node --test tests/*.test.js; git diff --check.
No test packages/framework were installed; tests use Node's built-in runner.
19 tests cover auth hydration/401/403/network retry, login and logout failures,
late responses, cart disposal/latest-request behavior, safe redirects, storage,
error sanitization, and interceptor request-revision rules.

Manual browser E2E on auth-mvp + guarded MySQL copy:
- anonymous /cart -> /login;
- LOCAL ACTIVE fixture login -> /me -> correct Header -> /cart;
- add one existing product, cart badge/items displayed;
- reload restores profile and cart;
- Header logout -> anonymous, cart badge cleared, home;
- /cart after logout -> /login, no old cart rendered;
- JWT issued before browser logout -> GET /me returns 401;
- test DB shows version increment and cart item retained by server;
- wrong password stays on Login with INVALID_CREDENTIALS message, no redirect loop.
Two original Google users were checked unchanged. The fixture was created through
register with SMTP disabled, then activated only on the guarded test copy. It and
its OTP/cart records are removed after testing to restore the original copy.
No real email/Google sign-in/current DB mutation was performed.

Baseline lint had 7 warnings, 0 errors. Final lint retains 4 existing warning types/
locations: AuthContext/CartContext mixed exports and existing ProductDetail/
useProductFilter set-state-in-effect. No new warning or lint error is introduced.
Build and all Node tests passed. Frontend dependency/package files and Backend
source are unchanged.

## Remaining scope

Register/Verify/Forgot/Reset/Google/Profile/Admin UI are not implemented. Session
storage is tab-scoped and not XSS-proof. Closing a tab does not revoke backend JWTs.
No refresh token or cross-tab synchronization. Use localhost rather than the
127.0.0.1 browser origin with the current Backend CORS configuration. Production
hosting must provide /api reverse proxy or an appropriate public API base URL.

Temporary backend/Vite servers were stopped after verification; private temporary
runtime/token/snapshot files were removed. No Step 8C work has started.
