package com.minembroidery.shop.chatbot;

import com.minembroidery.shop.exception.ChatbotException;
import com.minembroidery.shop.service.OpenAiResponsesClient;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.ObjectMapper;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThatThrownBy;

class OpenAiResponsesClientTests {
    @Test void missingKeyFailsBeforeAnyNetworkRequest() {
        var client = new OpenAiResponsesClient(new ObjectMapper(), "", "gpt-5.6-terra");
        assertThatThrownBy(() -> client.create("safe", List.of(), List.of(), false))
                .isInstanceOf(ChatbotException.class)
                .hasMessage("Trợ lý đang tạm thời không khả dụng. Vui lòng thử lại sau.");
    }
}
