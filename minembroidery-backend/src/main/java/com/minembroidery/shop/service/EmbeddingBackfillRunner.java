package com.minembroidery.shop.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(name = "recommendation.embedding.backfill", havingValue = "true")
public class EmbeddingBackfillRunner implements ApplicationRunner {
    private static final Logger LOG = LoggerFactory.getLogger(EmbeddingBackfillRunner.class);
    private final ProductEmbeddingService embeddings;

    public EmbeddingBackfillRunner(ProductEmbeddingService embeddings) {
        this.embeddings = embeddings;
    }

    @Override
    public void run(ApplicationArguments args) {
        var result = embeddings.backfill();
        LOG.info("Embedding backfill complete: total={}, generated={}, valid={}, stale={}, failed={}",
                result.totalProducts(), result.generated(), result.alreadyValid(), result.staleResponses(), result.failed());
    }
}
