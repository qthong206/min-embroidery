package com.minembroidery.shop.repository;

import com.minembroidery.shop.entity.SizeOption;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface SizeOptionRepository extends JpaRepository<SizeOption, Long> {
    List<SizeOption> findAllByOrderByCategoryNameAscNameAsc();
    List<SizeOption> findByCategoryIdOrderByNameAsc(Long categoryId);
    boolean existsByCategoryId(Long categoryId);
    boolean existsByCategoryIdAndNameIgnoreCase(Long categoryId, String name);
    boolean existsByCategoryIdAndNameIgnoreCaseAndIdNot(Long categoryId, String name, Long id);
}
