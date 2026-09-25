package com.minembroidery.shop.chatbot;

import com.minembroidery.shop.exception.ChatbotException;
import com.minembroidery.shop.service.ChatbotRateLimiter;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ChatbotRateLimiterTests {
    @Test void limitsProviderSpendPerCallerWithoutAffectingOtherCallers() {
        ChatbotRateLimiter limiter = new ChatbotRateLimiter();
        for (int i = 0; i < 20; i++) limiter.acquire("guest:one");
        assertThatThrownBy(() -> limiter.acquire("guest:one"))
                .isInstanceOf(ChatbotException.class).hasMessageContaining("quá nhanh");
        limiter.acquire("guest:two");
    }
}
