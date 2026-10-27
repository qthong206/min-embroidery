package com.minembroidery.shop.service;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import com.minembroidery.shop.exception.ChatbotException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.Map;

/** Server-side Responses API transport. Never logs request bodies, credentials, or provider responses. */
@Component
public class OpenAiResponsesClient {
    private static final String UNAVAILABLE = "Trợ lý đang tạm thời không khả dụng. Vui lòng thử lại sau.";
    private final ObjectMapper mapper;
    private final HttpClient http;
    private final String apiKey;
    private final String model;

    @Autowired
    public OpenAiResponsesClient(ObjectMapper mapper,
                                 @Value("${OPENAI_API_KEY:}") String apiKey,
                                 @Value("${OPENAI_MODEL:gpt-5.6-terra}") String model) {
        this(mapper, apiKey, model, HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build());
    }

    public OpenAiResponsesClient(ObjectMapper mapper, String apiKey, String model, HttpClient http) {
        this.mapper = mapper;
        this.apiKey = apiKey;
        this.model = model;
        this.http = http;
    }

    public JsonNode create(String instructions, List<Object> input, List<Map<String, Object>> tools,
                           boolean allowTools) {
        requireConfigured();
        try {
            var body = Map.of("model", model, "instructions", instructions, "input", input,
                    "tools", tools, "tool_choice", allowTools ? "auto" : "none", "store", false,
                    "max_output_tokens", 1200, "reasoning", Map.of("effort", "low"));
            HttpRequest request = HttpRequest.newBuilder(URI.create("https://api.openai.com/v1/responses"))
                    .timeout(Duration.ofSeconds(25))
                    .header("Authorization", "Bearer " + apiKey)
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(body)))
                    .build();
            HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200) throw unavailable();
            JsonNode result = mapper.readTree(response.body());
            if (!"completed".equals(result.path("status").asText())) throw unavailable();
            return result;
        } catch (ChatbotException ex) {
            throw ex;
        } catch (Exception ex) {
            if (ex instanceof InterruptedException) Thread.currentThread().interrupt();
            throw unavailable();
        }
    }

    public void requireConfigured() {
        if (apiKey == null || apiKey.isBlank()) throw unavailable();
    }

    private ChatbotException unavailable() {
        return new ChatbotException(503, "CHAT_UNAVAILABLE", UNAVAILABLE);
    }
}
