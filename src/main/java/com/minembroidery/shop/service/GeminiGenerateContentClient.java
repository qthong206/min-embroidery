package com.minembroidery.shop.service;

import com.minembroidery.shop.exception.ChatbotException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/** Gemini transport, normalized to the small Responses shape consumed by ChatbotService. */
@Component
public class GeminiGenerateContentClient {
    private static final Logger LOG = LoggerFactory.getLogger(GeminiGenerateContentClient.class);
    private static final Pattern MODEL_NAME = Pattern.compile("[A-Za-z0-9._-]+");
    private final ObjectMapper mapper;
    private final HttpClient http;
    private final String apiKey;
    private final String model;
    private final URI baseUri;

    @Autowired
    public GeminiGenerateContentClient(ObjectMapper mapper,
                                       @Value("${GEMINI_API_KEY:}") String apiKey,
                                       @Value("${GEMINI_MODEL:gemini-3.5-flash-lite}") String model) {
        this(mapper, apiKey, model, HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build());
    }

    /** Injectable transport keeps automated tests offline; production always uses Google's endpoint. */
    public GeminiGenerateContentClient(ObjectMapper mapper, String apiKey, String model, HttpClient http) {
        this.mapper = mapper;
        this.apiKey = apiKey;
        this.model = model;
        this.baseUri = URI.create("https://generativelanguage.googleapis.com/v1beta/models/");
        this.http = http;
    }

    public void requireConfigured() {
        if (apiKey == null || apiKey.isBlank() || model == null || !MODEL_NAME.matcher(model).matches())
            throw unavailable();
    }

    public JsonNode create(String instructions, List<Object> input, List<Map<String, Object>> tools,
                           boolean allowTools) {
        requireConfigured();
        try {
            Map<String, Object> body = Map.of(
                    "systemInstruction", Map.of("parts", List.of(Map.of("text", instructions))),
                    "contents", contents(input),
                    "tools", List.of(Map.of("functionDeclarations", declarations(tools))),
                    "toolConfig", Map.of("functionCallingConfig", Map.of("mode", allowTools ? "AUTO" : "NONE")),
                    "generationConfig", Map.of("maxOutputTokens", 1200));
            HttpRequest request = HttpRequest.newBuilder(URI.create(baseUri + model + ":generateContent"))
                    .timeout(Duration.ofSeconds(25))
                    .header("x-goog-api-key", apiKey)
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(body)))
                    .build();
            HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200) {
                LOG.warn("Gemini request failed with HTTP {}", response.statusCode());
                throw unavailable();
            }
            return normalize(mapper.readTree(response.body()));
        } catch (ChatbotException ex) {
            throw ex;
        } catch (Exception ex) {
            if (ex instanceof InterruptedException) Thread.currentThread().interrupt();
            LOG.warn("Gemini request failed ({})", ex.getClass().getSimpleName());
            throw unavailable();
        }
    }

    private JsonNode normalize(JsonNode response) {
        JsonNode parts = response.path("candidates").path(0).path("content").path("parts");
        if (!parts.isArray() || parts.isEmpty()) throw unavailable();
        List<Map<String, Object>> calls = new ArrayList<>();
        StringBuilder text = new StringBuilder();
        int index = 0;
        for (JsonNode part : parts) {
            JsonNode call = part.path("functionCall");
            if (call.isObject()) {
                String name = call.path("name").asText();
                if (name.isBlank()) throw unavailable();
                String id = call.path("id").asText();
                if (id.isBlank()) id = "gemini_call_" + index;
                calls.add(Map.of("type", "function_call", "name", name, "call_id", id,
                        "arguments", mapper.writeValueAsString(call.path("args")), "geminiPart", part));
                index++;
            } else if (part.path("text").isTextual()) {
                text.append(part.path("text").asText());
            }
        }
        List<?> output = !calls.isEmpty() ? calls : List.of(Map.of("type", "message",
                "content", List.of(Map.of("type", "output_text", "text", text.toString()))));
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("status", "completed");
        result.put("output", output);
        JsonNode total = response.path("usageMetadata").path("totalTokenCount");
        if (total.isIntegralNumber() && total.canConvertToInt() && total.asInt() >= 0)
            result.put("usage", Map.of("total_tokens", total.asInt()));
        return mapper.readTree(mapper.writeValueAsString(result));
    }

    private List<Map<String, Object>> declarations(List<Map<String, Object>> tools) {
        List<Map<String, Object>> result = new ArrayList<>();
        for (Map<String, Object> tool : tools) {
            Map<String, Object> source = castMap(tool.get("parameters"));
            Map<String, Object> properties = new LinkedHashMap<>();
            List<String> required = new ArrayList<>();
            for (var entry : castMap(source.get("properties")).entrySet()) {
                Map<String, Object> property = castMap(entry.getValue());
                Object type = property.get("type");
                if (type instanceof List<?> types) type = types.getFirst();
                properties.put(entry.getKey(), Map.of("type", type));
                if (!(property.get("type") instanceof List<?>)) required.add(entry.getKey());
            }
            Map<String, Object> parameters = new LinkedHashMap<>();
            parameters.put("type", "object");
            parameters.put("properties", properties);
            if (!required.isEmpty()) parameters.put("required", required);
            result.add(Map.of("name", tool.get("name"), "description", tool.get("description"),
                    "parameters", parameters));
        }
        return result;
    }

    private List<Map<String, Object>> contents(List<Object> input) {
        List<Map<String, Object>> result = new ArrayList<>();
        Map<String, JsonNode> pendingCalls = new LinkedHashMap<>();
        for (Object item : input) {
            JsonNode node = mapper.readTree(mapper.writeValueAsString(item));
            String type = node.path("type").asText();
            if ("function_call".equals(type)) {
                JsonNode call = node.path("geminiPart").path("functionCall");
                if (!call.isObject()) throw unavailable();
                pendingCalls.put(node.path("call_id").asText(), call);
                append(result, "model", node.path("geminiPart"));
            } else if ("function_call_output".equals(type)) {
                JsonNode call = pendingCalls.get(node.path("call_id").asText());
                if (call == null) throw unavailable();
                Map<String, Object> functionResponse = new LinkedHashMap<>();
                functionResponse.put("name", call.path("name").asText());
                if (!call.path("id").asText().isBlank()) functionResponse.put("id", call.path("id").asText());
                functionResponse.put("response", Map.of("result", mapper.readTree(node.path("output").asText())));
                append(result, "user", Map.of("functionResponse", functionResponse));
            } else if (node.path("role").isTextual()) {
                String role = "assistant".equals(node.path("role").asText()) ? "model" : "user";
                append(result, role, Map.of("text", node.path("content").asText()));
            }
        }
        return result;
    }

    private void append(List<Map<String, Object>> contents, String role, Object part) {
        if (!contents.isEmpty() && role.equals(contents.getLast().get("role"))) {
            @SuppressWarnings("unchecked")
            List<Object> parts = (List<Object>) contents.getLast().get("parts");
            parts.add(part);
        } else {
            List<Object> parts = new ArrayList<>();
            parts.add(part);
            Map<String, Object> content = new LinkedHashMap<>();
            content.put("role", role);
            content.put("parts", parts);
            contents.add(content);
        }
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> castMap(Object value) {
        return (Map<String, Object>) value;
    }

    private ChatbotException unavailable() {
        return new ChatbotException(503, "CHAT_UNAVAILABLE", "Trợ lý đang tạm thời không khả dụng. Vui lòng thử lại sau.");
    }
}
