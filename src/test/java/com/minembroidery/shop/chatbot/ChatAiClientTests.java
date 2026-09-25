package com.minembroidery.shop.chatbot;

import com.minembroidery.shop.exception.ChatbotException;
import com.minembroidery.shop.service.ChatAiClient;
import com.minembroidery.shop.service.GeminiGenerateContentClient;
import com.minembroidery.shop.service.OpenAiResponsesClient;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.*;

class ChatAiClientTests {
    private final ObjectMapper mapper = new ObjectMapper();
    private final OpenAiResponsesClient openAi = mock(OpenAiResponsesClient.class);
    private final GeminiGenerateContentClient gemini = mock(GeminiGenerateContentClient.class);

    @Test void selectsGeminiWithoutFallingBackToOpenAi() {
        ChatAiClient client = new ChatAiClient("gemini", openAi, gemini);
        var response = mapper.readTree("{\"status\":\"completed\"}");
        when(gemini.create(anyString(), anyList(), anyList(), anyBoolean())).thenReturn(response);
        assertThat(client.create("rules", List.of(), List.of(), true)).isSameAs(response);
        client.requireConfigured();
        verify(gemini).requireConfigured();
        verifyNoInteractions(openAi);
    }

    @Test void defaultOpenAiProviderIsPreserved() {
        ChatAiClient client = new ChatAiClient("openai", openAi, gemini);
        client.requireConfigured();
        client.create("rules", List.of(), List.of(Map.of()), false);
        verify(openAi).requireConfigured();
        verify(openAi).create(anyString(), anyList(), anyList(), eq(false));
        verifyNoInteractions(gemini);
    }

    @Test void invalidProviderFailsClosed() {
        ChatAiClient client = new ChatAiClient("unexpected", openAi, gemini);
        assertThatThrownBy(client::requireConfigured).isInstanceOf(ChatbotException.class)
                .satisfies(error -> assertThat(((ChatbotException) error).getCode()).isEqualTo("CHAT_UNAVAILABLE"));
        verifyNoInteractions(openAi, gemini);
    }
}
