package com.minembroidery.shop.service;

import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseToken;
import com.minembroidery.shop.dto.AuthResponse;
import com.minembroidery.shop.entity.User;
import com.minembroidery.shop.repository.UserRepository;
import com.minembroidery.shop.security.JwtUtil;
import org.springframework.stereotype.Service;
import org.springframework.context.annotation.Profile;

@Service
@Profile("!auth-mvp")
public class FirebaseAuthService {

    private final UserRepository userRepository;
    private final JwtUtil jwtUtil;

    public FirebaseAuthService(UserRepository userRepository, JwtUtil jwtUtil) {
        this.userRepository = userRepository;
        this.jwtUtil = jwtUtil;
    }

    public AuthResponse loginWithFirebase(String idToken) throws Exception {
        if (idToken == null || idToken.isBlank()) {
            throw new IllegalArgumentException("Firebase ID token must not be null or empty");
        }
        FirebaseToken decoded = FirebaseAuth.getInstance().verifyIdToken(idToken);

        String firebaseUid = decoded.getUid();
        String phone = (String) decoded.getClaims().get("phone_number");
        String email = decoded.getEmail();
        String name = decoded.getName();

        User user = userRepository.findByFirebaseUid(firebaseUid)
                .orElseGet(() -> createNewUser(firebaseUid, phone, email, name));

        String token = jwtUtil.generateToken(user.getId(), user.getRole().name());
        return new AuthResponse(token, user.getId(), user.getFullName(), user.getEmail(), user.getRole().name());
    }

    private User createNewUser(String firebaseUid, String phone, String email, String name) {
        User user = new User();
        user.setFirebaseUid(firebaseUid);
        user.setPhone(phone);
        user.setEmail(email);
        user.setFullName(name != null ? name : "Người dùng mới");
        user.setRole(User.Role.USER);
        user.setAuthProvider(phone != null ? User.AuthProvider.PHONE : User.AuthProvider.GOOGLE);
        return userRepository.save(user);
    }
}