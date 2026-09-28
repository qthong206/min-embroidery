package com.minembroidery.shop.service;

import com.minembroidery.shop.exception.ProductException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.core.io.UrlResource;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class ProductImageStorageService {

    static final long MAX_FILE_SIZE = 5L * 1024 * 1024;
    private static final Map<String, String> EXTENSIONS = Map.of(
            "image/jpeg", "jpg",
            "image/png", "png",
            "image/webp", "webp"
    );

    private final Path uploadDirectory;

    public ProductImageStorageService(
            @Value("${product.image.upload-dir:./uploads/product-images}") String uploadDirectory) {
        this.uploadDirectory = Path.of(uploadDirectory).toAbsolutePath().normalize();
    }

    public List<String> storeAll(List<MultipartFile> files) {
        if (files == null || files.isEmpty()) {
            throw invalid("Vui lòng chọn ít nhất một ảnh.");
        }

        files.forEach(this::validate);

        try {
            Files.createDirectories(uploadDirectory);
        } catch (IOException ex) {
            throw new ProductException(500, "IMAGE_STORAGE_ERROR", "Không thể chuẩn bị nơi lưu ảnh sản phẩm.");
        }

        List<String> urls = new ArrayList<>();
        for (MultipartFile file : files) {
            urls.add(store(file));
        }
        return urls;
    }

    public Resource load(String filename) {
        if (filename == null || !filename.matches("[0-9a-fA-F-]{36}\\.(jpg|png|webp)")) {
            throw new ProductException(404, "IMAGE_NOT_FOUND", "Không tìm thấy ảnh sản phẩm.");
        }
        Path resolved = uploadDirectory.resolve(filename).normalize();
        if (!resolved.getParent().equals(uploadDirectory) || !Files.isRegularFile(resolved)) {
            throw new ProductException(404, "IMAGE_NOT_FOUND", "Không tìm thấy ảnh sản phẩm.");
        }
        try {
            return new UrlResource(resolved.toUri());
        } catch (IOException ex) {
            throw new ProductException(404, "IMAGE_NOT_FOUND", "Không tìm thấy ảnh sản phẩm.");
        }
    }

    public String contentType(String filename) {
        if (filename.endsWith(".jpg")) return "image/jpeg";
        if (filename.endsWith(".png")) return "image/png";
        if (filename.endsWith(".webp")) return "image/webp";
        return "application/octet-stream";
    }

    private String store(MultipartFile file) {
        String contentType = file.getContentType();
        String extension = EXTENSIONS.get(contentType);

        try {
            String filename = UUID.randomUUID() + "." + extension;
            Path destination = uploadDirectory.resolve(filename).normalize();
            if (!destination.getParent().equals(uploadDirectory)) {
                throw invalid("Tên tệp ảnh không hợp lệ.");
            }
            try (var input = file.getInputStream()) {
                Files.copy(input, destination, StandardCopyOption.REPLACE_EXISTING);
            }
            return "/api/product-images/" + filename;
        } catch (ProductException ex) {
            throw ex;
        } catch (IOException ex) {
            throw new ProductException(500, "IMAGE_STORAGE_ERROR", "Không thể lưu ảnh sản phẩm.");
        }
    }

    private void validate(MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw invalid("Tệp ảnh không được để trống.");
        }
        if (file.getSize() > MAX_FILE_SIZE) {
            throw new ProductException(413, "IMAGE_TOO_LARGE", "Mỗi ảnh sản phẩm không được vượt quá 5MB.");
        }
        String contentType = file.getContentType();
        if (contentType == null || !EXTENSIONS.containsKey(contentType)) {
            throw invalid("Chỉ chấp nhận ảnh JPG, PNG hoặc WEBP.");
        }
        try {
            byte[] signature = file.getInputStream().readNBytes(12);
            if (!matchesSignature(contentType, signature)) {
                throw invalid("Nội dung tệp không khớp định dạng ảnh JPG, PNG hoặc WEBP.");
            }
        } catch (ProductException ex) {
            throw ex;
        } catch (IOException ex) {
            throw invalid("Không thể đọc nội dung tệp ảnh.");
        }
    }

    private boolean matchesSignature(String contentType, byte[] bytes) {
        return switch (contentType) {
            case "image/jpeg" -> bytes.length >= 3
                    && unsigned(bytes[0]) == 0xFF && unsigned(bytes[1]) == 0xD8 && unsigned(bytes[2]) == 0xFF;
            case "image/png" -> bytes.length >= 8
                    && unsigned(bytes[0]) == 0x89 && bytes[1] == 0x50 && bytes[2] == 0x4E && bytes[3] == 0x47
                    && bytes[4] == 0x0D && bytes[5] == 0x0A && bytes[6] == 0x1A && bytes[7] == 0x0A;
            case "image/webp" -> bytes.length >= 12
                    && bytes[0] == 'R' && bytes[1] == 'I' && bytes[2] == 'F' && bytes[3] == 'F'
                    && bytes[8] == 'W' && bytes[9] == 'E' && bytes[10] == 'B' && bytes[11] == 'P';
            default -> false;
        };
    }

    private int unsigned(byte value) {
        return value & 0xFF;
    }

    private ProductException invalid(String message) {
        return new ProductException(400, "INVALID_IMAGE", message);
    }
}
