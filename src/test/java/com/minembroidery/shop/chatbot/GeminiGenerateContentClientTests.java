package com.minembroidery.shop.chatbot;

import com.minembroidery.shop.exception.ChatbotException;
import com.minembroidery.shop.service.GeminiGenerateContentClient;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class GeminiGenerateContentClientTests {
    private final ObjectMapper mapper = new ObjectMapper();

    @Test void normalizesTotalTokenCountAndLeavesMissingUsageAbsent() throws Exception {
        HttpClient http = mock(HttpClient.class);
        HttpResponse<String> reply = mock(HttpResponse.class);
        when(reply.statusCode()).thenReturn(200);
        when(reply.body()).thenReturn(
                "{\"candidates\":[{\"content\":{\"parts\":[{\"text\":\"Xin chào\"}]}}],\"usageMetadata\":{\"promptTokenCount\":75,\"candidatesTokenCount\":25,\"totalTokenCount\":100}}",
                "{\"candidates\":[{\"content\":{\"parts\":[{\"text\":\"Xin chào\"}]}}]}");
        when(http.send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class))).thenReturn(reply);
        var client = new GeminiGenerateContentClient(mapper, "test-key", "test-model", http);
        assertThat(client.create("rules", List.of(), List.of(), false).path("usage").path("total_tokens").asInt()).isEqualTo(100);
        assertThat(client.create("rules", List.of(), List.of(), false).path("usage").isMissingNode()).isTrue();
    }

    @Test void toolRoundPreservesCallIdAndProviderPartWithoutCallingGoogle() throws Exception {
        List<HttpRequest> sent = new ArrayList<>();
        AtomicInteger round = new AtomicInteger();
        HttpClient http = mock(HttpClient.class);
        when(http.send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class))).thenAnswer(invocation -> {
            HttpRequest request = invocation.getArgument(0);
            assertThat(request.uri().toString()).isEqualTo(
                    "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent");
            assertThat(request.headers().firstValue("x-goog-api-key")).hasValue("test-key");
            sent.add(request);
            String response = round.getAndIncrement() == 0
                    ? "{\"candidates\":[{\"content\":{\"parts\":[{\"functionCall\":{\"name\":\"search_products\",\"args\":{\"maxPrice\":300000},\"id\":\"call_1\"},\"thoughtSignature\":\"opaque\"}]}}]}"
                    : "{\"candidates\":[{\"content\":{\"parts\":[{\"text\":\"Đây là sản phẩm phù hợp.\"}]}}]}";
            HttpResponse<String> reply = mock(HttpResponse.class);
            when(reply.statusCode()).thenReturn(200);
            when(reply.body()).thenReturn(response);
            return reply;
        });
        var client = new GeminiGenerateContentClient(mapper, "test-key", "gemini-3.5-flash-lite", http);
        List<Object> input = new ArrayList<>();
        input.add(Map.of("role", "user", "content", "Gợi ý quà dưới 300.000đ"));
        var tools = List.<Map<String, Object>>of(Map.of("name", "search_products", "description", "Search products",
                "parameters", Map.of("properties", Map.of("maxPrice", Map.of("type", List.of("number", "null")),
                        "limit", Map.of("type", "integer")))));

        JsonNode first = client.create("Use the tool", input, tools, true);
        JsonNode call = first.path("output").path(0);
        assertThat(call.path("call_id").asText()).isEqualTo("call_1");
        input.add(call);
        input.add(Map.of("type", "function_call_output", "call_id", "call_1", "output", "[{\"id\":42,\"price\":250000}]"));
        JsonNode second = client.create("Use the tool", input, tools, false);

        assertThat(second.path("output").path(0).path("content").path(0).path("text").asText())
                .isEqualTo("Đây là sản phẩm phù hợp.");
        List<JsonNode> requests = sent.stream().map(request -> mapper.readTree(body(request))).toList();
        assertThat(requests).hasSize(2);
        assertThat(requests.get(0).path("tools").path(0).path("functionDeclarations").path(0)
                .path("parameters").path("properties").path("maxPrice").path("type").asText()).isEqualTo("number");
        assertThat(requests.get(1).path("contents").path(1).path("parts").path(0)
                .path("thoughtSignature").asText()).isEqualTo("opaque");
        JsonNode result = requests.get(1).path("contents").path(2).path("parts").path(0).path("functionResponse");
        assertThat(result.path("id").asText()).isEqualTo("call_1");
        assertThat(result.path("response").path("result").path(0).path("id").asLong()).isEqualTo(42);
        assertThat(requests.get(1).path("toolConfig").path("functionCallingConfig").path("mode").asText()).isEqualTo("NONE");
    }

    @Test void missingKeyAndProviderErrorAreSafe() throws Exception {
        assertThatThrownBy(() -> new GeminiGenerateContentClient(mapper, "", "gemini-3.5-flash-lite")
                .requireConfigured()).isInstanceOf(ChatbotException.class);
        HttpClient http = mock(HttpClient.class);
        HttpResponse<String> reply = mock(HttpResponse.class);
        when(reply.statusCode()).thenReturn(429);
        when(http.send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class))).thenReturn(reply);
        assertThatThrownBy(() -> new GeminiGenerateContentClient(mapper, "test-key", "gemini-3.5-flash-lite", http)
                .create("rules", List.of(Map.of("role", "user", "content", "hello")), List.of(), true))
                .isInstanceOf(ChatbotException.class)
                .satisfies(error -> assertThat(((ChatbotException) error).getCode()).isEqualTo("CHAT_UNAVAILABLE"));
    }

    @Test void parallelCallsAndConversationHistoryKeepGeminiRoles() throws Exception {
        List<HttpRequest> sent = new ArrayList<>();
        HttpClient http = mock(HttpClient.class);
        when(http.send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class))).thenAnswer(invocation -> {
            sent.add(invocation.getArgument(0));
            HttpResponse<String> reply = mock(HttpResponse.class);
            when(reply.statusCode()).thenReturn(200);
            when(reply.body()).thenReturn("{\"candidates\":[{\"content\":{\"parts\":["
                    + "{\"functionCall\":{\"name\":\"search_products\",\"args\":{},\"id\":\"first\"}},"
                    + "{\"functionCall\":{\"name\":\"recommend_products\",\"args\":{},\"id\":\"second\"}}]}}]}");
            return reply;
        });
        var client = new GeminiGenerateContentClient(mapper, "test-key", "gemini-3.5-flash-lite", http);
        List<Object> input = new ArrayList<>(List.of(
                Map.of("role", "user", "content", "Xin chào"),
                Map.of("role", "assistant", "content", "Chào bạn"),
                Map.of("role", "user", "content", "Gợi ý quà")));
        JsonNode first = client.create("rules", input, List.of(), true);
        for (JsonNode call : first.path("output")) input.add(call);
        input.add(Map.of("type", "function_call_output", "call_id", "first", "output", "[]"));
        input.add(Map.of("type", "function_call_output", "call_id", "second", "output", "[]"));
        client.create("rules", input, List.of(), false);

        JsonNode contents = mapper.readTree(body(sent.get(1))).path("contents");
        assertThat(contents.size()).isEqualTo(5);
        assertThat(contents.path(0).path("role").asText()).isEqualTo("user");
        assertThat(contents.path(1).path("role").asText()).isEqualTo("model");
        assertThat(contents.path(3).path("parts").size()).isEqualTo(2);
        assertThat(contents.path(4).path("parts").size()).isEqualTo(2);
    }

    private String body(HttpRequest request) {
        var bytes = new java.io.ByteArrayOutputStream();
        request.bodyPublisher().orElseThrow().subscribe(new java.util.concurrent.Flow.Subscriber<>() {
            public void onSubscribe(java.util.concurrent.Flow.Subscription subscription) { subscription.request(Long.MAX_VALUE); }
            public void onNext(java.nio.ByteBuffer buffer) {
                byte[] chunk = new byte[buffer.remaining()];
                buffer.get(chunk);
                bytes.writeBytes(chunk);
            }
            public void onError(Throwable error) { throw new RuntimeException(error); }
            public void onComplete() { }
        });
        return bytes.toString(java.nio.charset.StandardCharsets.UTF_8);
    }
}
