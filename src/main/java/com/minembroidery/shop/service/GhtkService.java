package com.minembroidery.shop.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.util.UriComponentsBuilder;

import java.net.URI;
import java.util.Map;

@Service
public class GhtkService {

    private final RestTemplate restTemplate;

    @Value("${ghtk.api-token}")
    private String apiToken;

    @Value("${ghtk.pick-province}")
    private String pickProvince;

    @Value("${ghtk.pick-district}")
    private String pickDistrict;

    private static final String FEE_URL = "https://services.giaohangtietkiem.vn/services/shipment/fee";

    public GhtkService(RestTemplate restTemplate) {
        this.restTemplate = restTemplate;
    }

    public double calculateFee(String province, String district, int weightGrams, boolean isExpress) {
        // Dùng fromUriString để tương thích tốt với Spring Boot 3.x
        URI uri = UriComponentsBuilder.fromUriString(FEE_URL)
                .queryParam("pick_province", pickProvince)
                .queryParam("pick_district", pickDistrict)
                .queryParam("province", province)
                .queryParam("district", district != null ? district : "")
                .queryParam("weight", weightGrams)
                .queryParam("transport", "road")
                .queryParam("deliver_option", isExpress ? "xteam" : "none")
                .build()
                .encode()
                .toUri();

        System.out.println("🔍 GHTK request URL: " + uri);

        HttpHeaders headers = new HttpHeaders();
        headers.set("Token", apiToken);
        headers.set("User-Agent", "Mozilla/5.0 (compatible; MinEmbroideryBot/1.0)");
        HttpEntity<Void> entity = new HttpEntity<>(headers);

        ResponseEntity<Map> response;
        try {
            response = restTemplate.exchange(uri, HttpMethod.GET, entity, Map.class);
        } catch (org.springframework.web.client.HttpClientErrorException e) {
            System.out.println("❌ GHTK trả về lỗi HTTP: " + e.getStatusCode());
            System.out.println("❌ GHTK response body: " + e.getResponseBodyAsString());
            throw new IllegalStateException("Lỗi khi gọi API GHTK: " + e.getResponseBodyAsString(), e);
        }

        Map<String, Object> body = response.getBody();
        System.out.println("🔍 GHTK response body: " + body);

        if (body == null) {
            throw new IllegalStateException("GHTK không trả về dữ liệu");
        }

        if (!Boolean.TRUE.equals(body.get("success"))) {
            String message = String.valueOf(body.get("message"));
            String errorCode = String.valueOf(body.get("error_code"));
            System.out.println("❌ GHTK từ chối - message: " + message + " | error_code: " + errorCode);
            throw new IllegalStateException("GHTK từ chối tính phí: " + message + " (code: " + errorCode + ")");
        }

        Map<String, Object> feeData = (Map<String, Object>) body.get("fee");
        Object feeValue = feeData.get("fee");
        return Double.parseDouble(feeValue.toString());
    }
}