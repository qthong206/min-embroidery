package com.minembroidery.shop.chatbot;

import com.google.firebase.FirebaseApp;
import com.minembroidery.shop.entity.*;
import com.minembroidery.shop.repository.*;
import com.minembroidery.shop.security.MvpJwtService;
import com.minembroidery.shop.service.ChatAiClient;
import com.minembroidery.shop.service.GhtkService;
import com.minembroidery.shop.service.VerificationEmailSender;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.MockMvcPrint;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.UUID;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:admin-ai-tests;MODE=MySQL;DB_CLOSE_DELAY=-1",
        "spring.jpa.show-sql=false"
})
@ActiveProfiles("auth-mvp")
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
class AdminAiMonitoringIntegrationTests {
    @MockitoBean FirebaseApp firebaseApp;
    @MockitoBean VerificationEmailSender mail;
    @MockitoBean GhtkService ghtkService;
    @MockitoBean ChatAiClient chatAi;

    @Autowired MockMvc mvc;
    @Autowired MvpJwtService jwt;
    @Autowired ChatbotConversationRepository conversations;
    @Autowired ChatbotMessageRepository messages;
    @Autowired UserBehaviorLogRepository views;
    @Autowired ProductRepository products;
    @Autowired CategoryRepository categories;
    @Autowired UserRepository users;

    @BeforeEach void clean() {
        messages.deleteAll(); conversations.deleteAll(); views.deleteAll();
        products.deleteAll(); categories.deleteAll(); users.deleteAll();
    }

    @Test void adminOnlyAndEmptyDataAreSafe() throws Exception {
        User admin = user(User.Role.ADMIN);
        User regular = user(User.Role.USER);
        mvc.perform(get("/api/admin/ai/overview")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/admin/ai/overview").header("Authorization", token(regular)))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/admin/ai/overview").header("Authorization", token(admin)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.conversationCount").value(0))
                .andExpect(jsonPath("$.recentConversations.length()").value(0));
        mvc.perform(get("/api/admin/ai/conversations/999").header("Authorization", token(admin)))
                .andExpect(status().isNotFound());
    }

    @Test void dashboardCountsPersistedSignalsAndConversationDetailHidesSystemData() throws Exception {
        User admin = user(User.Role.ADMIN);
        User customer = user(User.Role.USER);
        Category category = new Category(); category.setName("Thiệp"); category = categories.saveAndFlush(category);
        Product product = new Product(); product.setName("Thiệp hoa"); product.setCategory(category);
        product.setPrice(59000.0); product = products.saveAndFlush(product);
        ChatbotConversation registered = conversation(customer);
        conversation(null);
        message(registered, ChatbotMessage.Role.USER, "Tìm thiệp", null);
        message(registered, ChatbotMessage.Role.ASSISTANT, "Bạn xem mẫu này nhé.", null);
        message(registered, ChatbotMessage.Role.SYSTEM, "OFFERED_PRODUCT", product);
        message(registered, ChatbotMessage.Role.SYSTEM, "OFFERED_BUDGET:300000", null);
        UserBehaviorLog view = new UserBehaviorLog(); view.setUser(customer); view.setProduct(product);
        view.setActionType(UserBehaviorLog.ActionType.VIEW); views.saveAndFlush(view);

        mvc.perform(get("/api/admin/ai/overview").header("Authorization", token(admin)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.conversationCount").value(2))
                .andExpect(jsonPath("$.registeredConversationCount").value(1))
                .andExpect(jsonPath("$.guestConversationCount").value(1))
                .andExpect(jsonPath("$.userMessageCount").value(1))
                .andExpect(jsonPath("$.suggestedProductCount").value(1))
                .andExpect(jsonPath("$.productViewCount").value(1))
                .andExpect(jsonPath("$.topSuggestedProducts[0].name").value("Thiệp hoa"))
                .andExpect(jsonPath("$.topViewedCategories[0].name").value("Thiệp"));
        mvc.perform(get("/api/admin/ai/conversations/" + registered.getId())
                        .header("Authorization", token(admin)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.messages.length()").value(2))
                .andExpect(jsonPath("$.messages[1].recommendedProducts[0].id").value(product.getId()))
                .andExpect(jsonPath("$.messages[1].content").value("Bạn xem mẫu này nhé."))
                .andExpect(jsonPath("$.sessionId").doesNotExist())
                .andExpect(jsonPath("$.user.email").doesNotExist());
        mvc.perform(get("/api/admin/ai/conversations/" + registered.getId())
                        .header("Authorization", token(customer)))
                .andExpect(status().isForbidden());
    }

    private User user(User.Role role) {
        User user = new User(); user.setFullName("Tester"); user.setEmail(UUID.randomUUID() + "@example.test");
        user.setAuthProvider(User.AuthProvider.LOCAL); user.setStatus(User.UserStatus.ACTIVE);
        user.setRole(role); user.setPasswordHash("{noop}secret");
        return users.saveAndFlush(user);
    }

    private String token(User user) { return "Bearer " + jwt.issue(user); }

    private ChatbotConversation conversation(User user) {
        ChatbotConversation value = new ChatbotConversation(); value.setUser(user);
        value.setSessionId(UUID.randomUUID().toString());
        return conversations.saveAndFlush(value);
    }

    private void message(ChatbotConversation conversation, ChatbotMessage.Role role, String content, Product product) {
        ChatbotMessage value = new ChatbotMessage(); value.setConversation(conversation);
        value.setRole(role); value.setContent(content); value.setReferencedProduct(product);
        messages.saveAndFlush(value);
    }
}
