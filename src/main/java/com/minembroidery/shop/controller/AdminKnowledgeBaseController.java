package com.minembroidery.shop.controller;

import com.minembroidery.shop.service.AdminKnowledgeBaseService;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/admin/ai/knowledge-base")
public class AdminKnowledgeBaseController {
    private final AdminKnowledgeBaseService service;
    public AdminKnowledgeBaseController(AdminKnowledgeBaseService service) { this.service = service; }

    @GetMapping public AdminKnowledgeBaseService.FaqPage list(@RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "10") int size) { return service.list(page, size); }
    @GetMapping("/{id}") public AdminKnowledgeBaseService.FaqView get(@PathVariable Long id) { return service.get(id); }
    @PostMapping @ResponseStatus(HttpStatus.CREATED) public AdminKnowledgeBaseService.FaqView create(@RequestBody AdminKnowledgeBaseService.FaqInput input) { return service.create(input); }
    @PutMapping("/{id}") public AdminKnowledgeBaseService.FaqView update(@PathVariable Long id, @RequestBody AdminKnowledgeBaseService.FaqInput input) { return service.update(id, input); }
    @PatchMapping("/{id}/active") public AdminKnowledgeBaseService.FaqView active(@PathVariable Long id, @RequestBody ActiveInput input) { return service.setActive(id, input.isActive()); }
    @DeleteMapping("/{id}") @ResponseStatus(HttpStatus.NO_CONTENT) public void delete(@PathVariable Long id) { service.delete(id); }
    public record ActiveInput(Boolean isActive) { }
}
