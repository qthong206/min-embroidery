package com.minembroidery.shop.exception;

import lombok.Getter;

@Getter
public class ChatbotException extends RuntimeException {
    private final int status;
    private final String code;

    public ChatbotException(int status, String code, String message) {
        super(message);
        this.status = status;
        this.code = code;
    }
}
