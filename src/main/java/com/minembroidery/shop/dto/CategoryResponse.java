package com.minembroidery.shop.dto;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
@AllArgsConstructor
public class CategoryResponse {
    private Long id;
    private String name;
    private String description;
    private String productType;
    private Integer trongLuongMacDinh;
    private Boolean isNew;
    private Long parentId;
    private String parentName;
}