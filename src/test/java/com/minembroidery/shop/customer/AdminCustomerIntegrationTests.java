package com.minembroidery.shop.customer;

import com.google.firebase.FirebaseApp;
import com.minembroidery.shop.dto.AdminCustomerStatusRequest;
import com.minembroidery.shop.dto.LoginRequest;
import com.minembroidery.shop.entity.Address;
import com.minembroidery.shop.entity.Order;
import com.minembroidery.shop.entity.User;
import com.minembroidery.shop.repository.AddressRepository;
import com.minembroidery.shop.repository.OrderRepository;
import com.minembroidery.shop.repository.UserRepository;
import com.minembroidery.shop.security.JwtUtil;
import com.minembroidery.shop.service.LocalAuthService;
import com.minembroidery.shop.security.MvpJwtService;
import com.minembroidery.shop.service.CartService;
import com.minembroidery.shop.service.GhtkService;
import com.minembroidery.shop.service.VerificationEmailSender;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.MockMvcPrint;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.ObjectMapper;

import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:customer-admin-tests;MODE=MySQL;DB_CLOSE_DELAY=-1",
        "spring.jpa.show-sql=false"
})
@ActiveProfiles("auth-mvp")
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
class AdminCustomerIntegrationTests {

    @MockitoBean FirebaseApp firebaseApp;
    @MockitoBean VerificationEmailSender mail;
    @MockitoBean GhtkService ghtkService;
    @MockitoBean CartService cartService;

    @Autowired MockMvc mvc;
    @Autowired UserRepository userRepository;
    @Autowired OrderRepository orderRepository;
    @Autowired AddressRepository addressRepository;
    @Autowired PasswordEncoder passwords;
    @Autowired MvpJwtService jwt;
    @Autowired LocalAuthService localAuthService;
    @Autowired com.minembroidery.shop.service.AdminCustomerService adminCustomerService;
    @Autowired ObjectMapper json;

    private User adminUser;
    private User regularUser;
    private String tokenAdmin;
    private String tokenUser;

    private static final String DEFAULT_PASSWORD = "Password123!";

    @BeforeEach
    void setUp() {
        orderRepository.deleteAll();
        addressRepository.deleteAll();
        userRepository.deleteAll();

        adminUser = createFullUser("Admin Master", "admin-" + UUID.randomUUID() + "@min.test",
                "0900000001", User.Role.ADMIN, User.UserStatus.ACTIVE, true);
        regularUser = createFullUser("Nguyễn Văn An", "an-" + UUID.randomUUID() + "@min.test",
                "0911223344", User.Role.USER, User.UserStatus.ACTIVE, true);

        tokenAdmin = jwt.issue(adminUser);
        tokenUser = jwt.issue(regularUser);
    }

    private User createFullUser(String name, String email, String phone,
                               User.Role role, User.UserStatus status, boolean verified) {
        User u = new User();
        u.setFullName(name);
        u.setEmail(email);
        u.setPhone(phone);
        u.setRole(role);
        u.setAuthProvider(User.AuthProvider.LOCAL);
        u.setStatus(status);
        u.setPasswordHash(passwords.encode(DEFAULT_PASSWORD));
        u.setTokenVersion(0L);
        if (verified) {
            u.setEmailVerifiedAt(LocalDateTime.now(ZoneOffset.UTC));
        }
        u.setCreatedAt(LocalDateTime.now(ZoneOffset.UTC));
        u.setUpdatedAt(LocalDateTime.now(ZoneOffset.UTC));
        return userRepository.saveAndFlush(u);
    }

    // ==========================================
    // 1. ACCESS CONTROL
    // ==========================================

    @Test
    void adminList_success200() throws Exception {
        mvc.perform(get("/api/admin/customers")
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", notNullValue()))
                .andExpect(jsonPath("$.totalElements", is(1)));
    }

    @Test
    void userList_forbidden403() throws Exception {
        mvc.perform(get("/api/admin/customers")
                        .header("Authorization", "Bearer " + tokenUser))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code", is("ACCESS_DENIED")));
    }

    @Test
    void anonymousList_unauthorized401() throws Exception {
        mvc.perform(get("/api/admin/customers"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code", is("UNAUTHENTICATED")));
    }

    // ==========================================
    // 2. ROLE BOUNDARY
    // ==========================================

    @Test
    void list_onlyContainsRoleUser() throws Exception {
        mvc.perform(get("/api/admin/customers")
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(1)))
                .andExpect(jsonPath("$.content[0].id", is(regularUser.getId().intValue())))
                .andExpect(jsonPath("$.content[0].fullName", is("Nguyễn Văn An")));
    }

    @Test
    void getCustomer_adminId_notFound404() throws Exception {
        mvc.perform(get("/api/admin/customers/" + adminUser.getId())
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code", is("CUSTOMER_NOT_FOUND")));
    }

    @Test
    void putStatus_otherAdminId_notFound404() throws Exception {
        User otherAdmin = createFullUser("Admin Phụ", "admin2-" + UUID.randomUUID() + "@min.test",
                "0900000002", User.Role.ADMIN, User.UserStatus.ACTIVE, true);

        AdminCustomerStatusRequest req = new AdminCustomerStatusRequest("DISABLED");
        mvc.perform(put("/api/admin/customers/" + otherAdmin.getId() + "/status")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(req)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code", is("CUSTOMER_NOT_FOUND")));
    }

    @Test
    void putStatus_ownAdminId_notFound404() throws Exception {
        // Acting admin calling PUT /api/admin/customers/{ownAdminId}/status with DISABLED
        // Must return 404 CUSTOMER_NOT_FOUND, not reveal it is an admin or hit CANNOT_DISABLE_SELF
        AdminCustomerStatusRequest req = new AdminCustomerStatusRequest("DISABLED");
        mvc.perform(put("/api/admin/customers/" + adminUser.getId() + "/status")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(req)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code", is("CUSTOMER_NOT_FOUND")));
    }

    // ==========================================
    // 3. PAGINATION & SORTING
    // ==========================================

    @Test
    void pagination_metadataCorrect() throws Exception {
        mvc.perform(get("/api/admin/customers?page=0&size=10")
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page", is(0)))
                .andExpect(jsonPath("$.size", is(10)))
                .andExpect(jsonPath("$.totalElements", is(1)))
                .andExpect(jsonPath("$.totalPages", is(1)))
                .andExpect(jsonPath("$.first", is(true)))
                .andExpect(jsonPath("$.last", is(true)));
    }

    @Test
    void pagination_pageNegative_rejected400() throws Exception {
        mvc.perform(get("/api/admin/customers?page=-1&size=20")
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code", is("INVALID_REQUEST")));
    }

    @Test
    void pagination_sizeLessThanOne_rejected400() throws Exception {
        mvc.perform(get("/api/admin/customers?page=0&size=0")
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code", is("INVALID_REQUEST")));
    }

    @Test
    void pagination_sizeGreaterThan100_clamped() throws Exception {
        mvc.perform(get("/api/admin/customers?page=0&size=200")
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.size", is(100)));
    }

    // ==========================================
    // 4. SEARCH & FILTER
    // ==========================================

    @Test
    void search_qName_filtersCorrectly() throws Exception {
        createFullUser("Trần Thị Bích", "bich@min.test", "0922334455", User.Role.USER, User.UserStatus.ACTIVE, true);

        mvc.perform(get("/api/admin/customers?q=bích")
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements", is(1)))
                .andExpect(jsonPath("$.content[0].fullName", is("Trần Thị Bích")));
    }

    @Test
    void search_qEmail_filtersCorrectly() throws Exception {
        createFullUser("Lê Hoàng C", "hoangc@min.test", "0933445566", User.Role.USER, User.UserStatus.ACTIVE, true);

        mvc.perform(get("/api/admin/customers?q=hoangc@min")
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements", is(1)))
                .andExpect(jsonPath("$.content[0].email", is("hoangc@min.test")));
    }

    @Test
    void search_qPhone_filtersCorrectly() throws Exception {
        createFullUser("Phạm D", "phamd@min.test", "0988776655", User.Role.USER, User.UserStatus.ACTIVE, true);

        mvc.perform(get("/api/admin/customers?q=887766")
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements", is(1)))
                .andExpect(jsonPath("$.content[0].phone", is("0988776655")));
    }

    @Test
    void search_blankQ_ignored() throws Exception {
        mvc.perform(get("/api/admin/customers?q=   ")
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements", is(1)));
    }

    @Test
    void filter_status_works() throws Exception {
        createFullUser("Khách Đã Khóa", "locked@min.test", "0955667788", User.Role.USER, User.UserStatus.DISABLED, true);

        mvc.perform(get("/api/admin/customers?status=DISABLED")
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements", is(1)))
                .andExpect(jsonPath("$.content[0].status", is("DISABLED")));

        mvc.perform(get("/api/admin/customers?status=ACTIVE")
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements", is(1)))
                .andExpect(jsonPath("$.content[0].status", is("ACTIVE")));
    }

    @Test
    void filter_invalidStatus_rejected400() throws Exception {
        mvc.perform(get("/api/admin/customers?status=INVALID_STATUS")
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code", is("INVALID_CUSTOMER_STATUS")));
    }

    // ==========================================
    // 5. DETAIL & PRIVACY
    // ==========================================

    @Test
    void detail_validCustomer_returns200() throws Exception {
        mvc.perform(get("/api/admin/customers/" + regularUser.getId())
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.customer.id", is(regularUser.getId().intValue())))
                .andExpect(jsonPath("$.customer.fullName", is("Nguyễn Văn An")))
                .andExpect(jsonPath("$.customer.email", is(regularUser.getEmail())))
                .andExpect(jsonPath("$.addressCount", is(0)));
    }

    @Test
    void detail_nonexistent_returns404() throws Exception {
        mvc.perform(get("/api/admin/customers/999999")
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code", is("CUSTOMER_NOT_FOUND")));
    }

    @Test
    void privacy_sensitiveFieldsAbsentInListAndDetail() throws Exception {
        String listJson = mvc.perform(get("/api/admin/customers")
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        assertThat(listJson).doesNotContain("passwordHash");
        assertThat(listJson).doesNotContain("password");
        assertThat(listJson).doesNotContain("tokenVersion");
        assertThat(listJson).doesNotContain("firebaseUid");

        String detailJson = mvc.perform(get("/api/admin/customers/" + regularUser.getId())
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        assertThat(detailJson).doesNotContain("passwordHash");
        assertThat(detailJson).doesNotContain("password");
        assertThat(detailJson).doesNotContain("tokenVersion");
        assertThat(detailJson).doesNotContain("firebaseUid");
    }

    @Test
    void detail_addressCount_isAccurate() throws Exception {
        Address a1 = new Address();
        a1.setUser(regularUser);
        a1.setCustomerName("An");
        a1.setPhone("0911223344");
        a1.setProvince("Hà Nội");
        a1.setDistrict("Ba Đình");
        a1.setWard("Điện Biên");
        a1.setDetailAddress("Số 1");
        addressRepository.saveAndFlush(a1);

        Address a2 = new Address();
        a2.setUser(regularUser);
        a2.setCustomerName("An văn phòng");
        a2.setPhone("0911223344");
        a2.setProvince("Hà Nội");
        a2.setDistrict("Cầu Giấy");
        a2.setWard("Dịch Vọng");
        a2.setDetailAddress("Số 2");
        addressRepository.saveAndFlush(a2);

        mvc.perform(get("/api/admin/customers/" + regularUser.getId())
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.addressCount", is(2)));
    }

    @Test
    void spend_completedSpent_onlyComputesCompleted() throws Exception {
        // COMPLETED order: 150,000
        Order o1 = new Order();
        o1.setUser(regularUser);
        o1.setCustomerName("An");
        o1.setStatus("COMPLETED");
        o1.setTotalAmount(150000.0);
        orderRepository.saveAndFlush(o1);

        // PENDING order: 200,000 (must be excluded from completedSpent)
        Order o2 = new Order();
        o2.setUser(regularUser);
        o2.setCustomerName("An");
        o2.setStatus("PENDING");
        o2.setTotalAmount(200000.0);
        orderRepository.saveAndFlush(o2);

        // CANCELLED order: 300,000 (must be excluded from completedSpent)
        Order o3 = new Order();
        o3.setUser(regularUser);
        o3.setCustomerName("An");
        o3.setStatus("CANCELLED");
        o3.setTotalAmount(300000.0);
        orderRepository.saveAndFlush(o3);

        mvc.perform(get("/api/admin/customers/" + regularUser.getId())
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.customer.orderCount", is(3)))
                .andExpect(jsonPath("$.customer.completedOrderCount", is(1)))
                .andExpect(jsonPath("$.customer.completedSpent", is(150000.0)));

        // Also check in list
        mvc.perform(get("/api/admin/customers")
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].orderCount", is(3)))
                .andExpect(jsonPath("$.content[0].completedOrderCount", is(1)))
                .andExpect(jsonPath("$.content[0].completedSpent", is(150000.0)));
    }

    // ==========================================
    // 6. STATUS TRANSITION & TOKEN REVOCATION
    // ==========================================

    @Test
    void updateStatus_activeToDisabled_success_andIncrementsTokenVersion() throws Exception {
        Long initialVersion = regularUser.getTokenVersion();

        AdminCustomerStatusRequest req = new AdminCustomerStatusRequest("DISABLED");
        mvc.perform(put("/api/admin/customers/" + regularUser.getId() + "/status")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id", is(regularUser.getId().intValue())))
                .andExpect(jsonPath("$.status", is("DISABLED")));

        User updated = userRepository.findById(regularUser.getId()).orElseThrow();
        assertThat(updated.getStatus()).isEqualTo(User.UserStatus.DISABLED);
        assertThat(updated.getTokenVersion()).isEqualTo(initialVersion + 1);
    }

    @Test
    void updateStatus_disabled_oldJwtRejected() throws Exception {
        String originalToken = tokenUser;

        AdminCustomerStatusRequest req = new AdminCustomerStatusRequest("DISABLED");
        mvc.perform(put("/api/admin/customers/" + regularUser.getId() + "/status")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(req)))
                .andExpect(status().isOk());

        // Old JWT is revoked immediately because tokenVersion was incremented upon disable (401 TOKEN_INVALID)
        mvc.perform(get("/api/users/me")
                        .header("Authorization", "Bearer " + originalToken))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code", is("TOKEN_INVALID")));

        // Disabled account cannot authenticate via login (403 ACCOUNT_DISABLED)
        LoginRequest loginReq = new LoginRequest();
        loginReq.setEmail(regularUser.getEmail());
        loginReq.setPassword(DEFAULT_PASSWORD);
        org.assertj.core.api.Assertions.assertThatThrownBy(() -> localAuthService.login(loginReq, "127.0.0.1"))
                .isInstanceOf(com.minembroidery.shop.exception.AuthFlowException.class)
                .hasMessageContaining("Tài khoản đã bị vô hiệu hóa");
    }

    @Test
    void updateStatus_disabledToActive_reEnabled_oldJwtStillInvalid_newLoginWorks() throws Exception {
        String originalToken = tokenUser;

        // 1. Disable user
        mvc.perform(put("/api/admin/customers/" + regularUser.getId() + "/status")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(new AdminCustomerStatusRequest("DISABLED"))))
                .andExpect(status().isOk());

        // 2. Re-enable user
        mvc.perform(put("/api/admin/customers/" + regularUser.getId() + "/status")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(new AdminCustomerStatusRequest("ACTIVE"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status", is("ACTIVE")));

        // 3. Old JWT must STILL be rejected because tokenVersion was incremented upon disable!
        mvc.perform(get("/api/users/me")
                        .header("Authorization", "Bearer " + originalToken))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code", is("TOKEN_INVALID")));

        // 4. New login after re-enable must issue a fresh JWT and succeed!
        LoginRequest loginReq = new LoginRequest();
        loginReq.setEmail(regularUser.getEmail());
        loginReq.setPassword(DEFAULT_PASSWORD);
        var loginResponse = localAuthService.login(loginReq, "127.0.0.1");
        String newToken = loginResponse.getAccessToken();

        mvc.perform(get("/api/users/me")
                        .header("Authorization", "Bearer " + newToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email", is(regularUser.getEmail())));
    }

    @Test
    void updateStatus_pendingVerification_rejected400() throws Exception {
        User pendingUser = createFullUser("Chờ Xác Minh", "pending@min.test", "0966778899",
                User.Role.USER, User.UserStatus.PENDING_VERIFICATION, false);

        AdminCustomerStatusRequest req = new AdminCustomerStatusRequest("ACTIVE");
        mvc.perform(put("/api/admin/customers/" + pendingUser.getId() + "/status")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(req)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code", is("CUSTOMER_STATUS_NOT_MANAGEABLE")));
    }

    @Test
    void updateStatus_invalidTargetStatus_rejected400() throws Exception {
        AdminCustomerStatusRequest req = new AdminCustomerStatusRequest("PENDING_VERIFICATION");
        mvc.perform(put("/api/admin/customers/" + regularUser.getId() + "/status")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(req)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code", is("INVALID_CUSTOMER_STATUS")));
    }

    @Test
    void updateStatus_sameStatus_rejected400() throws Exception {
        AdminCustomerStatusRequest req = new AdminCustomerStatusRequest("ACTIVE");
        mvc.perform(put("/api/admin/customers/" + regularUser.getId() + "/status")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(req)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code", is("INVALID_CUSTOMER_STATUS_TRANSITION")));
    }

    @Test
    void updateStatus_unverifiedCannotActivate() throws Exception {
        User disabledUnverified = createFullUser("Khóa Chưa Verify", "unverified@min.test", "0977889900",
                User.Role.USER, User.UserStatus.DISABLED, false);

        AdminCustomerStatusRequest req = new AdminCustomerStatusRequest("ACTIVE");
        mvc.perform(put("/api/admin/customers/" + disabledUnverified.getId() + "/status")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(req)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code", is("CUSTOMER_STATUS_NOT_MANAGEABLE")));
    }

    @Test
    void updateStatus_selfDisable_rejected400() {
        org.assertj.core.api.Assertions.assertThatThrownBy(() ->
                adminCustomerService.updateCustomerStatus(regularUser.getId(), "DISABLED", regularUser.getId()))
                .isInstanceOf(com.minembroidery.shop.exception.CustomerException.class)
                .satisfies(ex -> {
                    com.minembroidery.shop.exception.CustomerException ce = (com.minembroidery.shop.exception.CustomerException) ex;
                    assertThat(ce.getStatus()).isEqualTo(400);
                    assertThat(ce.getCode()).isEqualTo("CANNOT_DISABLE_SELF");
                });
    }
}
