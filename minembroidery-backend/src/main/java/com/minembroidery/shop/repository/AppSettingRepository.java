package com.minembroidery.shop.repository;

import com.minembroidery.shop.entity.AppSetting;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AppSettingRepository extends JpaRepository<AppSetting, String> { }
