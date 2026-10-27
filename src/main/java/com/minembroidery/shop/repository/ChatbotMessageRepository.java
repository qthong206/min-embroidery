package com.minembroidery.shop.repository;

import com.minembroidery.shop.entity.ChatbotMessage;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ChatbotMessageRepository extends JpaRepository<ChatbotMessage, Long> {
    List<ChatbotMessage> findByConversationIdOrderByCreatedAtAsc(Long conversationId);
    List<ChatbotMessage> findTop12ByConversationIdOrderByCreatedAtDescIdDesc(Long conversationId);
    List<ChatbotMessage> findTop12ByConversationIdAndRoleInOrderByCreatedAtDescIdDesc(
            Long conversationId, List<ChatbotMessage.Role> roles);
    List<ChatbotMessage> findTop24ByConversationIdAndRoleAndReferencedProductIsNotNullOrderByIdDesc(
            Long conversationId, ChatbotMessage.Role role);
    Optional<ChatbotMessage> findTop1ByConversationIdAndRoleAndContentStartingWithOrderByIdDesc(
            Long conversationId, ChatbotMessage.Role role, String contentPrefix);
    long countByRole(ChatbotMessage.Role role);
    @Query("select coalesce(sum(m.tokensUsed), 0) from ChatbotMessage m where m.role = :role")
    long sumTokensByRole(@Param("role") ChatbotMessage.Role role);
    List<ChatbotMessage> findByConversationIdOrderByIdAsc(Long conversationId);
    long countByConversationIdAndRoleIn(Long conversationId, List<ChatbotMessage.Role> roles);
    Optional<ChatbotMessage> findTop1ByConversationIdAndRoleOrderByIdAsc(Long conversationId, ChatbotMessage.Role role);
    Optional<ChatbotMessage> findTop1ByConversationIdAndRoleOrderByIdDesc(Long conversationId, ChatbotMessage.Role role);
    long countByRoleAndContentAndReferencedProductIsNotNull(ChatbotMessage.Role role, String content);
    @Query("select m.referencedProduct.id, m.referencedProduct.name, count(m) from ChatbotMessage m "
            + "where m.role = :role and m.content = :marker and m.referencedProduct is not null "
            + "group by m.referencedProduct.id, m.referencedProduct.name order by count(m) desc, m.referencedProduct.id asc")
    List<Object[]> topSuggestedProducts(@Param("role") ChatbotMessage.Role role,
                                        @Param("marker") String marker, Pageable pageable);
}
