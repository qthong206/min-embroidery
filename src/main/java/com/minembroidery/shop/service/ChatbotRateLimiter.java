package com.minembroidery.shop.service;

import com.minembroidery.shop.exception.ChatbotException;
import org.springframework.stereotype.Component;

import java.util.HashMap;
import java.util.Map;

/** Small per-process guard against accidental/spam provider spend; no user data is logged. */
@Component
public class ChatbotRateLimiter {
    private static final int LIMIT = 20;
    private static final long WINDOW_MILLIS = 60_000;
    private static final int MAX_KEYS = 10_000;
    private final Map<String, Window> windows = new HashMap<>();

    private static class Window { long endsAt; int count; Window(long endsAt) { this.endsAt = endsAt; } }

    public synchronized void acquire(String key) {
        long now = System.currentTimeMillis();
        windows.entrySet().removeIf(entry -> entry.getValue().endsAt <= now);
        Window window = windows.get(key);
        if (window == null) {
            if (windows.size() >= MAX_KEYS) throw limited();
            window = new Window(now + WINDOW_MILLIS);
            windows.put(key, window);
        }
        if (window.count >= LIMIT) throw limited();
        window.count++;
    }

    private ChatbotException limited() {
        return new ChatbotException(429, "CHAT_RATE_LIMITED", "Bạn gửi tin nhắn quá nhanh. Vui lòng thử lại sau.");
    }
}
