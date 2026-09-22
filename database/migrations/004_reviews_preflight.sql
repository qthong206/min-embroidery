-- MIGRATION 004 PREFLIGHT (read-only)
SELECT DATABASE() AS target_database, VERSION() AS mysql_version;

SELECT COUNT(*) AS review_count,
       COALESCE(SUM(rating), 0) AS review_rating_total
FROM reviews;

SELECT user_id, product_id, COUNT(*) AS duplicate_count
FROM reviews
GROUP BY user_id, product_id
HAVING COUNT(*) > 1;

SELECT
  (SELECT COUNT(*) FROM reviews r LEFT JOIN users u ON u.id=r.user_id WHERE u.id IS NULL) AS orphan_review_users,
  (SELECT COUNT(*) FROM reviews r LEFT JOIN products p ON p.id=r.product_id WHERE p.id IS NULL) AS orphan_review_products,
  (SELECT COUNT(*) FROM reviews WHERE rating < 1 OR rating > 5) AS invalid_review_ratings;

SELECT COUNT(*) AS migration_004_column_count
FROM information_schema.columns
WHERE table_schema=DATABASE() AND table_name='reviews' AND column_name='updated_at';

SELECT COUNT(DISTINCT index_name) AS migration_004_unique_index_count
FROM information_schema.statistics
WHERE table_schema=DATABASE() AND table_name='reviews'
  AND index_name='uk_reviews_user_product' AND non_unique=0;
