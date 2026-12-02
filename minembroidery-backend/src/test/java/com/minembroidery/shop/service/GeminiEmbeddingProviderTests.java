package com.minembroidery.shop.service;

import com.minembroidery.shop.config.RecommendationProperties;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;

import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

class GeminiEmbeddingProviderTests {
    private final ObjectMapper mapper = new ObjectMapper();
    private final RecommendationProperties properties = new RecommendationProperties(
            "gemini", "gemini-embedding-001", "v1", 1, 3, 30, 0.85, 0.15, 0.90);

    @Test
    void callsRealEmbeddingContractAndParsesFiniteVector() throws Exception {
        HttpClient http = mock(HttpClient.class);
        HttpResponse<String> reply = mock(HttpResponse.class);
        when(reply.statusCode()).thenReturn(200);
        when(reply.body()).thenReturn("{\"embedding\":{\"values\":[0.1,-0.2,0.3]}}");
        when(http.send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class))).thenAnswer(invocation -> {
            HttpRequest request = invocation.getArgument(0);
            assertThat(request.uri().toString()).isEqualTo(
                    "https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:embedContent");
            assertThat(request.headers().firstValue("x-goog-api-key")).hasValue("test-key");
            assertThat(request.headers().firstValue("Authorization")).isEmpty();
            return reply;
        });

        double[] vector = new GeminiEmbeddingProvider(mapper, properties, "test-key", http)
                .embed("Tranh thêu tiếng Việt");

        assertThat(vector).containsExactly(0.1, -0.2, 0.3);
        verify(http, times(1)).send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class));
    }

    @Test
    void missingKeyAndProviderFailureAreIsolated() throws Exception {
        HttpClient unused = mock(HttpClient.class);
        assertThatThrownBy(() -> new GeminiEmbeddingProvider(mapper, properties, "", unused).embed("text"))
                .isInstanceOf(EmbeddingProviderException.class);
        verifyNoInteractions(unused);

        HttpClient failing = mock(HttpClient.class);
        HttpResponse<String> reply = mock(HttpResponse.class);
        when(reply.statusCode()).thenReturn(429);
        when(failing.send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class))).thenReturn(reply);
        assertThatThrownBy(() -> new GeminiEmbeddingProvider(mapper, properties, "test-key", failing).embed("text"))
                .isInstanceOf(EmbeddingProviderException.class);
    }
}
