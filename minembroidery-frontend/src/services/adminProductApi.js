import api from "./api";
import { createAdminProductService } from "./createAdminProductService.js";

export const adminProductApi = createAdminProductService(api);
export { createAdminProductService };
