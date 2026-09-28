package com.minembroidery.shop.controller;

import com.minembroidery.shop.dto.AdminAiMonitoringResponse;
import com.minembroidery.shop.service.AdminAiMonitoringService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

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

    @GetMapping("/conversations/{id}")
    public AdminAiMonitoringResponse.ConversationDetail conversation(@PathVariable Long id) {
        return service.conversation(id);
    }
}
