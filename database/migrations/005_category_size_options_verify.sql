SELECT COUNT(*) AS unresolved_size_options
FROM size_options
WHERE category_id IS NULL;

SELECT s.id, s.name, s.product_type, s.category_id, c.name AS category_name
FROM size_options s
JOIN categories c ON c.id = s.category_id
ORDER BY c.name, s.name;

SELECT p.id, p.name, p.category_id, p.size, p.size_option_id
FROM products p
LEFT JOIN size_options s ON s.id = p.size_option_id
WHERE p.size_option_id IS NOT NULL
  AND (s.category_id IS NULL OR s.category_id <> p.category_id);

SELECT p.id, p.name, p.category_id, p.size
FROM products p
WHERE NULLIF(TRIM(p.size), '') IS NOT NULL
  AND p.size_option_id IS NULL
ORDER BY p.id;
