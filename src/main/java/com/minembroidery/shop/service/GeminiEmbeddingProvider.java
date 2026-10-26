package com.minembroidery.shop.service;

import com.minembroidery.shop.config.RecommendationProperties;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/** Gemini embedContent transport. It never logs credentials, input text, or returned vectors. */
@Component
@ConditionalOnProperty(name = "recommendation.embedding.provider", havingValue = "gemini", matchIfMissing = true)
public class GeminiEmbeddingProvider implements EmbeddingProvider {
    private static final Pattern MODEL_NAME = Pattern.compile("[A-Za-z0-9._-]+");
    private final ObjectMapper mapper;
    private final RecommendationProperties properties;
    private final String apiKey;
    private final HttpClient http;

    @Autowired
    public GeminiEmbeddingProvider(ObjectMapper mapper, RecommendationProperties properties,
                                   @Value("${GEMINI_API_KEY:}") String apiKey) {
        this(mapper, properties, apiKey,
                HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build());
    }

    GeminiEmbeddingProvider(ObjectMapper mapper, RecommendationProperties properties,
                            String apiKey, HttpClient http) {
        this.mapper = mapper;
        this.properties = properties;
        this.apiKey = apiKey;
        this.http = http;
    }

    /**
     * Gửi text đến Gemini embedContent API, đọc embedding.values và trả về vector double[].
     */
    @Override
    public double[] embed(String text) {
        if (!"gemini".equalsIgnoreCase(properties.provider())
                || properties.model() == null || !MODEL_NAME.matcher(properties.model()).matches()) {
            throw new EmbeddingProviderException("Unsupported embedding provider configuration");
        }
        if (apiKey == null || apiKey.isBlank()) {
            throw new EmbeddingProviderException("Embedding provider is not configured");
        }
        try {
            String body = mapper.writeValueAsString(Map.of(
                    "model", "models/" + properties.model(),
                    "content", Map.of("parts", List.of(Map.of("text", text)))));
            URI endpoint = URI.create("https://generativelanguage.googleapis.com/v1beta/models/"
                    + properties.model() + ":embedContent");
            HttpRequest request = HttpRequest.newBuilder(endpoint)
                    .timeout(Duration.ofSeconds(30))
                    .header("x-goog-api-key", apiKey)
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(body))
                    .build();
            HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200) throw new EmbeddingProviderException("Embedding provider request failed");
            JsonNode values = mapper.readTree(response.body()).path("embedding").path("values");
            if (!values.isArray() || values.isEmpty()) {
                throw new EmbeddingProviderException("Embedding provider returned an invalid vector");
            }
            double[] result = new double[values.size()];
            for (int i = 0; i < values.size(); i++) result[i] = values.get(i).asDouble(Double.NaN);
            if (!VectorMath.isValid(result)) {
                throw new EmbeddingProviderException("Embedding provider returned an invalid vector");
            }
            return result;
        } catch (EmbeddingProviderException ex) {
            throw ex;
        } catch (Exception ex) {
            if (ex instanceof InterruptedException) Thread.currentThread().interrupt();
            throw new EmbeddingProviderException("Embedding provider request failed", ex);
        }
    }
}
