import test from 'node:test';
import assert from 'node:assert/strict';
import { resetErrors, recoveryMessage, createPasswordRecoveryApi } from '../src/services/passwordRecovery.js';
import { registerErrors } from '../src/services/registration.js';
import { apiError } from '../src/services/apiError.js';
const valid = { email: ' user@example.test ', otp: '012345', newPassword: ' NewPassword123 ', confirmPassword: ' NewPassword123 ' };
test('Reset and Register apply the same byte/Unicode/whitespace password policy', () => {
  assert.deepEqual(resetErrors(valid), {});
  for (const password of ['short1', 'NoDigitsHere', '12345678', 'é'.repeat(36)+'a1', 'Abc12345\0', 'a'.repeat(71)+'1', '  Abcd1 ', 'MậtKhẩu١']) {
    const reset = resetErrors({ ...valid, newPassword: password, confirmPassword: password });
    const register = registerErrors({ fullName: 'Name', email: valid.email, password, confirmPassword: password });
    assert.equal(reset.newPassword, register.password);
  }
  assert.ok(resetErrors({ ...valid, confirmPassword: valid.newPassword.trim() }).confirmPassword);
  assert.ok(resetErrors({ ...valid, email: 'invalid' }).email);
});
test('OTP must be exactly six ASCII digits, preserving leading zero', () => {
  for (const otp of ['12345', '1234567', ' 012345', 'abcdef']) assert.ok(resetErrors({ ...valid, otp }).otp);
  assert.equal(resetErrors(valid).otp, undefined);
});
test('Reset payload allowlist and shared forgot/resend endpoint', async () => {
  const calls=[];
  const api=createPasswordRecoveryApi({post:async(...args)=>{calls.push(args);return {data:{message:'generic message'}};}});
  assert.deepEqual(await api.forgotPassword({email:valid.email,role:'ADMIN'}),{message:'generic message'});
  await api.forgotPassword({email:valid.email});
  await api.resetPassword({...valid,role:'ADMIN',tokenVersion:99});
  assert.deepEqual(calls,[
    ['/auth/forgot-password',{email:'user@example.test'},{skipSessionHandling:true}],
    ['/auth/forgot-password',{email:'user@example.test'},{skipSessionHandling:true}],
    ['/auth/reset-password',{email:'user@example.test',otp:'012345',newPassword:valid.newPassword},{skipSessionHandling:true}],
  ]);
});
test('Recovery errors use safe messages, correct password field and actual Retry-After', () => {
  const error=apiError({response:{status:400,data:{code:'VALIDATION_ERROR',message:'Invalid',fieldErrors:{newPassword:'Weak password'}}}});
  assert.deepEqual(error.fieldErrors,{newPassword:'Weak password'});
  assert.match(recoveryMessage({code:'OTP_INVALID_OR_EXPIRED'}),/hết hạn/);
  assert.match(recoveryMessage({code:'OTP_ATTEMPTS_EXCEEDED'}),/mới/);
  assert.match(recoveryMessage({code:'AUTH_STATE_CONFLICT'}),/không phù hợp/);
  assert.equal(apiError({response:{status:429,headers:{'retry-after':'23'}}}).retryAfter,23);
  assert.equal(apiError({response:{status:202}}).retryAfter,null);
  assert.doesNotMatch(recoveryMessage(apiError({response:{status:503,data:{message:'private SMTP diagnostic'}}})),/private/);
});
