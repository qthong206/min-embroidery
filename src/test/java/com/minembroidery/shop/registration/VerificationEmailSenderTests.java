package com.minembroidery.shop.registration;
import com.minembroidery.shop.service.SmtpVerificationEmailSender;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mail.*;
import org.springframework.mail.javamail.JavaMailSender;
import static org.mockito.Mockito.*;
import static org.assertj.core.api.Assertions.*;
class VerificationEmailSenderTests {
    @Test void emailContainsOnlyVerificationCodeAndNeverPassword() {
        @SuppressWarnings("unchecked") ObjectProvider<JavaMailSender> provider=mock(ObjectProvider.class);
        JavaMailSender mail=mock(JavaMailSender.class);
        when(provider.getIfAvailable()).thenReturn(mail);when(provider.getObject()).thenReturn(mail);
        new SmtpVerificationEmailSender(provider,true,"noreply@example.test").send("recipient@example.test","012345");
        var sent=ArgumentCaptor.forClass(SimpleMailMessage.class);verify(mail).send(sent.capture());
        assertThat(sent.getValue().getTo()).containsExactly("recipient@example.test");
        assertThat(sent.getValue().getFrom()).isEqualTo("noreply@example.test");
        assertThat(sent.getValue().getText()).contains("012345","5 phút").doesNotContain("password","mật khẩu");
    }
    @Test void disabledSenderNeverUsesSmtp() {
        @SuppressWarnings("unchecked") ObjectProvider<JavaMailSender> provider=mock(ObjectProvider.class);
        assertThatThrownBy(()->new SmtpVerificationEmailSender(provider,false,"").send("recipient@example.test","012345"))
                .isInstanceOf(MailSendException.class);
        verifyNoInteractions(provider);
    }
    @Test void resetEmailUsesSameSenderWithDistinctPurposeAndExpiry() {
        @SuppressWarnings("unchecked") ObjectProvider<JavaMailSender> provider=mock(ObjectProvider.class);
        JavaMailSender mail=mock(JavaMailSender.class);
        when(provider.getIfAvailable()).thenReturn(mail);when(provider.getObject()).thenReturn(mail);
        new SmtpVerificationEmailSender(provider,true,"noreply@example.test").send("recipient@example.test","012345",
                com.minembroidery.shop.entity.OtpToken.OtpPurpose.RESET_PASSWORD);
        var sent=ArgumentCaptor.forClass(SimpleMailMessage.class);verify(mail).send(sent.capture());
        assertThat(sent.getValue().getSubject()).contains("Đặt lại mật khẩu");
        assertThat(sent.getValue().getText()).contains("đặt lại mật khẩu","012345","5 phút").doesNotContain("xác minh email");
    }
}
