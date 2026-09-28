-- Read-only preflight for category-based size management.
SELECT id, parent_id, name, product_type
FROM categories
WHERE parent_id IS NOT NULL
ORDER BY id;

SELECT s.id, s.name, s.product_type,
       COUNT(DISTINCT p.category_id) AS referenced_category_count,
       COUNT(DISTINCT c.id) AS matching_category_count
FROM size_options s
LEFT JOIN products p ON p.size_option_id = s.id AND p.category_id IS NOT NULL
LEFT JOIN categories c ON c.product_type = s.product_type
GROUP BY s.id, s.name, s.product_type
ORDER BY s.id;

SELECT p.id, p.name, p.category_id, p.size, p.size_option_id
FROM products p
WHERE NULLIF(TRIM(p.size), '') IS NOT NULL
ORDER BY p.id;
