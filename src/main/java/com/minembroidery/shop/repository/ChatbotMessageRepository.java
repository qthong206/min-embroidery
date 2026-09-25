package com.minembroidery.shop.repository;

import com.minembroidery.shop.entity.ChatbotMessage;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface ChatbotMessageRepository extends JpaRepository<ChatbotMessage, Long> {
    List<ChatbotMessage> findByConversationIdOrderByCreatedAtAsc(Long conversationId);
    List<ChatbotMessage> findTop12ByConversationIdOrderByCreatedAtDescIdDesc(Long conversationId);
    List<ChatbotMessage> findTop12ByConversationIdAndRoleInOrderByCreatedAtDescIdDesc(
            Long conversationId, List<ChatbotMessage.Role> roles);
    List<ChatbotMessage> findTop24ByConversationIdAndRoleAndReferencedProductIsNotNullOrderByIdDesc(
            Long conversationId, ChatbotMessage.Role role);
    Optional<ChatbotMessage> findTop1ByConversationIdAndRoleAndContentStartingWithOrderByIdDesc(
            Long conversationId, ChatbotMessage.Role role, String contentPrefix);
}
