import test from 'node:test';
import assert from 'node:assert/strict';
import { createCartSession } from '../src/services/createCartSession.js';
import { apiError } from '../src/services/apiError.js';
import { readFile } from 'node:fs/promises';

const source = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('cart clear-all is a destructive action with explicit confirmation', async () => {
  const cart = await source('../src/pages/Cart.jsx');
  assert.match(cart, /Xóa toàn bộ giỏ hàng\?/);
  assert.match(cart, /Bạn có chắc chắn muốn xóa tất cả sản phẩm khỏi giỏ hàng\?/);
  assert.match(cart, /role="alertdialog"/);
  assert.match(cart, />Hủy<\/button>/);
  assert.match(cart, /"Xóa tất cả"/);
  assert.doesNotMatch(cart, /Tính ở bước thanh toán/);
  assert.match(cart, /navigate\(`\/product\/\$\{item\.productId\}`\)/);
  assert.match(cart, /<AdminModal/);
  assert.doesNotMatch(cart, /🛒/);
});

test('updateCartItem sends PUT /cart/items/:id with JSON body { quantity }', async () => {
  const calls = [];
  const api = {
    get: async (url) => {
      calls.push({ method: 'GET', url });
      return { data: { items: [{ id: 42, quantity: 5, subtotal: 500000 }], totalAmount: 500000 } };
    },
    put: async (url, body) => {
      calls.push({ method: 'PUT', url, body });
      return { data: { items: [{ id: 42, quantity: 5, subtotal: 500000 }], totalAmount: 500000 } };
    },
  };

  const session = createCartSession({ api, normalizeError: apiError, enabled: true });
  await session.activate();
  calls.length = 0; // Clear activation GET

  await session.updateCartItem(42, 5);

  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0], {
    method: 'PUT',
    url: '/cart/items/42',
    body: { quantity: 5 },
  });
  assert.deepEqual(calls[1], {
    method: 'GET',
    url: '/cart',
  });
  assert.equal(session.getSnapshot().cart.items[0].quantity, 5);
});

test('updateCartItem rejects with NOT_LOGGED_IN when session is not active', async () => {
  const session = createCartSession({
    api: { put: async () => assert.fail('should not call api') },
    normalizeError: apiError,
    enabled: false,
  });

  await assert.rejects(
    async () => session.updateCartItem(42, 3),
    { message: 'NOT_LOGGED_IN' }
  );
});

test('updateCartItem propagates api errors to caller', async () => {
  const api = {
    get: async () => ({ data: { items: [], totalAmount: 0 } }),
    put: async () => {
      const err = new Error('Bad Request');
      err.response = { status: 400, data: { code: 'VALIDATION_ERROR', message: 'Dữ liệu không hợp lệ.' } };
      throw err;
    },
  };

  const session = createCartSession({ api, normalizeError: apiError, enabled: true });
  await session.activate();

  await assert.rejects(
    async () => session.updateCartItem(42, 0),
    (err) => err.response?.data?.code === 'VALIDATION_ERROR'
  );
});
