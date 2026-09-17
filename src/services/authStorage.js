const KEY = "auth.accessToken";
let revision = 0;
export const authStorage = {
  getToken() { try { return sessionStorage.getItem(KEY); } catch { return null; } },
  setToken(token) {
    if (typeof token !== "string" || !token) throw new Error("Invalid access token response");
    sessionStorage.setItem(KEY, token); revision++;
  },
  removeToken() { try { sessionStorage.removeItem(KEY); } finally { revision++; } },
  getRevision() { return revision; },
  clearLegacy() {
    try { localStorage.removeItem("token"); localStorage.removeItem("authUser"); } catch { /* Storage may be disabled. */ }
  },
};
