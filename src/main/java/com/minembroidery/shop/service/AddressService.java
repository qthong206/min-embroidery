package com.minembroidery.shop.service;

import com.minembroidery.shop.dto.AddressRequest;
import com.minembroidery.shop.dto.AddressResponse;
import com.minembroidery.shop.entity.Address;
import com.minembroidery.shop.entity.User;
import com.minembroidery.shop.repository.AddressRepository;
import com.minembroidery.shop.repository.UserRepository;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class AddressService {

    private final AddressRepository addressRepository;
    private final UserRepository userRepository;

    public AddressService(AddressRepository addressRepository, UserRepository userRepository) {
        this.addressRepository = addressRepository;
        this.userRepository = userRepository;
    }

    public List<AddressResponse> getMyAddresses(Long userId) {
        return addressRepository.findByUserId(userId).stream()
                .map(this::toResponse)
                .toList();
    }

    public AddressResponse create(Long userId, AddressRequest request) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy user"));

        Address address = new Address();
        address.setUser(user);
        applyRequest(address, request);

        // Nếu đây là địa chỉ đầu tiên, tự động đặt làm mặc định
        boolean isFirst = addressRepository.findByUserId(userId).isEmpty();
        if (isFirst) {
            address.setIsDefault(true);
        }

        if (Boolean.TRUE.equals(request.getIsDefault())) {
            clearOtherDefaults(userId);
            address.setIsDefault(true);
        }

        return toResponse(addressRepository.save(address));
    }

    public AddressResponse update(Long userId, Long addressId, AddressRequest request) {
        Address address = getOwnedAddress(userId, addressId);
        applyRequest(address, request);

        if (Boolean.TRUE.equals(request.getIsDefault())) {
            clearOtherDefaults(userId);
            address.setIsDefault(true);
        }

        return toResponse(addressRepository.save(address));
    }

    public void delete(Long userId, Long addressId) {
        Address address = getOwnedAddress(userId, addressId);
        addressRepository.delete(address);
    }

    public AddressResponse setDefault(Long userId, Long addressId) {
        Address address = getOwnedAddress(userId, addressId);
        clearOtherDefaults(userId);
        address.setIsDefault(true);
        return toResponse(addressRepository.save(address));
    }

    // Đảm bảo địa chỉ thuộc đúng user đang gọi API — chặn user A sửa địa chỉ của user B
    private Address getOwnedAddress(Long userId, Long addressId) {
        Address address = addressRepository.findById(addressId)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy địa chỉ"));
        if (!address.getUser().getId().equals(userId)) {
            throw new IllegalArgumentException("Bạn không có quyền thao tác địa chỉ này");
        }
        return address;
    }

    private void clearOtherDefaults(Long userId) {
        addressRepository.findByUserId(userId).forEach(a -> {
            if (Boolean.TRUE.equals(a.getIsDefault())) {
                a.setIsDefault(false);
                addressRepository.save(a);
            }
        });
    }

    private void applyRequest(Address address, AddressRequest request) {
        address.setCustomerName(request.getCustomerName());
        address.setPhone(request.getPhone());
        address.setProvince(request.getProvince());
        address.setDistrict(request.getDistrict());
        address.setWard(request.getWard());
        address.setDetailAddress(request.getDetailAddress());
    }

    private AddressResponse toResponse(Address a) {
        return new AddressResponse(
                a.getId(), a.getCustomerName(), a.getPhone(), a.getProvince(),
                a.getDistrict(), a.getWard(), a.getDetailAddress(), a.getIsDefault()
        );
    }
}