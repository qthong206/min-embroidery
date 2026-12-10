import { ChatResponseError } from "./chatErrors.js";

export function createChatService(client) {
  return {
    async send(message, conversationId = null, sessionToken = null) {
      const response = await client.post("/chat/messages", { message, conversationId, sessionToken }, { timeout: 35000, skipSessionHandling: true });
      const reply = response.data;
      if (!reply || !Number.isSafeInteger(reply.conversationId) || reply.conversationId <= 0
          || typeof reply.assistantMessage?.content !== "string" || !reply.assistantMessage.content.trim()
          || (reply.recommendedProducts !== undefined && !Array.isArray(reply.recommendedProducts))) {
        throw new ChatResponseError();
      }
      const recommendedProducts = (reply.recommendedProducts ?? []).filter((product) =>
        product && !Array.isArray(product) && product.id != null && String(product.id).trim() !== "");
      return { ...reply, recommendedProducts };
    },
    async history(conversationId, sessionToken = null) {
      const response = await client.get(`/chat/conversations/${conversationId}/messages`, {
        headers: sessionToken ? { "X-Chat-Session": sessionToken } : {}, skipSessionHandling: true,
      });
      if (!Array.isArray(response.data) || response.data.some((message) =>
        !message || typeof message.content !== "string" || !["USER", "ASSISTANT"].includes(message.role))) {
        throw new ChatResponseError("history");
      }
      return response.data;
    },
  };
}
