package com.minembroidery.shop.service;

import com.google.firebase.auth.FirebaseAuth;
import com.google.firebase.auth.FirebaseToken;
import com.minembroidery.shop.entity.User;
import com.minembroidery.shop.repository.UserRepository;
import com.minembroidery.shop.security.JwtUtil;
import org.junit.jupiter.api.Test;
import java.util.Map;
import java.util.Optional;
import static org.mockito.Mockito.*;
import static org.assertj.core.api.Assertions.assertThat;

class FirebaseCompatibilityTests {
    @Test void existingGoogleAdminKeepsIdRoleAndUid() throws Exception {
        UserRepository users = mock(UserRepository.class);JwtUtil jwt = mock(JwtUtil.class);
        FirebaseAuth firebase = mock(FirebaseAuth.class);FirebaseToken decoded = mock(FirebaseToken.class);
        User user = new User();user.setId(77L);user.setRole(User.Role.ADMIN);user.setFirebaseUid("existing-uid");
        user.setFullName("Admin");user.setEmail("admin@example.test");user.setAuthProvider(User.AuthProvider.GOOGLE);
        when(decoded.getUid()).thenReturn("existing-uid");when(decoded.getClaims()).thenReturn(Map.of());
        when(firebase.verifyIdToken("firebase-test")).thenReturn(decoded);
        when(users.findByFirebaseUid("existing-uid")).thenReturn(Optional.of(user));
        when(jwt.generateToken(77L,"ADMIN")).thenReturn("app-test");
        try (var singleton = mockStatic(FirebaseAuth.class)) {
            singleton.when(FirebaseAuth::getInstance).thenReturn(firebase);
            var response = new FirebaseAuthService(users,jwt).loginWithFirebase("firebase-test");
            assertThat(response.getUserId()).isEqualTo(77L);assertThat(response.getRole()).isEqualTo("ADMIN");
            assertThat(response.getToken()).isEqualTo("app-test");
            assertThat(user.getFirebaseUid()).isEqualTo("existing-uid");
            verify(users,never()).save(any());
        }
    }
}
