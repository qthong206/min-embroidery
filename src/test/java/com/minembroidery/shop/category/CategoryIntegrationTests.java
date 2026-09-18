package com.minembroidery.shop.category;

import com.google.firebase.FirebaseApp;
import com.minembroidery.shop.dto.CategoryRequest;
import com.minembroidery.shop.entity.Category;
import com.minembroidery.shop.entity.Product;
import com.minembroidery.shop.entity.User;
import com.minembroidery.shop.repository.CategoryRepository;
import com.minembroidery.shop.repository.ProductRepository;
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
    @Autowired MvpJwtService jwt;
    @Autowired ObjectMapper json;

    private User adminUser;
    private User regularUser;
    private String tokenAdmin;
    private String tokenUser;

    @BeforeEach
    void setUp() {
        productRepository.deleteAll();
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
        req.setProductType("DONG_HO");
        req.setTrongLuongMacDinh(600);
        req.setIsNew(true);

        mvc.perform(post("/api/categories")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").isNumber())
                .andExpect(jsonPath("$.name").value("Đồng hồ thêu"))
                .andExpect(jsonPath("$.description").value("Đồng hồ khung tròn thủ công"))
                .andExpect(jsonPath("$.productType").value("DONG_HO"))
                .andExpect(jsonPath("$.trongLuongMacDinh").value(600))
                .andExpect(jsonPath("$.isNew").value(true));

        assertThat(categoryRepository.findAll()).hasSize(1);
        assertThat(categoryRepository.findAll().get(0).getName()).isEqualTo("Đồng hồ thêu");
    }

    @Test
    void test6_blankNameRejected() throws Exception {
        CategoryRequest req = new CategoryRequest();
        req.setName("    ");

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

        mvc.perform(put("/api/categories/" + c.getId())
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Tên mới"))
                .andExpect(jsonPath("$.description").value("Mô tả mới"));

        Category updated = categoryRepository.findById(c.getId()).orElseThrow();
        assertThat(updated.getName()).isEqualTo("Tên mới");
    }

    @Test
    void test8_nonexistentUpdateStableError() throws Exception {
        CategoryRequest req = new CategoryRequest();
        req.setName("Tên danh mục");

        mvc.perform(put("/api/categories/999999")
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(req)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("CATEGORY_NOT_FOUND"));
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
    void test11_deleteCategoryWithChildrenRejected() throws Exception {
        Category parent = new Category();
        parent.setName("Danh mục cha");
        parent = categoryRepository.save(parent);

        Category child = new Category();
        child.setName("Danh mục con");
        child.setParent(parent);
        categoryRepository.save(child);

        mvc.perform(delete("/api/categories/" + parent.getId())
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("CATEGORY_HAS_CHILDREN"))
                .andExpect(jsonPath("$.message").value("Không thể xóa danh mục đang có danh mục con."));

        assertThat(categoryRepository.existsById(parent.getId())).isTrue();
    }

    @Test
    void test12_selfParentRejected() throws Exception {
        Category c = new Category();
        c.setName("Danh mục A");
        c = categoryRepository.save(c);

        CategoryRequest req = new CategoryRequest();
        req.setName("Danh mục A");
        req.setParentId(c.getId());

        mvc.perform(put("/api/categories/" + c.getId())
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(req)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_PARENT_CATEGORY"))
                .andExpect(jsonPath("$.message").value("Danh mục cha không hợp lệ vì sẽ tạo vòng lặp phân cấp."));

        Category reload = categoryRepository.findById(c.getId()).orElseThrow();
        assertThat(reload.getParent()).isNull();
    }

    @Test
    void test13_deleteNonexistentStableError() throws Exception {
        mvc.perform(delete("/api/categories/999999")
                        .header("Authorization", "Bearer " + tokenAdmin))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("CATEGORY_NOT_FOUND"));
    }

    @Test
    void test14_twoLevelCycleRejected() throws Exception {
        Category a = new Category();
        a.setName("A");
        a = categoryRepository.save(a);

        Category b = new Category();
        b.setName("B");
        b.setParent(a);
        b = categoryRepository.save(b);

        CategoryRequest req = new CategoryRequest();
        req.setName("A updated");
        req.setParentId(b.getId());

        mvc.perform(put("/api/categories/" + a.getId())
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(req)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_PARENT_CATEGORY"))
                .andExpect(jsonPath("$.message").value("Danh mục cha không hợp lệ vì sẽ tạo vòng lặp phân cấp."));

        Category reloadA = categoryRepository.findById(a.getId()).orElseThrow();
        Category reloadB = categoryRepository.findById(b.getId()).orElseThrow();
        assertThat(reloadA.getParent()).isNull();
        assertThat(reloadA.getName()).isEqualTo("A");
        assertThat(reloadB.getParent().getId()).isEqualTo(a.getId());
    }

    @Test
    void test15_threeLevelCycleRejected() throws Exception {
        Category a = new Category();
        a.setName("A");
        a = categoryRepository.save(a);

        Category b = new Category();
        b.setName("B");
        b.setParent(a);
        b = categoryRepository.save(b);

        Category c = new Category();
        c.setName("C");
        c.setParent(b);
        c = categoryRepository.save(c);

        CategoryRequest req = new CategoryRequest();
        req.setName("A updated");
        req.setParentId(c.getId());

        mvc.perform(put("/api/categories/" + a.getId())
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(req)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_PARENT_CATEGORY"))
                .andExpect(jsonPath("$.message").value("Danh mục cha không hợp lệ vì sẽ tạo vòng lặp phân cấp."));

        Category reloadA = categoryRepository.findById(a.getId()).orElseThrow();
        Category reloadB = categoryRepository.findById(b.getId()).orElseThrow();
        Category reloadC = categoryRepository.findById(c.getId()).orElseThrow();
        assertThat(reloadA.getParent()).isNull();
        assertThat(reloadA.getName()).isEqualTo("A");
        assertThat(reloadB.getParent().getId()).isEqualTo(a.getId());
        assertThat(reloadC.getParent().getId()).isEqualTo(b.getId());
    }

    @Test
    void test16_validReParentSucceeds() throws Exception {
        Category a = new Category();
        a.setName("A");
        a = categoryRepository.save(a);

        Category b = new Category();
        b.setName("B");
        b = categoryRepository.save(b);

        Category c = new Category();
        c.setName("C");
        c.setParent(a);
        c = categoryRepository.save(c);

        CategoryRequest req = new CategoryRequest();
        req.setName("C re-parented");
        req.setParentId(b.getId());

        mvc.perform(put("/api/categories/" + c.getId())
                        .header("Authorization", "Bearer " + tokenAdmin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(req)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(c.getId()))
                .andExpect(jsonPath("$.name").value("C re-parented"))
                .andExpect(jsonPath("$.parentId").value(b.getId()))
                .andExpect(jsonPath("$.parentName").value("B"));

        Category reloadC = categoryRepository.findById(c.getId()).orElseThrow();
        assertThat(reloadC.getParent().getId()).isEqualTo(b.getId());
        assertThat(reloadC.getName()).isEqualTo("C re-parented");
    }
}
