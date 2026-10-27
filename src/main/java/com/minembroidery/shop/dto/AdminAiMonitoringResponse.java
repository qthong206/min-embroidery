package com.minembroidery.shop.dto;

import java.time.LocalDateTime;
import java.util.List;

public final class AdminAiMonitoringResponse {
    private AdminAiMonitoringResponse() { }

    public record MetricItem(Long id, String name, long count) { }

    public record ConversationSummary(Long id, LocalDateTime startedAt, String userName, boolean guest,
                                      long messageCount, String firstQuestion, String latestQuestion,
                                      String status) { }

    public record ConversationPage(List<ConversationSummary> content, int page, int size, long totalElements,
                                   int totalPages) { }

    public record Overview(long conversationCount, long registeredConversationCount, long guestConversationCount,
                           long userMessageCount, long suggestedProductCount, long productViewCount, long totalTokensUsed,
                           List<MetricItem> topSuggestedProducts, List<MetricItem> topViewedProducts,
                           List<MetricItem> topViewedCategories) { }

    public record ProductReference(Long id, String name) { }

    public record Message(Long id, String role, String content, LocalDateTime createdAt,
                          List<ProductReference> recommendedProducts) { }

    public record ConversationDetail(Long id, LocalDateTime startedAt, String userName, boolean guest,
                                     List<Message> messages) { }
}
