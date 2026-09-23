import test from "node:test";
import assert from "node:assert/strict";
import { createShippingService } from "../src/services/createShippingService.js";
import { createOrderService } from "../src/services/createOrderService.js";
import { createCheckoutSession } from "../src/services/createCheckoutSession.js";
import { apiError } from "../src/services/apiError.js";
import { readFile } from "node:fs/promises";

const source = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("checkout presents polished customer copy and outline section icons", async () => {
  const checkout = await source("../src/pages/Checkout.jsx");
  assert.match(checkout, /Bạn chưa có địa chỉ giao hàng/);
  assert.match(checkout, /Thêm địa chỉ để tiếp tục đặt hàng/);
  assert.match(checkout, /Giao hàng hỏa tốc/);
  assert.doesNotMatch(checkout, /Xteam|ví điện tử|xác thực bởi backend/);
  assert.match(checkout, /Thanh toán trực tiếp khi đơn hàng được giao đến/);
  assert.match(checkout, /Thanh toán qua VietQR/);
  assert.match(checkout, /Ghi chú cho đơn hàng \(không bắt buộc\)/);
  for (const icon of ["MapPinIcon", "TruckIcon", "CreditCardIcon"]) {
    assert.match(checkout, new RegExp(`<${icon}`));
  }
});

function createMockApi() {
  const calls = [];
  return {
    calls,
    get: async (url, config) => {
      calls.push({ method: "GET", url, config });
      return { data: [] };
    },
    post: async (url, body, config) => {
      calls.push({ method: "POST", url, body, config });
      return { data: { id: 100, ...body } };
    },
    put: async (url, body, config) => {
      calls.push({ method: "PUT", url, body, config });
      return { data: { id: 100, ...body } };
    },
    delete: async (url, config) => {
      calls.push({ method: "DELETE", url, config });
      return { data: null };
    },
  };
}

// ── 1. shipping service gửi đúng payload ──
test("1. shipping service sends exact payload ({ province, district, ward, isExpress })", async () => {
  const mockApi = createMockApi();
  mockApi.post = async (url, body) => {
    mockApi.calls.push({ method: "POST", url, body });
    return {
      data: {
        fee: 30000,
        deliveryType: "Tiêu chuẩn",
        note: "Thời gian giao hàng dự kiến...",
      },
    };
  };

  const service = createShippingService(mockApi);
  const result = await service.calculateShipping({
    province: " Hà Nội ",
    district: " Cầu Giấy ",
    ward: " Dịch Vọng Hậu ",
    isExpress: false,
  });

  assert.equal(mockApi.calls.length, 1);
  assert.equal(mockApi.calls[0].url, "/shipping/calculate");
  assert.deepEqual(mockApi.calls[0].body, {
    province: "Hà Nội",
    district: "Cầu Giấy",
    ward: "Dịch Vọng Hậu",
    isExpress: false,
  });
  assert.equal(result.fee, 30000);
});

// ── 2. order service gửi đúng OrderRequest ──
test("2. order service sends exact OrderRequest ({ addressId, paymentMethod, isExpressShipping, customerNote })", async () => {
  const mockApi = createMockApi();
  mockApi.post = async (url, body) => {
    mockApi.calls.push({ method: "POST", url, body });
    return {
      data: {
        id: 101,
        status: "PENDING",
        customerName: "Nguyễn Văn A",
        customerPhone: "0901234567",
        shippingAddress: "123 Cầu Giấy, Dịch Vọng, Hà Nội",
        paymentMethod: "COD",
        qrCodeData: null,
        shippingFee: 30000,
        isExpressShipping: false,
        totalAmount: 330000,
        createdAt: "2026-09-18T10:00:00",
        items: [],
      },
    };
  };

  const service = createOrderService(mockApi);
  const order = await service.createOrder({
    addressId: 12,
    paymentMethod: "COD",
    isExpressShipping: false,
    customerNote: "Giao giờ hành chính",
  });

  assert.equal(mockApi.calls.length, 1);
  assert.equal(mockApi.calls[0].url, "/orders");
  assert.deepEqual(mockApi.calls[0].body, {
    addressId: 12,
    paymentMethod: "COD",
    isExpressShipping: false,
    customerNote: "Giao giờ hành chính",
  });
  assert.equal(order.id, 101);
});

// ── 3. default address được chọn tự động khi load ──
test("3. default address is selected when loading addresses", async () => {
  const addressList = [
    { id: 1, customerName: "Người 1", phone: "0901111111", province: "Hà Nội", ward: "Dịch Vọng", isDefault: false },
    { id: 2, customerName: "Người 2", phone: "0902222222", province: "Hà Nội", ward: "Cầu Giấy", isDefault: true },
  ];
  const addressService = { getMyAddresses: async () => addressList };
  const shippingService = {
    calculateShipping: async () => ({ fee: 28000, deliveryType: "Tiêu chuẩn", note: "..." }),
  };
  const orderService = { createOrder: async () => ({}) };

  const session = createCheckoutSession({ addressService, shippingService, orderService });
  await session.loadAddresses();

  const state = session.getSnapshot();
  assert.equal(state.selectedAddressId, 2);
  assert.equal(state.addresses.length, 2);
  assert.equal(state.shippingFee, 28000);
});

// Fallback to first address if no default
test("3b. fallback to first address when no address is marked as default", async () => {
  const addressList = [
    { id: 10, customerName: "Người 1", phone: "0901111111", province: "Hà Nội", ward: "Dịch Vọng", isDefault: false },
    { id: 20, customerName: "Người 2", phone: "0902222222", province: "Hà Nội", ward: "Cầu Giấy", isDefault: false },
  ];
  const addressService = { getMyAddresses: async () => addressList };
  const shippingService = {
    calculateShipping: async () => ({ fee: 25000, deliveryType: "Tiêu chuẩn", note: "..." }),
  };
  const orderService = { createOrder: async () => ({}) };

  const session = createCheckoutSession({ addressService, shippingService, orderService });
  await session.loadAddresses();

  const state = session.getSnapshot();
  assert.equal(state.selectedAddressId, 10);
});

// ── 4. không có address → không thể đặt hàng ──
test("4. no address prevents placing order and canSubmit returns false", async () => {
  const addressService = { getMyAddresses: async () => [] };
  const shippingService = { calculateShipping: async () => ({ fee: 25000 }) };
  const orderService = { createOrder: async () => ({}) };

  const session = createCheckoutSession({ addressService, shippingService, orderService });
  await session.loadAddresses();

  const cartItems = [{ id: 1, productName: "Khăn thêu", quantity: 1, subtotal: 100000 }];
  assert.equal(session.canSubmit(cartItems), false);

  await assert.rejects(
    async () => session.submitOrder(cartItems),
    { message: "Vui lòng chọn hoặc thêm địa chỉ giao hàng." }
  );
});

// ── 5. đổi address → recalculate shipping ──
test("5. change address triggers recalculate shipping for new address", async () => {
  const addressList = [
    { id: 1, customerName: "Người 1", province: "Hà Nội", ward: "Dịch Vọng", isDefault: true },
    { id: 2, customerName: "Người 2", province: "Hồ Chí Minh", ward: "Bến Nghé", isDefault: false },
  ];
  const addressService = { getMyAddresses: async () => addressList };
  const shippingCalls = [];
  const shippingService = {
    calculateShipping: async (payload) => {
      shippingCalls.push(payload);
      return { fee: payload.province === "Hà Nội" ? 25000 : 45000, deliveryType: "Tiêu chuẩn", note: "..." };
    },
  };
  const orderService = { createOrder: async () => ({}) };

  const session = createCheckoutSession({ addressService, shippingService, orderService });
  await session.loadAddresses();
  assert.equal(session.getSnapshot().shippingFee, 25000);

  await session.selectAddress(2);
  const state = session.getSnapshot();
  assert.equal(state.selectedAddressId, 2);
  assert.equal(state.shippingFee, 45000);
  assert.equal(shippingCalls.length, 2);
  assert.equal(shippingCalls[1].province, "Hồ Chí Minh");
  assert.equal(shippingCalls[1].ward, "Bến Nghé");
});

// ── 6. đổi standard/express → recalculate shipping ──
test("6. toggle standard/express recalculates shipping fee with isExpress flag", async () => {
  const addressList = [
    { id: 1, customerName: "Người 1", province: "Hà Nội", ward: "Dịch Vọng", isDefault: true },
  ];
  const addressService = { getMyAddresses: async () => addressList };
  const shippingCalls = [];
  const shippingService = {
    calculateShipping: async (payload) => {
      shippingCalls.push(payload);
      return {
        fee: payload.isExpress ? 50000 : 30000,
        deliveryType: payload.isExpress ? "Hỏa tốc" : "Tiêu chuẩn",
        note: "...",
      };
    },
  };
  const orderService = { createOrder: async () => ({}) };

  const session = createCheckoutSession({ addressService, shippingService, orderService });
  await session.loadAddresses();
  assert.equal(session.getSnapshot().shippingFee, 30000);

  // Switch to Express
  await session.setExpress(true);
  let state = session.getSnapshot();
  assert.equal(state.isExpress, true);
  assert.equal(state.shippingFee, 50000);
  assert.equal(state.shippingInfo.deliveryType, "Hỏa tốc");

  // Switch back to Standard
  await session.setExpress(false);
  state = session.getSnapshot();
  assert.equal(state.isExpress, false);
  assert.equal(state.shippingFee, 30000);
  assert.equal(shippingCalls.length, 3);
  assert.equal(shippingCalls[1].isExpress, true);
  assert.equal(shippingCalls[2].isExpress, false);
});

// ── 7. SHIPPING_UNAVAILABLE được propagate ──
test("7. SHIPPING_UNAVAILABLE error is safely captured and disables order submission", async () => {
  const addressList = [
    { id: 1, customerName: "Người 1", province: "Hà Nội", ward: "Dịch Vọng", isDefault: true },
  ];
  const addressService = { getMyAddresses: async () => addressList };
  const shippingService = {
    calculateShipping: async () => {
      const err = new Error("Dịch vụ tính phí vận chuyển tạm thời không khả dụng.");
      err.response = {
        status: 503,
        data: {
          code: "SHIPPING_UNAVAILABLE",
          message: "Dịch vụ tính phí vận chuyển tạm thời không khả dụng. Vui lòng thử lại sau.",
        },
      };
      throw err;
    },
  };
  const orderService = { createOrder: async () => ({}) };

  const session = createCheckoutSession({
    addressService,
    shippingService,
    orderService,
    normalizeError: apiError,
  });

  await session.loadAddresses();

  const state = session.getSnapshot();
  assert.equal(state.shippingFee, null);
  assert.ok(state.shippingError);
  assert.match(state.shippingError, /không khả dụng/i);

  const cartItems = [{ id: 1, productName: "Khăn thêu", quantity: 1, subtotal: 100000 }];
  assert.equal(session.canSubmit(cartItems), false);

  await assert.rejects(
    async () => session.submitOrder(cartItems),
    { message: "Chưa thể tính phí vận chuyển cho địa chỉ này. Vui lòng thử lại." }
  );
});

// ── 8. COD gửi đúng paymentMethod ──
test("8. COD order sends paymentMethod: 'COD'", async () => {
  const addressList = [
    { id: 1, customerName: "Người 1", province: "Hà Nội", ward: "Dịch Vọng", isDefault: true },
  ];
  const addressService = { getMyAddresses: async () => addressList };
  const shippingService = {
    calculateShipping: async () => ({ fee: 30000, deliveryType: "Tiêu chuẩn" }),
  };
  let capturedPayload = null;
  const orderService = {
    createOrder: async (payload) => {
      capturedPayload = payload;
      return {
        id: 201,
        status: "PENDING",
        paymentMethod: "COD",
        totalAmount: 130000,
      };
    },
  };

  const session = createCheckoutSession({ addressService, shippingService, orderService });
  await session.loadAddresses();
  session.setPaymentMethod("COD");

  const cartItems = [{ id: 1, productName: "Khăn thêu", quantity: 1, subtotal: 100000 }];
  await session.submitOrder(cartItems);

  assert.equal(capturedPayload.paymentMethod, "COD");
});

// ── 9. VIETQR gửi đúng paymentMethod ──
test("9. VIETQR order sends paymentMethod: 'VIETQR'", async () => {
  const addressList = [
    { id: 1, customerName: "Người 1", province: "Hà Nội", ward: "Dịch Vọng", isDefault: true },
  ];
  const addressService = { getMyAddresses: async () => addressList };
  const shippingService = {
    calculateShipping: async () => ({ fee: 30000, deliveryType: "Tiêu chuẩn" }),
  };
  let capturedPayload = null;
  const orderService = {
    createOrder: async (payload) => {
      capturedPayload = payload;
      return {
        id: 202,
        status: "PENDING",
        paymentMethod: "VIETQR",
        qrCodeData: "https://img.vietqr.io/image/mock-qr.png",
        totalAmount: 130000,
      };
    },
  };

  const session = createCheckoutSession({ addressService, shippingService, orderService });
  await session.loadAddresses();
  session.setPaymentMethod("VIETQR");

  const cartItems = [{ id: 1, productName: "Khăn thêu", quantity: 1, subtotal: 100000 }];
  await session.submitOrder(cartItems);

  assert.equal(capturedPayload.paymentMethod, "VIETQR");
});

// ── 10. Chống double submit ──
test("10. prevents duplicate submission while order request is in flight", async () => {
  const addressList = [
    { id: 1, customerName: "Người 1", province: "Hà Nội", ward: "Dịch Vọng", isDefault: true },
  ];
  const addressService = { getMyAddresses: async () => addressList };
  const shippingService = {
    calculateShipping: async () => ({ fee: 30000, deliveryType: "Tiêu chuẩn" }),
  };

  let calls = 0;
  let resolveOrder;
  const deferred = new Promise((res) => {
    resolveOrder = res;
  });

  const orderService = {
    createOrder: async () => {
      calls++;
      return deferred;
    },
  };

  const session = createCheckoutSession({ addressService, shippingService, orderService });
  await session.loadAddresses();

  const cartItems = [{ id: 1, productName: "Khăn thêu", quantity: 1, subtotal: 100000 }];

  // First submit
  const p1 = session.submitOrder(cartItems);
  assert.equal(session.getSnapshot().isSubmitting, true);

  // Second concurrent submit
  const p2 = session.submitOrder(cartItems);

  resolveOrder({ id: 203, status: "PENDING" });
  await Promise.all([p1, p2]);

  assert.equal(calls, 1, "Order API should only be called once");
  assert.equal(session.getSnapshot().isSubmitting, false);
});

// ── 11. OUT_OF_STOCK propagate/display ──
test("11. OUT_OF_STOCK error is normalized and sets orderError correctly", async () => {
  const addressList = [
    { id: 1, customerName: "Người 1", province: "Hà Nội", ward: "Dịch Vọng", isDefault: true },
  ];
  const addressService = { getMyAddresses: async () => addressList };
  const shippingService = {
    calculateShipping: async () => ({ fee: 30000, deliveryType: "Tiêu chuẩn" }),
  };
  const orderService = {
    createOrder: async () => {
      const err = new Error("Out of stock");
      err.response = {
        status: 400,
        data: {
          code: "OUT_OF_STOCK",
          message: "Số lượng yêu cầu vượt quá số lượng tồn kho khả dụng.",
        },
      };
      throw err;
    },
  };

  const session = createCheckoutSession({
    addressService,
    shippingService,
    orderService,
    normalizeError: apiError,
  });
  await session.loadAddresses();

  const cartItems = [{ id: 1, productName: "Khăn thêu", quantity: 100, subtotal: 1000000 }];

  await assert.rejects(
    async () => session.submitOrder(cartItems),
    (err) => err.response?.data?.code === "OUT_OF_STOCK"
  );

  const state = session.getSnapshot();
  assert.equal(state.orderError, "Số lượng yêu cầu vượt quá số lượng tồn kho khả dụng.");
  assert.equal(state.isSubmitting, false);
});

// ── 12. PRODUCT_UNAVAILABLE propagate/display ──
test("12. PRODUCT_UNAVAILABLE error is normalized and sets orderError correctly", async () => {
  const addressList = [
    { id: 1, customerName: "Người 1", province: "Hà Nội", ward: "Dịch Vọng", isDefault: true },
  ];
  const addressService = { getMyAddresses: async () => addressList };
  const shippingService = {
    calculateShipping: async () => ({ fee: 30000, deliveryType: "Tiêu chuẩn" }),
  };
  const orderService = {
    createOrder: async () => {
      const err = new Error("Product unavailable");
      err.response = {
        status: 400,
        data: {
          code: "PRODUCT_UNAVAILABLE",
          message: "Sản phẩm hiện không khả dụng để đặt hàng.",
        },
      };
      throw err;
    },
  };

  const session = createCheckoutSession({
    addressService,
    shippingService,
    orderService,
    normalizeError: apiError,
  });
  await session.loadAddresses();

  const cartItems = [{ id: 1, productName: "Sản phẩm ngừng bán", quantity: 1, subtotal: 200000 }];

  await assert.rejects(
    async () => session.submitOrder(cartItems),
    (err) => err.response?.data?.code === "PRODUCT_UNAVAILABLE"
  );

  const state = session.getSnapshot();
  assert.equal(state.orderError, "Sản phẩm hiện không khả dụng để đặt hàng.");
  assert.equal(state.isSubmitting, false);
});

// ── 13. success dùng backend OrderResponse ──
test("13. order success stores exact backend OrderResponse in session state", async () => {
  const addressList = [
    { id: 1, customerName: "Người 1", province: "Hà Nội", ward: "Dịch Vọng", isDefault: true },
  ];
  const addressService = { getMyAddresses: async () => addressList };
  const shippingService = {
    calculateShipping: async () => ({ fee: 30000, deliveryType: "Tiêu chuẩn" }),
  };
  const mockBackendResponse = {
    id: 999,
    status: "PENDING",
    customerName: "Nguyễn Thị C",
    customerPhone: "0912345678",
    shippingAddress: "456 Phố Huế, Hai Bà Trưng, Hà Nội",
    paymentMethod: "COD",
    qrCodeData: null,
    shippingFee: 32000,
    isExpressShipping: false,
    totalAmount: 532000,
    createdAt: "2026-09-18T14:00:00",
    items: [
      {
        productId: 5,
        productName: "Áo thêu tay",
        productImage: "ao.jpg",
        price: 500000,
        quantity: 1,
        note: "",
        subtotal: 500000,
      },
    ],
  };

  const orderService = {
    createOrder: async () => mockBackendResponse,
  };

  const session = createCheckoutSession({ addressService, shippingService, orderService });
  await session.loadAddresses();

  const cartItems = [{ id: 1, productId: 5, productName: "Áo thêu tay", quantity: 1, subtotal: 500000 }];
  const res = await session.submitOrder(cartItems);

  assert.deepEqual(res, mockBackendResponse);
  assert.deepEqual(session.getSnapshot().createdOrder, mockBackendResponse);
});

// ── 14. success refresh cart ──
test("14. order success invokes refreshCart callback", async () => {
  const addressList = [
    { id: 1, customerName: "Người 1", province: "Hà Nội", ward: "Dịch Vọng", isDefault: true },
  ];
  const addressService = { getMyAddresses: async () => addressList };
  const shippingService = {
    calculateShipping: async () => ({ fee: 30000, deliveryType: "Tiêu chuẩn" }),
  };
  const orderService = {
    createOrder: async () => ({ id: 500, status: "PENDING", totalAmount: 100000 }),
  };

  let refreshCalled = false;
  const refreshCart = async () => {
    refreshCalled = true;
  };

  const session = createCheckoutSession({
    addressService,
    shippingService,
    orderService,
    refreshCart,
  });
  await session.loadAddresses();

  const cartItems = [{ id: 1, productName: "Mũ thêu", quantity: 1, subtotal: 70000 }];
  await session.submitOrder(cartItems);

  assert.equal(refreshCalled, true, "refreshCart must be invoked on order success");
});

// ── 15. VIETQR giữ qrCodeData ──
test("15. VIETQR response preserves qrCodeData from backend OrderResponse", async () => {
  const addressList = [
    { id: 1, customerName: "Người 1", province: "Hà Nội", ward: "Dịch Vọng", isDefault: true },
  ];
  const addressService = { getMyAddresses: async () => addressList };
  const shippingService = {
    calculateShipping: async () => ({ fee: 30000, deliveryType: "Tiêu chuẩn" }),
  };
  const qrUrl = "https://img.vietqr.io/image/BIDV-3144452938-qr_only.png?amount=230000&addInfo=MINEMB789";
  const orderService = {
    createOrder: async () => ({
      id: 789,
      status: "PENDING",
      paymentMethod: "VIETQR",
      qrCodeData: qrUrl,
      totalAmount: 230000,
    }),
  };

  const session = createCheckoutSession({ addressService, shippingService, orderService });
  await session.loadAddresses();
  session.setPaymentMethod("VIETQR");

  const cartItems = [{ id: 1, productName: "Túi vải thêu hoa", quantity: 1, subtotal: 200000 }];
  await session.submitOrder(cartItems);

  const state = session.getSnapshot();
  assert.equal(state.createdOrder.qrCodeData, qrUrl);
  assert.equal(state.createdOrder.status, "PENDING");
});

// ── 16. POST /orders không gửi client total/price/shippingFee ──
test("16. POST /orders never sends client total, price, subtotal, shippingFee, userId, or items", async () => {
  const mockApi = createMockApi();
  let capturedBody = null;
  mockApi.post = async (url, body) => {
    capturedBody = body;
    return { data: { id: 888, status: "PENDING" } };
  };

  const orderService = createOrderService(mockApi);
  // Pass extra client-calculated values to createOrder to ensure it strips them
  await orderService.createOrder({
    addressId: 44,
    paymentMethod: "COD",
    isExpressShipping: false,
    customerNote: "Ghi chú giao hàng",
    // Dangerous fields that must NOT be passed to backend:
    totalAmount: 999999,
    shippingFee: 0,
    price: 1,
    subtotal: 1,
    userId: 999,
    items: [{ id: 1 }],
  });

  assert.equal(capturedBody.addressId, 44);
  assert.equal(capturedBody.paymentMethod, "COD");
  assert.equal(capturedBody.isExpressShipping, false);
  assert.equal(capturedBody.customerNote, "Ghi chú giao hàng");

  // Verify none of the unauthorized/client-calculated fields are present
  assert.equal("totalAmount" in capturedBody, false);
  assert.equal("shippingFee" in capturedBody, false);
  assert.equal("price" in capturedBody, false);
  assert.equal("subtotal" in capturedBody, false);
  assert.equal("userId" in capturedBody, false);
  assert.equal("items" in capturedBody, false);
  assert.equal("orderItems" in capturedBody, false);
});

// ── 17. createOrder success + refreshCart failure vẫn giữ order success ──
test("17. createOrder success + refreshCart failure maintains order success and does not throw", async () => {
  const addressList = [
    { id: 1, customerName: "Người 1", province: "Hà Nội", ward: "Dịch Vọng", isDefault: true },
  ];
  const addressService = { getMyAddresses: async () => addressList };
  const shippingService = {
    calculateShipping: async () => ({ fee: 30000, deliveryType: "Tiêu chuẩn" }),
  };
  const orderService = {
    createOrder: async () => ({ id: 555, status: "PENDING", totalAmount: 100000 }),
  };

  const failingRefreshCart = async () => {
    throw new Error("Network disconnection during cart refresh");
  };

  const session = createCheckoutSession({
    addressService,
    shippingService,
    orderService,
    refreshCart: failingRefreshCart,
  });
  await session.loadAddresses();

  const cartItems = [{ id: 1, productName: "Áo thêu hoa", quantity: 1, subtotal: 70000 }];
  const result = await session.submitOrder(cartItems);

  // Order response must be returned and stored as authoritative success
  assert.equal(result.id, 555);
  const state = session.getSnapshot();
  assert.equal(state.createdOrder.id, 555);
  assert.equal(state.orderError, null);
  assert.equal(state.cartSyncWarning, true);
  assert.equal(state.isSubmitting, false);
});

// ── 18. refreshCart failure không cho submit order lần 2 ──
test("18. refreshCart failure prevents duplicate submission of the order", async () => {
  const addressList = [
    { id: 1, customerName: "Người 1", province: "Hà Nội", ward: "Dịch Vọng", isDefault: true },
  ];
  const addressService = { getMyAddresses: async () => addressList };
  const shippingService = {
    calculateShipping: async () => ({ fee: 30000, deliveryType: "Tiêu chuẩn" }),
  };
  let orderApiCallCount = 0;
  const orderService = {
    createOrder: async () => {
      orderApiCallCount++;
      return { id: 556, status: "PENDING", totalAmount: 100000 };
    },
  };

  const failingRefreshCart = async () => {
    throw new Error("Temporary network timeout");
  };

  const session = createCheckoutSession({
    addressService,
    shippingService,
    orderService,
    refreshCart: failingRefreshCart,
  });
  await session.loadAddresses();

  const cartItems = [{ id: 1, productName: "Áo thêu hoa", quantity: 1, subtotal: 70000 }];
  await session.submitOrder(cartItems);
  assert.equal(orderApiCallCount, 1);

  // User attempts to submit again
  assert.equal(session.canSubmit(cartItems), false);
  const retryResult = await session.submitOrder(cartItems);

  // Still returns the created order without calling backend API again
  assert.equal(retryResult.id, 556);
  assert.equal(orderApiCallCount, 1, "createOrder must NOT be called a second time");
});

// ── 19. completedOrder ưu tiên hơn empty cart ──
test("19. completedOrder is prioritized and remains in state after cart items become empty", async () => {
  const addressList = [
    { id: 1, customerName: "Người 1", province: "Hà Nội", ward: "Dịch Vọng", isDefault: true },
  ];
  const addressService = { getMyAddresses: async () => addressList };
  const shippingService = {
    calculateShipping: async () => ({ fee: 30000, deliveryType: "Tiêu chuẩn" }),
  };
  const orderService = {
    createOrder: async () => ({ id: 557, status: "PENDING", totalAmount: 100000 }),
  };

  let mockCartItems = [{ id: 1, productName: "Áo thêu", quantity: 1, subtotal: 70000 }];
  const refreshCart = async () => {
    mockCartItems = []; // Empties cart
  };

  const session = createCheckoutSession({
    addressService,
    shippingService,
    orderService,
    refreshCart,
  });
  await session.loadAddresses();

  await session.submitOrder(mockCartItems);

  assert.equal(mockCartItems.length, 0, "Cart is now empty");
  const state = session.getSnapshot();
  assert.ok(state.createdOrder, "createdOrder must remain present in state");
  assert.equal(state.createdOrder.id, 557);
  // canSubmit must stay false so empty cart or re-submitting is impossible
  assert.equal(session.canSubmit(mockCartItems), false);
});

// ── 20. stale shipping response của address cũ không overwrite address mới ──
test("20. stale shipping response from previous address does not overwrite newer address fee", async () => {
  const addressList = [
    { id: 1, customerName: "Người 1", province: "Hà Nội", ward: "Dịch Vọng", isDefault: true },
    { id: 2, customerName: "Người 2", province: "Đà Nẵng", ward: "Hải Châu I", isDefault: false },
  ];
  const addressService = { getMyAddresses: async () => addressList };

  let resolveAddress1;
  let resolveAddress2;
  const p1 = new Promise((res) => { resolveAddress1 = res; });
  const p2 = new Promise((res) => { resolveAddress2 = res; });

  let callCount = 0;
  const shippingService = {
    calculateShipping: async (payload) => {
      callCount++;
      if (payload.province === "Hà Nội" && callCount === 1) {
        return { fee: 20000, deliveryType: "Tiêu chuẩn (Hà Nội)" };
      }
      if (payload.province === "Đà Nẵng") {
        return p2;
      }
      if (payload.province === "Hà Nội") {
        return p1;
      }
      return { fee: 30000, deliveryType: "Tiêu chuẩn" };
    },
  };

  const orderService = { createOrder: async () => ({}) };

  const session = createCheckoutSession({ addressService, shippingService, orderService });
  await session.loadAddresses();
  assert.equal(session.getSnapshot().selectedAddressId, 1);
  assert.equal(session.getSnapshot().shippingFee, 20000);

  // User selects Address 2: Đà Nẵng (request 2 starts, slow)
  const pSelect2 = session.selectAddress(2);

  // User quickly changes mind and selects Address 1: Hà Nội (request 3 starts, fast)
  const pSelect1 = session.selectAddress(1);

  // Address 1 response arrives first: fee 22000
  resolveAddress1({ fee: 22000, deliveryType: "Tiêu chuẩn (Hà Nội mới)", note: "..." });
  await pSelect1;

  let state = session.getSnapshot();
  assert.equal(state.selectedAddressId, 1);
  assert.equal(state.shippingFee, 22000);

  // Late Address 2 response arrives afterward: fee 45000
  resolveAddress2({ fee: 45000, deliveryType: "Tiêu chuẩn (Đà Nẵng)", note: "..." });
  await pSelect2;

  // Crucial check: Address 1 fee MUST NOT be overwritten by late Address 2 response!
  state = session.getSnapshot();
  assert.equal(state.selectedAddressId, 1);
  assert.equal(state.shippingFee, 22000, "Stale Đà Nẵng fee must NOT overwrite Hà Nội fee");
  assert.equal(state.shippingInfo.deliveryType, "Tiêu chuẩn (Hà Nội mới)");
});

// ── 21. stale shipping response của shipping mode cũ không overwrite mode mới ──
test("21. stale shipping response from previous shipping mode does not overwrite newer mode fee", async () => {
  const addressList = [
    { id: 1, customerName: "Người 1", province: "Hà Nội", ward: "Dịch Vọng", isDefault: true },
  ];
  const addressService = { getMyAddresses: async () => addressList };

  let resolveExpress;
  let resolveStandard;
  const pExpress = new Promise((res) => { resolveExpress = res; });
  const pStandard = new Promise((res) => { resolveStandard = res; });

  let callCount = 0;
  const shippingService = {
    calculateShipping: async (payload) => {
      callCount++;
      if (payload.isExpress) {
        return pExpress;
      }
      if (callCount > 1) {
        return pStandard;
      }
      return { fee: 30000, deliveryType: "Tiêu chuẩn" };
    },
  };

  const orderService = { createOrder: async () => ({}) };

  const session = createCheckoutSession({ addressService, shippingService, orderService });
  await session.loadAddresses();

  // User clicks Express -> request 1 starts (slow)
  const pExpressSwitch = session.setExpress(true);

  // User immediately changes mind and clicks Standard -> request 2 starts (fast)
  const pStandardSwitch = session.setExpress(false);

  // Standard response arrives first (fee 30000)
  resolveStandard({ fee: 30000, deliveryType: "Tiêu chuẩn", note: "..." });
  await pStandardSwitch;

  let state = session.getSnapshot();
  assert.equal(state.isExpress, false);
  assert.equal(state.shippingFee, 30000);

  // Slow Express response arrives late (fee 55000)
  resolveExpress({ fee: 55000, deliveryType: "Hỏa tốc", note: "..." });
  await pExpressSwitch;

  // Crucial check: Express fee MUST NOT overwrite the currently active Standard mode!
  state = session.getSnapshot();
  assert.equal(state.isExpress, false);
  assert.equal(state.shippingFee, 30000, "Stale Express fee must NOT overwrite Standard fee");
  assert.equal(state.shippingInfo.deliveryType, "Tiêu chuẩn");
});

// ── 22. address switch immediately invalidates old shipping preview ──
test("22. selectAddress immediately invalidates old shipping preview and disables canSubmit", async () => {
  const addressList = [
    { id: 1, customerName: "Người 1", province: "Hà Nội", ward: "Dịch Vọng", isDefault: true },
    { id: 2, customerName: "Người 2", province: "Hồ Chí Minh", ward: "Bến Nghé", isDefault: false },
  ];
  const addressService = { getMyAddresses: async () => addressList };

  let resolveShipping2;
  const pShipping2 = new Promise((res) => { resolveShipping2 = res; });

  const shippingService = {
    calculateShipping: async (payload) => {
      if (payload.province === "Hà Nội") {
        return { fee: 30000, deliveryType: "Tiêu chuẩn", note: "..." };
      }
      return pShipping2;
    },
  };
  const orderService = { createOrder: async () => ({}) };

  const session = createCheckoutSession({ addressService, shippingService, orderService });
  await session.loadAddresses();

  const cartItems = [{ id: 1, productName: "Khăn thêu", quantity: 1, subtotal: 100000 }];
  assert.equal(session.getSnapshot().shippingFee, 30000);
  assert.equal(session.canSubmit(cartItems), true);

  // Switch to address 2
  const pendingSelect = session.selectAddress(2);

  // Invalidation must happen synchronously
  const intermediateState = session.getSnapshot();
  assert.equal(intermediateState.selectedAddressId, 2);
  assert.equal(intermediateState.shippingFee, null);
  assert.equal(intermediateState.shippingInfo, null);
  assert.equal(intermediateState.loadingShipping, true);
  assert.equal(session.canSubmit(cartItems), false, "canSubmit must be false while loading shipping");

  // Complete calculation
  resolveShipping2({ fee: 40000, deliveryType: "Tiêu chuẩn (HCM)", note: "..." });
  await pendingSelect;

  const finalState = session.getSnapshot();
  assert.equal(finalState.shippingFee, 40000);
  assert.equal(finalState.loadingShipping, false);
  assert.equal(session.canSubmit(cartItems), true);
});

// ── 23. setExpress immediately invalidates old preview and disables canSubmit ──
test("23. setExpress immediately invalidates old preview and disables canSubmit", async () => {
  const addressList = [
    { id: 1, customerName: "Người 1", province: "Hà Nội", ward: "Dịch Vọng", isDefault: true },
  ];
  const addressService = { getMyAddresses: async () => addressList };

  let resolveExpress;
  const pExpress = new Promise((res) => { resolveExpress = res; });

  const shippingService = {
    calculateShipping: async (payload) => {
      if (!payload.isExpress) {
        return { fee: 30000, deliveryType: "Tiêu chuẩn", note: "..." };
      }
      return pExpress;
    },
  };
  const orderService = { createOrder: async () => ({}) };

  const session = createCheckoutSession({ addressService, shippingService, orderService });
  await session.loadAddresses();

  const cartItems = [{ id: 1, productName: "Khăn thêu", quantity: 1, subtotal: 100000 }];
  assert.equal(session.getSnapshot().shippingFee, 30000);
  assert.equal(session.canSubmit(cartItems), true);

  // Switch to Express
  const pendingExpress = session.setExpress(true);

  // Immediately invalidated
  const intermediateState = session.getSnapshot();
  assert.equal(intermediateState.isExpress, true);
  assert.equal(intermediateState.shippingFee, null);
  assert.equal(intermediateState.shippingInfo, null);
  assert.equal(intermediateState.loadingShipping, true);
  assert.equal(session.canSubmit(cartItems), false);

  // Resolve calculation
  resolveExpress({ fee: 45000, deliveryType: "Hỏa tốc", note: "..." });
  await pendingExpress;

  const finalState = session.getSnapshot();
  assert.equal(finalState.shippingFee, 45000);
  assert.equal(finalState.shippingInfo.deliveryType, "Hỏa tốc");
  assert.equal(finalState.loadingShipping, false);
  assert.equal(session.canSubmit(cartItems), true);
});

// ── 24. Standard vs Express with IDENTICAL fee amount still updates deliveryType & payload ──
test("24. Standard vs Express with identical fee (30000đ both) updates isExpress and deliveryType correctly", async () => {
  const addressList = [
    { id: 1, customerName: "Người 1", province: "Hà Nội", ward: "Dịch Vọng", isDefault: true },
  ];
  const addressService = { getMyAddresses: async () => addressList };
  const payloadsSent = [];

  const shippingService = {
    calculateShipping: async (payload) => {
      payloadsSent.push(payload);
      return {
        fee: 30000, // Identical fee from provider!
        deliveryType: payload.isExpress ? "Hỏa tốc" : "Tiêu chuẩn",
        note: "GHTK flat test",
      };
    },
  };
  const orderService = { createOrder: async () => ({}) };

  const session = createCheckoutSession({ addressService, shippingService, orderService });
  await session.loadAddresses();

  assert.equal(payloadsSent[0].isExpress, false);
  assert.equal(session.getSnapshot().shippingFee, 30000);
  assert.equal(session.getSnapshot().shippingInfo.deliveryType, "Tiêu chuẩn");

  // Switch to Express
  await session.setExpress(true);

  assert.equal(payloadsSent.length, 2);
  assert.equal(payloadsSent[1].isExpress, true);
  const expressState = session.getSnapshot();
  assert.equal(expressState.isExpress, true);
  assert.equal(expressState.shippingFee, 30000);
  assert.equal(expressState.shippingInfo.deliveryType, "Hỏa tốc");

  // Switch back to Standard
  await session.setExpress(false);

  assert.equal(payloadsSent.length, 3);
  assert.equal(payloadsSent[2].isExpress, false);
  const standardState = session.getSnapshot();
  assert.equal(standardState.isExpress, false);
  assert.equal(standardState.shippingFee, 30000);
  assert.equal(standardState.shippingInfo.deliveryType, "Tiêu chuẩn");
});

// ── 25. Express mode order sends isExpressShipping: true in OrderRequest ──
test("25. Order submission in Express mode sends isExpressShipping: true", async () => {
  const addressList = [
    { id: 1, customerName: "Người 1", province: "Hà Nội", ward: "Dịch Vọng", isDefault: true },
  ];
  const addressService = { getMyAddresses: async () => addressList };
  const shippingService = {
    calculateShipping: async (payload) => ({
      fee: payload.isExpress ? 50000 : 30000,
      deliveryType: payload.isExpress ? "Hỏa tốc" : "Tiêu chuẩn",
    }),
  };
  let capturedOrderPayload = null;
  const orderService = {
    createOrder: async (payload) => {
      capturedOrderPayload = payload;
      return { id: 303, status: "PENDING", isExpressShipping: payload.isExpressShipping };
    },
  };

  const session = createCheckoutSession({ addressService, shippingService, orderService });
  await session.loadAddresses();
  await session.setExpress(true);

  const cartItems = [{ id: 1, productName: "Khăn thêu", quantity: 1, subtotal: 100000 }];
  await session.submitOrder(cartItems);

  assert.equal(capturedOrderPayload.isExpressShipping, true);
});
