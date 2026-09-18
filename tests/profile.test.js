import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuthSession } from '../src/services/createAuthSession.js';
import { apiError } from '../src/services/apiError.js';
import { safeReturnTo } from '../src/services/safeReturnTo.js';

// --- Minimal fixture for profile tests ---
function fixture() {
  let token = 'session-jwt';
  const storage = {
    getToken: () => token,
    setToken: v => { token = v; },
    removeToken: () => { token = null; },
    clearLegacy() {},
  };
  const meProfile = { id: 1, fullName: 'Nguyễn Văn A', email: 'a@test.com', phone: null,
    avatar: null, role: 'USER', authProvider: 'LOCAL', emailVerified: true };
  let patchedProfile = null;
  const userApi = {
    getMe: async () => ({ ...meProfile }),
    updateMe: async (fields) => {
      if (fields._fail) throw { response: { status: 400, data: { code: 'VALIDATION_ERROR', message: 'Lỗi.', fieldErrors: { fullName: 'Họ tên không hợp lệ.' } } } };
      patchedProfile = { ...meProfile, ...fields };
      return patchedProfile;
    },
  };
  const authApi = { login: async () => ({ accessToken: 'jwt' }), logout: async () => {} };
  const session = createAuthSession({ storage, authApi, userApi, normalizeError: apiError });
  return { session, storage, get patchedProfile() { return patchedProfile; } };
}

test('updateUser PATCHes with allowed fields and updates published user', async () => {
  const f = fixture();
  await f.session.initialize();
  assert.equal(f.session.getSnapshot().user.fullName, 'Nguyễn Văn A');

  const updated = await f.session.updateUser({ fullName: 'Tên Mới', phone: '+84901234567' });
  assert.equal(updated.fullName, 'Tên Mới');
  assert.equal(updated.phone, '+84901234567');
  // user in snapshot must be updated immediately
  assert.equal(f.session.getSnapshot().user.fullName, 'Tên Mới');
  assert.equal(f.session.getSnapshot().user.phone, '+84901234567');
});

test('updateUser does not change token or session generation', async () => {
  const f = fixture();
  await f.session.initialize();
  const snap1 = f.session.getSnapshot();
  await f.session.updateUser({ fullName: 'Khác' });
  const snap2 = f.session.getSnapshot();
  // sessionId unchanged (no new generation)
  assert.equal(snap1.sessionId, snap2.sessionId);
  assert.equal(f.storage.getToken(), 'session-jwt');
  assert.equal(snap2.status, 'authenticated');
});

test('updateUser propagates backend fieldErrors without crashing session', async () => {
  const f = fixture();
  await f.session.initialize();
  await assert.rejects(() => f.session.updateUser({ _fail: true }));
  // session must still be authenticated after a PATCH error
  assert.equal(f.session.getSnapshot().status, 'authenticated');
  assert.equal(f.session.getSnapshot().user.fullName, 'Nguyễn Văn A');
});

test('updateMe payload: null phone clears field; omitted fields not sent', async () => {
  let captured;
  const userApi = {
    getMe: async () => ({ id: 1, fullName: 'A', email: 'a@t.com', phone: '0901234567',
      avatar: null, role: 'USER', authProvider: 'LOCAL', emailVerified: true }),
    updateMe: async (fields) => { captured = fields; return { ...fields, id: 1 }; },
  };
  const storage = { getToken: () => 'tok', setToken() {}, removeToken() {}, clearLegacy() {} };
  const authApi = { login: async () => ({ accessToken: 'j' }), logout: async () => {} };
  const session = createAuthSession({ storage, authApi, userApi, normalizeError: apiError });
  await session.initialize();
  await session.updateUser({ fullName: 'B', phone: null });
  assert.deepEqual(captured, { fullName: 'B', phone: null });
  assert.equal('role' in captured, false);
  assert.equal('email' in captured, false);
});

// --- Client-side profile validation ---
function validateProfile(fullName, phone) {
  const errs = {};
  const name = fullName.trim();
  if (!name) { errs.fullName = 'Họ tên không được để trống.'; }
  else if ([...name].length > 255) { errs.fullName = 'Họ tên không được vượt quá 255 ký tự.'; }
  if (phone !== '' && !/^\+?[0-9]{8,15}$/.test(phone)) {
    errs.phone = 'Số điện thoại cần 8–15 chữ số, có thể bắt đầu bằng dấu +.';
  }
  return errs;
}

test('profile validation: empty fullName is rejected', () => {
  assert.ok(validateProfile('', '').fullName);
  assert.ok(validateProfile('  ', '').fullName);
});
test('profile validation: valid fullName passes', () => {
  assert.equal(validateProfile('Nguyễn Văn A', '').fullName, undefined);
});
test('profile validation: fullName > 255 code points is rejected', () => {
  assert.ok(validateProfile('a'.repeat(256), '').fullName);
  assert.equal(validateProfile('a'.repeat(255), '').fullName, undefined);
});
test('profile validation: valid phone formats pass', () => {
  for (const p of ['+84901234567', '0901234567', '12345678', '123456789012345']) {
    assert.equal(validateProfile('A', p).phone, undefined, `phone ${p} should pass`);
  }
});
test('profile validation: invalid phone is rejected; empty clears', () => {
  assert.ok(validateProfile('A', 'abc').phone);
  assert.ok(validateProfile('A', '+').phone);
  assert.ok(validateProfile('A', '123').phone); // < 8 digits
  assert.equal(validateProfile('A', '').phone, undefined); // empty = clear
});

// --- safeReturnTo now includes /profile ---
test('safeReturnTo accepts /profile', () => {
  assert.equal(safeReturnTo('/profile'), '/profile');
});
