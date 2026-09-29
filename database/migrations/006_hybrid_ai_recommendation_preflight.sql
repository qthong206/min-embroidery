-- Read-only preflight for persisted product embedding metadata.
SELECT COUNT(*) AS products_before FROM products;
SELECT COUNT(*) AS categories_before FROM categories;
SELECT COUNT(*) AS orders_before FROM orders;
SELECT COUNT(*) AS order_items_before FROM order_items;
SELECT COUNT(*) AS embeddings_before FROM product_embeddings;

SELECT column_name, column_type, is_nullable
FROM information_schema.columns
WHERE table_schema = DATABASE() AND table_name = 'product_embeddings'
ORDER BY ordinal_position;

SELECT COUNT(*) AS already_added_columns
FROM information_schema.columns
WHERE table_schema = DATABASE() AND table_name = 'product_embeddings'
  AND column_name IN ('embedding_version', 'content_hash', 'embedding_dimension');
