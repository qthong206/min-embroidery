package com.minembroidery.shop.config;
import org.springframework.context.annotation.*;
import java.time.Clock;
@Configuration @Profile("auth-mvp")
public class RegistrationConfig {
    @Bean public Clock authClock() { return Clock.systemUTC(); }
}
