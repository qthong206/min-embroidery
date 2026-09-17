package com.minembroidery.shop.service;
import com.minembroidery.shop.entity.OtpToken.OtpPurpose;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.MailSendException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.JavaMailSenderImpl;
@Component @Profile("auth-mvp")
public class SmtpVerificationEmailSender implements VerificationEmailSender {
    private final ObjectProvider<JavaMailSender> senders;
    private final boolean enabled;
    private final String from;
    public SmtpVerificationEmailSender(ObjectProvider<JavaMailSender> senders,
            @Value("${auth.email.enabled:false}") boolean enabled,@Value("${auth.email.from:}") String from) {
        this.senders=senders;this.enabled=enabled;this.from=from;
    }
    @Override public void send(String email,String otp,OtpPurpose purpose) {
        if(!enabled || from.isBlank() || senders.getIfAvailable()==null) throw new MailSendException("Email delivery unavailable");
        JavaMailSender sender=senders.getObject();
        if(sender instanceof JavaMailSenderImpl smtp && (smtp.getHost()==null || smtp.getHost().isBlank())) {
            throw new MailSendException("Email delivery unavailable");
        }
        SimpleMailMessage message=new SimpleMailMessage();
        message.setFrom(from);message.setTo(email);
        String action = switch (purpose) {
            case VERIFY_EMAIL -> "Xác minh email";
            case RESET_PASSWORD -> "Đặt lại mật khẩu";
        };
        message.setSubject("MIN EMBROIDERY - " + action);
        message.setText("Mã " + action.toLowerCase(java.util.Locale.ROOT) + " của bạn: " + otp
                + "\nMã có hiệu lực trong 5 phút. Không chia sẻ mã này với người khác.");
        sender.send(message);
    }
}
