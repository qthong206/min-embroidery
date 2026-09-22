package com.minembroidery.shop.order;

import com.minembroidery.shop.entity.Order;
import com.minembroidery.shop.entity.OrderItem;
import com.minembroidery.shop.entity.Product;
import com.minembroidery.shop.entity.User;
import com.minembroidery.shop.service.OrderEmailService;
import jakarta.mail.BodyPart;
import jakarta.mail.Multipart;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.mail.MailSendException;
import org.springframework.mail.javamail.JavaMailSender;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Properties;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.Mockito.*;

class OrderEmailServiceTests {
    private ObjectProvider<JavaMailSender> provider;
    private JavaMailSender sender;
    private OrderEmailService service;

    @BeforeEach
    void setUp() {
        provider = mock(ObjectProvider.class);
        sender = mock(JavaMailSender.class);
        when(provider.getIfAvailable()).thenReturn(sender);
        when(sender.createMimeMessage()).thenAnswer(ignored ->
                new MimeMessage(Session.getInstance(new Properties())));
        service = new OrderEmailService(provider, true, "noreply@example.test");
    }

    @Test
    void orderCreatedEmailContainsRecipientOrderTotalsPaymentAndEscapedCustomerData() throws Exception {
        Order order = order(Order.PaymentStatus.UNCONFIRMED);
        order.setCustomerName("Lan <script>alert(1)</script>");
        order.getItems().getFirst().getProduct().setName("Khăn <b>thêu</b>");

        service.sendOrderCreated(order);

        MimeMessage message = sentMessage();
        String content = allContent(message);
        String html = htmlContent(message.getContent());
        assertThat(message.getAllRecipients()[0].toString()).isEqualTo("customer@example.test");
        assertThat(message.getSubject()).isEqualTo("MIN EMBROIDERY - Xác nhận đơn hàng #42");
        assertThat(content).contains("#42", "330.000", "COD", "Chưa xác nhận", "12 Hàng Bông");
        assertThat(html).contains("&lt;script&gt;", "&lt;b&gt;thêu&lt;/b&gt;")
                .doesNotContain("<script>alert(1)</script>");
    }

    @Test
    void processingShippingAndCompletedUseDistinctSubjectsAndTrackingContent() throws Exception {
        Order order = order(Order.PaymentStatus.UNCONFIRMED);
        order.setShippingProvider("GHTK");
        order.setTrackingCode("GHTK-TRACK-42");
        order.setShippingStatus(Order.ShippingStatus.IN_TRANSIT);

        service.sendOrderProcessing(order);
        service.sendOrderShipping(order);
        service.sendOrderCompleted(order);

        ArgumentCaptor<MimeMessage> sent = ArgumentCaptor.forClass(MimeMessage.class);
        verify(sender, times(3)).send(sent.capture());
        assertThat(sent.getAllValues()).extracting(message -> {
            try { return message.getSubject(); } catch (Exception exception) { throw new AssertionError(exception); }
        }).containsExactly(
                "MIN EMBROIDERY - Đơn hàng #42 đang được xử lý",
                "MIN EMBROIDERY - Đơn hàng #42 đang được giao",
                "MIN EMBROIDERY - Đơn hàng #42 đã hoàn tất");
        assertThat(allContent(sent.getAllValues().get(1)))
                .contains("GHTK", "GHTK-TRACK-42", "IN_TRANSIT");
    }

    @Test
    void cancelledPaidEmailContainsManualRefundWarning() throws Exception {
        service.sendOrderCancelled(order(Order.PaymentStatus.PAID));

        MimeMessage message = sentMessage();
        assertThat(message.getSubject()).contains("đã hủy");
        assertThat(allContent(message)).contains(
                "Thanh toán đã được xác nhận", "Việc hoàn tiền sẽ được shop xử lý riêng");
    }

    @Test
    void smtpFailureIsSwallowedSoBusinessOperationCanRemainSuccessful() {
        doThrow(new MailSendException("provider details must not escape")).when(sender).send(any(MimeMessage.class));

        assertThatCode(() -> service.sendOrderCreated(order(Order.PaymentStatus.UNCONFIRMED)))
                .doesNotThrowAnyException();
    }

    @Test
    void disabledMissingOrInvalidConfigurationNeverAttemptsDelivery() {
        new OrderEmailService(provider, false, "noreply@example.test")
                .sendOrderCreated(order(Order.PaymentStatus.UNCONFIRMED));
        new OrderEmailService(provider, true, "")
                .sendOrderCreated(order(Order.PaymentStatus.UNCONFIRMED));
        Order invalidRecipient = order(Order.PaymentStatus.UNCONFIRMED);
        invalidRecipient.getUser().setEmail("invalid-address");
        service.sendOrderCreated(invalidRecipient);

        verifyNoInteractions(provider);
        verifyNoInteractions(sender);
    }

    private MimeMessage sentMessage() {
        ArgumentCaptor<MimeMessage> sent = ArgumentCaptor.forClass(MimeMessage.class);
        verify(sender).send(sent.capture());
        return sent.getValue();
    }

    private static String allContent(MimeMessage message) throws Exception {
        message.saveChanges();
        return contentOf(message.getContent());
    }

    private static String contentOf(Object content) throws Exception {
        if (content instanceof String text) return text;
        if (content instanceof Multipart multipart) {
            StringBuilder result = new StringBuilder();
            for (int index = 0; index < multipart.getCount(); index++) {
                BodyPart part = multipart.getBodyPart(index);
                result.append(contentOf(part.getContent()));
            }
            return result.toString();
        }
        return String.valueOf(content);
    }

    private static String htmlContent(Object content) throws Exception {
        if (content instanceof Multipart multipart) {
            for (int index = 0; index < multipart.getCount(); index++) {
                BodyPart part = multipart.getBodyPart(index);
                if (part.isMimeType("text/html")) return String.valueOf(part.getContent());
                String nested = htmlContent(part.getContent());
                if (!nested.isEmpty()) return nested;
            }
        }
        return "";
    }

    private static Order order(Order.PaymentStatus paymentStatus) {
        User user = new User();
        user.setFullName("Lan");
        user.setEmail("customer@example.test");

        Product product = new Product();
        product.setName("Khăn thêu");

        Order order = new Order();
        order.setId(42L);
        order.setUser(user);
        order.setCustomerName("Lan");
        order.setCreatedAt(LocalDateTime.of(2026, 9, 22, 9, 30));
        order.setShippingAddress("12 Hàng Bông, Hà Nội");
        order.setPaymentMethod("COD");
        order.setPaymentStatus(paymentStatus);
        order.setStatus("PENDING");
        order.setShippingFee(30_000D);
        order.setTotalAmount(330_000D);

        OrderItem item = new OrderItem();
        item.setOrder(order);
        item.setProduct(product);
        item.setQuantity(2);
        item.setPrice(150_000D);
        order.setItems(List.of(item));
        return order;
    }
}
