export function createCheckoutSession({
  addressService,
  shippingService,
  orderService,
  refreshCart: initialRefreshCart,
  normalizeError = (err) => ({ message: err?.message || "Lỗi hệ thống" }),
}) {
  let shippingRequestId = 0;
  let refreshCartCallback = initialRefreshCart;

  let state = {
    addresses: [],
    selectedAddressId: null,
    loadingAddresses: false,
    addressError: null,
    isExpress: false,
    shippingFee: null,
    shippingInfo: null,
    loadingShipping: false,
    shippingError: null,
    paymentMethod: "COD",
    customerNote: "",
    isSubmitting: false,
    orderError: null,
    createdOrder: null,
    cartSyncWarning: false,
  };

  const listeners = new Set();
  const publish = (next) => {
    state = { ...state, ...next };
    listeners.forEach((fn) => fn());
  };

  function getSelectedAddress() {
    return (
      state.addresses.find(
        (a) => String(a.id) === String(state.selectedAddressId)
      ) || null
    );
  }

  async function calculateShipping(addr, express) {
    const requestId = ++shippingRequestId;

    if (!addr || !addr.province || !addr.ward) {
      if (requestId === shippingRequestId) {
        publish({
          shippingFee: null,
          shippingInfo: null,
          loadingShipping: false,
          shippingError: null,
        });
      }
      return;
    }

    // Invalidate old preview immediately upon starting new calculation
    publish({
      shippingFee: null,
      shippingInfo: null,
      loadingShipping: true,
      shippingError: null,
    });

    try {
      const res = await shippingService.calculateShipping({
        province: addr.province,
        district: addr.district || null,
        ward: addr.ward,
        isExpress: express,
      });

      // Ignore stale response if a newer shipping request was dispatched
      if (requestId === shippingRequestId) {
        publish({
          shippingFee: res.fee,
          shippingInfo: {
            deliveryType: res.deliveryType,
            note: res.note,
          },
          loadingShipping: false,
          shippingError: null,
        });
      }
    } catch (err) {
      // Ignore stale error if a newer shipping request was dispatched
      if (requestId === shippingRequestId) {
        const parsed = normalizeError(err);
        publish({
          shippingFee: null,
          shippingInfo: null,
          loadingShipping: false,
          shippingError: parsed.message || "Không thể tính phí vận chuyển.",
        });
      }
    }
  }

  async function loadAddresses() {
    publish({ loadingAddresses: true, addressError: null });
    try {
      const data = await addressService.getMyAddresses();
      const list = Array.isArray(data) ? data : [];
      let nextSelectedId = null;

      if (list.length > 0) {
        const defaultAddr = list.find((a) => a.isDefault);
        nextSelectedId = defaultAddr ? defaultAddr.id : list[0].id;
      }

      // Preserve selectedAddressId if already set by user before addresses finished loading
      const currentSelectedId = state.selectedAddressId;
      const finalSelectedId =
        currentSelectedId !== null &&
        list.some((a) => String(a.id) === String(currentSelectedId))
          ? currentSelectedId
          : nextSelectedId;

      publish({
        addresses: list,
        selectedAddressId: finalSelectedId,
        loadingAddresses: false,
        addressError: null,
      });

      const selected = list.find(
        (a) => String(a.id) === String(finalSelectedId)
      );
      if (selected) {
        await calculateShipping(selected, state.isExpress);
      } else {
        publish({ shippingFee: null, shippingInfo: null, shippingError: null });
      }
    } catch (err) {
      const parsed = normalizeError(err);
      publish({
        loadingAddresses: false,
        addressError: parsed.message || "Không thể tải danh sách địa chỉ.",
      });
    }
  }

  async function selectAddress(id) {
    const numId = id != null ? Number(id) : null;
    publish({
      selectedAddressId: numId,
      shippingFee: null,
      shippingInfo: null,
      loadingShipping: true,
      shippingError: null,
    });
    const selected = state.addresses.find(
      (a) => String(a.id) === String(id)
    );
    if (selected) {
      await calculateShipping(selected, state.isExpress);
    } else {
      publish({
        shippingFee: null,
        shippingInfo: null,
        loadingShipping: false,
        shippingError: null,
      });
    }
  }

  async function setExpress(isExpress) {
    const expressBool = Boolean(isExpress);
    publish({
      isExpress: expressBool,
      shippingFee: null,
      shippingInfo: null,
      loadingShipping: true,
      shippingError: null,
    });
    const selected = getSelectedAddress();
    if (selected) {
      await calculateShipping(selected, expressBool);
    } else {
      publish({
        shippingFee: null,
        shippingInfo: null,
        loadingShipping: false,
        shippingError: null,
      });
    }
  }

  function setPaymentMethod(method) {
    publish({ paymentMethod: method });
  }

  function setCustomerNote(note) {
    publish({ customerNote: note });
  }

  function canSubmit(cartItems) {
    if (state.createdOrder) return false;
    const hasItems = Array.isArray(cartItems) && cartItems.length > 0;
    const hasAddress = state.selectedAddressId !== null;
    const shippingValid = state.shippingFee !== null && !state.shippingError && !state.loadingShipping;
    const paymentValid = state.paymentMethod === "COD" || state.paymentMethod === "VIETQR";
    return hasItems && hasAddress && shippingValid && paymentValid && !state.isSubmitting;
  }

  async function submitOrder(cartItems) {
    // If already submitting or order was already created, do not submit again
    if (state.isSubmitting) return;
    if (state.createdOrder) return state.createdOrder;

    if (!Array.isArray(cartItems) || cartItems.length === 0) {
      const msg = "Giỏ hàng đang trống, không thể đặt hàng.";
      publish({ orderError: msg });
      throw new Error(msg);
    }

    if (!state.selectedAddressId) {
      const msg = "Vui lòng chọn hoặc thêm địa chỉ giao hàng.";
      publish({ orderError: msg });
      throw new Error(msg);
    }

    if (state.loadingShipping) {
      const msg = "Đang tính phí vận chuyển, vui lòng chờ trong giây lát.";
      publish({ orderError: msg });
      throw new Error(msg);
    }

    if (state.shippingFee === null || state.shippingError) {
      const msg = "Chưa thể tính phí vận chuyển cho địa chỉ này. Vui lòng thử lại.";
      publish({ orderError: msg });
      throw new Error(msg);
    }

    publish({ isSubmitting: true, orderError: null });

    try {
      const response = await orderService.createOrder({
        addressId: state.selectedAddressId,
        paymentMethod: state.paymentMethod,
        isExpressShipping: state.isExpress,
        customerNote: state.customerNote?.trim() ? state.customerNote.trim() : null,
      });

      // 1. Authoritative order success: immediately set createdOrder
      publish({
        createdOrder: response,
        orderError: null,
      });

      // 2. Post-order cart sync: order success NEVER depends on refreshCart
      if (typeof refreshCartCallback === "function") {
        try {
          await refreshCartCallback();
        } catch {
          // Failure to refresh cart does NOT invalidate the successfully created order
          publish({ cartSyncWarning: true });
        }
      }

      return response;
    } catch (err) {
      const parsed = normalizeError(err);
      publish({
        orderError: parsed.message || "Đặt hàng thất bại. Vui lòng thử lại.",
      });
      throw err;
    } finally {
      publish({ isSubmitting: false });
    }
  }

  return {
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    getSnapshot() {
      return state;
    },
    setRefreshCart: (fn) => {
      refreshCartCallback = fn;
    },
    loadAddresses,
    selectAddress,
    setExpress,
    setPaymentMethod,
    setCustomerNote,
    calculateShipping: () => {
      const addr = getSelectedAddress();
      return addr ? calculateShipping(addr, state.isExpress) : Promise.resolve();
    },
    canSubmit,
    submitOrder,
    clearOrderError: () => publish({ orderError: null }),
  };
}
