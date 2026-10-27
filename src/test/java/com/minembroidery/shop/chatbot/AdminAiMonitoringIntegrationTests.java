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
import tools.jackson.databind.ObjectMapper;

import java.util.UUID;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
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
    @Autowired ChatbotKnowledgeBaseRepository knowledgeBase;
    @Autowired ObjectMapper mapper;

    @BeforeEach void clean() {
        messages.deleteAll(); conversations.deleteAll(); views.deleteAll(); knowledgeBase.deleteAll();
        products.deleteAll(); categories.deleteAll(); users.deleteAll();
    }

    @Test void faqCrudPaginationValidationAndAuthorization() throws Exception {
        User admin = user(User.Role.ADMIN);
        User regular = user(User.Role.USER);
        String url = "/api/admin/ai/knowledge-base";
        String valid = mapper.writeValueAsString(java.util.Map.of("question", "Giao hàng thế nào?", "answer", "Xem tại thanh toán", "category", "Giao hàng"));
        mvc.perform(get(url)).andExpect(status().isUnauthorized());
        mvc.perform(get(url).header("Authorization", token(regular))).andExpect(status().isForbidden());
        mvc.perform(post(url).header("Authorization", token(regular)).contentType("application/json").content(valid)).andExpect(status().isForbidden());
        String created = mvc.perform(post(url).header("Authorization", token(admin)).contentType("application/json").content(valid))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.isActive").value(true))
                .andExpect(jsonPath("$.embedding").doesNotExist()).andReturn().getResponse().getContentAsString();
        long id = mapper.readTree(created).path("id").asLong();
        for (int i = 0; i < 10; i++) {
            ChatbotKnowledgeBase item = new ChatbotKnowledgeBase(); item.setQuestion("Câu " + i); item.setAnswer("Trả lời"); knowledgeBase.save(item);
        }
        mvc.perform(get(url).param("page", "0").param("size", "10").header("Authorization", token(admin)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.content.length()").value(10)).andExpect(jsonPath("$.totalElements").value(11)).andExpect(jsonPath("$.totalPages").value(2));
        mvc.perform(get(url).param("page", "1").param("size", "10").header("Authorization", token(admin)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.content.length()").value(1));
        String updated = mapper.writeValueAsString(java.util.Map.of("question", "Đã sửa", "answer", "Câu trả lời mới"));
        mvc.perform(put(url + "/" + id).header("Authorization", token(regular)).contentType("application/json").content(updated)).andExpect(status().isForbidden());
        mvc.perform(patch(url + "/" + id + "/active").header("Authorization", token(regular)).contentType("application/json").content("{\"isActive\":false}")).andExpect(status().isForbidden());
        mvc.perform(put(url + "/" + id).header("Authorization", token(admin)).contentType("application/json").content(updated))
                .andExpect(status().isOk()).andExpect(jsonPath("$.question").value("Đã sửa"));
        mvc.perform(patch(url + "/" + id + "/active").header("Authorization", token(admin)).contentType("application/json").content("{\"isActive\":false}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.isActive").value(false));
        mvc.perform(get(url + "/" + id).header("Authorization", token(admin)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.answer").value("Câu trả lời mới")).andExpect(jsonPath("$.isActive").value(false));
        mvc.perform(patch(url + "/" + id + "/active").header("Authorization", token(admin)).contentType("application/json").content("{\"isActive\":true}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.isActive").value(true));
        mvc.perform(put(url + "/" + id).header("Authorization", token(admin)).contentType("application/json")
                        .content(mapper.writeValueAsString(java.util.Map.of("question", "x".repeat(500), "answer", "a"))))
                .andExpect(status().isOk());
        mvc.perform(post(url).header("Authorization", token(admin)).contentType("application/json")
                        .content(mapper.writeValueAsString(java.util.Map.of("question", "x".repeat(501), "answer", "a"))))
                .andExpect(status().isBadRequest());
        mvc.perform(put(url + "/" + id).header("Authorization", token(admin)).contentType("application/json")
                        .content("{\"question\":\"Hỏi\",\"answer\":\"  \"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(delete(url + "/" + id).header("Authorization", token(regular))).andExpect(status().isForbidden());
        mvc.perform(delete(url + "/" + id).header("Authorization", token(admin))).andExpect(status().isNoContent());
        mvc.perform(get(url + "/" + id).header("Authorization", token(admin))).andExpect(status().isNotFound());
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
                .andExpect(jsonPath("$.totalTokensUsed").value(0))
                .andExpect(jsonPath("$.recentConversations").doesNotExist());
        mvc.perform(get("/api/admin/ai/conversations/999").header("Authorization", token(admin)))
                .andExpect(status().isNotFound());
    }

    @Test void chatbotSettingDefaultsEnabledAndCanBeChangedByAdminOnly() throws Exception {
        User admin = user(User.Role.ADMIN);
        User regular = user(User.Role.USER);
        mvc.perform(get("/api/admin/ai/settings").header("Authorization", token(admin)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.enabled").value(true));
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put("/api/admin/ai/settings")
                        .header("Authorization", token(regular)).contentType("application/json")
                        .content("{\"enabled\":false}"))
                .andExpect(status().isForbidden());
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put("/api/admin/ai/settings")
                        .header("Authorization", token(admin)).contentType("application/json")
                        .content("{\"enabled\":false}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.enabled").value(false));
        mvc.perform(get("/api/admin/ai/settings").header("Authorization", token(admin)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.enabled").value(false));
    }

    @Test void dashboardCountsPersistedSignalsAndConversationDetailHidesSystemData() throws Exception {
        User admin = user(User.Role.ADMIN);
        User customer = user(User.Role.USER);
        Category category = new Category(); category.setName("Thiệp"); category = categories.saveAndFlush(category);
        Product product = new Product(); product.setName("Thiệp hoa"); product.setCategory(category);
        product.setPrice(59000.0); product = products.saveAndFlush(product);
        ChatbotConversation registered = conversation(customer);
        ChatbotConversation guest = conversation(null);
        message(registered, ChatbotMessage.Role.USER, "Tìm thiệp", null);
        message(registered, ChatbotMessage.Role.ASSISTANT, "Bạn xem mẫu này nhé.", null);
        message(registered, ChatbotMessage.Role.SYSTEM, "OFFERED_PRODUCT", product);
        message(registered, ChatbotMessage.Role.SYSTEM, "OFFERED_BUDGET:300000", null);
        message(guest, ChatbotMessage.Role.USER, "Tìm khăn thêu", null);
        ChatbotMessage counted = new ChatbotMessage(); counted.setConversation(guest); counted.setRole(ChatbotMessage.Role.ASSISTANT);
        counted.setContent("Phản hồi"); counted.setTokensUsed(150); messages.saveAndFlush(counted);
        ChatbotMessage alsoCounted = new ChatbotMessage(); alsoCounted.setConversation(guest); alsoCounted.setRole(ChatbotMessage.Role.ASSISTANT);
        alsoCounted.setContent("Phản hồi khác"); alsoCounted.setTokensUsed(60); messages.saveAndFlush(alsoCounted);
        ChatbotMessage ignored = new ChatbotMessage(); ignored.setConversation(guest); ignored.setRole(ChatbotMessage.Role.USER);
        ignored.setContent("Tin nhắn dữ liệu thử"); ignored.setTokensUsed(999); messages.saveAndFlush(ignored);
        UserBehaviorLog view = new UserBehaviorLog(); view.setUser(customer); view.setProduct(product);
        view.setActionType(UserBehaviorLog.ActionType.VIEW); views.saveAndFlush(view);

        mvc.perform(get("/api/admin/ai/overview").header("Authorization", token(admin)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.conversationCount").value(2))
                .andExpect(jsonPath("$.registeredConversationCount").value(1))
                .andExpect(jsonPath("$.guestConversationCount").value(1))
                .andExpect(jsonPath("$.userMessageCount").value(3))
                .andExpect(jsonPath("$.totalTokensUsed").value(210))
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
        mvc.perform(get("/api/admin/ai/conversations")
                        .param("page", "0").param("size", "1").param("search", "khăn")
                        .header("Authorization", token(admin)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(1))
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].id").value(guest.getId()));
        mvc.perform(get("/api/admin/ai/conversations/" + registered.getId())
                        .header("Authorization", token(customer)))
                .andExpect(status().isForbidden());
    }

    @Test void conversationListIsPaginatedAndSearchMatchesNameOrUserMessage() throws Exception {
        User admin = user(User.Role.ADMIN);
        User customer = user(User.Role.USER);
        customer.setFullName("Lan Searchable");
        customer = users.saveAndFlush(customer);
        for (int i = 0; i < 12; i++) {
            ChatbotConversation c = conversation(i == 11 ? customer : null);
            message(c, ChatbotMessage.Role.USER, "Nội dung " + i, null);
        }
        mvc.perform(get("/api/admin/ai/conversations").param("page", "0").param("size", "10")
                        .header("Authorization", token(admin)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(10))
                .andExpect(jsonPath("$.totalElements").value(12))
                .andExpect(jsonPath("$.totalPages").value(2));
        mvc.perform(get("/api/admin/ai/conversations").param("page", "1").param("size", "10")
                        .header("Authorization", token(admin)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(2));
        mvc.perform(get("/api/admin/ai/conversations").param("search", "searchable")
                        .header("Authorization", token(admin)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1));
        mvc.perform(get("/api/admin/ai/conversations").param("search", "nội dung 4")
                        .header("Authorization", token(admin)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1));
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
