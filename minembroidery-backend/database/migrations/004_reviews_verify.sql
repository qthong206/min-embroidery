-- MIGRATION 004 VERIFY (read-only)
SELECT DATABASE() AS target_database,
       COUNT(*) AS review_count,
       COALESCE(SUM(rating),0) AS review_rating_total,
       COALESCE(SUM(updated_at IS NULL),0) AS reviews_without_updated_at
FROM reviews;

SELECT COUNT(*) AS invalid_review_ratings
FROM reviews WHERE rating < 1 OR rating > 5;

SELECT COUNT(*) AS duplicate_user_product_groups
FROM (SELECT user_id, product_id FROM reviews GROUP BY user_id, product_id HAVING COUNT(*) > 1) duplicates;

SELECT COUNT(*) AS updated_at_schema_count
FROM information_schema.columns
WHERE table_schema=DATABASE() AND table_name='reviews' AND column_name='updated_at'
  AND is_nullable='NO';

SELECT COUNT(DISTINCT index_name) AS review_unique_index_count
FROM information_schema.statistics
WHERE table_schema=DATABASE() AND table_name='reviews'
  AND index_name='uk_reviews_user_product' AND non_unique=0;

SELECT
  (SELECT COUNT(*) FROM reviews r LEFT JOIN users u ON u.id=r.user_id WHERE u.id IS NULL) AS orphan_review_users,
  (SELECT COUNT(*) FROM reviews r LEFT JOIN products p ON p.id=r.product_id WHERE p.id IS NULL) AS orphan_review_products;
