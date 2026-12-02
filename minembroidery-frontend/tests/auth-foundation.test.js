import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuthSession } from '../src/services/createAuthSession.js';
import { createCartSession } from '../src/services/createCartSession.js';
import { apiError, isCurrentSession401 } from '../src/services/apiError.js';
import { safeReturnTo } from '../src/services/safeReturnTo.js';
const deferred = () => { let resolve, reject; const promise = new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject}; };
function fixture(token=null) {
  let me = async()=>({id:1,fullName:'Profile',avatar:null});
  let login = async()=>({accessToken:'new',user:{id:99}});
  let logout = async()=>{};
  const store={getToken:()=>token,setToken:t=>{token=t;},removeToken:()=>{token=null;},clearLegacy:()=>{}};
  const session=createAuthSession({storage:store,authApi:{login:c=>login(c),logout:()=>logout()},userApi:{getMe:()=>me()},normalizeError:apiError});
  return {session,store,setMe:fn=>{me=fn;},setLogin:fn=>{login=fn;},setLogout:fn=>{logout=fn;}};
}
test('empty startup anonymous; no /me',async()=>{const f=fixture();f.setMe(()=>assert.fail());await f.session.initialize();assert.equal(f.session.getSnapshot().status,'anonymous');});
test('reload hydrates /me, not cached profile',async()=>{const f=fixture('old');await f.session.initialize();assert.equal(f.session.getSnapshot().user.fullName,'Profile');});
test('local login uses /me and preserves password whitespace',async()=>{const f=fixture();f.setLogin(async c=>{assert.equal(c.password,' password1 ');return {accessToken:'new',user:{id:99}};});await f.session.login({email:'x',password:' password1 '});assert.equal(f.session.getSnapshot().user.id,1);assert.equal(f.store.getToken(),'new');});
test('hydration 401 clears token',async()=>{const f=fixture('old');f.setMe(async()=>{throw {response:{status:401}};});await f.session.initialize();assert.equal(f.store.getToken(),null);assert.equal(f.session.getSnapshot().status,'anonymous');});
test('network hydration retains token and supports retry',async()=>{const f=fixture('old');f.setMe(async()=>{throw Error('private');});await f.session.initialize();assert.equal(f.session.getSnapshot().status,'error');assert.equal(f.store.getToken(),'old');f.setMe(async()=>({id:2}));await f.session.initialize();assert.equal(f.session.getSnapshot().user.id,2);});
test('403 hydration blocks content without deleting token',async()=>{const f=fixture('old');f.setMe(async()=>{throw {response:{status:403,data:{code:'ACCOUNT_DISABLED'}}};});await f.session.initialize();assert.equal(f.session.getSnapshot().status,'error');assert.equal(f.store.getToken(),'old');});
test('late A hydration cannot overwrite session B',async()=>{const f=fixture('A'),d=deferred();f.setMe(()=>d.promise);const a=f.session.initialize();await f.session.logout();f.setMe(async()=>({id:2}));await f.session.login({});d.resolve({id:1});await a;assert.equal(f.session.getSnapshot().user.id,2);});
test('late login after logout cannot resurrect token',async()=>{const f=fixture(),d=deferred();f.setLogin(()=>d.promise);const a=f.session.login({});await f.session.logout();d.resolve({accessToken:'A'});await a;assert.equal(f.store.getToken(),null);});
test('failed logout always clears local state',async()=>{const f=fixture('old');await f.session.initialize();f.setLogout(async()=>{throw Error('private');});await f.session.logout();assert.equal(f.store.getToken(),null);assert.equal(f.session.getSnapshot().status,'anonymous');assert.match(f.session.getSnapshot().error.message,/chưa xác nhận/);});
test('global unauthorized affects authenticated session only',async()=>{const f=fixture('old');f.session.unauthorized();assert.equal(f.store.getToken(),'old');await f.session.initialize();f.session.unauthorized();assert.equal(f.store.getToken(),null);});
test('dispose drops pending hydration',async()=>{const f=fixture('old'),d=deferred();f.setMe(()=>d.promise);const task=f.session.initialize();f.session.dispose();d.resolve({id:1});await task;assert.notEqual(f.session.getSnapshot().status,'authenticated');});
test('login 401 stays form error, does not auto-authenticate',async()=>{const f=fixture();f.setLogin(async()=>{throw {response:{status:401,data:{code:'INVALID_CREDENTIALS',message:'Safe'}}};});await f.session.login({});assert.equal(f.session.getSnapshot().error.code,'INVALID_CREDENTIALS');assert.equal(f.session.getSnapshot().status,'anonymous');});
test('cart dispose removes memory and ignores late response without DELETE',async()=>{const d=deferred();let deletes=0;const s=createCartSession({api:{get:()=>d.promise,delete:()=>{deletes++;}},normalizeError:apiError});const task=s.activate();s.dispose();d.resolve({data:{items:[{id:1}],totalAmount:10}});await task;assert.deepEqual(s.getSnapshot().cart.items,[]);assert.equal(deletes,0);});
test('cart latest request wins',async()=>{const a=deferred(),b=deferred();let count=0;const s=createCartSession({api:{get:()=>++count===1?a.promise:b.promise},normalizeError:apiError});const first=s.activate(),second=s.refreshCart();b.resolve({data:{items:[{id:2}]}});await second;a.resolve({data:{items:[{id:1}]}});await first;assert.equal(s.getSnapshot().cart.items[0].id,2);});
test('internal redirects only',()=>{for(const value of ['https://evil.test','//evil.test','/\\evil.test','/login','/\nevil'])assert.equal(safeReturnTo(value),'/');assert.equal(safeReturnTo('/product/1?x=y'),'/product/1?x=y');assert.equal(safeReturnTo('/cart'),'/cart');assert.equal(safeReturnTo('/profile'),'/profile');});
test('safe errors and Retry-After',()=>{const error=apiError({message:'SECRET',config:{Authorization:'SECRET'},response:{status:429,data:{code:'RATE_LIMITED',message:'Wait',fieldErrors:{}},headers:{'retry-after':'60'}}});assert.equal(error.retryAfter,60);assert.equal(JSON.stringify(error).includes('SECRET'),false);assert.equal(apiError(Error('SECRET')).message.includes('SECRET'),false);});

test('global interceptor ignores login errors, stale revisions, anonymous requests and 403',()=>{
  const make=(status,config)=>({response:{status},config});
  assert.equal(isCurrentSession401(make(401,{authHadToken:true,authRevision:2}),2),true);
  assert.equal(isCurrentSession401(make(401,{authHadToken:true,authRevision:1}),2),false);
  assert.equal(isCurrentSession401(make(401,{authHadToken:true,authRevision:2,skipSessionHandling:true}),2),false);
  assert.equal(isCurrentSession401(make(401,{authHadToken:false,authRevision:2}),2),false);
  assert.equal(isCurrentSession401(make(403,{authHadToken:true,authRevision:2}),2),false);
});
test('anonymous cart cannot fetch even if activated',async()=>{
 const s=createCartSession({enabled:false,api:{get:()=>assert.fail()},normalizeError:apiError});await s.activate();assert.deepEqual(s.getSnapshot().cart.items,[]);
});
test('storage only writes accessToken and removes only the two legacy keys',async()=>{
 const session=new Map(),local=new Map([['token','old'],['authUser','old'],['unrelated','keep']]);
 globalThis.sessionStorage={getItem:k=>session.get(k)||null,setItem:(k,v)=>session.set(k,v),removeItem:k=>session.delete(k)};
 globalThis.localStorage={removeItem:k=>local.delete(k)};
 const {authStorage}=await import('../src/services/authStorage.js');
 authStorage.clearLegacy();authStorage.setToken('test-only');assert.deepEqual([...session.keys()],['auth.accessToken']);
 assert.deepEqual([...local.keys()],['unrelated']);authStorage.removeToken();assert.equal(session.size,0);
 delete globalThis.sessionStorage;delete globalThis.localStorage;
});
test('reset cleanup clears token/user and changes cart owner without logout or hydration',async()=>{
 const f=fixture('old');await f.session.initialize();const before=f.session.getSnapshot().sessionId;
 f.setLogout(()=>assert.fail('must not logout revoked JWT'));f.setMe(()=>assert.fail('must not hydrate after reset'));
 f.session.clearLocalSession();assert.equal(f.store.getToken(),null);assert.equal(f.session.getSnapshot().status,'anonymous');
 assert.equal(f.session.getSnapshot().user,null);assert.equal(f.session.getSnapshot().error,null);
 assert.ok(f.session.getSnapshot().sessionId>before);
});
test('reset cleanup rejects late hydration and late login results',async()=>{
 const f=fixture('old'),d=deferred();f.setMe(()=>d.promise);const work=f.session.initialize();
 f.session.clearLocalSession();d.resolve({id:1});await work;assert.equal(f.session.getSnapshot().status,'anonymous');
 const login=deferred();f.setLogin(()=>login.promise);const pending=f.session.login({});f.session.clearLocalSession();
 login.resolve({accessToken:'late'});await pending;assert.equal(f.store.getToken(),null);assert.equal(f.session.getSnapshot().user,null);
});
