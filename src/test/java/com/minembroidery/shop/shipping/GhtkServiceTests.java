package com.minembroidery.shop.shipping;

import com.minembroidery.shop.dto.GhtkShipmentRequest;
import com.minembroidery.shop.entity.Order;
import com.minembroidery.shop.exception.ShippingException;
import com.minembroidery.shop.service.GhtkService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestTemplate;

import java.net.URI;
import java.util.Map;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class GhtkServiceTests {

    private RestTemplate restTemplate;
    private GhtkService ghtkService;

    @BeforeEach
    void setUp() {
        restTemplate = mock(RestTemplate.class);
        ghtkService = new GhtkService(restTemplate);
        ReflectionTestUtils.setField(ghtkService, "apiToken", "test-token");
        ReflectionTestUtils.setField(ghtkService, "pickProvince", "Hà Nội");
        ReflectionTestUtils.setField(ghtkService, "pickDistrict", "Quận Hai Bà Trưng");
        ReflectionTestUtils.setField(ghtkService, "pickWard", "Phường Bách Khoa");
        ReflectionTestUtils.setField(ghtkService, "pickName", "Min Embroidery");
        ReflectionTestUtils.setField(ghtkService, "pickAddress", "Số 1 Đại Cồ Việt");
        ReflectionTestUtils.setField(ghtkService, "pickTel", "0900000000");
        ReflectionTestUtils.setField(ghtkService, "clientSource", "");
    }

    @Test
    void calculateFee_withProvinceAndWard_noDistrict_succeedsAndOmitsDistrict() {
        Map<String, Object> body = Map.of(
                "success", true,
                "fee", Map.of("fee", 30000.0)
        );
        ArgumentCaptor<URI> uriCaptor = ArgumentCaptor.forClass(URI.class);
        when(restTemplate.exchange(uriCaptor.capture(), eq(HttpMethod.GET), any(HttpEntity.class), eq(Map.class)))
                .thenReturn(new ResponseEntity<>(body, HttpStatus.OK));

        double fee = ghtkService.calculateFee("Đà Nẵng", null, "Phường Hải Châu I", 500, false);
        assertThat(fee).isEqualTo(30000.0);

        URI uri = uriCaptor.getValue();
        assertThat(uri.getQuery()).contains("province=Đà Nẵng");
        assertThat(uri.getQuery()).contains("ward=Phường Hải Châu I");
        assertThat(uri.getQuery()).doesNotContain("&district=");
    }

    @Test
    void calculateFee_withProvinceDistrictAndWard_succeedsAndIncludesAll() {
        Map<String, Object> body = Map.of(
                "success", true,
                "fee", Map.of("fee", 35000.0)
        );
        ArgumentCaptor<URI> uriCaptor = ArgumentCaptor.forClass(URI.class);
        when(restTemplate.exchange(uriCaptor.capture(), eq(HttpMethod.GET), any(HttpEntity.class), eq(Map.class)))
                .thenReturn(new ResponseEntity<>(body, HttpStatus.OK));

        double fee = ghtkService.calculateFee("Hà Nội", "Quận Cầu Giấy", "Phường Dịch Vọng", 700, true);
        assertThat(fee).isEqualTo(35000.0);

        URI uri = uriCaptor.getValue();
        assertThat(uri.getQuery()).contains("province=Hà Nội");
        assertThat(uri.getQuery()).contains("district=Quận Cầu Giấy");
        assertThat(uri.getQuery()).contains("ward=Phường Dịch Vọng");
        assertThat(uri.getQuery()).contains("deliver_option=xteam");
        assertThat(uri.getQuery()).contains("weight=700");
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {"   "})
    void calculateFee_missingOrBlankProvince_throws400InvalidAddress(String province) {
        assertThatThrownBy(() -> ghtkService.calculateFee(province, "Quận 1", "Phường Bến Nghé", 500, false))
                .isInstanceOf(ShippingException.class)
                .satisfies(ex -> {
                    ShippingException se = (ShippingException) ex;
                    assertThat(se.getStatus()).isEqualTo(400);
                    assertThat(se.getCode()).isEqualTo("INVALID_ADDRESS");
                });

        verifyNoInteractions(restTemplate);
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {"   "})
    void calculateFee_missingOrBlankWard_throws400InvalidAddress(String ward) {
        assertThatThrownBy(() -> ghtkService.calculateFee("Hà Nội", "Quận 1", ward, 500, false))
                .isInstanceOf(ShippingException.class)
                .satisfies(ex -> {
                    ShippingException se = (ShippingException) ex;
                    assertThat(se.getStatus()).isEqualTo(400);
                    assertThat(se.getCode()).isEqualTo("INVALID_ADDRESS");
                });

        verifyNoInteractions(restTemplate);
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {"   "})
    void calculateFee_missingOrBlankDistrictAlone_doesNotFail(String district) {
        Map<String, Object> body = Map.of(
                "success", true,
                "fee", Map.of("fee", 25000.0)
        );
        when(restTemplate.exchange(any(URI.class), eq(HttpMethod.GET), any(HttpEntity.class), eq(Map.class)))
                .thenReturn(new ResponseEntity<>(body, HttpStatus.OK));

        double fee = ghtkService.calculateFee("Hà Nội", district, "Phường Hàng Bông", 500, false);
        assertThat(fee).isEqualTo(25000.0);
    }

    @Test
    void calculateFee_httpUnauthorized401_throws503ShippingUnavailable() {
        when(restTemplate.exchange(any(), eq(HttpMethod.GET), any(HttpEntity.class), eq(Map.class)))
                .thenThrow(new HttpClientErrorException(HttpStatus.UNAUTHORIZED, "Invalid Token"));

        assertThatThrownBy(() -> ghtkService.calculateFee("Hà Nội", "Quận Cầu Giấy", "Phường Dịch Vọng", 500, false))
                .isInstanceOf(ShippingException.class)
                .satisfies(ex -> {
                    ShippingException se = (ShippingException) ex;
                    assertThat(se.getStatus()).isEqualTo(503);
                    assertThat(se.getCode()).isEqualTo("SHIPPING_UNAVAILABLE");
                });
    }

    @Test
    void calculateFee_networkTimeout_throws503ShippingUnavailable() {
        when(restTemplate.exchange(any(), eq(HttpMethod.GET), any(HttpEntity.class), eq(Map.class)))
                .thenThrow(new ResourceAccessException("Connection timed out"));

        assertThatThrownBy(() -> ghtkService.calculateFee("Hà Nội", "Quận Cầu Giấy", "Phường Dịch Vọng", 500, false))
                .isInstanceOf(ShippingException.class)
                .satisfies(ex -> {
                    ShippingException se = (ShippingException) ex;
                    assertThat(se.getStatus()).isEqualTo(503);
                    assertThat(se.getCode()).isEqualTo("SHIPPING_UNAVAILABLE");
                });
    }

    @Test
    void calculateFee_unsuccessfulResponseBody_throws503ShippingUnavailable() {
        Map<String, Object> body = Map.of(
                "success", false,
                "message", "Địa chỉ không hỗ trợ giao hàng",
                "error_code", "GHTK_01"
        );
        when(restTemplate.exchange(any(), eq(HttpMethod.GET), any(HttpEntity.class), eq(Map.class)))
                .thenReturn(new ResponseEntity<>(body, HttpStatus.OK));

        assertThatThrownBy(() -> ghtkService.calculateFee("Hà Nội", "Quận Cầu Giấy", "Phường Dịch Vọng", 500, false))
                .isInstanceOf(ShippingException.class)
                .satisfies(ex -> {
                    ShippingException se = (ShippingException) ex;
                    assertThat(se.getStatus()).isEqualTo(503);
                    assertThat(se.getCode()).isEqualTo("SHIPPING_UNAVAILABLE");
                });
    }

    @Test
    void calculateFee_missingFeeData_throws503ShippingUnavailable() {
        Map<String, Object> body = Map.of("success", true);
        when(restTemplate.exchange(any(), eq(HttpMethod.GET), any(HttpEntity.class), eq(Map.class)))
                .thenReturn(new ResponseEntity<>(body, HttpStatus.OK));

        assertThatThrownBy(() -> ghtkService.calculateFee("Hà Nội", "Quận Cầu Giấy", "Phường Dịch Vọng", 500, false))
                .isInstanceOf(ShippingException.class)
                .satisfies(ex -> {
                    ShippingException se = (ShippingException) ex;
                    assertThat(se.getStatus()).isEqualTo(503);
                    assertThat(se.getCode()).isEqualTo("SHIPPING_UNAVAILABLE");
                });
    }

    @Test
    @SuppressWarnings("unchecked")
    void createShipment_postsAuthoritativePayloadAndParsesTrackingCode() {
        Map<String, Object> body = Map.of("success", true,
                "order", Map.of("label", "S123.TEST", "status_id", 2));
        ArgumentCaptor<HttpEntity> entityCaptor = ArgumentCaptor.forClass(HttpEntity.class);
        when(restTemplate.exchange(any(URI.class), eq(HttpMethod.POST), entityCaptor.capture(), eq(Map.class)))
                .thenReturn(new ResponseEntity<>(body, HttpStatus.OK));

        var request = new GhtkShipmentRequest(
                List.of(new GhtkShipmentRequest.Product("Áo thêu", 0.25, 2, 125000)),
                new GhtkShipmentRequest.ShipmentOrder("MIN-ORDER-42", "Nguyễn An", "0912345678",
                        "12 Nguyễn Trãi", "Hồ Chí Minh", "Quận 1", "Bến Nghé",
                        280000, 250000, false));

        var result = ghtkService.createShipment(request);

        assertThat(result.trackingCode()).isEqualTo("S123.TEST");
        assertThat(result.providerStatus()).isEqualTo("2");
        assertThat(result.normalizedStatus()).isEqualTo(Order.ShippingStatus.CREATED);
        HttpEntity<Map<String, Object>> entity = entityCaptor.getValue();
        Map<String, Object> payload = entity.getBody();
        Map<String, Object> order = (Map<String, Object>) payload.get("order");
        assertThat(order).containsEntry("id", "MIN-ORDER-42")
                .containsEntry("name", "Nguyễn An")
                .containsEntry("tel", "0912345678")
                .containsEntry("address", "12 Nguyễn Trãi")
                .containsEntry("province", "Hồ Chí Minh")
                .containsEntry("district", "Quận 1")
                .containsEntry("ward", "Bến Nghé")
                .containsEntry("pick_money", 280000L)
                .containsEntry("value", 250000L);
        assertThat(entity.getHeaders().getFirst("Token")).isEqualTo("test-token");
    }

    @Test
    void createShipment_providerFailureUsesStable503() {
        when(restTemplate.exchange(any(URI.class), eq(HttpMethod.POST), any(HttpEntity.class), eq(Map.class)))
                .thenThrow(new ResourceAccessException("timeout with sensitive provider detail"));
        var request = new GhtkShipmentRequest(
                List.of(new GhtkShipmentRequest.Product("Áo", 0.2, 1, 100000)),
                new GhtkShipmentRequest.ShipmentOrder("MIN-ORDER-1", "An", "0901", "1 A",
                        "Hà Nội", "Ba Đình", "Điện Biên", 100000, 100000, false));

        assertThatThrownBy(() -> ghtkService.createShipment(request))
                .isInstanceOf(ShippingException.class)
                .satisfies(ex -> {
                    ShippingException shipping = (ShippingException) ex;
                    assertThat(shipping.getStatus()).isEqualTo(503);
                    assertThat(shipping.getCode()).isEqualTo("SHIPPING_UNAVAILABLE");
                    assertThat(shipping.getMessage()).doesNotContain("sensitive");
                });
    }

    @Test
    void createShipment_recoversProviderOrderCreatedBeforeLostResponse() {
        Map<String, Object> body = Map.of(
                "success", false,
                "error", Map.of("code", "ORDER_ID_EXIST", "ghtk_label", "S123.EXISTING", "status", 2));
        when(restTemplate.exchange(any(URI.class), eq(HttpMethod.POST), any(HttpEntity.class), eq(Map.class)))
                .thenReturn(new ResponseEntity<>(body, HttpStatus.OK));
        var request = new GhtkShipmentRequest(
                List.of(new GhtkShipmentRequest.Product("Áo", 0.2, 1, 100000)),
                new GhtkShipmentRequest.ShipmentOrder("MIN-ORDER-1", "An", "0901", "1 A",
                        "Hà Nội", "Ba Đình", "Điện Biên", 100000, 100000, false));

        var result = ghtkService.createShipment(request);

        assertThat(result.trackingCode()).isEqualTo("S123.EXISTING");
        assertThat(result.normalizedStatus()).isEqualTo(Order.ShippingStatus.CREATED);
    }

    @Test
    void trackShipment_parsesDocumentedStatus() {
        Map<String, Object> body = Map.of("success", true,
                "order", Map.of("label_id", "S123.TEST", "status", 4, "status_text", "Đang giao hàng"));
        when(restTemplate.exchange(any(URI.class), eq(HttpMethod.GET), any(HttpEntity.class), eq(Map.class)))
                .thenReturn(new ResponseEntity<>(body, HttpStatus.OK));

        var result = ghtkService.trackShipment("S123.TEST");

        assertThat(result.trackingCode()).isEqualTo("S123.TEST");
        assertThat(result.normalizedStatus()).isEqualTo(Order.ShippingStatus.IN_TRANSIT);
        assertThat(result.description()).isEqualTo("Đang giao hàng");
    }

    @ParameterizedTest
    @CsvSource({
            "-1,CANCELLED", "1,CREATED", "2,CREATED", "8,PICKING", "12,PICKING",
            "3,IN_TRANSIT", "4,IN_TRANSIT", "10,IN_TRANSIT", "5,DELIVERED", "6,DELIVERED",
            "7,FAILED", "9,FAILED", "20,FAILED", "21,FAILED", "123,UNKNOWN", "999,UNKNOWN"
    })
    void normalizeStatus_isConservativeForDocumentedAndUnknownCodes(String code, Order.ShippingStatus expected) {
        assertThat(GhtkService.normalizeStatus(code)).isEqualTo(expected);
    }
}
