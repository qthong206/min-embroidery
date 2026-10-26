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
import java.time.LocalDateTime;

/** Explicit one-shot JSON export for the current purchase-history semantic evaluation. */
@Component
@ConditionalOnProperty(name = "recommendation.purchase-similarity.enabled", havingValue = "true")
public class PurchaseHistorySimilarityEvaluationRunner implements ApplicationRunner {
    private static final Logger LOG = LoggerFactory.getLogger(PurchaseHistorySimilarityEvaluationRunner.class);
    private final PurchaseHistorySimilarityEvaluator evaluator;
    private final ObjectMapper mapper;
    private final int k;
    private final Path output;

    public PurchaseHistorySimilarityEvaluationRunner(PurchaseHistorySimilarityEvaluator evaluator,
            ObjectMapper mapper,
            @Value("${recommendation.purchase-similarity.k:5}") int k,
            @Value("${recommendation.purchase-similarity.output:./purchase-history-similarity.json}") String output) {
        this.evaluator = evaluator;
        this.mapper = mapper;
        this.k = k;
        this.output = Path.of(output).toAbsolutePath().normalize();
    }

    @Override
    public void run(ApplicationArguments args) throws Exception {
        var report = evaluator.evaluateCurrent(k, LocalDateTime.now());
        Path parent = output.getParent();
        if (parent != null) Files.createDirectories(parent);
        mapper.writerWithDefaultPrettyPrinter().writeValue(output.toFile(), report);
        LOG.info("Purchase-history similarity evaluation written to {} (users={}, pairs={}, K={})",
                output, report.usersEvaluated(), report.recommendationPairsEvaluated(), report.k());
    }
}
