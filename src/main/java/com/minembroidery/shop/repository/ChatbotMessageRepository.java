package com.minembroidery.shop.repository;

import com.minembroidery.shop.entity.ChatbotMessage;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface ChatbotMessageRepository extends JpaRepository<ChatbotMessage, Long> {
    List<ChatbotMessage> findByConversationIdOrderByCreatedAtAsc(Long conversationId);
}