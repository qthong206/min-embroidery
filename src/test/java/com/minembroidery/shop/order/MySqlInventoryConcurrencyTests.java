package com.minembroidery.shop.order;

import com.google.firebase.FirebaseApp;
import com.minembroidery.shop.entity.User;
import com.minembroidery.shop.repository.ProductRepository;
import com.minembroidery.shop.repository.UserRepository;
import com.minembroidery.shop.security.MvpJwtService;
import com.minembroidery.shop.service.GhtkService;
import com.minembroidery.shop.service.OrderService;
import com.minembroidery.shop.service.VerificationEmailSender;
import org.hibernate.resource.jdbc.spi.StatementInspector;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.ObjectMapper;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.when;

/** Opt-in integration tests: real HTTP/transactions and isolated MySQL, synthetic fixtures only. */
@EnabledIfEnvironmentVariable(named = "INVENTORY_MYSQL_CONCURRENCY", matches = "true")
@ActiveProfiles("auth-mvp")
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class MySqlInventoryConcurrencyTests {
    @MockitoBean FirebaseApp firebase;
    @MockitoBean VerificationEmailSender verificationEmail;
    @MockitoBean GhtkService shipping;
    @Autowired JdbcTemplate jdbc;
    @Autowired ProductRepository products;
    @Autowired UserRepository users;
    @Autowired MvpJwtService jwt;
    @Autowired OrderService orders;
    @Autowired PlatformTransactionManager transactions;
    @Autowired ObjectMapper json;
    @LocalServerPort int port;

    @DynamicPropertySource
    static void database(DynamicPropertyRegistry r) {
        String database = System.getenv("INVENTORY_MYSQL_DATABASE");
        if (database == null || !database.matches("tltn_inventory_[0-9]{8}_[a-f0-9]{8}")) {
            throw new IllegalStateException("An isolated inventory test database is required");
        }
        r.add("spring.datasource.url", () -> "jdbc:mysql://localhost:3306/" + database
                + "?useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=Asia/Ho_Chi_Minh");
        r.add("spring.datasource.username", () -> System.getenv("INVENTORY_MYSQL_USERNAME"));
        r.add("spring.datasource.password", () -> System.getenv("INVENTORY_MYSQL_PASSWORD"));
        r.add("spring.datasource.driver-class-name", () -> "com.mysql.cj.jdbc.Driver");
        r.add("spring.datasource.hikari.maximum-pool-size", () -> "25");
        r.add("spring.datasource.hikari.transaction-isolation", () -> "TRANSACTION_REPEATABLE_READ");
        r.add("spring.jpa.hibernate.ddl-auto", () -> "validate");
        r.add("spring.jpa.show-sql", () -> "false");
        r.add("spring.jpa.properties.hibernate.session_factory.statement_inspector", () -> SqlTrace.class.getName());
        r.add("auth.email.enabled", () -> "false");
        r.add("order.email.enabled", () -> "false");
    }

    public static class SqlTrace implements StatementInspector {
        static final List<String> statements = Collections.synchronizedList(new ArrayList<>());
        @Override public String inspect(String sql) {
            if (sql.toLowerCase().contains("products")) statements.add(Thread.currentThread().getName() + " | " + sql);
            return sql;
        }
    }

    @BeforeEach
    void fixtures() {
        jdbc.execute("SET FOREIGN_KEY_CHECKS=0");
        for (String table : List.of("order_items", "orders", "cart_items", "carts", "addresses", "product_embeddings", "user_behavior_logs", "products", "users")) {
            jdbc.update("DELETE FROM " + table);
        }
        jdbc.execute("SET FOREIGN_KEY_CHECKS=1");
        for (long id : List.of(2001L, 2002L)) {
            jdbc.update("INSERT INTO users(id,full_name,email,role,status,auth_provider,token_version,updated_at) "
                    + "VALUES (?, 'Inventory fixture', ?, 'USER','ACTIVE','LOCAL',0,NOW())", id, "inventory" + id + "@example.invalid");
            jdbc.update("INSERT INTO addresses(id,user_id,customer_name,phone,province,ward) VALUES (?,?, 'Fixture','0900000000','Test province','Test ward')", id, id);
            jdbc.update("INSERT INTO carts(id,user_id,created_at,updated_at) VALUES (?,?,NOW(),NOW())", id, id);
        }
        SqlTrace.statements.clear();
        when(shipping.calculateFee(anyString(), nullable(String.class), anyString(), anyInt(), anyBoolean())).thenReturn(25000.0);
    }

    private void product(long id, int stock) {
        jdbc.update("INSERT INTO products(id,name,price,stock,is_active) VALUES (?, 'Inventory product',100000,?,1)", id, stock);
    }
    private void cart(long user, long product) {
        jdbc.update("INSERT INTO cart_items(cart_id,product_id,quantity,added_at) VALUES (?,?,1,NOW())", user, product);
    }
    private int stock(long product) { return jdbc.queryForObject("SELECT stock FROM products WHERE id=?", Integer.class, product); }
    private void existingOrder(long id, long user, int quantity) {
        jdbc.update("INSERT INTO orders(id,user_id,status,payment_status,payment_method,total_amount,created_at) VALUES (?,?,'PENDING','UNCONFIRMED','COD',100000,NOW())", id, user);
        jdbc.update("INSERT INTO order_items(order_id,product_id,quantity,price) VALUES (?,9001,?,100000)", id, quantity);
    }
    private static void await(CyclicBarrier barrier) {
        try { barrier.await(20, TimeUnit.SECONDS); } catch (Exception ex) { throw new IllegalStateException(ex); }
    }
    private List<Map<String,Object>> parallel(List<Callable<Map<String,Object>>> actions) throws Exception {
        try (var pool = Executors.newFixedThreadPool(actions.size())) {
            var futures = actions.stream().map(pool::submit).toList();
            var result = new ArrayList<Map<String,Object>>();
            for (var future : futures) result.add(future.get(45, TimeUnit.SECONDS));
            return result;
        }
    }
    private Map<String,Object> place(long user) throws Exception {
        User u = users.findById(user).orElseThrow();
        var request = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/orders"))
                .header("Authorization", "Bearer " + jwt.issue(u)).header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString("{\"addressId\":" + user + ",\"paymentMethod\":\"COD\"}")) .build();
        var response = HttpClient.newHttpClient().send(request, HttpResponse.BodyHandlers.ofString());
        var body = json.readTree(response.body());
        return Map.of("user", user, "http", response.statusCode(), "code", body.path("code").asText(), "orderId", body.path("id").asLong());
    }
    private Map<String,Object> cancel(long user, long order, boolean admin, CyclicBarrier barrier) {
        var tx = new TransactionTemplate(transactions);
        try {
            tx.executeWithoutResult(s -> {
                // An established RR snapshot and managed Product reproduce an already-loaded entity.
                products.findById(9001L).orElseThrow().getStock();
                await(barrier);
                if (admin) orders.updateStatus(order, "CANCELLED"); else orders.cancelOwnedOrder(user, order);
            });
            return Map.of("user", user, "success", true);
        } catch (RuntimeException ex) { return Map.of("user", user, "success", false, "exception", ex.getClass().getSimpleName()); }
    }
    private void evidence(String name, List<Map<String,Object>> calls) throws Exception {
        var record = new LinkedHashMap<String,Object>();
        record.put("calls", calls);
        record.put("products", jdbc.queryForList("SELECT id,stock FROM products ORDER BY id"));
        record.put("orders", jdbc.queryForList("SELECT id,user_id,status FROM orders ORDER BY id"));
        record.put("items", jdbc.queryForList("SELECT order_id,product_id,quantity FROM order_items ORDER BY order_id,product_id"));
        record.put("sql", new ArrayList<>(SqlTrace.statements));
        String directory = System.getenv("INVENTORY_EVIDENCE_DIR");
        if (directory != null) {
            Path path = Path.of(directory); Files.createDirectories(path);
            json.writerWithDefaultPrettyPrinter().writeValue(path.resolve(name + ".json").toFile(), record);
        }
    }

    @Test
    void competingOrdersRespectStockAfterBothTransactionsHaveReadTheProduct() throws Exception {
        product(9001, 1); cart(2001,9001); cart(2002,9001);
        var feeBarrier = new CyclicBarrier(2);
        when(shipping.calculateFee(anyString(), nullable(String.class), anyString(), anyInt(), anyBoolean()))
                .thenAnswer(i -> { await(feeBarrier); return 25000.0; });
        var result = parallel(List.of(() -> place(2001), () -> place(2002)));
        evidence("competing_orders", result);
        assertThat(result.stream().filter(r -> r.get("http").equals(200))).hasSize(1);
        assertThat(result.stream().filter(r -> r.get("http").equals(400) && r.get("code").equals("OUT_OF_STOCK"))).hasSize(1);
        assertThat(stock(9001)).isZero();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM orders", Integer.class)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT SUM(quantity) FROM order_items", Integer.class)).isEqualTo(1);
    }

    @Test
    void userAndAdminCancellingDifferentOrdersAccumulateEveryRestockedUnit() throws Exception {
        product(9001,0); existingOrder(1001,2001,3); existingOrder(1002,2002,4);
        var barrier = new CyclicBarrier(2);
        var result = parallel(List.of(() -> cancel(2001,1001,false,barrier), () -> cancel(2002,1002,true,barrier)));
        evidence("different_cancellations", result);
        assertThat(result).allMatch(r -> Boolean.TRUE.equals(r.get("success")));
        assertThat(stock(9001)).isEqualTo(7);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM orders WHERE status='CANCELLED'", Integer.class)).isEqualTo(2);
    }

    @Test
    void competingMultiProductOrdersLockInOrderAndRollbackAllStockOnFailure() throws Exception {
        product(9001,2); product(9002,1);
        cart(2001,9001); cart(2001,9002); cart(2002,9002); cart(2002,9001);
        var feeBarrier = new CyclicBarrier(2);
        when(shipping.calculateFee(anyString(), nullable(String.class), anyString(), anyInt(), anyBoolean()))
                .thenAnswer(i -> { await(feeBarrier); return 25000.0; });
        var result = parallel(List.of(() -> place(2001), () -> place(2002)));
        evidence("multi_product_rollback", result);
        assertThat(result.stream().filter(r -> r.get("http").equals(200))).hasSize(1);
        assertThat(result.stream().filter(r -> r.get("code").equals("OUT_OF_STOCK"))).hasSize(1);
        assertThat(stock(9001)).isEqualTo(1); assertThat(stock(9002)).isZero();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM orders", Integer.class)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM order_items", Integer.class)).isEqualTo(2);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM cart_items", Integer.class)).isEqualTo(2);
    }

    @Test
    void userAndAdminCancellingTheSameOrderRestoreStockOnlyOnce() throws Exception {
        product(9001,0); existingOrder(1001,2001,3);
        var barrier = new CyclicBarrier(2);
        var result = parallel(List.of(() -> cancel(2001,1001,false,barrier), () -> cancel(2001,1001,true,barrier)));
        evidence("same_order_cancellation", result);
        assertThat(result.stream().filter(r -> Boolean.TRUE.equals(r.get("success")))).hasSize(1);
        assertThat(stock(9001)).isEqualTo(3);
    }
}
