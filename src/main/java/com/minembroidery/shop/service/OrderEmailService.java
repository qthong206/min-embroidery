package com.minembroidery.shop.service;

import com.minembroidery.shop.entity.Order;
import com.minembroidery.shop.entity.OrderItem;
import jakarta.mail.internet.MimeMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.nio.charset.StandardCharsets;
import java.text.NumberFormat;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** Best-effort order notifications. Business operations never depend on SMTP availability. */
@Service
public class OrderEmailService {
    private static final Logger log = LoggerFactory.getLogger(OrderEmailService.class);
    private static final DateTimeFormatter DATE_TIME = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");

    private final ObjectProvider<JavaMailSender> senders;
    private final boolean enabled;
    private final String from;

    public OrderEmailService(ObjectProvider<JavaMailSender> senders,
                             @Value("${order.email.enabled:false}") boolean enabled,
                             @Value("${auth.email.from:}") String from) {
        this.senders = senders;
        this.enabled = enabled;
        this.from = from;
    }

    public void sendOrderCreated(Order order) {
        enqueue(order, Event.CREATED);
    }

    public void sendOrderProcessing(Order order) {
        enqueue(order, Event.PROCESSING);
    }

    public void sendOrderShipping(Order order) {
        enqueue(order, Event.SHIPPING);
    }

    public void sendOrderCompleted(Order order) {
        enqueue(order, Event.COMPLETED);
    }

    public void sendOrderCancelled(Order order) {
        enqueue(order, Event.CANCELLED);
    }

    private void enqueue(Order order, Event event) {
        try {
            Snapshot snapshot = snapshot(order);
            Runnable delivery = () -> deliverSafely(snapshot, event);
            if (TransactionSynchronizationManager.isSynchronizationActive()) {
                TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                    @Override
                    public void afterCommit() {
                        delivery.run();
                    }
                });
            } else {
                delivery.run();
            }
        } catch (RuntimeException exception) {
            log.warn("Could not prepare order email event={} orderId={}", event, safeOrderId(order));
        }
    }

    private void deliverSafely(Snapshot order, Event event) {
        try {
            if (!enabled) {
                log.debug("Order email delivery is disabled event={} orderId={}", event, order.id());
                return;
            }
            if (from == null || from.isBlank()) {
                log.warn("Order email sender address is not configured event={} orderId={}", event, order.id());
                return;
            }
            if (!validEmail(order.recipient())) {
                log.warn("Order email recipient is missing or invalid event={} orderId={}", event, order.id());
                return;
            }
            JavaMailSender sender = senders.getIfAvailable();
            if (sender == null || (sender instanceof JavaMailSenderImpl smtp
                    && (smtp.getHost() == null || smtp.getHost().isBlank()))) {
                log.warn("Order email transport is unavailable event={} orderId={}", event, order.id());
                return;
            }

            MimeMessage message = sender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, StandardCharsets.UTF_8.name());
            helper.setFrom(from);
            helper.setTo(order.recipient());
            helper.setSubject(subject(order.id(), event));
            helper.setText(textBody(order, event), htmlBody(order, event));
            sender.send(message);
        } catch (Exception exception) {
            // Never include provider messages or recipient data: they may contain sensitive SMTP details.
            log.warn("Order email delivery failed event={} orderId={} errorType={}",
                    event, order.id(), exception.getClass().getSimpleName());
        }
    }

    private Snapshot snapshot(Order order) {
        List<Item> items = new ArrayList<>();
        if (order.getItems() != null) {
            for (OrderItem item : order.getItems()) {
                String name = item.getProduct() != null ? item.getProduct().getName() : "Sản phẩm";
                int quantity = item.getQuantity() != null ? item.getQuantity() : 0;
                double price = item.getPrice() != null ? item.getPrice() : 0D;
                items.add(new Item(name, quantity, price));
            }
        }
        String recipient = order.getUser() != null ? order.getUser().getEmail() : null;
        String customerName = firstNonBlank(order.getCustomerName(),
                order.getUser() != null ? order.getUser().getFullName() : null, "Quý khách");
        return new Snapshot(order.getId(), recipient, customerName, order.getCreatedAt(), items,
                number(order.getShippingFee()), number(order.getTotalAmount()), order.getPaymentMethod(),
                order.getPaymentStatus() != null ? order.getPaymentStatus().name() : "UNKNOWN",
                order.getShippingAddress(), order.getStatus(), order.getShippingProvider(),
                order.getTrackingCode(), order.getShippingStatus() != null ? order.getShippingStatus().name() : null);
    }

    private String subject(Long id, Event event) {
        return switch (event) {
            case CREATED -> "MIN EMBROIDERY - Xác nhận đơn hàng #" + id;
            case PROCESSING -> "MIN EMBROIDERY - Đơn hàng #" + id + " đang được xử lý";
            case SHIPPING -> "MIN EMBROIDERY - Đơn hàng #" + id + " đang được giao";
            case COMPLETED -> "MIN EMBROIDERY - Đơn hàng #" + id + " đã hoàn tất";
            case CANCELLED -> "MIN EMBROIDERY - Đơn hàng #" + id + " đã hủy";
        };
    }

    private String textBody(Snapshot order, Event event) {
        StringBuilder body = new StringBuilder("MIN EMBROIDERY\n\nXin chào ")
                .append(order.customerName()).append(",\n\n");
        switch (event) {
            case CREATED -> appendCreatedText(body, order);
            case PROCESSING -> body.append("Đơn hàng #").append(order.id())
                    .append(" đang được xử lý. Shop đang chuẩn bị hàng cho bạn.\n");
            case SHIPPING -> {
                body.append("Đơn hàng #").append(order.id()).append(" đang được giao.\n");
                appendTrackingText(body, order);
            }
            case COMPLETED -> body.append("Đơn hàng #").append(order.id())
                    .append(" đã hoàn tất. Cảm ơn bạn đã mua sắm tại MIN EMBROIDERY.\n")
                    .append("Bạn có thể đánh giá sản phẩm sau khi trải nghiệm.\n");
            case CANCELLED -> {
                body.append("Đơn hàng #").append(order.id()).append(" đã hủy.\n");
                appendRefundWarning(body, order);
            }
        }
        return body.append("\nTrân trọng,\nMIN EMBROIDERY").toString();
    }

    private void appendCreatedText(StringBuilder body, Snapshot order) {
        body.append("Đặt hàng thành công.\n")
                .append("Mã đơn: #").append(order.id()).append('\n')
                .append("Ngày đặt: ").append(formatDate(order.createdAt())).append("\n\nSản phẩm:\n");
        for (Item item : order.items()) {
            body.append("- ").append(item.name()).append(" x").append(item.quantity())
                    .append(" — ").append(money(item.price())).append("/sản phẩm\n");
        }
        body.append("\nTổng tiền hàng: ").append(money(order.itemsTotal())).append('\n')
                .append("Phí vận chuyển: ").append(money(order.shippingFee())).append('\n')
                .append("Tổng thanh toán: ").append(money(order.totalAmount())).append('\n')
                .append("Phương thức thanh toán: ").append(displayPaymentMethod(order.paymentMethod())).append('\n')
                .append("Trạng thái thanh toán: ").append(displayPaymentStatus(order.paymentStatus())).append('\n')
                .append("Địa chỉ giao hàng: ").append(orDash(order.shippingAddress())).append('\n')
                .append("Trạng thái đơn: ").append(orDash(order.orderStatus())).append('\n');
        if ("VIETQR".equalsIgnoreCase(order.paymentMethod()) && "UNCONFIRMED".equals(order.paymentStatus())) {
            body.append("Vui lòng hoàn tất thanh toán VietQR theo hướng dẫn trên website.\n");
        }
    }

    private String htmlBody(Snapshot order, Event event) {
        StringBuilder content = new StringBuilder();
        content.append("<p>Xin chào <strong>").append(escape(order.customerName())).append("</strong>,</p>");
        switch (event) {
            case CREATED -> appendCreatedHtml(content, order);
            case PROCESSING -> content.append("<p>Đơn hàng <strong>#").append(order.id())
                    .append("</strong> đang được xử lý. Shop đang chuẩn bị hàng cho bạn.</p>");
            case SHIPPING -> {
                content.append("<p>Đơn hàng <strong>#").append(order.id()).append("</strong> đang được giao.</p>");
                appendTrackingHtml(content, order);
            }
            case COMPLETED -> content.append("<p>Đơn hàng <strong>#").append(order.id())
                    .append("</strong> đã hoàn tất.</p><p>Cảm ơn bạn đã mua sắm tại MIN EMBROIDERY. ")
                    .append("Bạn có thể đánh giá sản phẩm sau khi trải nghiệm.</p>");
            case CANCELLED -> {
                content.append("<p>Đơn hàng <strong>#").append(order.id()).append("</strong> đã hủy.</p>");
                if ("PAID".equals(order.paymentStatus())) {
                    content.append("<p style=\"padding:12px;background:#fff4e5;color:#7a4600\"><strong>")
                            .append("Thanh toán đã được xác nhận.</strong> Việc hoàn tiền sẽ được shop xử lý riêng.</p>");
                }
            }
        }
        return "<!doctype html><html><body style=\"margin:0;background:#f7f3ef;font-family:Arial,sans-serif;color:#332b27\">"
                + "<div style=\"max-width:640px;margin:0 auto;padding:24px\"><div style=\"background:#fff;border:1px solid #eadfd5;border-radius:12px;overflow:hidden\">"
                + "<div style=\"padding:20px 24px;background:#6f4e37;color:#fff;font-size:20px;font-weight:700\">MIN EMBROIDERY</div>"
                + "<div style=\"padding:24px;line-height:1.6\">" + content
                + "<p>Trân trọng,<br><strong>MIN EMBROIDERY</strong></p></div></div></div></body></html>";
    }

    private void appendCreatedHtml(StringBuilder body, Snapshot order) {
        body.append("<p>Đặt hàng thành công.</p><table style=\"width:100%;border-collapse:collapse\">")
                .append(row("Mã đơn", "#" + order.id()))
                .append(row("Ngày đặt", formatDate(order.createdAt()))).append("</table>")
                .append("<h3>Sản phẩm</h3><table style=\"width:100%;border-collapse:collapse\">");
        for (Item item : order.items()) {
            body.append("<tr><td style=\"padding:8px;border-bottom:1px solid #eee\">")
                    .append(escape(item.name())).append(" × ").append(item.quantity())
                    .append("</td><td style=\"padding:8px;border-bottom:1px solid #eee;text-align:right\">")
                    .append(escape(money(item.price()))).append("/sản phẩm</td></tr>");
        }
        body.append("</table><table style=\"width:100%;border-collapse:collapse;margin-top:16px\">")
                .append(row("Tổng tiền hàng", money(order.itemsTotal())))
                .append(row("Phí vận chuyển", money(order.shippingFee())))
                .append(row("Tổng thanh toán", money(order.totalAmount())))
                .append(row("Phương thức thanh toán", displayPaymentMethod(order.paymentMethod())))
                .append(row("Trạng thái thanh toán", displayPaymentStatus(order.paymentStatus())))
                .append(row("Địa chỉ giao hàng", orDash(order.shippingAddress())))
                .append(row("Trạng thái đơn", orDash(order.orderStatus()))).append("</table>");
        if ("VIETQR".equalsIgnoreCase(order.paymentMethod()) && "UNCONFIRMED".equals(order.paymentStatus())) {
            body.append("<p><strong>Vui lòng hoàn tất thanh toán VietQR theo hướng dẫn trên website.</strong></p>");
        }
    }

    private void appendTrackingText(StringBuilder body, Snapshot order) {
        if (notBlank(order.shippingProvider())) body.append("Nhà vận chuyển: ").append(order.shippingProvider()).append('\n');
        if (notBlank(order.trackingCode())) body.append("Mã vận đơn: ").append(order.trackingCode()).append('\n');
        if (notBlank(order.shippingStatus())) body.append("Trạng thái giao hàng: ").append(order.shippingStatus()).append('\n');
    }

    private void appendTrackingHtml(StringBuilder body, Snapshot order) {
        if (!notBlank(order.shippingProvider()) && !notBlank(order.trackingCode()) && !notBlank(order.shippingStatus())) return;
        body.append("<table style=\"width:100%;border-collapse:collapse\">");
        if (notBlank(order.shippingProvider())) body.append(row("Nhà vận chuyển", order.shippingProvider()));
        if (notBlank(order.trackingCode())) body.append(row("Mã vận đơn", order.trackingCode()));
        if (notBlank(order.shippingStatus())) body.append(row("Trạng thái giao hàng", order.shippingStatus()));
        body.append("</table>");
    }

    private void appendRefundWarning(StringBuilder body, Snapshot order) {
        if ("PAID".equals(order.paymentStatus())) {
            body.append("Thanh toán đã được xác nhận. Việc hoàn tiền sẽ được shop xử lý riêng.\n");
        }
    }

    private String row(String label, String value) {
        return "<tr><td style=\"padding:7px 8px;color:#6b625d;vertical-align:top\">" + escape(label)
                + "</td><td style=\"padding:7px 8px;text-align:right\">" + escape(value) + "</td></tr>";
    }

    private static boolean validEmail(String email) {
        if (!notBlank(email)) return false;
        int at = email.indexOf('@');
        return at > 0 && at == email.lastIndexOf('@') && at < email.length() - 1;
    }

    private static boolean notBlank(String value) {
        return value != null && !value.isBlank();
    }

    private static String firstNonBlank(String first, String second, String fallback) {
        if (notBlank(first)) return first;
        if (notBlank(second)) return second;
        return fallback;
    }

    private static String orDash(String value) {
        return notBlank(value) ? value : "—";
    }

    private static double number(Double value) {
        return value != null ? value : 0D;
    }

    private static String formatDate(LocalDateTime value) {
        return value != null ? DATE_TIME.format(value) : "—";
    }

    private static String money(double value) {
        return NumberFormat.getCurrencyInstance(Locale.of("vi", "VN")).format(value);
    }

    private static String displayPaymentMethod(String value) {
        if ("COD".equalsIgnoreCase(value)) return "Thanh toán khi nhận hàng (COD)";
        if ("VIETQR".equalsIgnoreCase(value)) return "Chuyển khoản VietQR";
        return orDash(value);
    }

    private static String displayPaymentStatus(String value) {
        return switch (orDash(value)) {
            case "PAID" -> "Đã thanh toán";
            case "UNCONFIRMED" -> "Chưa xác nhận";
            case "UNKNOWN" -> "Chưa xác định";
            default -> value;
        };
    }

    private static String escape(String value) {
        if (value == null) return "";
        return value.replace("&", "&amp;").replace("<", "&lt;")
                .replace(">", "&gt;").replace("\"", "&quot;").replace("'", "&#39;");
    }

    private static Long safeOrderId(Order order) {
        return order != null ? order.getId() : null;
    }

    private enum Event { CREATED, PROCESSING, SHIPPING, COMPLETED, CANCELLED }

    private record Item(String name, int quantity, double price) {}

    private record Snapshot(Long id, String recipient, String customerName, LocalDateTime createdAt,
                            List<Item> items, double shippingFee, double totalAmount, String paymentMethod,
                            String paymentStatus, String shippingAddress, String orderStatus,
                            String shippingProvider, String trackingCode, String shippingStatus) {
        double itemsTotal() {
            return items.stream().mapToDouble(item -> item.price() * item.quantity()).sum();
        }
    }
}
