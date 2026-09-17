package com.minembroidery.shop.controller;
import com.minembroidery.shop.dto.*;
import com.minembroidery.shop.service.RegistrationService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.context.annotation.Profile;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
@RestController @Profile("auth-mvp") @RequestMapping("/api/auth")
public class RegistrationController {
    private final RegistrationService registrations;
    public RegistrationController(RegistrationService registrations){this.registrations=registrations;}
    @PostMapping("/register")
    public ResponseEntity<MessageResponse> register(@Valid @RequestBody RegisterRequest request,HttpServletRequest http) {
        registrations.register(request,http.getRemoteAddr());
        return ResponseEntity.status(201).body(new MessageResponse("Tài khoản đã được tạo. Vui lòng kiểm tra email để xác minh."));
    }
    @PostMapping("/verify-email")
    public MessageResponse verify(@Valid @RequestBody VerifyEmailRequest request,HttpServletRequest http) {
        registrations.verify(request.getEmail(),request.getOtp(),http.getRemoteAddr());
        return new MessageResponse("Email đã được xác minh thành công.");
    }
    @PostMapping("/resend-verification")
    public ResponseEntity<MessageResponse> resend(@Valid @RequestBody EmailRequest request,HttpServletRequest http) {
        registrations.resend(request.getEmail(),http.getRemoteAddr());
        return ResponseEntity.accepted().body(new MessageResponse("Nếu tài khoản phù hợp tồn tại, mã xác minh sẽ được gửi."));
    }
}
