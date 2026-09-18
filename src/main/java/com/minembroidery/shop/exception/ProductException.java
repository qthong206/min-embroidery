package com.minembroidery.shop.exception;

import lombok.Getter;

@Getter
public class ProductException extends RuntimeException {
    private final int status;
    private final String code;

    public ProductException(String code, String message) {
        this(400, code, message);
    }

    public ProductException(int status, String code, String message) {
        super(message);
        this.status = status;
        this.code = code;
    }
}
