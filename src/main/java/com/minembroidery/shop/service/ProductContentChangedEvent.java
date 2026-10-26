package com.minembroidery.shop.service;

/** Thông báo một Product vừa được tạo/cập nhật và cần kiểm tra lại embedding. */
public record ProductContentChangedEvent(Long productId) {}
