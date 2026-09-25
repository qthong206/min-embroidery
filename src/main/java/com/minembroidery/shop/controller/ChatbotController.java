package com.minembroidery.shop.controller;

import com.minembroidery.shop.dto.ChatMessageView;
import com.minembroidery.shop.dto.ChatReply;
import com.minembroidery.shop.dto.ChatRequest;
import com.minembroidery.shop.service.ChatbotService;
import com.minembroidery.shop.service.ChatbotRateLimiter;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/chat")
public class ChatbotController {
    private final ChatbotService service;
    private final ChatbotRateLimiter limits;

    public ChatbotController(ChatbotService service, ChatbotRateLimiter limits) {
        this.service = service;
        this.limits = limits;
    }

    @PostMapping("/messages")
    public ChatReply send(@RequestBody ChatRequest request, Authentication authentication, HttpServletRequest servletRequest) {
        Long userId = userId(authentication);
        limits.acquire(userId == null ? "guest:" + servletRequest.getRemoteAddr() : "user:" + userId);
        return service.send(userId, request);
    }

    @GetMapping("/conversations/{id}/messages")
    public List<ChatMessageView> history(@PathVariable Long id, @RequestHeader(name = "X-Chat-Session", required = false) String sessionToken,
                                         Authentication authentication) {
        return service.history(userId(authentication), id, sessionToken);
    }

    private Long userId(Authentication authentication) {
        return authentication != null && authentication.getPrincipal() instanceof Long id ? id : null;
    }
}
