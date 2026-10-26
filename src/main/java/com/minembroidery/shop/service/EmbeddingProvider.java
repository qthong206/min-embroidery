package com.minembroidery.shop.service;

public interface EmbeddingProvider {
    /** Biến một đoạn text thành vector số do embedding provider tạo ra. */
    double[] embed(String text);
}
