package com.minembroidery.shop.controller;

import com.minembroidery.shop.dto.EmailRequest;
import com.minembroidery.shop.dto.MessageResponse;
import com.minembroidery.shop.dto.ResetPasswordRequest;
import com.minembroidery.shop.service.PasswordResetService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.context.annotation.Profile;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController @Profile("auth-mvp") @RequestMapping("/api/auth")
public class PasswordResetController {
    private final PasswordResetService resets;
    public PasswordResetController(PasswordResetService resets) { this.resets = resets; }
    @PostMapping("/forgot-password")
    public ResponseEntity<MessageResponse> forgot(@Valid @RequestBody EmailRequest request, HttpServletRequest http) {
        resets.forgot(request.getEmail(), http.getRemoteAddr());
        return ResponseEntity.accepted().header("Cache-Control", "no-store").body(new MessageResponse(
                "Nếu tài khoản phù hợp tồn tại, mã đặt lại mật khẩu sẽ được gửi."));
    }
    @PostMapping("/reset-password")
    public ResponseEntity<MessageResponse> reset(@Valid @RequestBody ResetPasswordRequest request, HttpServletRequest http) {
        resets.reset(request, http.getRemoteAddr());
        return ResponseEntity.ok().header("Cache-Control", "no-store").body(new MessageResponse("Mật khẩu đã được đặt lại thành công."));
    }
}
