package com.minembroidery.shop.exception;

import com.minembroidery.shop.dto.ApiErrorResponse;
import com.google.firebase.auth.FirebaseAuthException;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.AuthenticationException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.HttpMediaTypeNotAcceptableException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.servlet.resource.NoResourceFoundException;
import java.util.LinkedHashMap;

@RestControllerAdvice
public class GlobalExceptionHandler {
    @ExceptionHandler(AuthFlowException.class)
    public ResponseEntity<ApiErrorResponse> authFlow(AuthFlowException ex) {
        var response=ResponseEntity.status(ex.getStatus()).header("Cache-Control", "no-store");
        if(ex.getStatus()==401) response.header("WWW-Authenticate", "Bearer");
        if(ex.getRetryAfter()>0) response.header("Retry-After",Long.toString(ex.getRetryAfter()));
        return response.body(new ApiErrorResponse(ex.getCode(),ex.getMessage(),ex.getFields()));
    }

    @ExceptionHandler(CartException.class)
    public ResponseEntity<ApiErrorResponse> cart(CartException ex) {
        return ResponseEntity.status(ex.getStatus())
                .body(ApiErrorResponse.of(ex.getCode(), ex.getMessage()));
    }

    @ExceptionHandler(ShippingException.class)
    public ResponseEntity<ApiErrorResponse> shipping(ShippingException ex) {
        return ResponseEntity.status(ex.getStatus())
                .body(ApiErrorResponse.of(ex.getCode(), ex.getMessage()));
    }

    @ExceptionHandler(OrderException.class)
    public ResponseEntity<ApiErrorResponse> order(OrderException ex) {
        return ResponseEntity.status(ex.getStatus())
                .body(ApiErrorResponse.of(ex.getCode(), ex.getMessage()));
    }

    @ExceptionHandler(CategoryException.class)
    public ResponseEntity<ApiErrorResponse> category(CategoryException ex) {
        return ResponseEntity.status(ex.getStatus())
                .body(ApiErrorResponse.of(ex.getCode(), ex.getMessage()));
    }

    @ExceptionHandler(SizeOptionException.class)
    public ResponseEntity<ApiErrorResponse> sizeOption(SizeOptionException ex) {
        return ResponseEntity.status(ex.getStatus())
                .body(ApiErrorResponse.of(ex.getCode(), ex.getMessage()));
    }

    @ExceptionHandler(ProductException.class)
    public ResponseEntity<ApiErrorResponse> product(ProductException ex) {
        return ResponseEntity.status(ex.getStatus())
                .body(ApiErrorResponse.of(ex.getCode(), ex.getMessage()));
    }

    @ExceptionHandler(ChatbotException.class)
    public ResponseEntity<ApiErrorResponse> chatbot(ChatbotException ex) {
        return ResponseEntity.status(ex.getStatus())
                .body(ApiErrorResponse.of(ex.getCode(), ex.getMessage()));
    }

    @ExceptionHandler(ReviewException.class)
    public ResponseEntity<ApiErrorResponse> review(ReviewException ex) {
        return ResponseEntity.status(ex.getStatus())
                .body(ApiErrorResponse.of(ex.getCode(), ex.getMessage()));
    }

    @ExceptionHandler(CustomerException.class)
    public ResponseEntity<ApiErrorResponse> customer(CustomerException ex) {
        return ResponseEntity.status(ex.getStatus())
                .body(ApiErrorResponse.of(ex.getCode(), ex.getMessage()));
    }

    @ExceptionHandler(ExpenseException.class)
    public ResponseEntity<ApiErrorResponse> expense(ExpenseException ex) {
        return ResponseEntity.status(ex.getStatus())
                .body(ApiErrorResponse.of(ex.getCode(), ex.getMessage()));
    }

    @ExceptionHandler(DashboardException.class)
    public ResponseEntity<ApiErrorResponse> dashboard(DashboardException ex) {
        return ResponseEntity.status(ex.getStatus())
                .body(ApiErrorResponse.of(ex.getCode(), ex.getMessage()));
    }

    @ExceptionHandler(NoResourceFoundException.class)
    public ResponseEntity<ApiErrorResponse> notFound(NoResourceFoundException ex) {
        return error(404, "NOT_FOUND", "Không tìm thấy tài nguyên.");
    }

    @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
    public ResponseEntity<ApiErrorResponse> method(HttpRequestMethodNotSupportedException ex) {
        return error(405, "METHOD_NOT_ALLOWED", "Phương thức không được hỗ trợ.");
    }

    @ExceptionHandler(HttpMediaTypeNotSupportedException.class)
    public ResponseEntity<ApiErrorResponse> media(HttpMediaTypeNotSupportedException ex) {
        return error(415, "UNSUPPORTED_MEDIA_TYPE", "Định dạng dữ liệu không được hỗ trợ.");
    }

    @ExceptionHandler(HttpMediaTypeNotAcceptableException.class)
    public ResponseEntity<ApiErrorResponse> accept(HttpMediaTypeNotAcceptableException ex) {
        return error(406, "NOT_ACCEPTABLE", "Định dạng phản hồi không được hỗ trợ.");
    }
    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ApiErrorResponse> validation(MethodArgumentNotValidException ex) {
        var fields = new LinkedHashMap<String, String>();
        ex.getBindingResult().getFieldErrors().forEach(e ->
                fields.putIfAbsent(e.getField(), e.getDefaultMessage() != null && !e.getDefaultMessage().isBlank()
                        ? e.getDefaultMessage() : "Giá trị không hợp lệ."));
        return ResponseEntity.badRequest().body(new ApiErrorResponse(
                "VALIDATION_ERROR", "Dữ liệu không hợp lệ.", fields));
    }

    @ExceptionHandler({HttpMessageNotReadableException.class, MissingServletRequestParameterException.class,
            MethodArgumentTypeMismatchException.class})
    public ResponseEntity<ApiErrorResponse> malformed(Exception ex) {
        return error(400, "VALIDATION_ERROR", "Dữ liệu không hợp lệ.");
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<ApiErrorResponse> invalidArgument(IllegalArgumentException ex) {
        // Legacy services use this exception for multiple cases. Never echo raw exception messages.
        return error(400, "INVALID_REQUEST", "Yêu cầu không hợp lệ.");
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public ResponseEntity<ApiErrorResponse> uploadTooLarge(MaxUploadSizeExceededException ex) {
        return error(413, "IMAGE_TOO_LARGE", "Mỗi ảnh sản phẩm không được vượt quá 5MB.");
    }

    @ExceptionHandler(AuthenticationException.class)
    public ResponseEntity<ApiErrorResponse> unauthenticated(AuthenticationException ex) {
        return error(401, "UNAUTHENTICATED", "Vui lòng đăng nhập.");
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<ApiErrorResponse> forbidden(AccessDeniedException ex) {
        return error(403, "ACCESS_DENIED", "Bạn không có quyền thực hiện thao tác này.");
    }

    @ExceptionHandler(FirebaseAuthException.class)
    public ResponseEntity<ApiErrorResponse> firebase(FirebaseAuthException ex) {
        String code = String.valueOf(ex.getAuthErrorCode());
        if (code.equals("EXPIRED_ID_TOKEN") || code.equals("INVALID_ID_TOKEN") || code.equals("REVOKED_ID_TOKEN")) {
            return error(401, "FIREBASE_TOKEN_INVALID", "Thông tin đăng nhập Google không hợp lệ.");
        }
        if (code.equals("USER_DISABLED")) return error(403, "ACCOUNT_DISABLED", "Tài khoản đã bị vô hiệu hóa.");
        return error(503, "IDENTITY_PROVIDER_UNAVAILABLE", "Dịch vụ đăng nhập tạm thời không khả dụng.");
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ApiErrorResponse> unexpected(Exception ex) {
        // No exception payloads: upstream exceptions may contain credentials or tokens.
        return error(500, "INTERNAL_ERROR", "Không thể xử lý yêu cầu lúc này.");
    }

    private ResponseEntity<ApiErrorResponse> error(int status, String code, String message) {
        return ResponseEntity.status(status).body(ApiErrorResponse.of(code, message));
    }
}
