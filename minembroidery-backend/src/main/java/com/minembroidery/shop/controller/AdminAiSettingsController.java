package com.minembroidery.shop.controller;

import com.minembroidery.shop.service.ChatbotSettingsService;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/admin/ai/settings")
public class AdminAiSettingsController {
    private final ChatbotSettingsService service;

    public AdminAiSettingsController(ChatbotSettingsService service) { this.service = service; }

    @GetMapping
    public ChatbotSettingsService.SettingsView get() { return service.get(); }

    @PutMapping
    public ChatbotSettingsService.SettingsView update(@RequestBody UpdateSettings request) {
        return service.setEnabled(request.enabled());
    }

    public record UpdateSettings(boolean enabled) { }
}
