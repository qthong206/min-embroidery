package com.minembroidery.shop.registration;
import com.minembroidery.shop.service.SmtpVerificationEmailSender;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mail.*;
import org.springframework.mail.javamail.JavaMailSender;
import jakarta.mail.BodyPart;
import jakarta.mail.Multipart;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import java.util.Properties;
import static org.mockito.Mockito.*;
import static org.assertj.core.api.Assertions.*;
class VerificationEmailSenderTests {
    @Test void verificationEmailUsesBrandedHtmlEscapesCustomerNameAndNeverContainsPassword() throws Exception {
        @SuppressWarnings("unchecked") ObjectProvider<JavaMailSender> provider=mock(ObjectProvider.class);
        JavaMailSender mail=mock(JavaMailSender.class);
        when(provider.getIfAvailable()).thenReturn(mail);when(provider.getObject()).thenReturn(mail);
        when(mail.createMimeMessage()).thenAnswer(ignored -> new MimeMessage(Session.getInstance(new Properties())));
        new SmtpVerificationEmailSender(provider,true,"noreply@example.test").send(
                "recipient@example.test","012345",
                com.minembroidery.shop.entity.OtpToken.OtpPurpose.VERIFY_EMAIL,"Lan <script>alert(1)</script>");
        var sent=ArgumentCaptor.forClass(MimeMessage.class);verify(mail).send(sent.capture());
        MimeMessage message=sent.getValue();message.saveChanges();
        String content=contentOf(message.getContent());
        String html=htmlContent(message.getContent());
        assertThat(message.getAllRecipients()[0].toString()).isEqualTo("recipient@example.test");
        assertThat(message.getFrom()[0].toString()).isEqualTo("noreply@example.test");
        assertThat(message.getSubject()).isEqualTo("MIN EMBROIDERY - Xác minh email");
        assertThat(content).contains("012345","5 phút","background:#6f4e37","letter-spacing:8px","Lan &lt;script&gt;")
                .doesNotContain("password","mật khẩu");
        assertThat(html).contains("Lan &lt;script&gt;").doesNotContain("<script>alert(1)</script>");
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

    private static String contentOf(Object content) throws Exception {
        if(content instanceof String text) return text;
        if(content instanceof Multipart multipart) {
            StringBuilder result=new StringBuilder();
            for(int index=0;index<multipart.getCount();index++) {
                BodyPart part=multipart.getBodyPart(index);
                result.append(contentOf(part.getContent()));
            }
            return result.toString();
        }
        return String.valueOf(content);
    }

    private static String htmlContent(Object content) throws Exception {
        if(content instanceof Multipart multipart) {
            for(int index=0;index<multipart.getCount();index++) {
                BodyPart part=multipart.getBodyPart(index);
                if(part.isMimeType("text/html")) return String.valueOf(part.getContent());
                String nested=htmlContent(part.getContent());
                if(!nested.isEmpty()) return nested;
            }
        }
        return "";
    }
}
