package com.minembroidery.shop.chatbot;

import com.minembroidery.shop.exception.ChatbotException;
import com.minembroidery.shop.service.ChatbotRateLimiter;
import org.junit.jupiter.api.Test;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ChatbotRateLimiterTests {
    @Test void limitsProviderSpendPerCallerWithoutAffectingOtherCallers() {
        ChatbotRateLimiter limiter = new ChatbotRateLimiter();
        for (int i = 0; i < 20; i++) limiter.acquire("guest:one");
        assertThatThrownBy(() -> limiter.acquire("guest:one"))
                .isInstanceOf(ChatbotException.class).hasMessageContaining("quá nhanh");
        limiter.acquire("guest:two");
    }

    @Test void slidingWindowExpiresOldRequestsAndKeys() {
        AtomicLong time = new AtomicLong(100_000);
        ChatbotRateLimiter limiter = new ChatbotRateLimiter(time::get);
        for (int i = 0; i < 19; i++) limiter.acquire("ip-one");
        time.addAndGet(30_000);
        limiter.acquire("ip-one");
        assertThatThrownBy(() -> limiter.acquire("ip-one")).isInstanceOf(ChatbotException.class);
        time.addAndGet(30_000);
        for (int i = 0; i < 19; i++) limiter.acquire("ip-one");
        assertThatThrownBy(() -> limiter.acquire("ip-one")).isInstanceOf(ChatbotException.class);
        time.addAndGet(30_000);
        limiter.acquire("ip-one");
    }
}
