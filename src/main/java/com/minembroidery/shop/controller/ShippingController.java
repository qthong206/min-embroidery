package com.minembroidery.shop.controller;

import com.minembroidery.shop.dto.ShippingFeeRequest;
import com.minembroidery.shop.dto.ShippingFeeResponse;
import com.minembroidery.shop.service.GhtkService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/shipping")
public class ShippingController {

    private final GhtkService ghtkService;

    public ShippingController(GhtkService ghtkService) {
        this.ghtkService = ghtkService;
    }

    @PostMapping("/calculate")
    public ResponseEntity<ShippingFeeResponse> calculate(@Valid @RequestBody ShippingFeeRequest request) {
        boolean express = Boolean.TRUE.equals(request.getIsExpress());
        // Dùng khối lượng mặc định 500g khi chỉ tra phí sơ bộ (chưa có giỏ hàng cụ thể)
        double fee = ghtkService.calculateFee(request.getProvince(), request.getDistrict(), 500, express);

        return ResponseEntity.ok(new ShippingFeeResponse(
                fee,
                express ? "Hỏa tốc" : "Tiêu chuẩn",
                "Thời gian giao hàng dự kiến chưa bao gồm thời gian hoàn thiện sản phẩm"
        ));
    }
}