package com.minembroidery.shop.repository;

import com.minembroidery.shop.entity.Category;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface CategoryRepository extends JpaRepository<Category, Long> {
    List<Category> findByParentIsNull();       // danh mục gốc (cha)
    List<Category> findByParentId(Long parentId); // danh mục con
    boolean existsByParentId(Long parentId);
}