package com.minembroidery.shop.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.util.UriComponentsBuilder;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;

@Service
public class VietQrService {

    @Value("${vietqr.bank-id}")
    private String bankId;

    @Value("${vietqr.account-no}")
    private String accountNo;

    @Value("${vietqr.account-name}")
    private String accountName;

    /**
     * Sinh URL ảnh mã QR VietQR để hiển thị cho khách thanh toán.
     * orderId dùng làm nội dung chuyển khoản để đối soát đơn hàng.
     */
    public String generateQrUrl(Long orderId, double amount) {
        String addInfo = "MINEMB DH" + orderId;

        return UriComponentsBuilder
                .fromUriString("https://img.vietqr.io/image/" + bankId + "-" + accountNo + "-compact2.png")
                .queryParam("amount", (long) amount)
                .queryParam("addInfo", URLEncoder.encode(addInfo, StandardCharsets.UTF_8))
                .queryParam("accountName", URLEncoder.encode(accountName, StandardCharsets.UTF_8))
                .toUriString();
    }
}