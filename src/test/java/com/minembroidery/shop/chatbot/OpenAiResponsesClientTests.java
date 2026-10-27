package com.minembroidery.shop.chatbot;

import com.minembroidery.shop.exception.ChatbotException;
import com.minembroidery.shop.service.OpenAiResponsesClient;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;

import java.util.List;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.any;

class OpenAiResponsesClientTests {
    @Test void responseRetainsUsageWhenPresentAndAbsent() throws Exception {
        HttpClient http = mock(HttpClient.class);
        HttpResponse<String> reply = mock(HttpResponse.class);
        when(reply.statusCode()).thenReturn(200);
        when(reply.body()).thenReturn("{\"status\":\"completed\",\"output\":[],\"usage\":{\"input_tokens\":80,\"output_tokens\":20,\"total_tokens\":100}}", "{\"status\":\"completed\",\"output\":[]}");
        when(http.send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class))).thenReturn(reply);
        var client = new OpenAiResponsesClient(new ObjectMapper(), "test-key", "test-model", http);
        assertThat(client.create("rules", List.of(), List.of(), false).path("usage").path("total_tokens").asInt()).isEqualTo(100);
        assertThat(client.create("rules", List.of(), List.of(), false).path("usage").isMissingNode()).isTrue();
    }
    @Test void missingKeyFailsBeforeAnyNetworkRequest() {
        var client = new OpenAiResponsesClient(new ObjectMapper(), "", "gpt-5.6-terra");
        assertThatThrownBy(() -> client.create("safe", List.of(), List.of(), false))
                .isInstanceOf(ChatbotException.class)
                .hasMessage("Trợ lý đang tạm thời không khả dụng. Vui lòng thử lại sau.");
    }
}
