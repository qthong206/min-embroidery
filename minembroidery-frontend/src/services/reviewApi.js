import api from "./api";
import { createReviewService } from "./createReviewService";

export const reviewApi = createReviewService(api);
