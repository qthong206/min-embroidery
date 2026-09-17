import api from "./api";
export const userApi = {
  async getMe() { return (await api.get("/users/me", { skipSessionHandling: true })).data; },
};
