-- Map SizeOption directly to Category without dropping legacy columns.
ALTER TABLE size_options ADD COLUMN category_id BIGINT NULL AFTER product_type;

-- Strongest evidence: all products using the size point to exactly one category.
UPDATE size_options s
JOIN (
    SELECT size_option_id, MIN(category_id) AS category_id
    FROM products
    WHERE size_option_id IS NOT NULL AND category_id IS NOT NULL
    GROUP BY size_option_id
    HAVING COUNT(DISTINCT category_id) = 1
) usage_map ON usage_map.size_option_id = s.id
SET s.category_id = usage_map.category_id;

-- Safe fallback: the legacy product_type maps to exactly one category.
UPDATE size_options s
JOIN categories c ON c.product_type = s.product_type
JOIN (
    SELECT product_type
    FROM categories
    WHERE product_type IS NOT NULL
    GROUP BY product_type
    HAVING COUNT(*) = 1
) unique_type ON unique_type.product_type = c.product_type
SET s.category_id = c.id
WHERE s.category_id IS NULL;

-- This intentionally fails instead of guessing when any legacy row is unresolved.
ALTER TABLE size_options MODIFY category_id BIGINT NOT NULL;
ALTER TABLE size_options DROP INDEX name;
ALTER TABLE size_options
    ADD CONSTRAINT uk_size_options_category_name UNIQUE (category_id, name),
    ADD CONSTRAINT fk_size_options_category
        FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE RESTRICT;
