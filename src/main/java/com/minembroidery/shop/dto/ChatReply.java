package com.minembroidery.shop.dto;

import java.util.List;

public record ChatReply(Long conversationId, String sessionToken, ChatMessageView assistantMessage,
                        List<ChatProduct> recommendedProducts) {}
