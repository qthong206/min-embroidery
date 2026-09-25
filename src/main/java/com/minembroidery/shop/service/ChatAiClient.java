package com.minembroidery.shop.service;

import com.minembroidery.shop.exception.ChatbotException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;

import java.util.List;
import java.util.Locale;
import java.util.Map;

/** Chooses one provider for a chat turn; the catalog tools remain in ChatbotService. */
@Component
public class ChatAiClient {
    private final String provider;
    private final OpenAiResponsesClient openAi;
    private final GeminiGenerateContentClient gemini;

    public ChatAiClient(@Value("${CHAT_AI_PROVIDER:openai}") String provider,
                        OpenAiResponsesClient openAi, GeminiGenerateContentClient gemini) {
        this.provider = provider == null ? "" : provider.trim().toLowerCase(Locale.ROOT);
        this.openAi = openAi;
        this.gemini = gemini;
    }

    public void requireConfigured() {
        switch (provider) {
            case "openai" -> openAi.requireConfigured();
            case "gemini" -> gemini.requireConfigured();
            default -> throw unavailable();
        }
    }

    public JsonNode create(String instructions, List<Object> input, List<Map<String, Object>> tools,
                           boolean allowTools) {
        return switch (provider) {
            case "openai" -> openAi.create(instructions, input, tools, allowTools);
            case "gemini" -> gemini.create(instructions, input, tools, allowTools);
            default -> throw unavailable();
        };
    }

    private ChatbotException unavailable() {
        return new ChatbotException(503, "CHAT_UNAVAILABLE", "Trợ lý đang tạm thời không khả dụng. Vui lòng thử lại sau.");
    }
}
