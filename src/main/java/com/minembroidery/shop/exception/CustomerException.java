package com.minembroidery.shop.exception;

public class CustomerException extends RuntimeException {
    private final int status;
    private final String code;

    public CustomerException(String code, String message) {
        this(400, code, message);
    }

    public CustomerException(int status, String code, String message) {
        super(message);
        this.status = status;
        this.code = code;
    }

    public int getStatus() {
        return status;
    }

    public String getCode() {
        return code;
    }
}
