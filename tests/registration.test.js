import { passwordError } from "../src/services/authValidation.js";
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerErrors, createRegistrationApi, registrationMessage } from '../src/services/registration.js';
import { apiError } from '../src/services/apiError.js';
import { readFile } from 'node:fs/promises';
test('password UTF-8 boundary, Unicode letters/digits and whitespace', () => {
  assert.equal(passwordError('a'.repeat(71) + '1'), null);
  assert.ok(passwordError('a'.repeat(72) + '1'));
  assert.equal(passwordError('é'.repeat(35) + 'a1'), null);
  assert.ok(passwordError('é'.repeat(36) + 'a1'));
  assert.equal(passwordError('  Abcd1 '), null);
  assert.equal(passwordError('MậtKhẩu١'), null);
  for (const value of ['abc123', 'abcdefgh', '12345678', 'Abc12345\0']) assert.ok(passwordError(value));
});
test('registration fields and confirmation validation', () => {
  const form = { fullName: ' Test ', email: ' user@example.test ', password: 'Password123 ', confirmPassword: 'Password123 ' };
  assert.deepEqual(registerErrors(form), {});
  assert.ok(registerErrors({ ...form, confirmPassword: 'Password123' }).confirmPassword);
  assert.ok(registerErrors({ ...form, fullName: ' ' }).fullName);
  assert.ok(registerErrors({ ...form, email: 'invalid' }).email);
});
test('API sends allowlisted fields only; password and leading zero OTP preserved', async () => {
  const calls = [];
  const client = createRegistrationApi({ post: async (...args) => { calls.push(args); return { data: { message: 'ok' } }; } });
  assert.deepEqual(await client.register({ fullName: ' Test ', email: ' user@example.test ', password: ' Secret123 ', confirmPassword: ' Secret123 ', role: 'ADMIN' }), { message: 'ok' });
  await client.verifyEmail({ email: ' user@example.test ', otp: '012345', role: 'ADMIN' });
  await client.resendVerification({ email: ' user@example.test ', status: 'ACTIVE' });
  assert.deepEqual(calls, [
    ['/auth/register', { fullName: 'Test', email: 'user@example.test', password: ' Secret123 ' }, { skipSessionHandling: true }],
    ['/auth/verify-email', { email: 'user@example.test', otp: '012345' }, { skipSessionHandling: true }],
    ['/auth/resend-verification', { email: 'user@example.test' }, { skipSessionHandling: true }],
  ]);
});
test('error mapping preserves fields/retry and explains SMTP partial success safely', () => {
  const smtp = apiError({ response: { status: 503, data: { code: 'EMAIL_DELIVERY_UNAVAILABLE', message: 'sensitive provider diagnostic' } } });
  assert.match(registrationMessage(smtp), /có thể đã được tạo/);
  assert.doesNotMatch(registrationMessage(smtp), /sensitive/);
  const limited = apiError({ response: { status: 429, headers: { 'retry-after': '37' }, data: { code: 'RATE_LIMITED' } } });
  assert.equal(limited.retryAfter, 37);
  assert.equal(apiError({ response: { status: 202, data: {} } }).retryAfter, null);
  const fields = apiError({ response: { status: 400, data: { code: 'VALIDATION_ERROR', fieldErrors: { email: 'invalid' } } } });
  assert.deepEqual(fields.fieldErrors, { email: 'invalid' });
  assert.match(registrationMessage({ code: 'OTP_ATTEMPTS_EXCEEDED' }), /gửi lại/);
});

test('VerifyEmail hides the redundant email field after registration but keeps direct-route fallback', async () => {
  const source = await readFile(new URL('../src/pages/VerifyEmail.jsx', import.meta.url), 'utf8');
  assert.match(source, /emailLocked = Boolean\(location\.state\?\.registered && registeredEmail\)/);
  assert.match(source, /\{!emailLocked && \(/);
  assert.match(source, /Nhập mã xác minh 6 số đã gửi tới hòm thư/);
  assert.match(source, /Nhập email và mã xác minh 6 số/);
});

test('Register keeps one clear heading without repeating the shop brand', async () => {
  const source = await readFile(new URL('../src/pages/Register.jsx', import.meta.url), 'utf8');
  assert.match(source, /AuthCard title="Đăng ký tài khoản" showBrand={false}/);
  assert.doesNotMatch(source, />MIN EMBROIDERY</);
  assert.match(source, /Mật khẩu gồm ít nhất 8 ký tự, có chữ và số/);
});
