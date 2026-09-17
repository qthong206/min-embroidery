package com.minembroidery.shop;

import com.google.firebase.FirebaseApp;
import com.minembroidery.shop.repository.UserRepository;
import com.minembroidery.shop.repository.OtpTokenRepository;
import com.minembroidery.shop.repository.AuthUserRepository;
import com.minembroidery.shop.entity.User;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.ApplicationContext;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest
class MinembroideryBackendApplicationTests {
    @MockitoBean FirebaseApp firebaseApp;
    @Autowired ApplicationContext context;
    @Autowired UserRepository users;
    @Test void legacyContextAndExistingUserRepositoryStillWork() {
        User user = new User();
        user.setFullName("Legacy admin"); user.setEmail("legacy@example.test");
        user.setFirebaseUid("legacy-uid"); user.setAuthProvider(User.AuthProvider.GOOGLE);
        user.setRole(User.Role.ADMIN);
        User saved = users.saveAndFlush(user);
        assertThat(users.findByFirebaseUid("legacy-uid")).get().extracting(User::getId).isEqualTo(saved.getId());
        assertThat(context.getBeansOfType(OtpTokenRepository.class)).isEmpty();
        assertThat(context.getBeansOfType(AuthUserRepository.class)).isEmpty();
        users.delete(saved);
    }
}
