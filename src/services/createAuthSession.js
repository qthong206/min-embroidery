// Small framework-independent session lifecycle. Generation rejects responses from older operations.
export function createAuthSession({ storage, authApi, userApi, normalizeError }) {
  let generation = 0;
  let snapshot = { status: "initializing", user: null, error: null, sessionId: 0 };
  const listeners = new Set();
  const publish = next => { snapshot = { ...snapshot, ...next }; listeners.forEach(fn => fn()); };
  const clear = error => {
    generation++;
    try { storage.removeToken(); } catch { /* Cleanup memory even when browser storage fails. */ }
    publish({ status: "anonymous", user: null, error, sessionId: generation });
  };
  async function hydrate(current) {
    try {
      const user = await userApi.getMe();
      if (current !== generation) return false;
      if (!user?.id) throw new Error("Invalid profile response");
      publish({ status: "authenticated", user, error: null });
      return true;
    } catch (error) {
      if (current !== generation) return false;
      const safe = normalizeError(error);
      if (safe.status === 401) clear(safe);
      else publish({ status: "error", user: null, error: safe });
      return false;
    }
  }
  return {
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    getSnapshot() { return snapshot; },
    async initialize() {
      storage.clearLegacy();
      const current = ++generation;
      publish({ status: "initializing", user: null, error: null, sessionId: current });
      if (!storage.getToken()) { publish({ status: "anonymous" }); return false; }
      return hydrate(current);
    },
    async login(credentials) {
      const current = ++generation;
      publish({ status: "initializing", user: null, error: null, sessionId: current });
      try {
        const result = await authApi.login(credentials);
        if (current !== generation) return false;
        storage.setToken(result.accessToken);
        return hydrate(current);
      } catch (error) {
        if (current === generation) publish({ status: "anonymous", user: null, error: normalizeError(error) });
        return false;
      }
    },
    async logout() {
      const current = ++generation;
      // Hide protected content/cart immediately, but keep token until the logout request is sent.
      publish({ status: "initializing", user: null, error: null, sessionId: current });
      let warning = null;
      try { if (storage.getToken()) await authApi.logout(); }
      catch (error) {
        const safe = normalizeError(error);
        if (safe.status !== 401) warning = { ...safe, code: "LOGOUT_UNCONFIRMED", message: "Đã đăng xuất trên trình duyệt; chưa xác nhận thu hồi phiên trên máy chủ." };
      } finally { if (current === generation) clear(warning); }
    },
    clearLocalSession() { clear(null); },
    unauthorized() {
      if (snapshot.status === "authenticated") clear({ code: "SESSION_EXPIRED", message: "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.", fieldErrors: {} });
    },
    dispose() { generation++; },
  };
}
