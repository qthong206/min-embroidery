package com.minembroidery.shop.address;

import com.google.firebase.FirebaseApp;
import com.minembroidery.shop.dto.AddressRequest;
import com.minembroidery.shop.entity.Address;
import com.minembroidery.shop.entity.User;
import com.minembroidery.shop.repository.AddressRepository;
import com.minembroidery.shop.repository.UserRepository;
import com.minembroidery.shop.security.MvpJwtService;
import com.minembroidery.shop.service.GhtkService;
import com.minembroidery.shop.service.VerificationEmailSender;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.MockMvcPrint;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.ObjectMapper;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:address-tests;MODE=MySQL;DB_CLOSE_DELAY=-1",
        "spring.jpa.show-sql=false"
})
@ActiveProfiles("auth-mvp")
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
class AddressIntegrationTests {

    @MockitoBean FirebaseApp firebaseApp;
    @MockitoBean VerificationEmailSender mail;
    @MockitoBean GhtkService ghtkService;

    @Autowired MockMvc mvc;
    @Autowired UserRepository userRepository;
    @Autowired AddressRepository addressRepository;
    @Autowired MvpJwtService jwt;
    @Autowired ObjectMapper json;

    private User userA;
    private User userB;
    private String tokenA;
    private String tokenB;

    @BeforeEach
    void setUp() {
        addressRepository.deleteAll();
        userRepository.deleteAll();

        userA = createUser("User A", "usera@example.test");
        userB = createUser("User B", "userb@example.test");
        tokenA = jwt.issue(userA);
        tokenB = jwt.issue(userB);
    }

    private User createUser(String name, String email) {
        User u = new User();
        u.setFullName(name);
        u.setEmail(email);
        u.setPasswordHash("hashed-pw");
        u.setRole(User.Role.USER);
        u.setAuthProvider(User.AuthProvider.LOCAL);
        u.setStatus(User.UserStatus.ACTIVE);
        u.setEmailVerifiedAt(LocalDateTime.now());
        u.setFirebaseUid(UUID.randomUUID().toString());
        u.setTokenVersion(0L);
        return userRepository.saveAndFlush(u);
    }

    private AddressRequest buildRequest(String name, String phone, String province, String district, String ward) {
        AddressRequest req = new AddressRequest();
        req.setCustomerName(name);
        req.setPhone(phone);
        req.setProvince(province);
        req.setDistrict(district);
        req.setWard(ward);
        req.setDetailAddress("123 Phố Cổ");
        req.setIsDefault(false);
        return req;
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "   ", "1", "12345", "12345678", "abc", "0901abc567", "++84901234567"})
    void createAddress_invalidPhone_returns400ValidationError(String invalidPhone) throws Exception {
        AddressRequest req = buildRequest("Nguyễn Văn A", invalidPhone, "Hà Nội", null, "Phường Dịch Vọng");

        mvc.perform(post("/api/addresses")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(req)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"))
                .andExpect(jsonPath("$.message").value("Dữ liệu không hợp lệ."))
                .andExpect(jsonPath("$.fieldErrors.phone").isString())
                .andExpect(jsonPath("$.fieldErrors.phone").isNotEmpty());
    }

    @ParameterizedTest
    @ValueSource(strings = {"0901234567", "+84 901 234 567", "0901-234-567", "024.3822.1234", "+84901234567"})
    void createAddress_validPhone_succeeds(String validPhone) throws Exception {
        AddressRequest req = buildRequest("Nguyễn Văn A", validPhone, "Hà Nội", null, "Phường Dịch Vọng");

        mvc.perform(post("/api/addresses")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.customerName").value("Nguyễn Văn A"))
                .andExpect(jsonPath("$.phone").value(validPhone))
                .andExpect(jsonPath("$.province").value("Hà Nội"))
                .andExpect(jsonPath("$.ward").value("Phường Dịch Vọng"))
                .andExpect(jsonPath("$.isDefault").value(true)); // First address auto-default
    }

    @Test
    void updateAddress_validPhoneAndLegacyDistrict_succeeds() throws Exception {
        AddressRequest createReq = buildRequest("Người Nhận", "0901234567", "Hà Nội", null, "Dịch Vọng");
        Address saved = addressRepository.saveAndFlush(toEntity(userA, createReq));

        AddressRequest updateReq = buildRequest("Người Nhận Sửa", "0912-345-678", "Hà Nội", "Quận Cầu Giấy", "Dịch Vọng Hậu");
        mvc.perform(put("/api/addresses/" + saved.getId())
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(updateReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.customerName").value("Người Nhận Sửa"))
                .andExpect(jsonPath("$.phone").value("0912-345-678"))
                .andExpect(jsonPath("$.district").value("Quận Cầu Giấy"));
    }

    @Test
    void ownership_userBCannotUpdateOrDeleteUserAAddress() throws Exception {
        AddressRequest createReq = buildRequest("Người Nhận", "0901234567", "Hà Nội", null, "Dịch Vọng");
        Address saved = addressRepository.saveAndFlush(toEntity(userA, createReq));

        AddressRequest updateReq = buildRequest("Hack", "0999999999", "Hà Nội", null, "Dịch Vọng");

        mvc.perform(put("/api/addresses/" + saved.getId())
                        .header("Authorization", "Bearer " + tokenB)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(updateReq)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_REQUEST"));

        mvc.perform(delete("/api/addresses/" + saved.getId())
                        .header("Authorization", "Bearer " + tokenB))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_REQUEST"));

        assertThat(addressRepository.findById(saved.getId())).isPresent();
    }

    @Test
    void setDefault_updatesDefaultFlagCleanly() throws Exception {
        Address addr1 = addressRepository.saveAndFlush(toEntity(userA, buildRequest("A1", "0901234567", "Hà Nội", null, "W1")));
        addr1.setIsDefault(true);
        addressRepository.saveAndFlush(addr1);

        Address addr2 = addressRepository.saveAndFlush(toEntity(userA, buildRequest("A2", "0909876543", "Hà Nội", null, "W2")));
        addr2.setIsDefault(false);
        addressRepository.saveAndFlush(addr2);

        mvc.perform(put("/api/addresses/" + addr2.getId() + "/set-default")
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.isDefault").value(true));

        List<Address> addresses = addressRepository.findByUserId(userA.getId());
        Address reloaded1 = addresses.stream().filter(a -> a.getId().equals(addr1.getId())).findFirst().orElseThrow();
        Address reloaded2 = addresses.stream().filter(a -> a.getId().equals(addr2.getId())).findFirst().orElseThrow();

        assertThat(reloaded1.getIsDefault()).isFalse();
        assertThat(reloaded2.getIsDefault()).isTrue();
    }

    private Address toEntity(User user, AddressRequest req) {
        Address a = new Address();
        a.setUser(user);
        a.setCustomerName(req.getCustomerName());
        a.setPhone(req.getPhone());
        a.setProvince(req.getProvince());
        a.setDistrict(req.getDistrict());
        a.setWard(req.getWard());
        a.setDetailAddress(req.getDetailAddress());
        a.setIsDefault(Boolean.TRUE.equals(req.getIsDefault()));
        return a;
    }
}
