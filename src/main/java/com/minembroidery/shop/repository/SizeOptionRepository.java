package com.minembroidery.shop.repository;

import com.minembroidery.shop.entity.SizeOption;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface SizeOptionRepository extends JpaRepository<SizeOption, Long> {
    List<SizeOption> findByProductType(String productType);
}