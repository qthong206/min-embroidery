package com.minembroidery.shop.service;

import com.minembroidery.shop.entity.ChatbotKnowledgeBase;
import com.minembroidery.shop.exception.ChatbotException;
import com.minembroidery.shop.repository.ChatbotKnowledgeBaseRepository;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.LocalDateTime;
import java.util.List;

@Service
@Transactional
public class AdminKnowledgeBaseService {
    private final ChatbotKnowledgeBaseRepository repository;
    public AdminKnowledgeBaseService(ChatbotKnowledgeBaseRepository repository) { this.repository = repository; }

    @Transactional(readOnly = true)
    public FaqPage list(int page, int size) {
        var result = repository.findAll(PageRequest.of(Math.max(0, page), Math.max(1, Math.min(size, 50)), Sort.by(Sort.Direction.DESC, "id")));
        return new FaqPage(result.getContent().stream().map(this::view).toList(), result.getNumber(), result.getSize(), result.getTotalElements(), result.getTotalPages());
    }

    @Transactional(readOnly = true)
    public FaqView get(Long id) { return view(find(id)); }

    public FaqView create(FaqInput input) { return save(new ChatbotKnowledgeBase(), input); }
    public FaqView update(Long id, FaqInput input) { return save(find(id), input); }

    public FaqView setActive(Long id, Boolean active) {
        if (active == null) throw invalid("Trạng thái không được để trống.");
        ChatbotKnowledgeBase faq = find(id);
        faq.setIsActive(active);
        faq.setUpdatedAt(LocalDateTime.now());
        return view(repository.save(faq));
    }

    public void delete(Long id) { repository.delete(find(id)); }

    private FaqView save(ChatbotKnowledgeBase faq, FaqInput input) {
        if (input == null || input.question() == null || input.question().isBlank() || input.question().length() > 500)
            throw invalid("Câu hỏi không được để trống và tối đa 500 ký tự.");
        if (input.answer() == null || input.answer().isBlank()) throw invalid("Câu trả lời không được để trống.");
        if (input.category() != null && input.category().length() > 255) throw invalid("Danh mục tối đa 255 ký tự.");
        faq.setQuestion(input.question().trim());
        faq.setAnswer(input.answer().trim());
        faq.setCategory(input.category() == null || input.category().isBlank() ? null : input.category().trim());
        if (input.isActive() != null) faq.setIsActive(input.isActive());
        faq.setUpdatedAt(LocalDateTime.now());
        return view(repository.save(faq));
    }

    private ChatbotKnowledgeBase find(Long id) {
        return repository.findById(id).orElseThrow(() -> new ChatbotException(404, "FAQ_NOT_FOUND", "Không tìm thấy FAQ."));
    }
    private ChatbotException invalid(String message) { return new ChatbotException(400, "FAQ_INVALID", message); }
    private FaqView view(ChatbotKnowledgeBase faq) {
        return new FaqView(faq.getId(), faq.getQuestion(), faq.getAnswer(), faq.getCategory(), Boolean.TRUE.equals(faq.getIsActive()), faq.getUpdatedAt());
    }
    public record FaqInput(String question, String answer, String category, Boolean isActive) { }
    public record FaqView(Long id, String question, String answer, String category, boolean isActive, LocalDateTime updatedAt) { }
    public record FaqPage(List<FaqView> content, int page, int size, long totalElements, int totalPages) { }
}
