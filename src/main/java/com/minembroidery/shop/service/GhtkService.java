package com.minembroidery.shop.service;

import com.minembroidery.shop.exception.ShippingException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.util.UriComponentsBuilder;

import java.net.URI;
import java.util.Map;

@Service
public class GhtkService {

    private static final Logger log = LoggerFactory.getLogger(GhtkService.class);

    private final RestTemplate restTemplate;

    @Value("${ghtk.api-token}")
    private String apiToken;

    @Value("${ghtk.pick-province}")
    private String pickProvince;

    @Value("${ghtk.pick-district}")
    private String pickDistrict;

    @Value("${ghtk.pick-ward:}")
    private String pickWard;

    private static final String FEE_URL = "https://services.giaohangtietkiem.vn/services/shipment/fee";

    public GhtkService(RestTemplate restTemplate) {
        this.restTemplate = restTemplate;
    }

    public double calculateFee(String province, String district, String ward, int weightGrams, boolean isExpress) {
        if (province == null || province.isBlank() || ward == null || ward.isBlank()) {
            throw new ShippingException(400, "INVALID_ADDRESS", "Địa chỉ giao hàng thiếu thông tin tỉnh/thành hoặc phường/xã.");
        }

        UriComponentsBuilder builder = UriComponentsBuilder.fromUriString(FEE_URL)
                .queryParam("pick_province", pickProvince)
                .queryParam("pick_district", pickDistrict);

        if (pickWard != null && !pickWard.isBlank()) {
            builder.queryParam("pick_ward", pickWard.trim());
        }

        builder.queryParam("province", province.trim());

        if (district != null && !district.isBlank()) {
            builder.queryParam("district", district.trim());
        }

        builder.queryParam("ward", ward.trim())
                .queryParam("weight", weightGrams)
                .queryParam("transport", "road")
                .queryParam("deliver_option", isExpress ? "xteam" : "none");

        URI uri = builder.build().encode().toUri();

        HttpHeaders headers = new HttpHeaders();
        headers.set("Token", apiToken);
        headers.set("User-Agent", "Mozilla/5.0 (compatible; MinEmbroideryBot/1.0)");
        HttpEntity<Void> entity = new HttpEntity<>(headers);

        try {
            ResponseEntity<Map> response = restTemplate.exchange(uri, HttpMethod.GET, entity, Map.class);
            Map<String, Object> body = response.getBody();

            if (body == null || !Boolean.TRUE.equals(body.get("success"))) {
                log.warn("GHTK calculate fee returned unsuccessful status or empty body");
                throw new ShippingException(503, "SHIPPING_UNAVAILABLE", "Dịch vụ tính phí vận chuyển tạm thời không khả dụng. Vui lòng thử lại sau.");
            }

            @SuppressWarnings("unchecked")
            Map<String, Object> feeData = (Map<String, Object>) body.get("fee");
            if (feeData == null || feeData.get("fee") == null) {
                log.warn("GHTK calculate fee response missing fee element");
                throw new ShippingException(503, "SHIPPING_UNAVAILABLE", "Dịch vụ tính phí vận chuyển tạm thời không khả dụng. Vui lòng thử lại sau.");
            }

            Object feeValue = feeData.get("fee");
            return Double.parseDouble(feeValue.toString());
        } catch (ShippingException e) {
            throw e;
        } catch (RestClientException e) {
            log.warn("GHTK API call failed: {}", e.getMessage());
            throw new ShippingException(503, "SHIPPING_UNAVAILABLE", "Dịch vụ tính phí vận chuyển tạm thời không khả dụng. Vui lòng thử lại sau.");
        } catch (Exception e) {
            log.warn("Error processing GHTK response: {}", e.getMessage());
            throw new ShippingException(503, "SHIPPING_UNAVAILABLE", "Dịch vụ tính phí vận chuyển tạm thời không khả dụng. Vui lòng thử lại sau.");
        }
    }
}