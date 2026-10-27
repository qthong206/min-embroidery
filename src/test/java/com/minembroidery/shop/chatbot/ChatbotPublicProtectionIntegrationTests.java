package com.minembroidery.shop.chatbot;

import com.google.firebase.FirebaseApp;
import com.minembroidery.shop.entity.User;
import com.minembroidery.shop.repository.UserRepository;
import com.minembroidery.shop.security.MvpJwtService;
import com.minembroidery.shop.service.ChatAiClient;
import com.minembroidery.shop.service.GhtkService;
import com.minembroidery.shop.service.VerificationEmailSender;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.MockMvcPrint;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.ObjectMapper;

import java.util.Map;
import java.util.UUID;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {"spring.datasource.url=jdbc:h2:mem:chat-protection-tests;MODE=MySQL;DB_CLOSE_DELAY=-1", "spring.jpa.show-sql=false"})
@ActiveProfiles("auth-mvp")
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
class ChatbotPublicProtectionIntegrationTests {
    @MockitoBean FirebaseApp firebaseApp;
    @MockitoBean VerificationEmailSender mail;
    @MockitoBean GhtkService ghtkService;
    @MockitoBean ChatAiClient chatAi;
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper mapper;
    @Autowired MvpJwtService jwt;
    @Autowired UserRepository users;

    @Test void rejectsBlankAndOverFiveHundredCharactersBeforeLlm() throws Exception {
        for (String text : new String[]{"", "   \u2003", "x".repeat(501), "x" + " ".repeat(500)}) {
            mvc.perform(post("/api/chat/messages").with(r -> { r.setRemoteAddr("192.0.2.70"); return r; })
                            .contentType("application/json").content(mapper.writeValueAsString(Map.of("message", text))))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("CHAT_MESSAGE_INVALID"))
                    .andExpect(jsonPath("$.message").value("Vui lòng nhập tin nhắn không quá 500 ký tự."));
        }
        verifyNoInteractions(chatAi);
        when(chatAi.create(anyString(), anyList(), anyList(), anyBoolean())).thenReturn(answer());
        mvc.perform(post("/api/chat/messages").with(r -> { r.setRemoteAddr("192.0.2.70"); return r; })
                        .contentType("application/json").content(mapper.writeValueAsString(Map.of("message", "x".repeat(500)))))
                .andExpect(status().isOk());
    }

    @Test void limitUsesRemoteIpIgnoresForwardedHeaderAndBlocksBeforeLlm() throws Exception {
        User user = new User(); user.setFullName("Khách thử"); user.setEmail(UUID.randomUUID() + "@example.test");
        user.setAuthProvider(User.AuthProvider.LOCAL); user.setStatus(User.UserStatus.ACTIVE); user.setRole(User.Role.USER); user.setPasswordHash("{noop}secret");
        user = users.saveAndFlush(user);
        when(chatAi.create(anyString(), anyList(), anyList(), anyBoolean())).thenReturn(answer());
        for (int i = 0; i < 20; i++) {
            mvc.perform(post("/api/chat/messages").with(r -> { r.setRemoteAddr("192.0.2.71"); return r; })
                            .header("X-Forwarded-For", "198.51.100." + i).contentType("application/json").content("{\"message\":\"Xin chào\"}"))
                    .andExpect(status().isOk());
        }
        clearInvocations(chatAi);
        mvc.perform(post("/api/chat/messages").with(r -> { r.setRemoteAddr("192.0.2.71"); return r; })
                        .header("Authorization", "Bearer " + jwt.issue(user)).header("X-Forwarded-For", "203.0.113.10")
                        .contentType("application/json").content("{\"message\":\"Xin chào\"}"))
                .andExpect(status().isTooManyRequests()).andExpect(jsonPath("$.code").value("CHAT_RATE_LIMITED"))
                .andExpect(jsonPath("$.message").value("Bạn gửi tin nhắn quá nhanh. Vui lòng thử lại sau."));
        verifyNoInteractions(chatAi);
        mvc.perform(post("/api/chat/messages").with(r -> { r.setRemoteAddr("192.0.2.72"); return r; })
                        .contentType("application/json").content("{\"message\":\"Xin chào\"}"))
                .andExpect(status().isOk());
        verify(chatAi).create(anyString(), anyList(), anyList(), anyBoolean());
    }

    private tools.jackson.databind.JsonNode answer() {
        return mapper.readTree("{\"status\":\"completed\",\"output\":[{\"type\":\"message\",\"content\":[{\"type\":\"output_text\",\"text\":\"Xin chào\"}]}]}");
    }
}
