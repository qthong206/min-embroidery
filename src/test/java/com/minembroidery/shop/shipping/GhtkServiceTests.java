package com.minembroidery.shop.shipping;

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
}
