package com.minembroidery.shop.service;

import com.minembroidery.shop.dto.AdminAiMonitoringResponse;
import com.minembroidery.shop.entity.ChatbotConversation;
import com.minembroidery.shop.entity.ChatbotMessage;
import com.minembroidery.shop.entity.Product;
import com.minembroidery.shop.entity.UserBehaviorLog;
import com.minembroidery.shop.exception.ChatbotException;
import com.minembroidery.shop.repository.ChatbotConversationRepository;
import com.minembroidery.shop.repository.ChatbotMessageRepository;
import com.minembroidery.shop.repository.UserBehaviorLogRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

@Service
@Transactional(readOnly = true)
public class AdminAiMonitoringService {
    private static final String OFFERED_PRODUCT = "OFFERED_PRODUCT";
    private final ChatbotConversationRepository conversations;
    private final ChatbotMessageRepository messages;
    private final UserBehaviorLogRepository behaviorLogs;

    public AdminAiMonitoringService(ChatbotConversationRepository conversations,
                                    ChatbotMessageRepository messages,
                                    UserBehaviorLogRepository behaviorLogs) {
        this.conversations = conversations;
        this.messages = messages;
        this.behaviorLogs = behaviorLogs;
    }

    public AdminAiMonitoringResponse.Overview overview() {
        return new AdminAiMonitoringResponse.Overview(
                conversations.count(), conversations.countByUserIsNotNull(), conversations.countByUserIsNull(),
                messages.countByRole(ChatbotMessage.Role.USER),
                messages.countByRoleAndContentAndReferencedProductIsNotNull(ChatbotMessage.Role.SYSTEM, OFFERED_PRODUCT),
                behaviorLogs.countByActionType(UserBehaviorLog.ActionType.VIEW),
                messages.sumTokensByRole(ChatbotMessage.Role.ASSISTANT),
                metrics(messages.topSuggestedProducts(ChatbotMessage.Role.SYSTEM, OFFERED_PRODUCT, PageRequest.of(0, 5))),
                metrics(behaviorLogs.topViewedProducts(UserBehaviorLog.ActionType.VIEW, PageRequest.of(0, 5))),
                metrics(behaviorLogs.topViewedCategories(UserBehaviorLog.ActionType.VIEW, PageRequest.of(0, 5))));
    }

    public AdminAiMonitoringResponse.ConversationPage searchConversations(int page, int size, String search) {
        String trimmed = (search != null && !search.isBlank()) ? search.trim() : null;
        Page<ChatbotConversation> result = conversations.searchConversations(trimmed,
                PageRequest.of(page, size, Sort.by(Sort.Order.desc("startedAt"), Sort.Order.desc("id"))));

        List<Long> ids = result.getContent().stream().map(ChatbotConversation::getId).toList();
        Map<Long, long[]> statsMap = new HashMap<>(); // [visibleCount, firstUserId, latestUserId]
        if (!ids.isEmpty()) {
            for (Object[] row : conversations.batchConversationStats(ids)) {
                long convId = ((Number) row[0]).longValue();
                long visible = row[1] != null ? ((Number) row[1]).longValue() : 0;
                long firstId = row[2] != null ? ((Number) row[2]).longValue() : 0;
                long latestId = row[3] != null ? ((Number) row[3]).longValue() : 0;
                statsMap.put(convId, new long[]{visible, firstId, latestId});
            }
        }

        // Collect all message IDs we need to fetch content for
        Set<Long> messageIds = new HashSet<>();
        for (long[] stat : statsMap.values()) {
            if (stat[1] > 0) messageIds.add(stat[1]);
            if (stat[2] > 0) messageIds.add(stat[2]);
        }
        Map<Long, String> contentMap = new HashMap<>();
        if (!messageIds.isEmpty()) {
            messages.findAllById(messageIds).forEach(m -> contentMap.put(m.getId(), m.getContent()));
        }

        List<AdminAiMonitoringResponse.ConversationSummary> summaries = result.getContent().stream().map(c -> {
            long[] stat = statsMap.getOrDefault(c.getId(), new long[]{0, 0, 0});
            String first = stat[1] > 0 ? contentMap.get(stat[1]) : null;
            String latest = stat[2] > 0 ? contentMap.get(stat[2]) : null;
            return new AdminAiMonitoringResponse.ConversationSummary(c.getId(), c.getStartedAt(),
                    userName(c), c.getUser() == null, stat[0], first, latest, c.getStatus().name());
        }).toList();

        return new AdminAiMonitoringResponse.ConversationPage(summaries, result.getNumber(),
                result.getSize(), result.getTotalElements(), result.getTotalPages());
    }

    public AdminAiMonitoringResponse.ConversationDetail conversation(Long id) {
        ChatbotConversation conversation = conversations.findById(id)
                .orElseThrow(() -> new ChatbotException(404, "CHAT_NOT_FOUND", "Không tìm thấy cuộc hội thoại."));
        List<AdminAiMonitoringResponse.Message> visible = new ArrayList<>();
        int assistantIndex = -1;
        for (ChatbotMessage message : messages.findByConversationIdOrderByIdAsc(id)) {
            if (message.getRole() == ChatbotMessage.Role.USER || message.getRole() == ChatbotMessage.Role.ASSISTANT) {
                visible.add(new AdminAiMonitoringResponse.Message(message.getId(), message.getRole().name(),
                        message.getContent(), message.getCreatedAt(), List.of()));
                if (message.getRole() == ChatbotMessage.Role.ASSISTANT) assistantIndex = visible.size() - 1;
            } else if (assistantIndex >= 0 && OFFERED_PRODUCT.equals(message.getContent())
                    && message.getReferencedProduct() != null) {
                var previous = visible.get(assistantIndex);
                Product product = message.getReferencedProduct();
                var products = new ArrayList<>(previous.recommendedProducts());
                products.add(new AdminAiMonitoringResponse.ProductReference(product.getId(), product.getName()));
                visible.set(assistantIndex, new AdminAiMonitoringResponse.Message(previous.id(), previous.role(),
                        previous.content(), previous.createdAt(), List.copyOf(products)));
            }
        }
        return new AdminAiMonitoringResponse.ConversationDetail(conversation.getId(), conversation.getStartedAt(),
                userName(conversation), conversation.getUser() == null, visible);
    }

    private String userName(ChatbotConversation conversation) {
        if (conversation.getUser() == null) return "Khách";
        String name = conversation.getUser().getFullName();
        return name == null || name.isBlank() ? "Người dùng" : name;
    }

    private List<AdminAiMonitoringResponse.MetricItem> metrics(List<Object[]> rows) {
        return rows.stream().map(row -> new AdminAiMonitoringResponse.MetricItem(
                (Long) row[0], (String) row[1], ((Number) row[2]).longValue())).toList();
    }
}
