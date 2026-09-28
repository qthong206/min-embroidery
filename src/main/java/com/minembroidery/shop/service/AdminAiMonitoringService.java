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
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;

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
        var recent = conversations.findByOrderByStartedAtDescIdDesc(PageRequest.of(0, 20)).stream()
                .map(this::summary).toList();
        return new AdminAiMonitoringResponse.Overview(
                conversations.count(), conversations.countByUserIsNotNull(), conversations.countByUserIsNull(),
                messages.countByRole(ChatbotMessage.Role.USER),
                messages.countByRoleAndContentAndReferencedProductIsNotNull(ChatbotMessage.Role.SYSTEM, OFFERED_PRODUCT),
                behaviorLogs.countByActionType(UserBehaviorLog.ActionType.VIEW),
                metrics(messages.topSuggestedProducts(ChatbotMessage.Role.SYSTEM, OFFERED_PRODUCT, PageRequest.of(0, 5))),
                metrics(behaviorLogs.topViewedProducts(UserBehaviorLog.ActionType.VIEW, PageRequest.of(0, 5))),
                metrics(behaviorLogs.topViewedCategories(UserBehaviorLog.ActionType.VIEW, PageRequest.of(0, 5))),
                recent);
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

    private AdminAiMonitoringResponse.ConversationSummary summary(ChatbotConversation conversation) {
        Long id = conversation.getId();
        long visibleCount = messages.countByConversationIdAndRoleIn(id,
                List.of(ChatbotMessage.Role.USER, ChatbotMessage.Role.ASSISTANT));
        String first = messages.findTop1ByConversationIdAndRoleOrderByIdAsc(id, ChatbotMessage.Role.USER)
                .map(ChatbotMessage::getContent).orElse(null);
        String latest = messages.findTop1ByConversationIdAndRoleOrderByIdDesc(id, ChatbotMessage.Role.USER)
                .map(ChatbotMessage::getContent).orElse(null);
        return new AdminAiMonitoringResponse.ConversationSummary(conversation.getId(), conversation.getStartedAt(),
                userName(conversation), conversation.getUser() == null, visibleCount, first, latest);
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
