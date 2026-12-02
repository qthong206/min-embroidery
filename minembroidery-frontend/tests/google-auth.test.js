import test from 'node:test';
import assert from 'node:assert/strict';
import { createGoogleIdentity, createGoogleApi, googleError, prepareGoogleAccountSelection } from '../src/services/googleAuth.js';
import { createAuthSession } from '../src/services/createAuthSession.js';
import { apiError } from '../src/services/apiError.js';

const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };
function fixture() {
  let token = null;
  const events = [];
  const identity = { signIn: async () => { events.push('popup'); return 'test-id-token'; }, signOut: async () => { events.push('firebase-out'); } };
  const api = { login: async () => ({ accessToken: 'local-jwt' }), firebaseLogin: async body => {
    assert.deepEqual(body, { idToken: 'test-id-token' }); events.push('exchange');
    return { accessToken: 'backend-jwt', user: { id: 999, fullName: 'Wrong envelope profile' } };
  }, logout: async () => { events.push('backend-out'); assert.ok(token); } };
  const userApi = { getMe: async () => { events.push('me'); return { id: 42, role: 'ADMIN', fullName: 'Backend profile' }; } };
  const storage = { getToken: () => token, setToken: value => { token = value; events.push('store'); }, removeToken: () => { token = null; events.push('remove'); }, clearLegacy() {} };
  const session = createAuthSession({ storage, authApi: api, userApi, normalizeError: apiError, googleIdentity: identity, normalizeGoogleError: googleError });
  return { session, identity, api, userApi, storage, events };
}
test('SDK prepares session persistence before popup; only ID token returned, no profile storage', async () => {
  const events=[];
  const identity=createGoogleIdentity({prepare:async()=>events.push('session'),popup:async()=>{events.push('popup');return {user:{getIdToken:async()=>{events.push('id-token');return 'test-id-token';}}};},signOut:async()=>events.push('out')});
  assert.equal(await identity.signIn(),'test-id-token');await identity.signOut();assert.deepEqual(events,['session','popup','id-token','out']);
});
test('each Google login forces the account chooser before persistence preparation', async () => {
  const events=[];
  const provider={setCustomParameters:value=>events.push(['parameters',value])};
  await prepareGoogleAccountSelection({provider,persist:async()=>events.push(['persist'])});
  assert.deepEqual(events,[['parameters',{prompt:'select_account'}],['persist']]);
});
test('exchange allowlist and MVP envelope; public request skips session-401 handler',async()=>{
  const api=createGoogleApi({post:async(...args)=>{assert.deepEqual(args,['/auth/firebase-login',{idToken:'test-only'},{skipSessionHandling:true}]);return {data:{accessToken:'mvp'}};}});
  assert.deepEqual(await api.firebaseLogin({idToken:'test-only',role:'ADMIN'}),{accessToken:'mvp'});
});
test('backend Google response with field "token" is normalized to canonical "accessToken"',async()=>{
  // Backend currently returns { token, userId, ... } instead of { accessToken }.
  // createGoogleApi must normalize this at the API boundary so createAuthSession
  // always receives { accessToken } — it must not rely on createAuthSession
  // to handle multiple field name variants.
  const api=createGoogleApi({post:async()=>({data:{token:'backend-jwt',userId:1,fullName:'Test',email:'t@t.com',role:'USER'}})});
  const result=await api.firebaseLogin({idToken:'any'});
  assert.equal(result.accessToken,'backend-jwt','accessToken must be present after normalization');
  assert.equal(result.userId,1,'other fields must be preserved');
  assert.equal(result.token,'backend-jwt','original token field preserved in spread');
});
test('backend Google response with both token and accessToken — accessToken takes priority',async()=>{
  const api=createGoogleApi({post:async()=>({data:{token:'old-field',accessToken:'canonical-field',userId:2}})});
  const result=await api.firebaseLogin({idToken:'any'});
  assert.equal(result.accessToken,'canonical-field');
});
test('loginGoogle with backend { token } envelope completes session establishment',async()=>{
  // End-to-end: fixture api.firebaseLogin bypasses createGoogleApi intentionally,
  // so simulate the full path through createGoogleApi by using a raw api mock.
  const events=[];
  let storedToken=null;
  const rawApi={post:async()=>({data:{token:'full-path-jwt',userId:10,fullName:'Full Path User',role:'USER'}})};
  const googleApi=createGoogleApi(rawApi);
  const identity={signIn:async()=>{events.push('popup');return 'id-token';},signOut:async()=>{events.push('firebase-out');}};
  const userApi={getMe:async()=>{events.push('me');return {id:10,role:'USER',fullName:'Full Path User'};}};
  const storage={getToken:()=>storedToken,setToken:v=>{storedToken=v;events.push('store');},removeToken:()=>{storedToken=null;events.push('remove');},clearLegacy(){}};
  const session=createAuthSession({storage,authApi:{login:async()=>({accessToken:'local'}),firebaseLogin:(b)=>googleApi.firebaseLogin(b),logout:async()=>{}},userApi,normalizeError:apiError,googleIdentity:identity,normalizeGoogleError:googleError});
  const ok=await session.loginGoogle();
  assert.equal(ok,true,'loginGoogle must succeed with backend { token } response');
  assert.equal(storedToken,'full-path-jwt','token from backend field "token" must be stored');
  assert.equal(session.getSnapshot().status,'authenticated');
  assert.equal(session.getSnapshot().user.id,10);
  assert.ok(!events.includes('firebase-out'),'Firebase should not be signed out on success');
});
test('email login not broken by Google normalization changes',async()=>{
  // Verify email/password login path still works correctly with { accessToken } envelope.
  const f=fixture();
  await f.session.login({email:'user@test.com',password:'pass123'});
  assert.equal(f.session.getSnapshot().status,'authenticated');
  assert.equal(f.storage.getToken(),'local-jwt');
  assert.equal(f.session.getSnapshot().user.id,42);
});
test('Google stores only backend token and authenticates only from /me',async()=>{
  const f=fixture();assert.equal(await f.session.loginGoogle(),true);
  assert.equal(f.storage.getToken(),'backend-jwt');assert.equal(f.session.getSnapshot().user.id,42);
  assert.deepEqual(f.events,['remove','popup','exchange','store','me']);
});
test('reload restores through Backend JWT only; Firebase identity alone never authenticates',async()=>{
  const f=fixture();f.identity.signIn=()=>assert.fail();await f.session.initialize();assert.equal(f.session.getSnapshot().status,'anonymous');
  f.storage.setToken('backend-jwt');await f.session.initialize();assert.equal(f.session.getSnapshot().status,'authenticated');
});
test('local and Google use identical /me establishment',async()=>{
  for(const method of ['login','loginGoogle']) {const f=fixture();await f.session[method]({});assert.equal(f.session.getSnapshot().user.fullName,'Backend profile');assert.equal(f.events.filter(e=>e==='me').length,1);}
});
test('backend conflict cleans Firebase and old Backend token; never merges or hydrates',async()=>{
  const f=fixture();f.storage.setToken('previous');f.api.firebaseLogin=async()=>{throw {response:{status:409,data:{code:'ACCOUNT_EMAIL_CONFLICT'}}};};
  assert.equal(await f.session.loginGoogle(),false);assert.equal(f.storage.getToken(),null);assert.equal(f.session.getSnapshot().status,'anonymous');
  assert.ok(f.events.includes('firebase-out'));assert.ok(!f.events.includes('me'));assert.equal(f.session.getSnapshot().error.code,'ACCOUNT_EMAIL_CONFLICT');
});
test('popup closed is a neutral, sanitized cancellation with no backend call',async()=>{
  const f=fixture();f.identity.signIn=async()=>{throw {code:'auth/popup-closed-by-user',message:'sensitive',customData:{secret:'sensitive'}};};
  await f.session.loginGoogle();assert.equal(f.session.getSnapshot().error.cancelled,true);assert.doesNotMatch(JSON.stringify(f.session.getSnapshot()),/sensitive/);assert.ok(!f.events.includes('exchange'));
});
test('all requested Backend Google codes have safe messages and source',()=>{
  for(const code of ['FIREBASE_TOKEN_INVALID','AUTH_PROVIDER_NOT_ALLOWED','EMAIL_NOT_VERIFIED','ACCOUNT_DISABLED','ACCOUNT_EMAIL_CONFLICT','ACCOUNT_IDENTITY_REVIEW_REQUIRED','IDENTITY_PROVIDER_UNAVAILABLE']) {
    const safe=googleError({response:{status:503,data:{code,message:'sensitive provider error'}}});assert.equal(safe.source,'google');assert.doesNotMatch(safe.message,/sensitive/);assert.ok(safe.message);
  }
  assert.doesNotMatch(googleError({message:'private'}).message,/private/);
  assert.match(googleError({code:'auth/popup-blocked'}).message,/popup/);
});
test('Google /me 401 clears token and Firebase; network failure remains blocked/retryable like local',async()=>{
  for(const status of [401,503]) {const f=fixture();f.userApi.getMe=async()=>{throw {response:{status}};};await f.session.loginGoogle();
    assert.equal(f.session.getSnapshot().status,status===401?'anonymous':'error');assert.equal(f.session.getSnapshot().user,null);
    assert.equal(f.storage.getToken(),status===401?null:'backend-jwt');assert.ok(f.events.includes('firebase-out'));
    if(status===503){f.userApi.getMe=async()=>({id:42});await f.session.initialize();assert.equal(f.session.getSnapshot().status,'authenticated');}
  }
});
test('legacy token envelope is rejected and Firebase cleaned',async()=>{
  const f=fixture();f.api.firebaseLogin=async()=>({token:'legacy',userId:42});await f.session.loginGoogle();assert.equal(f.storage.getToken(),null);assert.equal(f.session.getSnapshot().status,'anonymous');assert.ok(f.events.includes('firebase-out'));
});
test('logout order: Backend then local cleanup then Firebase; Firebase failure cannot restore user',async()=>{
  const f=fixture();await f.session.loginGoogle();f.events.length=0;
  f.identity.signOut=async()=>{f.events.push('firebase-out');assert.equal(f.storage.getToken(),null);assert.equal(f.session.getSnapshot().status,'anonymous');throw Error('private');};
  await f.session.logout();assert.deepEqual(f.events,['backend-out','remove','firebase-out']);assert.equal(f.session.getSnapshot().user,null);
});
test('backend logout network failure still clears Firebase and keeps server warning',async()=>{
  const f=fixture();await f.session.loginGoogle();f.api.logout=async()=>{throw Error('private');};await f.session.logout();assert.equal(f.storage.getToken(),null);assert.ok(f.events.includes('firebase-out'));assert.equal(f.session.getSnapshot().error.code,'LOGOUT_UNCONFIRMED');
});
test('double Google click starts one popup and one exchange',async()=>{
  const f=fixture(),d=deferred();let calls=0;f.identity.signIn=()=>{calls++;return d.promise;};const first=f.session.loginGoogle();assert.equal(await f.session.loginGoogle(),false);d.resolve('test-id-token');await first;assert.equal(calls,1);
});
test('late popup after logout cannot exchange, save token or resurrect user',async()=>{
  const f=fixture(),d=deferred();f.identity.signIn=()=>d.promise;const work=f.session.loginGoogle();await f.session.logout();d.resolve('test-id-token');await work;assert.equal(f.storage.getToken(),null);assert.equal(f.session.getSnapshot().status,'anonymous');assert.ok(!f.events.includes('exchange'));
});
test('late exchange cannot overwrite a newer local session',async()=>{
  const f=fixture(),d=deferred(),started=deferred();f.api.firebaseLogin=()=>{started.resolve();return d.promise;};const work=f.session.loginGoogle();await started.promise;await f.session.login({});d.resolve({accessToken:'old-google'});await work;assert.equal(f.storage.getToken(),'local-jwt');assert.equal(f.session.getSnapshot().status,'authenticated');
});
test('new Google attempt is blocked while prior Firebase cleanup is pending',async()=>{
  const f=fixture(),d=deferred();await f.session.loginGoogle();f.identity.signOut=()=>d.promise;const logout=f.session.logout();await Promise.resolve();assert.equal(await f.session.loginGoogle(),false);d.resolve();await logout;assert.equal(f.storage.getToken(),null);
});
