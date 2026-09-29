-- Existing vectors cannot be trusted without content/model version metadata.
-- New columns intentionally remain nullable so legacy rows are retained and treated as stale by the application.
ALTER TABLE product_embeddings
    MODIFY embedding LONGTEXT NOT NULL,
    MODIFY model_name VARCHAR(100) NULL,
    ADD COLUMN embedding_version VARCHAR(100) NULL AFTER model_name,
    ADD COLUMN content_hash CHAR(64) NULL AFTER embedding_version,
    ADD COLUMN embedding_dimension INT NULL AFTER content_hash;

CREATE INDEX idx_product_embeddings_validity
    ON product_embeddings (model_name, embedding_version, content_hash);
