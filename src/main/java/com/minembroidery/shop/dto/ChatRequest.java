package com.minembroidery.shop.dto;

public record ChatRequest(Long conversationId, String sessionToken, String message) {}
