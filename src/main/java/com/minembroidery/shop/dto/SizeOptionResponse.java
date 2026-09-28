package com.minembroidery.shop.dto;

import lombok.AllArgsConstructor;
import lombok.Getter;

@Getter
@AllArgsConstructor
public class SizeOptionResponse {
    private Long id;
    private String name;
    private Long categoryId;
    private String categoryName;
}
