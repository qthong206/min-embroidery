import api from "./api";
import { createAdminSizeService } from "./createAdminSizeService.js";

export const adminSizeApi = createAdminSizeService(api);
export { createAdminSizeService };
