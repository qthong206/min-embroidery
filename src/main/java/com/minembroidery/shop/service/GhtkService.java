package com.minembroidery.shop.service;

import com.minembroidery.shop.dto.GhtkShipmentRequest;
import com.minembroidery.shop.dto.GhtkShipmentResult;
import com.minembroidery.shop.dto.GhtkTrackingResult;
import com.minembroidery.shop.entity.Order;
import com.minembroidery.shop.exception.ShippingException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.util.UriComponentsBuilder;

import java.net.URI;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

@Service
public class GhtkService {

    private static final Logger log = LoggerFactory.getLogger(GhtkService.class);
    private static final String FEE_URL = "https://services.giaohangtietkiem.vn/services/shipment/fee";
    private static final String CREATE_URL = "https://services.giaohangtietkiem.vn/services/shipment/order";
    private static final String TRACKING_URL = "https://services.giaohangtietkiem.vn/services/shipment/v2";

    private final RestTemplate restTemplate;

    @Value("${ghtk.api-token}") private String apiToken;
    @Value("${ghtk.pick-province}") private String pickProvince;
    @Value("${ghtk.pick-district}") private String pickDistrict;
    @Value("${ghtk.pick-ward:}") private String pickWard;
    @Value("${ghtk.pick-name:}") private String pickName;
    @Value("${ghtk.pick-address:}") private String pickAddress;
    @Value("${ghtk.pick-tel:}") private String pickTel;
    @Value("${ghtk.client-source:}") private String clientSource;

    public GhtkService(RestTemplate restTemplate) {
        this.restTemplate = restTemplate;
    }

    public double calculateFee(String province, String district, String ward, int weightGrams, boolean isExpress) {
        if (blank(province) || blank(ward)) {
            throw new ShippingException(400, "INVALID_ADDRESS", "Địa chỉ giao hàng thiếu thông tin tỉnh/thành hoặc phường/xã.");
        }

        UriComponentsBuilder builder = UriComponentsBuilder.fromUriString(FEE_URL)
                .queryParam("pick_province", pickProvince)
                .queryParam("pick_district", pickDistrict);
        if (!blank(pickWard)) builder.queryParam("pick_ward", pickWard.trim());
        builder.queryParam("province", province.trim());
        if (!blank(district)) builder.queryParam("district", district.trim());
        builder.queryParam("ward", ward.trim())
                .queryParam("weight", weightGrams)
                .queryParam("transport", "road")
                .queryParam("deliver_option", isExpress ? "xteam" : "none");

        try {
            ResponseEntity<Map> response = restTemplate.exchange(
                    builder.build().encode().toUri(), HttpMethod.GET,
                    new HttpEntity<>(providerHeaders(false)), Map.class);
            Map<String, Object> body = response.getBody();
            Map<String, Object> fee = child(body, "fee");
            if (body == null || !Boolean.TRUE.equals(body.get("success")) || fee == null || fee.get("fee") == null) {
                log.warn("GHTK fee response was unsuccessful or incomplete");
                throw unavailable();
            }
            return Double.parseDouble(fee.get("fee").toString());
        } catch (ShippingException e) {
            throw e;
        } catch (RestClientException | NumberFormatException e) {
            log.warn("GHTK fee request failed ({})", e.getClass().getSimpleName());
            throw unavailable();
        }
    }

    public GhtkShipmentResult createShipment(GhtkShipmentRequest request) {
        validatePickupConfiguration();
        if (request == null || request.products() == null || request.products().isEmpty() || request.order() == null) {
            throw new ShippingException(400, "SHIPMENT_DATA_INCOMPLETE", "Đơn hàng thiếu dữ liệu bắt buộc để tạo vận đơn.");
        }

        List<Map<String, Object>> products = new ArrayList<>();
        for (GhtkShipmentRequest.Product product : request.products()) {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("name", product.name());
            item.put("weight", product.weight());
            item.put("quantity", product.quantity());
            item.put("price", product.price());
            products.add(item);
        }

        GhtkShipmentRequest.ShipmentOrder source = request.order();
        Map<String, Object> order = new LinkedHashMap<>();
        order.put("id", source.id());
        order.put("pick_name", pickName.trim());
        order.put("pick_address", pickAddress.trim());
        order.put("pick_province", pickProvince.trim());
        if (!blank(pickDistrict)) order.put("pick_district", pickDistrict.trim());
        order.put("pick_ward", pickWard.trim());
        order.put("pick_tel", pickTel.trim());
        order.put("name", source.recipientName());
        order.put("tel", source.recipientPhone());
        order.put("address", source.address());
        order.put("province", source.province());
        if (!blank(source.district())) order.put("district", source.district().trim());
        order.put("ward", source.ward());
        order.put("hamlet", "Khác");
        order.put("is_freeship", 1);
        order.put("pick_money", source.codAmount());
        order.put("value", source.declaredValue());
        order.put("transport", "road");
        order.put("pick_option", "cod");
        order.put("weight_option", "kilogram");

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("products", products);
        payload.put("order", order);

        try {
            ResponseEntity<Map> response = restTemplate.exchange(
                    URI.create(CREATE_URL), HttpMethod.POST,
                    new HttpEntity<>(payload, providerHeaders(true)), Map.class);
            Map<String, Object> body = response.getBody();
            Map<String, Object> result = child(body, "order");
            String label = string(result, "label");
            String statusCode = string(result, "status_id");
            Map<String, Object> providerError = child(body, "error");
            if (body != null && !Boolean.TRUE.equals(body.get("success"))
                    && "ORDER_ID_EXIST".equals(string(providerError, "code"))) {
                String existingLabel = string(providerError, "ghtk_label");
                String existingStatus = string(providerError, "status");
                if (!blank(existingLabel)) {
                    return new GhtkShipmentResult(existingLabel, existingStatus,
                            "Vận đơn GHTK đã tồn tại và được đồng bộ lại.", normalizeStatus(existingStatus));
                }
            }
            if (body == null || !Boolean.TRUE.equals(body.get("success")) || result == null || blank(label)) {
                log.warn("GHTK create-shipment response was unsuccessful or incomplete");
                throw unavailable();
            }
            return new GhtkShipmentResult(label, statusCode, "Đã tạo vận đơn GHTK.", normalizeStatus(statusCode));
        } catch (ShippingException e) {
            throw e;
        } catch (RestClientException e) {
            log.warn("GHTK create-shipment request failed ({})", e.getClass().getSimpleName());
            throw unavailable();
        }
    }

    public GhtkTrackingResult trackShipment(String trackingCode) {
        if (blank(trackingCode)) {
            throw new ShippingException(400, "SHIPMENT_NOT_FOUND", "Đơn hàng chưa có vận đơn để tra cứu.");
        }
        URI uri = UriComponentsBuilder.fromUriString(TRACKING_URL)
                .pathSegment(trackingCode.trim()).build().encode().toUri();
        try {
            ResponseEntity<Map> response = restTemplate.exchange(
                    uri, HttpMethod.GET, new HttpEntity<>(providerHeaders(false)), Map.class);
            Map<String, Object> body = response.getBody();
            Map<String, Object> result = child(body, "order");
            String label = string(result, "label_id");
            String statusCode = string(result, "status");
            String statusText = string(result, "status_text");
            if (body == null || !Boolean.TRUE.equals(body.get("success")) || result == null || blank(statusCode)) {
                log.warn("GHTK tracking response was unsuccessful or incomplete");
                throw unavailable();
            }
            return new GhtkTrackingResult(blank(label) ? trackingCode.trim() : label,
                    statusCode, blank(statusText) ? "GHTK chưa cung cấp mô tả trạng thái." : statusText,
                    normalizeStatus(statusCode));
        } catch (ShippingException e) {
            throw e;
        } catch (RestClientException e) {
            log.warn("GHTK tracking request failed ({})", e.getClass().getSimpleName());
            throw unavailable();
        }
    }

    /** Conservative mapping from GHTK's documented order status table. */
    public static Order.ShippingStatus normalizeStatus(String providerStatus) {
        if (providerStatus == null) return Order.ShippingStatus.UNKNOWN;
        String code = providerStatus.trim();
        if (code.equals("-1")) return Order.ShippingStatus.CANCELLED;
        if (Set.of("1", "2").contains(code)) return Order.ShippingStatus.CREATED;
        if (Set.of("8", "12").contains(code)) return Order.ShippingStatus.PICKING;
        if (Set.of("3", "4", "10").contains(code)) return Order.ShippingStatus.IN_TRANSIT;
        if (Set.of("5", "6").contains(code)) return Order.ShippingStatus.DELIVERED;
        if (Set.of("7", "9", "11", "13", "20", "21").contains(code)) return Order.ShippingStatus.FAILED;
        return Order.ShippingStatus.UNKNOWN;
    }

    private HttpHeaders providerHeaders(boolean json) {
        HttpHeaders headers = new HttpHeaders();
        headers.set("Token", apiToken);
        headers.set("User-Agent", "Mozilla/5.0 (compatible; MinEmbroideryBot/1.0)");
        if (!blank(clientSource)) headers.set("X-Client-Source", clientSource.trim());
        if (json) headers.setContentType(MediaType.APPLICATION_JSON);
        return headers;
    }

    private void validatePickupConfiguration() {
        if (blank(apiToken) || blank(pickName) || blank(pickAddress) || blank(pickProvince)
                || blank(pickWard) || blank(pickTel)) {
            throw new ShippingException(503, "SHIPPING_CONFIGURATION_ERROR",
                    "Cấu hình điểm lấy hàng GHTK chưa đầy đủ.");
        }
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> child(Map<String, Object> source, String key) {
        if (source == null || !(source.get(key) instanceof Map<?, ?> value)) return null;
        return (Map<String, Object>) value;
    }

    private static String string(Map<String, Object> source, String key) {
        if (source == null || source.get(key) == null) return null;
        return source.get(key).toString();
    }

    private static boolean blank(String value) {
        return value == null || value.isBlank();
    }

    private static ShippingException unavailable() {
        return new ShippingException(503, "SHIPPING_UNAVAILABLE",
                "Dịch vụ vận chuyển tạm thời không khả dụng. Vui lòng thử lại sau.");
    }
}
