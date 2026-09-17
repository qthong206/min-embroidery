package com.minembroidery.shop;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

// Authentication is handled by our JWT/Firebase flow. Do not create/log a default generated password.
@SpringBootApplication(exclude = org.springframework.boot.security.autoconfigure.UserDetailsServiceAutoConfiguration.class)
public class MinembroideryBackendApplication {

    public static void main(String[] args) {
        SpringApplication.run(MinembroideryBackendApplication.class, args);
    }

}
