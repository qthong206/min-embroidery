package com.minembroidery.shop.dto;
import com.fasterxml.jackson.annotation.JsonAnySetter;
public abstract class StrictAuthRequest {
    @JsonAnySetter
    public void rejectUnknown(String name, Object value) {
        throw new IllegalArgumentException("Unknown authentication request field");
    }
}
