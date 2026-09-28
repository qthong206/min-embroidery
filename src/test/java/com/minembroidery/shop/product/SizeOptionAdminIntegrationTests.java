package com.minembroidery.shop.product;

import com.google.firebase.FirebaseApp;
import com.minembroidery.shop.dto.ProductRequest;
import com.minembroidery.shop.dto.SizeOptionRequest;
import com.minembroidery.shop.entity.Category;
import com.minembroidery.shop.entity.Product;
import com.minembroidery.shop.entity.SizeOption;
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
        "spring.datasource.url=jdbc:h2:mem:size-option-tests;MODE=MySQL;DB_CLOSE_DELAY=-1",
        "spring.jpa.show-sql=false"
})
@ActiveProfiles("auth-mvp")
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
class SizeOptionAdminIntegrationTests {
    @MockitoBean FirebaseApp firebaseApp;
    @MockitoBean VerificationEmailSender mail;
    @MockitoBean GhtkService ghtkService;

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired UserRepository users;
    @Autowired CategoryRepository categories;
    @Autowired SizeOptionRepository sizes;
    @Autowired ProductRepository products;
    @Autowired MvpJwtService jwt;

    private String adminToken;
    private String userToken;
    private Category embroidery;
    private Category cards;

    @BeforeEach
    void setUp() {
        products.deleteAll();
        sizes.deleteAll();
        categories.deleteAll();
        users.deleteAll();
        adminToken = jwt.issue(createUser(User.Role.ADMIN));
        userToken = jwt.issue(createUser(User.Role.USER));
        embroidery = createCategory("Tranh thêu", "TRANH");
        cards = createCategory("Thiệp", "THIEP");
    }

    @Test
    void adminCrudAndCategoryFilter() throws Exception {
        SizeOptionRequest request = request("  20 × 30 cm  ", embroidery.getId());
        String body = mvc.perform(post("/api/admin/sizes")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("20 × 30 cm"))
                .andExpect(jsonPath("$.categoryId").value(embroidery.getId()))
                .andExpect(jsonPath("$.categoryName").value("Tranh thêu"))
                .andReturn().getResponse().getContentAsString();
        long id = json.readTree(body).get("id").asLong();

        mvc.perform(get("/api/admin/sizes")
                        .param("categoryId", embroidery.getId().toString())
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1));
        mvc.perform(get("/api/admin/sizes")
                        .param("categoryId", cards.getId().toString())
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));

        mvc.perform(put("/api/admin/sizes/" + id)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(request("22 × 30 cm", cards.getId()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.categoryId").value(cards.getId()))
                .andExpect(jsonPath("$.name").value("22 × 30 cm"));

        mvc.perform(delete("/api/admin/sizes/" + id)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isNoContent());
        assertThat(sizes.existsById(id)).isFalse();
    }

    @Test
    void endpointsRequireAdmin() throws Exception {
        mvc.perform(get("/api/admin/sizes")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/admin/sizes").header("Authorization", "Bearer " + userToken))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/admin/sizes")
                        .header("Authorization", "Bearer " + userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(request("10 × 15 cm", cards.getId()))))
                .andExpect(status().isForbidden());
    }

    @Test
    void productRejectsSizeFromAnotherCategory() throws Exception {
        SizeOption cardSize = createSize("10 × 15 cm", cards);
        ProductRequest product = productRequest("Tranh mới", embroidery.getId(), cardSize.getId());

        mvc.perform(post("/api/products")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(product)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("SIZE_CATEGORY_MISMATCH"));
    }

    @Test
    void changingCategoryWithoutNewSizeClearsOldSelection() throws Exception {
        SizeOption embroiderySize = createSize("30 × 40 cm", embroidery);
        Product saved = new Product();
        saved.setName("Tranh cũ");
        saved.setPrice(100000.0);
        saved.setStock(1);
        saved.setCategory(embroidery);
        saved.setSizeOption(embroiderySize);
        saved.setSize("kích thước legacy");
        saved = products.saveAndFlush(saved);

        ProductRequest update = productRequest("Chuyển sang thiệp", cards.getId(), null);
        mvc.perform(put("/api/products/" + saved.getId())
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(update)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.categoryId").value(cards.getId()))
                .andExpect(jsonPath("$.sizeOptionId").doesNotExist());

        Product reloaded = products.findById(saved.getId()).orElseThrow();
        assertThat(reloaded.getSizeOption()).isNull();
        assertThat(reloaded.getSize()).isNull();
    }

    @Test
    void editingWithoutCategoryChangePreservesLegacySize() throws Exception {
        Product saved = new Product();
        saved.setName("Phụ kiện cũ");
        saved.setPrice(100000.0);
        saved.setStock(1);
        saved.setCategory(cards);
        saved.setSize("7cm");
        saved = products.saveAndFlush(saved);

        ProductRequest update = productRequest("Phụ kiện đã sửa", cards.getId(), null);
        mvc.perform(put("/api/products/" + saved.getId())
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(update)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.size").value("7cm"));

        assertThat(products.findById(saved.getId()).orElseThrow().getSize()).isEqualTo("7cm");
    }

    private User createUser(User.Role role) {
        User user = new User();
        user.setFullName(role.name());
        user.setEmail(role.name().toLowerCase() + "-" + UUID.randomUUID() + "@min.test");
        user.setRole(role);
        user.setAuthProvider(User.AuthProvider.LOCAL);
        user.setStatus(User.UserStatus.ACTIVE);
        user.setEmailVerifiedAt(LocalDateTime.now());
        return users.saveAndFlush(user);
    }

    private Category createCategory(String name, String type) {
        Category category = new Category();
        category.setName(name);
        category.setProductType(type);
        return categories.saveAndFlush(category);
    }

    private SizeOption createSize(String name, Category category) {
        SizeOption size = new SizeOption();
        size.setName(name);
        size.setProductType(category.getProductType());
        size.setCategory(category);
        return sizes.saveAndFlush(size);
    }

    private SizeOptionRequest request(String name, Long categoryId) {
        SizeOptionRequest request = new SizeOptionRequest();
        request.setName(name);
        request.setCategoryId(categoryId);
        return request;
    }

    private ProductRequest productRequest(String name, Long categoryId, Long sizeOptionId) {
        ProductRequest request = new ProductRequest();
        request.setName(name);
        request.setPrice(100000.0);
        request.setStock(1);
        request.setCategoryId(categoryId);
        request.setSizeOptionId(sizeOptionId);
        return request;
    }
}
