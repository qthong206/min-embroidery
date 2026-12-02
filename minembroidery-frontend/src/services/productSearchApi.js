import api from "./api";
import { createProductSearchService } from "./createProductSearchService";

export const productSearchApi = createProductSearchService(api);
