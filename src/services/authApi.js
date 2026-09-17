import api from "./api";
export const authApi = {
  async login({ email, password }) {
    return (await api.post("/auth/login", { email: email.trim(), password }, { skipSessionHandling: true })).data;
  },
  async logout() { await api.post("/auth/logout", undefined, { skipSessionHandling: true }); },
};
