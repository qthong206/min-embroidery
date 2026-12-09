package com.minembroidery.shop.product;

import com.google.firebase.FirebaseApp;
import com.minembroidery.shop.entity.Category;
import com.minembroidery.shop.entity.Product;
import com.minembroidery.shop.repository.CategoryRepository;
import com.minembroidery.shop.repository.ProductRepository;
import com.minembroidery.shop.service.GhtkService;
import com.minembroidery.shop.service.VerificationEmailSender;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.webmvc.test.autoconfigure.MockMvcPrint;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:product-search-tests;MODE=MySQL;DB_CLOSE_DELAY=-1",
        "spring.jpa.show-sql=false"
})
@ActiveProfiles("auth-mvp")
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
class ProductSearchIntegrationTests {
    @MockitoBean FirebaseApp firebaseApp;
    @MockitoBean VerificationEmailSender mail;
    @MockitoBean GhtkService ghtkService;

    @Autowired MockMvc mvc;
    @Autowired ProductRepository products;
    @Autowired CategoryRepository categories;

    private Category tranh;
    private Category quaTang;

    @BeforeEach
    void setUp() {
        products.deleteAll();
        categories.deleteAll();
        tranh = category("Tranh thêu");
        quaTang = category("Quà tặng");
    }

    @Test
    void partialNameSearch() throws Exception {
        product("Tranh thêu hoa sen", "Tác phẩm thủ công", tranh, true);
        product("Khăn tay", "Khăn mềm", quaTang, true);
        search("keyword", "hoa sen").andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].name").value("Tranh thêu hoa sen"));
    }

    @Test
    void searchIsCaseInsensitive() throws Exception {
        product("Tranh Hoa Mai", null, tranh, true);
        search("keyword", "tRaNh hOa").andExpect(jsonPath("$.length()").value(1));
    }

    @Test
    void keywordIsTrimmed() throws Exception {
        product("Tranh thêu hoa", null, tranh, true);
        search("keyword", "   Tranh thêu   ").andExpect(jsonPath("$.length()").value(1));
    }

    @Test
    void vietnameseDescriptionSearch() throws Exception {
        product("Bộ quà", "Thêu thủ công bằng chỉ tơ", quaTang, true);
        search("keyword", "thêu thủ công").andExpect(jsonPath("$.length()").value(1));
    }

    @Test
    void categoryNameIsSearchable() throws Exception {
        product("Hoa sen", null, tranh, true);
        search("keyword", "Tranh thêu").andExpect(jsonPath("$.length()").value(1));
    }

    @Test
    void noResultReturnsEmptyList() throws Exception {
        product("Tranh hoa", null, tranh, true);
        search("keyword", "không tồn tại").andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void blankKeywordBehavesLikeNormalListing() throws Exception {
        product("Một", null, tranh, true);
        product("Hai", null, quaTang, true);
        search("keyword", "   ").andExpect(jsonPath("$.length()").value(2));
    }

    @Test
    void inactiveProductsAreNeverCustomerVisible() throws Exception {
        product("Tranh đang bán", null, tranh, true);
        product("Tranh ngừng bán", null, tranh, false);
        search("keyword", "Tranh").andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].name").value("Tranh đang bán"));
    }

    @Test
    void keywordAndCategoryAreCombined() throws Exception {
        product("Hoa sen treo tường", null, tranh, true);
        product("Hoa sen móc khóa", null, quaTang, true);
        mvc.perform(get("/api/products").param("keyword", "Hoa sen").param("categoryId", tranh.getId().toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].categoryName").value("Tranh thêu"));
    }

    @Test
    void specialCharactersAreBoundSafelyAndDoNotCrash() throws Exception {
        product("Tranh an toàn", null, tranh, true);
        search("keyword", "' OR 1=1 --").andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void excessivelyLongKeywordIsRejected() throws Exception {
        mvc.perform(get("/api/products").param("keyword", "x".repeat(101)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("SEARCH_KEYWORD_TOO_LONG"));
    }

    private org.springframework.test.web.servlet.ResultActions search(String name, String value) throws Exception {
        return mvc.perform(get("/api/products").param(name, value)).andExpect(status().isOk());
    }

    private Category category(String name) {
        Category category = new Category();
        category.setName(name);
        return categories.saveAndFlush(category);
    }

    private Product product(String name, String description, Category category, boolean active) {
        Product product = new Product();
        product.setName(name);
        product.setDescription(description);
        product.setCategory(category);
        product.setPrice(100_000D);
        product.setStock(5);
        product.setIsActive(active);
        return products.saveAndFlush(product);
    }
}
