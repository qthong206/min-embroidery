package com.minembroidery.shop.service;

import com.minembroidery.shop.dto.UpdateProfileRequest;
import com.minembroidery.shop.dto.UserProfileResponse;
import com.minembroidery.shop.entity.User;
import com.minembroidery.shop.exception.AuthFlowException;
import com.minembroidery.shop.repository.AuthUserRepository;
import com.minembroidery.shop.repository.UserRepository;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.*;
import java.util.LinkedHashMap;

@Service @Profile("auth-mvp")
public class UserProfileService {
    private final UserRepository users;
    private final AuthUserRepository authUsers;
    private final Clock clock;
    public UserProfileService(UserRepository users, AuthUserRepository authUsers, Clock clock) {
        this.users=users;this.authUsers=authUsers;this.clock=clock;
    }
    @Transactional(readOnly=true)
    public UserProfileResponse get(Long id) { return response(load(id)); }

    @Transactional
    public UserProfileResponse update(Long id, UpdateProfileRequest request) {
        var errors=new LinkedHashMap<String,String>();
        if (!request.hasFullName() && !request.hasPhone()) errors.put("body","Cần có ít nhất một trường cập nhật.");
        String name=request.getFullName();String phone=request.getPhone();
        if (request.hasFullName() && (name==null || name.isBlank() || name.codePointCount(0,name.length())>255))
            errors.put("fullName","Họ tên không được trống và tối đa 255 ký tự.");
        if (request.hasPhone() && phone!=null && !phone.matches("\\+?[0-9]{8,15}"))
            errors.put("phone","Số điện thoại cần 8–15 chữ số, có thể bắt đầu bằng dấu +.");
        if (!errors.isEmpty()) throw new AuthFlowException(400,"VALIDATION_ERROR","Dữ liệu không hợp lệ.",errors,0);
        int updated=authUsers.updateProfile(id,request.hasFullName(),name,request.hasPhone(),phone,
                LocalDateTime.ofInstant(clock.instant(),ZoneOffset.UTC));
        if (updated!=1) throw missingIdentity();
        return response(load(id));
    }
    private User load(Long id) { return users.findById(id).orElseThrow(this::missingIdentity); }
    private AuthFlowException missingIdentity() {
        return new AuthFlowException(401,"TOKEN_INVALID","Thông tin đăng nhập không hợp lệ.");
    }
    private UserProfileResponse response(User u) {
        return new UserProfileResponse(u.getId(),u.getFullName(),u.getEmail(),u.getPhone(),u.getAvatar(),
                u.getRole().name(),u.getAuthProvider().name(),u.getEmailVerifiedAt()!=null);
    }
}
