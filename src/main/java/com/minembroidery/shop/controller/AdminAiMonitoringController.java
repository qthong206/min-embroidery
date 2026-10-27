package com.minembroidery.shop.controller;

import com.minembroidery.shop.dto.AdminAiMonitoringResponse;
import com.minembroidery.shop.service.AdminAiMonitoringService;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/admin/ai")
public class AdminAiMonitoringController {
    private final AdminAiMonitoringService service;

    public AdminAiMonitoringController(AdminAiMonitoringService service) {
        this.service = service;
    }

    @GetMapping("/overview")
    public AdminAiMonitoringResponse.Overview overview() {
        return service.overview();
    }

    @GetMapping("/conversations")
    public AdminAiMonitoringResponse.ConversationPage conversations(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(required = false) String search) {
        int safeSize = Math.min(Math.max(size, 1), 50);
        int safePage = Math.max(page, 0);
        return service.searchConversations(safePage, safeSize, search);
    }

    @GetMapping("/conversations/{id}")
    public AdminAiMonitoringResponse.ConversationDetail conversation(@PathVariable Long id) {
        return service.conversation(id);
    }
}
