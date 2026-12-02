import api from "./api";
import { createRegistrationApi } from "./registration";
import { createPasswordRecoveryApi } from "./passwordRecovery";
import { createGoogleApi } from "./googleAuth";
export const authApi = {
  ...createGoogleApi(api),
  ...createPasswordRecoveryApi(api),
  ...createRegistrationApi(api),
  async login({ email, password }) {
    return (await api.post("/auth/login", { email: email.trim(), password }, { skipSessionHandling: true })).data;
  },
  async logout() { await api.post("/auth/logout", undefined, { skipSessionHandling: true }); },
};
