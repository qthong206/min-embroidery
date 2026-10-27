package com.minembroidery.shop.repository;

import com.minembroidery.shop.entity.ChatbotKnowledgeBase;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import org.springframework.data.domain.Pageable;

public interface ChatbotKnowledgeBaseRepository extends JpaRepository<ChatbotKnowledgeBase, Long> {
    List<ChatbotKnowledgeBase> findByIsActiveTrue();
    List<ChatbotKnowledgeBase> findByCategoryAndIsActiveTrue(String category);
    List<ChatbotKnowledgeBase> findByIsActiveTrueOrderByIdAsc(Pageable pageable);
}
