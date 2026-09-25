export function createChatService(client) {
  return {
    async send(message, conversationId = null, sessionToken = null) {
      const response = await client.post("/chat/messages", { message, conversationId, sessionToken }, { timeout: 35000, skipSessionHandling: true });
      return response.data;
    },
    async history(conversationId, sessionToken = null) {
      const response = await client.get(`/chat/conversations/${conversationId}/messages`, {
        headers: sessionToken ? { "X-Chat-Session": sessionToken } : {}, skipSessionHandling: true,
      });
      return Array.isArray(response.data) ? response.data : [];
    },
  };
}
