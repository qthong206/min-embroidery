package com.minembroidery.shop.expense;

import com.google.firebase.FirebaseApp;
import com.minembroidery.shop.dto.ExpenseRequest;
import com.minembroidery.shop.entity.Expense;
import com.minembroidery.shop.entity.User;
import com.minembroidery.shop.repository.ExpenseRepository;
import com.minembroidery.shop.repository.UserRepository;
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

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:expense-admin-tests;MODE=MySQL;DB_CLOSE_DELAY=-1",
        "spring.jpa.show-sql=false"
})
@ActiveProfiles("auth-mvp")
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
class AdminExpenseIntegrationTests {

    @MockitoBean FirebaseApp firebaseApp;
    @MockitoBean VerificationEmailSender mail;
    @MockitoBean GhtkService ghtkService;
    @MockitoBean CartService cartService;

    @Autowired MockMvc mvc;
    @Autowired UserRepository userRepository;
    @Autowired ExpenseRepository expenseRepository;
    @Autowired PasswordEncoder passwords;
    @Autowired MvpJwtService jwt;
    @Autowired ObjectMapper json;

    private User adminUser;
    private User regularUser;
    private String tokenAdmin;
    private String tokenUser;

    private static final String DEFAULT_PASSWORD = "Password123!";

    @BeforeEach
    void setUp() {
        expenseRepository.deleteAll();
        userRepository.deleteAll();

        adminUser = createFullUser("Admin Master", "admin-" + UUID.randomUUID() + "@min.test",
                "0900000001", User.Role.ADMIN, User.UserStatus.ACTIVE);
        regularUser = createFullUser("Nguyễn Văn An", "an-" + UUID.randomUUID() + "@min.test",
                "0911223344", User.Role.USER, User.UserStatus.ACTIVE);

        tokenAdmin = jwt.issue(adminUser);
        tokenUser = jwt.issue(regularUser);
    }

    private User createFullUser(String name, String email, String phone,
                               User.Role role, User.UserStatus status) {
        User u = new User();
        u.setFullName(name);
        u.setEmail(email);
        u.setPhone(phone);
        u.setRole(role);
        u.setAuthProvider(User.AuthProvider.LOCAL);
        u.setStatus(status);
        u.setPasswordHash(passwords.encode(DEFAULT_PASSWORD));
        u.setTokenVersion(0L);
        u.setEmailVerifiedAt(LocalDateTime.now(ZoneOffset.UTC));
        u.setCreatedAt(LocalDateTime.now(ZoneOffset.UTC));
        u.setUpdatedAt(LocalDateTime.now(ZoneOffset.UTC));
        return userRepository.saveAndFlush(u);
    }

    private Expense createExpense(String name, Double amount, LocalDate date, String note) {
        Expense e = new Expense();
        e.setName(name);
        e.setAmount(amount);
        e.setDate(date);
        e.setNote(note);
        return expenseRepository.saveAndFlush(e);
    }

    // ==================================================
    // 1. ACCESS CONTROL
    // ==================================================

    @Test
    void listExpenses_asAdmin_returns200() throws Exception {
        createExpense("Chỉ thêu cotton", 150000.0, LocalDate.of(2026, 3, 1), "Mua 10 tép");

        mvc.perform(get("/api/admin/expenses")
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(1)))
                .andExpect(jsonPath("$.totalElements", is(1)))
                .andExpect(jsonPath("$.filteredTotalAmount", is(150000.0)));
    }

    @Test
    void listExpenses_asRegularUser_returns403() throws Exception {
        mvc.perform(get("/api/admin/expenses")
                        .header("Authorization", "Bearer " + tokenUser))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code", is("ACCESS_DENIED")));
    }

    @Test
    void listExpenses_unauthenticated_returns401() throws Exception {
        mvc.perform(get("/api/admin/expenses"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code", is("UNAUTHENTICATED")));
    }

    // ==================================================
    // 2. PAGINATION & SORTING
    // ==================================================

    @Test
    void listExpenses_paginationAndSorting() throws Exception {
        createExpense("Expense A", 100.0, LocalDate.of(2026, 1, 10), null);
        createExpense("Expense B", 200.0, LocalDate.of(2026, 3, 15), null);
        createExpense("Expense C", 300.0, LocalDate.of(2026, 3, 15), null); // same date, higher id

        mvc.perform(get("/api/admin/expenses?page=0&size=2")
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(2)))
                .andExpect(jsonPath("$.totalElements", is(3)))
                .andExpect(jsonPath("$.totalPages", is(2)))
                .andExpect(jsonPath("$.first", is(true)))
                .andExpect(jsonPath("$.last", is(false)))
                // Sorted date DESC, id DESC: Expense C first, then B, then A
                .andExpect(jsonPath("$.content[0].name", is("Expense C")))
                .andExpect(jsonPath("$.content[1].name", is("Expense B")))
                .andExpect(jsonPath("$.filteredTotalAmount", is(600.0)));
    }

    @Test
    void listExpenses_invalidPageOrSize_returns400() throws Exception {
        mvc.perform(get("/api/admin/expenses?page=-1")
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code", is("INVALID_REQUEST")));

        mvc.perform(get("/api/admin/expenses?size=0")
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code", is("INVALID_REQUEST")));
    }

    // ==================================================
    // 3. SEARCH & DATE FILTERING
    // ==================================================

    @Test
    void listExpenses_searchByNameAndNote() throws Exception {
        createExpense("Vải lanh trắng", 250000.0, LocalDate.of(2026, 2, 1), "Nhập từ Hà Nội");
        createExpense("Kim may số 9", 50000.0, LocalDate.of(2026, 2, 5), "Hộp 100 cây");
        createExpense("Kéo cắt chỉ", 80000.0, LocalDate.of(2026, 2, 10), "Đồ Nhật Bản vải mềm");

        // Search by name "lanh"
        mvc.perform(get("/api/admin/expenses?q=lanh")
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(1)))
                .andExpect(jsonPath("$.content[0].name", is("Vải lanh trắng")))
                .andExpect(jsonPath("$.filteredTotalAmount", is(250000.0)));

        // Search by note "Nhật Bản"
        mvc.perform(get("/api/admin/expenses?q=nhật")
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(1)))
                .andExpect(jsonPath("$.content[0].name", is("Kéo cắt chỉ")))
                .andExpect(jsonPath("$.filteredTotalAmount", is(80000.0)));
    }

    @Test
    void listExpenses_filterByDateRange() throws Exception {
        createExpense("Item 1", 100000.0, LocalDate.of(2026, 1, 1), null);
        createExpense("Item 2", 200000.0, LocalDate.of(2026, 2, 15), null);
        createExpense("Item 3", 300000.0, LocalDate.of(2026, 3, 30), null);

        mvc.perform(get("/api/admin/expenses?from=2026-02-01&to=2026-02-28")
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(1)))
                .andExpect(jsonPath("$.content[0].name", is("Item 2")))
                .andExpect(jsonPath("$.filteredTotalAmount", is(200000.0)));
    }

    @Test
    void listExpenses_fromAfterTo_returns400() throws Exception {
        mvc.perform(get("/api/admin/expenses?from=2026-03-31&to=2026-03-01")
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code", is("INVALID_EXPENSE_DATA")));
    }

    @Test
    void listExpenses_noMatch_returnsZeroTotal() throws Exception {
        createExpense("Item 1", 100000.0, LocalDate.of(2026, 1, 1), null);

        mvc.perform(get("/api/admin/expenses?q=nonexistent")
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content", hasSize(0)))
                .andExpect(jsonPath("$.totalElements", is(0)))
                .andExpect(jsonPath("$.filteredTotalAmount", is(0.0)));
    }

    // ==================================================
    // 4. CRUD OPERATIONS
    // ==================================================

    @Test
    void createExpense_valid_returns200AndPersists() throws Exception {
        ExpenseRequest request = new ExpenseRequest(
                "Khung thêu tròn 20cm",
                120000.0,
                LocalDate.of(2026, 3, 10),
                "5 chiếc bằng tre"
        );

        mvc.perform(post("/api/admin/expenses")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id", notNullValue()))
                .andExpect(jsonPath("$.name", is("Khung thêu tròn 20cm")))
                .andExpect(jsonPath("$.amount", is(120000.0)))
                .andExpect(jsonPath("$.date", is("2026-03-10")))
                .andExpect(jsonPath("$.note", is("5 chiếc bằng tre")));

        assertThat(expenseRepository.count()).isEqualTo(1);
    }

    @Test
    void createExpense_invalidData_returns400() throws Exception {
        // Blank name
        ExpenseRequest reqBlankName = new ExpenseRequest("", 10000.0, LocalDate.now(), null);
        mvc.perform(post("/api/admin/expenses")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(reqBlankName)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code", is("INVALID_EXPENSE_DATA")));

        // Zero or negative amount
        ExpenseRequest reqZeroAmount = new ExpenseRequest("Test", 0.0, LocalDate.now(), null);
        mvc.perform(post("/api/admin/expenses")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(reqZeroAmount)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code", is("INVALID_EXPENSE_DATA")));

        // Null date
        ExpenseRequest reqNullDate = new ExpenseRequest("Test", 50000.0, null, null);
        mvc.perform(post("/api/admin/expenses")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(reqNullDate)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code", is("INVALID_EXPENSE_DATA")));
    }

    @Test
    void getExpenseById_successAndNotFound() throws Exception {
        Expense e = createExpense("Vải thêu", 75000.0, LocalDate.of(2026, 3, 5), "Ghi chú");

        mvc.perform(get("/api/admin/expenses/" + e.getId())
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id", is(e.getId().intValue())))
                .andExpect(jsonPath("$.name", is("Vải thêu")))
                .andExpect(jsonPath("$.amount", is(75000.0)));

        mvc.perform(get("/api/admin/expenses/999999")
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code", is("EXPENSE_NOT_FOUND")));
    }

    @Test
    void updateExpense_validAndNotFound() throws Exception {
        Expense e = createExpense("Bút vẽ vải", 35000.0, LocalDate.of(2026, 3, 1), "Màu xanh");

        ExpenseRequest updateReq = new ExpenseRequest(
                "Bút vẽ vải bay màu",
                45000.0,
                LocalDate.of(2026, 3, 2),
                "Màu xanh ngọc"
        );

        mvc.perform(put("/api/admin/expenses/" + e.getId())
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(updateReq)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name", is("Bút vẽ vải bay màu")))
                .andExpect(jsonPath("$.amount", is(45000.0)))
                .andExpect(jsonPath("$.date", is("2026-03-02")))
                .andExpect(jsonPath("$.note", is("Màu xanh ngọc")));

        // Non-existent ID update
        mvc.perform(put("/api/admin/expenses/999999")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(updateReq)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code", is("EXPENSE_NOT_FOUND")));
    }

    @Test
    void deleteExpense_successAndNotFound() throws Exception {
        Expense e = createExpense("Hộp lưu trữ", 120000.0, LocalDate.of(2026, 3, 1), null);

        mvc.perform(delete("/api/admin/expenses/" + e.getId())
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isNoContent());

        assertThat(expenseRepository.findById(e.getId())).isEmpty();

        // Non-existent ID delete
        mvc.perform(delete("/api/admin/expenses/999999")
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code", is("EXPENSE_NOT_FOUND")));
    }
}
