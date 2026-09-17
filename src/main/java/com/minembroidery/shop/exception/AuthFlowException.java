package com.minembroidery.shop.exception;
import java.util.Map;
public class AuthFlowException extends RuntimeException {
    private final int status;
    private final String code;
    private final Map<String,String> fields;
    private final long retryAfter;
    public AuthFlowException(int status, String code, String message) { this(status,code,message,Map.of(),0); }
    public AuthFlowException(int status, String code, String message, Map<String,String> fields, long retryAfter) {
        super(message);this.status=status;this.code=code;this.fields=Map.copyOf(fields);this.retryAfter=retryAfter;
    }
    public int getStatus(){return status;}
    public String getCode(){return code;}
    public Map<String,String> getFields(){return fields;}
    public long getRetryAfter(){return retryAfter;}
}
