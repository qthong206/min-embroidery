package com.minembroidery.shop.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;

import java.nio.file.Files;
import java.nio.file.Path;

@Component
@ConditionalOnProperty(name = "recommendation.evaluation.enabled", havingValue = "true")
public class RecommendationEvaluationRunner implements ApplicationRunner {
    private static final Logger LOG = LoggerFactory.getLogger(RecommendationEvaluationRunner.class);
    private final RecommendationEvaluationService evaluation;
    private final ObjectMapper mapper;
    private final int k;
    private final Path output;

    public RecommendationEvaluationRunner(RecommendationEvaluationService evaluation, ObjectMapper mapper,
            @Value("${recommendation.evaluation.k:5}") int k,
            @Value("${recommendation.evaluation.output:./recommendation-evaluation.json}") String output) {
        this.evaluation = evaluation;
        this.mapper = mapper;
        this.k = k;
        this.output = Path.of(output).toAbsolutePath().normalize();
    }

    @Override
    public void run(ApplicationArguments args) throws Exception {
        var report = evaluation.evaluate(k);
        Path parent = output.getParent();
        if (parent != null) Files.createDirectories(parent);
        mapper.writerWithDefaultPrettyPrinter().writeValue(output.toFile(), report);
        LOG.info("Recommendation evaluation written to {} (eligiblePersonalizedSamples={}, coldStartSamples={}, unknownCompletionSamples={}, K={})",
                output, report.eligiblePersonalizedSamples(), report.coldStartSamples(),
                report.unknownCompletionSamples(), report.k());
    }
}
