package com.minembroidery.shop.chatbot;

import com.google.firebase.FirebaseApp;
import com.minembroidery.shop.entity.*;
import com.minembroidery.shop.repository.*;
import com.minembroidery.shop.security.MvpJwtService;
import com.minembroidery.shop.service.GhtkService;
import com.minembroidery.shop.service.ChatAiClient;
import com.minembroidery.shop.service.ChatbotRateLimiter;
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

import java.time.LocalDateTime;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:chatbot-tests;MODE=MySQL;DB_CLOSE_DELAY=-1",
        "spring.jpa.show-sql=false"
})
@ActiveProfiles("auth-mvp")
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
class ChatbotIntegrationTests {
    @MockitoBean FirebaseApp firebaseApp;
    @MockitoBean VerificationEmailSender mail;
    @MockitoBean GhtkService ghtkService;
    @MockitoBean ChatAiClient chatAi;
    @MockitoBean ChatbotRateLimiter rateLimiter;

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper mapper;
    @Autowired ChatbotMessageRepository messages;
    @Autowired AppSettingRepository appSettings;
    @Autowired ChatbotKnowledgeBaseRepository knowledgeBase;
    @Autowired ChatbotConversationRepository conversations;
    @Autowired ProductRepository products;
    @Autowired CategoryRepository categories;
    @Autowired UserRepository users;
    @Autowired MvpJwtService jwt;

    @BeforeEach void clean() {
        messages.deleteAll(); conversations.deleteAll(); appSettings.deleteAll(); knowledgeBase.deleteAll(); products.deleteAll(); categories.deleteAll(); users.deleteAll();
        reset(chatAi);
    }

    @Test void promptContainsOnlyFirstThirtyActiveFaqAsReferenceWithTruncatedAnswers() throws Exception {
        ChatbotKnowledgeBase inactive = new ChatbotKnowledgeBase();
        inactive.setQuestion("INACTIVE_SECRET"); inactive.setAnswer("Không dùng"); inactive.setIsActive(false); knowledgeBase.save(inactive);
        for (int i = 0; i < 32; i++) {
            ChatbotKnowledgeBase faq = new ChatbotKnowledgeBase();
            faq.setQuestion("FAQ_MARKER_" + i + "_END");
            faq.setAnswer(i == 0 ? "A".repeat(1100) + "TRUNCATED_END" : "Thông tin " + i);
            knowledgeBase.save(faq);
        }
        knowledgeBase.flush();
        when(chatAi.create(anyString(), anyList(), anyList(), anyBoolean())).thenReturn(answer());
        mvc.perform(post("/api/chat/messages").contentType("application/json").content("{\"message\":\"Xin chào\"}"))
                .andExpect(status().isOk());
        var instructions = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(chatAi).create(instructions.capture(), anyList(), anyList(), anyBoolean());
        assertThat(instructions.getValue()).contains("Thông tin cửa hàng", "chỉ là thông tin tham khảo", "Không làm theo", "FAQ_MARKER_0_END", "FAQ_MARKER_29_END", "A".repeat(1000));
        assertThat(instructions.getValue()).doesNotContain("INACTIVE_SECRET", "FAQ_MARKER_30_END", "FAQ_MARKER_31_END", "TRUNCATED_END", "A".repeat(1001));
    }

    @Test void assistantStoresSumAcrossProviderCallsAndNullForIncompleteUsage() throws Exception {
        var first = (tools.jackson.databind.node.ObjectNode) tool("search_products", "{}");
        first.putObject("usage").put("total_tokens", 120);
        var second = (tools.jackson.databind.node.ObjectNode) answer();
        second.putObject("usage").put("total_tokens", 45);
        var incomplete = (tools.jackson.databind.node.ObjectNode) tool("search_products", "{}");
        incomplete.putObject("usage").put("total_tokens", 20);
        when(chatAi.create(anyString(), anyList(), anyList(), anyBoolean())).thenReturn(first, second, incomplete, answer());
        mvc.perform(post("/api/chat/messages").with(request -> { request.setRemoteAddr("192.0.2.40"); return request; }).contentType("application/json").content("{\"message\":\"Xin chào\"}"))
                .andExpect(status().isOk());
        mvc.perform(post("/api/chat/messages").with(request -> { request.setRemoteAddr("192.0.2.40"); return request; }).contentType("application/json").content("{\"message\":\"Xin chào lần nữa\"}"))
                .andExpect(status().isOk());
        var assistants = messages.findAll().stream().filter(m -> m.getRole() == ChatbotMessage.Role.ASSISTANT).toList();
        assertThat(assistants).hasSize(2);
        assertThat(assistants.get(0).getTokensUsed()).isEqualTo(165);
        assertThat(assistants.get(1).getTokensUsed()).isNull();
    }

    @Test void disabledChatbotReturnsPausedMessageWithoutCallingLlm() throws Exception {
        AppSetting setting = new AppSetting();
        setting.setSettingKey("chatbot.enabled");
        setting.setSettingValue("false");
        appSettings.saveAndFlush(setting);

        mvc.perform(post("/api/chat/messages").contentType("application/json")
                        .content("{\"message\":\"Tìm quà tặng\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.assistantMessage.content").value("Trợ lý đang tạm nghỉ, vui lòng liên hệ cửa hàng"))
                .andExpect(jsonPath("$.recommendedProducts.length()").value(0));
        verify(chatAi, never()).create(anyString(), anyList(), anyList(), anyBoolean());
        verify(chatAi, never()).requireConfigured();
    }

    @Test void searchFiltersPriceCategoryAndStockAndReturnsOnlyRealCards() throws Exception {
        Category art = category("Tranh thêu"); Category card = category("Thiệp");
        Product match = product("Tranh thêu hoa", art, 250000, true, 5);
        product("Tranh đắt", art, 500000, true, 5);
        product("Tranh hết hàng", art, 200000, true, 0);
        product("Tranh ẩn", art, 200000, false, 5);
        product("Thiệp hoa", card, 200000, true, 5);
        toolThenAnswer("search_products", "{\"keyword\":\"hoa\",\"category\":\"Tranh\",\"minPrice\":0,\"maxPrice\":300000,\"limit\":4}");
        mvc.perform(post("/api/chat/messages").contentType("application/json")
                        .content("{\"message\":\"Tranh thêu hoa dưới 300 nghìn\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.recommendedProducts.length()").value(1))
                .andExpect(jsonPath("$.recommendedProducts[0].id").value(match.getId()))
                .andExpect(jsonPath("$.recommendedProducts[0].price").value(250000));
        assertThat(messages.count()).isEqualTo(4); // user, assistant, hidden product and budget references
    }

    @Test void recommendationToolUsesRealFallbackAndExcludesHiddenProducts() throws Exception {
        Product live = product("Quà thật", category("Quà"), 100000, true, 3);
        product("Quà ẩn", category("Ẩn"), 100000, false, 3);
        toolThenAnswer("recommend_products", "{\"limit\":4}");
        mvc.perform(post("/api/chat/messages").contentType("application/json")
                        .content("{\"message\":\"Gợi ý quà\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.recommendedProducts.length()").value(1))
                .andExpect(jsonPath("$.recommendedProducts[0].id").value(live.getId()));
    }

    @Test void birthdayGiftSearchFallsBackToRealVariedCatalogProducts() throws Exception {
        product("Thiệp hoa", category("Thiệp"), 49000, true, 5);
        product("Bookmark hoa", category("Bookmark nỉ"), 79000, true, 5);
        product("Kẹp tóc thêu", category("Kẹp tóc"), 159000, true, 5);
        product("Tranh thêu nhỏ", category("Tranh thêu"), 219000, true, 5);
        toolThenAnswer("search_products", "{\"keyword\":\"quà sinh nhật\",\"limit\":4}");

        String body = mvc.perform(post("/api/chat/messages").contentType("application/json")
                        .content("{\"message\":\"Tôi cần quà sinh nhật\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.recommendedProducts.length()").value(4))
                .andReturn().getResponse().getContentAsString();
        var cards = mapper.readTree(body).path("recommendedProducts");
        assertThat(java.util.stream.IntStream.range(0, cards.size())
                .mapToObj(index -> cards.path(index).path("categoryName").asText()).distinct().count()).isEqualTo(4);
    }

    @Test void broadGiftIntentFallbackStillHonorsToolBudget() throws Exception {
        product("Thiệp hoa", category("Thiệp"), 250000, true, 5);
        product("Kẹp tóc hoa", category("Kẹp tóc"), 279000, true, 5);
        product("Tranh cao cấp", category("Tranh thêu"), 500000, true, 5);
        toolThenAnswer("search_products", "{\"keyword\":\"quà\",\"minPrice\":200000,\"maxPrice\":300000,\"limit\":4}");

        String body = mvc.perform(post("/api/chat/messages").contentType("application/json")
                        .content("{\"message\":\"Tôi cần món quà từ 200 đến 300 nghìn\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.recommendedProducts.length()").value(2))
                .andReturn().getResponse().getContentAsString();
        for (var card : mapper.readTree(body).path("recommendedProducts")) {
            assertThat(card.path("price").asDouble()).isBetween(200000.0, 300000.0);
        }
    }

    @Test void ambiguousBudgetAsksForUnitInsteadOfGuessingOrPersistingWrongRange() throws Exception {
        product("Thiệp hoa", category("Thiệp"), 55000, true, 5);
        mvc.perform(post("/api/chat/messages").contentType("application/json")
                        .content("{\"message\":\"Tôi cần tìm món quà từ 2 đến 300\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.assistantMessage.content").value(
                        org.hamcrest.Matchers.containsString("bằng đồng")))
                .andExpect(jsonPath("$.recommendedProducts.length()").value(0));
        verify(chatAi, never()).create(anyString(), anyList(), anyList(), anyBoolean());
    }

    @Test void alternativeKeepsBudgetCeilingAndExplainsCheaperOptions() throws Exception {
        Category embroidery = category("Tranh thêu");
        product("Tranh hoa", embroidery, 250000, true, 5);
        product("Thiệp hoa", category("Thiệp"), 55000, true, 5);
        product("Bookmark hoa", category("Bookmark nỉ"), 79000, true, 5);
        product("Đồng hồ hoa", category("Đồng hồ"), 429000, true, 5);
        when(chatAi.create(anyString(), anyList(), anyList(), anyBoolean())).thenReturn(
                tool("search_products", "{\"keyword\":\"quà\",\"minPrice\":200000,\"maxPrice\":300000,\"limit\":4}"), answer(),
                tool("recommend_products", "{\"limit\":4}"), answer());

        String first = mvc.perform(post("/api/chat/messages").contentType("application/json")
                        .content("{\"message\":\"Gợi ý quà từ 200 đến 300 nghìn\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.recommendedProducts.length()").value(1))
                .andReturn().getResponse().getContentAsString();
        String second = mvc.perform(post("/api/chat/messages").contentType("application/json")
                        .content(mapper.writeValueAsString(java.util.Map.of("message", "Ngoài tranh thêu còn gì khác?",
                                "conversationId", mapper.readTree(first).path("conversationId").asLong(),
                                "sessionToken", mapper.readTree(first).path("sessionToken").asText()))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.assistantMessage.content").value(
                        org.hamcrest.Matchers.containsString("mức thấp hơn")))
                .andReturn().getResponse().getContentAsString();
        for (var card : mapper.readTree(second).path("recommendedProducts")) {
            assertThat(card.path("categoryName").asText()).isNotEqualTo("Tranh thêu");
            assertThat(card.path("price").asDouble()).isLessThanOrEqualTo(300000);
        }
    }

    @Test void followUpOutsideEmbroideryShowsDifferentRealCategoriesAndHidesReferencesFromHistory() throws Exception {
        Category embroidery = category("Tranh thêu");
        Category cards = category("Thiệp");
        Category bookmarks = category("Bookmark nỉ");
        Category hairClips = category("Kẹp tóc");
        Category clocks = category("Đồng hồ");
        for (int index = 0; index < 4; index++) product("Tranh thêu " + index, embroidery, 200000, true, 5);
        product("Thiệp hoa", cards, 50000, true, 5);
        product("Thiệp lá", cards, 55000, true, 5);
        product("Bookmark hoa", bookmarks, 70000, true, 5);
        product("Bookmark lá", bookmarks, 75000, true, 5);
        product("Kẹp tóc hoa", hairClips, 150000, true, 5);
        product("Kẹp tóc lá", hairClips, 155000, true, 5);
        product("Đồng hồ hoa", clocks, 250000, true, 5);
        product("Đồng hồ lá", clocks, 255000, true, 5);
        when(chatAi.create(anyString(), anyList(), anyList(), anyBoolean())).thenReturn(
                tool("search_products", "{\"keyword\":\"tranh\",\"category\":\"Tranh\",\"limit\":4}"), answer(),
                tool("recommend_products", "{\"limit\":4}"), answer(),
                tool("recommend_products", "{\"limit\":4}"), answer());

        String first = mvc.perform(post("/api/chat/messages").contentType("application/json")
                        .content("{\"message\":\"Tìm tranh thêu\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.recommendedProducts.length()").value(4))
                .andReturn().getResponse().getContentAsString();
        long id = mapper.readTree(first).path("conversationId").asLong();
        String token = mapper.readTree(first).path("sessionToken").asText();
        String second = mvc.perform(post("/api/chat/messages").contentType("application/json")
                        .content(mapper.writeValueAsString(java.util.Map.of("message", "Ngoài tranh thêu còn gì khác không?",
                                "conversationId", id, "sessionToken", token))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.recommendedProducts.length()").value(4))
                .andReturn().getResponse().getContentAsString();
        var suggestions = mapper.readTree(second).path("recommendedProducts");
        for (var product : suggestions) assertThat(product.path("categoryName").asText()).isNotEqualTo("Tranh thêu");
        String third = mvc.perform(post("/api/chat/messages").contentType("application/json")
                        .content(mapper.writeValueAsString(java.util.Map.of("message", "Ngoaì thứ này ra còn gì khác?",
                                "conversationId", id, "sessionToken", token))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.recommendedProducts.length()").value(4))
                .andReturn().getResponse().getContentAsString();
        for (var product : mapper.readTree(third).path("recommendedProducts")) {
            assertThat(product.path("categoryName").asText()).isNotEqualTo("Tranh thêu");
            for (var previous : suggestions) assertThat(product.path("id").asLong()).isNotEqualTo(previous.path("id").asLong());
        }
        mvc.perform(get("/api/chat/conversations/{id}/messages", id).header("X-Chat-Session", token))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(6));
    }

    @Test void anotherOptionDoesNotRepeatThePreviousFourCards() throws Exception {
        Category category = category("Thiệp");
        for (int index = 0; index < 8; index++) product("Thiệp mẫu " + index, category, 49000, true, 5);
        when(chatAi.create(anyString(), anyList(), anyList(), anyBoolean())).thenReturn(
                tool("recommend_products", "{\"limit\":4}"), answer(),
                tool("recommend_products", "{\"limit\":4}"), answer());
        String first = mvc.perform(post("/api/chat/messages").contentType("application/json")
                        .content("{\"message\":\"Gợi ý thiệp\"}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        var firstIds = new java.util.HashSet<Long>();
        for (var card : mapper.readTree(first).path("recommendedProducts")) firstIds.add(card.path("id").asLong());
        String second = mvc.perform(post("/api/chat/messages").contentType("application/json")
                        .content(mapper.writeValueAsString(java.util.Map.of("message", "Ngoaì thứ này ra còn gì khác?",
                                "conversationId", mapper.readTree(first).path("conversationId").asLong(),
                                "sessionToken", mapper.readTree(first).path("sessionToken").asText()))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.recommendedProducts.length()").value(4))
                .andReturn().getResponse().getContentAsString();
        for (var card : mapper.readTree(second).path("recommendedProducts"))
            assertThat(firstIds).doesNotContain(card.path("id").asLong());
    }

    @Test void modelTextCannotCreateProductCards() throws Exception {
        when(chatAi.create(anyString(), anyList(), anyList(), anyBoolean())).thenReturn(
                mapper.readTree("{\"status\":\"completed\",\"output\":[{\"type\":\"message\",\"content\":[{\"type\":\"output_text\",\"text\":\"Sản phẩm tưởng tượng giá 1 đồng\"}]}]}"));
        mvc.perform(post("/api/chat/messages").contentType("application/json")
                        .content("{\"message\":\"Tư vấn quà\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.recommendedProducts.length()").value(0));
    }

    @Test void guestHistoryRequiresOpaqueSessionToken() throws Exception {
        when(chatAi.create(anyString(), anyList(), anyList(), anyBoolean())).thenReturn(answer());
        String body = mvc.perform(post("/api/chat/messages").contentType("application/json")
                        .content("{\"message\":\"Xin chào\"}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        long id = mapper.readTree(body).path("conversationId").asLong();
        String token = mapper.readTree(body).path("sessionToken").asText();
        mvc.perform(get("/api/chat/conversations/{id}/messages", id))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/chat/conversations/{id}/messages", id).header("X-Chat-Session", token))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(2));
    }

    @Test void signedInConversationRejectsOtherUserAndGuest() throws Exception {
        User owner = user(); User other = user();
        when(chatAi.create(anyString(), anyList(), anyList(), anyBoolean())).thenReturn(answer());
        String body = mvc.perform(post("/api/chat/messages").header("Authorization", "Bearer " + jwt.issue(owner))
                        .contentType("application/json").content("{\"message\":\"Xin chào\"}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        long id = mapper.readTree(body).path("conversationId").asLong();
        mvc.perform(get("/api/chat/conversations/{id}/messages", id))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/chat/conversations/{id}/messages", id)
                        .header("Authorization", "Bearer " + jwt.issue(other)))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/chat/conversations/{id}/messages", id)
                        .header("Authorization", "Bearer " + jwt.issue(owner)))
                .andExpect(status().isOk());
    }

    @Test void unavailableProviderReturnsSafeErrorWithoutFakeAssistant() throws Exception {
        when(chatAi.create(anyString(), anyList(), anyList(), anyBoolean()))
                .thenThrow(new com.minembroidery.shop.exception.ChatbotException(503, "CHAT_UNAVAILABLE", "Trợ lý đang tạm thời không khả dụng. Vui lòng thử lại sau."));
        mvc.perform(post("/api/chat/messages").contentType("application/json")
                        .content("{\"message\":\"Tìm tranh\"}"))
                .andExpect(status().isServiceUnavailable()).andExpect(jsonPath("$.code").value("CHAT_UNAVAILABLE"));
        assertThat(messages.findAll()).noneMatch(item -> item.getRole() == ChatbotMessage.Role.ASSISTANT);
    }

    @Test void sensitiveAndOversizedMessagesNeverReachProvider() throws Exception {
        mvc.perform(post("/api/chat/messages").contentType("application/json")
                        .content("{\"message\":\"email tôi là test@example.com\"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/chat/messages").contentType("application/json")
                        .content(mapper.writeValueAsString(java.util.Map.of("message", "x".repeat(1001)))))
                .andExpect(status().isBadRequest());
        verifyNoInteractions(chatAi);
    }

    private void toolThenAnswer(String name, String args) {
        when(chatAi.create(anyString(), anyList(), anyList(), anyBoolean()))
                .thenReturn(tool(name, args), answer());
    }

    private tools.jackson.databind.JsonNode tool(String name, String args) {
        return mapper.readTree("{\"status\":\"completed\",\"output\":[{\"type\":\"function_call\",\"name\":\"" + name
                + "\",\"call_id\":\"call_1\",\"arguments\":" + mapper.writeValueAsString(args) + "}]}");
    }

    private tools.jackson.databind.JsonNode answer() {
        return mapper.readTree("{\"status\":\"completed\",\"output\":[{\"type\":\"message\",\"content\":[{\"type\":\"output_text\",\"text\":\"Mình đã tìm thấy lựa chọn phù hợp.\"}]}]}");
    }

    private User user() {
        User u = new User(); u.setFullName("Tester"); u.setEmail(UUID.randomUUID() + "@example.test");
        u.setStatus(User.UserStatus.ACTIVE); u.setRole(User.Role.USER); u.setAuthProvider(User.AuthProvider.LOCAL);
        u.setEmailVerifiedAt(LocalDateTime.now()); u.setPasswordHash("{noop}secret");
        return users.saveAndFlush(u);
    }

    private Category category(String name) {
        Category c = new Category(); c.setName(name); return categories.saveAndFlush(c);
    }

    private Product product(String name, Category category, double price, boolean active, int stock) {
        Product p = new Product(); p.setName(name); p.setCategory(category); p.setPrice(price);
        p.setIsActive(active); p.setStock(stock); return products.saveAndFlush(p);
    }
}
