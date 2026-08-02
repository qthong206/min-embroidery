package com.minembroidery.shop.repository;

import com.minembroidery.shop.entity.ChatbotConversation;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface ChatbotConversationRepository extends JpaRepository<ChatbotConversation, Long> {
    Optional<ChatbotConversation> findBySessionIdAndStatus(String sessionId, ChatbotConversation.Status status);
    List<ChatbotConversation> findByUserIdOrderByStartedAtDesc(Long userId);
    List<ChatbotConversation> findAllByOrderByStartedAtDesc(); // dùng cho admin xem tất cả
}