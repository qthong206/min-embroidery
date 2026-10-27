package com.minembroidery.shop.service;

import com.minembroidery.shop.exception.ChatbotException;
import org.springframework.stereotype.Component;
import org.springframework.beans.factory.annotation.Autowired;

import java.util.ArrayDeque;
import java.util.Deque;
import java.util.HashMap;
import java.util.Map;
import java.util.function.LongSupplier;

/** Per-process sliding window keyed by the remote address; no user data is logged. */
@Component
public class ChatbotRateLimiter {
    private static final int LIMIT = 20;
    private static final long WINDOW_MILLIS = 60_000;
    private static final int MAX_KEYS = 10_000;
    private final Map<String, Deque<Long>> windows = new HashMap<>();
    private final LongSupplier clock;

    @Autowired
    public ChatbotRateLimiter() { this(System::currentTimeMillis); }

    public ChatbotRateLimiter(LongSupplier clock) { this.clock = clock; }

    public synchronized void acquire(String key) {
        long now = clock.getAsLong();
        long cutoff = now - WINDOW_MILLIS;
        windows.entrySet().removeIf(entry -> entry.getValue().peekLast() <= cutoff);
        Deque<Long> window = windows.get(key);
        if (window == null) {
            if (windows.size() >= MAX_KEYS) throw limited();
            window = new ArrayDeque<>();
            windows.put(key, window);
        }
        while (!window.isEmpty() && window.peekFirst() <= cutoff) window.removeFirst();
        if (window.size() >= LIMIT) throw limited();
        window.addLast(now);
    }

    private ChatbotException limited() {
        return new ChatbotException(429, "CHAT_RATE_LIMITED", "Bạn gửi tin nhắn quá nhanh. Vui lòng thử lại sau.");
    }
}
