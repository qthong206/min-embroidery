import api from "./api";
import { createChatService } from "./createChatService";

export const chatApi = createChatService(api);
