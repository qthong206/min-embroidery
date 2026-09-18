import api from "./api";
export const userApi = {
  async getMe() { return (await api.get("/users/me", { skipSessionHandling: true })).data; },
  async updateMe(fields) { return (await api.patch("/users/me", fields)).data; },
};
