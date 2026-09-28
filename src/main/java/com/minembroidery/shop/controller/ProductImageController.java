package com.minembroidery.shop.controller;

import com.minembroidery.shop.dto.ProductImageUploadResponse;
import com.minembroidery.shop.service.ProductImageStorageService;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;
import java.util.concurrent.TimeUnit;

@RestController
public class ProductImageController {

    private final ProductImageStorageService storageService;

    public ProductImageController(ProductImageStorageService storageService) {
        this.storageService = storageService;
    }

    @PostMapping(path = "/api/admin/product-images", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ProductImageUploadResponse> upload(
            @RequestParam("files") List<MultipartFile> files) {
        return ResponseEntity.ok(new ProductImageUploadResponse(storageService.storeAll(files)));
    }

    @GetMapping("/api/product-images/{filename:.+}")
    public ResponseEntity<Resource> read(@PathVariable String filename) {
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(storageService.contentType(filename)))
                .cacheControl(CacheControl.maxAge(30, TimeUnit.DAYS).cachePublic())
                .body(storageService.load(filename));
    }
}
