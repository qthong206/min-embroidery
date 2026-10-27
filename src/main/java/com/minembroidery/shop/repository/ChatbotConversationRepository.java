package com.minembroidery.shop.repository;

import com.minembroidery.shop.entity.ChatbotConversation;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface ChatbotConversationRepository extends JpaRepository<ChatbotConversation, Long> {
    Optional<ChatbotConversation> findBySessionIdAndStatus(String sessionId, ChatbotConversation.Status status);
    List<ChatbotConversation> findByUserIdOrderByStartedAtDesc(Long userId);
    List<ChatbotConversation> findAllByOrderByStartedAtDesc();
    long countByUserIsNotNull();
    long countByUserIsNull();
    List<ChatbotConversation> findByOrderByStartedAtDescIdDesc(Pageable pageable);

    /** Paginated conversation list with optional text search on user name or USER message content. */
    @Query("SELECT c FROM ChatbotConversation c LEFT JOIN c.user u WHERE :search IS NULL "
            + "OR LOWER(u.fullName) LIKE LOWER(CONCAT('%', :search, '%')) "
            + "OR EXISTS (SELECT 1 FROM ChatbotMessage m WHERE m.conversation = c AND m.role = 'USER' "
            + "AND LOWER(m.content) LIKE LOWER(CONCAT('%', :search, '%')))")
    Page<ChatbotConversation> searchConversations(@Param("search") String search, Pageable pageable);

    /** Batch summary projection: conversation_id, visible message count, first USER question, latest USER question — one query for all given IDs. */
    @Query("SELECT m.conversation.id, "
            + "SUM(CASE WHEN m.role IN ('USER','ASSISTANT') THEN 1 ELSE 0 END), "
            + "MIN(CASE WHEN m.role = 'USER' THEN m.id END), "
            + "MAX(CASE WHEN m.role = 'USER' THEN m.id END) "
            + "FROM ChatbotMessage m WHERE m.conversation.id IN :ids GROUP BY m.conversation.id")
    List<Object[]> batchConversationStats(@Param("ids") List<Long> ids);
}

