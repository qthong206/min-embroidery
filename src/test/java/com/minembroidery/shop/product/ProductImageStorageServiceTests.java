package com.minembroidery.shop.product;

import com.minembroidery.shop.exception.ProductException;
import com.minembroidery.shop.service.ProductImageStorageService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.mock.web.MockMultipartFile;

import java.nio.file.Path;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ProductImageStorageServiceTests {

    @TempDir Path tempDir;

    @Test
    void storesMultipleValidImagesWithGeneratedNames() {
        ProductImageStorageService service = new ProductImageStorageService(tempDir.toString());
        var jpeg = new MockMultipartFile("files", "same-name.jpg", "image/jpeg",
                new byte[] {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, 1});
        var png = new MockMultipartFile("files", "same-name.png", "image/png",
                new byte[] {(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 1});

        List<String> urls = service.storeAll(List.of(jpeg, png));

        assertThat(urls).hasSize(2).doesNotHaveDuplicates();
        assertThat(urls.get(0)).matches("/api/product-images/[0-9a-f-]{36}\\.jpg");
        assertThat(urls.get(1)).matches("/api/product-images/[0-9a-f-]{36}\\.png");
        assertThat(tempDir.resolve(urls.get(0).substring(urls.get(0).lastIndexOf('/') + 1))).exists();
    }

    @Test
    void rejectsUnsupportedMimeAndSpoofedImage() {
        ProductImageStorageService service = new ProductImageStorageService(tempDir.toString());
        var text = new MockMultipartFile("files", "note.txt", "text/plain", "hello".getBytes());
        var spoofed = new MockMultipartFile("files", "fake.webp", "image/webp", "MZ executable".getBytes());

        assertThatThrownBy(() -> service.storeAll(List.of(text)))
                .isInstanceOf(ProductException.class)
                .extracting("code").isEqualTo("INVALID_IMAGE");
        assertThatThrownBy(() -> service.storeAll(List.of(spoofed)))
                .isInstanceOf(ProductException.class)
                .extracting("code").isEqualTo("INVALID_IMAGE");
    }

    @Test
    void rejectsFilesLargerThanFiveMegabytes() {
        ProductImageStorageService service = new ProductImageStorageService(tempDir.toString());
        var oversized = new MockMultipartFile("files", "large.jpg", "image/jpeg", new byte[5 * 1024 * 1024 + 1]);

        assertThatThrownBy(() -> service.storeAll(List.of(oversized)))
                .isInstanceOf(ProductException.class)
                .extracting("code").isEqualTo("IMAGE_TOO_LARGE");
    }
}
