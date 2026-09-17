package com.minembroidery.shop.registration;
import com.minembroidery.shop.security.AuthRateLimiter;
import com.minembroidery.shop.exception.AuthFlowException;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.*;
class AuthRateLimiterTests {
    @Test void resendCooldownAndHourlyLimitApplyEvenWithoutAUserLookup() {
        var clock=new RegistrationIntegrationTests.TestClock();var limits=new AuthRateLimiter(clock);
        limits.resend("unknown@example.test","ip");
        assertThatThrownBy(()->limits.resend("unknown@example.test","ip"))
            .isInstanceOfSatisfying(AuthFlowException.class,e->{assertThat(e.getStatus()).isEqualTo(429);assertThat(e.getRetryAfter()).isPositive();});
        for(int i=1;i<5;i++){clock.advance(60);limits.resend("unknown@example.test","ip");}
        clock.advance(60);
        assertThatThrownBy(()->limits.resend("unknown@example.test","ip")).isInstanceOf(AuthFlowException.class);
        clock.advance(3600);assertThatCode(()->limits.resend("unknown@example.test","ip")).doesNotThrowAnyException();
    }
    @Test void registerIpLimitCannotBeBypassedByChangingEmail() {
        var limits=new AuthRateLimiter(new RegistrationIntegrationTests.TestClock());
        for(int i=0;i<20;i++)limits.register("user"+i+"@example.test","same-ip");
        assertThatThrownBy(()->limits.register("new@example.test","same-ip")).isInstanceOf(AuthFlowException.class);
    }
}
