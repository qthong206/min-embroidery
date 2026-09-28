package com.minembroidery.shop.category;

import com.google.firebase.FirebaseApp;
import com.minembroidery.shop.dto.CategoryRequest;
import com.minembroidery.shop.entity.Category;
import com.minembroidery.shop.entity.Product;
import com.minembroidery.shop.entity.User;
import com.minembroidery.shop.repository.CategoryRepository;
import com.minembroidery.shop.repository.ProductRepository;
import com.minembroidery.shop.repository.SizeOptionRepository;
import com.minembroidery.shop.repository.UserRepository;
import com.minembroidery.shop.security.MvpJwtService;
import com.minembroidery.shop.service.GhtkService;
import com.minembroidery.shop.service.VerificationEmailSender;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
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
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:category-tests;MODE=MySQL;DB_CLOSE_DELAY=-1",
        "spring.jpa.show-sql=false"
})
@ActiveProfiles("auth-mvp")
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
class CategoryIntegrationTests {

    @MockitoBean FirebaseApp firebaseApp;
    @MockitoBean VerificationEmailSender mail;
    @MockitoBean GhtkService ghtkService;

    @Autowired MockMvc mvc;
    @Autowired UserRepository userRepository;
    @Autowired CategoryRepository categoryRepository;
    @Autowired ProductRepository productRepository;
    @Autowired SizeOptionRepository sizeOptionRepository;
    @Autowired MvpJwtService jwt;
    @Autowired ObjectMapper json;

    private User adminUser;
    private User regularUser;
    private String tokenAdmin;
    private String tokenUser;

    @BeforeEach
    void setUp() {
        productRepository.deleteAll();
        sizeOptionRepository.deleteAll();
        categoryRepository.deleteAll();
        userRepository.deleteAll();

        adminUser = createUser("Quản trị viên", "admin-" + UUID.randomUUID() + "@min.test", User.Role.ADMIN);
        regularUser = createUser("Khách hàng", "user-" + UUID.randomUUID() + "@min.test", User.Role.USER);

        tokenAdmin = jwt.issue(adminUser);
        tokenUser = jwt.issue(regularUser);
    }

    private User createUser(String name, String email, User.Role role) {
        User u = new User();
        u.setFullName(name);
        u.setEmail(email);
        u.setRole(role);
        u.setAuthProvider(User.AuthProvider.LOCAL);
        u.setStatus(User.UserStatus.ACTIVE);
        u.setEmailVerifiedAt(LocalDateTime.now());
        return userRepository.saveAndFlush(u);
    }

    @Test
    void test1_adminListAllowed() throws Exception {
        Category c = new Category();
        c.setName("Tranh thêu");
        categoryRepository.save(c);

        mvc.perform(get("/api/categories")
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].name").value("Tranh thêu"));
    }

    @Test
    void test2_anonymousListAllowed() throws Exception {
        Category c = new Category();
        c.setName("Khăn tay");
        categoryRepository.save(c);

        mvc.perform(get("/api/categories"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].name").value("Khăn tay"));
    }

    @Test
    void test3_userWriteForbidden() throws Exception {
        CategoryRequest req = new CategoryRequest();
        req.setName("Đồng hồ");
        req.setTrongLuongMacDinh(500);

        mvc.perform(post("/api/categories")
                        .header("Authorization", "Bearer " + tokenUser)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(req)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("ACCESS_DENIED"));
    }

    @Test
    void test4_anonymousWriteUnauthorized() throws Exception {
        CategoryRequest req = new CategoryRequest();
        req.setName("Đồng hồ");
        req.setTrongLuongMacDinh(500);

        mvc.perform(post("/api/categories")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(req)))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHENTICATED"));
    }

    @Test
    void test5_createValid() throws Exception {
        CategoryRequest req = new CategoryRequest();
        req.setName("  Đồng hồ thêu  ");
        req.setDescription("Đồng hồ khung tròn thủ công");
        req.setTrongLuongMacDinh(504);
        req.setIsNew(true);

        mvc.perform(post("/api/categories")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").isNumber())
                .andExpect(jsonPath("$.name").value("Đồng hồ thêu"))
                .andExpect(jsonPath("$.description").value("Đồng hồ khung tròn thủ công"))
                .andExpect(jsonPath("$.productType").doesNotExist())
                .andExpect(jsonPath("$.trongLuongMacDinh").value(504))
                .andExpect(jsonPath("$.isNew").value(true))
                .andExpect(jsonPath("$.parentId").doesNotExist())
                .andExpect(jsonPath("$.parentName").doesNotExist());

        assertThat(categoryRepository.findAll()).hasSize(1);
        assertThat(categoryRepository.findAll().get(0).getName()).isEqualTo("Đồng hồ thêu");
        Long id = categoryRepository.findAll().get(0).getId();
        mvc.perform(get("/api/categories/" + id))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.trongLuongMacDinh").value(504));
    }

    @Test
    void test6_blankNameRejected() throws Exception {
        CategoryRequest req = new CategoryRequest();
        req.setName("    ");
        req.setTrongLuongMacDinh(500);

        mvc.perform(post("/api/categories")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(req)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
    }

    @Test
    void test7_updateValid() throws Exception {
        Category c = new Category();
        c.setName("Tên cũ");
        c = categoryRepository.save(c);

        CategoryRequest req = new CategoryRequest();
        req.setName("Tên mới");
        req.setDescription("Mô tả mới");
        req.setTrongLuongMacDinh(300);

        mvc.perform(put("/api/categories/" + c.getId())
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Tên mới"))
                .andExpect(jsonPath("$.description").value("Mô tả mới"))
                .andExpect(jsonPath("$.trongLuongMacDinh").value(300));

        Category updated = categoryRepository.findById(c.getId()).orElseThrow();
        assertThat(updated.getName()).isEqualTo("Tên mới");
        assertThat(updated.getTrongLuongMacDinh()).isEqualTo(300);
    }

    @Test
    void test8_nonexistentUpdateStableError() throws Exception {
        CategoryRequest req = new CategoryRequest();
        req.setName("Tên danh mục");
        req.setTrongLuongMacDinh(500);

        mvc.perform(put("/api/categories/999999")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(req)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("CATEGORY_NOT_FOUND"));
    }

    @Test
    void defaultWeightAcceptsOneGramAndPersistsAfterReload() throws Exception {
        CategoryRequest req = new CategoryRequest();
        req.setName("Danh mục nhẹ");
        req.setTrongLuongMacDinh(1);

        String response = mvc.perform(post("/api/categories")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.trongLuongMacDinh").value(1))
                .andReturn().getResponse().getContentAsString();

        Long id = json.readTree(response).get("id").asLong();
        mvc.perform(get("/api/categories/" + id))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.trongLuongMacDinh").value(1));
    }

    @Test
    void defaultWeightRejectsZeroNegativeAndMissing() throws Exception {
        for (Integer invalid : new Integer[]{0, -1, null}) {
            CategoryRequest req = new CategoryRequest();
            req.setName("Khối lượng lỗi");
            req.setTrongLuongMacDinh(invalid);

            mvc.perform(post("/api/categories")
                            .header("Authorization", "Bearer " + tokenAdmin)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(json.writeValueAsString(req)))
                    .andExpect(status().isBadRequest())
                    .andExpect(jsonPath("$.code").value("VALIDATION_ERROR"));
        }
        assertThat(categoryRepository.findAll()).isEmpty();
    }

    @Test
    void test9_deleteUnusedCategorySuccess() throws Exception {
        Category c = new Category();
        c.setName("Danh mục tạm");
        c = categoryRepository.save(c);

        mvc.perform(delete("/api/categories/" + c.getId())
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isNoContent());

        assertThat(categoryRepository.existsById(c.getId())).isFalse();
    }

    @Test
    void test10_deleteCategoryInUseStableRejection() throws Exception {
        Category c = new Category();
        c.setName("Danh mục đang có sản phẩm");
        c = categoryRepository.save(c);

        Product p = new Product();
        p.setName("Áo thêu hoa");
        p.setCategory(c);
        p.setIsActive(true);
        productRepository.save(p);

        mvc.perform(delete("/api/categories/" + c.getId())
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("CATEGORY_IN_USE"))
                .andExpect(jsonPath("$.message").value("Không thể xóa danh mục đang có sản phẩm."));

        assertThat(categoryRepository.existsById(c.getId())).isTrue();
    }

    @Test
    void test11_deleteNonexistentStableError() throws Exception {
        mvc.perform(delete("/api/categories/999999")
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("CATEGORY_NOT_FOUND"));
    }

}
