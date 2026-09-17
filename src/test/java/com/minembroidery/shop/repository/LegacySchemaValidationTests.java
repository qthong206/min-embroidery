package com.minembroidery.shop.repository;

import com.minembroidery.shop.entity.User;
import com.minembroidery.shop.entity.OtpToken;
import org.hibernate.cfg.Configuration;
import org.junit.jupiter.api.Test;
import java.sql.DriverManager;
import static org.assertj.core.api.Assertions.assertThat;

class LegacySchemaValidationTests {
    @Test void validatesAgainstOldColumnsAndPreservesGoogleAdminIdentity() throws Exception {
        String url = "jdbc:h2:mem:legacy-explicit;MODE=MySQL;DB_CLOSE_DELAY=-1";
        try (var connection = DriverManager.getConnection(url,"sa",""); var s = connection.createStatement()) {
            s.execute("CREATE TABLE users (id BIGINT AUTO_INCREMENT PRIMARY KEY, firebase_uid VARCHAR(255) UNIQUE, full_name VARCHAR(255) NOT NULL, email VARCHAR(255) UNIQUE, password VARCHAR(255), phone VARCHAR(255), avatar VARCHAR(255), role ENUM('ADMIN','USER') NOT NULL, auth_provider ENUM('PHONE','GOOGLE') NOT NULL, created_at TIMESTAMP(6))");
            s.execute("CREATE TABLE otp_tokens (id BIGINT AUTO_INCREMENT PRIMARY KEY, email VARCHAR(255) NOT NULL, code VARCHAR(255) NOT NULL, expired_at TIMESTAMP(6) NOT NULL, used BOOLEAN DEFAULT FALSE)");
            s.execute("INSERT INTO users(id,firebase_uid,full_name,email,role,auth_provider) VALUES (77,'old-google-uid','Old admin','old@example.test','ADMIN','GOOGLE')");
        }
        Configuration config = new Configuration().addAnnotatedClass(User.class).addAnnotatedClass(OtpToken.class)
                .addResource("META-INF/legacy-auth-orm.xml")
                .setProperty("hibernate.connection.url",url).setProperty("hibernate.connection.username","sa")
                .setProperty("hibernate.connection.password","").setProperty("hibernate.hbm2ddl.auto","validate");
        try (var factory = config.buildSessionFactory(); var session = factory.openSession()) {
            var tx = session.beginTransaction();
            User user = session.find(User.class,77L);
            assertThat(user.getRole()).isEqualTo(User.Role.ADMIN);
            assertThat(user.getFirebaseUid()).isEqualTo("old-google-uid");
            user.setFullName("Same user updated");
            tx.commit();session.clear();
            assertThat(session.find(User.class,77L).getFullName()).isEqualTo("Same user updated");
        }
    }
}
