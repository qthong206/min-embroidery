SELECT COUNT(*) AS products_after FROM products;
SELECT COUNT(*) AS categories_after FROM categories;
SELECT COUNT(*) AS orders_after FROM orders;
SELECT COUNT(*) AS order_items_after FROM order_items;
SELECT COUNT(*) AS embeddings_after FROM product_embeddings;

SELECT COUNT(*) AS required_columns
FROM information_schema.columns
WHERE table_schema = DATABASE() AND table_name = 'product_embeddings'
  AND column_name IN ('product_id', 'embedding', 'model_name', 'embedding_version',
                      'content_hash', 'embedding_dimension', 'updated_at');

SELECT COUNT(*) AS validity_index_columns
FROM information_schema.statistics
WHERE table_schema = DATABASE() AND table_name = 'product_embeddings'
  AND index_name = 'idx_product_embeddings_validity';

SELECT COUNT(*) AS invalid_generated_vectors
FROM product_embeddings
WHERE content_hash IS NOT NULL
  AND (CHAR_LENGTH(content_hash) <> 64 OR embedding_dimension IS NULL OR embedding_dimension <= 0
       OR model_name IS NULL OR embedding_version IS NULL);
