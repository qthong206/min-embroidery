package com.minembroidery.shop.dto;

/** Presence flags distinguish omitted fields from explicit JSON null. */
public class UpdateProfileRequest extends StrictAuthRequest {
    private boolean fullNamePresent;
    private boolean phonePresent;
    private String fullName;
    private String phone;
    public boolean hasFullName() { return fullNamePresent; }
    public boolean hasPhone() { return phonePresent; }
    public String getFullName() { return fullName; }
    public String getPhone() { return phone; }
    public void setFullName(Object value) {
        if(value!=null && !(value instanceof String)) throw new IllegalArgumentException("Invalid profile field type");
        String fullName=(String)value;
        this.fullNamePresent=true;this.fullName=fullName==null?null:fullName.trim();
    }
    public void setPhone(Object value) {
        if(value!=null && !(value instanceof String)) throw new IllegalArgumentException("Invalid profile field type");
        String phone=(String)value;
        this.phonePresent=true;this.phone=phone==null?null:phone.trim();
    }
}
