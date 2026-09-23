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
import org.springframework.mail.javamail.MimeMessageHelper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import jakarta.mail.internet.MimeMessage;
import java.nio.charset.StandardCharsets;
@Component @Profile("auth-mvp")
public class SmtpVerificationEmailSender implements VerificationEmailSender {
    private static final Logger log=LoggerFactory.getLogger(SmtpVerificationEmailSender.class);
    private final ObjectProvider<JavaMailSender> senders;
    private final boolean enabled;
    private final String from;
    public SmtpVerificationEmailSender(ObjectProvider<JavaMailSender> senders,
            @Value("${auth.email.enabled:false}") boolean enabled,@Value("${auth.email.from:}") String from) {
        this.senders=senders;this.enabled=enabled;this.from=from;
    }
    @Override public void send(String email,String otp,OtpPurpose purpose) {
        send(email,otp,purpose,null);
    }
    @Override public void send(String email,String otp,OtpPurpose purpose,String customerName) {
        if(!enabled) {
            log.warn("Email delivery configuration is disabled");
            throw new MailSendException("Email delivery unavailable");
        }
        if(from.isBlank()) {
            log.warn("Email delivery configuration has no sender address");
            throw new MailSendException("Email delivery unavailable");
        }
        if(senders.getIfAvailable()==null) {
            log.warn("Email delivery configuration has no JavaMailSender");
            throw new MailSendException("Email delivery unavailable");
        }
        JavaMailSender sender=senders.getObject();
        if(sender instanceof JavaMailSenderImpl smtp && (smtp.getHost()==null || smtp.getHost().isBlank())) {
            log.warn("Email delivery configuration has no SMTP host");
            throw new MailSendException("Email delivery unavailable");
        }
        if(purpose==OtpPurpose.VERIFY_EMAIL) {
            sendVerification(sender,email,otp,customerName);
            return;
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

    private void sendVerification(JavaMailSender sender,String email,String otp,String customerName) {
        try {
            String name=customerName==null||customerName.isBlank()?"Quý khách":customerName.trim();
            MimeMessage message=sender.createMimeMessage();
            MimeMessageHelper helper=new MimeMessageHelper(message,true,StandardCharsets.UTF_8.name());
            helper.setFrom(from);
            helper.setTo(email);
            helper.setSubject("MIN EMBROIDERY - Xác minh email");
            helper.setText(verificationText(name,otp),verificationHtml(name,otp));
            sender.send(message);
        } catch(Exception exception) {
            throw new MailSendException("Email delivery unavailable",exception);
        }
    }

    private String verificationText(String customerName,String otp) {
        return "Xin chào " + customerName + ",\n\n"
                + "Chào mừng bạn đến với MIN EMBROIDERY.\n"
                + "Vui lòng sử dụng mã xác thực dưới đây để hoàn tất đăng ký tài khoản.\n\n"
                + otp + "\n\n"
                + "Mã xác thực có hiệu lực trong 5 phút.\n"
                + "Nếu bạn không thực hiện yêu cầu này, bạn có thể bỏ qua email.\n\n"
                + "Trân trọng,\nMIN EMBROIDERY";
    }

    private String verificationHtml(String customerName,String otp) {
        return "<!doctype html><html><body style=\"margin:0;background:#f7f3ef;font-family:Arial,sans-serif;color:#332b27\">"
                + "<div style=\"max-width:640px;margin:0 auto;padding:24px 12px\"><div style=\"background:#fff;border:1px solid #eadfd5;border-radius:12px;overflow:hidden\">"
                + "<div style=\"padding:20px 24px;background:#6f4e37;color:#fff;font-size:20px;font-weight:700;letter-spacing:.04em\">MIN EMBROIDERY</div>"
                + "<div style=\"padding:28px 24px;line-height:1.6\"><p style=\"margin:0 0 16px\">Xin chào <strong>" + escape(customerName) + "</strong>,</p>"
                + "<p style=\"margin:0 0 12px\">Chào mừng bạn đến với MIN EMBROIDERY.</p>"
                + "<p style=\"margin:0 0 22px\">Vui lòng sử dụng mã xác thực dưới đây để hoàn tất đăng ký tài khoản.</p>"
                + "<div style=\"margin:0 auto 22px;padding:18px 12px;text-align:center;background:#f3efeb;border:1px solid #e2dacf;border-radius:12px;color:#332e29;font-size:30px;font-weight:700;letter-spacing:8px\">" + escape(otp) + "</div>"
                + "<p style=\"margin:0 0 8px;color:#6b625d\">Mã xác thực có hiệu lực trong 5 phút.</p>"
                + "<p style=\"margin:0 0 24px;color:#6b625d\">Nếu bạn không thực hiện yêu cầu này, bạn có thể bỏ qua email.</p>"
                + "<p style=\"margin:0\">Trân trọng,<br><strong>MIN EMBROIDERY</strong></p></div></div></div></body></html>";
    }

    private String escape(String value) {
        return value.replace("&","&amp;").replace("<","&lt;")
                .replace(">","&gt;").replace("\"","&quot;").replace("'","&#39;");
    }
}
