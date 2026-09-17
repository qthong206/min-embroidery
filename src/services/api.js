import axios from "axios";
import { isCurrentSession401 } from "./apiError";
import { authStorage } from "./authStorage";
const api = axios.create({ baseURL: import.meta.env.VITE_API_BASE_URL || "/api", timeout: 15000 });
const listeners = new Set();
export function onSessionUnauthorized(listener) {
  listeners.add(listener); return () => listeners.delete(listener);
}
api.interceptors.request.use((config) => {
  const token = authStorage.getToken();
  config.authRevision = authStorage.getRevision();
  config.authHadToken = !!token;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});
api.interceptors.response.use(response => response, error => {
  if (isCurrentSession401(error, authStorage.getRevision())) {
    for (const listener of listeners) listener();
  }
  return Promise.reject(error);
});
export default api;
