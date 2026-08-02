package com.minembroidery.shop.repository;

import com.minembroidery.shop.entity.ChatbotKnowledgeBase;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface ChatbotKnowledgeBaseRepository extends JpaRepository<ChatbotKnowledgeBase, Long> {
    List<ChatbotKnowledgeBase> findByIsActiveTrue();
    List<ChatbotKnowledgeBase> findByCategoryAndIsActiveTrue(String category);
}