package com.minembroidery.shop.service;

import com.minembroidery.shop.config.RecommendationProperties;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Map;

/** OpenAI Embeddings transport. It never logs credentials, request bodies, or provider responses. */
@Component
@ConditionalOnProperty(name = "recommendation.embedding.provider", havingValue = "openai")
public class OpenAiEmbeddingProvider implements EmbeddingProvider {
    private final ObjectMapper mapper;
    private final RecommendationProperties properties;
    private final String apiKey;
    private final HttpClient http;

    @Autowired
    public OpenAiEmbeddingProvider(ObjectMapper mapper, RecommendationProperties properties,
                                   @Value("${OPENAI_API_KEY:}") String apiKey) {
        this(mapper, properties, apiKey,
                HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build());
    }

    OpenAiEmbeddingProvider(ObjectMapper mapper, RecommendationProperties properties, String apiKey, HttpClient http) {
        this.mapper = mapper;
        this.properties = properties;
        this.apiKey = apiKey;
        this.http = http;
    }

    @Override
    public double[] embed(String text) {
        if (!"openai".equalsIgnoreCase(properties.provider())) {
            throw new EmbeddingProviderException("Unsupported embedding provider");
        }
        if (apiKey == null || apiKey.isBlank()) {
            throw new EmbeddingProviderException("Embedding provider is not configured");
        }
        try {
            String body = mapper.writeValueAsString(Map.of(
                    "model", properties.model(), "input", text, "encoding_format", "float"));
            HttpRequest request = HttpRequest.newBuilder(URI.create("https://api.openai.com/v1/embeddings"))
                    .timeout(Duration.ofSeconds(30))
                    .header("Authorization", "Bearer " + apiKey)
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(body))
                    .build();
            HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200) throw new EmbeddingProviderException("Embedding provider request failed");
            JsonNode embedding = mapper.readTree(response.body()).path("data").path(0).path("embedding");
            if (!embedding.isArray() || embedding.isEmpty()) {
                throw new EmbeddingProviderException("Embedding provider returned an invalid vector");
            }
            double[] result = new double[embedding.size()];
            for (int i = 0; i < embedding.size(); i++) result[i] = embedding.get(i).asDouble(Double.NaN);
            if (!VectorMath.isValid(result)) throw new EmbeddingProviderException("Embedding provider returned an invalid vector");
            return result;
        } catch (EmbeddingProviderException ex) {
            throw ex;
        } catch (Exception ex) {
            if (ex instanceof InterruptedException) Thread.currentThread().interrupt();
            throw new EmbeddingProviderException("Embedding provider request failed", ex);
        }
    }
}
