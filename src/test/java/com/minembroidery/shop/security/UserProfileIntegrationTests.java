package com.minembroidery.shop.security;

import com.google.firebase.FirebaseApp;
import com.minembroidery.shop.entity.User;
import com.minembroidery.shop.dto.UpdateProfileRequest;
import com.minembroidery.shop.repository.UserRepository;
import com.minembroidery.shop.service.LocalAuthService;
import com.minembroidery.shop.service.UserProfileService;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.system.*;
import org.springframework.boot.webmvc.test.autoconfigure.*;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.*;
import tools.jackson.databind.ObjectMapper;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties="spring.datasource.url=jdbc:h2:mem:profile-tests;MODE=MySQL;DB_CLOSE_DELAY=-1")
@ActiveProfiles("auth-mvp") @AutoConfigureMockMvc(print=MockMvcPrint.NONE)
@ExtendWith(OutputCaptureExtension.class)
class UserProfileIntegrationTests {
    @MockitoBean FirebaseApp firebase;
    @Autowired MockMvc mvc;
    @Autowired UserRepository users;
    @Autowired MvpJwtService jwt;
    @Autowired JwtUtil legacyJwt;
    @Autowired UserProfileService profiles;
    @Autowired LocalAuthService auth;
    @Autowired ObjectMapper json;
    private User user,admin;
    private String token;
    @BeforeEach void setup() {
        users.deleteAll();user=create(User.Role.USER,User.AuthProvider.LOCAL);admin=create(User.Role.ADMIN,User.AuthProvider.GOOGLE);
        token=jwt.issue(user);
    }
    private User create(User.Role role,User.AuthProvider provider) {
        User u=new User();u.setFullName("Original Name");u.setEmail(UUID.randomUUID()+"@example.test");
        u.setRole(role);u.setAuthProvider(provider);u.setStatus(User.UserStatus.ACTIVE);
        u.setFirebaseUid("PRIVATE_UID_"+UUID.randomUUID());u.setPasswordHash(provider==User.AuthProvider.LOCAL?"PRIVATE_HASH_SENTINEL":null);
        u.setPhone("0901234567");u.setAvatar("https://example.test/avatar.png");u.setEmailVerifiedAt(LocalDateTime.of(2030,1,1,0,0));
        return users.saveAndFlush(u);
    }
    private ResultActions getMe(String jwt) throws Exception {
        return mvc.perform(get("/api/users/me").header("Authorization","Bearer "+jwt));
    }
    private ResultActions patchBody(String body) throws Exception {
        return mvc.perform(patch("/api/users/me").header("Authorization","Bearer "+token)
                .contentType("application/json").content(body));
    }
    private User reload(){return users.findById(user.getId()).orElseThrow();}
    @Test void getLocalUserUsesExactSafeResponse(CapturedOutput output) throws Exception {
        String response=getMe(token).andExpect(status().isOk()).andExpect(jsonPath("$.id").value(user.getId()))
                .andExpect(jsonPath("$.role").value("USER")).andExpect(jsonPath("$.authProvider").value("LOCAL"))
                .andExpect(jsonPath("$.emailVerified").value(true)).andExpect(header().string("Cache-Control","no-store"))
                .andReturn().getResponse().getContentAsString();
        var tree=json.readTree(response);
        assertThat(tree.size()).isEqualTo(8);
        for(String name:List.of("id","fullName","email","phone","avatar","role","authProvider","emailVerified")) assertThat(tree.has(name)).isTrue();
        assertThat(response).doesNotContain("passwordHash","firebaseUid","tokenVersion","status","emailVerifiedAt",user.getPasswordHash(),user.getFirebaseUid());
        assertThat(output.getAll()).doesNotContain(token,user.getPasswordHash(),user.getFirebaseUid());
    }
    @Test void getGoogleUserAndAdminWorkIdentically() throws Exception {
        User google=create(User.Role.USER,User.AuthProvider.GOOGLE);
        for(User u:List.of(google,admin)) getMe(jwt.issue(u)).andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(u.getId())).andExpect(jsonPath("$.authProvider").value("GOOGLE"))
                .andExpect(jsonPath("$.role").value(u.getRole().name()));
    }
    @Test void emailVerifiedReflectsTimestampNotProviderOrActiveStatus() throws Exception {
        user.setEmailVerifiedAt(null);users.saveAndFlush(user);
        getMe(token).andExpect(status().isOk()).andExpect(jsonPath("$.emailVerified").value(false));
    }
    @Test void anonymousLegacyRevokedDisabledAndDeletedUsersAreRejected() throws Exception {
        mvc.perform(get("/api/users/me")).andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
        mvc.perform(patch("/api/users/me").contentType("application/json").content("{}"))
                .andExpect(status().isUnauthorized());
        getMe(legacyJwt.generateToken(user.getId(),"USER")).andExpect(status().isUnauthorized());
        user.setStatus(User.UserStatus.DISABLED);users.saveAndFlush(user);
        getMe(token).andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("ACCOUNT_DISABLED"));
        user.setStatus(User.UserStatus.ACTIVE);user.setTokenVersion(1L);users.saveAndFlush(user);
        getMe(token).andExpect(status().isUnauthorized());
        users.deleteById(user.getId());getMe(token).andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("TOKEN_INVALID"));
    }
    @Test void nameOnlyTrimsAndPreservesPhone() throws Exception {
        patchBody("{\"fullName\":\"  New Name  \"}").andExpect(status().isOk()).andExpect(jsonPath("$.fullName").value("New Name"));
        assertThat(reload().getPhone()).isEqualTo(user.getPhone());assertThat(reload().getFullName()).isEqualTo("New Name");
    }
    @Test void phoneOnlyTrimsAndPreservesName() throws Exception {
        patchBody("{\"phone\":\" +84901234567 \"}").andExpect(status().isOk()).andExpect(jsonPath("$.phone").value("+84901234567"));
        assertThat(reload().getFullName()).isEqualTo(user.getFullName());
    }
    @Test void bothFieldsUpdateAndNullPhoneClears() throws Exception {
        patchBody("{\"fullName\":\"Both\",\"phone\":\"0912345678\"}").andExpect(status().isOk());
        assertThat(reload().getFullName()).isEqualTo("Both");assertThat(reload().getPhone()).isEqualTo("0912345678");
        String response=patchBody("{\"phone\":null}").andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(json.readTree(response).get("phone").isNull()).isTrue();assertThat(reload().getPhone()).isNull();
        assertThat(reload().getFullName()).isEqualTo("Both");
    }
    @Test void nullBlankAndLongNamesFailWithoutPartialUpdate() throws Exception {
        for(String body:List.of("{\"fullName\":null}","{\"fullName\":\"   \"}",json.writeValueAsString(Map.of("fullName","x".repeat(256),"phone","0912345678"))))
            patchBody(body).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_ERROR"))
                    .andExpect(jsonPath("$.fieldErrors.fullName").exists());
        assertThat(reload().getFullName()).isEqualTo(user.getFullName());assertThat(reload().getPhone()).isEqualTo(user.getPhone());
    }
    @Test void maximumNameLengthIsAccepted() throws Exception {
        patchBody(json.writeValueAsString(Map.of("fullName","x".repeat(255)))).andExpect(status().isOk());
    }
    @Test void invalidPhonesAndNonStringTypesFail() throws Exception {
        for(String phone:List.of("","   ","abc","1234567","1".repeat(16),"+84 901234567","12-3456789","++12345678"))
            patchBody(json.writeValueAsString(Map.of("phone",phone))).andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.fieldErrors.phone").exists());
        for(String body:List.of("{\"phone\":12345678}","{\"fullName\":123}","{\"phone\":{}}","{\"fullName\":[]}"))
            patchBody(body).andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
    }
    @Test void emptyMalformedAndNullBodiesFail() throws Exception {
        for(String body:List.of("{}","","null","{bad")) patchBody(body).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
    }
    @Test void unknownAndEveryReadOnlyFieldAreRejected() throws Exception {
        for(String field:List.of("unknown","id","userId","email","role","status","provider","authProvider","firebaseUid","tokenVersion",
                "password","passwordHash","emailVerifiedAt","emailVerified","avatar"))
            patchBody(json.writeValueAsString(Map.of("fullName","Attempt",""+field,"OVERRIDE")))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        assertThat(reload().getFullName()).isEqualTo(user.getFullName());
    }
    @Test void queryBodyHeaderOrPathCannotSelectAnotherUser() throws Exception {
        mvc.perform(get("/api/users/me").param("userId",admin.getId().toString()).header("X-User-Id",admin.getId())
                .header("Authorization","Bearer "+token).contentType("application/json").content("{\"id\":"+admin.getId()+"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.id").value(user.getId()));
        mvc.perform(patch("/api/users/me").param("userId",admin.getId().toString()).header("X-User-Id",admin.getId())
                .header("Authorization","Bearer "+token).contentType("application/json").content("{\"fullName\":\"Own Name\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.id").value(user.getId()));
        mvc.perform(patch("/api/users/"+admin.getId()).header("Authorization","Bearer "+token)
                .contentType("application/json").content("{\"fullName\":\"Attack\"}"))
                .andExpect(status().isNotFound());
        assertThat(users.findById(admin.getId()).orElseThrow().getFullName()).isEqualTo(admin.getFullName());
    }
    @Test void adminCanOnlyEditItsOwnProfileThroughMe() throws Exception {
        mvc.perform(patch("/api/users/me").header("Authorization","Bearer "+jwt.issue(admin)).param("userId",user.getId().toString())
                .contentType("application/json").content("{\"fullName\":\"Admin Own Name\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.id").value(admin.getId()));
        assertThat(reload().getFullName()).isEqualTo(user.getFullName());
    }
    @Test void securityAndReadOnlyFieldsRemainUnchangedAndJwtStillWorks() throws Exception {
        patchBody("{\"fullName\":\"Updated\",\"phone\":null}").andExpect(status().isOk());User after=reload();
        assertThat(after.getId()).isEqualTo(user.getId());assertThat(after.getRole()).isEqualTo(user.getRole());
        assertThat(after.getAuthProvider()).isEqualTo(user.getAuthProvider());assertThat(after.getStatus()).isEqualTo(user.getStatus());
        assertThat(after.getFirebaseUid()).isEqualTo(user.getFirebaseUid());assertThat(after.getTokenVersion()).isEqualTo(user.getTokenVersion());
        assertThat(after.getPasswordHash()).isEqualTo(user.getPasswordHash());assertThat(after.getEmail()).isEqualTo(user.getEmail());
        assertThat(after.getAvatar()).isEqualTo(user.getAvatar());assertThat(after.getEmailVerifiedAt()).isEqualTo(user.getEmailVerifiedAt());
        getMe(token).andExpect(status().isOk());
    }
    @Test void concurrentIndependentPatchesPreserveBothFields() throws Exception {
        var pool=Executors.newFixedThreadPool(2);var start=new CountDownLatch(1);
        try {
            var a=pool.submit(()->{start.await();return patchBody("{\"fullName\":\"Concurrent\"}").andReturn().getResponse().getStatus();});
            var b=pool.submit(()->{start.await();return patchBody("{\"phone\":\"0912345678\"}").andReturn().getResponse().getStatus();});start.countDown();
            assertThat(a.get(10,TimeUnit.SECONDS)).isEqualTo(200);assertThat(b.get(10,TimeUnit.SECONDS)).isEqualTo(200);
        } finally {pool.shutdownNow();}
        assertThat(reload().getFullName()).isEqualTo("Concurrent");assertThat(reload().getPhone()).isEqualTo("0912345678");
    }
    @Test void profileUpdateCannotUndoConcurrentLogoutVersion() throws Exception {
        var pool=Executors.newFixedThreadPool(2);var start=new CountDownLatch(1);
        try {
            var a=pool.submit(()->{start.await();UpdateProfileRequest r=new UpdateProfileRequest();r.setFullName("Concurrent");profiles.update(user.getId(),r);return true;});
            var b=pool.submit(()->{start.await();auth.logout(user.getId());return true;});start.countDown();
            assertThat(a.get(10,TimeUnit.SECONDS)).isTrue();assertThat(b.get(10,TimeUnit.SECONDS)).isTrue();
        } finally {pool.shutdownNow();}
        assertThat(reload().getTokenVersion()).isEqualTo(1);assertThat(reload().getFullName()).isEqualTo("Concurrent");
        getMe(token).andExpect(status().isUnauthorized());
    }
}
