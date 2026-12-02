import api from "./api";
import { createAddressService } from "./createAddressService.js";

export const addressApi = createAddressService(api);
export { createAddressService };
