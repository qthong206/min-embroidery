package com.minembroidery.shop.service;

import com.minembroidery.shop.entity.AppSetting;
import com.minembroidery.shop.repository.AppSettingRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.LocalDateTime;

@Service
public class ChatbotSettingsService {
    private static final String ENABLED_KEY = "chatbot.enabled";
    private final AppSettingRepository settings;

    public ChatbotSettingsService(AppSettingRepository settings) { this.settings = settings; }

    @Transactional(readOnly = true)
    public boolean isEnabled() {
        return settings.findById(ENABLED_KEY).map(setting -> Boolean.parseBoolean(setting.getSettingValue())).orElse(true);
    }

    @Transactional(readOnly = true)
    public SettingsView get() { return new SettingsView(isEnabled()); }

    @Transactional
    public SettingsView setEnabled(boolean enabled) {
        AppSetting setting = settings.findById(ENABLED_KEY).orElseGet(AppSetting::new);
        setting.setSettingKey(ENABLED_KEY);
        setting.setSettingValue(Boolean.toString(enabled));
        setting.setUpdatedAt(LocalDateTime.now());
        settings.save(setting);
        return new SettingsView(enabled);
    }

    public record SettingsView(boolean enabled) { }
}
